// Public marketing pages only. No config request, SDK, or storage before consent.
(function () {
  'use strict';
  var allowed = false;
  var loading = false;
  var initialized = false;

  function scrubUrls(value) {
    if (!value || typeof value !== 'object') return;
    Object.keys(value).forEach(function (key) {
      if (/url|referrer/i.test(key) && typeof value[key] === 'string') {
        try {
          var url = new URL(value[key]);
          value[key] = url.origin + url.pathname;
        } catch (_) {
          delete value[key];
        }
      } else if (typeof value[key] === 'object') {
        scrubUrls(value[key]);
      }
    });
  }

  window.logmemSetPostHogConsent = function (accept) {
    var wasAllowed = allowed;
    allowed = accept === true;
    if (initialized) {
      if (!allowed) window.posthog.opt_out_capturing();
      else if (!wasAllowed) {
        window.posthog.opt_in_capturing();
        window.posthog.capture('$pageview');
      }
      return;
    }
    if (!allowed || loading) return;
    loading = true;
    fetch('/api/posthog-config', { credentials: 'omit', cache: 'no-store' })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (config) {
        if (!allowed || !config || !config.token) { loading = false; return; }
        var script = document.createElement('script');
        script.async = true;
        script.crossOrigin = 'anonymous';
        script.src = 'https://us-assets.i.posthog.com/static/array.js';
        script.onload = function () {
          loading = false;
          if (!allowed || !window.posthog) return;
          window.posthog.init(config.token, {
            api_host: config.api_host,
            defaults: '2026-08-30',
            autocapture: false,
            capture_pageview: true,
            capture_pageleave: true,
            disable_session_recording: true,
            disable_surveys: true,
            advanced_disable_flags: true,
            capture_heatmaps: false,
            capture_performance: false,
            capture_exceptions: false,
            person_profiles: 'never',
            cross_subdomain_cookie: false,
            disable_capture_url_hashes: true,
            save_referrer: false,
            save_campaign_params: false,
            before_send: function (event) {
              if (!allowed || !event || (event.event !== '$pageview' && event.event !== '$pageleave')) return null;
              scrubUrls(event.properties);
              return event;
            },
          });
          initialized = true;
        };
        script.onerror = function () { loading = false; script.remove(); };
        document.head.appendChild(script);
      })
      .catch(function () { loading = false; });
  };
})();
