import { developerSeedPrompt, seedPrompt } from '../../../../../lib/setup-model.mjs';
import { CopyPrompt } from './copy-prompt';

/** Prompts for the AI that knows the work. The prompt stops that AI when its space is not for this project. */
export function SeedCard({ project }: { project: string }) {
  return (
    <section aria-labelledby="seed-h" className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4 font-sans">
      <div className="space-y-1">
        <h2 id="seed-h" className="font-heading text-base font-semibold text-[var(--text)]">Fill this space from a project</h2>
        <p className="text-sm text-[var(--text-muted)]">
          One project is one space. Paste a prompt into the AI that knows your work. It reads first, asks you questions and shows a draft. It writes only after you approve.{' '}
          <a href="https://logmem.si/how-to#seed" target="_blank" rel="noopener noreferrer" className="font-medium text-[var(--link)] underline">How it works</a>
        </p>
      </div>
      <CopyPrompt text={seedPrompt(project)} label="Copy the prompt" />
      <CopyPrompt text={developerSeedPrompt(project)} label="Copy the prompt for a software project" />
    </section>
  );
}
