import { cn } from '@/lib/cn';

const variantStyles = {
  default: 'bg-ivory-dark text-charcoal border-border',
  gold: 'bg-gold-subtle text-[#8a6d10] border-gold/30',
  blush: 'bg-blush text-charcoal border-blush-deep/40',
  success: 'bg-success-bg text-success border-success/20',
  warning: 'bg-warning-bg text-warning border-warning/20',
  danger: 'bg-danger-bg text-danger border-danger/20',
  charcoal: 'bg-charcoal text-ivory border-charcoal',
  outline: 'bg-transparent text-muted border-border-strong',
};

const dotColors = {
  default: 'bg-muted',
  gold: 'bg-gold',
  blush: 'bg-blush-deep',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  charcoal: 'bg-gold-light',
  outline: 'bg-muted',
};

const sizeStyles = {
  sm: 'px-2 py-0.5 text-[11px] gap-1.5',
  md: 'px-2.5 py-1 text-xs gap-1.5',
  lg: 'px-3 py-1.5 text-xs gap-2',
};

export function Badge({
  children,
  variant = 'default',
  size = 'md',
  dot = false,
  icon: Icon,
  className,
  ...props
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border font-medium leading-none whitespace-nowrap tracking-wide transition-colors',
        variantStyles[variant] || variantStyles.default,
        sizeStyles[size] || sizeStyles.md,
        className
      )}
      {...props}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={cn(
            'h-1.5 w-1.5 shrink-0 rounded-full',
            dotColors[variant] || dotColors.default
          )}
        />
      )}
      {Icon && <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />}
      {children}
    </span>
  );
}

export default Badge;
