import { Link } from 'react-router-dom';
import { Camera } from 'lucide-react';
import { cn } from '@/lib/cn';

export function Logo({
  to = '/',
  size = 'md',
  tone = 'dark',
  collapsed = false,
  className,
}) {
  const iconBox = size === 'sm' ? 'h-8 w-8 rounded-lg' : 'h-9 w-9 rounded-xl';
  const iconSize = size === 'sm' ? 'h-4 w-4' : 'h-4.5 w-4.5';
  const textSize = size === 'sm' ? 'text-lg' : 'text-xl';

  const content = (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <span
        className={cn(
          'flex shrink-0 items-center justify-center border shadow-soft transition-transform duration-200 group-hover:scale-105',
          tone === 'light'
            ? 'border-gold/50 bg-gold/15 text-gold-light'
            : 'border-gold/30 bg-charcoal text-gold',
          iconBox
        )}
      >
        <Camera className={iconSize} strokeWidth={1.75} aria-hidden="true" />
      </span>

      {!collapsed && (
        <span className="flex flex-col leading-none">
          <span
            className={cn(
              'font-serif font-semibold tracking-tight',
              tone === 'light' ? 'text-ivory' : 'text-charcoal',
              textSize
            )}
          >
            SnapMemories
          </span>
        </span>
      )}
    </span>
  );

  if (!to) return content;

  return (
    <Link to={to} className="group inline-flex items-center focus:outline-none">
      {content}
    </Link>
  );
}

export default Logo;
