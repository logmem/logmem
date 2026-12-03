// analytics.js: Initialize Vercel Web Analytics queue + lightweight funnel tracker
(function () {
  'use strict';
  window.va = window.va || function () {
    (window.vaq = window.vaq || []).push(arguments);
  };
  window.lmTrack = function (name, data) {
    if (!name) return;
    var payload = data && typeof data === 'object' ? data : {};
    try {
      if (Array.isArray(window.dataLayer)) window.dataLayer.push(Object.assign({ event: name }, payload));
      if (typeof window.gtag === 'function') window.gtag('event', name, payload);
      if (typeof window.va === 'function') window.va('event', { name: name, data: payload });
    } catch {}
  };
})();
