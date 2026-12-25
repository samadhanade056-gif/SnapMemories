import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Search, ShieldOff } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/services/api';
import { PageTransition } from '@/components/common/PageTransition';
import { Badge, Button, Card, Input, Modal, Skeleton } from '@/components/ui';

export function AdminPhotographersPage() {
  const [photographers, setPhotographers] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [suspendTarget, setSuspendTarget] = useState(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/photographers', {
        params: { search: search.trim(), status: statusFilter },
        skipErrorToast: true,
      });
      setPhotographers(data.photographers || []);
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not load photographers.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const handleSetStatus = async (user, nextStatus, reason = '') => {
    setIsUpdating(true);
    try {
      const { data } = await api.patch(
        `/admin/photographers/${user.id}/status`,
        { status: nextStatus, reason },
        { skipErrorToast: true }
      );
      toast.success(data.message);
      setSuspendTarget(null);
      setSuspendReason('');
      load();
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not update status.');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Badge variant="charcoal">Admin · Accounts</Badge>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-charcoal">Photographers</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search studio or email…"
              className="h-10 rounded-xl border border-border bg-cream pl-9 pr-3 text-sm focus:border-gold focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-xl border border-border bg-cream px-3 text-sm"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>
      </div>

      <Card padding="none" className="overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-ivory text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-5 py-3.5">Studio / Owner</th>
                  <th className="px-5 py-3.5">Plan</th>
                  <th className="px-5 py-3.5">Events / Photos</th>
                  <th className="px-5 py-3.5">Storage</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {photographers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-muted">
                      No matching photographers found.
                    </td>
                  </tr>
                ) : (
                  photographers.map((p) => (
                    <tr key={p.id} className="hover:bg-ivory/50">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-charcoal">{p.studioName || p.name}</p>
                        <p className="text-xs text-muted">{p.email}</p>
                      </td>
                      <td className="px-5 py-3.5"><Badge variant="gold" size="sm">{p.plan}</Badge></td>
                      <td className="px-5 py-3.5 text-xs text-muted">
                        {p.eventCount} events · {p.photoCount} photos
                      </td>
                      <td className="px-5 py-3.5 text-xs">{p.storageGB} GB</td>
                      <td className="px-5 py-3.5">
                        <Badge variant={p.status === 'suspended' ? 'danger' : 'success'} size="sm" dot>
                          {p.status}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {p.status === 'active' ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            leftIcon={ShieldOff}
                            onClick={() => setSuspendTarget(p)}
                            className="text-danger hover:bg-danger-bg hover:text-danger"
                          >
                            Suspend
                          </Button>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            leftIcon={CheckCircle2}
                            isLoading={isUpdating}
                            onClick={() => handleSetStatus(p, 'active')}
                          >
                            Activate
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        isOpen={Boolean(suspendTarget)}
        onClose={() => !isUpdating && setSuspendTarget(null)}
        title={`Suspend ${suspendTarget?.studioName || suspendTarget?.name}?`}
        description="Suspended accounts are immediately blocked from signing in or uploading."
        size="sm"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setSuspendTarget(null)}>Cancel</Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={isUpdating}
              onClick={() => handleSetStatus(suspendTarget, 'suspended', suspendReason)}
            >
              Confirm Suspend
            </Button>
          </>
        }
      >
        <Input
          label="Reason (logged in Audit Logs)"
          placeholder="e.g., Terms violation or unpaid balance"
          value={suspendReason}
          onChange={(e) => setSuspendReason(e.target.value)}
        />
      </Modal>
    </PageTransition>
  );
}

export default AdminPhotographersPage;
