// Scrapyard Tumble — synthesised sound. No audio files: every thud, snap,
// boom and jingle is built with the Web Audio API, so the game stays a set
// of static files with no network request.
export function createAudio() {
  let context = null;
  let enabled = true;

  function ensure() {
    if (!context) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        context = new AudioContext();
      } catch {
        context = null;
      }
    }
    if (context && context.state === 'suspended') context.resume();
    return context;
  }

  function noiseBuffer(duration) {
    const ctx = ensure();
    if (!ctx) return null;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function burst(buffer, volume, filterFreq, decay) {
    const ctx = ensure();
    if (!ctx || !buffer) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + decay);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();
    source.stop(ctx.currentTime + decay);
  }

  function tone(freq, volume, decay, type = 'sine', slideTo = null) {
    const ctx = ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + decay);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + decay);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + decay);
  }

  return {
    unlock() { ensure(); },
    get enabled() { return enabled; },
    toggle() { enabled = !enabled; return enabled; },
    thud(strength) {
      if (!enabled) return;
      burst(noiseBuffer(0.12), Math.min(0.5, strength * 0.02), 300, 0.12);
      tone(90, Math.min(0.3, strength * 0.012), 0.12, 'sine', 45);
    },
    snap() {
      if (!enabled) return;
      burst(noiseBuffer(0.08), 0.35, 2400, 0.08);
      tone(320, 0.15, 0.07, 'square', 120);
    },
    boom() {
      if (!enabled) return;
      burst(noiseBuffer(0.5), 0.6, 180, 0.5);
      tone(60, 0.4, 0.45, 'sine', 28);
    },
    clink() {
      if (!enabled) return;
      tone(1250, 0.08, 0.06, 'triangle', 900);
    },
    score() {
      if (!enabled) return;
      tone(660, 0.15, 0.09, 'sine');
      setTimeout(() => tone(880, 0.15, 0.12, 'sine'), 70);
    },
    win() {
      if (!enabled) return;
      const notes = [523, 659, 784, 1047];
      notes.forEach((freq, i) => setTimeout(() => tone(freq, 0.2, 0.25, 'triangle'), i * 110));
    },
    click() {
      if (!enabled) return;
      tone(700, 0.06, 0.04, 'square', 500);
    },
  };
}
