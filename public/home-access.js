// home-access.js: hosted early access form and its in-page success state.
(function () {
  'use strict';

  var form = document.getElementById('early-access-form');
  if (!form) return;

  var email = document.getElementById('early-access-email');
  var agents = document.getElementById('early-access-agents');
  var status = document.getElementById('early-access-status');
  var success = document.getElementById('early-access-success');
  var submit = document.getElementById('early-access-submit');
  var emailError = document.getElementById('early-access-email-error');
  var audiences = ['agent_fleet', 'business_ai', 'agency_clients'];
  var track = function (name, details) {
    if (typeof window.lmTrack === 'function') window.lmTrack(name, details || {});
  };

  var card = document.getElementById('early-access');
  if ('IntersectionObserver' in window && card) {
    var seen = false;
    new IntersectionObserver(function (entries) {
      if (!seen && entries.some(function (entry) { return entry.isIntersecting; })) {
        seen = true;
        track('early_access_view');
      }
    }, { threshold: 0.25 }).observe(card);
  }

  document.addEventListener('click', function (event) {
    var link = event.target.closest && event.target.closest('.js-early-access');
    if (link) track('early_access_cta_click', { href: link.getAttribute('href') || '' });
  });

  function showMessage(message) {
    status.textContent = message;
    status.hidden = false;
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    status.hidden = true;
    emailError.hidden = true;
    var address = email.value.trim();
    var audienceInput = form.querySelector('input[name="audience"]:checked');
    var audience = audienceInput && audienceInput.value;
    var countText = agents.value.trim();
    var count = countText ? Number(countText) : null;
    var emailOk = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(address) && address.length <= 254;

    if (!emailOk) {
      email.setAttribute('aria-invalid', 'true');
      emailError.textContent = 'Enter a valid email address.';
      emailError.hidden = false;
      email.focus();
      return;
    }
    email.removeAttribute('aria-invalid');
    if (!audiences.includes(audience)) {
      showMessage('Choose the option that best describes you.');
      form.querySelector('input[name="audience"]')?.focus();
      return;
    }
    if (countText && (!Number.isInteger(count) || count < 1 || count > 10000)) {
      showMessage('Enter a whole number from 1 to 10,000, or leave this blank.');
      agents.focus();
      return;
    }

    submit.disabled = true;
    submit.setAttribute('aria-busy', 'true');
    track('early_access_submit', { audience: audience, agents_count_set: count !== null });
    fetch('/api/onboarding/waitlist', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        email: address,
        audience: audience,
        agents: count,
        plan: 'free',
        website: (document.getElementById('early-access-website') || {}).value || '',
        attribution: window.lmAttribution ? window.lmAttribution() : { landing_path: location.pathname },
      }),
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (body) {
        return { status: response.status, body: body };
      });
    }).then(function (result) {
      if (result.status === 200 && result.body && result.body.ok) {
        form.hidden = true;
        success.hidden = false;
        success.focus();
        track('early_access_success', { audience: audience, agents_count_set: count !== null });
      } else if (result.status === 400) {
        showMessage('Check your email address and try again.');
      } else if (result.status === 429) {
        showMessage('Too many tries from this network. Wait about ten minutes and try again.');
      } else if (result.status === 503) {
        showMessage('Hosted early access is unavailable on this deployment. Nothing was saved.');
      } else {
        showMessage('We could not save your request. Please try again.');
      }
    }).catch(function () {
      showMessage('We could not reach the server. Nothing was saved. Please try again.');
    }).then(function () {
      if (!form.hidden) {
        submit.disabled = false;
        submit.removeAttribute('aria-busy');
      }
    });
  });
})();
