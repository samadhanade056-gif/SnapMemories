import { useParams } from 'react-router-dom';
import { UploadCloud } from 'lucide-react';
import { PlaceholderPage } from '@/components/common/PlaceholderPage';

export function EventUploadPage() {
  const { eventId } = useParams();

  return (
    <PlaceholderPage
      badge="Cloudinary + BullMQ"
      title="Upload Wedding Photos"
      description={`Batch drag-and-drop uploader for event ${eventId} with live progress and automatic AI face embedding jobs.`}
      icon={UploadCloud}
      secondaryAction={{ label: 'Back to Event', to: `/dashboard/events/${eventId}` }}
    />
  );
}

export default EventUploadPage;
