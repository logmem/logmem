import Link from 'next/link';
import { getJobDetail } from '../../../../../../lib/server/job-detail';
import { PageHeader, RetryButton, StatePanel } from '../../../../../../components/ui';
import { JobDetailView } from '../../components/job-detail-view';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function JobPage({
  params,
  searchParams,
}: {
  params: Promise<{ space: string; job: string }>;
  searchParams: Promise<{ before?: string | string[] }>;
}) {
  const { space, job } = await params;
  const { before } = await searchParams;
  const data = await getJobDetail(space, job, typeof before === 'string' ? before : undefined);

  if (data.job) return <JobDetailView space={space} {...data} job={data.job} />;

  return (
    <div className="space-y-6 font-sans">
      <PageHeader title="Job" subtitle={`space:${space}`} />
      {data.unavailable ? (
        <StatePanel
          variant="error"
          title="This job could not be read right now."
          detail="Nothing is shown because an empty job would be wrong."
          action={<RetryButton />}
        />
      ) : (
        <StatePanel variant="empty" title="This space has no such job." detail="It may be in another space, or the link is wrong." />
      )}
      <Link href={`/space/${space}/work`} className="inline-flex min-h-[44px] items-center text-sm font-medium text-[var(--link)] hover:underline">
        ← Back to Work
      </Link>
    </div>
  );
}
