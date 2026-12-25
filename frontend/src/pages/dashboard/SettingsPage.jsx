import { Settings } from 'lucide-react';
import { PlaceholderPage } from '@/components/common/PlaceholderPage';

export function SettingsPage() {
  return (
    <PlaceholderPage
      badge="Preferences"
      title="Studio Settings"
      description="Update your studio brand identity, logo, watermark preferences, notification alerts, and password."
      icon={Settings}
    />
  );
}

export default SettingsPage;
