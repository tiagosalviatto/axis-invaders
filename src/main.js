(function () {
  const ns = window.AxisInvaders;
  const canvas = document.getElementById('game');

  // Layout, decided once at load:
  //  - phone/tablet (coarse pointer): touch layout (full-screen game, no scroll/zoom);
  //    held upright it also gets a portrait play area that fills the screen.
  //  - "?portrait" in the URL forces the phone layout on desktop, for testing.
  const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const forcePortrait = new URLSearchParams(location.search).has('portrait');
  const touchLayout = coarse || forcePortrait;
  const portrait = forcePortrait || (coarse && window.innerHeight > window.innerWidth);
  if (touchLayout) document.documentElement.classList.add('touch');
  if (coarse) ns.input.setMode('touch'); // show touch wording from the first screen

  // Logical play area (game coordinates) + backing resolution. On phones the
  // canvas gets real device pixels (capped at 2x for performance) so text and
  // sprites are sharp; desktop stays at 1x so its sizing is unchanged.
  // Portrait: 600 wide and as tall as the screen's shape, so the game fills the
  // whole screen down to the bottom edge (clamped to keep the field sane).
  const W = portrait ? 600 : 800;
  const H = portrait
    ? Math.round(Math.min(1400, Math.max(900, 600 * window.innerHeight / window.innerWidth)))
    : 600;

  // Size the play area. Also used by co-op: the guest adopts the host's size,
  // so both phones simulate/draw the exact same field (letterboxed if needed).
  function setView(w, h) {
    const dpr = touchLayout ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ns.view = { w, h, dpr };
    document.documentElement.style.setProperty('--game-aspect', String(w / h));
    if (ns.game) ns.game.resize();
  }
  setView(W, H);
  ns.setView = setView;
  setView.initial = { w: W, h: H }; // restored when a co-op guest leaves the room

  ns.ui.attach(canvas);
  ns.touch.attach(canvas);

  ns.sprites.preloadAssets().then(() => {
    const game = new ns.Game(canvas);
    ns.game = game; // exposed for debugging / preview inspection

    // Opened from a co-op invite (QR code / NFC app): go straight to it.
    const invite = ns.net.codeFromLocation();
    if (invite) game.openInvite(invite);
    let lastT = performance.now();

    function frame(t) {
      // Scheduled first: an error in one frame (e.g. a bad network message in
      // co-op) must not stop the game loop for good.
      requestAnimationFrame(frame);
      let dt = (t - lastT) / 1000;
      if (dt > 0.033) dt = 0.033; // clamp big hitches (tab switch, GC pauses)
      if (dt < 0) dt = 0;
      lastT = t;
      try {
        game.update(dt);
        game.draw(t);
      } catch (e) {
        console.error(e);
      }
    }

    requestAnimationFrame((t) => { lastT = t; frame(t); });
  });
})();
