import { Heart } from 'lucide-react';
import { PlaceholderPage } from '@/components/common/PlaceholderPage';

export function AboutPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <PlaceholderPage
        badge="Our Story"
        badgeVariant="blush"
        title="Crafted for luxury wedding photographers"
        description="SnapMemories exists to give photographers editorial presentation without sacrificing the speed and delight guests expect."
        icon={Heart}
        primaryAction={{ label: 'Start Free Studio', to: '/register' }}
      />
    </div>
  );
}

export default AboutPage;
