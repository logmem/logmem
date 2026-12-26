import { cn } from '../../lib/utils';
import { agentLogo } from '../../lib/agent-logo.mjs';

/** The logo of an agent on a light tile. Without a logo of that exact name it shows the first letter. */
export function AgentLogo({ id, size = 'md', className }: { id?: string | null; size?: 'sm' | 'md' | 'lg' | 'xl' | 'round'; className?: string }) {
  const { slug, letter } = agentLogo(id);
  return (
    <span aria-hidden="true" data-size={size} className={cn('lm-agent-logo', slug && 'lm-logo-tile', className)}>
      {slug ? <img src={`/icons/lobehub/${slug}.svg`} alt="" decoding="async" /> : letter}
    </span>
  );
}
