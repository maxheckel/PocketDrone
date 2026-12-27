# Pocket Drone

For the **battery-powered Bluetooth prototype**, see [Pocket Drone Mini](mini/README.md). The same sketch now supports the Adafruit ESP32 Feather V2 and the original ESP32-DevKitM-1. The instructions below cover the wired Pico 2.

A pocket-sized headphone synth for the Raspberry Pi Pico 2. Power it over USB and it starts playing. Tap **BOOTSEL** once while it plays to switch to another of ten electronic styles. Each song rolls its own tonic, scale, tempo (60–180 BPM across the styles) and meter (3/4, 4/4, 5/4, 6/8 or 7/8).

Each drone has two to four layers. Each layer blends two waveforms at the same pitch. At the start of each bar, notes shared with the next chord keep ringing and the others move to nearby chord tones. A gentle pulse follows the meter, including the 2+2+3 grouping in 7/8. The layers fade to silence together and return over several bars. Faster tempos favor shorter swells.

Tap twice quickly to raise the volume or tap twice about a second apart to lower it. Each follow-up tap within 320 milliseconds raises the volume by 10 points and plays a high beep. Slower follow-ups within 1.5 seconds lower it by 10 points and play a low beep. A single tap starts the song change after 1.5 seconds. Playback starts at 80% volume.

Hold **BOOTSEL** for about 0.7 seconds to pause. Press it again to resume the same song from where you left off.

## Hear the instruments

- [Musical flourishes](output/audio/Pocket-Drone-flair.mp3) opens with House. Listen for the brief stop at 0:14, a bass walk at 0:23 and a rising chord at 0:30. Relaxed Drum & bass starts at 0:32, followed by a UK garage performance from the simulated board at 0:48. The clips have short fades and level adjustments.
- [Relaxed arrangements](output/audio/Pocket-Drone-chill.mp3) includes four web tracks, then two firmware simulations at 0:48. Each 12-second clip has a short fade and a level adjustment for comparison.
- [Web player reel](output/audio/Pocket-Drone-voices.mp3) opens with three different House songs, then plays the other nine styles. Each excerpt lasts 12 seconds.
- [Firmware reel](output/audio/Pocket-Drone-firmware.mp3) plays ten excerpts rendered on a computer by the same C++ sketch that runs on both boards. The reel adds 3.9 dB to the default 80% playback level.

Each song builds three to five four-bar motifs around a progression. The lead, its answering part, the bass and the chords share one of 17 scales, including Hirajoshi, In Sen and whole tone. The style shapes the drum patterns, swing, bass movement and how the hook returns. Songs run for 5–15 minutes. The boards fade down at the end of a phrase and bring up the next song. The browser carries a held note across the change.

Every few bars, a player can harmonize the lead, echo the opening motif over a new chord, play an arpeggio or walk the bass into the next root. The band can also pause for a beat and let one note lead it back in. Each song favors one of these gestures and avoids playing the same one twice in a row. The fills leave room for singing. Relaxed tracks space them farther apart and skip the stops. Shared web links preserve these choices.

The browser and boards share 32 instrument designs. Each uses two layers with independent envelopes, so a short mallet strike can fade away while a softer note rings out. Every song varies the harmonics, attack, tuning, filter and balance of the layers. The arrangement favors different sound families for the melody, reply and chords. Each part slowly changes brightness over 16 or 32 bars.

About three songs in ten get a more relaxed performance, especially in Deep house and Downtempo. The song keeps its BPM and meter. A softer half-time backbeat sits under staggered chords, sustained bass notes and a shorter call before the original answer. The bass leads the drums back into fuller sections. Even an energetic track can open up briefly during a breakdown.

The melody and chords can pass through a slow stereo chorus or tremolo that moves across the stereo field. The soloists can also send a phrase into three progressively darker dotted echoes that alternate sides. These effects enter for two or four whole bars. The shorter phaser, wah, delay and reverb treatments still appear. A shared web link recreates the same feel and effects with this version of the composer.

In most styles the backing chords dip briefly on the kick. House keeps them level. Drums stay dry throughout. The boards synthesize at 32 kHz with up to four melody notes, two bass notes and seven backing notes at once, plus percussion, drone and singing. The two platforms use their own random draws, sequencing and audio engines, so expect different performances of the same styles.

## Waveform options

Use these options to choose the waveform source for the lead, bass and drone. The answering part follows the lead’s waveform setting.

| Player | Mixed (default) | Always generated | Presets only |
| --- | --- | --- | --- |
| Web address | `?voices=mixed` | `?voices=generated` | `?voices=presets` |
| Python renderer | `--voices mixed` | `--voices generated` | `--voices presets` |
| Pi 5 environment variable | `POCKET_DRONE_VOICES=mixed` | `POCKET_DRONE_VOICES=generated` | `POCKET_DRONE_VOICES=presets` |
| Pico and Feather sketch, set `generatedVoicePercent` before compiling | 50 | 100 | 0 |

The web, Pi 5, Feather and Pico 2 players generate a new singer for each song. The voice keeps its register preference, vowel resonances, brightness, harmonic balance, breath, vibrato speed and depth, pitch glide and softness across phrases. A low lead leaves room for a higher singer. Slow songs allow longer slides between notes. These settings come from the song itself, so the same web link brings back the same singer.

Each phrase starts on a beat and follows the current melody. The first phrase waits a randomly chosen 6–20 seconds before entering. If you edit the web lyric tables, run `node scripts/generate-pico-lyrics.cjs` to refresh the boards' pronunciation tables before compiling.

## Assemble

- Raspberry Pi Pico 2 with soldered headers and a [Pimoroni Pico Audio Pack, PIM544](https://shop.pimoroni.com/products/pico-audio-pack). Align the pack's USB-end marking with the Pico's USB connector. The pack handles digital-to-analog conversion and headphone amplification.
- An optional external momentary button between GP15 (pin 20) and GND (pin 18) supports the same playback and volume controls. The sketch enables the internal pull-up.
- Set the pack to low gain and plug headphones into the headphone jack. Use USB for power. The Uno R3 is unnecessary for this build.

## Upload

For the **Pico 2**, hold BOOTSEL while connecting USB, release it, then copy [PocketDrone-Pico2.uf2](output/firmware/PocketDrone-Pico2.uf2) to the mounted board. The board restarts automatically. For the **Adafruit Feather ESP32 V2**, use the [Feather build](output/firmware/PocketDrone-Feather-V2.zip) with the instructions in the ZIP or follow the [Arduino IDE steps](mini/README.md). Both targets compile and the sketch has been tested on a computer. Playback of this revision still needs verification on the devices.

### Build the Pico 2 sketch from source

In Arduino IDE settings add this board manager URL:
`https://github.com/earlephilhower/arduino-pico/releases/download/global/package_rp2040_index.json`

Install **Raspberry Pi Pico/RP2040/RP2350** by Earle F. Philhower in Boards Manager. Select **Raspberry Pi Pico 2** under that board package, open PocketDrone.ino, connect the Pico 2 with a USB data cable, select its port and upload. For a first upload, hold BOOTSEL while plugging in the Pico 2, release it, and select the UF2 board/port. Audio starts automatically after reboot.

The sketch uses the core's I2S library with GP9 data, GP10 bit clock, GP11 word select and GP22 active-low mute. An existing audio shield may be reusable depending on its interface, signal voltage and headphone output. Identify its model before connecting it.

## Web preview

Open `public/index.html` in your browser. For Laravel Forge, use an HTML site with `/public` as the web directory.

The web player generates the score and sound locally, with no samples or music service.

**Style** is automatic by default. Both **Randomize** and the next automatic song choose a different style from the current one. Open the song settings and pick a style to keep it across tracks. The editor previews its tempo, meter and scale while respecting any settings you already fixed.

`public/web-score.js` generates a progression and three to five four-bar motifs for each song. Style guides the harmony, melodic phrasing, bass motion and the way the theme returns. Automatic tempos range from 60 to 180 BPM across the ten styles. Manual settings allow all 48–240 BPM in every style.

`public/performance.js` synthesizes the instruments. Listen for the shifting bass filter in Acid house, octave jumps in Synthwave and arpeggios that build from eighths to sixteenths in Trance. `public/style-drums.js` writes dry percussion for the selected meter, from four-on-the-floor kicks to swung two-step rhythms and fast breaks.

Each song lasts 5–15 minutes. The last phrase returns to the theme, and a held note connects the songs without two drum patterns playing over each other.

Click the song values or the sliders icon in the bottom bar to edit the music. Type a tempo or drag the slider (48–240 BPM), choose a time signature (3/4, 4/4, 5/4, 6/8 or 7/8), tap a piano key, and pick a scale. The dots on the keyboard show the notes in that scale. Applying new values restarts the arrangement with the same seed and landscape. A paused player stays paused.

Changing a value sets it to **Fixed**. To keep a value you already like without restarting the song, tap **Auto** beside it and then **Apply**. **Randomize** and automatic song changes keep fixed choices and generate everything else. Tap **Fixed** to return one value to its original generated choice, or **Reset to auto** for all five, then apply. Shared links and track history include the fixed choices.

To share a song, copy the full web address while it plays. The `#song=` part recreates the track from the beginning, including the instruments, arrangement, lyrics, effects, length, and landscape. Both listeners need the same version of the composer to hear the same arrangement. Older links still open with their original seeds and landscape. Older links can sound different after updates to the instrument bank or composer. A listener may need to press **Play**. Each listener gets a new random song when it ends. **Randomize** and track changes update the address automatically. If you opened a local HTML file, use the hosted site's address with the same `#song=` suffix to share it with someone else.

Use your keyboard's **Play/Pause** key to pause or resume, **Next Track** to generate a new song, and **Previous Track** to restart the preceding song with its original landscape. You can go back up to 20 tracks, including automatic song changes. History stays in this tab and survives reloads when session storage is available. Skipping while paused keeps playback paused.

The browser adds a quiet synthesized voice that sings generated words and short lyrics in the song's scale. A new song brings a new landscape, with a roughly 42-second dissolve for automatic changes and a short dissolve when you click Randomize. The playback controls show the current style, tonic, scale, tempo and meter.

The web and Pi 5 players share 20 procedurally drawn landscapes. They include a lakeside station, tidal gates, salt flats, a willow marsh, a stone viaduct, a bamboo inlet, an empty beach, offshore turbines and misty limestone peaks. Walkers travel alone or in groups of two or three. Each island gets its own residents with distinct clothes, heights and walking rhythms. Fireflies appear in about a quarter of scenes and stay for the song. A sailboat crosses about once every two minutes on average. Each crossing gets its own hull, sails, colors and curved route downwind. Waves slide up the shore and recede, leaving foam behind. These animations use the playback clock and pause with the music.

## Raspberry Pi 5 and Pirate Audio PIM483

The native player in `pi5/` shares the web preview's landscape code and uses the earlier arrangement. It runs offline and sends music to the PIM483 line output. The LCD shows the artwork, key, BPM, meter, and scale. Use **A** to randomize and **B** to pause or resume. **X/Y** adjust the active output's system volume in 5-point steps, and the LCD shows that volume. The player starts with the output's saved system volume.

Hold **B** for two seconds to open Bluetooth audio. Put the headphones into pairing mode, browse with **X/Y**, and press **A** to connect. Choose **Wired · PIM483** to return to the line output. Bluetooth playback uses the Pi's built-in radio with BlueZ and PipeWire.

Enable `dtparam=spi=on`, `dtoverlay=hifiberry-dac`, and `gpio=25=op,dh` in the Pi's boot config. The player uses Node.js 22 or newer, PipeWire, and the `PIL`, `spidev`, and `lgpio` Python modules. Install the locked Node dependencies with `npm ci --prefix pi5` during setup, or transfer a matching Linux ARM64 install to an offline Pi. `python3 pi5/pim483_player.py` starts the player from this checkout. The included systemd user unit uses the deployed paths under `~/PocketDrone-native` and `~/.local/lib/pocket-drone` and starts the player when the Pi user session starts.

## Earlier Python preview

Run `python3 render_preview.py` from this folder to create `PocketDrone-preview.wav`. The Python renderer makes a 32 kHz stereo instrumental preview of the earlier arrangement. Use the firmware reel above for the current electronic styles. Run `python3 render_preview.py --seed 41 --seconds 64` to recreate the included F♯ minor blues preview at 107 BPM. The lead climbs an octave around 7 seconds and another around 11 seconds. The bass takes the hook at 16 seconds. Listen for the lead returning to its opening octave around 43 seconds. Keep the seed and switch between `--voices presets` and `--voices generated` to hear the same performance with different instruments. Omit the seed for a new song. Each player has its own random number generator. The web, Pi and Pico versions also synthesize vocals.

## Checks without audio hardware

- After editing `public/instruments.js` or the style palettes in `public/web-score.js`, run `node scripts/generate-instruments.cjs` to rebuild `InstrumentBank.h`. Run `node scripts/generate-instruments.cjs --check` to detect stale tables.
- Run `c++ -std=c++17 -O2 -I. scripts/check-score.cpp -o /tmp/check-score && /tmp/check-score` to check the firmware sequencer across styles, keys, meters and scales.
- Run `node scripts/check-web-music.cjs` to check the web score across all key, scale and meter combinations and 500 random songs.
- Open `scripts/check-web-audio.html` in a desktop browser to render eleven minutes offline and check transitions, source cleanup, clipping and gaps.
- Run `node scripts/check-track-history.cjs` to verify shared links, automatic changes and replay in a fresh tab.
- Run `node scripts/check-groove.cjs` to check 500 songs from the Pi composer.
- Run `python3 -B scripts/check-preview.py` to check the instrumental arrangement at every tempo from 48 through 240 BPM.
- Run `node scripts/check-shore.cjs` to check boat movement, reflections, waves and firefly frequency.

## Bluetooth headphones

Plug a 3.5 mm Bluetooth audio transmitter into the pack's headphone jack, put it in transmit (TX) mode if switchable, then pair the headphones directly with the transmitter. A phone is optional and no app is required. The transmitter handles Bluetooth encoding and adds some playback delay. Charge it according to its manual. An example is the [Twelve South AirFly SE](https://support.twelvesouth.com/en-US/airfly-se-bose-quickstart-guide-403765).
