// All sound is synthesised, so there are no audio files to load.
export function createAudio(startMuted) {
  let ctx = null;
  let master = null;
  let noise = null;
  let muted = startMuted;
  let paused = false;
  let lastKnock = 0;

  const applyVolume = () => {
    if (master) master.gain.setTargetAtTime(muted || paused ? 0 : 0.7, ctx.currentTime, 0.01);
  };

  function unlock() {
    if (!ctx) {
      const Ctx = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctx) return;
      ctx = new Ctx();
      master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      applyVolume();
    }
    if (ctx.state !== 'running') ctx.resume();
  }

  function envelope(volume, length, at) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(volume, 0.0002), at + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    gain.connect(master);
    return gain;
  }
  function tone(from, to, length, volume, { type = 'sine', delay = 0 } = {}) {
    const at = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    osc.connect(envelope(volume, length, at));
    osc.start(at);
    osc.stop(at + length + 0.02);
  }
  function hiss(frequency, length, volume, { q = 1, delay = 0 } = {}) {
    const at = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = q;
    src.buffer = noise;
    src.connect(filter).connect(envelope(volume, length, at));
    src.start(at, Math.random() * 0.2);
    src.stop(at + length + 0.02);
  }

  const sounds = {
    putt(power) {
      tone(300 + power * 90, 130, 0.1, 0.35 + power * 0.4);
      tone(1900, 1200, 0.035, 0.08 + power * 0.12, { type: 'triangle' });
      hiss(2600, 0.03, 0.2 + power * 0.3);
    },
    wood(speed) {
      if (ctx.currentTime - lastKnock < 0.03) return;
      lastKnock = ctx.currentTime;
      const v = Math.min(1, speed / 900);
      const pitch = 0.94 + Math.random() * 0.12;
      tone(430 * pitch, 360 * pitch, 0.09, 0.08 + v * 0.5);
      tone(1080 * pitch, 980 * pitch, 0.045, 0.03 + v * 0.2);
      hiss(1700, 0.025, 0.04 + v * 0.35);
    },
    rubber(speed) {
      const v = Math.min(1, speed / 900);
      tone(170, 420, 0.07, 0.15 + v * 0.35, { type: 'triangle' });
      tone(420, 230, 0.17, 0.1 + v * 0.25, { delay: 0.05 });
    },
    sand(speed) { hiss(900, 0.22, 0.12 + Math.min(1, speed / 900) * 0.25, { q: 0.6 }); },
    lip() {
      tone(1250, 900, 0.05, 0.22, { type: 'triangle' });
      tone(1000, 700, 0.06, 0.16, { type: 'triangle', delay: 0.05 });
    },
    portal() {
      tone(280, 1150, 0.16, 0.2);
      tone(1150, 520, 0.24, 0.16, { delay: 0.11 });
      hiss(2400, 0.24, 0.12, { q: 3 });
    },
    press() {
      hiss(1500, 0.03, 0.3);
      tone(240, 150, 0.07, 0.3);
      [659, 988].forEach((f, i) => tone(f, f, 0.22, 0.15, { type: 'triangle', delay: 0.06 + i * 0.09 }));
    },
    sink() {
      [0, 0.07, 0.125, 0.165].forEach((delay, i) => tone(520 - i * 45, 330 - i * 30, 0.07, 0.4 - i * 0.07, { delay }));
      [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.32, 0.16, { type: 'triangle', delay: 0.24 + i * 0.075 }));
    },
    crown() { [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, f, 0.5, 0.1, { delay: 0.05 + i * 0.09 })); },
    fail() {
      tone(330, 300, 0.22, 0.28, { type: 'triangle' });
      tone(247, 185, 0.42, 0.28, { type: 'triangle', delay: 0.2 });
    },
  };

  return {
    unlock,
    get muted() { return muted; },
    setMuted(value) { muted = value; applyVolume(); },
    /** Silences the game during ads and while the tab is hidden. */
    setPaused(value) { paused = value; applyVolume(); },
    play(name, amount) { if (ctx && !muted && !paused) sounds[name](amount); },
  };
}
