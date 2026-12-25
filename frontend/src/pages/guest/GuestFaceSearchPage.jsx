import { useParams } from 'react-router-dom';
import { ScanFace } from 'lucide-react';
import { PlaceholderPage } from '@/components/common/PlaceholderPage';

export function GuestFaceSearchPage() {
  const { qrToken } = useParams();

  return (
    <div className="px-4 py-6 sm:px-6">
      <PlaceholderPage
        badge="AI Face Search"
        title="Find My Photos"
        description="Take or upload a quick selfie to privately match every photo you appear in across this wedding gallery."
        icon={ScanFace}
        secondaryAction={{ label: 'Back to Gallery', to: `/g/${qrToken || 'aarav-ananya'}` }}
      />
    </div>
  );
}

export default GuestFaceSearchPage;
