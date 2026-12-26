#pragma once

#include <Arduino.h>
#if !defined(CONFIG_IDF_TARGET_ESP32) || !defined(CONFIG_BT_CLASSIC_ENABLED)
#error "Pocket Drone Mini needs the original ESP32 with Bluetooth Classic."
#endif

#include <Preferences.h>
#include <esp32-hal-bt.h>
#include <esp_a2dp_api.h>
#include <esp_avrc_api.h>
#include <esp_bt_main.h>
#include <esp_gap_bt_api.h>
#include <new>
#include <esp_random.h>
#if defined(ARDUINO_ADAFRUIT_FEATHER_ESP32_V2)
#include <esp_sleep.h>
#include <driver/rtc_io.h>
#endif
#include "MiniPcm.h"

#if __has_include(<esp32-hal-alloc-bt-classic-mem.h>)
#include <esp32-hal-alloc-bt-classic-mem.h>
#else
// Older 3.x cores otherwise reclaim Bluetooth memory before setup().
extern "C" bool btInUse() { return true; }
#endif

namespace pocket_mini {
constexpr uint32_t pairMs = 4000;
#if defined(ARDUINO_ADAFRUIT_FEATHER_ESP32_V2)
constexpr int buttonPin = BUTTON;  // SW38 has an external pull-up.
constexpr uint32_t sleepMs = 8000;
constexpr const char *pairHint = "Put the speaker in pairing mode. Hold SW38 for 4 s, then release.";
#else
constexpr int buttonPin = 0;  // DevKitM-1 BOOT, only after the board has started.
constexpr const char *pairHint = "Put the speaker in pairing mode. Hold BOOT for 4 s, then release.";
#endif

inline void setupControls() {
#if defined(ARDUINO_ADAFRUIT_FEATHER_ESP32_V2)
  // Return the wake pin to normal GPIO and consume the wake press.
  rtc_gpio_deinit(gpio_num_t(buttonPin));
  pinMode(buttonPin, INPUT);
  pinMode(LED_BUILTIN, OUTPUT);
  digitalWrite(LED_BUILTIN, LOW);
  digitalWrite(NEOPIXEL_I2C_POWER, LOW);
  while (digitalRead(buttonPin) == LOW) delay(10);
#else
  pinMode(buttonPin, INPUT_PULLUP);
#endif
}

class Bluetooth {
 public:
  enum class Key { None, Play, Pause, Next, Previous };

  bool begin() {
    events = xQueueCreate(24, sizeof(Event));
    if (!events || !prefs.begin("pocket-mini", false)) return false;
    if (prefs.getBytesLength("speaker") == sizeof(saved))
      remembered = prefs.getBytes("speaker", saved, sizeof(saved)) == sizeof(saved);
    uint8_t capability = ESP_BT_IO_CAP_NONE;
    const bool ready = btStartMode(BT_MODE_CLASSIC_BT)
        && ok(esp_bluedroid_init()) && ok(esp_bluedroid_enable())
        && ok(esp_bt_gap_set_device_name("Pocket Drone"))
        && ok(esp_bt_gap_set_scan_mode(ESP_BT_NON_CONNECTABLE, ESP_BT_NON_DISCOVERABLE))
        && ok(esp_bt_gap_set_security_param(ESP_BT_SP_IOCAP_MODE, &capability, sizeof(capability)))
        && ok(esp_bt_gap_register_callback(onGap));
    if (!ready) return false;
    // Bluedroid chooses its remote-control roles when A2DP initializes.
    // Keep audio and the physical button usable if AVRCP is unavailable.
    if (!beginRemote()) Serial.println("Bluetooth media buttons unavailable.");
    return ok(esp_a2d_register_callback(onAudio))
        && ok(esp_a2d_source_init())
        && ok(esp_a2d_source_register_data_callback(supply));
  }

  void pair() {
    // Only a deliberate long press can open discovery or replace the speaker.
    if (state == Scanning || state == Leaving) return;
    pairing = true;
    if (state == Streaming || state == Connected || state == Connecting) {
      leave(millis());
    }
  }

#if defined(ARDUINO_ADAFRUIT_FEATHER_ESP32_V2)
  void indicator(uint32_t now, uint32_t held) const {
    // A steady light marks the pairing window. Release after it goes dark
    // to sleep. During playback the light stays off to conserve the cell.
    const bool lit = held >= pairMs ? held < sleepMs
        : state == Streaming || (state == Connected && userPaused) ? false
        : state == Idle ? now % 2500 < 45
        : now % 400 < 70;
    digitalWrite(LED_BUILTIN, lit ? HIGH : LOW);
  }

  void sleep() {
    if (!ok(esp_sleep_enable_ext0_wakeup(gpio_num_t(buttonPin), 0))) return;
    digitalWrite(LED_BUILTIN, LOW);
    if (!ok(esp_bluedroid_disable()) || !ok(esp_bluedroid_deinit()) || !btStop()) {
      Serial.println("Bluetooth shutdown failed, restarting.");
      ESP.restart();
      return;
    }
    esp_deep_sleep_start();
  }
#endif

  // Drain connection events in order and deliver at most one key per loop.
  // This runs even with a full PCM queue or a suspended audio stream.
  Key poll(uint32_t now) {
    Event e;
    while (xQueueReceive(events, &e, 0) == pdTRUE) {
      if (e.kind == MediaKey) {
        if (remoteConnected && (state == Connected || state == Streaming)
            && !memcmp(remotePeer, peer, sizeof(peer)))
          return Key(e.signal);
      } else handle(e, now);
    }
    return Key::None;
  }

  bool beginBlock(uint32_t now, bool paused) {
    if (paused != userPaused) {
      userPaused = paused;
      if (paused) {
        // Drain the gain ramp and queued PCM before suspending. Headsets
        // often decide whether to send PLAY or PAUSE from the stream state.
        suspendAt = now + 200;
      } else if (state == Connected) {
        connectedAt = deadline = now;
      }
    }
    if (state == Idle) {
      if (pairing) {
        bestSignal = -129;
        Serial.println("Scanning for audio devices for 10 seconds...");
        if (ok(esp_bt_gap_start_discovery(ESP_BT_INQ_MODE_GENERAL_INQUIRY, 8, 0))) {
          state = Scanning;
          deadline = now + 15000;
        } else retry(now);
      } else if (remembered && due(now)) {
        memcpy(peer, saved, sizeof(peer));
        connect(now);
      }
    } else if (state == Streaming && paused && int32_t(now - suspendAt) >= 0) {
      ok(esp_a2d_media_ctrl(ESP_A2D_MEDIA_CTRL_SUSPEND));
      suspendAt = now + 2000;
    } else if (state == Connected && !paused) {
      // Time out a stalled stream negotiation, never an intentional pause.
      if (now - connectedAt >= 20000) {
        pairing = false;
        leave(now);
      } else if (due(now) && pcm.queued() >= Pcm::capacity / 2) {
        ok(esp_a2d_media_ctrl(ESP_A2D_MEDIA_CTRL_CHECK_SRC_RDY));
        deadline = now + 1500;
      }
    } else if (state == Connecting && due(now)) {
      pairing = false;
      leave(now);
    } else if (state == Scanning && due(now)) {
      ok(esp_bt_gap_cancel_discovery());
      deadline = now + 2000;
    } else if (state == Leaving && due(now)) {
      retry(now);
    }
    if (now - lastStats >= 15000) {
      lastStats = now;
      Serial.printf("Heap free/min/largest %u/%u/%u bytes, queued %u frames, PCM underruns %u\n",
          ESP.getFreeHeap(), ESP.getMinFreeHeap(), ESP.getMaxAllocHeap(), pcm.queued(), pcm.underruns());
    }
    return ((state == Connected && !paused) || state == Streaming) && pcm.hasRoom();
  }

  void write16(int16_t left, int16_t right) { pcm.write16(left, right); }
  void endBlock() { pcm.publish(); }

 private:
  enum State { Starting, Idle, Scanning, Connecting, Connected, Streaming, Leaving };
  enum Kind { Ready, Found, Scanned, Confirm, Online, Offline, CanStart, Playing, Suspended,
              RemoteOnline, RemoteOffline, MediaKey };
  struct Event {
    Kind kind;
    esp_bd_addr_t address;
    int signal;
  };
  static inline QueueHandle_t events = nullptr;
  static inline Pcm pcm;
  Preferences prefs;
  esp_bd_addr_t saved{}, peer{}, remotePeer{};
  State state = Starting;
  bool pairing = false, remembered = false;
  bool remoteConnected = false, userPaused = false;
  int bestSignal = -129;
  uint32_t deadline = 0, connectedAt = 0, lastStats = 0, suspendAt = 0;

  bool due(uint32_t now) const { return int32_t(now - deadline) >= 0; }
  static bool ok(esp_err_t result) {
    if (result != ESP_OK) Serial.printf("Bluetooth error %s\n", esp_err_to_name(result));
    return result == ESP_OK;
  }
  struct Binding { esp_avrc_pt_cmd_t command; Key key; };
  static constexpr Binding buttons[] = {
    {ESP_AVRC_PT_CMD_PLAY, Key::Play}, {ESP_AVRC_PT_CMD_PAUSE, Key::Pause},
    {ESP_AVRC_PT_CMD_STOP, Key::Pause}, {ESP_AVRC_PT_CMD_FORWARD, Key::Next},
    {ESP_AVRC_PT_CMD_BACKWARD, Key::Previous}
  };
  static bool beginRemote() {
    esp_avrc_psth_bit_mask_t filter{};
    for (const auto &button : buttons)
      esp_avrc_psth_bit_mask_operation(ESP_AVRC_BIT_MASK_OP_SET, &filter, button.command);
    return ok(esp_avrc_tg_register_callback(onRemote))
        && ok(esp_avrc_tg_init())
        && ok(esp_avrc_tg_set_psth_cmd_filter(ESP_AVRC_PSTH_FILTER_SUPPORTED_CMD, &filter));
  }
  static bool remoteReady() {
    // Init and filter installation are asynchronous. Verify the actual mask
    // once the subsequent A2DP init has completed.
    esp_avrc_psth_bit_mask_t filter{};
    if (!ok(esp_avrc_tg_get_psth_cmd_filter(ESP_AVRC_PSTH_FILTER_SUPPORTED_CMD, &filter))) return false;
    for (const auto &button : buttons)
      if (!esp_avrc_psth_bit_mask_operation(ESP_AVRC_BIT_MASK_OP_TEST, &filter, button.command)) return false;
    return true;
  }
  void leave(uint32_t now) {
    state = Leaving;
    deadline = now + 15000;
    ok(esp_a2d_source_disconnect(peer));
  }
  void retry(uint32_t now) {
    state = Idle;
    pairing = false;
    deadline = now + 5000;
    Serial.println(remembered ? "Retrying saved speaker in 5 seconds." : pairHint);
  }
  void connect(uint32_t now) {
    Serial.println("Connecting to audio device...");
    state = Connecting;
    deadline = now + 20000;
    if (!ok(esp_a2d_source_connect(peer))) retry(now);
  }
  void handle(const Event &e, uint32_t now) {
    switch (e.kind) {
      case Ready:
        state = Idle;
        deadline = now;
        Serial.println(remoteReady() ? "AVRCP media buttons ready." : "AVRCP filter inactive.");
        if (!remembered) Serial.println(pairHint);
        break;
      case Found:
        if (state == Scanning && e.signal > bestSignal) {
          bestSignal = e.signal;
          memcpy(peer, e.address, sizeof(peer));
        }
        break;
      case Scanned:
        if (state != Scanning) break;
        if (bestSignal == -129) retry(now);
        else connect(now);
        break;
      case Confirm: {
        const bool accept = (state == Connecting || state == Connected)
                            && !memcmp(peer, e.address, sizeof(peer));
        esp_bd_addr_t from;
        memcpy(from, e.address, sizeof(from));
        ok(esp_bt_gap_ssp_confirm_reply(from, accept));
        break;
      }
      case Online:
        if (state == Leaving) { ok(esp_a2d_source_disconnect(peer)); break; }
        if (state != Connecting || memcmp(peer, e.address, sizeof(peer))) break;
        state = Connected;
        connectedAt = deadline = now;
        break;
      case Offline:
        if (memcmp(peer, e.address, sizeof(peer))) break;
        if (state == Leaving && pairing) state = Idle;
        else if (state != Scanning) retry(now);
        break;
      case CanStart:
        if (state == Connected && !userPaused) ok(esp_a2d_media_ctrl(ESP_A2D_MEDIA_CTRL_START));
        break;
      case Playing:
        if (state != Connected) break;
        state = Streaming;
        pairing = false;
        Serial.println("Bluetooth audio streaming.");
        // A failed pairing never overwrites the last working device.
        if (!remembered || memcmp(saved, peer, sizeof(saved))) {
          if (prefs.putBytes("speaker", peer, sizeof(peer)) == sizeof(peer)) {
            memcpy(saved, peer, sizeof(peer));
            remembered = true;
          } else Serial.println("Could not save speaker.");
        }
        break;
      case Suspended:
        if (state == Streaming) {
          state = Connected;
          connectedAt = now;
          deadline = now + 1000;
        }
        break;
      case RemoteOnline:
        // The AVRCP channel may connect before A2DP or survive a media reconnect.
        memcpy(remotePeer, e.address, sizeof(remotePeer));
        remoteConnected = true;
        if (!memcmp(peer, remotePeer, sizeof(peer))) Serial.println("Bluetooth media buttons connected.");
        break;
      case RemoteOffline:
        if (!memcmp(remotePeer, e.address, sizeof(remotePeer))) remoteConnected = false;
        break;
      case MediaKey: break;  // Delivered by poll().
    }
  }

  // GAP, AVRCP and A2DP callbacks run on the Bluetooth task. Copy the data we need
  // before returning. Connection changes, logging and NVS writes run in loop().
  static void send(Kind kind, const uint8_t *address = nullptr, int signal = 0) {
    Event e{kind, {}, signal};
    if (address) memcpy(e.address, address, sizeof(e.address));
    xQueueSend(events, &e, 0);
  }

  static void onRemote(esp_avrc_tg_cb_event_t type, esp_avrc_tg_cb_param_t *p) {
    if (type == ESP_AVRC_TG_CONNECTION_STATE_EVT) {
      send(p->conn_stat.connected ? RemoteOnline : RemoteOffline, p->conn_stat.remote_bda);
    } else if (type == ESP_AVRC_TG_PASSTHROUGH_CMD_EVT &&
               p->psth_cmd.key_state == ESP_AVRC_PT_CMD_STATE_PRESSED) {
      // One press/release pair is one command. PLAY and PAUSE are absolute.
      for (const auto &button : buttons) {
        if (p->psth_cmd.key_code == button.command) {
          send(MediaKey, nullptr, int(button.key));
          return;
        }
      }
    }
  }

  static void onGap(esp_bt_gap_cb_event_t type, esp_bt_gap_cb_param_t *p) {
    if (type == ESP_BT_GAP_DISC_RES_EVT) {
      uint32_t cod = 0;
      int8_t signal = -128;
      for (int i = 0; i < p->disc_res.num_prop; ++i) {
        const auto &prop = p->disc_res.prop[i];
        if (prop.type == ESP_BT_GAP_DEV_PROP_COD && prop.len == sizeof(cod)) memcpy(&cod, prop.val, sizeof(cod));
        if (prop.type == ESP_BT_GAP_DEV_PROP_RSSI && prop.len == sizeof(signal)) memcpy(&signal, prop.val, sizeof(signal));
      }
      if (esp_bt_gap_get_cod_major_dev(cod) == ESP_BT_COD_MAJOR_DEV_AV
          && (esp_bt_gap_get_cod_srvc(cod) & ESP_BT_COD_SRVC_RENDERING))
        send(Found, p->disc_res.bda, signal);
    } else if (type == ESP_BT_GAP_DISC_STATE_CHANGED_EVT && p->disc_st_chg.state == ESP_BT_GAP_DISCOVERY_STOPPED) {
      send(Scanned);
    } else if (type == ESP_BT_GAP_CFM_REQ_EVT) {
      send(Confirm, p->cfm_req.bda);
    } else if (type == ESP_BT_GAP_PIN_REQ_EVT) {
      // The unit has no keyboard. Only support devices with Simple Pairing.
      esp_bt_pin_code_t unused{};
      esp_bt_gap_pin_reply(p->pin_req.bda, false, 0, unused);
    }
  }
  static void onAudio(esp_a2d_cb_event_t type, esp_a2d_cb_param_t *p) {
    switch (type) {
      case ESP_A2D_PROF_STATE_EVT:
        if (p->a2d_prof_stat.init_state == ESP_A2D_INIT_SUCCESS) send(Ready);
        break;
      case ESP_A2D_CONNECTION_STATE_EVT:
        if (p->conn_stat.state == ESP_A2D_CONNECTION_STATE_CONNECTED) send(Online, p->conn_stat.remote_bda);
        if (p->conn_stat.state == ESP_A2D_CONNECTION_STATE_DISCONNECTED) send(Offline, p->conn_stat.remote_bda);
        break;
      case ESP_A2D_MEDIA_CTRL_ACK_EVT:
        if (p->media_ctrl_stat.cmd == ESP_A2D_MEDIA_CTRL_CHECK_SRC_RDY
            && p->media_ctrl_stat.status == ESP_A2D_MEDIA_CTRL_ACK_SUCCESS) send(CanStart);
        break;
      case ESP_A2D_AUDIO_STATE_EVT:
        send(p->audio_stat.state == ESP_A2D_AUDIO_STATE_STARTED ? Playing : Suspended);
        break;
      default: break;
    }
  }
  static int32_t supply(uint8_t *out, int32_t bytes) { return pcm.supply(out, bytes); }
};
}  // namespace pocket_mini
