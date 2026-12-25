import { useParams } from 'react-router-dom';
import { QrCode } from 'lucide-react';
import { PlaceholderPage } from '@/components/common/PlaceholderPage';

export function EventQRPage() {
  const { eventId } = useParams();

  return (
    <PlaceholderPage
      badge="Print-Ready Kit"
      title="Event QR Code & Sharing"
      description={`Generate luxury ivory-and-gold printable table cards and instant share links for event ${eventId}.`}
      icon={QrCode}
      primaryAction={{ label: 'Preview Guest View', to: '/g/aarav-ananya' }}
      secondaryAction={{ label: 'Back to Event', to: `/dashboard/events/${eventId}` }}
    />
  );
}

export default EventQRPage;
