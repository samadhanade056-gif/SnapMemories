import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PageTransition } from '@/components/common/PageTransition';

export function NotFoundPage() {
  return (
    <PageTransition className="flex min-h-[70dvh] flex-col items-center justify-center px-4 py-16 text-center">
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-blush-deep/40 bg-blush-soft text-gold shadow-soft">
        <Compass className="h-7 w-7" strokeWidth={1.6} />
      </div>
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">Error 404</p>
      <h1 className="mt-2 font-serif text-4xl font-semibold text-charcoal sm:text-5xl">
        Page not found
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
        The gallery or page you&apos;re looking for may have moved or is no longer available.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link to="/">
          <Button leftIcon={ArrowLeft}>Return Home</Button>
        </Link>
        <Link to="/dashboard">
          <Button variant="outline">Open Studio Dashboard</Button>
        </Link>
      </div>
    </PageTransition>
  );
}

export default NotFoundPage;
