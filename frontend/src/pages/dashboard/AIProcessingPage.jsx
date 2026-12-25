import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FolderPlus,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  ScanFace,
  Sparkles,
  UploadCloud,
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
  Skeleton,
} from '@/components/ui';

export function AIProcessingPage() {
  const navigate = useNavigate();

  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [loadingEvents, setLoadingEvents] = useState(true);

  const [progress, setProgress] = useState(null);
  const [loadingProgress, setLoadingProgress] = useState(false);
  const [isTriggering, setIsTriggering] = useState(false);
  const [retryingPhotoId, setRetryingPhotoId] = useState('');
  const [socketConnected, setSocketConnected] = useState(false);
  const [services, setServices] = useState(null);
  const [checkingServices, setCheckingServices] = useState(false);

  const checkServices = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setCheckingServices(true);
    try {
      const { data } = await api.get('/ai/status', { skipErrorToast: true });
      setServices(data.services || null);
      if (!silent) {
        if (data.services?.allProcessingReady) {
          toast.success('FastAPI AI service & Qdrant are both reachable!');
        } else {
          toast.error('One or more AI dependencies are still offline.');
        }
      }
    } catch {
      if (!silent) toast.error('Could not check AI service status.');
    } finally {
      if (!silent) setCheckingServices(false);
    }
  }, []);

  useEffect(() => {
    checkServices({ silent: true });
  }, [checkServices]);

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

  const fetchProgress = useCallback(async (eventId, { silent = false } = {}) => {
    if (!eventId) {
      setProgress(null);
      return;
    }
    if (!silent) setLoadingProgress(true);
    try {
      const { data } = await api.get(`/ai/progress/${eventId}`, {
        skipErrorToast: true,
      });
      setProgress(data.progress);
    } catch (err) {
      if (!silent) toast.error(err.friendlyMessage || 'Could not load AI progress.');
    } finally {
      if (!silent) setLoadingProgress(false);
    }
  }, []);

  useEffect(() => {
    fetchProgress(selectedEventId);
  }, [selectedEventId, fetchProgress]);

  // Live Socket.IO progress updates (/studio namespace)
  useEffect(() => {
    if (!selectedEventId) return undefined;
    const socket = createStudioSocket();

    socket.on('connect', () => {
      setSocketConnected(true);
      socket.emit('join:event', { eventId: selectedEventId });
    });
    socket.on('disconnect', () => setSocketConnected(false));
    socket.on('connect_error', () => setSocketConnected(false));

    socket.on('ai:progress', (incoming) => {
      if (String(incoming?.eventId) !== String(selectedEventId)) return;
      setProgress((prev) => ({
        ...(prev || {}),
        ...incoming,
      }));
    });

    socket.on('photo:processed', (payload) => {
      if (String(payload?.eventId) !== String(selectedEventId)) return;
      if (payload.aiStatus === 'failed') {
        fetchProgress(selectedEventId, { silent: true });
      }
    });

    return () => {
      socket.emit('leave:event', { eventId: selectedEventId });
      socket.disconnect();
    };
  }, [selectedEventId, fetchProgress]);

  // Graceful fallback polling when Socket.IO is offline while work is active
  useEffect(() => {
    if (!selectedEventId || !progress || socketConnected) return undefined;
    const activeWork = (progress.pending || 0) + (progress.processing || 0) > 0;
    if (!activeWork) return undefined;

    const timer = setInterval(() => {
      fetchProgress(selectedEventId, { silent: true });
    }, 4500);

    return () => clearInterval(timer);
  }, [selectedEventId, progress, socketConnected, fetchProgress]);

  const triggerProcessing = async ({ retryFailedOnly = false, force = false, photoIds } = {}) => {
    if (!selectedEventId) return;
    const singleId = Array.isArray(photoIds) && photoIds.length === 1 ? photoIds[0] : '';
    if (singleId) {
      setRetryingPhotoId(singleId);
    } else {
      setIsTriggering(true);
    }

    try {
      const { data } = await api.post(
        '/ai/process',
        { eventId: selectedEventId, retryFailedOnly, force, photoIds },
        { skipErrorToast: true }
      );
      toast.success(data.message || 'AI processing started.');
      await fetchProgress(selectedEventId, { silent: true });
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not trigger AI processing.');
      checkServices({ silent: true });
    } finally {
      setIsTriggering(false);
      setRetryingPhotoId('');
    }
  };

  if (loadingEvents) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-72" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <PageTransition>
        <EmptyState
          icon={FolderPlus}
          title="No events to index yet"
          description="Create a wedding event and upload photos to monitor live AI face detection and Qdrant vector indexing."
          actionLabel="Create Event"
          actionIcon={FolderPlus}
          onAction={() => navigate('/dashboard/events/new')}
        />
      </PageTransition>
    );
  }

  const p = progress || {
    total: 0,
    completed: 0,
    processing: 0,
    pending: 0,
    failed: 0,
    totalFaces: 0,
    percent: 0,
    queueConnected: false,
    failedPhotos: [],
  };

  const isRunning = p.processing > 0 || p.pending > 0;

  return (
    <PageTransition className="space-y-8">
      {/* Header & Event Selector */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={isRunning ? 'warning' : 'gold'} dot>
              {isRunning ? 'Indexing Live' : 'InsightFace + Qdrant'}
            </Badge>
            <Badge variant={socketConnected ? 'success' : p.queueConnected ? 'gold' : 'outline'} size="sm" dot={socketConnected}>
              {socketConnected ? 'Socket Live' : p.queueConnected ? 'BullMQ Worker Online' : 'Polling Fallback'}
            </Badge>
          </div>
          <h1 className="font-serif text-3xl font-semibold text-charcoal sm:text-4xl">
            AI Processing
          </h1>
          <p className="text-sm text-muted">
            Monitor face-detection progress, vector indexing counts, and retry any failed photos.
          </p>
        </div>

        <div className="w-full space-y-1.5 lg:w-80">
          <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
            Wedding Event
          </label>
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="h-11 w-full rounded-xl border border-border bg-cream px-3.5 text-sm font-medium text-charcoal focus:border-gold focus:bg-white focus:outline-none focus:ring-3 focus:ring-gold/15"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.eventName} ({ev.totalPhotos || 0} photos)
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Service Health Strip (FastAPI AI, Qdrant, BullMQ) */}
      <Card variant="ivory" padding="sm">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
              Service Health
            </span>
            <Badge
              variant={services?.aiServiceReady ? 'success' : 'danger'}
              size="sm"
              dot
            >
              FastAPI AI: {services?.aiServiceReady ? 'Online' : 'Offline'}
            </Badge>
            <Badge
              variant={services?.qdrantReady ? 'success' : 'danger'}
              size="sm"
              dot
            >
              Qdrant: {services?.qdrantReady ? 'Online' : 'Offline'}
            </Badge>
            <Badge
              variant={services?.queueReady ? 'success' : 'warning'}
              size="sm"
              dot
            >
              Redis/BullMQ: {services?.queueReady ? 'Online' : 'Fallback'}
            </Badge>
          </div>

          <Button
            variant="outline"
            size="sm"
            leftIcon={RefreshCw}
            isLoading={checkingServices}
            onClick={() => checkServices()}
          >
            Check Services
          </Button>
        </div>

        {services && !services.allProcessingReady && (
          <div className="mt-3 rounded-xl border border-warning/30 bg-warning-bg px-3.5 py-2.5 text-xs text-charcoal/85">
            <p className="font-semibold text-warning">
              Start offline services before retrying failed frames:
            </p>
            <div className="mt-1.5 space-y-1 font-mono text-[11px] text-charcoal/80">
              {!services.qdrantReady && (
                <p>docker run -d -p 6333:6333 qdrant/qdrant</p>
              )}
              {!services.aiServiceReady && (
                <p>cd ai-service &amp;&amp; docker run -p 8000:8000 --env-file .env snapmemories-ai-service</p>
              )}
            </div>
          </div>
        )}
      </Card>

      {/* Live Progress Bar Card */}
      <Card variant="white" padding="lg" className="space-y-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <h2 className="font-serif text-2xl font-semibold text-charcoal">
                {p.eventName || 'Event Progress'}
              </h2>
              <Badge variant="gold">{p.percent}%</Badge>
            </div>
            <p className="text-xs text-muted">
              {p.completed.toLocaleString()} of {p.total.toLocaleString()} photos indexed ·{' '}
              <strong className="text-charcoal">{p.totalFaces.toLocaleString()}</strong>{' '}
              total faces stored in Qdrant
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              leftIcon={RefreshCw}
              isLoading={loadingProgress}
              onClick={() => fetchProgress(selectedEventId)}
            >
              Refresh
            </Button>

            {p.failed > 0 && (
              <Button
                variant="danger"
                size="sm"
                leftIcon={RotateCcw}
                isLoading={isTriggering}
                onClick={() => triggerProcessing({ retryFailedOnly: true })}
              >
                Retry Failed ({p.failed})
              </Button>
            )}

            <Button
              size="sm"
              leftIcon={Play}
              isLoading={isTriggering}
              disabled={p.total === 0}
              onClick={() => triggerProcessing({ force: false })}
            >
              Process Pending
            </Button>
          </div>
        </div>

        {/* Animated Progress Track */}
        <div className="h-3.5 w-full overflow-hidden rounded-full bg-ivory-dark">
          <motion.div
            animate={{ width: `${p.percent}%` }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="h-full rounded-full bg-gradient-to-r from-gold to-gold-light"
          />
        </div>

        {p.total > 0 && p.percent === 100 && p.failed === 0 && (
          <div className="flex items-center gap-2 text-xs font-medium text-success">
            <CheckCircle2 className="h-4 w-4" />
            All uploaded photos have been indexed and are ready for guest selfie search!
          </div>
        )}
      </Card>

      {/* Counts Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card padding="md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              Processed
            </span>
            <CheckCircle2 className="h-5 w-5 text-success" />
          </div>
          <p className="mt-3 font-serif text-3xl font-semibold text-charcoal">
            {p.completed.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-muted">{p.totalFaces.toLocaleString()} faces detected</p>
        </Card>

        <Card padding="md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              Processing
            </span>
            <Loader2 className={`h-5 w-5 text-warning ${p.processing > 0 ? 'animate-spin' : ''}`} />
          </div>
          <p className="mt-3 font-serif text-3xl font-semibold text-charcoal">
            {p.processing.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-muted">Active in worker</p>
        </Card>

        <Card padding="md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              Pending
            </span>
            <Clock className="h-5 w-5 text-gold" />
          </div>
          <p className="mt-3 font-serif text-3xl font-semibold text-charcoal">
            {p.pending.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-muted">Awaiting AI detection</p>
        </Card>

        <Card padding="md" className={p.failed > 0 ? 'border-danger/40 bg-danger-bg/40' : undefined}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              Failed
            </span>
            <AlertTriangle className={`h-5 w-5 ${p.failed > 0 ? 'text-danger' : 'text-muted-light'}`} />
          </div>
          <p className="mt-3 font-serif text-3xl font-semibold text-charcoal">
            {p.failed.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-muted">
            {p.failed > 0 ? 'Click Retry Failed to requeue' : 'Zero errors'}
          </p>
        </Card>
      </div>

      {/* Empty State or Failed Photos List or Reprocess */}
      {p.total === 0 ? (
        <EmptyState
          compact
          icon={UploadCloud}
          title="No photos uploaded to this event yet"
          description="Upload wedding highlights first, then track InsightFace detection and Qdrant indexing live right here."
          actionLabel="Upload Photos"
          actionIcon={UploadCloud}
          onAction={() => navigate(`/dashboard/events/${selectedEventId}/upload`)}
        />
      ) : p.failedPhotos?.length > 0 ? (
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Failed Photos</CardTitle>
              <CardDescription>
                Retry individual frames or requeue all failed items after ensuring the FastAPI AI service &amp; Qdrant are reachable.
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              leftIcon={RotateCcw}
              isLoading={isTriggering}
              onClick={() => triggerProcessing({ retryFailedOnly: true })}
            >
              Retry All
            </Button>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {p.failedPhotos.map((photo) => (
                <div
                  key={photo.id}
                  className="flex items-center gap-3 rounded-xl border border-danger/25 bg-danger-bg/35 p-2.5"
                >
                  <img
                    src={photo.thumbnailUrl}
                    alt={photo.originalName}
                    className="h-12 w-12 shrink-0 rounded-lg object-cover bg-ivory-dark"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-charcoal">
                      {photo.originalName}
                    </p>
                    <p className="text-[11px] text-danger">AI indexing failed</p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    isLoading={retryingPhotoId === photo.id}
                    loadingText="Retrying…"
                    disabled={isTriggering || Boolean(retryingPhotoId)}
                    onClick={() => triggerProcessing({ photoIds: [photo.id] })}
                  >
                    Retry
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card variant="blush">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <Sparkles className="mt-0.5 h-5 w-5 text-gold shrink-0" />
              <div>
                <h3 className="font-serif text-lg font-semibold text-charcoal">
                  Reprocess Full Event
                </h3>
                <p className="text-xs text-muted">
                  Re-run InsightFace detection and refresh Qdrant embeddings for every photo in this event (for example, after upgrading your model or threshold).
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                leftIcon={ScanFace}
                isLoading={isTriggering}
                onClick={() => triggerProcessing({ force: true })}
              >
                Reprocess All
              </Button>
              <Link to={`/dashboard/events/${selectedEventId}`}>
                <Button variant="ghost" size="sm">
                  View Event
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      )}
    </PageTransition>
  );
}

export default AIProcessingPage;
