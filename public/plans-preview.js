// Shared homepage pricing preview data aligned with cloud/tenants/plans.json.
export const PREVIEW_PLANS = Object.freeze([
  {
    id: 'free',
    name: 'Free',
    price: '$0',
    spaces: 1,
    agents: 2,
    adds: '1,000 / mo',
    recalls: '100 / mo',
    cta: 'Start Free',
    href: '/app',
  },
  {
    id: 'dev',
    name: 'Dev',
    price: '$19/mo',
    spaces: 1,
    agents: 5,
    adds: '10,000 / mo',
    recalls: '2,500 / mo',
    cta: 'Start Dev',
    href: '/app?upgrade=dev&interval=monthly',
  },
  {
    id: 'pro',
    name: 'Pro',
    price: '$49/mo',
    spaces: 3,
    agents: 25,
    adds: '50,000 / mo',
    recalls: '5,000 / mo',
    cta: 'Start Pro',
    href: '/app?upgrade=pro&interval=monthly',
  },
]);

export function renderPricingPreview(root) {
  if (!root) return;
  root.replaceChildren(
    ...PREVIEW_PLANS.map((p) => {
      const card = document.createElement('article');
      card.className = 'preview-plan-card' + (p.id === 'dev' ? ' is-featured' : '');
      const head = document.createElement('div');
      head.className = 'preview-plan-head';
      const h3 = document.createElement('h3');
      h3.textContent = p.name;
      const price = document.createElement('strong');
      price.textContent = p.price;
      head.append(h3, price);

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
      a.className = 'lm-btn ' + (p.id === 'dev' ? 'lm-btn--primary dark' : 'lm-btn--secondary') + ' small';
      a.href = p.href;
      a.textContent = p.cta;

      card.append(head, list, a);
      return card;
    }),
  );
}

if (typeof document !== 'undefined') {
  const mount = () => renderPricingPreview(document.getElementById('pricing-preview-grid'));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
}
