(function () {
  const ns = (window.AxisInvaders = window.AxisInvaders || {});

  // Canvas-drawn buttons. Draw code registers each button's rect every frame;
  // a pointer press (mouse, touch or pen) hit-tests the rects from the last
  // drawn frame and fires the button's action into ns.input.
  let buttons = [];
  let canvas = null;

  function begin() { buttons = []; }

  // `onPress` (optional) runs synchronously inside the `click` event instead of
  // queueing the action: for things that need a user gesture (opening another
  // app, e.g. the NFC app). A touch pointerdown doesn't count as one; click does.
  function add(rect, action, payload, onPress) {
    buttons.push({ x: rect.x, y: rect.y, w: rect.w, h: rect.h, action, payload, onPress });
  }

  // Logical (game) size of the canvas — its pixel size may be larger on phones.
  function logicalSize() {
    return ns.view ? { w: ns.view.w, h: ns.view.h } : { w: canvas.width, h: canvas.height };
  }

  // Pointer position in logical canvas coordinates (the canvas is CSS-scaled).
  function toCanvas(e) {
    const r = canvas.getBoundingClientRect();
    const L = logicalSize();
    return {
      x: (e.clientX - r.left) * L.w / r.width,
      y: (e.clientY - r.top) * L.h / r.height
    };
  }

  function hit(p) {
    for (let i = buttons.length - 1; i >= 0; i--) {
      const b = buttons[i];
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return b;
    }
    return null;
  }

  // For press/hover feedback drawn by the game: the last pressed button
  // (action + payload + time) and the mouse position (null for touch).
  const state = { press: null, hover: null };

  function attach(cv) {
    canvas = cv;
    cv.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') ns.input.setMode('touch');
      // Unlock WebAudio inside the gesture itself (required by iOS Safari).
      if (ns.audio) ns.audio.enable();
      const b = hit(toCanvas(e));
      if (b) {
        state.press = { action: b.action, payload: b.payload, t: performance.now() };
        if (ns.juice) ns.juice.vibrate(8); // a light tick under the finger (Android)
      }
      if (b && b.onPress) { /* handled on click, below */ }
      else if (b) ns.input.trigger(b.action, b.payload);
      else ns.input.trigger('tap');
      e.preventDefault();
    });
    // click still fires after pointerdown.preventDefault() and carries user
    // activation for both mouse and touch.
    cv.addEventListener('click', (e) => {
      const b = hit(toCanvas(e));
      if (b && b.onPress) b.onPress();
    });
    // Mouse hover (PC). Touch has no hover, so it's cleared for touch input.
    cv.addEventListener('pointermove', (e) => {
      state.hover = e.pointerType === 'mouse' ? toCanvas(e) : null;
    });
    cv.addEventListener('pointerleave', () => { state.hover = null; });
  }

  // The button under a pointer event, if any (lets touch steering skip buttons).
  function buttonAt(e) { return canvas ? hit(toCanvas(e)) : null; }

  ns.ui = { begin, add, attach, toCanvas, buttonAt, state };
})();
