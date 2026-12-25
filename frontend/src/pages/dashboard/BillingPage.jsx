import { CreditCard } from 'lucide-react';
import { PlaceholderPage } from '@/components/common/PlaceholderPage';

export function BillingPage() {
  return (
    <PlaceholderPage
      badge="Razorpay Subscriptions"
      title="Billing & Plans"
      description="Manage your studio subscription, storage add-ons, invoice history, and Razorpay payment methods."
      icon={CreditCard}
      primaryAction={{ label: 'Compare Plans', to: '/pricing' }}
    />
  );
}

export default BillingPage;
