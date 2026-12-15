import { render } from '/vendor/lit-html-3.2.1/lit-html.js';
import { agentStatusCard } from '/app/ui-21st.js';

const root = document.getElementById('start-status-card');
const steps = ['connect', 'redis', 'first'];
let current = document.body.dataset.obStep || 'connect';
let noteConfirmed = false;

function paint() {
  if (!root) return;
  const at = Math.max(0, steps.indexOf(current));
  const labels = ['Configure your client', 'Test Redis', 'Write your first note'];
  const tasks = labels.map((label, index) => ({
    label,
    status: index < at || (index === 2 && noteConfirmed) ? 'complete' : index === at ? 'running' : 'open',
  }));
  render(agentStatusCard({
    title: 'Self-host setup',
    detail: noteConfirmed ? 'You marked your first note complete.' : `Step ${Math.min(at + 1, 3)} of 3`,
    badge: noteConfirmed ? 'Complete' : 'Self-host',
    tasks,
  }), root);
}

document.addEventListener('logmem:setup-step', (event) => {
  if (event.detail?.flow !== 'selfhost') return;
  current = event.detail.step;
  paint();
});

document.getElementById('first-note-done')?.addEventListener('click', (event) => {
  noteConfirmed = true;
  event.currentTarget.setAttribute('aria-pressed', 'true');
  event.currentTarget.textContent = 'First note recorded';
  if (typeof window.lmTrack === 'function') window.lmTrack('setup_step_complete', { flow: 'self_hosted', step: 'first_note' });
  paint();
});

paint();
