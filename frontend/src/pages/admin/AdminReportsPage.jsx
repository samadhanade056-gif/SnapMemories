import { useCallback, useEffect, useState } from 'react';
import { EyeOff, Flag, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/services/api';
import { PageTransition } from '@/components/common/PageTransition';
import { Badge, Button, Card, EmptyState, Skeleton } from '@/components/ui';

export function AdminReportsPage() {
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/complaints', { skipErrorToast: true });
      setComplaints(data.complaints || []);
    } catch {
      toast.error('Could not load moderation queue.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAction = async (id, action) => {
    try {
      const { data } = await api.patch(
        `/admin/complaints/${id}`,
        { action, resolutionNote: `Moderated via Admin Console (${action})` },
        { skipErrorToast: true }
      );
      toast.success(data.message);
      load();
    } catch (err) {
      toast.error(err.friendlyMessage || 'Moderation action failed.');
    }
  };

  return (
    <PageTransition className="space-y-6">
      <div>
        <Badge variant="charcoal" icon={Flag}>Admin · Moderation Queue</Badge>
        <h1 className="mt-2 font-serif text-3xl font-semibold text-charcoal">
          Reports &amp; Complaints
        </h1>
        <p className="mt-1 text-sm text-muted">
          Review guest takedown requests, copyright claims, and privacy flags. All actions are audit logged.
        </p>
      </div>

      {loading ? (
        <Skeleton className="h-56 w-full rounded-2xl" />
      ) : complaints.length === 0 ? (
        <EmptyState
          compact
          icon={Flag}
          title="Moderation queue is clear"
          description="No open reports, privacy complaints, or photo takedown requests right now."
        />
      ) : (
        <div className="space-y-4">
          {complaints.map((c) => (
            <Card key={c.id} className="flex flex-col gap-4 sm:flex-row sm:items-start">
              {c.photo?.thumbnailUrl && (
                <img
                  src={c.photo.thumbnailUrl}
                  alt="Flagged"
                  className="h-24 w-24 shrink-0 rounded-xl object-cover border border-border"
                />
              )}
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={c.status === 'open' ? 'danger' : c.status === 'resolved' ? 'success' : 'outline'} size="sm">
                    {c.status}
                  </Badge>
                  <Badge variant="gold" size="sm">{c.type}</Badge>
                  <span className="text-xs text-muted">{c.eventName}</span>
                </div>
                <p className="text-sm text-charcoal">{c.reason}</p>
                <p className="text-xs text-muted">
                  Reported by <strong>{c.reporterName}</strong>
                  {c.reporterContact ? ` (${c.reporterContact})` : ''} ·{' '}
                  {new Date(c.createdAt).toLocaleString()}
                </p>

                {c.status === 'open' || c.status === 'reviewing' ? (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {c.photo?.id && (
                      <>
                        <Button variant="outline" size="sm" leftIcon={EyeOff} onClick={() => handleAction(c.id, 'hide_photo')}>
                          Hide Photo (Takedown)
                        </Button>
                        <Button variant="danger" size="sm" leftIcon={Trash2} onClick={() => handleAction(c.id, 'delete_photo')}>
                          Delete Photo
                        </Button>
                      </>
                    )}
                    <Button variant="ghost" size="sm" leftIcon={X} onClick={() => handleAction(c.id, 'dismiss')}>
                      Dismiss
                    </Button>
                  </div>
                ) : (
                  <p className="text-xs italic text-muted">{c.resolutionNote}</p>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </PageTransition>
  );
}

export default AdminReportsPage;
