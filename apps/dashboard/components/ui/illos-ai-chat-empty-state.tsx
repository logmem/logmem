'use client';

import * as React from 'react';
import { cn } from '../../lib/utils';
import { Suggestion, SuggestionList, Suggestions } from './suggestions';

export interface IllosAiChatEmptyStateProps {
  title?: string;
  description?: string;
  suggestions?: string[];
  onSelectSuggestion?: (prompt: string) => void;
  disabled?: boolean;
  className?: string;
}

export function IllosAiChatEmptyState({
  title = 'Ask anything about this space',
  description = 'Answers read live LogMem memory and cite real jobs, agents, and trails. Anything irreversible waits for your approval.',
  suggestions = [
    'What needs me?',
    'What is blocked?',
    'What happened recently?',
    'Which agents are active?',
  ],
  onSelectSuggestion,
  disabled = false,
  className,
}: IllosAiChatEmptyStateProps) {
  return (
    <div data-slot="chat-empty-state" className={cn('lm-glass lm-chat-intro', className)}>
      <h2 className="font-heading text-[var(--text)]">{title}</h2>
      <p className="text-[15px] leading-relaxed text-[var(--text-muted)]">{description}</p>
      {suggestions.length > 0 ? (
        <Suggestions onSelect={onSelectSuggestion}>
          <SuggestionList>
            {suggestions.map((s) => <Suggestion key={s} value={s} disabled={disabled}>{s}</Suggestion>)}
          </SuggestionList>
        </Suggestions>
      ) : null}
    </div>
  );
}
