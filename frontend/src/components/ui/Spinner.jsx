import { cn } from '@/lib/cn';

const sizeStyles = {
  xs: 'h-3.5 w-3.5 border-[1.75px]',
  sm: 'h-4 w-4 border-2',
  md: 'h-6 w-6 border-2',
  lg: 'h-9 w-9 border-[2.5px]',
  xl: 'h-12 w-12 border-[3px]',
};

const variantStyles = {
  gold: 'border-gold/25 border-t-gold',
  charcoal: 'border-charcoal/20 border-t-charcoal',
  white: 'border-white/30 border-t-white',
  muted: 'border-muted/25 border-t-muted',
};

export function Spinner({
  size = 'md',
  variant = 'gold',
  label,
  fullScreen = false,
  className,
}) {
  const ring = (
    <span
      role="status"
      aria-label={label || 'Loading'}
      className={cn(
        'inline-block shrink-0 animate-spin rounded-full',
        sizeStyles[size] || sizeStyles.md,
        variantStyles[variant] || variantStyles.gold,
        className
      )}
    />
  );

  if (fullScreen) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-ivory/85 backdrop-blur-sm">
        {ring}
        {label && (
          <p className="font-serif text-base text-charcoal/80 tracking-wide">{label}</p>
        )}
      </div>
    );
  }

  if (label) {
    return (
      <span className="inline-flex items-center gap-2.5 text-sm text-muted">
        {ring}
        <span>{label}</span>
      </span>
    );
  }

  return ring;
}

export default Spinner;
