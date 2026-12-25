// Interior pages with the landscape look: copy buttons, setup steps and the signup wording.
// Every step is a plain section with its own address, so the page also works without this file.
import { applySignupGate } from './app/signup-gate.js';

const $$ = (q, r = document) => [...r.querySelectorAll(q)];

const status = document.createElement('p');
status.className = 'i-status';
status.setAttribute('role', 'status');
document.body.append(status);
for (const box of $$('.lm-prompt')) {
  const text = box.querySelector('pre').textContent.trim(), button = document.createElement('button');
  button.type = 'button';
  button.className = 'lm-btn';
  button.textContent = 'Copy';
  button.addEventListener('click', async () => {
    let said = 'Copied';
    try { await navigator.clipboard.writeText(text); } catch { said = 'Select the text and copy it'; }
    button.textContent = status.textContent = said;
    setTimeout(() => { button.textContent = 'Copy'; status.textContent = ''; }, 2500);
  });
  box.append(button);
  const pre = box.querySelector('pre');
  if (text.length > 400) pre.tabIndex = 0; // A long prompt scrolls, so the keyboard must reach it.
}

const steps = $$('.g-step');
if (steps.length) {
  const links = $$('.g-rail .lm-steps a');
  const show = (moved) => {
    const n = Math.max(0, steps.findIndex((s) => '#' + s.id === location.hash));
    steps.forEach((s, i) => { s.hidden = i !== n; });
    links.forEach((a, i) => {
      const li = a.parentNode;
      li.classList.toggle('is-done', i < n);
      if (i === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
    document.documentElement.style.setProperty('--walk', n);
    if (!moved) return;
    scrollTo({ top: 0, behavior: 'instant' });
    steps[n].querySelector('h2').focus({ preventScroll: true });
  };
  addEventListener('hashchange', () => { if (!location.hash || steps.some((s) => '#' + s.id === location.hash)) show(true); });
  // A link straight to a later step shows the page title too.
  steps.forEach((s) => { s.style.scrollMarginTop = '100vh'; });
  show(!!location.hash && steps.some((s) => '#' + s.id === location.hash));
}

// Hosted signup gets one voice: swap the invite-only lines only when the flag says it is open.
applySignupGate({ root: document }).catch(() => {});
