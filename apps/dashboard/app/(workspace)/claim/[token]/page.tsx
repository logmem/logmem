// Recipient 1-Click Space Claim page (/claim/[token]).
import Link from 'next/link';
import { customerRedis } from '../../../../../../src/http/jail.mjs';
import { inspectSpaceClaim } from '../../../../../../src/http/space-claims.mjs';
import { listMySpaces, requireSession } from '../../../../lib/server/auth';
import { Gate } from '../../../../components/ui/gate';
import { MAIN_BUTTON } from '../../space/[space]/components/action-button';
import { ClaimSpaceClient } from './claim-client';

export const dynamic = 'force-dynamic';

export default async function ClaimSpacePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const { session } = await requireSession(`/claim/${encodeURIComponent(token)}`);
  const redis = customerRedis(process.env);

  let preview: any = null;
  let errorMsg = '';
  try {
    preview = await inspectSpaceClaim(
      { token, verifiedEmail: session.email || '' },
      { redis },
    );
  } catch (e: any) {
    errorMsg = e?.message || 'This claim link is invalid, expired, or already used.';
  }

  const workspaces = await listMySpaces(`/claim/${encodeURIComponent(token)}`);
  const manageable = workspaces
    .filter((w: any) => w.role === 'owner' || w.role === 'admin')
    .map((w: any) => ({ id: w.id, name: w.name, role: w.role }));

  return (
    preview ? (
        <ClaimSpaceClient
          token={token}
          preview={preview}
          workspaces={manageable}
          signedInEmail={session.email || ''}
        />
      ) : (
        <Gate>
          <h1 className="font-heading">
            Claim link unavailable
          </h1>
          <p role="alert" className="lm-gate-text">
            {errorMsg}
          </p>
          <p className="text-[13px] text-[var(--text-muted)]">
            Signed in as <strong>{session.email || session.userId}</strong>. Claim links work once and expire automatically.
          </p>
          <Link
            href="/select-space"
            className={`${MAIN_BUTTON} self-start`}
          >
            Go to my spaces
          </Link>
        </Gate>
      )
  );
}
