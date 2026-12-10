(function () {
  const ns = (window.AxisInvaders = window.AxisInvaders || {});

  // Co-op gameplay sync (see coop.js for rooms/lobby/screens).
  //
  // HOST: simulates everything as in solo, with the guest's ship as
  // game.partner. ~15 times a second it sends a snapshot: score, lives, the
  // enemy grid (offset + alive mask), bosses, bullets and the effects that
  // happened since the last one (explosions, sounds, flashes).
  //
  // GUEST: moves its own ship locally (no input lag) and draws its own shots
  // right away (cosmetic: hits are decided by the host). It sends `in` with its
  // position (when it moved, plus a 1 s keepalive) and any shots fired, at most
  // ~15 times a second. Everything else comes from the latest snapshot;
  // bullets keep flying between snapshots by velocity.
  //
  // Pause: either phone can pause. The guest numbers its pause requests and
  // the host echoes the last one it saw (`pe`), so a snapshot sent before the
  // host heard the request can't undo the guest's own pause.

  // 10 Hz each way keeps a room at ~20-25 messages/s (Supabase free tier:
  // 100/s per project). The guest extrapolates bullets and glides ships, so
  // it still looks smooth.
  const SNAP_EVERY = 1 / 10;
  const SNAP_EVERY_SLOW = 0.5;   // paused or intro: nothing is moving
  const INPUT_EVERY = 1 / 10;
  const PAUSE_RESEND = 0.5;      // guest re-sends an unconfirmed pause request
  const INPUT_KEEPALIVE = 1;
  const FOLLOW = 18;             // how fast remote ships/bosses glide to their target (1/s)
  const SHOT_BURST = 3;          // shots the host accepts in a burst (network jitter)
  const FX_MAX = 60;             // effects kept while snapshots can't be sent

  const r = Math.round;
  const r1 = (v) => Math.round(v * 10) / 10;
  const num = (v) => typeof v === 'number' && isFinite(v);

  // Sound effects the host may ask the guest to play (fx 's').
  const SOUNDS = {
    explode: 'playExplode', hit: 'playHit', bossHit: 'playBossHit',
    bossDown: 'playBossDown', clear: 'playClear'
  };

  function S() { return ns.STATES; }
  function isHost(game) { return game.mp && game.mp.role === 'host'; }
  function lagSeconds() { const a = ns.net.stats.rttAvg; return a ? Math.min(0.25, a / 2000) : 0; }

  // Register the network handlers for this room (called by coop.js).
  function attach(game, listen) {
    const mp = game.mp;
    mp.t.snap = 0;
    mp.t.input = 0;
    mp.t.keep = 0;
    mp.t.pauseRe = 0;
    mp.snapN = 0;      // host: snapshot counter / guest: last applied
    mp.pauseSeq = 0;   // guest: pause requests made / host: last one seen (echo)
    mp.pauseOn = false; // guest: what our latest request asked for
    mp.lastPe = 0;     // guest: latest echo seen in a snapshot
    mp.shots = [];     // guest: shots waiting for the next `in`
    if (mp.role === 'host') {
      listen(game, 'in', (p) => {
        const pt = game.partner;
        if (!pt) return;
        if (num(p.x) && num(p.y)) { pt.tx = p.x; pt.ty = p.y; }
        if (Array.isArray(p.s)) for (const s of p.s.slice(0, SHOT_BURST)) hostGuestShot(game, s);
      });
    } else {
      listen(game, 'snap', (p) => applySnap(game, p));
    }
  }

  // -- Host ------------------------------------------------------------------

  // The guest fired: spawn the real bullet (the host decides hits). Shots are
  // rate-limited by a small credit that refills on the wall clock at the ship's
  // fire rate, so a burst delayed by the network (or a slow host frame) still
  // gets through, but a faster-than-the-ship stream doesn't.
  function hostGuestShot(game, s) {
    const pt = game.partner;
    if (!pt || game.partnerDead || game.state !== S().PLAY || game.paused) return;
    if (!Array.isArray(s) || !num(s[0]) || !num(s[1])) return;
    const def = ns.ships.defs[game.partnerShip] || ns.ships.defs[ns.ships.DEFAULT];
    const now = performance.now();
    const refill = pt.lastShotAt ? (now - pt.lastShotAt) / (def.cooldownMax * 900) : SHOT_BURST;
    pt.shotCredit = Math.min(SHOT_BURST, (pt.shotCredit == null ? SHOT_BURST : pt.shotCredit) + refill);
    pt.lastShotAt = now;
    if (pt.shotCredit < 1) return;
    pt.shotCredit -= 1;
    const stage = ns.stages[game.stageIdx];
    // The guest's ship's volley, from where the guest fired it (no forward
    // jump: it follows the same path as the guest's own copy, so it hits the
    // same first enemy). The guest applies its shot cap; the credit above
    // limits the rate here.
    const vy = -540 * stage.bulletSpeedMul * def.bulletSpeedMul;
    for (const v of ns.ships.volley(def, s[0], s[1], vy)) {
      const b = new ns.entities.Bullet(v.x, v.y, v.vy, 'player', game.sprites.playerBullet, v.vx, v.dmg);
      b.pid = 1;
      game.bullets.push(b);
    }
  }

  // Each frame on the host: glide the guest's ship (drawing only; hits use the
  // latest reported position, see Game.partnerBox).
  function followPartner(game, dt) {
    const pt = game.partner;
    if (!pt) return;
    const k = Math.min(1, dt * FOLLOW);
    if (pt.tx != null) pt.x += (pt.tx - pt.x) * k;
    if (pt.ty != null) pt.y += (pt.ty - pt.y) * k;
  }

  function spriteKey(game, bmp) {
    if (!game.spriteKeys || game.spriteKeysFor !== game.sprites) {
      game.spriteKeys = new Map();
      game.spriteKeysFor = game.sprites;
      for (const k in game.sprites) {
        const v = game.sprites[k];
        if (v && typeof v === 'object' && 'width' in v) game.spriteKeys.set(v, k);
      }
    }
    return game.spriteKeys.get(bmp) || 'enemyBullet';
  }

  function buildSnap(game) {
    const grid = game.grid;
    let mask = '';
    for (const e of grid.enemies) mask += e.alive ? '1' : '0';
    const eb = [], pb = [];
    for (const b of game.bullets) {
      if (!b.alive) continue;
      if (b.owner === 'enemy') eb.push([r(b.x), r(b.y), r(b.vx), r(b.vy), spriteKey(game, b.bitmap)]);
      else if (b.pid !== 1) pb.push([r(b.x), r(b.y), r(b.vy), r(b.vx)]); // guest draws its own shots
    }
    return {
      n: ++game.mp.snapN,
      sg: game.stageIdx,
      sc: game.score,
      tm: r1(game.stageTime),
      pz: game.paused ? 1 : 0,
      pe: game.mp.pauseSeq,
      pl: [
        { x: r(game.player.x), y: r(game.player.y), lv: game.lives, a: game.dead ? 0 : 1,
          iv: game.invuln > 0 ? r1(game.invuln) : 0 },
        { lv: game.partnerLives, a: game.partnerDead ? 0 : 1,
          iv: game.partnerInvuln > 0 ? r1(game.partnerInvuln) : 0 }
      ],
      g: { ox: grid.ox, oy: grid.oy, m: mask },
      bo: game.bosses.map(b => ({
        k: b.behaviorKey, r: b.role || '', al: b.alive ? 1 : 0,
        x: r(b.x), y: r(b.y), hp: r1(b.hp), mx: b.maxHp,
        fl: b.flashTimer > 0 ? r1(b.flashTimer * 100) / 100 : 0,
        hg: b.hitGlow > 0 ? [r1(b.hitGlow * 100) / 100, r(b.hitX), r(b.hitY)] : null,
        sl: b.sirenLeft ? 1 : 0,
        bm: b.beam && (b.beam.state === 'warning' || b.beam.state === 'firing') ? [b.beam.state, r(b.beam.x)] : null
      })),
      eb, pb,
      fx: game.fxQueue
    };
  }

  // -- Guest -----------------------------------------------------------------

  // Shape check before touching game state: a malformed message is dropped
  // instead of leaving NaN/undefined behind for the next frame to trip on.
  function validSnap(s, game) {
    if (!s || !num(s.sc) || !num(s.tm) || !Array.isArray(s.pl) || s.pl.length < 2) return false;
    const h = s.pl[0], me = s.pl[1];
    if (!h || !me || !num(h.x) || !num(h.y) || !num(h.lv) || !num(me.lv)) return false;
    if (!s.g || !num(s.g.ox) || !num(s.g.oy) || typeof s.g.m !== 'string' ||
        s.g.m.length !== game.grid.enemies.length) return false;
    if (s.bo && !Array.isArray(s.bo)) return false;
    for (const b of s.bo || []) {
      if (!b || typeof b.k !== 'string' || !num(b.x) || !num(b.y) || !num(b.hp) || !num(b.mx)) return false;
    }
    const rows = (list, n) => list == null || (Array.isArray(list) &&
      list.every(e => Array.isArray(e) && e.slice(0, n).every(num) && e.length >= n));
    return rows(s.eb, 4) && rows(s.pb, 3);
  }

  function applySnap(game, s) {
    const mp = game.mp;
    if (!mp.started || !game.grid || !game.partner) return;
    if (game.state !== S().PLAY && game.state !== S().INTRO) return;
    if (typeof s.sg === 'number' && s.sg !== game.stageIdx) return; // from another stage
    if (!validSnap(s, game)) return;
    if (typeof s.n === 'number') {
      if (s.n <= mp.snapN && mp.snapN - s.n < 1000) return; // stale/out of order
      mp.snapN = s.n;
    }
    // Stage time only runs while the host plays: if we missed the "play"
    // screen change we're still on INTRO, so follow along right away.
    if (game.state === S().INTRO && s.tm > 0) { ns.input.clear(); game.state = S().PLAY; }
    game.score = s.sc;
    game.stageTime = s.tm;
    // Only once the host has seen our latest pause request.
    mp.lastPe = s.pe | 0;
    if (mp.lastPe >= mp.pauseSeq) game.paused = !!s.pz;

    const host = s.pl[0], me = s.pl[1];
    game.partner.tx = host.x;
    game.partner.ty = host.y;
    game.partnerLives = Math.max(0, Math.min(9, host.lv | 0));
    game.partnerDead = !host.a;
    game.lives = Math.max(0, Math.min(9, me.lv | 0));
    game.dead = !me.a;
    // Blinking after a hit (the host decides; we count down between snapshots).
    game.partnerInvuln = num(host.iv) ? host.iv : 0;
    game.invuln = num(me.iv) ? me.iv : 0;

    game.grid.applyNet(s.g.ox, s.g.oy, s.g.m);
    syncBosses(game, s.bo || []);

    // Bullets: replace with the host's, pushed forward by the travel time.
    const lag = lagSeconds();
    const list = [];
    const sp = game.sprites;
    for (const e of s.eb || []) {
      const b = new ns.entities.Bullet(0, e[1], e[3], 'enemy', sp[e[4]] || sp.enemyBullet, e[2]);
      b.x = e[0] + e[2] * lag;
      b.y += e[3] * lag;
      list.push(b);
    }
    for (const e of s.pb || []) {
      const vx = num(e[3]) ? e[3] : 0; // sideways shots (ARTY's fan)
      const b = new ns.entities.Bullet(0, e[1], e[2], 'player', sp.playerBullet, vx);
      b.x = e[0] + vx * lag;
      b.y += e[2] * lag;
      list.push(b);
    }
    game.bullets = list;

    for (const f of s.fx || []) applyFx(game, f);
  }

  function syncBosses(game, list) {
    const cur = game.bosses;
    const same = cur.length === list.length &&
      list.every((b, i) => cur[i].behaviorKey === b.k && (cur[i].role || '') === b.r);
    if (!same) {
      game.bosses = list.map(b => {
        const officer = b.k === 'officer';
        const boss = new ns.entities.Boss({
          behaviorKey: b.k, hp: b.mx, vx: 0,
          bitmap: officer ? game.sprites.officer : game.sprites.boss
        }, game.w);
        boss.role = b.r;
        boss.x = b.x;
        boss.y = b.y;
        return boss;
      });
    }
    list.forEach((b, i) => {
      const boss = game.bosses[i];
      boss.tx = b.x;
      boss.ty = b.y;
      boss.hp = b.hp;
      boss.maxHp = b.mx;
      boss.alive = !!b.al;
      if (b.fl > boss.flashTimer) boss.flashTimer = b.fl;
      if (b.hg && b.hg[0] > boss.hitGlow) { boss.hitGlow = b.hg[0]; boss.hitX = b.hg[1]; boss.hitY = b.hg[2]; }
      boss.sirenLeft = !!b.sl;
      boss.beam = b.bm ? { state: b.bm[0], x: b.bm[1], damaged: true } : null;
    });
  }

  function applyFx(game, f) {
    if (!Array.isArray(f)) return;
    switch (f[0]) {
      case 'x': // explosion: x, y, palette, big
        if (!num(f[1]) || !num(f[2]) || !Array.isArray(f[3])) break;
        if (f[4]) {
          ns.entities.spawnBigExplosion(game.particles, f[1], f[2], f[3]);
          ns.juice.shake(0.9);
          ns.juice.vibrate([40, 30, 90]);
        } else {
          ns.entities.spawnExplosion(game.particles, f[1], f[2], f[3]);
          ns.juice.shake(0.08);
        }
        break;
      case 'g': { // enemy hit frame (white silhouette)
        const bmp = game.sprites && game.sprites.enemies && game.sprites.enemies[f[3] | 0];
        if (bmp && num(f[1]) && num(f[2])) ns.juice.flash(bmp, f[1], f[2]);
        ns.juice.vibrate(12);
        break;
      }
      case 'p': // floating points
        if (num(f[1]) && num(f[2]) && typeof f[3] === 'string') ns.juice.popup(f[1], f[2], f[3].slice(0, 8), f[4] || undefined);
        break;
      case 's': { // sound
        const fn = SOUNDS[f[1]];
        if (fn) ns.audio[fn]();
        break;
      }
      case 'fl': if (num(f[1])) game.flash = Math.max(game.flash, f[1]); break;
      case 'rf': if (num(f[1])) game.reinforcements = f[1]; break;
      case 'hurt': // we were hit (host decided)
        if (num(f[1])) game.flash = Math.max(game.flash, f[1]);
        ns.juice.shake(0.55);
        game.buzz(f[2]);
        break;
    }
  }

  // Guest's PLAY frame (replaces the solo simulation).
  function guestPlay(game, dt) {
    const mp = game.mp;
    if (game.paused) return;

    const stage = ns.stages[game.stageIdx];
    const me = game.player;
    if (!game.dead) {
      me.update(dt, ns.input);
      let shot = null;
      if (ns.input.held('fire') && me.canFire() &&
          game.fireVolley(ns.ships.defs[game.shipId], me, game.myBullets, 0)) {
        me.fire();
        ns.audio.playShoot();
        shot = [r(me.x + me.w / 2), r(me.y - 4)]; // the host fires the same volley from here
      }
      if (shot) mp.shots.push(shot);
      const x = r(me.x), y = r(me.y);
      const moved = x !== mp.lastInX || y !== mp.lastInY;
      // Shots go out on the next send slot, together with the position.
      if (mp.t.input >= INPUT_EVERY && (moved || mp.shots.length || mp.t.keep >= INPUT_KEEPALIVE)) {
        const msg = { x, y };
        if (mp.shots.length) msg.s = mp.shots;
        if (ns.net.send('in', msg)) {
          mp.shots = [];
          mp.lastInX = x; mp.lastInY = y;
          mp.t.input = 0;
          mp.t.keep = 0;
        } else if (mp.shots.length > SHOT_BURST) {
          mp.shots.splice(0, mp.shots.length - SHOT_BURST);
        }
      }
    }

    // Our own shots: fly locally and vanish on anything they touch (the host
    // decides the actual hit and tells us through the snapshot).
    for (const b of game.myBullets) {
      b.update(dt, game.h, game.w);
      if (!b.alive) continue;
      const box = ns.entities.playerShotBox(b);
      for (const e of game.grid.enemies) {
        if (e.alive && ns.entities.aabb(box, e)) { b.alive = false; break; }
      }
      if (b.alive) {
        for (const boss of game.bosses) {
          if (boss.alive && ns.entities.aabb(box, boss.body())) { b.alive = false; break; }
        }
      }
    }
    if (game.invuln > 0) game.invuln -= dt;
    if (game.partnerInvuln > 0) game.partnerInvuln -= dt;
    game.myBullets = game.myBullets.filter(b => b.alive);

    for (const b of game.bullets) b.update(dt, game.h, game.w);

    const k = Math.min(1, dt * FOLLOW);
    const pt = game.partner;
    if (pt.tx != null) { pt.x += (pt.tx - pt.x) * k; pt.y += (pt.ty - pt.y) * k; }
    for (const boss of game.bosses) {
      if (boss.tx != null) { boss.x += (boss.tx - boss.x) * k; boss.y += (boss.ty - boss.y) * k; }
      if (boss.flashTimer > 0) boss.flashTimer -= dt;
      if (boss.hitGlow > 0) boss.hitGlow -= dt;
    }

    for (const p of game.particles) p.update(dt);
    game.particles = game.particles.filter(p => p.alive);
    if (game.flash > 0) game.flash -= dt;
    if (game.reinforcements > 0) game.reinforcements -= dt;
  }

  // Every frame while in a room (from coop.update).
  function update(game, dt) {
    const mp = game.mp;
    if (!mp.started || mp.peerLeft || mp.lost) return;
    const st = game.state;
    if (!isHost(game)) {
      // Guest: a pause request the host hasn't confirmed yet (lost on the
      // way, or sent while offline) is repeated until it is.
      if ((st === S().PLAY || st === S().INTRO) && mp.lastPe < mp.pauseSeq && mp.t.pauseRe >= PAUSE_RESEND) {
        mp.t.pauseRe = 0;
        ns.net.send('pause', { on: mp.pauseOn, seq: mp.pauseSeq });
      }
      return;
    }
    if (st !== S().PLAY && st !== S().INTRO) return;
    const every = (game.paused || st === S().INTRO) ? SNAP_EVERY_SLOW : SNAP_EVERY;
    if (mp.t.snap < every) return;
    mp.t.snap = 0;
    if (ns.net.send('snap', buildSnap(game))) game.fxQueue = [];
    else mp.snapN--; // not sent: keep effects for the next one
  }

  // Host: queue an effect for the guest (bounded while sends are failing).
  function queueFx(game, fx) {
    const q = game.fxQueue;
    q.push(fx);
    if (q.length > FX_MAX) q.splice(0, q.length - FX_MAX);
  }

  ns.coopSync = { attach, update, guestPlay, followPartner, applyFx, queueFx };
})();
