'use strict';
/* Gale Courier — all sound is synthesised with WebAudio; no audio files. */
window.GC = window.GC || {};

GC.Sound = (function () {
  let ctx = null, master = null, engineOsc = null, engineGain = null, propGain = null;
  let muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    return true;
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol || 0.2, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, filterFreq, delay) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + (delay || 0);
    const len = Math.max(1, (ctx.sampleRate * dur) | 0);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterFreq || 800;
    const g = ctx.createGain(); g.gain.value = vol || 0.3;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0);
  }

  return {
    unlock() { ensure(); },
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    startEngine() {
      if (!ensure() || engineOsc) return;
      engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 62;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
      engineGain = ctx.createGain(); engineGain.gain.value = 0.0;
      engineOsc.connect(lp); lp.connect(engineGain); engineGain.connect(master);
      engineOsc.start();
      // Propeller chop: amplitude-modulated noise.
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 300; bp.Q.value = 0.7;
      propGain = ctx.createGain(); propGain.gain.value = 0.0;
      src.connect(bp); bp.connect(propGain); propGain.connect(master);
      src.start();
    },
    engine(throttle, speed, boosting) {
      if (!ctx || !engineOsc) return;
      const f = 52 + throttle * 58 + (boosting ? 26 : 0);
      engineOsc.frequency.setTargetAtTime(f, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(muted ? 0 : 0.028 + throttle * 0.045, ctx.currentTime, 0.1);
      if (propGain) propGain.gain.setTargetAtTime(muted ? 0 : 0.012 + Math.min(0.05, speed * 0.00035), ctx.currentTime, 0.1);
    },
    stopEngine() {
      if (engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
      if (propGain && ctx) propGain.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
    },
    click() { ensure(); tone(660, 0.07, 'triangle', 0.15, 880); },
    ring(combo) {
      const base = 523 * Math.pow(1.059, Math.min(8, combo));
      tone(base, 0.34, 'sine', 0.24);
      tone(base * 1.5, 0.4, 'sine', 0.18, null, 0.07);
      tone(base * 2, 0.5, 'triangle', 0.12, null, 0.14);
    },
    centre() { tone(1318, 0.22, 'triangle', 0.2); tone(1760, 0.34, 'triangle', 0.16, null, 0.08); },
    pickup() { tone(880, 0.12, 'square', 0.07, 1320); tone(1320, 0.18, 'square', 0.06, null, 0.09); },
    thud() { noise(0.28, 0.5, 300); tone(70, 0.3, 'sine', 0.4, 38); },
    boom() { noise(0.9, 0.8, 500); tone(55, 1.0, 'sine', 0.55, 26); noise(0.5, 0.4, 1600, 0.05); },
    stall() { tone(1180, 0.13, 'square', 0.06); tone(1180, 0.13, 'square', 0.06, null, 0.18); },
    count() { tone(440, 0.12, 'triangle', 0.18); },
    fanfare() {
      [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
        tone(f, 0.42, 'triangle', 0.22, null, i * 0.16));
      noise(0.6, 0.08, 6000, 0.2);
    },
    sad() { [392, 370, 349, 311].forEach((f, i) => tone(f, 0.55, 'triangle', 0.2, null, i * 0.3)); }
  };
})();
