(function () {
  const ns = (window.AxisInvaders = window.AxisInvaders || {});

  // 2-player co-op over ns.net (one Supabase Realtime channel per room).
  //
  // Roles: the HOST (who created the room) runs the whole simulation and is
  // the only source of truth; the GUEST (who opened the invite link) moves its
  // own ship locally, sends it to the host and draws what the host sends back.
  //
  // This file owns the room lifecycle (create/join/leave), the handshake and
  // lobby, keeping both phones on the same screen (story/intro/play/clear/...),
  // and detecting a partner that went quiet. Game-state snapshots live in
  // ns.coopSync (added with the gameplay sync).

  const PROTO = 1;            // wire protocol version: phones on different releases don't pair
  const LOST_AFTER = 4;       // seconds of silence before "connection lost"
  const SEAT_GRACE = 15;      // a silent guest keeps its seat this long before another id may take it
  const HELLO_EVERY = 1.5;    // guest re-sends hello until welcomed...
  const HELLO_EVERY_FULL = 3; // ...and slower while the seat is held for someone else
  const GO_BURST = 3;         // seconds after a screen change during which `go` repeats every second
  const LOBBY_EVERY = 1;      // lobby state is re-sent (cheap, self-healing)
  const GO_EVERY = 1;         // host re-sends the current screen (resync)...
  const GO_EVERY_PLAY = 5;    // ...but rarely during play: snapshots carry the stage

  // Game states that are mirrored on the guest, and their wire names.
  const SYNCED = ['story', 'intro', 'play', 'clear', 'over', 'win'];

  function S() { return ns.STATES; }

  function newMp(role, code) {
    return {
      role, code,
      url: ns.net.roomUrl(code),
      peer: null,            // { id?, name, ship, ready }
      ready: false,          // our own "PRONTO"
      welcomed: false,       // guest: host answered our hello
      full: false,           // guest: room already had two players
      started: false,        // left the lobby (game running)
      peerLeft: false,       // partner said bye after the game started
      lost: false,           // partner (or our socket) silent for too long
      joinedAt: 0,           // performance.now() when our socket joined
      t: { hello: 0, lobby: 0, go: 0 },
      sent: { st: null, stage: -1 }, // last screen broadcast by the host
      unsub: []
    };
  }

  function listen(game, event, fn) {
    game.mp.unsub.push(ns.net.on(event, (p) => { if (game.mp) fn(p); }));
  }

  // -- Host --------------------------------------------------------------

  function host(game) {
    const code = ns.net.newCode();
    game.mp = newMp('host', code);
    game.state = S().PAIR;
    const mp = game.mp;

    listen(game, 'hello', (p) => {
      const id = p._f;
      const page = p._n; // which page load of that player (net.js pageNonce)
      if (typeof id !== 'string') return;
      if (p.v !== PROTO) { ns.net.send('ver', { to: id, tn: page, v: PROTO }); return; }
      const sameGuest = mp.peer && mp.peer.id === id;
      const samePage = sameGuest && mp.peer.nonce === page;
      // How long the seated page has really been gone: its silence (net.js
      // only counts that exact page, not a reload of it), but not counting
      // time our own connection was down.
      const ownUp = mp.joinedAt ? (performance.now() - mp.joinedAt) / 1000 : 0;
      const gone = Math.min(ns.net.peerSilence(), ownUp);
      // A reloaded guest keeps its id (net.js) and takes its seat back once
      // its old page is silent; a second live page with that id (a duplicated
      // tab) doesn't. Another id only gets the seat once the guest left or has
      // been gone a while (its tab storage was wiped): a blip isn't enough.
      const seatFree = !mp.peer || mp.peerLeft ||
        (sameGuest ? gone >= LOST_AFTER : (mp.lost && gone > SEAT_GRACE));
      if (!samePage && !seatFree) { ns.net.send('full', { to: id, tn: page }); return; }
      if (!sameGuest) mp.peer = { id, name: 'P2', ship: null, ready: false };
      if (!samePage) {
        mp.peer.nonce = page;
        mp.pauseSeq = 0;          // a new page numbers its pause requests from scratch
        mp.pendingPause = false;
        if (!mp.started) { mp.peer.ship = null; mp.peer.ready = false; } // it hasn't chosen yet
      }
      ns.net.setPeer(id, page);
      mp.peer.name = typeof p.name === 'string' ? p.name.slice(0, 16) : mp.peer.name;
      mp.peerLeft = false;
      ns.net.send('welcome', {
        v: PROTO, to: id, tn: page, name: game.playerName,
        world: { w: game.w, h: game.h, pad: game.thumbZone }
      });
      if (game.state === S().PAIR) game.enterDuoSelect();
      sendLobby(game);
      if (mp.started) sendGo(game, true);
    });

    listen(game, 'lobby', (p) => applyLobby(mp, p));

    if (ns.coopSync) ns.coopSync.attach(game, listen);
    listen(game, 'adv', (p) => game.remoteAdvance(p));
    listen(game, 'pause', (p) => game.remotePause(!!p.on, p.seq));
    listen(game, 'bye', () => onBye(game));

    connect(game, code);
  }

  // Joins the channel; a permanent failure (e.g. realtime not configured) is
  // shown on the PAIR/JOIN screen instead of "connecting..." forever.
  function connect(game, code) {
    const mp = game.mp;
    // Retries go on in the background; a later success clears the error
    // (not a version mismatch: reconnecting doesn't fix that).
    mp.unsub.push(ns.net.onStatus((s) => {
      if (s !== 'joined' || game.mp !== mp) return;
      if (!mp.errorSticky) mp.error = null;
      mp.joinedAt = performance.now();
    }));
    ns.net.connect(code).catch((e) => {
      if (game.mp === mp && ns.net.status !== 'joined') mp.error = e.message || 'erro de conexão';
    });
  }

  function applyLobby(mp, p) {
    if (!mp.peer || mp.started) return;
    mp.peer.ship = isShip(p.ship) ? p.ship : null;
    mp.peer.ready = !!p.ready;
  }

  function isShip(k) {
    return typeof k === 'string' && Object.prototype.hasOwnProperty.call(ns.ships.defs, k);
  }

  function versionError(mp) {
    mp.error = 'versão diferente da do anfitrião — recarreguem a página';
    mp.errorSticky = true;
  }

  // -- Guest -------------------------------------------------------------

  function join(game, code) {
    game.mp = newMp('guest', code);
    game.state = S().JOIN;
    const mp = game.mp;

    listen(game, 'welcome', (p) => {
      if (!ns.net.isForMe(p)) return;
      if (p.v !== PROTO) { versionError(mp); return; }
      const first = !mp.welcomed;
      mp.welcomed = true;
      mp.full = false;
      ns.net.setPeer(p._f, p._n);
      mp.peer = mp.peer || { name: 'P1', ship: null, ready: false };
      if (typeof p.name === 'string' && p.name) mp.peer.name = p.name.slice(0, 16);
      const wd = p.world;
      if (first && wd && wd.w >= 300 && wd.w <= 1600 && wd.h >= 300 && wd.h <= 1600 && ns.setView) {
        ns.setView(Math.round(wd.w), Math.round(wd.h));
        // Same thumb area as the host, so both phones agree on where ships sit.
        if (typeof wd.pad === 'number' && wd.pad >= 0 && wd.pad < wd.h / 3) game.thumbZone = Math.round(wd.pad);
      }
      if (first && game.state === S().JOIN) game.enterDuoSelect();
      sendLobby(game);
    });

    // The seat is taken. Before we ever got in: keep asking slowly (it frees
    // up if the other device leaves). After we were in: we were replaced.
    listen(game, 'full', (p) => {
      if (!ns.net.isForMe(p)) return;
      if (mp.peer) { mp.displaced = true; mp.peerLeft = true; return; }
      mp.full = true;
    });
    listen(game, 'ver', (p) => { if (ns.net.isForMe(p)) versionError(mp); });

    listen(game, 'lobby', (p) => applyLobby(mp, p));

    if (ns.coopSync) ns.coopSync.attach(game, listen);
    listen(game, 'go', (p) => applyGo(game, p));
    listen(game, 'pause', (p) => game.remotePause(!!p.on));
    listen(game, 'bye', () => { if (mp.welcomed) onBye(game); }); // not from a stranger before we're in

    // After a reconnect we introduce ourselves again right away: in the lobby
    // to be welcomed back, during the run so the host resyncs us at once
    // (its answer includes the current screen).
    mp.unsub.push(ns.net.onStatus((s) => {
      if (s !== 'joined' || game.mp !== mp) return;
      mp.t.hello = HELLO_EVERY;
      if (mp.started) sendHello(game);
      else mp.welcomed = false;
    }));

    connect(game, code);
  }

  // -- Shared --------------------------------------------------------------

  function sendHello(game) {
    ns.net.send('hello', { v: PROTO, name: game.playerName });
  }

  function sendLobby(game) {
    const mp = game.mp;
    if (!mp) return;
    mp.t.lobby = 0;
    ns.net.send('lobby', { ship: game.duoShip(), ready: mp.ready });
  }

  function onBye(game) {
    const mp = game.mp;
    if (!mp) return;
    if (mp.role === 'host' && !mp.started) {
      // Guest left the lobby: free the seat and wait for someone else.
      mp.peer = null;
      mp.ready = false;
      ns.net.setPeer(null);
      game.state = S().PAIR;
      return;
    }
    mp.peerLeft = true;
    mp.byeAt = performance.now(); // undone if the partner speaks again (see update)
  }

  // Leave the room (menu buttons, game over...). Tells the partner first.
  function leave(game) {
    const mp = game.mp;
    if (!mp) return;
    ns.net.send('bye', {});
    mp.unsub.forEach(fn => fn());
    ns.net.close();
    game.mp = null;
    clearInviteUrl();
  }

  // Drop "?room=" so a reload doesn't reopen the invite.
  function clearInviteUrl() {
    if (ns.net.codeFromLocation() && history.replaceState) {
      const q = new URLSearchParams(location.search);
      q.delete('room');
      const s = q.toString().replace(/=(?=&|$)/g, ''); // keep bare flags like "?portrait"
      history.replaceState(null, '', location.pathname + (s ? '?' + s : ''));
    }
  }

  // Wire name of the current screen, or null if it isn't mirrored.
  function screenName(game) {
    const st = game.state;
    return SYNCED.indexOf(st) >= 0 ? st : null;
  }

  // Host: tell the guest which screen/stage we're on (+ what that screen needs).
  function sendGo(game, force) {
    const mp = game.mp;
    const st = screenName(game);
    if (!st) return;
    const changed = mp.sent.st !== st || mp.sent.stage !== game.stageIdx;
    // Every second on menus-like screens and right after any change (so one
    // lost message can't strand the guest); every 5 s once play has settled.
    const settled = (st === 'play' || st === 'intro') && mp.sentSince > GO_BURST;
    const every = settled ? GO_EVERY_PLAY : GO_EVERY;
    if (!force && !changed && mp.t.go < every) return;
    // Effects from the frame that left PLAY (last explosion, last hit) would
    // otherwise never reach the guest: no snapshot is sent on these screens.
    const fx = game.fxQueue && game.fxQueue.length ? game.fxQueue : undefined;
    const sent = ns.net.send('go', {
      st, stage: game.stageIdx,
      ships: [game.shipId, game.partnerShip],
      names: [game.playerName, game.partnerName],
      sc: game.score,
      clear: st === 'clear' ? { score: game.clearStageScore, time: game.clearStageTime } : null,
      g: mp.peer && (mp.peer.id + ':' + mp.peer.nonce), // which page holds the guest seat (a displaced guest finds out)
      fx
    });
    if (!sent) return; // retried next frame (nothing recorded as sent)
    if (changed) { mp.sent.st = st; mp.sent.stage = game.stageIdx; mp.sentSince = 0; }
    mp.t.go = 0;
    if (fx) game.fxQueue = [];
  }

  // Guest: follow the host to the screen it is on. Idempotent (re-sent each second).
  function applyGo(game, p) {
    const mp = game.mp;
    if (mp.peer && typeof p.g === 'string' && p.g !== ns.net.clientId + ':' + ns.net.pageNonce) {
      // Someone else took our seat while we were away.
      mp.displaced = true;
      mp.peerLeft = true;
      return;
    }
    if (!mp.welcomed || SYNCED.indexOf(p.st) < 0) return;
    const ship = (k) => (isShip(k) ? k : null);
    if (!mp.started) {
      mp.started = true;
      game.partnerShip = (Array.isArray(p.ships) && ship(p.ships[0])) || ns.ships.DEFAULT;
      // Ours, as the host has it (matters after a reload).
      if (Array.isArray(p.ships) && ship(p.ships[1])) game.shipId = p.ships[1];
      const n = Array.isArray(p.names) && p.names[0];
      game.partnerName = typeof n === 'string' && n ? n.slice(0, 16) : mp.peer.name;
      game.startCoopGame();
    }
    if (typeof p.sc === 'number' && isFinite(p.sc)) game.score = p.sc;
    const stage = Math.max(0, Math.min(ns.stages.length - 1, p.stage | 0));
    if (game.stageIdx !== stage || !game.grid) game.startStage(stage);

    const st = S();
    if (p.st === 'story') {
      if (game.state !== st.STORY) game.startStage(stage);
    } else if (p.st === 'intro') {
      if (game.state !== st.INTRO) game.beginIntro();
    } else if (p.st === 'play') {
      if (game.state !== st.PLAY) { ns.input.clear(); game.state = st.PLAY; }
    } else if (p.st === 'clear') {
      if (p.clear && isFinite(p.clear.score) && isFinite(p.clear.time)) {
        game.clearStageScore = +p.clear.score;
        game.clearStageTime = +p.clear.time;
      }
      if (game.state !== st.CLEAR) {
        ns.input.clear();
        game.state = st.CLEAR;
        game.advSent = false;
        ns.audio.playClear();
        ns.juice.vibrate([20, 50, 20, 50, 40]);
      }
    } else if (p.st === 'over' || p.st === 'win') {
      if (game.state !== p.st) game.endGame(p.st);
    }
    if (Array.isArray(p.fx) && ns.coopSync) p.fx.forEach(f => ns.coopSync.applyFx(game, f));
  }

  // Called every frame while game.mp is set.
  function update(game, dt) {
    const mp = game.mp;
    if (!mp) return;
    const net = ns.net;
    for (const k in mp.t) mp.t[k] += dt;

    if (net.status === 'joined' && !mp.joinedAt) mp.joinedAt = performance.now();

    // A "bye" is undone when the partner speaks again (e.g. the page came
    // back from the browser's back/forward cache, or was reloaded).
    if (mp.peerLeft && !mp.displaced && mp.byeAt && net.stats.lastPeerAt > mp.byeAt + 100) {
      mp.peerLeft = false;
    }

    // Lost: our socket is down, or the partner has been silent too long.
    // (Guest: from the first welcome on, also while re-introducing itself
    // after a reconnect.)
    const wasLost = mp.lost;
    const hasPartner = !!mp.peer;
    mp.lost = hasPartner && !mp.peerLeft &&
      (net.status !== 'joined' || net.peerSilence() > LOST_AFTER);
    // Both phones come back from a connection drop paused, not mid-fight.
    // On the guest this is a real (numbered) request, re-sent until the host
    // confirms it, so an older pending "unpause" can't win after reconnecting.
    if (mp.lost && !wasLost && game.state === S().PLAY && !game.paused) game.setPaused(true);
    mp.sentSince = (mp.sentSince || 0) + dt;

    const helloEvery = mp.full ? HELLO_EVERY_FULL : HELLO_EVERY;
    if (mp.role === 'guest' && !mp.welcomed && !mp.errorSticky && net.status === 'joined' && mp.t.hello >= helloEvery) {
      mp.t.hello = 0;
      sendHello(game);
    }

    const inLobby = game.state === S().SELECT && !mp.started;
    if (inLobby && mp.t.lobby >= LOBBY_EVERY) sendLobby(game);

    if (mp.role === 'host') {
      if (inLobby && mp.ready && mp.peer && mp.peer.ready && mp.peer.ship && !mp.lost) {
        mp.started = true;
        game.partnerShip = mp.peer.ship;
        game.partnerName = mp.peer.name;
        game.startCoopGame();
      }
      if (mp.started && !mp.peerLeft) sendGo(game, false);
    }

    if (ns.coopSync) ns.coopSync.update(game, dt);
  }

  // True while the "connection lost / partner left" overlay freezes the game.
  // Not on the final screens: the partner leaving there is just goodbye.
  function blocked(game) {
    const mp = game.mp;
    if (!mp || !(mp.lost || mp.peerLeft)) return false;
    return game.state !== S().OVER && game.state !== S().WIN;
  }

  // Seconds the guest has been in the room without the host answering.
  function waitingForHost(game) {
    const mp = game.mp;
    if (!mp || mp.role !== 'guest' || mp.welcomed || !mp.joinedAt) return 0;
    return (performance.now() - mp.joinedAt) / 1000;
  }

  // Closing/reloading the page: tell the partner right away instead of
  // letting it wait for the silence timeout.
  // Not when the page only goes into the back/forward cache (it may return).
  window.addEventListener('pagehide', (e) => {
    if (!e.persisted && ns.game && ns.game.mp) ns.net.send('bye', {});
  });

  ns.coop = { host, join, leave, update, sendLobby, waitingForHost, clearInviteUrl, blocked };
})();
