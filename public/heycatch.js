// Public marketing pages only. No config request, SDK, or storage before consent.
(function () {
  'use strict';
  var KEEP = /^utm_(source|medium|campaign|content|term)$/;
  var allowed = false;
  var loading = false;
  var initialized = false;
  var projectKey = null;
  var sdk = null;

  function cleanUrl(raw) {
    try {
      var url = new URL(raw);
      var keep = [];
      url.searchParams.forEach(function (value, key) {
        if (KEEP.test(key)) keep.push(encodeURIComponent(key) + '=' + encodeURIComponent(value));
      });
      return url.origin + url.pathname + (keep.length ? '?' + keep.join('&') : '');
    } catch (_) {
      return null;
    }
  }

  function scrubUrls(value) {
    if (!value || typeof value !== 'object') return;
    Object.keys(value).forEach(function (key) {
      if (/url|referrer|href/i.test(key) && typeof value[key] === 'string') {
        var clean = cleanUrl(value[key]);
        if (clean === null) delete value[key];
        else value[key] = clean;
      } else if (typeof value[key] === 'object') {
        scrubUrls(value[key]);
      }
    });
  }

  function beforeSend(event) {
    if (!allowed || !event) return null;
    scrubUrls(event.properties);
    return event;
  }

  function start() {
    if (initialized || !allowed || !sdk || !projectKey) return;
    sdk.init({
      projectKey: projectKey,
      site: 'landing',
      requestBatching: false,
      beforeSend: beforeSend,
      install: { framework: 'web', agent: 'claude-code' },
    });
    initialized = true;
  }

  window.logmemHeyCatchReady = function (analytics) {
    loading = false;
    if (sdk || !analytics) return;
    sdk = analytics;
    start();
  };

  window.logmemSetHeyCatchConsent = function (accept) {
    var wasAllowed = allowed;
    allowed = accept === true;
    if (initialized) {
      if (!allowed) sdk.optOutCapturing();
      else if (!wasAllowed) sdk.optInCapturing();
      return;
    }
    if (sdk) { start(); return; }
    if (!allowed || loading) return;
    loading = true;
    fetch('/api/heycatch-config', { credentials: 'omit', cache: 'no-store' })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (config) {
        if (!allowed || !config || !/^hck_/.test(String(config.projectKey || ''))) { loading = false; return; }
        projectKey = config.projectKey;
        var script = document.createElement('script');
        script.type = 'module';
        script.src = '/heycatch-sdk.mjs';
        script.onerror = function () { loading = false; script.remove(); };
        document.head.appendChild(script);
      })
      .catch(function () { loading = false; });
  };
})();
