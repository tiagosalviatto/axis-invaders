(function () {
  const ns = (window.AxisInvaders = window.AxisInvaders || {});

  // Bridge to the Android app, which runs this same game in a WebView and
  // exposes `window.AxisNative`. In a browser it doesn't exist and everything
  // here is a no-op.
  //
  // The app emulates an NFC tag (Host Card Emulation) holding the "active
  // invite": while the pairing screen is up we keep it pointed at the room
  // link, so another phone touching this one opens the invite. The app drops
  // the invite whenever it leaves the screen, so we re-send it every second.

  const bridge = window.AxisNative || null;

  function call(fn, arg) {
    if (!bridge || typeof bridge[fn] !== 'function') return null;
    try { return String(arg === undefined ? bridge[fn]() : bridge[fn](arg)); } catch (e) { return null; }
  }

  let inviteUrl = null;
  let inviteAt = 0;
  let nfc = { state: 'none', at: -Infinity };

  ns.native = {
    available: !!bridge,

    // Keep the NFC invite pointing at `url` (cheap to call every frame).
    syncInvite(url) {
      if (!bridge) return;
      const now = performance.now();
      if (url === inviteUrl && now - inviteAt < 1000) return;
      inviteUrl = url;
      inviteAt = now;
      call('setInvite', url);
    },

    // Stop offering an invite (left the pairing screen).
    clearInvite() {
      if (!bridge || inviteUrl === null) return;
      inviteUrl = null;
      call('clearInvite');
    },

    // "on" | "off" | "none" | "nohce" (checked at most once a second).
    nfcState() {
      if (!bridge) return 'none';
      const now = performance.now();
      if (now - nfc.at > 1000) nfc = { state: call('nfcState') || 'none', at: now };
      return nfc.state;
    },

    openNfcSettings() { call('openNfcSettings'); nfc.at = -Infinity; }
  };
})();
