// LogMem Pad Avatar — accessible, zero-dependency avatar for LogMem's own agent.
export const PAD_STATES = Object.freeze(['idle', 'listening', 'thinking', 'speaking', 'blocked', 'paused']);

export function createPadAvatar(container, opts = {}) {
  const size = opts.size || 'md';
  const state = PAD_STATES.includes(opts.state) ? opts.state : 'idle';
  const decorative = opts.decorative !== false;

  const root = document.createElement('span');
  root.className = 'lm-pad-avatar';
  root.dataset.size = size;
  root.dataset.state = state;
  if (decorative) {
    root.setAttribute('aria-hidden', 'true');
  } else {
    root.setAttribute('role', 'img');
    root.setAttribute('aria-label', opts.label || 'LogMem agent avatar');
  }

  const eyes = document.createElement('span');
  eyes.className = 'lm-pad-eyes';
  const left = document.createElement('span');
  left.className = 'lm-pad-eye';
  const right = document.createElement('span');
  right.className = 'lm-pad-eye';
  eyes.append(left, right);
  root.append(eyes);

  if (container) container.replaceChildren(root);

  return {
    el: root,
    setState(next) {
      if (PAD_STATES.includes(next)) root.dataset.state = next;
    },
    destroy() {
      root.remove();
    },
  };
}

if (typeof document !== 'undefined') {
  const mountAll = () => {
    document.querySelectorAll('[data-pad-avatar]').forEach((el) => {
      if (el.querySelector('.lm-pad-avatar')) return;
      createPadAvatar(el, {
        size: el.getAttribute('data-pad-size') || 'md',
        state: el.getAttribute('data-pad-state') || 'idle',
        decorative: el.getAttribute('data-pad-decorative') !== 'false',
        label: el.getAttribute('data-pad-label') || undefined,
      });
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountAll);
  else mountAll();
}
