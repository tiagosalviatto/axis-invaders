(function () {
  const ns = (window.AxisInvaders = window.AxisInvaders || {});

  // Retro TV look: soft scanlines + darkened corners, drawn as a CSS layer
  // (#crt) over the canvas. The browser composites it; the game loop draws
  // nothing extra, so it costs no frame time. On by default; the choice
  // (menu button "TV" / key C) is remembered on the device.
  // When the page opens with it on, the screen "switches on" like an old TV
  // (a bright line that opens up), unless the phone asks for reduced motion.

  const KEY = 'axis-invaders-crt';
  const root = document.documentElement;

  let on = true;
  try { on = localStorage.getItem(KEY) !== '0'; } catch (e) { /* private mode: default */ }

  function apply() { root.classList.toggle('crt', on); }
  apply();

  const reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (on && !reduced) {
    root.classList.add('crt-boot');
    setTimeout(() => root.classList.remove('crt-boot'), 900);
  }

  ns.crt = {
    get on() { return on; },
    toggle() {
      on = !on;
      try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* ignore */ }
      apply();
      return on;
    }
  };
})();
