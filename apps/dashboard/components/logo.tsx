// The shared reversed logo has its own dark box. The menu and the public pages have no box, so this copy leaves it out.
import dark from '../assets/logmem-lockup-reversed.svg';
import light from '../../../public/ds/logos/logmem-lockup.svg';

/** The lockup of the public site. CSS shows the one that fits the theme. */
export function Logo({ className = 'h-6 w-auto' }: { className?: string }) {
  return (
    <>
      <img src={light.src} alt="LogMem" width={light.width} height={light.height} className={`lm-logo-light ${className}`} />
      <img src={dark.src} alt="LogMem" width={dark.width} height={dark.height} className={`lm-logo-dark ${className}`} />
    </>
  );
}
