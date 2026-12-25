import { useEffect, useState } from 'react';
import { Archive, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/services/api';
import { PageTransition } from '@/components/common/PageTransition';
import { Badge, Button, Card, Skeleton } from '@/components/ui';

export function AdminEventsPage() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/events', { skipErrorToast: true });
      setEvents(data.events || []);
    } catch {
      toast.error('Could not load events.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleStatus = async (ev) => {
    const next = ev.status === 'archived' ? 'live' : 'archived';
    try {
      await api.patch(`/admin/events/${ev.id}/status`, { status: next }, { skipErrorToast: true });
      toast.success(`Event updated to ${next}.`);
      load();
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not update event.');
    }
  };

  return (
    <PageTransition className="space-y-6">
      <div>
        <Badge variant="charcoal">Admin · Galleries</Badge>
        <h1 className="mt-2 font-serif text-3xl font-semibold text-charcoal">All Platform Events</h1>
      </div>

      <Card padding="none" className="overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-ivory text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-5 py-3.5">Event</th>
                  <th className="px-5 py-3.5">Studio Owner</th>
                  <th className="px-5 py-3.5">Photos</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-ivory/50">
                    <td className="px-5 py-3.5 font-semibold text-charcoal">{ev.eventName}</td>
                    <td className="px-5 py-3.5 text-xs text-muted">
                      {ev.owner?.studioName || ev.owner?.name || '—'} ({ev.owner?.email || ''})
                    </td>
                    <td className="px-5 py-3.5 text-xs">{ev.totalPhotos || 0}</td>
                    <td className="px-5 py-3.5">
                      <Badge size="sm" variant={ev.status === 'live' ? 'success' : ev.status === 'archived' ? 'default' : 'outline'}>
                        {ev.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon={ev.status === 'archived' ? RotateCcw : Archive}
                        onClick={() => toggleStatus(ev)}
                      >
                        {ev.status === 'archived' ? 'Restore' : 'Archive'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </PageTransition>
  );
}

export default AdminEventsPage;
