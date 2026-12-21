// signup-gate-page.js — runs the invite-only gate on a static marketing page.
import { applySignupGate } from './app/signup-gate.js';

applySignupGate({ root: document }).catch(() => {});
