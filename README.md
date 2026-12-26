# Pocket Drone

For the **battery-powered Bluetooth prototype**, see [Pocket Drone Mini](mini/README.md). The same sketch now supports the Adafruit ESP32 Feather V2 and the original ESP32-DevKitM-1. The instructions below cover the wired Pico 2.

A pocket-sized headphone synth for the Raspberry Pi Pico 2. Power it over USB and it starts playing. Tap **BOOTSEL** once while it plays for a new tonic, scale, tempo (48–240 quarter-note BPM), and time signature (3/4, 4/4, 5/4, 6/8, or 7/8). The drums regroup with each meter.

Each drone has two to four layers. Each layer blends two waveforms at the same pitch. At the start of each bar, notes shared with the next chord keep ringing and the others move to nearby chord tones. A gentle pulse follows the meter, including the 2+2+3 grouping in 7/8. The layers fade to silence together and return over several bars. Faster tempos favor shorter swells.

Tap twice quickly to raise the volume or tap twice about a second apart to lower it. Each follow-up tap within 320 milliseconds raises the volume by 10 points and plays a high beep. Slower follow-ups within 1.5 seconds lower it by 10 points and play a low beep. A single tap starts the song change after 1.5 seconds. Playback starts at 80% volume.

Hold **BOOTSEL** for about 0.7 seconds to pause. Press it again to resume the same song from where you left off.

Each song generates a syncopated bass riff and a two-bar drum groove. The kick and bass share a pickup. Two short guitar parts answer in gaps in the lead. The bell follows a cycle of three or five eighth notes and leaves room for the snare and horns. The snare plays one short burst, and the hi-hat rests on snare hits. Faster songs have fewer extra drum hits. All of these sounds come from the synth.

The lead and bass share one of 17 scales, including Hirajoshi, In Sen, Iwato, whole tone, Hungarian minor, and double harmonic. Each song generates three to five motifs of two to four bars each. The synth tries several new rhythms and pitch contours, favoring singable intervals and syncopation against that song's kick and bass. A lead note can slip a sixteenth behind a busy beat. At fast tempos the synth only does this when the next note leaves room.

The opening riff starts in the first bar. A second instrument picks up its rhythm with a melody of its own. Each motif brings back the opening interval over a chord change, then lands on a chord tone. When a riff returns, its answer moves up or down the scale and gradually comes home. The bass can walk toward the first chord of the next riff, even as the middle sections reshuffle.

Listen for the horns taking over the lead's last bar before a breakdown or on a repeated riff. On alternating breakdowns the lead rests for a bar while the bass plays the hook. The singer borrows a phrase from the current melody, keeping the whole line in one register.

The lead opens in one of four octaves, avoiding the previous song's starting octave. On each pass it climbs or descends one or two octaves toward the returning theme, then comes home. Changes happen one octave at a time between phrases. The bass can hold its register or shift between two octaves, staying below the lead when they play together. The drone chooses its own register.

Each song varies note lengths, drum density, and the timing and strength of stereo echoes. Quarter-note meters get a little swing. Songs play for a randomly chosen 5–15 minutes, then begin fading on a downbeat. Tap BOOTSEL to start a new song sooner.

## Instrument sounds and effects

The lead and bass each get a different way to play their notes. Listen for a short pluck, a sustained reed sound, a slow swell, or a ringing overtone. Each part changes style between songs. The attack, note length, and blend of two waveforms vary within each style. The lead filter opens during swells and softens the other attacks. Below C2 the bass adds two quiet upper octaves to help the notes carry on small speakers.

By default the lead, bass and drone each have an independent 50% chance of getting freshly generated waveforms. The synth shapes the harmonics to fit the playing style, varying their strength and sign while keeping a strong fundamental in the bass. Preset sounds come from six families with 18 shapes, including 12 suitable for bass. The same riff keeps its sound when it returns.

The lead, guitars, horns and drone occasionally share a phaser, wah, beat-timed delay or reverb. Each effect fades in and out over one or two bars. The next effect waits two to five bars, while the previous echoes decay. The bass and vocals stay out of this effects mix. All percussion goes straight to the dry mix, including the bell.

Use these options to choose the waveform source for the lead, bass and drone. The rest of the band keeps its usual sounds.

| Player | Mixed (default) | Always generated | Presets only |
| --- | --- | --- | --- |
| Web address | `?voices=mixed` | `?voices=generated` | `?voices=presets` |
| Python renderer | `--voices mixed` | `--voices generated` | `--voices presets` |
| Pi 5 environment variable | `POCKET_DRONE_VOICES=mixed` | `POCKET_DRONE_VOICES=generated` | `POCKET_DRONE_VOICES=presets` |
| Pico sketch, set `generatedVoicePercent` before compiling | 50 | 100 | 0 |

The web, Pi 5 and Pico 2 players generate a new singer for each song. The voice keeps its register preference, vowel resonances, brightness, harmonic balance, breath, vibrato speed and depth, pitch glide and softness across phrases. A low lead leaves room for a higher singer. Slow songs allow longer slides between notes. These settings come from the song itself, so the same web link brings back the same singer.

Each phrase starts on a beat and follows the current melody. The first phrase waits a randomly chosen 6–20 seconds before entering. If you edit the web lyric tables, run `node scripts/generate-pico-lyrics.cjs` to refresh the Pico's pronunciation tables before compiling.

## Assemble

- Raspberry Pi Pico 2 with soldered headers and a [Pimoroni Pico Audio Pack, PIM544](https://shop.pimoroni.com/products/pico-audio-pack). Align the pack's USB-end marking with the Pico's USB connector. The pack handles digital-to-analog conversion and headphone amplification.
- An optional external momentary button between GP15 (pin 20) and GND (pin 18) supports the same playback and volume controls. The sketch enables the internal pull-up.
- Set the pack to low gain and plug headphones into the headphone jack. Use USB for power. The Uno R3 is unnecessary for this build.

## Upload

In Arduino IDE settings add this board manager URL:
`https://github.com/earlephilhower/arduino-pico/releases/download/global/package_rp2040_index.json`

Install **Raspberry Pi Pico/RP2040/RP2350** by Earle F. Philhower in Boards Manager. Select **Raspberry Pi Pico 2** under that board package, open PocketDrone.ino, connect the Pico 2 with a USB data cable, select its port and upload. For a first upload, hold BOOTSEL while plugging in the Pico 2, release it, and select the UF2 board/port. Audio starts automatically after reboot.

The sketch uses the core's I2S library with GP9 data, GP10 bit clock, GP11 word select and GP22 active-low mute. An existing audio shield may be reusable depending on its interface, signal voltage and headphone output. Identify its model before connecting it.

## Web preview

Open `public/index.html` in your browser. For Laravel Forge, use an HTML site with `/public` as the web directory.

The web player is the test bed for the next version of the music. It generates the score and sound locally, with no samples or music service. The hardware players still use their existing arrangements and instruments.

**Style** is automatic by default. Both **Randomize** and the next automatic song choose a different style from the current one. Open the song settings and pick a style to keep it across tracks. The editor previews its tempo, meter and scale while respecting any settings you already fixed.

[Listen to the electronic styles](output/audio/Pocket-Drone-electronic.mp3) in 15-second chapters. The reel opens with House, Deep house, UK garage, Techno and Acid house. The second half covers Trance, Breakbeat, Drum & bass, Synthwave and Downtempo.

`public/web-score.js` generates a progression and three to five four-bar motifs for each song. Style guides the harmony, melodic phrasing, bass motion and the way the theme returns. Automatic tempos range from 60 to 180 BPM across the ten styles. Manual settings allow all 48–240 BPM in every style.

`public/performance.js` synthesizes the instruments. Listen for the shifting bass filter in Acid house, octave jumps in Synthwave and arpeggios that build from eighths to sixteenths in Trance. `public/style-drums.js` writes dry percussion for the selected meter, from four-on-the-floor kicks to swung two-step rhythms and fast breaks.

Each song lasts 5–15 minutes. The last phrase returns to the theme, and a held note connects the songs without two drum patterns playing over each other.

Click the song values or the sliders icon in the bottom bar to edit the music. Type a tempo or drag the slider (48–240 BPM), choose a time signature (3/4, 4/4, 5/4, 6/8 or 7/8), tap a piano key, and pick a scale. The dots on the keyboard show the notes in that scale. Applying new values restarts the arrangement with the same seed and landscape. A paused player stays paused.

Changing a value sets it to **Fixed**. To keep a value you already like without restarting the song, tap **Auto** beside it and then **Apply**. **Randomize** and automatic song changes keep fixed choices and generate everything else. Tap **Fixed** to return one value to its original generated choice, or **Reset to auto** for all five, then apply. Shared links and track history include the fixed choices.

To share a song, copy the full web address while it plays. The `#song=` part recreates the track from the beginning, including the instruments, arrangement, lyrics, effects, length, and landscape. Both listeners need the same version of the composer to hear the same arrangement. Older links still open with their original seeds and landscape. House keeps its original style number. The other nine slots now play electronic styles. A listener may need to press **Play**. Each listener gets a new random song when it ends. **Randomize** and track changes update the address automatically. If you opened a local HTML file, use the hosted site's address with the same `#song=` suffix to share it with someone else.

Use your keyboard's **Play/Pause** key to pause or resume, **Next Track** to generate a new song, and **Previous Track** to restart the preceding song with its original landscape. You can go back up to 20 tracks, including automatic song changes. History stays in this tab and survives reloads when session storage is available. Skipping while paused keeps playback paused.

The browser adds a quiet synthesized voice that sings generated words and short lyrics in the song's scale. A new song brings a new landscape, with a roughly 42-second dissolve for automatic changes and a short dissolve when you click Randomize. The playback controls show the current style, tonic, scale, tempo and meter.

The web and Pi 5 players share 20 procedurally drawn landscapes. They include a lakeside station, tidal gates, salt flats, a willow marsh, a stone viaduct, a bamboo inlet, an empty beach, offshore turbines and misty limestone peaks. Walkers travel alone or in groups of two or three. Each island gets its own residents with distinct clothes, heights and walking rhythms. Fireflies appear in about a quarter of scenes and stay for the song. A sailboat crosses about once every two minutes on average. Each crossing gets its own hull, sails, colors and curved route downwind. Waves slide up the shore and recede, leaving foam behind. These animations use the playback clock and pause with the music.

## Raspberry Pi 5 and Pirate Audio PIM483

The native player in `pi5/` shares the web preview's playback clock, synth core and landscape code. It runs offline and sends music to the PIM483 line output. The LCD shows the artwork, key, BPM, meter, and scale. Use **A** to randomize and **B** to pause or resume. **X/Y** adjust the active output's system volume in 5-point steps, and the LCD shows that volume. The player starts with the output's saved system volume.

Hold **B** for two seconds to open Bluetooth audio. Put the headphones into pairing mode, browse with **X/Y**, and press **A** to connect. Choose **Wired · PIM483** to return to the line output. Bluetooth playback uses the Pi's built-in radio with BlueZ and PipeWire.

Enable `dtparam=spi=on`, `dtoverlay=hifiberry-dac`, and `gpio=25=op,dh` in the Pi's boot config. The player uses Node.js 22 or newer, PipeWire, and the `PIL`, `spidev`, and `lgpio` Python modules. Install the locked Node dependencies with `npm ci --prefix pi5` during setup, or transfer a matching Linux ARM64 install to an offline Pi. `python3 pi5/pim483_player.py` starts the player from this checkout. The included systemd user unit uses the deployed paths under `~/PocketDrone-native` and `~/.local/lib/pocket-drone` and starts the player when the Pi user session starts.

## Hear a closer preview on your computer

Run `python3 render_preview.py` from this folder to create `PocketDrone-preview.wav`. The Python renderer makes a 32 kHz stereo instrumental preview using the Pico's arrangement, waveforms, drum synthesis and room effects. Run `python3 render_preview.py --seed 41 --seconds 64` to recreate the included F♯ minor blues preview at 107 BPM. The lead climbs an octave around 7 seconds and another around 11 seconds. The bass takes the hook at 16 seconds. Listen for the lead returning to its opening octave around 43 seconds. Keep the seed and switch between `--voices presets` and `--voices generated` to hear the same performance with different instruments. Omit the seed for a new song. Each player has its own random number generator. The web, Pi and Pico versions also synthesize vocals.

## Checks without audio hardware

- Run `node scripts/check-web-music.cjs` to check the web score across all key, scale and meter combinations and 500 random songs.
- Open `scripts/check-web-audio.html` in a desktop browser to render eleven minutes offline and check transitions, source cleanup, clipping and gaps.
- Run `node scripts/check-track-history.cjs` to verify shared links, automatic changes and replay in a fresh tab.
- Run `node scripts/check-groove.cjs` to check 500 songs from the Pi composer.
- Run `python3 -B scripts/check-preview.py` to check the instrumental arrangement at every tempo from 48 through 240 BPM.
- Run `node scripts/check-shore.cjs` to check boat movement, reflections, waves and firefly frequency.

## Bluetooth headphones

Plug a 3.5 mm Bluetooth audio transmitter into the pack's headphone jack, put it in transmit (TX) mode if switchable, then pair the headphones directly with the transmitter. A phone is optional and no app is required. The transmitter handles Bluetooth encoding and adds some playback delay. Charge it according to its manual. An example is the [Twelve South AirFly SE](https://support.twelvesouth.com/en-US/airfly-se-bose-quickstart-guide-403765).
