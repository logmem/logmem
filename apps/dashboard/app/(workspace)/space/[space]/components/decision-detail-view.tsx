'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CopyId, DecisionApprovalTray, InboxUndoToast, PageHeader } from '../../../../../components/ui';
import { toTrayItem } from '../../../../../lib/decisions-model.mjs';
import { whoLabel } from '../../../../../lib/inbox-model.mjs';
import type { DecisionDetail } from '../../../../../lib/server/decisions';
import { AnsweredRow } from './decisions-view';
import { CommentsSection } from './comments-section';
import { useDecisionAnswer } from './use-decision-answer';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]';

export function DecisionDetailView({ space, title, waiting, answered, action, jobHref, comments, person, canApprove, now }: DecisionDetail & { space: string }) {
  const [notice, setNotice] = useState('');
  const answer = useDecisionAnswer(space, setNotice);

  return (
    <div className="lm-narrow space-y-6 font-sans">
      <PageHeader
        back={{ href: `/space/${space}/decisions`, label: 'Back to Decisions' }}
        title={title}
        actions={<CopyId id={comments.target.id} label={`Copy ${comments.target.id}`} />}
      >
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-[var(--text-muted)]">
          {waiting ? (
            <>
              <span className="lm-due" data-tone="warning">{waiting.deferred ? 'Postponed' : 'Waiting for an answer'}</span>
              Asked by {whoLabel(waiting.by, person)}
            </>
          ) : answered ? (
            <>
              <span className="lm-due" data-tone={answered.verdict.tone}>{answered.verdict.label}</span>
              Asked by {answered.askedBy}
            </>
          ) : null}
          {jobHref && <Link href={jobHref} className={`inline-flex min-h-[32px] items-center text-sm text-[var(--link)] hover:underline ${FOCUS}`}>Open its job</Link>}
        </p>
      </PageHeader>

      {waiting ? (
        <DecisionApprovalTray
          headingId="decision-waiting"
          title="Waiting for an answer"
          caption=""
          items={[toTrayItem(waiting, { space, person, canApprove, now })]}
          commentHref="#comments"
          onAction={answer}
        />
      ) : answered ? (
        <ul className="lm-soft lm-brief-panel">
          <AnsweredRow d={answered} now={now} />
        </ul>
      ) : (
        <div className="lm-soft lm-brief-panel space-y-2 text-sm text-[var(--text-muted)]">
          <p>This decision is not in the recent log. Its answer, if it has one, is on the log of its job or agent.</p>
          {action && <p className="whitespace-pre-wrap text-[var(--text)] break-words">Action in the question: {action}</p>}
        </div>
      )}

      <CommentsSection space={space} comments={comments} person={person} now={now} missingText="This decision cannot hold comments. Comment on its job." />
      <InboxUndoToast open={Boolean(notice)} message={notice} status="restored" onUndo={() => {}} onDismiss={() => setNotice('')} />
    </div>
  );
}
