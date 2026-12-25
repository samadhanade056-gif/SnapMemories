import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';

export function ErrorState({
  title = 'Something went wrong',
  description = 'We encountered an unexpected issue while loading this view. Please try again.',
  onRetry,
  retryLabel = 'Try again',
  secondaryAction,
  compact = false,
  className,
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-danger/20 bg-danger-bg/60 text-center',
        compact ? 'px-5 py-8' : 'px-6 py-14 sm:px-10 sm:py-16',
        className
      )}
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-danger/20 bg-white text-danger shadow-soft">
        <AlertCircle className="h-5.5 w-5.5" strokeWidth={1.75} aria-hidden="true" />
      </div>

      <h3 className="font-serif text-xl font-semibold text-charcoal">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">{description}</p>

      {(onRetry || secondaryAction) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {onRetry && (
            <Button variant="charcoal" size="sm" leftIcon={RefreshCw} onClick={onRetry}>
              {retryLabel}
            </Button>
          )}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}

export default ErrorState;
