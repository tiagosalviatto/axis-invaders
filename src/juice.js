(function () {
  const ns = (window.AxisInvaders = window.AxisInvaders || {});

  // Game feel ("juice"), following common practice:
  // - Screen shake from "trauma" (Squirrel Eiserloh, GDC 2016 "Juicing Your
  //   Cameras With Math"): hits add trauma (0..1), shake = trauma², so small
  //   hits barely move the screen and big ones really do; trauma decays fast.
  //   Smooth pseudo-noise instead of random jumps. Off when the phone asks
  //   for reduced motion.
  // - Hitstop (Vlambeer, "The art of screenshake"): a few tens of ms of
  //   freeze on big impacts, timed in seconds (not frames).
  // - Hit flash: a white silhouette where an enemy died, for one beat.
  // - Floating score: "+10" rising and fading where points were earned.
  // - Haptics (Android; iOS doesn't expose vibration to web pages): short
  //   pulses, rate-limited so rapid kills don't turn into a constant buzz.
  // Everything here is cheap: no allocations per frame beyond short-lived
  // popups/flashes, no extra canvases except one cached silhouette per sprite.

  const MAX_SHAKE = 9;      // px at trauma 1 (logical canvas units)
  const MAX_ROLL = 0.018;   // radians at trauma 1
  const DECAY = 1.8;        // trauma lost per second
  const POPUP_LIFE = 0.7;
  const FLASH_LIFE = 0.09;
  const HAPTIC_GAP = 70;    // ms between vibrations

  const reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  let trauma = 0;
  let hitstop = 0;
  let time = 0;
  let lastHaptic = 0;
  const popups = [];
  const flashes = [];
  const silhouettes = new WeakMap();

  function silhouette(bitmap) {
    let c = silhouettes.get(bitmap);
    if (!c) {
      c = document.createElement('canvas');
      c.width = bitmap.width;
      c.height = bitmap.height;
      const g = c.getContext('2d');
      g.drawImage(bitmap, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      silhouettes.set(bitmap, c);
    }
    return c;
  }

  // Smooth noise in [-1, 1] from a few incommensurate sines (cheap, no table).
  function wobble(t, seed) {
    return (Math.sin(t * 37.1 + seed) * 0.5 + Math.sin(t * 61.7 + seed * 2.3) * 0.3 +
      Math.sin(t * 89.3 + seed * 4.1) * 0.2);
  }

  ns.juice = {
    reduced,

    shake(amount) { trauma = Math.min(1, trauma + amount); },
    freeze(seconds) { hitstop = Math.max(hitstop, seconds); },
    frozen() { return hitstop > 0; },

    popup(x, y, text, color) {
      if (popups.length > 24) popups.shift();
      popups.push({ x, y, text, color: color || '#FFD400', t: 0 });
    },

    flash(bitmap, x, y) {
      if (!bitmap) return;
      if (flashes.length > 24) flashes.shift();
      flashes.push({ img: silhouette(bitmap), x, y, t: 0 });
    },

    vibrate(pattern) {
      if (!navigator.vibrate || !document.documentElement.classList.contains('touch')) return;
      const now = performance.now();
      if (now - lastHaptic < HAPTIC_GAP) return;
      lastHaptic = now;
      try { navigator.vibrate(pattern); } catch (e) { /* ignore */ }
    },

    update(dt) {
      time += dt;
      if (hitstop > 0) hitstop = Math.max(0, hitstop - dt);
      if (trauma > 0) trauma = Math.max(0, trauma - DECAY * dt);
      for (const p of popups) p.t += dt;
      while (popups.length && popups[0].t > POPUP_LIFE) popups.shift();
      for (const f of flashes) f.t += dt;
      while (flashes.length && flashes[0].t > FLASH_LIFE) flashes.shift();
    },

    // New stage / back to menu: nothing carries over.
    reset() {
      trauma = 0; hitstop = 0;
      popups.length = 0; flashes.length = 0;
    },

    // Apply the camera shake to the world layer (call inside save/restore).
    applyShake(ctx, w, h) {
      if (reduced || trauma <= 0) return;
      const k = trauma * trauma;
      const ox = MAX_SHAKE * k * wobble(time, 1.3);
      const oy = MAX_SHAKE * k * wobble(time, 7.9);
      const rot = MAX_ROLL * k * wobble(time, 4.2);
      ctx.translate(w / 2 + ox, h / 2 + oy);
      ctx.rotate(rot);
      ctx.translate(-w / 2, -h / 2);
    },

    // Flashes + popups, drawn on the world layer (after particles).
    draw(ctx, game) {
      for (const f of flashes) {
        ctx.globalAlpha = 1 - f.t / FLASH_LIFE;
        ctx.drawImage(f.img, f.x | 0, f.y | 0);
      }
      ctx.globalAlpha = 1;
      for (const p of popups) {
        const k = p.t / POPUP_LIFE;
        // Rise fast then settle (ease-out), fade in the last part.
        const rise = 34 * (1 - (1 - k) * (1 - k));
        ctx.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
        const scale = k < 0.12 ? 0.7 + 2.5 * k : 1; // quick pop-in
        game.text(p.text, p.x, p.y - rise, Math.round(15 * scale), p.color);
      }
      ctx.globalAlpha = 1;
    }
  };
})();
