(function () {
  'use strict';

  var root = document.querySelector('[data-pricing-spotlight]');
  if (!root) return;

  var TIERS = {
    free: {
      name: 'Free plan',
      price: '$0',
      cadence: 'free forever',
      desc: 'For trying LogMem with 1 private space and 2 connected AI tools.',
      cta: 'Get early access →',
      href: '/#early-access',
      features: ['1 hosted space', 'Up to 2 agents', '1,000 entries / month', '100 recalls / month', '7 days history']
    },
    dev: {
      name: 'Dev plan',
      price: '$19',
      cadence: '/month · billed monthly',
      desc: 'For solo developers sharing one log across Claude Code, Cursor, and Codex.',
      cta: 'Start Dev →',
      href: '/app?upgrade=dev&interval=monthly',
      features: ['1 hosted space', 'Up to 5 agents', '10,000 entries / month', '2,500 recalls / month', '30 days history', 'Email support']
    },
    pro: {
      name: 'Pro plan',
      price: '$49',
      cadence: '/month · billed monthly',
      desc: 'For small teams with human approvals, Slack alerts, and exportable trails.',
      cta: 'Start Pro →',
      href: '/app?upgrade=pro&interval=monthly',
      features: ['3 hosted spaces', 'Up to 25 agents', '50,000 entries / month', '5,000 recalls / month', '90 days history', '3 human approver seats', 'Slack approvals & audit export']
    },
    team: {
      name: 'Team plan',
      price: '$99',
      cadence: '/month · billed monthly',
      desc: 'For growing teams running unlimited agents across shared spaces.',
      cta: 'Start Team →',
      href: '/app?upgrade=team&interval=monthly',
      features: ['10 hosted spaces', 'Unlimited agents', '150,000 entries / month', '15,000 recalls / month', '1 year history', '10 human approver seats', 'Priority support']
    },
    scale: {
      name: 'Scale plan',
      price: '$199',
      cadence: '/month · billed monthly',
      desc: 'For agencies managing up to 30 isolated client spaces and scorecards.',
      cta: 'Start Scale →',
      href: '/app?upgrade=scale&interval=monthly',
      features: ['30 isolated client spaces', 'Unlimited agents', '500,000 entries / month', '50,000 recalls / month', 'Client scorecards & white-label', '25 human approver seats', 'Priority support']
    }
  };

  var ANNUAL = { dev: 16, pro: 41, team: 82, scale: 165 };
  var interval = 'monthly';
  var current = 'pro';
  var buttons = root.querySelectorAll('[data-tier-btn]');
  var titleEl = root.querySelector('[data-tier-name]');
  var descEl = root.querySelector('[data-tier-desc]');
  var priceEl = root.querySelector('[data-tier-price]');
  var cadenceEl = root.querySelector('[data-tier-cadence]');
  var ctaEl = root.querySelector('[data-tier-cta]');
  var listEl = root.querySelector('[data-tier-features]');

  function render(key) {
    current = key;
    var t = TIERS[key] || TIERS.pro;
    var annual = interval === 'annual' && ANNUAL[key];
    buttons.forEach(function (b) {
      var active = b.getAttribute('data-tier-btn') === key;
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
      b.classList.toggle('is-active', active);
    });
    if (titleEl) titleEl.textContent = t.name;
    if (descEl) descEl.textContent = t.desc;
    if (priceEl) priceEl.textContent = annual ? '$' + ANNUAL[key] : t.price;
    if (cadenceEl) cadenceEl.textContent = annual ? '/month · billed annually' : t.cadence;
    if (ctaEl) {
      ctaEl.textContent = t.cta;
      ctaEl.setAttribute('href', annual ? t.href.replace('interval=monthly', 'interval=annual') : t.href);
    }
    if (listEl) {
      listEl.innerHTML = t.features
        .map(function (f) {
          return '<li><span class="p7-check" aria-hidden="true">✓</span><span>' + f + '</span></li>';
        })
        .join('');
    }
  }

  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      render(b.getAttribute('data-tier-btn'));
    });
  });

  window.addEventListener('lm-billing', function (e) {
    interval = e.detail && e.detail.interval === 'annual' ? 'annual' : 'monthly';
    render(current);
  });

  render('pro');
})();
