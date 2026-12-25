import { useParams } from 'react-router-dom';
import { Images } from 'lucide-react';
import { PlaceholderPage } from '@/components/common/PlaceholderPage';

export function GuestGalleryPage() {
  const { slug } = useParams();

  return (
    <PlaceholderPage
      badge="Guest Gallery"
      badgeVariant="blush"
      title="Full Wedding Gallery"
      description={`Responsive editorial photo grid for ${slug || 'this wedding'} with lightbox viewer, ceremony filters, and HD downloads.`}
      icon={Images}
      primaryAction={{ label: 'Find My Photos', to: `/g/${slug || 'aarav-ananya'}/search` }}
    />
  );
}

export default GuestGalleryPage;
