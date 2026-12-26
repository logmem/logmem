// Plain text, so server pages and client parts can both use it.
const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';
const BASE = `inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-md)] px-3.5 text-[13px] font-medium disabled:opacity-50 md:min-h-[38px] ${FOCUS}`;
/** The buttons of one row in a list. A view has one main button. */
export const ROW_MAIN = `${BASE} bg-[var(--action)] text-[var(--on-action)] hover:bg-[var(--action-hover)]`;
export const ROW_BUTTON = `${BASE} border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--border-strong)]`;
export const ROW_QUIET = `${BASE} text-[var(--text-muted)] hover:bg-[var(--surface-sunken)] hover:text-[var(--text)]`;
