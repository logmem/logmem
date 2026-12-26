import Link from 'next/link';
import { requireSpace } from '../../../../../../lib/server/auth';
import { getRequest } from '../../../../../../lib/server/requests';
import { PageHeader, RetryButton, StatePanel } from '../../../../../../components/ui';
import { RequestView } from '../../components/request-view';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function RequestPage({ params }: { params: Promise<{ space: string; id: string }> }) {
  const { space, id } = await params;
  await requireSpace(space, 'read');
  const { request, comments, unavailable, ...viewer } = await getRequest(space, id);

  if (request && comments) return <RequestView space={space} request={request} comments={comments} {...viewer} />;

  return (
    <div className="space-y-6 font-sans">
      <PageHeader title="Request" subtitle={`space:${space}`} />
      {unavailable ? (
        <StatePanel variant="error" title="This request could not be read right now." detail="Nothing is shown because an empty request would be wrong." action={<RetryButton />} />
      ) : (
        <StatePanel variant="empty" title="This space has no such request." detail="The link may be wrong." />
      )}
      <Link href={`/space/${space}/inbox`} className="inline-flex min-h-[44px] items-center text-sm font-medium text-[var(--link)] hover:underline">
        ← Back to Inbox
      </Link>
    </div>
  );
}
