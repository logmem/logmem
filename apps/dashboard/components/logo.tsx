import dark from '../../../public/ds/logos/logmem-lockup-reversed.svg';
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
