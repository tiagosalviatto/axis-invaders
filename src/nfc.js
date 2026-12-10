(function () {
  const ns = (window.AxisInvaders = window.AxisInvaders || {});

  // Writes the room URL to an NFC sticker (NTAG213/215) with Web NFC.
  // - Chrome on Android only; Web NFC needs HTTPS (it is not exposed on http).
  // - writeUrl must be called from inside a user gesture (tap/click handler):
  //   the first use shows Chrome's NFC permission prompt.
  // - iOS has no Web NFC: an iPhone can tap a written sticker to open the URL,
  //   but cannot write one.
  const MAX_TIMEOUT = 2147483647; // setTimeout overflows past this and fires at once

  let pending = null; // in-flight write: { ctrl, reason }

  function nfcError(code, message, cause) {
    const err = new Error(message);
    err.code = code;
    if (cause !== undefined) err.cause = cause;
    return err;
  }

  // Our own abort wins over the browser's error name: after abort() Chrome
  // rejects with a generic AbortError, so `reason` tells timeout from cancel.
  function mapError(e, reason) {
    if (reason === 'timeout') return nfcError('timeout', 'No NFC tag was tapped in time', e);
    if (reason === 'aborted') return nfcError('aborted', 'NFC write cancelled', e);
    switch (e && e.name) {
      case 'NotAllowedError': return nfcError('denied', 'NFC permission refused (or no user gesture)', e);
      case 'NotReadableError': return nfcError('nfc-off', 'NFC is turned off or unavailable', e);
      // Chrome exposes NDEFReader even on phones without an NFC chip; it also
      // uses this name for stickers that can't hold NDEF data.
      case 'NotSupportedError': return nfcError('unsupported', 'No NFC on this phone, or the sticker is not NDEF-compatible', e);
      case 'AbortError': return nfcError('aborted', 'NFC write cancelled', e);
      default: return nfcError('failed', 'Could not write the NFC tag', e); // e.g. NetworkError: tag removed or read-only
    }
  }

  function abort() {
    if (!pending) return;
    if (!pending.reason) pending.reason = 'aborted';
    pending.ctrl.abort();
    pending = null;
  }

  // -> Promise<{ ok: true }>; rejects with an Error whose .code is one of
  // unsupported | denied | nfc-off | timeout | aborted | failed (.cause = original).
  function writeUrl(url, { timeoutMs = 30000 } = {}) {
    if (!('NDEFReader' in window)) {
      return Promise.reject(nfcError('unsupported', 'Web NFC is not available in this browser'));
    }
    // One write at a time; Chrome would cancel the old one anyway, this labels it.
    abort();

    const job = { ctrl: new AbortController(), reason: null };
    pending = job;
    let timer = null;
    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        if (job.reason) return;
        job.reason = 'timeout';
        job.ctrl.abort();
      }, Math.min(timeoutMs, MAX_TIMEOUT));
    }

    // Called synchronously so the write still runs inside the user gesture.
    let write;
    try {
      const message = { records: [{ recordType: 'url', data: String(url) }] };
      write = new NDEFReader().write(message, { signal: job.ctrl.signal });
    } catch (e) {
      write = Promise.reject(e);
    }

    return Promise.resolve(write).then(
      () => ({ ok: true }),
      (e) => { throw mapError(e, job.reason); }
    ).finally(() => {
      clearTimeout(timer);
      if (pending === job) pending = null;
    });
  }

  ns.nfc = {
    supported: 'NDEFReader' in window,
    writeUrl,
    abort
  };
})();
