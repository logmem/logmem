'use client';

import Form from 'next/form';
import { useFormStatus } from 'react-dom';
import { Search } from 'lucide-react';
import { MAX_QUERY } from '../../../../../lib/recall-model.mjs';
import { ACTION_BUTTON } from './action-button';

/** Opens Recall with the words. The address holds them, so a search can be shared. */
export function RecallForm({ space, query = '', bare = false }: { space: string; query?: string; /** For use inside a bar. */ bare?: boolean }) {
  return (
    <Form action={`/space/${space}/recall`} prefetch={false} role="search" className={bare ? 'flex min-w-0 flex-[1_1_260px] items-center gap-2.5' : 'lm-bar !flex-nowrap'}>
      <input
        key={query}
        type="search"
        name="q"
        required
        maxLength={MAX_QUERY}
        defaultValue={query}
        aria-label="Search the logs"
        placeholder="Search the logs"
        className="min-h-[44px] min-w-0 flex-1 rounded-[var(--radius-md)] bg-[var(--surface-sunken)] px-4 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]"
      />
      <SubmitButton />
    </Form>
  );
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" aria-disabled={pending} className={`${ACTION_BUTTON} min-h-[44px]`}>
      <Search aria-hidden="true" className="size-4" />
      {pending ? 'Searching' : 'Search'}
    </button>
  );
}
