import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  AlertTriangle,
  Camera,
  Check,
  Clock,
  EyeOff,
  FolderPlus,
  Laptop,
  Radio,
  RefreshCw,
  ShieldOff,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/services/api';
import { createStudioSocket } from '@/services/socket';
import { PageTransition } from '@/components/common/PageTransition';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Modal,
  Skeleton,
} from '@/components/ui';
import { cn } from '@/lib/cn';

const CHANNEL_TABS = [
  { id: 'mobile', label: 'Phone Camera', icon: Smartphone },
  { id: 'ftp', label: 'Professional Camera (FTP)', icon: Camera },
  { id: 'desktop', label: 'Desktop Uploader', icon: Laptop },
];

function formatRelativeTime(value) {
  if (!value) return 'Never';
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getAiBadge(photo) {
  if (photo.aiStatus === 'failed') return { label: 'failed', variant: 'danger' };
  if (photo.aiStatus === 'processing') return { label: 'processing', variant: 'warning' };
  if (photo.aiStatus === 'pending') return { label: 'queued', variant: 'gold' };
  const faces = photo.totalFaces ?? photo.faceCount ?? 0;
  if (faces === 0) return { label: 'no faces', variant: 'outline' };
  return { label: `done · ${faces} face${faces === 1 ? '' : 's'}`, variant: 'success' };
}

function statusBadgeVariant(status) {
  if (status === 'online') return 'success';
  if (status === 'revoked') return 'danger';
  if (status === 'expired') return 'warning';
  return 'outline';
}

export function LiveCamera() {
  const navigate = useNavigate();

  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [loadingEvents, setLoadingEvents] = useState(true);

  const [snapshot, setSnapshot] = useState(null);
  const [loadingSnapshot, setLoadingSnapshot] = useState(false);
  const [activeTab, setActiveTab] = useState('mobile');
  const [socketState, setSocketState] = useState('connecting');
  const [togglingMode, setTogglingMode] = useState(false);
  const [regenModal, setRegenModal] = useState(null);

  // Load photographer events
  useEffect(() => {
    let active = true;
    async function loadEvents() {
      setLoadingEvents(true);
      try {
        const { data } = await api.get('/events', {
          params: { limit: 50, sort: 'newest' },
          skipErrorToast: true,
        });
        if (!active) return;
        const list = data.events || [];
        setEvents(list);
        if (list.length > 0) setSelectedEventId(list[0].id);
      } catch {
        if (active) toast.error('Could not load events.');
      } finally {
        if (active) setLoadingEvents(false);
      }
    }
    loadEvents();
    return () => {
      active = false;
    };
  }, []);

  const fetchSnapshot = useCallback(async (eventId, { silent = false } = {}) => {
    if (!eventId) return;
    if (!silent) setLoadingSnapshot(true);
    try {
      const { data } = await api.get(`/live-camera/${eventId}`, {
        skipErrorToast: true,
      });
      setSnapshot(data);
    } catch (err) {
      if (!silent) toast.error(err.friendlyMessage || 'Could not load Live Camera view.');
    } finally {
      if (!silent) setLoadingSnapshot(false);
    }
  }, []);

  useEffect(() => {
    fetchSnapshot(selectedEventId);
  }, [selectedEventId, fetchSnapshot]);

  // Real-time Socket.IO events: upload:token-connected, photo:uploaded, photo:processed, photo:approved
  useEffect(() => {
    if (!selectedEventId) return undefined;
    const socket = createStudioSocket();

    socket.on('connect', () => {
      setSocketState('connected');
      socket.emit('join:event', { eventId: selectedEventId });
    });

    socket.on('disconnect', () => setSocketState('reconnecting'));
    socket.on('connect_error', () => setSocketState('offline'));
    socket.io.on('reconnect_attempt', () => setSocketState('reconnecting'));

    socket.on('upload:token-connected', (payload) => {
      if (String(payload?.eventId) !== String(selectedEventId)) return;
      toast.success(`${payload.label || 'Camera'} connected live!`, { id: 'tok-conn' });
      fetchSnapshot(selectedEventId, { silent: true });
    });

    socket.on('photo:uploaded', (payload) => {
      if (String(payload?.eventId) !== String(selectedEventId)) return;
      const incoming = payload.photo;
      if (!incoming?.id) return;

      setSnapshot((prev) => {
        if (!prev) return prev;
        const already = prev.liveFeed.some((p) => p.id === incoming.id);
        const liveFeed = already ? prev.liveFeed : [incoming, ...prev.liveFeed].slice(0, 36);
        const reviewQueue =
          incoming.reviewStatus === 'pending_review' &&
          !prev.reviewQueue.some((p) => p.id === incoming.id)
            ? [incoming, ...prev.reviewQueue]
            : prev.reviewQueue;

        return {
          ...prev,
          liveFeed,
          reviewQueue,
          stats: {
            ...prev.stats,
            pendingReviewCount: reviewQueue.length,
          },
        };
      });
    });

    socket.on('photo:processed', (payload) => {
      if (String(payload?.eventId) !== String(selectedEventId)) return;
      setSnapshot((prev) => {
        if (!prev) return prev;
        const patchList = (list) =>
          list.map((p) =>
            String(p.id) === String(payload.photoId)
              ? {
                  ...p,
                  aiStatus: payload.aiStatus,
                  totalFaces: payload.totalFaces ?? p.totalFaces,
                }
              : p
          );
        return {
          ...prev,
          liveFeed: patchList(prev.liveFeed),
          reviewQueue: patchList(prev.reviewQueue),
        };
      });
    });

    socket.on('photo:approved', (payload) => {
      if (String(payload?.eventId) !== String(selectedEventId)) return;
      setSnapshot((prev) => {
        if (!prev) return prev;
        const reviewQueue = prev.reviewQueue.filter(
          (p) => String(p.id) !== String(payload.photoId)
        );
        const liveFeed = prev.liveFeed.map((p) =>
          String(p.id) === String(payload.photoId)
            ? { ...p, reviewStatus: 'approved' }
            : p
        );
        return {
          ...prev,
          reviewQueue,
          liveFeed,
          stats: { ...prev.stats, pendingReviewCount: reviewQueue.length },
        };
      });
    });

    return () => {
      socket.emit('leave:event', { eventId: selectedEventId });
      socket.disconnect();
    };
  }, [selectedEventId, fetchSnapshot]);

  const handleToggleLiveMode = async () => {
    if (!snapshot) return;
    const nextMode = !snapshot.event.liveMode;
    setTogglingMode(true);
    try {
      const { data } = await api.patch(
        `/live-camera/${selectedEventId}/live-mode`,
        { liveMode: nextMode },
        { skipErrorToast: true }
      );
      setSnapshot((prev) =>
        prev ? { ...prev, event: { ...prev.event, liveMode: data.liveMode } } : prev
      );
      toast.success(data.message);
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not update Live Mode.');
    } finally {
      setTogglingMode(false);
    }
  };

  const handleReviewPhoto = async (photoId, reviewStatus) => {
    try {
      const { data } = await api.patch(
        `/live-camera/${selectedEventId}/photos/${photoId}/review`,
        { reviewStatus },
        { skipErrorToast: true }
      );
      toast.success(data.message);
      setSnapshot((prev) => {
        if (!prev) return prev;
        const reviewQueue = prev.reviewQueue.filter((p) => p.id !== photoId);
        const liveFeed = prev.liveFeed.map((p) =>
          p.id === photoId ? { ...p, reviewStatus } : p
        );
        return {
          ...prev,
          reviewQueue,
          liveFeed,
          stats: { ...prev.stats, pendingReviewCount: reviewQueue.length },
        };
      });
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not update photo review status.');
    }
  };

  const handleRetryPhoto = async (photoId) => {
    try {
      await api.post(`/live-camera/${selectedEventId}/retry/${photoId}`, {}, { skipErrorToast: true });
      toast.success('Requeued for AI processing.');
      fetchSnapshot(selectedEventId, { silent: true });
    } catch (err) {
      toast.error(err.friendlyMessage || 'Retry failed.');
    }
  };

  const handleRevokeConnection = async (conn) => {
    try {
      const url =
        conn.channel === 'ftp'
          ? `/events/${selectedEventId}/ftp-credentials/${conn.id}/revoke`
          : `/events/${selectedEventId}/upload-tokens/${conn.id}/revoke`;
      await api.patch(url, {}, { skipErrorToast: true });
      toast.success(`Revoked "${conn.label}".`);
      fetchSnapshot(selectedEventId, { silent: true });
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not revoke connection.');
    }
  };

  const handleRegenerateConnection = async (conn) => {
    try {
      const url =
        conn.channel === 'ftp'
          ? `/events/${selectedEventId}/ftp-credentials/${conn.id}/regenerate`
          : `/events/${selectedEventId}/upload-tokens/${conn.id}/regenerate`;
      const { data } = await api.post(url, { expiresInHours: 72 }, { skipErrorToast: true });
      setRegenModal({
        label: conn.label,
        channel: conn.channel,
        captureUrl: data.captureUrl,
        password: data.password,
        username: data.credential?.username,
      });
      fetchSnapshot(selectedEventId, { silent: true });
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not regenerate credentials.');
    }
  };

  if (loadingEvents) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-56 w-full rounded-2xl" />
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <PageTransition>
        <EmptyState
          icon={FolderPlus}
          title="No events ready for Live Camera"
          description="Create a wedding event first to connect Phone Cameras, FTP bodies, and the Desktop Uploader."
          actionLabel="Create Event"
          actionIcon={FolderPlus}
          onAction={() => navigate('/dashboard/events/new')}
        />
      </PageTransition>
    );
  }

  const connections = snapshot?.connections?.[activeTab] || [];
  const liveFeed = snapshot?.liveFeed || [];
  const reviewQueue = snapshot?.reviewQueue || [];
  const failedUploads = snapshot?.failedUploads || [];
  const stats = snapshot?.stats || { photosPerHour: [], avgDelaySec: 0, pendingReviewCount: 0, failedCount: 0 };
  const isLiveMode = snapshot?.event?.liveMode !== false;

  return (
    <PageTransition className="space-y-7">
      {/* Header + Live Mode Toggle */}
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={socketState === 'connected' ? 'success' : socketState === 'reconnecting' ? 'warning' : 'outline'}
              dot
            >
              {socketState === 'connected'
                ? 'Socket.IO Live'
                : socketState === 'reconnecting'
                  ? 'Reconnecting…'
                  : 'Polling Mode'}
            </Badge>
            <Badge variant={isLiveMode ? 'gold' : 'blush'}>
              {isLiveMode ? 'Auto-Publish ON' : 'Review Queue ON'}
            </Badge>
          </div>
          <h1 className="font-serif text-3xl font-semibold text-charcoal sm:text-4xl">
            Live Camera Command Center
          </h1>
          <p className="text-sm text-muted">
            Monitor Phone Cameras, FTP bodies, and Desktop Uploaders streaming into your gallery in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="h-10 rounded-xl border border-border bg-cream px-3 text-sm font-medium text-charcoal focus:border-gold focus:outline-none"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.eventName}
              </option>
            ))}
          </select>

          <button
            type="button"
            role="switch"
            aria-checked={isLiveMode}
            disabled={togglingMode || !snapshot}
            onClick={handleToggleLiveMode}
            className="inline-flex h-10 items-center gap-2.5 rounded-xl border border-border bg-cream px-3.5 text-xs font-semibold text-charcoal transition-colors hover:border-gold"
          >
            <Radio className={cn('h-4 w-4', isLiveMode ? 'text-success animate-pulse' : 'text-muted')} />
            <span>Live Mode</span>
            <span
              className={cn(
                'relative inline-flex h-5 w-9 items-center rounded-full transition-colors',
                isLiveMode ? 'bg-gold' : 'bg-border-strong'
              )}
            >
              <span
                className={cn(
                  'inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform',
                  isLiveMode ? 'translate-x-4.5' : 'translate-x-1'
                )}
              />
            </span>
          </button>

          <Button
            variant="ghost"
            size="sm"
            leftIcon={RefreshCw}
            isLoading={loadingSnapshot}
            onClick={() => fetchSnapshot(selectedEventId)}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Stats Row: Photos/Hour Chart + Delay + Review + Failed */}
      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Photos per Hour</CardTitle>
            <CardDescription>Live ingest volume over the last 12 hours</CardDescription>
          </CardHeader>
          <CardContent className="h-[190px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.photosPerHour} margin={{ top: 8, right: 6, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E0D6" vertical={false} />
                <XAxis dataKey="hour" tick={{ fill: '#78716C', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#78716C', fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    background: '#FFFDF9',
                    border: '1px solid #E7E0D6',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="photos" name="Photos" fill="#C9A227" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 gap-4 lg:col-span-5">
          <Card padding="md">
            <Clock className="h-5 w-5 text-gold" />
            <p className="mt-3 font-serif text-3xl font-semibold text-charcoal">
              {stats.avgDelaySec}s
            </p>
            <p className="mt-1 text-xs text-muted">Avg capture-to-gallery delay</p>
          </Card>

          <Card padding="md">
            <Sparkles className="h-5 w-5 text-charcoal" />
            <p className="mt-3 font-serif text-3xl font-semibold text-charcoal">
              {stats.pendingReviewCount}
            </p>
            <p className="mt-1 text-xs text-muted">Waiting in review queue</p>
          </Card>

          <Card padding="md" className={stats.failedCount > 0 ? 'border-danger/35 bg-danger-bg/40' : undefined}>
            <AlertTriangle className={cn('h-5 w-5', stats.failedCount > 0 ? 'text-danger' : 'text-muted-light')} />
            <p className="mt-3 font-serif text-3xl font-semibold text-charcoal">
              {stats.failedCount}
            </p>
            <p className="mt-1 text-xs text-muted">Failed uploads / AI errors</p>
          </Card>

          <Card padding="md">
            <Camera className="h-5 w-5 text-success" />
            <p className="mt-3 font-serif text-3xl font-semibold text-charcoal">
              {stats.totalConnections || 0}
            </p>
            <p className="mt-1 text-xs text-muted">Configured connections</p>
          </Card>
        </div>
      </div>

      {/* 3 Channel Tabs: Phone Camera / FTP / Desktop Uploader */}
      <Card padding="lg" variant="white" className="space-y-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-border bg-ivory p-1.5">
            {CHANNEL_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'relative inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors',
                    active ? 'text-ivory' : 'text-muted hover:text-charcoal'
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="liveCameraChannelTab"
                      transition={{ duration: 0.2 }}
                      className="absolute inset-0 rounded-xl bg-charcoal shadow-soft"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <Link
            to={`/dashboard/events/${selectedEventId}?tab=${activeTab === 'ftp' ? 'camera' : 'qr'}`}
          >
            <Button variant="outline" size="sm">
              + Manage {activeTab === 'ftp' ? 'FTP Logins' : 'Upload Tokens'}
            </Button>
          </Link>
        </div>

        {connections.length === 0 ? (
          <EmptyState
            compact
            icon={activeTab === 'ftp' ? Camera : activeTab === 'desktop' ? Laptop : Smartphone}
            title={`No ${CHANNEL_TABS.find((t) => t.id === activeTab)?.label} connections yet`}
            description="Create a labelled token or camera login in your Event settings to start streaming live."
          />
        ) : (
          <div className="divide-y divide-border/70 rounded-2xl border border-border bg-ivory/60">
            {connections.map((conn) => (
              <div
                key={conn.id}
                className="flex flex-col justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-charcoal">{conn.label}</span>
                    <Badge size="sm" variant="gold">{conn.type}</Badge>
                    <Badge size="sm" variant={statusBadgeVariant(conn.status)} dot={conn.status === 'online'}>
                      {conn.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted">
                    {conn.photosUploaded} photos uploaded · Last upload:{' '}
                    {formatRelativeTime(conn.lastUploadTime)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={RefreshCw}
                    onClick={() => handleRegenerateConnection(conn)}
                  >
                    Regenerate
                  </Button>
                  {conn.status !== 'revoked' && (
                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={ShieldOff}
                      onClick={() => handleRevokeConnection(conn)}
                      className="text-danger hover:bg-danger-bg hover:text-danger"
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Review Queue (shown when photos await approval) */}
      {reviewQueue.length > 0 && (
        <Card className="border-gold/45 bg-gold-subtle/35 space-y-4">
          <div>
            <CardTitle className="text-xl">
              Review Queue ({reviewQueue.length} waiting)
            </CardTitle>
            <CardDescription>
              Live Mode is OFF — approve great shots to publish them instantly to guest phones, or hide bad frames.
            </CardDescription>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {reviewQueue.map((photo) => (
              <div key={photo.id} className="overflow-hidden rounded-2xl border border-border bg-cream">
                <img
                  src={photo.thumbnailUrl || photo.imageUrl}
                  alt={photo.originalName}
                  className="aspect-[4/3] w-full object-cover"
                />
                <div className="space-y-2 p-3">
                  <p className="truncate text-xs font-medium text-charcoal">
                    {photo.uploaderLabel || photo.source}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      fullWidth
                      leftIcon={Check}
                      onClick={() => handleReviewPhoto(photo.id, 'approved')}
                    >
                      Approve
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={EyeOff}
                      onClick={() => handleReviewPhoto(photo.id, 'hidden')}
                    >
                      Hide
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Failed Uploads Retry Strip */}
      {failedUploads.length > 0 && (
        <Card className="border-danger/35 bg-danger-bg/40 space-y-3">
          <CardTitle className="text-lg text-danger">
            Failed Uploads / AI Errors ({failedUploads.length})
          </CardTitle>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {failedUploads.map((photo) => (
              <div key={photo.id} className="flex items-center gap-3 rounded-xl border border-danger/25 bg-white p-2">
                <img src={photo.thumbnailUrl || photo.imageUrl} alt="" className="h-11 w-11 rounded-lg object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-charcoal">{photo.originalName || 'Photo'}</p>
                  <p className="text-[10px] text-danger">{photo.uploaderLabel || photo.source}</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => handleRetryPhoto(photo.id)}>
                  Retry
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Real-Time Photo Feed */}
      <section className="space-y-4">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-charcoal">Live Feed</h2>
            <p className="text-xs text-muted">
              Incoming frames with source label, upload time, and live AI indexing status.
            </p>
          </div>
        </div>

        {liveFeed.length === 0 ? (
          <EmptyState
            compact
            icon={Radio}
            title="Waiting for live camera uploads"
            description="Photos captured from Phone Camera, FTP bodies, or the Desktop Uploader will appear here automatically."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {liveFeed.map((photo) => {
              const ai = getAiBadge(photo);
              return (
                <motion.div
                  key={photo.id}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="overflow-hidden rounded-2xl border border-border bg-cream shadow-soft"
                >
                  <div className="relative aspect-[4/3] bg-ivory-dark">
                    <img
                      src={photo.thumbnailUrl || photo.imageUrl}
                      alt={photo.originalName}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute left-2.5 top-2.5">
                      <Badge size="sm" variant="charcoal">
                        {photo.uploaderLabel || photo.source}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 px-3 py-2.5 text-[11px]">
                    <Badge size="sm" variant={ai.variant}>
                      {ai.label}
                    </Badge>
                    <span className="text-muted">{formatRelativeTime(photo.uploadedAt)}</span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </section>

      {/* Regenerated Credentials Modal */}
      <Modal
        isOpen={Boolean(regenModal)}
        onClose={() => setRegenModal(null)}
        title={`New Credentials: ${regenModal?.label || ''}`}
        description="Save these new credentials now — they are only displayed once."
        size="sm"
      >
        {regenModal && (
          <div className="space-y-3 text-xs">
            {regenModal.captureUrl && (
              <div>
                <p className="font-semibold text-charcoal mb-1">New Capture Link</p>
                <input readOnly value={regenModal.captureUrl} className="h-10 w-full rounded-xl border border-border bg-ivory px-3 font-mono text-[11px]" />
              </div>
            )}
            {regenModal.username && (
              <div>
                <p className="font-semibold text-charcoal mb-1">FTP Username</p>
                <input readOnly value={regenModal.username} className="h-10 w-full rounded-xl border border-border bg-ivory px-3 font-mono text-[11px]" />
              </div>
            )}
            {regenModal.password && (
              <div>
                <p className="font-semibold text-charcoal mb-1">New FTP Password</p>
                <input readOnly value={regenModal.password} className="h-10 w-full rounded-xl border border-border bg-ivory px-3 font-mono text-[11px]" />
              </div>
            )}
            <Button fullWidth onClick={() => setRegenModal(null)}>
              Done
            </Button>
          </div>
        )}
      </Modal>
    </PageTransition>
  );
}

export default LiveCamera;
