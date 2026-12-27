# Pocket Drone Mini

Pocket Drone generates music on the board and sends stereo audio directly to one Bluetooth Classic speaker or pair of headphones. Playback works offline. The synth, singing, effects and automatic 5–15 minute song changes are shared with the wired player.

**Prototype status** — The [Feather ESP32 V2 build](../output/firmware/PocketDrone-Feather-V2.zip) includes the same ten electronic styles and instrument bank as the web player. [Hear the sketch running on a computer](../output/audio/Pocket-Drone-firmware.mp3). The new build still needs an on-device playback test. An earlier build booted on the Feather V2 and confirmed that all five Bluetooth media commands were enabled. Button support varies by audio device. Battery life and sleep current still need measurements.

## Start with one board

Use the [Adafruit ESP32 Feather V2, product 5400](https://www.adafruit.com/product/5400), a USB-C **data** cable and your [Adafruit 3898 protected 3.7 V 400 mAh battery](https://www.adafruit.com/product/3898). This is the original ESP32 with Bluetooth Classic. The ESP32-S3 and C3 versions lack the Classic audio radio this sketch uses.

The Feather has a [battery socket, USB-C charger and SW38 button](https://learn.adafruit.com/adafruit-esp32-feather-v2/pinouts). Leave the loose headers in the bag. No soldering, battery shim, DAC or second board is needed.

1. Start with USB power only. Open [PocketDrone.ino](../PocketDrone.ino) in Arduino IDE. Keep the adjacent header files in the same folder.
2. In Arduino IDE settings, add the [Espressif package index](https://espressif.github.io/arduino-esp32/package_esp32_index.json) to **Additional boards manager URLs**. Keep any existing URLs. In Boards Manager install **esp32 by Espressif Systems**, version **3.3.13**. This is the version used for the test builds. [Espressif installation guide](https://docs.espressif.com/projects/arduino-esp32/en/latest/installing.html)
3. Select **Adafruit Feather ESP32 V2** and the board's serial port. Set **Tools → Upload Speed** to **115200**, then click the right-arrow **Upload** button. This speed worked on the first Feather when faster USB transfers dropped data. The Bluetooth audio stack comes with the board package.
4. Turn down the speaker or headphone volume and put it into pairing mode. Disconnect it from any phone that keeps taking the connection. Keep only the intended audio device discoverable nearby.
5. Hold **SW38** until the red LED stays on, about four seconds, then release. The light flashes during a roughly ten-second scan. The player tries the strongest eligible audio device and saves it once audio starts. The red indicator goes dark during playback. The separate charge LED can still be lit.
6. After the USB test, disconnect USB and plug the intact #3898 connector into the Feather's two-pin battery socket. The board starts as soon as it has power. Plug in USB-C to charge. The first battery test should be supervised on a clear, nonconductive surface.

The [Feather schematic](https://github.com/adafruit/Adafruit-ESP32-Feather-V2-PCB/blob/main/Adafruit%20ESP32%20Feather%20V2.sch) shows a 5.1 kΩ charge resistor, about 196 mA. The [#3898 guidance](https://www.adafruit.com/product/3898) limits charging to 400 mA. Other brands can reverse the polarity of the same plug. Use a protected, undamaged pack. Never bend or compress it, solder to the pouch or leave it charging unattended. Keep the bare board and battery out of a pocket until secured in an insulated case.

## One button

| Gesture on SW38 | Result |
| --- | --- |
| One tap while playing | After 1.5 seconds, fade to a new song |
| Two taps, up to 320 ms apart | Raise volume one step with a high beep |
| Two taps, about a second apart | Lower volume one step with a low beep |
| Hold for 0.7 seconds, then release | Pause. The radio stays connected |
| Press while paused | Resume the same song |
| Hold for 4–8 seconds and release while the light is steady | Scan for another speaker |
| Hold past 8 seconds and release after the light goes out | Enter deep sleep |
| Press and release while asleep | Start a fresh song and reconnect to the saved speaker |

The normal startup volume is 80%. Sleep restarts the synth on wake. Pause preserves its place. If the speaker disconnects the song clock stops and the player retries the saved device. A failed attempt to pair a new device leaves the saved one in place.

## Bluetooth media buttons

Use the media buttons on the connected headphones or speaker. They work directly over [Bluetooth AVRCP](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32/api-reference/bluetooth/esp_avrc.html). No phone or extra pairing step is needed. The gestures for Next and Previous depend on the headphones.

| Command | What happens |
| --- | --- |
| Pause or Stop | Fade to silence and hold the song position. Bluetooth stays connected. |
| Play | Resume from that position, including after a pause with SW38. |
| Next | Fade to a freshly generated song. |
| Previous | Restart the preceding song. At the oldest song, restart that song. |

Skipping while paused stays silent until Play. The player remembers up to 16 songs including the current one. It saves only the information needed to regenerate them in RAM. Going back and pressing Next generates a fresh song. Sleep, reset and loss of power clear the history.

Some speakers have only local controls or send only a subset of these commands. At **115200 baud**, Serial Monitor shows `AVRCP media buttons ready.` at startup, `Bluetooth media buttons connected.` when the control channel opens and a `Remote` message for each accepted command. SW38 still works on its own.

To test a pair of headphones, note the song ID in Serial Monitor. Pause for 30 seconds, then press Play and listen for the same song to continue. Press Next and wait for a new song ID. Press Previous and check that the original ID returns. Finally, pause with SW38, press Next on the headphones and check for silence until you press Play.

**If it stays quiet**, use Serial Monitor at **115200 baud**. A slow blink means the player is waiting. A fast blink means it is scanning or connecting. A speaker must advertise Bluetooth Classic audio rendering and support A2DP with simple pairing. Devices requiring a typed PIN and LE Audio-only devices are unsupported. If several nearby devices are discoverable, signal strength alone cannot identify the one you want.

## Measure before shrinking

Print page 2 of the [paper models](../output/pdf/PocketDrone-Mini.pdf) at 100% scale. Check the 50 mm line. D is the first Feather mockup. C leaves extra room to experiment with the antenna. A and B are compact targets for a future assembled board. All four are external size estimates.

1. Stream on battery with USB disconnected. Time playback for three hours, including several automatic song changes. Note any restarts or audible gaps. Repeat with the intended headphones and speaker. Use pause, volume, next song, pairing and wake.
2. With USB connected, check the serial log every 15 seconds. It reports free memory, the low-water mark, the largest block, queued audio and PCM underruns. Rising underruns indicate the synth is falling behind. Radio dropouts can occur even when that count is zero.
3. Measure the custom prototype at the **battery** using a suitable inline power analyzer and a correctly polarized adapter. A USB meter also sees charging and development-board loads. Test start-up peaks, pairing, low battery and radio range in the final housing. Check charging temperature separately.

With 20% of nominal capacity left in reserve, estimated hours equal **0.8 × capacity in mAh ÷ average battery current in mA**. These are design budgets.

| Nominal capacity | For 3 hours | For 2 hours | At 100 mA |
| --- | ---: | ---: | ---: |
| 300 mAh | 80 mA | 120 mA | 2 h 24 min |
| 400 mAh | 106.7 mA | 160 mA | 3 h 12 min |

Use **100 mA** as a conservative three-hour target with the [#3898 minimum capacity of 380 mAh](https://cdn-shop.adafruit.com/product-files/3898/3898_specsheet_LP801735_400mAh_3.7V_20161129.pdf). At 120 mA, even the nominal 400 mAh estimate falls to 2 h 40 min. Choose the cell after measuring sustained use.

## Custom board concept

Have a PCB assembly service fit the small parts. This is a design brief. Component placement, thermal behavior and RF performance still need engineering validation.

| Part | Design target |
| --- | --- |
| [ESP32-MINI-1](https://documentation.espressif.com/esp32-mini-1_datasheet_en.pdf) | Original ESP32, 13.2 × 19 × 2.4 mm module with integrated antenna and 4 MB flash. No audio jack or screen. |
| [BQ25185 charger](https://www.ti.com/product/BQ25185) | Power path, 4.2 V single-cell profile and provisional 100 mA charge setting. Specify a compatible pack thermistor and independent pack protection. |
| [TPS63802 buck-boost converter](https://www.ti.com/product/TPS63802) | Regulated 3.3 V rail. Design for [at least 500 mA output capability](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32/schematic-checklist.html) and qualify the inductor, capacitors and transients. |
| Dock | Two recessed input contacts with mechanical keying, current-limited 5 V input, reverse-polarity and ESD protection. Keep raw battery terminals inaccessible. Use separate internal programming pads. |
| Controls | One tactile switch on a wake-capable input with a pull-up, plus one dim status LED. Adapt the pin map to the board before fabrication. |

Place the antenna beyond the PCB and cell, at the end opposite the contacts. Avoid metal, wires and ground copper under the antenna. [Espressif recommends 15 mm clearance](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32/pcb-layout-design.html). Test the larger model C first. Models A and B reduce clearance around the antenna and assume short factory leads, an insulating divider, and space for pack tolerance and expansion. The existing battery's full JST plug may need a larger enclosure.

Model A uses a roughly 7 × 20 × 26 mm pack as a placeholder. The LP702025 [individual listing](https://li-polymer-battery.com/3-7v-rechargeable-li-polymer-battery-lp702025-300mah-with-pcm-and-wires/) and [catalog](https://li-polymer-battery.com/shop/) give different dimensions and discharge figures. Require the exact protected pack drawing and limits before ordering. Size alone does not establish the current rating.

The #3898 data sheet lists 600 mA discharge current. A hypothetical 500 mA load at 3.3 V would draw about 611 mA from a 3.0 V battery through a 90% efficient converter. This is a supply sizing example. Qualify the actual peaks and set the low-voltage cutoff accordingly, or select a higher-rated pack.

## Bench and development

An optional [ESP32-DevKitM-1](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/esp32-devkitm-1/user_guide.html) tests the proposed module on USB. Choose **ESP32 Dev Module**. Use BOOT after startup for the same playback and pairing gestures. SW38, the status LED and sleep gesture are Feather-specific. The DevKitM-1 has no battery charger.

The sketch uses the [ESP-IDF A2DP source](https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/bluetooth/esp_a2dp.html) built into Arduino-ESP32. It converts 32 kHz synth frames to the [44.1 kHz stereo input](https://github.com/espressif/esp-idf/blob/release/v5.5/components/bt/host/bluedroid/btc/profile/std/a2dp/btc_a2dp_source.c) of the built-in SBC encoder. Fixed waveforms live in flash. The delay and reverb buffers are allocated once at startup. The Bluetooth callback reads a prefilled buffer without allocating or synthesizing audio.

From the repository root, with the corresponding Arduino board packages installed, run the following checks.

```sh
arduino-cli compile --fqbn esp32:esp32:adafruit_feather_esp32_v2 .
arduino-cli compile --fqbn esp32:esp32:esp32 .
arduino-cli compile --fqbn rp2040:rp2040:rpipico2 .
c++ -std=c++17 -O2 -pthread -I. scripts/check-mini-pcm.cpp -o /tmp/check-mini-pcm
/tmp/check-mini-pcm
```
