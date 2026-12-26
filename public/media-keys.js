// Suspending a Web Audio context can drop the keyboard's media session.
// A single off-page audio element gives the browser a player it can resume.
function createSessionAudio() {
  // Eight seconds of unsigned 8-bit PCM silence at 8 kHz.
  const samples = 8 * 8000;
  const wav = new Uint8Array(44 + samples);
  const header = new DataView(wav.buffer);
  wav.set(new TextEncoder().encode('RIFF    WAVEfmt '));
  header.setUint32(4, 36 + samples, true);
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 1, true);
  header.setUint32(24, 8000, true);
  header.setUint32(28, 8000, true);
  header.setUint16(32, 1, true);
  header.setUint16(34, 8, true);
  wav.set(new TextEncoder().encode('data'), 36);
  header.setUint32(40, samples, true);
  wav.fill(128, 44);
  const element = new Audio(URL.createObjectURL(new Blob([wav], { type: 'audio/wav' })));
  element.loop = true;
  // WebKit reads the loop in ranges, including after loadeddata. Keep this
  // single URL alive across songs and when restoring from the page cache.
  window.addEventListener('pagehide', event => {
    if (!event.persisted) URL.revokeObjectURL(element.src);
  });
  return element;
}

function setupMediaKeys(actions) {
  const session = navigator.mediaSession;
  const keys = new Map([
    ['MediaPlayPause', 'toggle'],
    ['MediaPlay', 'play'],
    ['MediaPause', 'pause'],
    ['MediaTrackNext', 'nexttrack'],
    ['MediaTrackPrevious', 'previoustrack']
  ]);

  // Some browsers deliver the same press to both the page and the OS session.
  let last;
  function dispatch(action, event) {
    const now = performance.now();
    const source = event ? 'keyboard' : 'session';
    const control = action === 'play' || action === 'pause' ? 'toggle' : action;
    if (last && last.control === control && last.source !== source && now - last.time < 180) {
      last = undefined;
      return;
    }
    last = { control, source, time: now };
    actions[action](event);
  }

  if (session) {
    for (const action of ['play', 'pause', 'nexttrack', 'previoustrack']) {
      try {
        session.setActionHandler(action, () => dispatch(action));
      } catch {
        // Browser support varies by action.
      }
    }
  }
  document.addEventListener('keydown', event => {
    const action = keys.get(event.key) ?? keys.get(event.code);
    if (!action || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    if (!event.repeat) dispatch(action, event);
  });

  if (!session) return () => {};
  // The music is continuous. Don't show the helper's short loop as a seek bar.
  try {
    session.setPositionState?.({ duration: Infinity });
  } catch {
    // Some implementations only support finite durations.
  }
  let media;
  return state => {
    session.playbackState = state;
    if (state !== 'playing') {
      media?.pause();
      return;
    }
    try {
      media ??= createSessionAudio();
      if (media.paused) media.play().catch(() => {});
    } catch {
      // Page-level keyboard controls still work if the helper is unavailable.
    }
  };
}
