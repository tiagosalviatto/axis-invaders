(function () {
  const ns = (window.AxisInvaders = window.AxisInvaders || {});

  const STATES = {
    MENU: 'menu', SELECT: 'select', NAME: 'name', STORY: 'story', INTRO: 'intro',
    PLAY: 'play', CLEAR: 'clear', OVER: 'over', WIN: 'win', RANKING: 'ranking',
    PAIR: 'pair',  // co-op host: room code + QR + NFC app, waiting for player 2
    JOIN: 'join'   // co-op guest: invite screen, then connecting to the host
  };

  const STORY_CPS = 38;            // typewriter speed (characters per second)
  const STORY_AUTO_ADVANCE = 6;    // seconds after the text completes before auto-advancing

  // Phone layout: the canvas is shown much smaller than on desktop, so small
  // text and buttons are enlarged to stay readable/tappable. Desktop is 1x.
  const PHONE_TEXT = 1.35;  // multiplier for small text (< 22px)
  const PHONE_UI = 1.3;     // multiplier for button size and button spacing

  // Sound-effect names used by sfx() (also relayed to the co-op guest).
  const SFX_PLAY = {
    explode: 'playExplode', hit: 'playHit', bossHit: 'playBossHit',
    bossDown: 'playBossDown', clear: 'playClear'
  };

  // The Android app (game + NFC invite), published next to the game.
  const APK_URL = 'https://tiagosalviatto.github.io/axis-invaders/android-nfc-bridge/apk/axis-nfc-bridge.apk';

  // Easing curves (Robert Penner's set, as used by CSS/animation libraries).
  const clamp01 = (k) => (k < 0 ? 0 : k > 1 ? 1 : k);
  const easeOutCubic = (k) => 1 - Math.pow(1 - clamp01(k), 3);
  const easeOutBack = (k) => {
    k = clamp01(k);
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
  };

  // Screen transitions: a short fade from black on every screen change, and
  // elements entering one after another (see Game.ent). Shorter and without
  // movement when the phone asks for reduced motion.
  const FADE_IN = 0.22;     // seconds
  const ENTER_TIME = 0.3;   // seconds for one element to settle
  const ENTER_STAGGER = 0.06;
  const ENTER_RISE = 18;    // px an element rises while entering

  // After a hit the ship blinks and can't be hit again for a moment, and the
  // enemy shots right around it vanish (Boghog, "Bullet hell shmup 101": a
  // couple of seconds of invincibility after a death). Two hits from one
  // volley read as unfair, and unfair deaths are what players blame the game
  // for (Juul, "Fear of Failing?", 2009).
  const INVULN = 1.5;        // seconds
  const CLEAR_RADIUS = 110;  // px around the ship cleared of enemy shots

  const FONT = '"Courier New", Consolas, monospace';
  const font = (size) => `bold ${size}px ${FONT}`;

  // The player's name is remembered on the device and pre-filled next time.
  const NAME_KEY = 'axis-invaders-name';
  function loadName() { try { return localStorage.getItem(NAME_KEY) || ''; } catch (e) { return ''; } }
  function saveName(n) { try { localStorage.setItem(NAME_KEY, n); } catch (e) { /* ignore */ } }

  // 'mobile' when the device has a coarse pointer (finger) or touch was used.
  function detectDevice() {
    const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    return (coarse || ns.input.mode === 'touch') ? 'mobile' : 'web';
  }

  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      // Logical size (game coordinates). On phones the canvas is backed by more
      // device pixels (ns.view.dpr) for sharpness; drawing still uses logical units.
      const view = ns.view || { w: canvas.width, h: canvas.height, dpr: 1 };
      this.w = view.w;
      this.h = view.h;
      this.ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      this.ctx.imageSmoothingEnabled = false;
      this.phone = document.documentElement.classList.contains('touch');
      this.S = this.phone ? PHONE_UI : 1;
      // Phone held upright: keep a thumb area at the bottom (part of the game
      // scenery, the ship just rests above it) so the steering finger doesn't
      // cover the ship. 0 on desktop.
      this.thumbZone = (this.phone && this.h > this.w) ? Math.round(this.h * 0.14) : 0;

      this.state = STATES.MENU;
      this.stageIdx = 0;
      this.score = 0;
      this.lives = 3;
      this.shipId = ns.ships.DEFAULT;
      this.selIdx = 0;
      this.shipPreviews = null; // baked lazily on first selection screen
      this.bullets = [];
      this.particles = [];
      this.player = null;
      this.grid = null;
      this.bosses = [];          // active bosses (usually 1; 2 in the police phase 2)
      this.policePhase2 = false; // viatura already split into officers?
      this.reinforcements = 0;   // "REFORÇOS!" banner timer
      this.rankingFrom = STATES.MENU; // where the ranking screen returns to
      this.sprites = null;
      this.introTime = 0;
      this.flash = 0;
      this.paused = false;
      this.bgState = {};

      // Narrative transition (STORY state)
      this.storyT = 0;       // seconds elapsed in the current story screen
      this.storyAutoT = 0;   // auto-advance timer once the text is fully revealed

      // Scoring / high-score table
      this.stageTime = 0;      // seconds elapsed in the current stage (PLAY only)
      this.stageTimes = [];    // recorded clear time per completed stage
      this.scores = [];        // rows of the leaderboard currently on screen
      this.boardLoading = false;
      this.boardOffline = false;
      this.boardReq = 0;       // guards against a slow response overwriting a newer board
      this.myEntryKey = null;  // highlights the player's own row
      this.rankingTab = 0;     // 0 = overall, 1..N = stage N

      // Player identity + per-stage result (for the stage leaderboard)
      this.playerName = loadName();
      this.device = 'web';
      this.stageScoreStart = 0; // score when the current stage began
      this.clearStageScore = 0; // points earned in the stage just cleared
      this.clearStageTime = 0;  // seconds taken by the stage just cleared

      // Co-op (2 phones). null in solo play; see coop.js. The local ship is
      // always this.player; the other phone's ship is this.partner.
      this.mp = null;
      this.mpIntent = null;     // 'host' | 'guest' while the name prompt is open
      this.inviteCode = null;   // guest: room code from the invite link
      this.partner = null;
      this.partnerShip = null;
      this.partnerName = '';
      this.partnerLives = 0;
      this.dead = false;        // co-op: out of lives, watching until the next stage
      this.partnerDead = false;
      this.advSent = false;     // guest asked the host to advance this screen

      this.nameEl = document.getElementById('nameEntry');
      this.nameInput = document.getElementById('nameInput');
      const saveBtn = document.getElementById('nameSave');
      if (saveBtn) saveBtn.addEventListener('click', () => this.confirmName());
      if (this.nameInput) {
        this.nameInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); this.confirmName(); }
          if (e.key === 'Escape') { e.preventDefault(); this.cancelName(); }
        });
      }

      // Auto-pause when the tab/app goes to the background (call, notification, app switch).
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) return;
        if (this.state === STATES.PLAY) this.setPaused(true); // co-op: pauses both phones
        else if (this.mp && this.mp.started && this.mp.role === 'guest') {
          // Story/intro: the host may start play without us, so it pauses
          // the moment play begins.
          this.mp.pauseSeq++;
          this.mp.pauseOn = true;
          ns.net.send('pause', { on: true, seq: this.mp.pauseSeq });
        }
        if (ns.touch) ns.touch.release();
      });
    }

    // Logical size changed (co-op guest adopts the host's play area).
    resize() {
      const view = ns.view;
      this.w = view.w;
      this.h = view.h;
      this.ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      this.ctx.imageSmoothingEnabled = false;
      this.thumbZone = (this.phone && this.h > this.w) ? Math.round(this.h * 0.14) : 0;
      this.bgState = {};
    }

    startStage(idx) {
      this.stageIdx = idx;
      const stage = ns.stages[idx];
      this.sprites = ns.sprites.buildStageSprites(idx, this.shipId);
      this.player = new ns.entities.Player(
        this.w, this.h, this.sprites.player,
        Object.assign({ bottomPad: this.thumbZone }, ns.ships.defs[this.shipId])
      );
      this.partner = null;
      this.dead = false;
      this.partnerDead = false;
      this.advSent = false;
      this.invuln = 0;
      this.partnerInvuln = 0;
      if (this.mp) {
        // Co-op: host ship on the left, guest ship on the right. Anyone out of
        // lives comes back for the new stage with one.
        const pShip = this.partnerShip || ns.ships.DEFAULT;
        this.partner = new ns.entities.Player(
          this.w, this.h, ns.sprites.buildShipSprite(idx, pShip),
          Object.assign({ bottomPad: this.thumbZone }, ns.ships.defs[pShip])
        );
        const hostSide = this.mp.role === 'host';
        this.player.x = Math.round(this.w * (hostSide ? 0.33 : 0.67) - this.player.w / 2);
        this.partner.x = Math.round(this.w * (hostSide ? 0.67 : 0.33) - this.partner.w / 2);
        this.partner.tx = this.partner.x; // network target (see coopSync)
        this.partner.ty = this.partner.y;
        if (this.lives <= 0) this.lives = 1;
        if (this.partnerLives <= 0) this.partnerLives = 1;
      }
      this.grid = new ns.entities.EnemyGrid(stage, this.sprites, this.w);
      this.fxQueue = [];   // co-op host: effects for the next snapshot
      this.myBullets = (this.mp && this.mp.role === 'guest') ? [] : null; // co-op guest: own shots
      this.bosses.length = 0;
      ns.juice.reset();
      this.shownScore = this.score; // the HUD counter starts the stage caught up
      this.policePhase2 = false;
      this.reinforcements = 0;
      this.bullets.length = 0;
      this.particles.length = 0;
      this.bgState = {};
      this.paused = false;
      this.stageTime = 0;
      this.stageScoreStart = this.score;
      // Open with the narrative transition; gameplay board is built and waiting behind it.
      ns.input.clear(); // avoid a held key from the previous stage skipping the cutscene
      this.state = STATES.STORY;
      this.storyT = 0;
      this.storyAutoT = 0;
      ns.audio.playStageMotif(idx);
    }

    // Short "get ready" beat after the story screen: the name flashes over the
    // live board before enemies start acting.
    beginIntro() {
      this.state = STATES.INTRO;
      this.introTime = 1.2;
      this.advSent = false;
    }

    startGame() {
      this.score = 0;
      this.lives = 3;
      this.stageTimes = [];
      this.device = detectDevice();
      this.hideNameEntry();
      this.startStage(0);
    }

    // Co-op run (both phones): 3 lives each, team score. Called by coop.js
    // once both players are ready (host) or the host starts the run (guest).
    startCoopGame() {
      this.score = 0;
      this.lives = 3;
      this.partnerLives = 3;
      this.stageTimes = [];
      this.device = detectDevice();
      this.hideNameEntry();
      this.startStage(0);
    }

    // -- Co-op screens ----------------------------------------------------

    // Guest opened an invite link: show the invite before asking anything.
    openInvite(code) {
      this.inviteCode = code;
      this.mp = null;
      this.state = STATES.JOIN;
    }

    // Both phones are in the room: pick ships (SELECT, co-op flavor).
    enterDuoSelect() {
      ns.input.clear();
      this.selIdx = Math.max(0, ns.ships.order.indexOf(this.shipId));
      this.mp.ready = false;
      this.state = STATES.SELECT;
    }

    // The ship we have highlighted in the co-op lobby.
    duoShip() { return ns.ships.order[this.selIdx] || ns.ships.DEFAULT; }

    // Leave co-op (or abandon the invite) and go back to the title screen.
    leaveCoop() {
      const wasGuest = this.mp && this.mp.role === 'guest';
      if (this.mp) ns.coop.leave(this);
      ns.coop.clearInviteUrl(); // also when the invite was declined
      this.mp = null;
      this.partner = null;
      this.dead = false;
      this.partnerDead = false;
      this.advSent = false;
      this.myBullets = null;
      this.inviteCode = null;
      this.mpIntent = null;
      this.paused = false;
      this.hideNameEntry();
      // A guest played on the host's screen size: back to this phone's own.
      const init = ns.setView && ns.setView.initial;
      if (wasGuest && init && (init.w !== this.w || init.h !== this.h)) ns.setView(init.w, init.h);
      ns.input.clear();
      this.state = STATES.MENU;
    }

    // Guest: ask the host to advance the shared screen (once per screen).
    requestAdvance() {
      if (this.advSent) return;
      ns.net.send('adv', { st: this.state, stage: this.stageIdx });
      this.advSent = true;
    }

    // Host: the guest tapped "continue". Ignored unless it was about the
    // screen we're on (a late tap must not skip the next story).
    remoteAdvance(p) {
      if (!p || p.st !== this.state || p.stage !== this.stageIdx) return;
      if (this.state === STATES.STORY) this.beginIntro(); // the guest has read it all
      else if (this.state === STATES.CLEAR) this.continueAfterClear();
    }

    // Pause/unpause from this phone. Co-op: the other phone follows. The guest
    // numbers its requests so older snapshots can't undo them (coopSync).
    setPaused(on) {
      this.paused = on;
      const mp = this.mp;
      if (!mp) return;
      if (mp.role === 'guest') {
        mp.pauseSeq++;
        mp.pauseOn = on;
        mp.t.pauseRe = 0; // re-sent by coopSync until the host confirms it
        ns.net.send('pause', { on, seq: mp.pauseSeq });
      } else {
        ns.net.send('pause', { on });
        mp.t.snap = Infinity; // snapshot right away with the new state
      }
    }

    // The partner paused/unpaused (or left the app). On the host, a pause
    // that arrives before play starts is kept until it does.
    remotePause(on, seq) {
      const mp = this.mp;
      if (mp && mp.role === 'host') {
        if (typeof seq === 'number') {
          if (seq < mp.pauseSeq) return; // an older request arriving late
          mp.pauseSeq = seq;
        }
        mp.t.snap = Infinity;
        if (this.state !== STATES.PLAY) { mp.pendingPause = on; return; }
      }
      if (this.state === STATES.PLAY) this.paused = on;
    }

    // Award completion + speed bonuses for the stage just cleared and record
    // its clear time. Called at each point where we leave a stage (advance or win).
    finishStage() {
      const stage = ns.stages[this.stageIdx];
      this.score += stage.completionBonus || 500;
      const par = stage.parTime || 40;
      const speedBonus = Math.max(0, Math.round((par - this.stageTime) * 20));
      this.score += speedBonus;
      this.stageTimes.push(Math.round(this.stageTime * 10) / 10);
    }

    // Explosion palette for a boss death/hit, keyed by behavior.
    bossPalette(boss) {
      if (boss.behaviorKey === 'cage') return ['#FFD45A', '#C8102E', '#FFFFFF'];
      if (boss.behaviorKey === 'byd')  return ['#D8D8D8', '#FF1418', '#FFFFFF'];
      return ['#3050FF', '#FF2030', '#FFFFFF']; // police + officers
    }

    // Called when a boss reaches 0 HP. Awards the kill and, for the viatura,
    // triggers phase 2: it splits into two hovering police officers.
    onBossDefeated(boss) {
      this.boom(boss.x + boss.w / 2, boss.y + boss.h / 2, ['#FFD400', '#FF3030', '#FFFFFF', '#FFA040'], true);
      this.score += 200;
      this.popup(boss.x + boss.w / 2, boss.y + boss.h / 2, '+200', '#FFFFFF');
      this.sfx('bossDown');
      ns.juice.freeze(0.12);           // the big beat: a short freeze...
      ns.juice.vibrate([40, 30, 90]);  // ...felt in the hand on Android
      this.flash = 0.25;
      if (boss.behaviorKey === 'police' && !this.policePhase2) {
        this.policePhase2 = true;
        this.spawnPoliceOfficers();
        this.flash = 0.45;
        this.reinforcements = 1.8;
        this.fx('rf', 1.8);
        this.sfx('hit');
      }
      this.fx('fl', this.flash);
    }

    // -- Effects + damage (shared by solo and the co-op host) ---------------

    // Co-op host: queue an effect for the guest to replay (sent with the next
    // snapshot). No-op in solo.
    fx(...args) {
      if (this.mp && this.mp.role === 'host' && this.mp.started) ns.coopSync.queueFx(this, args);
    }

    // Co-op host: the guest's ship for hit tests, at the position the guest
    // last reported (the drawn one glides behind it for smoothness).
    partnerBox() {
      const p = this.partner;
      return { x: p.tx != null ? p.tx : p.x, y: p.ty != null ? p.ty : p.y, w: p.w, h: p.h };
    }

    // Explosion particles + camera kick (big = boss down). The guest replays
    // both from the same effect message.
    boom(x, y, palette, big) {
      if (big) ns.entities.spawnBigExplosion(this.particles, x, y, palette);
      else ns.entities.spawnExplosion(this.particles, x, y, palette);
      ns.juice.shake(big ? 0.9 : 0.08);
      this.fx('x', Math.round(x), Math.round(y), palette.filter(c => !!c), big ? 1 : 0);
    }

    sfx(name) {
      const fn = SFX_PLAY[name];
      if (fn) ns.audio[fn]();
      this.fx('s', name);
    }

    // Points floating up where they were earned (mirrored on the guest).
    popup(x, y, text, color) {
      ns.juice.popup(x, y, text, color);
      this.fx('p', Math.round(x), Math.round(y), text, color || '');
    }

    // Which ship (if any) an enemy shot or beam touches: 'me', 'partner' or
    // null. Only a ship's core counts, and not while it blinks after a hit.
    shipHitBy(rect) {
      const E = ns.entities;
      if (!this.dead && this.invuln <= 0 && E.aabb(rect, E.hurtbox(this.player))) return 'me';
      if (this.partner && !this.partnerDead && this.partnerInvuln <= 0 &&
          E.aabb(rect, E.hurtbox(this.partnerBox()))) return 'partner';
      return null;
    }

    // Fire one volley of ship `def` from `ship` into `list`, unless that ship
    // already has its maximum on screen (shots with the same pid still flying).
    // Returns the new bullets, or null when the cap holds it back.
    fireVolley(def, ship, list, pid) {
      let flying = 0;
      for (const b of list) if (b.alive && b.owner === 'player' && (b.pid || 0) === pid) flying++;
      if (flying + def.volley.length > def.maxVolleys * def.volley.length) return null;
      const stage = ns.stages[this.stageIdx];
      const vy = -540 * stage.bulletSpeedMul * def.bulletSpeedMul;
      const out = ns.ships.volley(def, ship.x + ship.w / 2, ship.y - 4, vy).map(v => {
        const b = new ns.entities.Bullet(v.x, v.y, v.vy, 'player', this.sprites.playerBullet, v.vx, v.dmg);
        if (pid) b.pid = pid;
        return b;
      });
      list.push(...out);
      return out;
    }

    // Enemy shots near a ship that was just hit disappear (bullet cancel).
    clearShotsNear(x, y) {
      const r2 = CLEAR_RADIUS * CLEAR_RADIUS;
      for (const b of this.bullets) {
        if (!b.alive || b.owner !== 'enemy') continue;
        const dx = b.x + b.w / 2 - x, dy = b.y + b.h / 2 - y;
        if (dx * dx + dy * dy < r2) b.alive = false;
      }
    }

    // A ship takes a hit. Solo: game over at 0 lives. Co-op: that ship sits
    // out until the next stage; game over when both are out.
    hurt(who, flash, buzzMs, palette) {
      if (who === 'me' ? this.dead : this.partnerDead) return; // already out
      const ent = who === 'me' ? this.player : this.partnerBox();
      this.boom(ent.x + ent.w / 2, ent.y + ent.h / 2, palette, false);
      this.sfx('hit');
      this.clearShotsNear(ent.x + ent.w / 2, ent.y + ent.h / 2);
      if (who === 'me') this.invuln = INVULN; else this.partnerInvuln = INVULN;
      if (who === 'me') {
        this.lives -= 1;
        this.flash = flash;
        this.buzz(buzzMs);
        ns.juice.shake(0.55);   // getting hit must be felt...
        ns.juice.freeze(0.07);  // ...and read: a brief freeze on the impact
      } else {
        this.partnerLives -= 1;
        ns.juice.shake(0.2);    // the partner's hit is felt, more softly
        this.fx('hurt', flash, buzzMs); // the guest flashes/shakes/vibrates on its phone
      }
      if (!this.mp) {
        if (this.lives <= 0) this.endGame(STATES.OVER);
        return;
      }
      if (this.lives <= 0) this.dead = true;
      if (this.partnerLives <= 0) this.partnerDead = true;
      if (this.dead && this.partnerDead) this.endGame(STATES.OVER);
    }

    // Co-op: the aiming police officer switches between living ships every 2 s.
    aimTarget() {
      const ships = [];
      if (!this.dead) ships.push(this.player);
      if (this.partner && !this.partnerDead) ships.push(this.partner);
      if (!ships.length) return this.player;
      return ships[Math.floor(this.stageTime / 2) % ships.length];
    }

    // The y the enemy grid must not reach: the lowest living ship's top.
    lowestShipY() {
      if (!this.partner) return this.player.y;
      let y = -Infinity;
      if (!this.dead) y = Math.max(y, this.player.y);
      if (!this.partnerDead) y = Math.max(y, this.partnerBox().y);
      return y === -Infinity ? this.player.y : y;
    }

    // Spawn the two phase-2 officers: a left "aim" officer that tracks the
    // player and a right "spread" officer. Each hovers around its home spot.
    spawnPoliceOfficers() {
      const make = (role, centerX, phase, fireMs, speed) => {
        const o = new ns.entities.Boss({
          behaviorKey: 'officer',
          role,
          name: 'POLICIAL',
          hp: 12,
          vx: 0,
          fireMs,
          bulletSpeed: speed,
          bitmap: this.sprites.officer,
          aimSprite: this.sprites.officerBulletRed,
          spreadSprite: this.sprites.officerBulletBlue
        }, this.w);
        o.role = role;
        o.homeX = centerX - o.w / 2;
        o.homeY = 72;
        o.x = o.homeX;
        o.y = o.homeY;
        o.phase = phase;
        o.target = this.player;
        return o;
      };
      this.bosses.push(make('aim', this.w * 0.30, 0, 1100, 320));
      this.bosses.push(make('spread', this.w * 0.70, Math.PI, 1300, 280));
    }

    // Transition into an end screen. A win records the overall score under the
    // name given at the start; game over records nothing more (the stages the
    // player cleared were already saved to their own boards).
    endGame(state) {
      ns.input.clear(); // drop keys held during play so the screen isn't skipped
      this.state = state;
      this.hideNameEntry();
      this.myEntryKey = null;
      if (state === STATES.OVER) this.buzz(220);
      if (this.mp) return; // co-op runs don't go to the rankings (MVP)
      if (state === STATES.WIN) {
        const total = Math.round(this.stageTimes.reduce((a, b) => a + b, 0) * 10) / 10;
        this.saveScore({
          name: this.playerName,
          score: this.score,
          total_time: total,
          ship: this.shipId,
          stage_times: this.stageTimes.slice(),
          device: this.device
        }, null);
      }
    }

    // Save an entry to a board (stageId null = overall) and show that board.
    saveScore(entry, stageId) {
      this.myEntryKey = entry.name + '|' + entry.score + '|' + entry.ship;
      this.loadBoard(() => ns.scoreboard.submit(entry, stageId));
    }

    // Fetch/refresh the board on screen. `request` returns a promise of either a
    // list or { list, offline }. A newer request supersedes older ones.
    loadBoard(request) {
      const req = ++this.boardReq;
      this.scores = [];
      this.boardLoading = true;
      this.boardOffline = false;
      request().then(res => {
        if (req !== this.boardReq) return;
        this.scores = Array.isArray(res) ? res : res.list;
        this.boardOffline = !Array.isArray(res) && !!res.offline;
        this.boardLoading = false;
      });
    }

    // Ranking tabs: 0 = overall, then one per stage (new stages appear by themselves).
    rankingTabs() {
      return [{ label: 'GERAL', stageId: null }].concat(
        ns.stages.map((s, i) => ({ label: 'FASE ' + (i + 1), stageId: s.id, stage: s }))
      );
    }

    // Open the global high-scores screen, remembering where to return to.
    openRanking(fromState) {
      ns.audio.enable();
      ns.input.clear();
      this.rankingFrom = fromState;
      this.state = STATES.RANKING;
      this.setRankingTab(0);
    }

    setRankingTab(i) {
      const tabs = this.rankingTabs();
      this.rankingTab = ((i % tabs.length) + tabs.length) % tabs.length;
      const stageId = tabs[this.rankingTab].stageId;
      this.loadBoard(() => ns.scoreboard.fetchTop(stageId));
    }

    // Name prompt, shown after the ship is chosen and before the game starts.
    openNameEntry() {
      ns.input.clear();
      this.state = STATES.NAME;
      if (!this.nameEl) { this.confirmName(); return; }
      this.nameEl.classList.remove('hidden');
      if (this.nameInput) {
        this.nameInput.value = this.playerName;
        this.nameInput.focus();
        this.nameInput.select();
      }
    }

    hideNameEntry() {
      if (this.nameEl) this.nameEl.classList.add('hidden');
      if (this.nameInput) this.nameInput.blur(); // give the keyboard back to the game
    }

    confirmName() {
      if (this.state !== STATES.NAME) return;
      const typed = ((this.nameInput && this.nameInput.value) || '').trim().slice(0, 16);
      this.playerName = typed || 'ANON';
      saveName(this.playerName);
      const intent = this.mpIntent;
      this.mpIntent = null;
      if (intent === 'host') { this.hideNameEntry(); ns.coop.host(this); return; }
      if (intent === 'guest') { this.hideNameEntry(); ns.coop.join(this, this.inviteCode); return; }
      this.startGame();
    }

    cancelName() {
      if (this.state !== STATES.NAME) return;
      this.hideNameEntry();
      ns.input.clear();
      const intent = this.mpIntent;
      this.mpIntent = null;
      if (intent === 'host') { this.state = STATES.MENU; return; }
      if (intent === 'guest') { this.state = STATES.JOIN; return; }
      this.state = STATES.SELECT;
    }

    // Co-op lobby: each phone picks its own ship and says PRONTO. The host
    // starts the run once both are ready (coop.update).
    updateDuoSelect() {
      const mp = this.mp;
      const n = ns.ships.order.length;
      const before = this.selIdx;
      const pick = ns.input.take('pick');
      if (pick !== null) {
        if (pick === this.selIdx && !mp.ready) ns.input.trigger('confirm'); // second tap = ready
        else this.selIdx = pick;
      }
      if (ns.input.pressed('left')) this.selIdx = (this.selIdx - 1 + n) % n;
      if (ns.input.pressed('right')) this.selIdx = (this.selIdx + 1) % n;
      if (this.selIdx !== before) {
        ns.audio.playShoot();
        mp.ready = false; // changing ship cancels PRONTO
        ns.coop.sendLobby(this);
      }
      if (ns.input.pressed('confirm')) {
        this.shipId = this.duoShip();
        mp.ready = !mp.ready;
        ns.coop.sendLobby(this);
      }
      if (ns.input.pressed('back') || ns.input.pressed('leave')) this.leaveCoop();
    }

    // Stage just cleared: save its result to that stage's board and show it.
    enterStageClear() {
      ns.input.clear(); // Space held while firing must not skip this screen
      ns.audio.playClear();
      ns.juice.vibrate([20, 50, 20, 50, 40]);
      const stage = ns.stages[this.stageIdx];
      this.clearStageScore = Math.max(0, this.score - this.stageScoreStart);
      this.clearStageTime = Math.max(0.1, this.stageTimes[this.stageTimes.length - 1] || 0);
      this.state = STATES.CLEAR;
      this.advSent = false;
      if (this.mp) return; // co-op runs don't go to the rankings (MVP)
      this.saveScore({
        stage: stage.id,
        name: this.playerName,
        score: this.clearStageScore,
        total_time: this.clearStageTime,
        ship: this.shipId,
        device: this.device
      }, stage.id);
    }

    continueAfterClear() {
      if (this.stageIdx < ns.stages.length - 1) this.startStage(this.stageIdx + 1);
      else this.endGame(STATES.WIN);
    }

    update(dt) {
      const stage = ns.stages[this.stageIdx];
      ns.juice.update(dt);

      // Android app: this phone acts as an NFC tag holding the invite only
      // while the pairing screen is up.
      if (this.state === STATES.PAIR && this.mp) ns.native.syncInvite(this.mp.url);
      else ns.native.clearInvite();

      if (this.mp) {
        ns.coop.update(this, dt);
        // Partner gone (or our connection down): everything freezes behind
        // the overlay until they're back or we leave. Input is dropped so taps
        // made meanwhile don't fire once the game resumes.
        if (ns.coop.blocked(this)) {
          if (ns.input.pressed('leave') || ns.input.pressed('back')) this.leaveCoop();
          else ns.input.clear();
          return;
        }
      }

      if (this.state === STATES.JOIN) {
        if (!this.mp) {
          // Invite screen: ENTRAR asks for the name, then connects.
          if (ns.input.pressed('confirm')) { ns.audio.enable(); this.mpIntent = 'guest'; this.openNameEntry(); }
          else if (ns.input.pressed('back') || ns.input.pressed('leave')) this.leaveCoop();
        } else if (ns.input.pressed('back') || ns.input.pressed('leave')) {
          this.leaveCoop();
        }
        return;
      }

      if (this.state === STATES.PAIR) {
        if (ns.input.pressed('back') || ns.input.pressed('leave')) this.leaveCoop();
        return;
      }

      if (this.state === STATES.MENU) {
        if (ns.input.pressed('crt')) { ns.crt.toggle(); return; } // TV look on/off
        if (ns.input.pressed('ranking')) { this.openRanking(STATES.MENU); return; }
        if (ns.input.pressed('duo')) {
          ns.audio.enable();
          this.mpIntent = 'host';
          this.openNameEntry();
          return;
        }
        if (ns.input.anyPressed()) {
          ns.audio.enable();
          this.selIdx = ns.ships.order.indexOf(this.shipId);
          if (this.selIdx < 0) this.selIdx = 0;
          ns.input.clear();
          this.state = STATES.SELECT;
        }
        return;
      }

      if (this.state === STATES.RANKING) {
        const tab = ns.input.take('tab'); // tapped/clicked a tab
        if (tab !== null) this.setRankingTab(tab);
        if (ns.input.pressed('left')) this.setRankingTab(this.rankingTab - 1);
        if (ns.input.pressed('right')) this.setRankingTab(this.rankingTab + 1);
        if (ns.input.pressed('back') || ns.input.pressed('confirm') || ns.input.pressed('ranking')) {
          ns.input.clear();
          this.state = this.rankingFrom || STATES.MENU;
        }
        return;
      }

      if (this.state === STATES.NAME) {
        // Typing/Enter are handled by the name form itself; this is the canvas
        // VOLTAR button (or Esc once the field lost focus).
        if (ns.input.pressed('back')) this.cancelName();
        return;
      }

      if (this.state === STATES.CLEAR) {
        if (ns.input.pressed('confirm')) {
          if (this.mp && this.mp.role === 'guest') this.requestAdvance();
          else this.continueAfterClear();
        }
        return;
      }

      if (this.state === STATES.SELECT && this.mp) {
        this.updateDuoSelect();
        return;
      }

      if (this.state === STATES.SELECT) {
        const n = ns.ships.order.length;
        const pick = ns.input.take('pick'); // tapped/clicked a ship card
        if (pick !== null) {
          if (pick === this.selIdx) ns.input.trigger('confirm'); // second tap launches
          else { this.selIdx = pick; ns.audio.playShoot(); }
        }
        if (ns.input.pressed('left')) {
          this.selIdx = (this.selIdx - 1 + n) % n;
          ns.audio.playShoot();
        }
        if (ns.input.pressed('right')) {
          this.selIdx = (this.selIdx + 1) % n;
          ns.audio.playShoot();
        }
        if (ns.input.pressed('confirm')) {
          this.shipId = ns.ships.order[this.selIdx];
          this.openNameEntry();
        }
        return;
      }

      if (this.state === STATES.STORY) {
        this.storyT += dt;
        const text = stage.story || '';
        const full = this.storyT * STORY_CPS >= text.length;
        if (this.mp && this.mp.role === 'guest') {
          // The host decides when the stage starts; we ask it to.
          if (ns.input.anyPressed()) {
            if (!full) this.storyT = text.length / STORY_CPS + 0.01;
            else this.requestAdvance();
          }
          return;
        }
        if (ns.input.anyPressed()) {
          if (!full) this.storyT = text.length / STORY_CPS + 0.01; // 1st key: reveal all text
          else this.beginIntro();                                  // 2nd key: start the stage
        }
        if (full) {
          this.storyAutoT += dt;
          if (this.storyAutoT > STORY_AUTO_ADVANCE) this.beginIntro();
        }
        return;
      }

      if (this.state === STATES.WIN) {
        if (this.mp) { if (ns.input.pressed('confirm')) this.leaveCoop(); return; }
        if (ns.input.pressed('ranking')) { this.openRanking(STATES.WIN); return; }
        if (ns.input.anyPressed()) { ns.input.clear(); this.state = STATES.MENU; }
        return;
      }

      if (this.state === STATES.OVER) {
        if (this.mp) { if (ns.input.pressed('confirm')) this.leaveCoop(); return; }
        if (ns.input.pressed('ranking')) { this.openRanking(STATES.OVER); return; }
        if (ns.input.pressed('confirm')) { ns.input.clear(); this.state = STATES.MENU; }
        return;
      }

      if (this.state === STATES.INTRO) {
        this.introTime -= dt;
        // Co-op guest: the host says when play starts.
        if (this.introTime <= 0 && !(this.mp && this.mp.role === 'guest')) {
          this.state = STATES.PLAY;
          if (this.mp && this.mp.pendingPause) { this.mp.pendingPause = false; this.setPaused(true); }
        }
        return;
      }

      // PLAY
      if (ns.input.pressed('pause')) this.setPaused(!this.paused);
      if (this.mp && this.mp.role === 'guest') { ns.coopSync.guestPlay(this, dt); return; }
      if (this.paused) return;
      // The ships keep answering the finger during hitstop; only the world
      // holds still (a frozen ship under a moving thumb feels like lag).
      if (!this.dead) this.player.update(dt, ns.input);
      if (this.partner) ns.coopSync.followPartner(this, dt); // co-op: guest's ship
      if (ns.juice.frozen()) return; // hitstop: the world holds still for a beat

      this.stageTime += dt;
      if (this.invuln > 0) this.invuln -= dt;
      if (this.partnerInvuln > 0) this.partnerInvuln -= dt;

      if (!this.dead && ns.input.held('fire') && this.player.canFire()) {
        if (this.fireVolley(ns.ships.defs[this.shipId], this.player, this.bullets, 0)) {
          this.player.fire();
          ns.audio.playShoot();
        }
      }

      const shoot = this.grid.update(dt);
      if (shoot) {
        this.bullets.push(new ns.entities.Bullet(
          shoot.x, shoot.y,
          260 * stage.bulletSpeedMul,
          'enemy',
          this.sprites.enemyBullet
        ));
      }

      // Boss update + attack events. Behaviors may return a single shot
      // event or an array of shots (e.g. Cage's fan, officers' spread).
      for (const boss of this.bosses) {
        if (!boss.alive) continue;
        if (boss.role === 'aim' && this.partner) boss.target = this.aimTarget();
        const ev = boss.update(dt);
        if (ev) {
          const shots = Array.isArray(ev) ? ev : [ev];
          for (const s of shots) {
            if (s && s.kind === 'shot') {
              this.bullets.push(new ns.entities.Bullet(
                s.x, s.y, s.vy, 'enemy', s.sprite, s.vx || 0
              ));
            }
          }
        }
      }

      for (const b of this.bullets) b.update(dt, this.h, this.w);

      // Collisions
      for (const b of this.bullets) {
        if (!b.alive) continue;
        if (b.owner === 'player') {
          let hit = false;
          const shot = ns.entities.playerShotBox(b);
          for (const e of this.grid.enemies) {
            if (!e.alive) continue;
            if (ns.entities.aabb(shot, e)) {
              e.alive = false;
              b.alive = false;
              this.score += stage.pointsPerKill;
              ns.juice.flash(e.bitmap, e.x, e.y);               // white "hit frame"
              this.fx('g', Math.round(e.x), Math.round(e.y), e.type);
              this.boom(e.x + e.w / 2, e.y + e.h / 2, ns.sprites.PALETTES[this.stageIdx], false);
              this.popup(e.x + e.w / 2, e.y, '+' + stage.pointsPerKill);
              this.sfx('explode');
              ns.juice.vibrate(12);
              hit = true;
              break;
            }
          }
          if (!hit) {
            for (const boss of this.bosses) {
              if (!boss.alive) continue;
              if (!ns.entities.aabb(shot, boss.body())) continue;
              b.alive = false;
              boss.hit(b.x + b.w / 2, b.y, b.dmg);
              const pts = Math.round(50 * b.dmg); // points follow damage, so every ship earns alike
              this.score += pts;
              this.boom(b.x + b.w / 2, b.y, this.bossPalette(boss), false);
              this.popup(b.x + b.w / 2, b.y, '+' + pts, '#FFB060');
              this.sfx(boss.alive ? 'bossHit' : 'explode');
              if (!boss.alive) this.onBossDefeated(boss);
              break;
            }
          }
        } else {
          const who = this.shipHitBy(ns.entities.enemyShotBox(b));
          if (who) {
            b.alive = false;
            this.hurt(who, 0.35, 60, ns.sprites.PALETTES[this.stageIdx]);
          }
        }
      }

      // Beam vs ships (BYD boss). Only one hit per ship per firing window.
      for (const boss of this.bosses) {
        if (!boss.alive) continue;
        const beamRect = boss.beamRect(this.h);
        if (!beamRect) continue;
        const beamPal = ['#FF1418', '#FFFFFF', '#FFA040'];
        const E = ns.entities;
        if (!boss.beam.damaged && !this.dead && this.invuln <= 0 && E.aabb(beamRect, E.hurtbox(this.player))) {
          boss.beam.damaged = true;
          this.hurt('me', 0.45, 90, beamPal);
        }
        if (this.partner && !boss.beam.damagedP && !this.partnerDead && this.partnerInvuln <= 0 &&
            E.aabb(beamRect, E.hurtbox(this.partnerBox()))) {
          boss.beam.damagedP = true;
          this.hurt('partner', 0.45, 90, beamPal);
        }
      }

      this.bullets = this.bullets.filter(b => b.alive);

      for (const p of this.particles) p.update(dt);
      this.particles = this.particles.filter(p => p.alive);

      // Lose if enemies cross the (lowest living) ship's line
      if (this.grid.bottomY() >= this.lowestShipY()) this.endGame(STATES.OVER);

      // Stage progression: clear wave -> spawn boss -> kill all bosses -> next stage
      if (this.grid.aliveCount() === 0 && this.state === STATES.PLAY) {
        if (this.bosses.length === 0) {
          const bossCfg = stage.boss;
          if (bossCfg) {
            this.bosses.push(new ns.entities.Boss({
              ...bossCfg,
              bitmap: this.sprites.boss,
              bulletSprite: this.sprites.enemyBullet,
              bigBulletSprite: this.sprites.bigEnemyBullet,
              redBulletSprite: this.sprites.redBullet,
              blueBulletSprite: this.sprites.blueBullet
            }, this.w));
          } else {
            this.advanceStage();
          }
        } else if (this.bosses.every(b => !b.alive)) {
          // The viatura spawns its officers the same frame it dies, so this is
          // only true once every boss (officers included) is down.
          this.advanceStage();
        }
      }

      if (this.flash > 0) this.flash -= dt;
      if (this.reinforcements > 0) this.reinforcements -= dt;
    }

    // Award the stage bonus, save + show the stage leaderboard; the player then
    // continues to the next stage (or the final win screen).
    advanceStage() {
      this.finishStage();
      this.enterStageClear();
    }

    draw(t) {
      const ctx = this.ctx;
      const now = performance.now();
      if (this.state !== this.shownState) {
        // New screen: remember when it started (for the cascade) and fade it
        // in. Intro -> play is the same scene, so no fade there.
        const from = this.shownState;
        this.shownState = this.state;
        this.stateAt = now;
        const sameScene = (from === STATES.INTRO && this.state === STATES.PLAY);
        this.fadeUntil = (from === undefined || sameScene) ? 0
          : now + FADE_IN * 1000 * (ns.juice.reduced ? 0.6 : 1);
      }
      this.entDy = 0;
      this.drawScene(t);
      ctx.globalAlpha = 1;
      this.entDy = 0;
      if (ns.coop.blocked(this)) this.drawConnectionOverlay();
      if (now < this.fadeUntil) {
        const k = (this.fadeUntil - now) / (FADE_IN * 1000);
        ctx.fillStyle = `rgba(0,0,0,${Math.min(1, k * k).toFixed(3)})`; // ease-out
        ctx.fillRect(0, 0, this.w, this.h);
      }
    }

    // Cascading entrance: element `i` of the current screen fades in and
    // rises into place, a little after element i-1. Affects text() and
    // button() drawn after this call (and anything drawn with ctx).
    ent(i) {
      const age = (performance.now() - (this.stateAt || 0)) / 1000 - i * ENTER_STAGGER;
      const k = clamp01(age / ENTER_TIME);
      this.ctx.globalAlpha = clamp01(k * 1.6);
      this.entDy = ns.juice.reduced ? 0 : (1 - easeOutCubic(k)) * ENTER_RISE;
      return k;
    }

    // Back to normal drawing after a cascaded block.
    entDone() { this.ctx.globalAlpha = 1; this.entDy = 0; }

    drawScene(t) {
      const ctx = this.ctx;
      const stage = ns.stages[this.stageIdx];
      ns.ui.begin(); // buttons are re-registered by whatever this frame draws

      ctx.fillStyle = stage.bgColor;
      ctx.fillRect(0, 0, this.w, this.h);

      const bgFn = ns.bgDrawers[stage.bgDraw];
      if (bgFn) bgFn(ctx, t, this.w, this.h, this.bgState);

      if (this.state === STATES.MENU) {
        this.drawMenu();
        return;
      }

      if (this.state === STATES.PAIR) { this.drawPair(); return; }
      if (this.state === STATES.JOIN) { this.drawJoin(); return; }

      if (this.state === STATES.SELECT) {
        this.drawSelect();
        if (this.mp) this.drawDuoLobby();
        return;
      }

      if (this.state === STATES.STORY) {
        this.drawStory(stage);
        return;
      }

      if (this.state === STATES.NAME) { this.drawName(); return; }
      if (this.state === STATES.CLEAR) { this.drawStageClear(stage); return; }

      if (this.state === STATES.PLAY || this.state === STATES.INTRO) {
        // World layer shakes with the camera; the HUD below stays steady.
        ctx.save();
        ns.juice.applyShake(ctx, this.w, this.h);
        // No blinking while paused (the timer is frozen: a ship caught in a
        // hidden blink frame would vanish under the pause screen).
        const blink = (v) => (this.paused ? 0 : v);
        if (!this.dead) ns.entities.drawShip(ctx, this.player, blink(this.invuln), this.state === STATES.PLAY);
        if (this.partner && !this.partnerDead) {
          ns.entities.drawShip(ctx, this.partner, blink(this.partnerInvuln), false);
          this.text(this.partnerName, this.partner.x + this.partner.w / 2,
            this.partner.y + this.partner.h + 10, 11, 'rgba(255,255,255,0.55)');
        }
        this.grid.draw(ctx);
        for (const boss of this.bosses) {
          if (!boss.alive) continue;
          boss.draw(ctx);
          boss.drawBeam(ctx, this.h);
        }
        for (const b of this.bullets) b.draw(ctx);
        if (this.myBullets) for (const b of this.myBullets) b.draw(ctx); // co-op guest: own shots
        for (const p of this.particles) p.draw(ctx);
        ns.juice.draw(ctx, this);
        ctx.restore();
        this.drawHUD();
        if (this.reinforcements > 0) {
          this.text('REFORÇOS!', this.w / 2, this.h * 0.42, 46, '#FF3030');
          this.text('a viatura chamou apoio!', this.w / 2, this.h * 0.42 + 38, 16, '#FFD45A');
        }
        // Phones: brief steering hint in the thumb area (no control strip anymore).
        if (this.thumbZone && this.touchMode &&
            (this.state === STATES.INTRO || (this.stageIdx === 0 && this.stageTime < 4))) {
          this.text('arraste em qualquer lugar para mover · tiro automático',
            this.w / 2, this.h - this.thumbZone / 2, 14, 'rgba(255,255,255,0.5)');
        }
        if (this.state === STATES.INTRO) this.drawIntro(stage);
        if (this.flash > 0) {
          ctx.fillStyle = `rgba(255,80,80,${Math.min(1, this.flash * 1.6) * 0.55})`;
          ctx.fillRect(0, 0, this.w, this.h);
        }
        if (this.paused) {
          ctx.fillStyle = 'rgba(0,0,0,0.65)';
          ctx.fillRect(0, 0, this.w, this.h);
          this.text('PAUSED', this.w / 2, this.h / 2 - 20, 56, '#fff');
          this.button('CONTINUAR' + this.kb('P'), this.w / 2, this.h / 2 + 50, 260, 46, 'pause', { primary: true });
        }
        return;
      }

      if (this.state === STATES.OVER) { this.drawGameOver(); return; }
      if (this.state === STATES.WIN) { this.drawWin(); return; }
      if (this.state === STATES.RANKING) { this.drawRanking(); return; }
    }

    // -- Co-op drawing -----------------------------------------------------

    // Host pairing screen: room code, QR of the invite link and, inside the
    // Android app, the "touch phones" NFC invite (or how to get the app).
    drawPair() {
      const ctx = this.ctx;
      const cx = this.w / 2;
      const oy = this.oy;
      const mp = this.mp;
      this.ent(0);
      this.text('MODO DUPLA', cx, 46 + oy, 34, '#FFD400');
      this.text('SALA', cx, 84 + oy, 13, '#888');
      this.ent(1);
      this.text(mp.code, cx, 116 + oy, 44, '#fff');

      this.ent(2);
      // QR of the invite URL, whole-pixel modules so it stays scannable.
      const qr = ns.qr && ns.qr.bitmap(mp.url, this.phone ? 6 : 5);
      let y = 150 + oy;
      if (qr) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(qr, Math.round(cx - qr.width / 2), Math.round(y));
        y += qr.width + 18;
      }
      this.ent(3);
      const nfc = ns.native.available ? ns.native.nfcState() : null;
      this.text(nfc === 'on' ? 'o outro celular lê o QR com a câmera, ou encosta neste (NFC)'
        : 'o outro celular aponta a câmera para o QR', cx, y, 13, '#aaa');
      this.text(mp.url.replace(/^https?:\/\//, ''), cx, y + 22, 11, '#666');

      this.ent(4);
      const st = ns.net.status;
      if (mp.error) {
        this.text('sem conexão com o servidor: ' + mp.error, cx, y + 54, 14, '#FF6060');
      } else {
        const status = st === 'joined' ? 'aguardando o jogador 2…'
          : st === 'reconnecting' ? 'reconectando…' : 'conectando…';
        const blink = Math.floor(performance.now() / 500) % 2 === 0;
        this.text(status, cx, y + 54, 16, blink ? '#3eff70' : '#2a9d4a');
      }

      this.ent(5);
      let by = this.fb - 40;
      this.button('VOLTAR' + this.kb('ESC'), cx, by, 260, 40, 'back');
      if (nfc) {
        // Android app: this phone is the NFC invite while this screen is up.
        by -= 70 * this.S;
        if (nfc === 'on') {
          const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 250);
          this.text('ENCOSTE O OUTRO CELULAR', cx, by - 12 * this.S, 22, `rgba(255,212,0,${pulse})`);
          this.text('costas com costas, por 2 segundos', cx, by + 16 * this.S, 14, '#ddd');
        } else if (nfc === 'off') {
          this.text('NFC desligado: ligue para convidar encostando', cx, by - 30 * this.S, 14, '#FFD45A');
          this.button('LIGAR NFC', cx, by + 8 * this.S, 260, 42, 'nfcon',
            { primary: true, onPress: () => ns.native.openNfcSettings() });
        } else {
          this.text('este celular não convida por NFC: use o QR', cx, by, 14, '#aaa');
        }
      } else if (/Android/i.test(navigator.userAgent)) {
        // Android in a browser: the app is what lets this phone invite by NFC.
        by -= 62 * this.S;
        this.button('BAIXAR APP (CONVITE POR NFC)', cx, by, 340, 42, 'getapp', {
          onPress: () => { window.open(APK_URL, '_blank'); }
        });
      }
    }

    // Guest: invite screen, then "connecting / waiting for the host".
    drawJoin() {
      const cx = this.w / 2;
      const cy = this.h / 2;
      const mp = this.mp;
      this.ent(0);
      this.text('CONVITE', cx, cy - 150, 40, '#FFD400');
      this.ent(1);
      this.text('SALA ' + (mp ? mp.code : this.inviteCode), cx, cy - 100, 26, '#fff');
      if (!mp) {
        this.ent(2);
        this.text('alguém te chamou para jogar Axis Invaders em dupla', cx, cy - 56, 15, '#aaa');
        this.ent(3);
        this.button('ENTRAR' + this.kb('SPACE'), cx, cy + 20 * this.S, 260, 50, 'confirm', { primary: true, size: 22 });
        this.ent(4);
        this.button('AGORA NÃO', cx, cy + 90 * this.S, 260, 40, 'back');
        return;
      }
      let msg, color = '#3eff70';
      const waited = ns.coop.waitingForHost(this);
      if (mp.full) { msg = 'sala ocupada por outro aparelho — tentando de novo…'; color = '#FFD45A'; }
      else if (mp.error) { msg = 'sem conexão com o servidor: ' + mp.error; color = '#FF6060'; }
      else if (ns.net.status !== 'joined') msg = ns.net.status === 'reconnecting' ? 'reconectando…' : 'conectando…';
      else if (waited > 8) { msg = 'ninguém respondeu nesta sala — o convite pode ter expirado'; color = '#FFD45A'; }
      else msg = 'chamando o anfitrião…';
      this.ent(2);
      this.text(msg, cx, cy - 40, 16, color);
      this.ent(3);
      this.button('VOLTAR AO MENU', cx, cy + 60 * this.S, 280, 42, 'leave');
    }

    // Co-op lobby info under the ship cards: partner's pick and readiness.
    drawDuoLobby() {
      const mp = this.mp;
      const cx = this.w / 2;
      const oy = this.oy;
      this.text('SALA ' + mp.code + '   ·   VOCÊ + ' + (mp.peer ? mp.peer.name : '?'), cx, 132 + oy, 13, '#FFD45A');
      let line;
      if (!mp.peer) line = 'aguardando parceiro…';
      else if (!mp.peer.ship) line = mp.peer.name + ' está escolhendo…';
      else line = mp.peer.name + ': ' + mp.peer.ship + (mp.peer.ready ? '  ✓ PRONTO' : '  (escolhendo)');
      this.text(line, cx, 470 + oy, 16, mp.peer && mp.peer.ready ? '#3eff70' : '#ddd');
      if (mp.ready && !(mp.peer && mp.peer.ready)) {
        this.text('aguardando ' + (mp.peer ? mp.peer.name : 'parceiro') + '…', cx, 586 + oy, 13, '#888');
      }
      this.button('SAIR', this.w - 60, 30 + oy, 90, 34, 'leave', { size: 14, fixedW: true });
    }

    // Partner disconnected / left: freeze everything behind this.
    drawConnectionOverlay() {
      const ctx = this.ctx;
      const cx = this.w / 2;
      const cy = this.h / 2;
      const mp = this.mp;
      ns.ui.begin(); // only this overlay's buttons are live
      ctx.fillStyle = 'rgba(0,0,0,0.92)'; // opaque enough to hide a PAUSED screen underneath
      ctx.fillRect(0, 0, this.w, this.h);
      const who = (mp.peer && mp.peer.name) || this.partnerName || 'parceiro';
      if (mp.displaced) {
        this.text('OUTRO APARELHO ENTROU', cx, cy - 40, 30, '#FF6060');
        this.text('no seu lugar enquanto você estava fora', cx, cy, 14, '#ddd');
      } else if (mp.peerLeft) {
        this.text(who + ' SAIU DA SALA', cx, cy - 40, 30, '#FF6060');
        if (mp.role === 'host') this.text('se abrir o convite de novo, a partida continua', cx, cy, 14, '#ddd');
      } else if (ns.net.status !== 'joined') {
        this.text('SEM CONEXÃO', cx, cy - 40, 34, '#FF6060');
        this.text('reconectando…', cx, cy, 16, '#ddd');
      } else {
        this.text('CONEXÃO PERDIDA', cx, cy - 40, 34, '#FF6060');
        this.text('esperando ' + who + ' voltar…', cx, cy, 16, '#ddd');
      }
      this.button('VOLTAR AO MENU', cx, cy + 70 * this.S, 280, 44, 'leave');
    }

    // Game over: a simple themed message, no ranking inline (R opens it).
    drawGameOver() {
      const cx = this.w / 2;
      if (this.mp) {
        this.ent(0);
        this.text('GAME OVER', cx, this.h / 2 - 90, 58, '#FF3030');
        this.ent(1);
        this.text(this.playerName + ' & ' + this.partnerName + ' caíram juntos', cx, this.h / 2 - 28, 19, '#fff');
        this.ent(2);
        this.text(`SCORE DO TIME  ${String(this.score).padStart(6, '0')}`, cx, this.h / 2 + 12, 18, '#aaa');
        this.ent(3);
        this.button('VOLTAR AO INÍCIO' + this.kb('SPACE'), cx, this.h / 2 + 80 * this.S, 320, 48, 'confirm', { primary: true, size: 20 });
        return;
      }
      this.ent(0);
      this.text('GAME OVER', cx, this.h / 2 - 90, 58, '#FF3030');
      this.ent(1);
      this.text('bata o ponto e tente novamente amanhã', cx, this.h / 2 - 28, 19, '#fff');
      this.ent(2);
      this.text(`SCORE  ${String(this.score).padStart(6, '0')}`, cx, this.h / 2 + 12, 18, '#aaa');
      this.ent(3);
      this.button('VOLTAR AO INÍCIO' + this.kb('SPACE'), cx, this.h / 2 + 80 * this.S, 320, 48, 'confirm', { primary: true, size: 20 });
      this.ent(4);
      this.button('RANKING' + this.kb('R'), cx, this.h / 2 + 138 * this.S, 320, 40, 'ranking');
    }

    // Win: the overall score is saved under the player's name; show the overall board.
    drawWin() {
      const cx = this.w / 2;
      const oy = this.oy;
      if (this.mp) {
        this.ent(0);
        this.text('YOU WIN!', cx, this.h / 2 - 90, 50, '#FFD400');
        this.ent(1);
        this.text(this.playerName + ' & ' + this.partnerName + ' zeraram o jogo', cx, this.h / 2 - 40, 18, '#fff');
        this.text(`SCORE DO TIME ${String(this.score).padStart(6, '0')}`, cx, this.h / 2 - 8, 20, '#fff');
        this.ent(2);
        this.button('MENU' + this.kb('SPACE'), cx, this.h / 2 + 70 * this.S, 280, 44, 'confirm', { primary: true });
        return;
      }
      this.ent(0);
      this.text('YOU WIN!', cx, 70 + oy, 50, '#FFD400');
      this.ent(1);
      this.text(`${this.playerName}  ·  SCORE ${String(this.score).padStart(6, '0')}`, cx, 112 + oy, 20, '#fff');
      this.ent(2);
      this.text('RANKING GERAL', cx, 152 + oy, 18, '#FFD400');
      this.ent(3);
      if (this.phone) {
        // Bigger buttons don't fit side by side on the narrow canvas: stack them.
        this.drawScoreTable(182 + oy, this.fb - 170);
        if (this.boardOffline) this.text('offline — salvo localmente', cx, this.fb - 152, 12, '#d99');
        this.button('MENU', cx, this.fb - 106, 300, 44, 'confirm', { primary: true });
        this.button('RANKING', cx, this.fb - 40, 300, 40, 'ranking');
        return;
      }
      this.drawScoreTable(182 + oy);
      if (this.boardOffline) this.text('offline — salvo localmente', cx, this.fb - 92, 12, '#d99');
      this.button('MENU' + this.kb('SPACE'), cx - 130, this.fb - 40, 230, 40, 'confirm', { primary: true });
      this.button('RANKING' + this.kb('R'), cx + 130, this.fb - 40, 230, 40, 'ranking');
    }

    // Global high-scores screen with tabs: overall + one per stage.
    drawRanking() {
      const cx = this.w / 2;
      const tabs = this.rankingTabs();
      const oy = this.oy;
      this.ent(0);
      this.text('RANKING', cx, 48 + oy, 36, '#FFD400');
      this.ent(1);

      // Tab strip (centered); the active tab is highlighted. Tabs shrink to fit
      // the width when more stages are added.
      const gap = 10;
      const tabW = Math.min(this.phone ? 140 : 128, Math.floor((this.w - 40 - gap * (tabs.length - 1)) / tabs.length));
      const totalW = tabs.length * tabW + (tabs.length - 1) * gap;
      let tx = cx - totalW / 2 + tabW / 2;
      tabs.forEach((t, i) => {
        this.button(t.label, tx, 94 + oy, tabW, 34, 'tab',
          { primary: i === this.rankingTab, size: 15, payload: i, fixedW: true });
        tx += tabW + gap;
      });

      this.ent(2);
      const cur = tabs[this.rankingTab];
      const sub = cur.stageId ? cur.stage.name : 'quem bateu o ponto até o fim';
      this.text(sub + (this.touchMode ? '' : '   (← → troca a aba)'), cx, 130 + oy, 13, '#888');

      this.drawScoreTable(160 + oy, this.phone ? this.fb - 80 : undefined);
      this.ent(3);
      this.button('VOLTAR' + this.kb('ESC'), cx, this.fb - 40, 260, 40, 'back', { primary: true });
    }

    // Name prompt (the text field itself is the DOM overlay in the middle).
    drawName() {
      const cx = this.w / 2;
      this.ent(0);
      this.text('QUEM ESTÁ JOGANDO?', cx, 110, 34, '#fff');
      this.ent(1);
      this.text(this.mpIntent ? 'seu nome aparece para o parceiro (dupla não entra no ranking)'
        : 'seu nome vai para o ranking de cada fase que você concluir', cx, 150, 14, '#aaa');
      this.button('VOLTAR' + this.kb('ESC'), cx, this.fb - 40, 220, 38, 'back');
    }

    // Stage cleared: this stage's result + the leaderboard of this stage only.
    drawStageClear(stage) {
      const cx = this.w / 2;
      const oy = this.oy;
      if (this.mp) {
        // Co-op: team result only (no ranking in co-op for now).
        const last = this.stageIdx >= ns.stages.length - 1;
        this.ent(0);
        this.text(`FASE ${this.stageIdx + 1} CONCLUÍDA`, cx, this.h / 2 - 120, 38, '#FFD400');
        this.ent(1);
        this.text(stage.name, cx, this.h / 2 - 80, 18, '#fff');
        this.ent(2);
        this.text(this.playerName + ' & ' + this.partnerName, cx, this.h / 2 - 36, 17, '#ddd');
        this.text(`PONTOS ${String(this.clearStageScore).padStart(6, '0')}  ·  TEMPO ${this.fmtTime(this.clearStageTime)}`,
          cx, this.h / 2 - 8, 16, '#ddd');
        this.ent(3);
        this.text(`SCORE DO TIME ${String(this.score).padStart(6, '0')}`, cx, this.h / 2 + 22, 16, '#aaa');
        this.ent(4);
        if (this.advSent) this.text('aguardando ' + this.partnerName + '…', cx, this.h / 2 + 52, 13, '#888');
        this.button((last ? 'FINALIZAR' : 'CONTINUAR') + this.kb('SPACE'), cx, this.h / 2 + 100 * this.S, 280, 44, 'confirm',
          { primary: true, size: 20 });
        return;
      }
      this.ent(0);
      this.text(`FASE ${this.stageIdx + 1} CONCLUÍDA`, cx, 54 + oy, 38, '#FFD400');
      this.ent(1);
      this.text(stage.name, cx, 92 + oy, 18, '#fff');
      this.text(`${this.playerName}  ·  PONTOS ${String(this.clearStageScore).padStart(6, '0')}  ·  TEMPO ${this.fmtTime(this.clearStageTime)}`,
        cx, 124 + oy, 15, '#ddd');
      this.ent(2);
      this.text('RANKING DA FASE', cx, 158 + oy, 16, '#FFD400');
      this.ent(3);
      this.drawScoreTable(186 + oy, this.phone ? this.fb - 110 : undefined);
      if (this.boardOffline) this.text('offline — salvo localmente', cx, this.fb - 92, 12, '#d99');
      this.ent(4);
      const last = this.stageIdx >= ns.stages.length - 1;
      this.button((last ? 'FINALIZAR' : 'CONTINUAR') + this.kb('SPACE'), cx, this.fb - 40, 280, 44, 'confirm',
        { primary: true, size: 20 });
    }

    // Shared high-scores table; `top` is the header baseline. Handles the
    // loading and empty states too.
    // `bottom`: rows stop before this y (defaults to h - 70).
    drawScoreTable(top, bottom) {
      const cx = this.w / 2;
      bottom = bottom || this.fb - 70;
      if (this.boardLoading) { this.text('carregando…', cx, top + 30, 16, '#aaa'); return; }
      const list = this.scores || [];
      if (!list.length) { this.text('(sem pontuações ainda)', cx, top + 30, 15, '#888'); return; }
      const DEVICE = { web: 'WEB', mobile: 'MOB' };

      // Column x positions: # NOME NAVE DISP TEMPO SCORE (SCORE right-aligned).
      // Desktop keeps its fixed layout; phones derive a compact one from the
      // (enlarged) character width so the bigger text still fits.
      let X;
      if (this.phone) {
        this.ctx.font = font(this.ts(15));
        const cw = this.ctx.measureText('0').width;
        const chars = [2, 16, 4, 3, 5, 6];
        const left = 14, right = this.w - 14;
        const gap = (right - left - chars.reduce((a, b) => a + b, 0) * cw) / (chars.length - 1);
        X = [];
        let x = left;
        for (const c of chars) { X.push(x); x += c * cw + gap; }
        X[5] = right;
      } else {
        X = [cx - 262, cx - 228, cx + 20, cx + 92, cx + 160, cx + 262];
      }
      const rowH = this.phone ? 30 : 24;

      this.text('#',     X[0], top, 12, '#777', 'left');
      this.text('NOME',  X[1], top, 12, '#777', 'left');
      this.text('NAVE',  X[2], top, 12, '#777', 'left');
      this.text('DISP',  X[3], top, 12, '#777', 'left');
      this.text('TEMPO', X[4], top, 12, '#777', 'left');
      this.text('SCORE', X[5], top, 12, '#777', 'right');
      let y = top + rowH;
      for (let i = 0; i < list.length && y < bottom; i++) {
        const e = list[i];
        const key = e.name + '|' + e.score + '|' + e.ship;
        const rowColor = (this.myEntryKey && key === this.myEntryKey) ? '#FFD400' : '#ddd';
        this.text(String(i + 1).padStart(2, ' '), X[0], y, 15, rowColor, 'left');
        this.text(e.name, X[1], y, 15, rowColor, 'left');
        this.text(e.ship || '-', X[2], y, 15, rowColor, 'left');
        this.text(DEVICE[e.device] || '—', X[3], y, 15, rowColor, 'left');
        this.text(this.fmtTime(e.total_time), X[4], y, 15, rowColor, 'left');
        this.text(String(e.score).padStart(6, '0'), X[5], y, 15, rowColor, 'right');
        y += rowH;
      }
    }

    fmtTime(s) {
      s = Math.max(0, Math.round(s || 0));
      return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    }

    drawMenu() {
      const ctx = this.ctx;
      this.ent(0);
      this.text('AXIS INVADERS', this.w / 2, this.h / 2 - 90, 60, '#fff');
      this.ent(1);
      this.text('Beware of the dangers lurking about', this.w / 2, this.h / 2 - 40, 16, '#888');
      this.text('Nicholas Cage  -  BYD no trânsito  -  Samba Agregado', this.w / 2, this.h / 2 + 0, 16, '#aaa');
      // Spaced to stay clear of the keyboard help line below, also on a
      // phone held sideways (600 tall with enlarged buttons).
      this.ent(2);
      this.button('JOGAR' + this.kb('SPACE'), this.w / 2, this.h / 2 + 60 * this.S, 260, 48, 'confirm', { primary: true, size: 22 });
      this.ent(3);
      this.button('2 JOGADORES' + this.kb('2'), this.w / 2, this.h / 2 + 114 * this.S, 260, 40, 'duo');
      this.ent(4);
      this.button('RANKING' + this.kb('R'), this.w / 2, this.h / 2 + 166 * this.S, 260, 40, 'ranking');
      // Retro TV look on/off (top-right corner, out of the way of the menu).
      this.button('TV ' + (ns.crt.on ? 'ON' : 'OFF') + this.kb('C'), this.w - 78 * this.S, 34 * this.S, 120, 30, 'crt', { fixedW: false, size: 14 });
      this.ent(5);
      if (!this.touchMode) {
        this.text('arrows / WASD = move    Space = fire    P = pause', this.w / 2, this.fb - 40, 13, '#666');
      }
    }

    drawSelect() {
      const ctx = this.ctx;
      if (!this.shipPreviews) {
        this.shipPreviews = {};
        for (const id of ns.ships.order) {
          this.shipPreviews[id] = ns.sprites.buildShipPreview(id);
        }
      }
      const bars = ns.ships.statBars();

      const oy = this.oy;
      this.ent(0);
      this.text('SELECT YOUR SHIP', this.w / 2, 70 + oy, 40, '#fff');
      this.ent(1);
      this.text(this.touchMode ? 'toque numa nave para escolher' : '← →  escolher    Space / Enter  confirmar',
        this.w / 2, 110 + oy, 15, '#888');

      const n = ns.ships.order.length;
      const slotW = this.w / n;
      for (let i = 0; i < n; i++) {
        const id = ns.ships.order[i];
        const def = ns.ships.defs[id];
        const cx = slotW * i + slotW / 2;
        const selected = i === this.selIdx;

        // Card backdrop + highlight for the active selection.
        const cardW = slotW - 36;
        const cardX = cx - cardW / 2;
        const cardY = 150 + oy;
        const cardH = 300;
        // Cards enter one by one (their stat bars fill as they arrive); the
        // chosen card pops with a little overshoot.
        const k = this.ent(2 + i);
        const rise = this.entDy;
        this.entDy = 0;
        const pop = selected ? this.cardPop() : 1;
        ctx.save();
        ctx.translate(cx, cardY + cardH / 2 + rise);
        ctx.scale(pop, pop);
        ctx.translate(-cx, -(cardY + cardH / 2));
        ctx.fillStyle = selected ? 'rgba(255,212,0,0.10)' : 'rgba(255,255,255,0.04)';
        ctx.fillRect(cardX, cardY, cardW, cardH);
        ctx.strokeStyle = selected ? '#FFD400' : 'rgba(255,255,255,0.15)';
        ctx.lineWidth = selected ? 3 : 1;
        ctx.strokeRect(cardX, cardY, cardW, cardH);
        ns.ui.add({ x: cardX, y: cardY, w: cardW, h: cardH }, 'pick', i);

        // Ship sprite, centered near the top of the card.
        const spr = this.shipPreviews[id];
        ctx.drawImage(spr, cx - spr.width / 2, cardY + 40 - spr.height / 2);

        this.text(def.name, cx, cardY + 110, 30, selected ? '#FFD400' : '#fff');
        this.text(def.desc, cx, cardY + 140, this.fitSize(def.desc, this.ts(13), cardW - 12), '#aaa', 'center', true);

        // Stat bars.
        const fill = easeOutCubic((k - 0.3) / 0.7);
        this.drawStatBar('SPEED', cardX + 20, cardY + 170, cardW - 40, bars[id].speed * fill);
        this.drawStatBar('POWER', cardX + 20, cardY + 207, cardW - 40, bars[id].power * fill);
        this.drawStatBar('AREA',  cardX + 20, cardY + 244, cardW - 40, bars[id].area * fill);
        ctx.restore();
      }
      this.ent(2 + n);

      const label = !this.mp ? 'LANÇAR' : (this.mp.ready ? 'PRONTO ✓' : 'PRONTO');
      this.button(label + this.kb('SPACE'), this.w / 2, 530 + oy, 280, 50, 'confirm', { primary: true, size: 22 });
    }

    // Selected ship card: grows back from 94% with an overshoot when chosen.
    cardPop() {
      const now = performance.now();
      if (this.popSel !== this.selIdx) { this.popSel = this.selIdx; this.popAt = now; }
      const a = (now - this.popAt) / 1000;
      return a < 0.28 ? 0.94 + 0.06 * easeOutBack(a / 0.28) : 1;
    }

    drawStatBar(label, x, y, w, ratio) {
      const ctx = this.ctx;
      this.text(label, x, y, 12, '#888', 'left');
      const barX = x;
      const barY = y + 10;
      const barW = w;
      const barH = 8;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(barX, barY, barW, barH);
      ctx.fillStyle = '#3eff70';
      ctx.fillRect(barX, barY, Math.max(4, barW * ratio), barH);
    }

    drawStory(stage) {
      const ctx = this.ctx;
      const cx = this.w / 2;
      const pal = ns.sprites.PALETTES[this.stageIdx] || [null, '#fff', '#ccc', '#fff'];
      const accent = pal[3] || pal[1] || '#FFD400';
      const t = this.storyT;

      // Dark panel over the animated themed background.
      ctx.fillStyle = 'rgba(0,0,0,0.62)';
      ctx.fillRect(0, 0, this.w, this.h);

      // Boss looming at the top: fade-in + slide-down + gentle bob.
      if (this.sprites && this.sprites.boss) {
        const boss = this.sprites.boss;
        const appear = Math.min(1, t / 0.6);
        const scale = Math.min(1, 320 / boss.width, 200 / boss.height);
        const bw = boss.width * scale, bh = boss.height * scale;
        const by = 64 + this.oy - (1 - appear) * 40 + Math.sin(t * 2) * 6;
        ctx.save();
        ctx.globalAlpha = appear;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(boss, cx - bw / 2, by, bw, bh);
        ctx.restore();
      }

      // Level badge + stage name + accent divider.
      const oy = this.oy;
      this.text(`NÍVEL ${this.stageIdx + 1}`, cx, 300 + oy, 18, accent);
      this.text(stage.name, cx, 332 + oy, this.fitSize(stage.name, 34, this.w - 40), '#fff', 'center', true);
      ctx.fillStyle = accent;
      ctx.fillRect(cx - 120, 350 + oy, 240, 2);

      // Narrative text with typewriter reveal + blinking cursor while typing.
      const text = stage.story || '';
      const shown = Math.min(text.length, Math.floor(t * STORY_CPS));
      const full = shown >= text.length;
      const lines = this.wrapLines(text.slice(0, shown), this.w - (this.phone ? 50 : 160), 19);
      const cursor = (!full && (Math.floor(performance.now() / 250) % 2 === 0)) ? '▌' : '';
      if (cursor) {
        if (lines.length) lines[lines.length - 1] += cursor;
        else lines.push(cursor);
      }
      let ty = 386 + oy;
      for (const ln of lines) { this.text(ln, cx, ty, 19, '#eaeaea'); ty += this.phone ? 36 : 28; }

      // Player ship sliding up from the bottom.
      if (this.sprites && this.sprites.player) {
        const ship = this.sprites.player;
        const appear = Math.min(1, t / 0.8);
        const sy = (this.fb - 70) + (1 - appear) * 50;
        ctx.save();
        ctx.globalAlpha = appear;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(ship, cx - ship.width / 2, sy);
        ctx.restore();
      }

      // Prompt once the text is fully revealed.
      if (this.advSent) {
        this.text('aguardando ' + this.partnerName + '…', cx, this.fb - 24, 15, '#888');
      } else if (full && (Math.floor(performance.now() / 450) % 2 === 0)) {
        this.text(this.touchMode ? 'toque para continuar  ▸' : 'press any key  ▸', cx, this.fb - 24, 15, accent);
      }
    }

    // Greedy word-wrap. `size` is the nominal size passed to text() (phone
    // enlargement is applied here too, so measuring matches drawing).
    wrapLines(str, maxWidth, size) {
      const ctx = this.ctx;
      ctx.font = font(this.ts(size));
      const lines = [];
      let cur = '';
      for (const word of str.split(' ')) {
        const test = cur ? cur + ' ' + word : word;
        if (cur && ctx.measureText(test).width > maxWidth) { lines.push(cur); cur = word; }
        else cur = test;
      }
      if (cur) lines.push(cur);
      return lines;
    }

    drawIntro(stage) {
      const ctx = this.ctx;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(0, this.h / 2 - 70, this.w, 140);
      this.text(stage.name, this.w / 2, this.h / 2 - 18, this.fitSize(stage.name, 48, this.w - 40), '#fff', 'center', true);
      this.text(stage.subtitle, this.w / 2, this.h / 2 + 26, 15, '#bbb');
    }

    drawHUD() {
      const ctx = this.ctx;
      const barH = this.phone ? 40 : 32;
      const ty = barH / 2;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(0, 0, this.w, barH);
      if (this.partner) {
        // Co-op: partner's lives under the bar; our own stay in the usual spot.
        const n = Math.max(0, this.partnerLives);
        const hearts = '♥'.repeat(n) + '·'.repeat(Math.max(0, 3 - n));
        this.text(this.partnerName + ' ' + hearts, this.w - 16, barH + 14, 12,
          this.partnerDead ? '#777' : '#ccc', 'right');
        if (this.dead) this.text('você caiu · volta na próxima fase', this.w / 2, this.h * 0.62, 16, '#FF8080');
      }
      // The score counts up to its value (yellow while counting) instead of jumping.
      const now = performance.now();
      const hdt = Math.min(0.05, (now - (this.hudAt || now)) / 1000);
      this.hudAt = now;
      if (this.shownScore == null || this.shownScore > this.score) this.shownScore = this.score;
      else if (this.shownScore < this.score) {
        this.shownScore += Math.ceil((this.score - this.shownScore) * Math.min(1, hdt * 10));
      }
      const counting = this.shownScore < this.score;
      this.text(`SCORE ${String(this.shownScore).padStart(5, '0')}`, 16, ty, 16, counting ? '#FFD400' : '#fff', 'left');
      this.text(`STAGE ${this.stageIdx + 1}/${ns.stages.length}`, this.w / 2, ty, 16, '#fff');
      const lives = '♥'.repeat(Math.max(0, this.lives)) +
                    '·'.repeat(Math.max(0, 3 - this.lives));
      if (!this.touchMode) {
        this.text(`LIVES ${lives}`, this.w - 16, ty, 16, '#fff', 'right');
        return;
      }
      // Touch: pause button in the corner (no P key on a phone). Its tap area is
      // larger than the drawn button so it's easy to hit with a thumb.
      this.text(lives, this.w - 72, ty, 16, '#fff', 'right');
      const bx = this.w - 40, by = ty;
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(bx - 22, by - 13, 44, 26);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx - 21, by - 12, 42, 24);
      ctx.fillStyle = '#fff';
      ctx.fillRect(bx - 7, by - 7, 4, 14);
      ctx.fillRect(bx + 3, by - 7, 4, 14);
      if (this.state === STATES.PLAY) ns.ui.add({ x: this.w - 80, y: 0, w: 80, h: 60 }, 'pause');
    }

    // Canvas button: draws it and registers its rect for mouse/touch hit-testing.
    // On phones it is enlarged (PHONE_UI) unless `fixedW` (e.g. ranking tabs).
    button(label, cx, cy, w, h, action, opts) {
      opts = opts || {};
      const ctx = this.ctx;
      if (this.phone) {
        if (!opts.fixedW) w = Math.min(this.w - 40, Math.round(w * this.S));
        h = Math.round(h * this.S);
      }
      const ey = this.entDy || 0; // cascading entrance (text() applies it to the label itself)
      const x = Math.round(cx - w / 2);
      const y = Math.round(cy + ey - h / 2);
      const primary = !!opts.primary;

      // Press feedback: squeeze to 92%, then spring back with a little
      // overshoot (ease-out-back) in ~0.2 s. Hover (mouse only) brightens.
      let s = 1;
      const press = ns.ui.state.press;
      if (press && press.action === action && press.payload === opts.payload) {
        const a = (performance.now() - press.t) / 1000;
        if (a < 0.06) s = 1 - 0.08 * (a / 0.06);
        else if (a < 0.26) s = 0.92 + 0.08 * easeOutBack((a - 0.06) / 0.2);
      }
      const hv = ns.ui.state.hover;
      const hover = !!hv && hv.x >= x && hv.x <= x + w && hv.y >= y && hv.y <= y + h;

      const dw = w * s, dh = h * s;
      const dx = Math.round(cx - dw / 2), dy = Math.round(cy + ey - dh / 2);
      ctx.fillStyle = primary ? (hover ? 'rgba(255,212,0,0.28)' : 'rgba(255,212,0,0.16)')
        : (hover ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.06)');
      ctx.fillRect(dx, dy, dw, dh);
      ctx.strokeStyle = primary ? '#FFD400' : (hover ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.35)');
      ctx.lineWidth = 2;
      ctx.strokeRect(dx + 1, dy + 1, dw - 2, dh - 2);
      const size = this.ts(opts.size || 18) * s;
      this.text(label, cx, cy + 1, Math.round(size), primary ? '#FFD400' : (hover ? '#fff' : '#ddd'), 'center', true);
      ns.ui.add({ x, y, w, h }, action, opts.payload, opts.onPress); // hit area stays full size
    }

    // Key hint suffix shown only when the player is using the keyboard.
    kb(key) {
      return ns.input.mode === 'keyboard' ? `  [${key}]` : '';
    }

    get touchMode() { return ns.input.mode === 'touch'; }

    // Extra vertical offset that re-centers 600px-tall layouts on a taller
    // (portrait) canvas. 0 on desktop, so desktop layouts are unchanged.
    get oy() { return Math.max(0, (this.h - 600) / 2); }

    // Bottom of the content area for menu/ranking screens. Equals the canvas
    // bottom up to 900px tall; on taller (full-screen phone) canvases it stays
    // centered so buttons sit near the content, away from the very bottom edge.
    get fb() { return this.h - Math.max(0, (this.h - 900) / 2); }

    // Effective font size for a nominal size: small text grows on phones.
    ts(size) { return this.phone && size < 22 ? Math.round(size * PHONE_TEXT) : size; }

    // Largest font size <= `size` at which `str` fits in `maxW`. Returns an
    // *effective* size — draw it with text(..., exact = true).
    fitSize(str, size, maxW) {
      this.ctx.font = font(size);
      const w = this.ctx.measureText(str).width;
      return w > maxW ? Math.floor(size * maxW / w) : size;
    }

    // Draw text. `size` is nominal (enlarged on phones) unless `exact`.
    // Centered text never runs off the canvas: it shrinks to fit the width.
    text(str, x, y, size, color, align, exact) {
      const ctx = this.ctx;
      align = align || 'center';
      y += this.entDy || 0; // cascading entrance of the current screen
      let s = exact ? size : this.ts(size);
      ctx.font = font(s);
      if (align === 'center') {
        const maxW = this.w - 24;
        const w = ctx.measureText(str).width;
        if (w > maxW) { s = Math.floor(s * maxW / w); ctx.font = font(s); }
      }
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      ctx.fillText(str, x, y);
    }

    // Short vibration on phones that support it (Android; iOS browsers don't).
    buzz(pattern) {
      if (this.phone && navigator.vibrate) {
        try { navigator.vibrate(pattern); } catch (e) { /* ignore */ }
      }
    }
  }

  ns.Game = Game;
  ns.STATES = STATES;
})();
