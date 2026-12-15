// Shared homepage pricing preview aligned with cloud/tenants/plans.json
// Enhanced with Monthly/Yearly toggle, Popular ring, and 3D tilt + glare.
export const PREVIEW_PLANS = Object.freeze([
  {
    id: 'free',
    name: 'Free',
    tagline: 'For one operator testing shared memory',
    monthly: 0,
    yearly: 0,
    spaces: 1,
    agents: 2,
    adds: '1,000 / mo',
    recalls: '100 / mo',
    cta: 'Get early access',
    href: '/#early-access',
  },
  {
    id: 'dev',
    name: 'Dev',
    tagline: 'For daily multi-agent handoffs',
    monthly: 19,
    yearly: 16,
    popular: true,
    spaces: 1,
    agents: 5,
    adds: '10,000 / mo',
    recalls: '2,500 / mo',
    cta: 'Start Dev',
    href: '/app?upgrade=dev',
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'For teams coordinating across projects',
    monthly: 49,
    yearly: 41,
    spaces: 3,
    agents: 25,
    adds: '50,000 / mo',
    recalls: '5,000 / mo',
    cta: 'Start Pro',
    href: '/app?upgrade=pro',
  },
]);

export function renderPricingPreview(root) {
  if (!root) return;
  let billing = 'monthly';
  let selectedId = 'dev';

  // Billing toggle bar above the grid (inserted once)
  let toggleBar = root.previousElementSibling;
  if (!toggleBar || !toggleBar.classList.contains('pricing-toggle-bar')) {
    toggleBar = document.createElement('div');
    toggleBar.className = 'pricing-toggle-bar';
    toggleBar.innerHTML =
      '<div class="pricing-pill-group" role="radiogroup" aria-label="Billing period">' +
      '  <button type="button" class="pricing-pill is-active" data-bill="monthly" role="radio" aria-checked="true">Monthly</button>' +
      '  <button type="button" class="pricing-pill" data-bill="yearly" role="radio" aria-checked="false">Yearly</button>' +
      '</div>' +
      '<span class="pricing-save-badge">Save ~17%</span>';
    root.parentNode.insertBefore(toggleBar, root);
  }

  const pills = Array.from(toggleBar.querySelectorAll('.pricing-pill'));

  function draw() {
    root.replaceChildren(
      ...PREVIEW_PLANS.map((p) => {
        const isSel = selectedId === p.id;
        const card = document.createElement('article');
        card.className =
          'preview-plan-card tilt-plan-card' +
          (p.popular ? ' is-featured' : '') +
          (isSel ? ' is-selected' : ' is-dim');

        if (p.popular) {
          const pop = document.createElement('span');
          pop.className = 'plan-popular-badge';
          pop.textContent = 'Popular';
          card.append(pop);
        }

        const head = document.createElement('div');
        head.className = 'preview-plan-head';
        const h3 = document.createElement('h3');
        h3.textContent = p.name;
        const tag = document.createElement('p');
        tag.className = 'plan-tagline';
        tag.textContent = p.tagline;

        const priceWrap = document.createElement('div');
        priceWrap.className = 'plan-price-row';
        const val = billing === 'yearly' ? p.yearly : p.monthly;
        const strong = document.createElement('strong');
        strong.textContent = `$${val}`;
        const per = document.createElement('span');
        per.className = 'plan-per';
        per.textContent = '/ month';
        priceWrap.append(strong, per);

        const subNote = document.createElement('p');
        subNote.className = 'plan-bill-note';
        subNote.textContent =
          val === 0
            ? 'Free forever'
            : billing === 'yearly'
              ? `Billed $${val * 12} a year`
              : 'Billed monthly';

        head.append(h3, tag, priceWrap, subNote);

        const list = document.createElement('ul');
        list.className = 'preview-plan-specs';
        for (const line of [
          `${p.spaces} ${p.spaces === 1 ? 'space' : 'spaces'}`,
          `${p.agents} agents`,
          `${p.adds} entries`,
          `${p.recalls} recalls`,
        ]) {
          const li = document.createElement('li');
          li.textContent = line;
          list.append(li);
        }

        const a = document.createElement('a');
        a.className =
          'lm-btn ' +
          (isSel ? 'lm-btn--primary dark' : 'lm-btn--secondary') +
          ' small plan-cta-btn';
        a.href = p.monthly > 0 ? `${p.href}&interval=${billing === 'yearly' ? 'annual' : 'monthly'}` : p.href;
        a.textContent = p.cta + ' →';

        card.addEventListener('click', (e) => {
          if (e.target.closest('a')) return;
          selectedId = p.id;
          draw();
        });

        card.addEventListener('pointermove', (e) => {
          const b = card.getBoundingClientRect();
          const nx = (e.clientX - b.left) / Math.max(1, b.width) - 0.5;
          const ny = (e.clientY - b.top) / Math.max(1, b.height) - 0.5;
          card.style.transform = `perspective(900px) rotateX(${(-ny * 8).toFixed(2)}deg) rotateY(${(nx * 10).toFixed(2)}deg) translateY(-4px)`;
        });
        card.addEventListener('pointerleave', () => {
          card.style.transform = '';
        });

        card.append(head, list, a);
        return card;
      }),
    );
  }

  function setBilling(next, announce) {
    if (!next || next === billing) return;
    billing = next;
    pills.forEach((b) => {
      const on = b.dataset.bill === billing;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    draw();
    if (announce) {
      window.dispatchEvent(new CustomEvent('lm-billing', { detail: { interval: billing === 'yearly' ? 'annual' : 'monthly', from: 'preview' } }));
    }
  }
  pills.forEach((btn) => btn.addEventListener('click', () => setBilling(btn.dataset.bill, true)));
  window.addEventListener('lm-billing', (e) => {
    if (e.detail && e.detail.from === 'preview') return;
    setBilling(e.detail && e.detail.interval === 'annual' ? 'yearly' : 'monthly', false);
  });

  draw();
}

if (typeof document !== 'undefined') {
  const mount = () => renderPricingPreview(document.getElementById('pricing-preview-grid'));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
}
