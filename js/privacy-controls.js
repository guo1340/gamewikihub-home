// Only expose Google's European settings when the consent manager confirms applicability.
(() => {
  const button = document.getElementById('consent-settings');
  if (!button) return;
  const fc = window.googlefc = window.googlefc || {};
  fc.callbackQueue = fc.callbackQueue || [];
  const unavailable = () => {
    button.hidden = true;
    document.getElementById('consent-status').textContent =
      'Settings unavailable. See the privacy choices link for help.';
  };
  button.addEventListener('click', () => {
    if (button.hidden) return;
    try {
      window.googlefc.showRevocationMessage();
    } catch {
      unavailable();
    }
  });
  fc.callbackQueue.push({
    CONSENT_API_READY() {
      if (typeof window.__tcfapi !== 'function') return;
      try {
        window.__tcfapi('addEventListener', 0, (data, success) => {
          button.hidden = !(success && data?.gdprApplies === true &&
            typeof window.googlefc?.showRevocationMessage === 'function');
          if (!button.hidden) document.getElementById('consent-status').textContent = '';
        });
      } catch {
        button.hidden = true;
      }
    }
  });
})();
