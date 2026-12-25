import { useEffect, useState } from 'react';
import { ReceiptText } from 'lucide-react';
import api from '@/services/api';
import { PageTransition } from '@/components/common/PageTransition';
import { Badge, Card, EmptyState, Skeleton } from '@/components/ui';

export function AdminPaymentsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/admin/payments', { skipErrorToast: true })
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Skeleton className="h-64 w-full rounded-2xl" />;

  const payments = data?.payments || [];

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge variant="charcoal" icon={ReceiptText}>Admin · Razorpay</Badge>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-charcoal">Payments</h1>
        </div>
        <Card padding="sm" variant="blush">
          <span className="text-xs text-muted">Total Paid Revenue: </span>
          <strong className="font-serif text-lg text-charcoal">
            ₹{(data?.totalRevenueInr || 0).toLocaleString('en-IN')}
          </strong>
        </Card>
      </div>

      {payments.length === 0 ? (
        <EmptyState
          compact
          icon={ReceiptText}
          title="No payments recorded yet"
          description="Paid Razorpay subscription transactions will populate here automatically once checkout goes live."
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-ivory text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-5 py-3.5">Studio</th>
                  <th className="px-5 py-3.5">Plan</th>
                  <th className="px-5 py-3.5">Amount</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-5 py-3 font-medium text-charcoal">{p.studio}</td>
                    <td className="px-5 py-3"><Badge variant="gold" size="sm">{p.plan}</Badge></td>
                    <td className="px-5 py-3">₹{p.amountInr.toLocaleString('en-IN')}</td>
                    <td className="px-5 py-3">
                      <Badge size="sm" variant={p.status === 'paid' ? 'success' : p.status === 'failed' ? 'danger' : 'warning'}>
                        {p.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-xs text-muted">
                      {new Date(p.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </PageTransition>
  );
}

export default AdminPaymentsPage;
