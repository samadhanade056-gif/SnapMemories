import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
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
  ArrowUpRight,
  Calendar,
  FolderPlus,
  HardDrive,
  Heart,
  Images,
  MapPin,
  Plus,
  QrCode,
  RefreshCw,
  ScanFace,
  Sparkles,
  UploadCloud,
  Users,
} from 'lucide-react';
import api from '@/services/api';
import { useAuth } from '@/context/AuthContext';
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
  EmptyState,
  PhotoCardSkeleton,
  Skeleton,
  StatCardSkeleton,
} from '@/components/ui';
import { cn } from '@/lib/cn';

/* -------------------------------------------------------------------------- */
/* Count-Up Number Animation Hook                                             */
/* -------------------------------------------------------------------------- */
function CountUpNumber({ value = 0, duration = 900 }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const target = Number(value) || 0;
    if (target === 0) {
      setDisplay(0);
      return undefined;
    }

    let frameId;
    const startTime = performance.now();

    const step = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(target * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(step);
      }
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [value, duration]);

  return <>{display.toLocaleString()}</>;
}

/* -------------------------------------------------------------------------- */
/* Custom Editorial Recharts Tooltip                                          */
/* -------------------------------------------------------------------------- */
function ActivityTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="rounded-xl border border-border bg-cream/95 px-3.5 py-2.5 shadow-card backdrop-blur-sm">
      <p className="font-serif text-sm font-semibold text-charcoal">{label}</p>
      <div className="mt-1.5 space-y-1 text-xs">
        {payload.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-muted">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span className="font-semibold text-charcoal">
              {Number(entry.value).toLocaleString()}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Status Badge Helper                                                        */
/* -------------------------------------------------------------------------- */
const statusConfig = {
  live: { label: 'Live', variant: 'success', dot: true },
  processing: { label: 'AI Processing', variant: 'warning', dot: true },
  draft: { label: 'Draft', variant: 'outline', dot: false },
  archived: { label: 'Archived', variant: 'default', dot: false },
};

function formatEventDate(value) {
  if (!value) return 'Date TBD';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date TBD';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/* -------------------------------------------------------------------------- */
/* Skeleton Loader Layout                                                     */
/* -------------------------------------------------------------------------- */
function DashboardSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading dashboard">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-2.5">
          <Skeleton className="h-5 w-32 rounded-full" />
          <Skeleton className="h-9 w-72 sm:w-96" />
          <Skeleton className="h-4 w-60" />
        </div>
        <div className="flex gap-2.5">
          <Skeleton className="h-10 w-32 rounded-xl" />
          <Skeleton className="h-10 w-36 rounded-xl" />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="mt-2 h-3.5 w-64" />
          <Skeleton className="mt-6 h-[260px] w-full rounded-2xl" />
        </Card>
        <Card className="lg:col-span-4 space-y-5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-3 w-full rounded-full" />
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </Card>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <PhotoCardSkeleton />
        <PhotoCardSkeleton />
        <PhotoCardSkeleton />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Main Photographer Dashboard Page                                           */
/* -------------------------------------------------------------------------- */
export function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchStats = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setError('');

    try {
      const { data } = await api.get('/dashboard/stats', {
        skipErrorToast: true,
      });
      setStats(data.data);
    } catch (err) {
      setError(
        err?.friendlyMessage || 'Could not load your studio analytics right now.'
      );
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  if (error) {
    return (
      <PageTransition>
        <ErrorState
          title="Unable to load your dashboard"
          description={error}
          onRetry={() => fetchStats()}
        />
      </PageTransition>
    );
  }

  const summary = stats?.summary || {
    totalEvents: 0,
    totalPhotos: 0,
    totalClients: 0,
    aiProcessed: 0,
    aiProcessing: 0,
    clientSelections: 0,
  };
  const storage = stats?.storage || {
    usedGB: 0,
    quotaGB: 50,
    percent: 0,
  };
  const uploadActivity = stats?.uploadActivity || [];
  const recentEvents = stats?.recentEvents || [];
  const isNewUser = summary.totalEvents === 0;

  const displayName = user?.name?.split(' ')[0] || user?.studioName || 'Photographer';
  const todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const statCards = [
    {
      label: 'Total Events',
      value: summary.totalEvents,
      hint: isNewUser ? 'Ready for your first wedding' : `${recentEvents.length} recent galleries`,
      icon: Images,
      accent: 'bg-blush-soft text-gold',
    },
    {
      label: 'Photos',
      value: summary.totalPhotos,
      hint: `${storage.usedGB} GB stored on cloud`,
      icon: UploadCloud,
      accent: 'bg-gold-subtle text-[#8a6d10]',
    },
    {
      label: 'Clients',
      value: summary.totalClients,
      hint: `${summary.clientSelections.toLocaleString()} favorites saved`,
      icon: Users,
      accent: 'bg-ivory-dark text-charcoal',
    },
    {
      label: 'AI Processed',
      value: summary.aiProcessed,
      hint:
        summary.aiProcessing > 0
          ? `${summary.aiProcessing.toLocaleString()} currently queued`
          : 'All indexed faces ready',
      icon: ScanFace,
      accent: 'bg-success-bg text-success',
    },
  ];

  const aiCompletionPct =
    summary.totalPhotos > 0
      ? Math.min(100, Math.round((summary.aiProcessed / summary.totalPhotos) * 100))
      : 0;

  return (
    <PageTransition className="space-y-8">
      {/* Greeting Header & Quick Actions */}
      <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge variant="gold" dot>
              {user?.studioName || 'Studio Overview'}
            </Badge>
            <span className="text-xs font-medium text-muted">{todayLabel}</span>
          </div>
          <h1 className="font-serif text-3xl font-semibold text-charcoal sm:text-4xl">
            {getGreeting()}, {displayName}
          </h1>
          <p className="max-w-xl text-sm text-muted">
            Here&apos;s what&apos;s happening across your wedding galleries, AI face indexing,
            and guest activity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="ghost"
            size="sm"
            leftIcon={RefreshCw}
            isLoading={isRefreshing}
            onClick={() => fetchStats({ silent: true })}
          >
            Refresh
          </Button>
          <Link to="/dashboard/upload">
            <Button variant="outline" size="sm" leftIcon={UploadCloud}>
              Upload Photos
            </Button>
          </Link>
          <Link to="/dashboard/events/new">
            <Button size="sm" leftIcon={Plus}>
              Create Event
            </Button>
          </Link>
        </div>
      </div>

      {/* 4 Animated Count-Up Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card, index) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: index * 0.06, ease: [0.22, 1, 0.36, 1] }}
            >
              <Card hoverable padding="md" className="h-full">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
                    {card.label}
                  </span>
                  <span
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border/50',
                      card.accent
                    )}
                  >
                    <Icon className="h-4.5 w-4.5" strokeWidth={1.8} />
                  </span>
                </div>
                <p className="mt-4 font-serif text-3xl font-semibold text-charcoal sm:text-4xl">
                  <CountUpNumber value={card.value} />
                </p>
                <p className="mt-1.5 text-xs text-muted">{card.hint}</p>
              </Card>
            </motion.div>
          );
        })}
      </div>

      {/* New User Empty State OR Full Analytics Grid */}
      {isNewUser ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <EmptyState
              icon={Sparkles}
              title="Welcome to your editorial studio"
              description="You haven't created a wedding event yet. Launch your first gallery to upload photos, generate a champagne-gold QR card, and let guests find themselves with AI face search."
              actionLabel="Create Your First Event"
              actionIcon={FolderPlus}
              onAction={() => navigate('/dashboard/events/new')}
              secondaryActionLabel="Preview Guest Experience"
              onSecondaryAction={() => navigate('/g/aarav-ananya')}
              className="h-full"
            />
          </div>

          <div className="space-y-4 lg:col-span-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">Storage Usage</CardTitle>
                <CardDescription>
                  {storage.usedGB} GB of {storage.quotaGB} GB used
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-ivory-dark">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(storage.percent, 0)}%` }}
                    transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full rounded-full bg-gradient-to-r from-gold to-gold-light"
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>{storage.percent}% used</span>
                  <Link to="/dashboard/billing" className="font-semibold text-gold hover:text-gold-hover">
                    Manage plan →
                  </Link>
                </div>
              </CardContent>
            </Card>

            <Card variant="blush">
              <CardHeader className="pb-2">
                <CardTitle className="text-lg">Quick Setup Guide</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs text-charcoal/85">
                <Link
                  to="/dashboard/events/new"
                  className="flex items-center justify-between rounded-xl bg-cream/90 px-3.5 py-2.5 transition-colors hover:bg-white"
                >
                  <span className="font-medium">1. Create a wedding event</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-gold" />
                </Link>
                <Link
                  to="/dashboard/upload"
                  className="flex items-center justify-between rounded-xl bg-cream/90 px-3.5 py-2.5 transition-colors hover:bg-white"
                >
                  <span className="font-medium">2. Upload ceremony photos</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-gold" />
                </Link>
                <Link
                  to="/dashboard/ai-processing"
                  className="flex items-center justify-between rounded-xl bg-cream/90 px-3.5 py-2.5 transition-colors hover:bg-white"
                >
                  <span className="font-medium">3. Monitor AI face indexing</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-gold" />
                </Link>
              </CardContent>
            </Card>
          </div>
        </div>
      ) : (
        <>
          {/* Upload Activity Line Chart + Storage & Quick Actions */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-8">
              <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
                <div>
                  <CardTitle>Upload Activity</CardTitle>
                  <CardDescription>
                    Photos uploaded vs. AI face-indexed over the last 14 days
                  </CardDescription>
                </div>
                <Badge variant="gold" size="sm">
                  Last 14 days
                </Badge>
              </CardHeader>
              <CardContent className="pt-2">
                <div className="h-[270px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={uploadActivity}
                      margin={{ top: 8, right: 10, left: -20, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="uploadsGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#C9A227" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#C9A227" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="processedGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#1C1917" stopOpacity={0.14} />
                          <stop offset="95%" stopColor="#1C1917" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E7E0D6" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: '#78716C', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        interval="preserveStartEnd"
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: '#78716C', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip content={<ActivityTooltip />} />
                      <Area
                        type="monotone"
                        dataKey="uploads"
                        name="Uploads"
                        stroke="#C9A227"
                        strokeWidth={2.5}
                        fill="url(#uploadsGrad)"
                        dot={{ r: 3, fill: '#C9A227', strokeWidth: 0 }}
                        activeDot={{ r: 5, fill: '#C9A227', stroke: '#FFFDF9', strokeWidth: 2 }}
                      />
                      <Area
                        type="monotone"
                        dataKey="processed"
                        name="AI Processed"
                        stroke="#1C1917"
                        strokeWidth={2}
                        strokeDasharray="4 4"
                        fill="url(#processedGrad)"
                        dot={false}
                        activeDot={{ r: 4, fill: '#1C1917', stroke: '#FFFDF9', strokeWidth: 2 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* Storage Progress + Quick Action Hub */}
            <div className="space-y-6 lg:col-span-4">
              <Card>
                <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
                  <div>
                    <CardTitle className="text-lg">Storage Usage</CardTitle>
                    <CardDescription>
                      {storage.usedGB} GB of {storage.quotaGB} GB used
                    </CardDescription>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ivory-dark text-charcoal">
                    <HardDrive className="h-4.5 w-4.5" />
                  </span>
                </CardHeader>
                <CardContent className="space-y-3.5">
                  <div className="h-3 w-full overflow-hidden rounded-full bg-ivory-dark">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(storage.percent, 1)}%` }}
                      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                      className={cn(
                        'h-full rounded-full transition-colors',
                        storage.percent >= 85
                          ? 'bg-danger'
                          : 'bg-gradient-to-r from-gold to-gold-light'
                      )}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <Badge
                      variant={storage.percent >= 85 ? 'danger' : 'gold'}
                      size="sm"
                    >
                      {storage.percent}% used
                    </Badge>
                    <Link
                      to="/dashboard/billing"
                      className="font-semibold text-charcoal transition-colors hover:text-gold"
                    >
                      Upgrade plan →
                    </Link>
                  </div>

                  <div className="rounded-xl border border-border/70 bg-ivory/80 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-muted">AI Indexing Completion</span>
                      <span className="font-semibold text-charcoal">{aiCompletionPct}%</span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-ivory-dark">
                      <div
                        className="h-full rounded-full bg-success transition-all duration-500"
                        style={{ width: `${aiCompletionPct}%` }}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card padding="md">
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg">Quick Actions</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-2.5">
                  <Link to="/dashboard/events/new">
                    <Button variant="gold" size="sm" fullWidth leftIcon={FolderPlus}>
                      New Event
                    </Button>
                  </Link>
                  <Link to="/dashboard/upload">
                    <Button variant="outline" size="sm" fullWidth leftIcon={UploadCloud}>
                      Upload
                    </Button>
                  </Link>
                  <Link to="/dashboard/ai-processing">
                    <Button variant="ghost" size="sm" fullWidth leftIcon={ScanFace}>
                      AI Queue
                    </Button>
                  </Link>
                  <Link to="/dashboard/selections">
                    <Button variant="ghost" size="sm" fullWidth leftIcon={Heart}>
                      Selections
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Recent Events Grid with Cover Images */}
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-charcoal">
                  Recent Events
                </h2>
                <p className="text-xs text-muted">
                  Your latest wedding galleries scoped to your studio account.
                </p>
              </div>
              <Link
                to="/dashboard/events"
                className="text-xs font-semibold text-gold transition-colors hover:text-gold-hover"
              >
                View all events →
              </Link>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {recentEvents.map((event) => {
                const status = statusConfig[event.status] || statusConfig.draft;
                return (
                  <Card
                    key={event.id}
                    padding="none"
                    hoverable
                    className="group overflow-hidden"
                  >
                    <Link to={`/dashboard/events/${event.id}`} className="block">
                      <div className="relative aspect-[16/10] w-full overflow-hidden bg-gradient-to-br from-blush via-[#f6ece6] to-[#e9d7b9]">
                        {event.coverImage ? (
                          <img
                            src={event.coverImage}
                            alt={event.coupleName || event.title}
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full flex-col items-center justify-center p-6 text-center">
                            <Sparkles className="h-7 w-7 text-gold/80" strokeWidth={1.5} />
                            <p className="mt-2 font-serif text-xl italic text-charcoal/80">
                              {event.coupleName || event.title}
                            </p>
                          </div>
                        )}
                        <div className="absolute left-3 top-3">
                          <Badge variant={status.variant} size="sm" dot={status.dot}>
                            {status.label}
                          </Badge>
                        </div>
                      </div>
                    </Link>

                    <div className="space-y-3 p-5">
                      <div>
                        <Link
                          to={`/dashboard/events/${event.id}`}
                          className="font-serif text-lg font-semibold text-charcoal transition-colors hover:text-gold"
                        >
                          {event.coupleName || event.title}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" />
                            {formatEventDate(event.date)}
                          </span>
                          {event.location && (
                            <span className="inline-flex items-center gap-1 truncate">
                              <MapPin className="h-3.5 w-3.5 shrink-0" />
                              {event.location}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-border/75 pt-3 text-xs">
                        <span className="text-muted">
                          <strong className="font-semibold text-charcoal">
                            {(event.photoCount || 0).toLocaleString()}
                          </strong>{' '}
                          photos ·{' '}
                          <strong className="font-semibold text-charcoal">
                            {(event.aiProcessedCount || 0).toLocaleString()}
                          </strong>{' '}
                          AI
                        </span>

                        <div className="flex items-center gap-1.5">
                          <Link
                            to={`/dashboard/events/${event.id}/upload`}
                            aria-label="Upload photos"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted transition-colors hover:border-gold hover:text-gold"
                          >
                            <UploadCloud className="h-3.5 w-3.5" />
                          </Link>
                          <Link
                            to={`/dashboard/events/${event.id}/qr`}
                            aria-label="Event QR kit"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted transition-colors hover:border-gold hover:text-gold"
                          >
                            <QrCode className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          </section>
        </>
      )}
    </PageTransition>
  );
}

export default Dashboard;
