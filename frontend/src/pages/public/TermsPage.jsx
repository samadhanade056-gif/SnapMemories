import { FileText } from 'lucide-react';
import { PlaceholderPage } from '@/components/common/PlaceholderPage';

export function TermsPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
      <PlaceholderPage
        badge="Legal"
        title="Terms of Service"
        description="Platform usage guidelines, photographer ownership rights, guest access rules, and Razorpay subscription terms."
        icon={FileText}
      />
    </div>
  );
}

export default TermsPage;
