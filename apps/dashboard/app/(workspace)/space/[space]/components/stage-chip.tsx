const STAGES: Record<string, { label: string; tone?: string }> = {
  open: { label: 'Open' },
  active: { label: 'Active', tone: 'info' },
  blocked: { label: 'Blocked', tone: 'danger' },
  done: { label: 'Done', tone: 'success' },
};

/** The stage of a job. A stage with no name here shows as stored. */
export function StageChip({ stage }: { stage: string }) {
  const { label, tone } = STAGES[stage] ?? { label: stage, tone: undefined };
  return <span className="lm-due" data-tone={tone}>{label}</span>;
}
