import { cn } from '@/lib/cn';

export function Skeleton({ className, rounded = 'rounded-xl', ...props }) {
  return (
    <div
      aria-hidden="true"
      className={cn('skeleton-shimmer', rounded, className)}
      {...props}
    />
  );
}

export function PhotoCardSkeleton({ className }) {
  return (
    <div className={cn('overflow-hidden rounded-2xl border border-border bg-cream p-3', className)}>
      <Skeleton className="aspect-[4/5] w-full rounded-xl" />
      <div className="mt-3 space-y-2">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3 w-1/3" />
      </div>
    </div>
  );
}

export function StatCardSkeleton({ className }) {
  return (
    <div className={cn('rounded-2xl border border-border bg-cream p-6 shadow-soft', className)}>
      <div className="flex items-center justify-between">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-9 w-9 rounded-xl" />
      </div>
      <Skeleton className="mt-4 h-8 w-28" />
      <Skeleton className="mt-2 h-3 w-36" />
    </div>
  );
}

export function TableRowSkeleton({ columns = 4, className }) {
  return (
    <div
      className={cn(
        'flex items-center gap-4 border-b border-border/70 px-4 py-3.5',
        className
      )}
    >
      {Array.from({ length: columns }).map((_, index) => (
        <Skeleton
          key={index}
          className={cn(
            'h-4 flex-1',
            index === 0 && 'max-w-[180px]',
            index === columns - 1 && 'max-w-[80px]'
          )}
        />
      ))}
    </div>
  );
}

export default Skeleton;
