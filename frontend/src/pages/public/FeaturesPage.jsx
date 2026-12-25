import { ScanFace } from 'lucide-react';
import { PlaceholderPage } from '@/components/common/PlaceholderPage';

export function FeaturesPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <PlaceholderPage
        badge="Platform Capabilities"
        title="Designed for modern wedding storytelling"
        description="Explore the AI face search pipeline, live Socket.IO uploads, Cloudinary optimization, and branded QR guest experiences."
        icon={ScanFace}
        primaryAction={{ label: 'View Pricing', to: '/pricing' }}
        secondaryAction={{ label: 'Try Guest Demo', to: '/g/aarav-ananya' }}
        plannedFeatures={[
          { title: 'InsightFace + Qdrant', description: 'High-accuracy vector similarity search scoped strictly to each wedding event.' },
          { title: 'BullMQ Background Jobs', description: 'Non-blocking photo compression, thumbnailing, and face embedding queues.' },
          { title: 'Mobile-First QR Flow', description: 'Instant access without logins, app installs, or friction on reception Wi-Fi.' },
        ]}
      />
    </div>
  );
}

export default FeaturesPage;
