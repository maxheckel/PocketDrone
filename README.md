# Pocket Drone

A pocket-sized headphone synth for the Raspberry Pi Pico 2. Power it over USB and it starts playing. Tap the button for a new tonic, scale, tempo (48–240 quarter-note BPM), and time signature (3/4, 4/4, 5/4, 6/8, or 7/8). The drums regroup with each meter. The drone uses three quiet tones with independently timed swells, varied chord voicings, and waveforms softened with sine tones. Faster tempos favor shorter swells.

The lead and bass share one of 17 scales, including Hirajoshi, In Sen, Iwato, whole tone, Hungarian minor, and double harmonic. Each scene generates three to five motifs, each two to four bars long, with a rest in the lead and a short cadence before the next motif. The bass follows the same pitches in a lower register, using its own rhythm. Each motif has its own drum pattern. The song brings back its opening theme and reshuffles its middle sections after each full pass. Songs play for a randomly chosen 5–15 minutes, then begin fading on a downbeat. Press the Pico button to start a new song sooner.

## Assemble

- Raspberry Pi Pico 2 with soldered headers and a [Pimoroni Pico Audio Pack, PIM544](https://shop.pimoroni.com/products/pico-audio-pack). Align the pack's USB-end marking with the Pico's USB connector. The pack handles digital-to-analog conversion and headphone amplification.
- Wire a normally open momentary switch between GP15 (physical pin 20) and GND (pin 18). Solder the leads to the exposed pads if the pack covers the headers. The sketch enables the internal pull-up.
- Set the pack to low gain and plug headphones into the headphone jack. Use USB for power. The Uno R3 is unnecessary for this build.

## Upload

In Arduino IDE settings add this board manager URL:
`https://github.com/earlephilhower/arduino-pico/releases/download/global/package_rp2040_index.json`

Install **Raspberry Pi Pico/RP2040/RP2350** by Earle F. Philhower in Boards Manager. Select **Raspberry Pi Pico 2** under that board package, open PocketDrone.ino, connect the Pico 2 with a USB data cable, select its port and upload. For a first upload, hold BOOTSEL while plugging in the Pico 2, release it, and select the UF2 board/port. Audio starts automatically after reboot.

The sketch uses the core's I2S library with GP9 data, GP10 bit clock, GP11 word select and GP22 active-low mute. An existing audio shield may be reusable depending on its interface, signal voltage and headphone output. Identify its model before connecting it.

## Web preview

Open `public/index.html` in your browser. For Laravel Forge, use an HTML site with `/public` as the web directory.

The browser adds a quiet synthesized voice that sings generated words and short lyrics in the song's scale. A new song brings a new landscape, with a roughly 42-second dissolve for automatic changes and a short dissolve when you click Randomize. The playback controls show the current tonic, scale, tempo, and meter.

## Raspberry Pi 5 and Pirate Audio PIM483

The native player in `pi5/` uses the same procedural synth and landscape code as the web preview. It runs offline and sends music to the PIM483 line output. The LCD shows the artwork, key, BPM, meter, and scale. Use **A** to randomize and **B** to pause or resume. **X/Y** adjust the active output's system volume in 5-point steps, and the LCD shows that volume. The player starts with the output's saved system volume.

Hold **B** for two seconds to open Bluetooth audio. Put the headphones into pairing mode, browse with **X/Y**, and press **A** to connect. Choose **Wired · PIM483** to return to the line output. Bluetooth playback uses the Pi's built-in radio with BlueZ and PipeWire.

Enable `dtparam=spi=on`, `dtoverlay=hifiberry-dac`, and `gpio=25=op,dh` in the Pi's boot config. The player uses Node.js 22 or newer, PipeWire, and the `PIL`, `spidev`, and `lgpio` Python modules. Install the locked Node dependencies with `npm ci --prefix pi5` during setup, or transfer a matching Linux ARM64 install to an offline Pi. `python3 pi5/pim483_player.py` starts the player from this checkout. The included systemd user unit uses the deployed paths under `~/PocketDrone-native` and `~/.local/lib/pocket-drone` and starts the player when the Pi user session starts.

## Hear a closer preview on your computer

Run `python3 render_preview.py` from this folder to create `PocketDrone-preview.wav`, then open the WAV in your usual audio player. The renderer follows the sketch's 32 kHz sample rate, wavetable oscillator shapes, note envelopes, drone swell, and scene randomization. Add `--seed 7` to render a repeatable scene, or `--seconds 60` to change the duration. This renders the sketch's digital signal, while your computer's sound hardware still determines the final playback tone and volume. It does not verify the Pico upload or Audio Pack.

## Bluetooth headphones

Plug a 3.5 mm Bluetooth audio transmitter into the pack's headphone jack, put it in transmit (TX) mode if switchable, then pair the headphones directly with the transmitter. A phone is optional and no app is required. The transmitter handles Bluetooth encoding and adds some playback delay. Charge it according to its manual. An example is the [Twelve South AirFly SE](https://support.twelvesouth.com/en-US/airfly-se-bose-quickstart-guide-403765).
