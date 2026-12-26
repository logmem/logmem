import { Gate } from '../../../../components/ui/gate';
import { MAIN_BUTTON } from '../[space]/components/action-button';
import { requireSession } from '../../../../lib/server/auth';

export const dynamic = 'force-dynamic';

export default async function SpaceDeniedPage() {
  await requireSession('/select-space');
  return (
    <Gate>
      <h1 className="font-heading">You don&apos;t have access to this space</h1>
      <p className="lm-gate-text">
        Your account is signed in. This space is not one you can open. Ask a workspace admin if you need an invitation.
      </p>
      <a href="/select-space" className={`${MAIN_BUTTON} self-start`}>
        Back to your spaces
      </a>
    </Gate>
  );
}
