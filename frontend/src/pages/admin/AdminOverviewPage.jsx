import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  CalendarHeart,
  Flag,
  HardDrive,
  Images,
  IndianRupee,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import api from '@/services/api';
import { PageTransition } from '@/components/common/PageTransition';
import { ErrorState } from '@/components/common/ErrorState';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  StatCardSkeleton,
} from '@/components/ui';

export function AdminOverviewPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/overview', { skipErrorToast: true });
      setData(res.data);
    } catch (err) {
      setError(err.friendlyMessage || 'Could not load platform metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>
    );
  }

  if (error) {
    return <ErrorState title="Admin overview unavailable" description={error} onRetry={fetchOverview} />;
  }

  const k = data?.kpis || {};
  const revenueSeries = data?.revenueSeries || [];
  const logs = data?.recentAuditLogs || [];

  const cards = [
    { label: 'Photographers', value: k.totalPhotographers || 0, sub: `${k.suspendedPhotographers || 0} suspended`, icon: Users },
    { label: 'Total Events', value: k.totalEvents || 0, sub: `${k.activeEvents || 0} currently live`, icon: CalendarHeart },
    { label: 'Total Photos', value: (k.totalPhotos || 0).toLocaleString(), sub: `${(k.totalFaces || 0).toLocaleString()} faces indexed`, icon: Images },
    { label: 'Revenue (INR)', value: `₹${(k.totalRevenueInr || 0).toLocaleString('en-IN')}`, sub: 'Paid Razorpay orders', icon: IndianRupee },
    { label: 'Storage Used', value: `${k.storageGB || 0} GB`, sub: 'Across all studios', icon: HardDrive },
    { label: 'Open Complaints', value: k.openComplaints || 0, sub: 'Awaiting moderation', icon: Flag },
  ];

  return (
    <PageTransition className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge variant="charcoal" dot>Admin Console</Badge>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-charcoal sm:text-4xl">
            Platform Overview
          </h1>
          <p className="mt-1 text-sm text-muted">
            Monitor SaaS growth, revenue trends, moderation alerts, and admin audit logs.
          </p>
        </div>
        <Button variant="outline" size="sm" leftIcon={RefreshCw} onClick={fetchOverview}>
          Refresh
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Card key={c.label} hoverable>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">{c.label}</span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blush-soft text-gold">
                  <Icon className="h-4.5 w-4.5" />
                </span>
              </div>
              <p className="mt-3 font-serif text-3xl font-semibold text-charcoal">{c.value}</p>
              <p className="mt-1 text-xs text-muted">{c.sub}</p>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Revenue Trend (Last 6 Months)</CardTitle>
            <CardDescription>Aggregated paid Razorpay subscription revenue</CardDescription>
          </CardHeader>
          <CardContent className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueSeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#C9A227" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#C9A227" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E0D6" vertical={false} />
                <XAxis dataKey="month" tick={{ fill: '#78716C', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#78716C', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(val) => [`₹${Number(val).toLocaleString('en-IN')}`, 'Revenue']}
                  contentStyle={{ background: '#FFFDF9', border: '1px solid #E7E0D6', borderRadius: '12px' }}
                />
                <Area type="monotone" dataKey="revenue" stroke="#C9A227" strokeWidth={2.5} fill="url(#revGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="text-lg">Recent Audit Logs</CardTitle>
              <CardDescription>Every sensitive admin action recorded</CardDescription>
            </div>
            <ShieldCheck className="h-5 w-5 text-gold" />
          </CardHeader>
          <CardContent className="max-h-[260px] overflow-y-auto divide-y divide-border/70 text-xs">
            {logs.length === 0 ? (
              <p className="py-10 text-center text-muted">No admin actions recorded yet.</p>
            ) : (
              logs.map((log) => (
                <div key={log.id} className="py-2.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge size="sm" variant="outline">{log.action}</Badge>
                    <span className="text-[10px] text-muted">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-charcoal/85">{log.detail}</p>
                  <p className="text-[10px] text-muted">by {log.adminEmail}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2.5">
        <Link to="/admin/photographers"><Button variant="outline" size="sm">Manage Photographers</Button></Link>
        <Link to="/admin/reports"><Button variant="outline" size="sm">Moderation Queue</Button></Link>
        <Link to="/admin/storage"><Button variant="outline" size="sm">Storage Monitor</Button></Link>
      </div>
    </PageTransition>
  );
}

export default AdminOverviewPage;
