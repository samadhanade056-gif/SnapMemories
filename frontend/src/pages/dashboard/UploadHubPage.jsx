import { UploadCloud } from 'lucide-react';
import { PlaceholderPage } from '@/components/common/PlaceholderPage';

export function UploadHubPage() {
  return (
    <PlaceholderPage
      badge="Cloudinary + BullMQ"
      title="Upload Photos"
      description="Choose a wedding event and batch-upload ceremony highlights with live compression and automatic AI face indexing."
      icon={UploadCloud}
      primaryAction={{ label: 'Create New Event', to: '/dashboard/events/new' }}
      secondaryAction={{ label: 'My Events', to: '/dashboard/events' }}
    />
  );
}

export default UploadHubPage;
