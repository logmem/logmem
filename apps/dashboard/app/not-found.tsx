import Link from 'next/link';
import { Gate } from '../components/ui/gate';
import { MAIN_BUTTON } from './(workspace)/space/[space]/components/action-button';

export default function NotFound() {
  return (
    <Gate>
      <h1 className="font-heading">This page does not exist</h1>
      <p className="lm-gate-text">The address has a mistake, or the page moved. Your spaces are still there.</p>
      <Link href="/select-space" className={`${MAIN_BUTTON} self-start`}>
        Back to your spaces
      </Link>
    </Gate>
  );
}
