(function () {
  const ns = (window.AxisInvaders = window.AxisInvaders || {});

  let ctx = null;
  let masterGain = null;

  function ensure() {
    if (!ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.25;
      masterGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freqStart, freqEnd, dur, type, gain) {
    const a = ensure();
    if (!a) return;
    const t0 = a.currentTime;
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(masterGain);
    osc.start(t0);
    osc.stop(t0 + dur);
  }

  function noise(dur, gain, lpf) {
    const a = ensure();
    if (!a) return;
    const t0 = a.currentTime;
    const buffer = a.createBuffer(1, Math.max(1, Math.floor(a.sampleRate * dur)), a.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = a.createBufferSource();
    src.buffer = buffer;
    const g = a.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    let node = src;
    if (lpf) {
      const filt = a.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = lpf;
      node.connect(filt);
      node = filt;
    }
    node.connect(g).connect(masterGain);
    src.start(t0);
    src.stop(t0 + dur);
  }

  function thump(t0, freq, dur, gain) {
    const a = ensure();
    if (!a) return;
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.5, t0);
    osc.frequency.exponentialRampToValueAtTime(freq, t0 + dur * 0.4);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(masterGain);
    osc.start(t0);
    osc.stop(t0 + dur);
  }

  // -- Sound effects (ZzFX, src/vendor/zzfx.js) -----------------------------
  // Each effect is a ZzFX parameter list (volume, randomness, frequency,
  // attack, sustain, release, shape, shapeCurve, slide, deltaSlide,
  // pitchJump, pitchJumpTime, repeatTime, noise, modulation, bitCrush, delay,
  // sustainVolume, decay, tremolo). Shapes: 0 sine, 1 triangle, 2 saw,
  // 3 tan, 4 noise, 5 square.
  const SFX = {
    shoot:    [0.32, 0.06, 980, 0, 0.012, 0.07, 1, 1.6, -42],                       // short descending zap
    explode:  [0.75, 0.12, 110, 0.004, 0.04, 0.26, 4, 1.3, -1, 0, 0, 0, 0, 1.1, 0, 0.25, 0, 0.6, 0.05],
    hurt:     [0.95, 0.04, 240, 0.004, 0.06, 0.32, 2, 2.2, -14, 0, 0, 0, 0, 0.7, 0, 0.45, 0, 0.5],
    bossHit:  [0.45, 0.12, 420, 0, 0.012, 0.07, 4, 1, 0, 0, 0, 0, 0, 0.35, 0, 0.2],
    bossDown: [1.25, 0.04, 68, 0.02, 0.35, 1.0, 4, 2.6, -1.4, 0, 0, 0, 0, 1.9, 0, 0.6, 0.12, 0.5, 0.2],
    clear:    [0.55, 0, 523, 0.01, 0.1, 0.22, 1, 1, 0, 0, 262, 0.09, 0.18, 0, 0, 0, 0.06] // rising arpeggio
  };
  // A few renders per effect (each with its own random pitch), so repeated
  // shots don't sound identical; rendering happens once, playback is cheap.
  const VARIANTS = 3;
  const cache = Object.create(null);

  function sfx(name) {
    const a = ensure();
    if (!a || typeof zzfxBuffer !== 'function') return;
    const list = cache[name] || (cache[name] = []);
    let buf;
    if (list.length < VARIANTS) {
      buf = zzfxBuffer(a, ...SFX[name]);
      list.push(buf);
    } else {
      buf = list[(Math.random() * list.length) | 0];
    }
    const src = a.createBufferSource();
    src.buffer = buf;
    src.connect(a.destination);
    src.start();
  }

  ns.audio = {
    enable: ensure,
    playShoot: () => sfx('shoot'),
    playHit: () => sfx('hurt'),
    playExplode: () => sfx('explode'),
    playBossHit: () => sfx('bossHit'),
    playBossDown: () => sfx('bossDown'),
    playClear: () => sfx('clear'),
    playStageMotif: (stageIdx) => {
      const a = ensure();
      if (!a) return;
      const t0 = a.currentTime;
      if (stageIdx === 0) {
        // Cage drama: low minor chord stab (A2, C3, E3)
        [110.0, 130.81, 164.81].forEach(f => {
          const osc = a.createOscillator();
          const g = a.createGain();
          osc.type = 'sawtooth';
          osc.frequency.value = f;
          g.gain.setValueAtTime(0.0, t0);
          g.gain.linearRampToValueAtTime(0.15, t0 + 0.02);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + 1.0);
          osc.connect(g).connect(masterGain);
          osc.start(t0);
          osc.stop(t0 + 1.05);
        });
      } else if (stageIdx === 1) {
        // BYD motor rev: rising sweep
        const osc = a.createOscillator();
        const g = a.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(80, t0);
        osc.frequency.exponentialRampToValueAtTime(420, t0 + 0.55);
        g.gain.setValueAtTime(0.0, t0);
        g.gain.linearRampToValueAtTime(0.22, t0 + 0.05);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.7);
        osc.connect(g).connect(masterGain);
        osc.start(t0);
        osc.stop(t0 + 0.75);
      } else {
        // Samba: 4 surdo beats with agogo on offbeats
        for (let i = 0; i < 4; i++) {
          thump(t0 + i * 0.22, 60, 0.18, 0.4);
          if (i === 1 || i === 3) {
            const f = i === 1 ? 880 : 660;
            tone(f, f, 0.08, 'square', 0.12);
          }
        }
      }
    }
  };
})();
