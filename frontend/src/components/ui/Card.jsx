import { forwardRef } from 'react';
import { cn } from '@/lib/cn';

const variantStyles = {
  default: 'bg-cream border border-border shadow-card',
  white: 'bg-white border border-border/80 shadow-card',
  ivory: 'bg-ivory-dark/65 border border-border/80 shadow-soft',
  blush: 'bg-blush-soft border border-blush-deep/30 shadow-soft',
  glass: 'glass-card',
  flat: 'bg-cream border border-border shadow-none',
};

const paddingStyles = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
};

export const Card = forwardRef(function Card(
  {
    children,
    variant = 'default',
    padding = 'md',
    hoverable = false,
    className,
    ...props
  },
  ref
) {
  return (
    <div
      ref={ref}
      className={cn(
        'rounded-2xl transition-all duration-300',
        variantStyles[variant] || variantStyles.default,
        paddingStyles[padding] ?? paddingStyles.md,
        hoverable && 'hover:-translate-y-0.5 hover:shadow-elevated hover:border-border-strong',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
});

export function CardHeader({ children, className, ...props }) {
  return (
    <div className={cn('flex flex-col gap-1.5 pb-4', className)} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({ children, className, as: Tag = 'h3', ...props }) {
  return (
    <Tag
      className={cn('font-serif text-xl font-semibold text-charcoal leading-snug', className)}
      {...props}
    >
      {children}
    </Tag>
  );
}

export function CardDescription({ children, className, ...props }) {
  return (
    <p className={cn('text-sm text-muted leading-relaxed', className)} {...props}>
      {children}
    </p>
  );
}

export function CardContent({ children, className, ...props }) {
  return (
    <div className={cn('text-sm text-charcoal/90', className)} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({ children, className, ...props }) {
  return (
    <div
      className={cn(
        'mt-5 flex items-center justify-between gap-3 border-t border-border/80 pt-4',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export default Card;
