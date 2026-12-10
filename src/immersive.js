(function () {
  const ns = (window.AxisInvaders = window.AxisInvaders || {});

  // Phones playing in a browser (e.g. the co-op guest who opened an invite):
  // - Full screen: browsers only allow it from a tap, so the first tap (and
  //   any later one after the player left full screen) asks for it. Android
  //   Chrome supports it; iPhone Safari has no full screen for pages, so
  //   there it's skipped (the layout already fills the visible area).
  // - Screen kept awake while a game is going (Wake Lock API), so a phone
  //   held still during play doesn't dim and lock.
  // Not needed inside the Android app, which is already full screen.

  const touch = document.documentElement.classList.contains('touch');
  const inApp = !!(ns.native && ns.native.available);
  const root = document.documentElement;
  const canFullscreen = !!(root.requestFullscreen && document.fullscreenEnabled);

  function goFullscreen() {
    if (!canFullscreen || document.fullscreenElement) return;
    const p = root.requestFullscreen({ navigationUI: 'hide' });
    if (p && p.then) {
      p.then(() => {
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock('portrait').catch(() => {});
      }).catch(() => { /* refused: keep playing as is */ });
    }
  }

  if (touch && !inApp) {
    // click (not pointerdown): it carries user activation on touch screens.
    document.addEventListener('click', (e) => {
      const t = e.target && e.target.tagName;
      if (t === 'INPUT') return; // don't fight the keyboard while typing the name
      goFullscreen();
    }, true);
  }

  // -- Wake lock ------------------------------------------------------------

  let lock = null;
  let asking = false;

  function wantAwake() {
    const g = ns.game;
    if (!g || document.hidden) return false;
    const S = ns.STATES;
    if (g.mp) return true; // co-op: waiting for the partner counts too
    return g.state === S.PLAY || g.state === S.INTRO || g.state === S.STORY;
  }

  function tick() {
    if (!('wakeLock' in navigator)) return;
    if (wantAwake()) {
      if (lock || asking) return;
      asking = true;
      navigator.wakeLock.request('screen').then((l) => {
        lock = l;
        l.addEventListener('release', () => { if (lock === l) lock = null; });
      }).catch(() => { /* not allowed now (e.g. battery saver): try later */ })
        .finally(() => { asking = false; });
    } else if (lock) {
      const l = lock;
      lock = null;
      l.release().catch(() => {});
    }
  }

  if (touch) setInterval(tick, 1000);

  ns.immersive = { goFullscreen };
})();
