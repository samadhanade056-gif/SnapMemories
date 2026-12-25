import { useParams } from 'react-router-dom';
import { BarChart3 } from 'lucide-react';
import { PlaceholderPage } from '@/components/common/PlaceholderPage';

export function EventAnalyticsPage() {
  const { eventId } = useParams();

  return (
    <PlaceholderPage
      badge="Insights"
      title="Event Analytics"
      description={`Guest visits, AI selfie searches, top downloaded portraits, and peak reception activity for event ${eventId}.`}
      icon={BarChart3}
      secondaryAction={{ label: 'Back to Event', to: `/dashboard/events/${eventId}` }}
    />
  );
}

export default EventAnalyticsPage;
