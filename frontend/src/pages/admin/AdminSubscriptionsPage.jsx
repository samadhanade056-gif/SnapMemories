import { useEffect, useState } from 'react';
import { Layers } from 'lucide-react';
import api from '@/services/api';
import { PageTransition } from '@/components/common/PageTransition';
import { Badge, Card, Skeleton } from '@/components/ui';

export function AdminSubscriptionsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/admin/subscriptions', { skipErrorToast: true })
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Skeleton className="h-64 w-full rounded-2xl" />;

  const breakdown = data?.breakdown || { starter: 0, pro: 0, studio: 0 };
  const subs = data?.subscribers || [];

  return (
    <PageTransition className="space-y-6">
      <div>
        <Badge variant="charcoal" icon={Layers}>Admin · Billing</Badge>
        <h1 className="mt-2 font-serif text-3xl font-semibold text-charcoal">Subscriptions</h1>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {['starter', 'pro', 'studio'].map((tier) => (
          <Card key={tier} padding="md">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">{tier}</p>
            <p className="mt-2 font-serif text-3xl font-semibold text-charcoal">{breakdown[tier]}</p>
            <p className="text-xs text-muted">Active studio accounts</p>
          </Card>
        ))}
      </div>

      <Card padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-ivory text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-5 py-3.5">Studio</th>
                <th className="px-5 py-3.5">Email</th>
                <th className="px-5 py-3.5">Plan</th>
                <th className="px-5 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {subs.map((s) => (
                <tr key={s.id}>
                  <td className="px-5 py-3 font-medium text-charcoal">{s.studioName || s.name}</td>
                  <td className="px-5 py-3 text-xs text-muted">{s.email}</td>
                  <td className="px-5 py-3"><Badge variant="gold" size="sm">{s.plan}</Badge></td>
                  <td className="px-5 py-3"><Badge variant={s.status === 'suspended' ? 'danger' : 'success'} size="sm">{s.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </PageTransition>
  );
}

export default AdminSubscriptionsPage;
