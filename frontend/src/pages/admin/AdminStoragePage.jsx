import { useEffect, useState } from 'react';
import { HardDrive } from 'lucide-react';
import api from '@/services/api';
import { PageTransition } from '@/components/common/PageTransition';
import { Badge, Card, EmptyState, Skeleton } from '@/components/ui';

export function AdminStoragePage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/admin/storage', { skipErrorToast: true })
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Skeleton className="h-64 w-full rounded-2xl" />;

  const studios = data?.studios || [];

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge variant="charcoal" icon={HardDrive}>Admin · Infrastructure</Badge>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-charcoal">Storage Monitoring</h1>
        </div>
        <Card padding="sm" variant="ivory">
          <span className="text-xs text-muted">Total Platform Usage: </span>
          <strong className="font-serif text-lg text-charcoal">{data?.totalGB || 0} GB</strong>
          <span className="ml-2 text-xs text-muted">({data?.totalPhotos || 0} photos)</span>
        </Card>
      </div>

      {studios.length === 0 ? (
        <EmptyState compact icon={HardDrive} title="Zero storage used yet" description="Per-studio cloud usage bars appear here as photographers upload photos." />
      ) : (
        <div className="space-y-3">
          {studios.map((s) => (
            <Card key={s.photographerId} padding="md" className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-charcoal">{s.studioName}</span>
                  <span className="ml-2 text-xs text-muted">{s.email}</span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <Badge size="sm" variant="gold">{s.plan}</Badge>
                  <span className="font-medium text-charcoal">
                    {s.usedGB} GB / {s.quotaGB} GB ({s.percent}%)
                  </span>
                </div>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-ivory-dark">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-gold to-gold-light"
                  style={{ width: `${Math.max(1, s.percent)}%` }}
                />
              </div>
            </Card>
          ))}
        </div>
      )}
    </PageTransition>
  );
}

export default AdminStoragePage;
