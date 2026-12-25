import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { PageTransition } from '@/components/common/PageTransition';
import { EventFormWizard } from '@/components/events/EventFormWizard';
import { Card } from '@/components/ui';

export function CreateEventPage() {
  const navigate = useNavigate();

  return (
    <PageTransition className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <Link
          to="/dashboard/events"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-charcoal"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to My Events
        </Link>
        <h1 className="font-serif text-3xl font-semibold text-charcoal sm:text-4xl">
          Create Wedding Event
        </h1>
        <p className="text-sm text-muted">
          Set up details, upload an editorial cover photo, and configure guest privacy settings.
        </p>
      </div>

      <Card padding="lg" variant="white">
        <EventFormWizard
          onCancel={() => navigate('/dashboard/events')}
          onSuccess={(created) => navigate(`/dashboard/events/${created.id}`)}
        />
      </Card>
    </PageTransition>
  );
}

export default CreateEventPage;
