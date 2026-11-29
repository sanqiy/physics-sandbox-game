// Tiny synthesized sound effects, no audio files: a WebAudio oscillator and filtered
// noise, created on the first user gesture. Off until the player enables it.
export function createAudio() {
  let ctx = null;
  let master = null;
  let enabled = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!enabled || !ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, vol, cutoff) {
    if (!enabled || !ctx) return;
    const t = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t);
  }

  return {
    get enabled() { return enabled; },
    setEnabled(v) {
      enabled = !!v;
      if (enabled) unlock();
    },
    unlock,
    thud(strength) {
      tone(70 + strength * 30, 0.12, 'sine', 0.25 + strength * 0.5, 45);
      noise(0.08, 0.1 + strength * 0.2, 400);
    },
    snap() {
      noise(0.09, 0.35, 2400);
      tone(320, 0.06, 'square', 0.08, 140);
    },
    pop() {
      tone(520, 0.09, 'sine', 0.22, 880);
    },
    boom() {
      noise(0.7, 0.6, 900);
      tone(90, 0.5, 'sine', 0.5, 32);
    },
    win() {
      tone(523, 0.14, 'triangle', 0.25);
      setTimeout(() => tone(659, 0.14, 'triangle', 0.25), 130);
      setTimeout(() => tone(784, 0.28, 'triangle', 0.28), 260);
    },
  };
}
