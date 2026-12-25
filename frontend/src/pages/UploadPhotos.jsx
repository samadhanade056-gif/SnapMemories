import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FolderPlus,
  Images,
  RefreshCw,
  UploadCloud,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/services/api';
import { createStudioSocket } from '@/services/socket';
import { PageTransition } from '@/components/common/PageTransition';
import { PhotoGallery } from '@/components/photos/PhotoGallery';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Skeleton,
  Spinner,
} from '@/components/ui';
import { cn } from '@/lib/cn';

const MAX_CONCURRENT_UPLOADS = 3;
const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function formatSize(bytes = 0) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UploadPhotos() {
  const { eventId: routeEventId } = useParams();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState(routeEventId || '');
  const [loadingEvents, setLoadingEvents] = useState(true);

  const [queue, setQueue] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessingQueue, setIsProcessingQueue] = useState(false);

  const [galleryPhotos, setGalleryPhotos] = useState([]);
  const [loadingGallery, setLoadingGallery] = useState(false);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [socketState, setSocketState] = useState('connecting'); // connected | reconnecting | offline
  const [liveFeed, setLiveFeed] = useState([]);

  // Clean up object URLs on unmount
  const previewUrlsRef = useRef([]);
  useEffect(() => {
    return () => {
      previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  // Load photographer events for dropdown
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
        if (!routeEventId && list.length > 0) {
          setSelectedEventId(list[0].id);
        }
      } catch {
        if (active) toast.error('Could not load your events.');
      } finally {
        if (active) setLoadingEvents(false);
      }
    }
    loadEvents();
    return () => {
      active = false;
    };
  }, [routeEventId]);

  useEffect(() => {
    if (routeEventId) setSelectedEventId(routeEventId);
  }, [routeEventId]);

  // Fetch existing event photos
  const fetchGallery = useCallback(async (targetEventId, page = 1) => {
    if (!targetEventId) {
      setGalleryPhotos([]);
      return;
    }
    setLoadingGallery(true);
    try {
      const { data } = await api.get(`/photos/${targetEventId}`, {
        params: { page, limit: 24, signed: true },
        skipErrorToast: true,
      });
      setGalleryPhotos(data.photos || []);
      setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not load gallery photos.');
    } finally {
      setLoadingGallery(false);
    }
  }, []);

  useEffect(() => {
    fetchGallery(selectedEventId, 1);
  }, [selectedEventId, fetchGallery]);

  // Real-time Socket.IO subscription (/studio namespace)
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

    socket.on('photo:uploaded', (payload) => {
      if (String(payload?.eventId) !== String(selectedEventId)) return;
      const incoming = payload.photo;
      if (incoming?.id) {
        setGalleryPhotos((prev) =>
          prev.some((p) => p.id === incoming.id) ? prev : [incoming, ...prev]
        );
      }
      setLiveFeed((prev) => [
        {
          id: `up-${Date.now()}-${Math.random()}`,
          type: 'uploaded',
          label: `Uploaded ${payload.originalName || 'photo'}`,
          time: 'just now',
        },
        ...prev.slice(0, 4),
      ]);
    });

    socket.on('photo:processed', (payload) => {
      if (String(payload?.eventId) !== String(selectedEventId)) return;
      setGalleryPhotos((prev) =>
        prev.map((p) =>
          String(p.id) === String(payload.photoId)
            ? {
                ...p,
                aiStatus: payload.aiStatus,
                totalFaces: payload.totalFaces ?? p.totalFaces,
              }
            : p
        )
      );
      setLiveFeed((prev) => [
        {
          id: `ai-${Date.now()}-${Math.random()}`,
          type: payload.aiStatus === 'completed' ? 'indexed' : 'failed',
          label:
            payload.aiStatus === 'completed'
              ? `AI indexed · ${payload.totalFaces || 0} face${payload.totalFaces === 1 ? '' : 's'} found`
              : 'AI indexing failed for a photo',
          time: 'just now',
        },
        ...prev.slice(0, 4),
      ]);
    });

    return () => {
      socket.emit('leave:event', { eventId: selectedEventId });
      socket.disconnect();
    };
  }, [selectedEventId]);

  // Upload a single queued item via multipart FormData with progress
  const uploadSingleItem = useCallback(
    async (item) => {
      if (!selectedEventId) return;

      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id ? { ...q, status: 'uploading', progress: 0, error: '' } : q
        )
      );

      const formData = new FormData();
      formData.append('eventId', selectedEventId);
      formData.append('photos', item.file);

      try {
        const { data } = await api.post('/photos/upload', formData, {
          skipErrorToast: true,
          onUploadProgress(progressEvent) {
            const total = progressEvent.total || item.file.size;
            const percent = Math.min(99, Math.round((progressEvent.loaded / total) * 100));
            setQueue((prev) =>
              prev.map((q) => (q.id === item.id ? { ...q, progress: percent } : q))
            );
          },
        });

        const uploadedPhoto = data.uploaded?.[0];
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? { ...q, status: 'done', progress: 100, error: '' }
              : q
          )
        );

        if (uploadedPhoto) {
          setGalleryPhotos((prev) => [uploadedPhoto, ...prev]);
          setPagination((prev) => ({ ...prev, total: (prev.total || 0) + 1 }));
        }
      } catch (err) {
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? {
                  ...q,
                  status: 'error',
                  error: err.friendlyMessage || 'Upload failed.',
                }
              : q
          )
        );
      }
    },
    [selectedEventId]
  );

  // Concurrent upload pool (limit = 3 active uploads at once)
  const runConcurrentQueue = useCallback(
    async (items) => {
      if (items.length === 0) return;
      setIsProcessingQueue(true);

      let cursor = 0;
      const workerCount = Math.min(MAX_CONCURRENT_UPLOADS, items.length);

      const workers = Array.from({ length: workerCount }, async () => {
        while (cursor < items.length) {
          const currentIndex = cursor;
          cursor += 1;
          await uploadSingleItem(items[currentIndex]);
        }
      });

      await Promise.all(workers);
      setIsProcessingQueue(false);
    },
    [uploadSingleItem]
  );

  const enqueueFiles = (fileList) => {
    if (!selectedEventId) {
      toast.error('Please select or create an event before uploading photos.');
      return;
    }

    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;

    const validItems = [];
    for (const file of incoming) {
      if (!ALLOWED_TYPES.has(file.type)) {
        toast.error(`Skipped "${file.name}" — only JPG, PNG, and WebP allowed.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        toast.error(`Skipped "${file.name}" — max file size is 15 MB.`);
        continue;
      }
      const preview = URL.createObjectURL(file);
      previewUrlsRef.current.push(preview);
      validItems.push({
        id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        preview,
        status: 'queued',
        progress: 0,
        error: '',
      });
    }

    if (validItems.length === 0) return;

    setQueue((prev) => [...validItems, ...prev]);
    runConcurrentQueue(validItems);
  };

  const handleRetryItem = (item) => {
    runConcurrentQueue([item]);
  };

  const handleRetryAllFailed = () => {
    const failed = queue.filter((q) => q.status === 'error');
    if (failed.length > 0) runConcurrentQueue(failed);
  };

  const handleRemoveQueueItem = (id) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const handleDeletePhoto = async (photoId) => {
    try {
      await api.delete(`/photos/${photoId}`, { skipErrorToast: true });
      setGalleryPhotos((prev) => prev.filter((p) => p.id !== photoId));
      setPagination((prev) => ({ ...prev, total: Math.max(0, (prev.total || 1) - 1) }));
      toast.success('Photo deleted.');
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not delete photo.');
    }
  };

  const handleBulkDelete = async (photoIds) => {
    try {
      const { data } = await api.post(
        '/photos/bulk-delete',
        { photoIds },
        { skipErrorToast: true }
      );
      const removed = new Set(data.deletedIds || photoIds);
      setGalleryPhotos((prev) => prev.filter((p) => !removed.has(p.id)));
      setPagination((prev) => ({
        ...prev,
        total: Math.max(0, (prev.total || 0) - (data.deletedCount || photoIds.length)),
      }));
      toast.success(`Deleted ${data.deletedCount || photoIds.length} photos.`);
    } catch (err) {
      toast.error(err.friendlyMessage || 'Bulk delete failed.');
    }
  };

  // Overall progress summary
  const totalCount = queue.length;
  const completedCount = queue.filter((q) => q.status === 'done').length;
  const failedCount = queue.filter((q) => q.status === 'error').length;
  const uploadingCount = queue.filter((q) => q.status === 'uploading').length;
  const overallProgress =
    totalCount > 0
      ? Math.round(
          queue.reduce((sum, item) => sum + (item.status === 'done' ? 100 : item.progress), 0) /
            totalCount
        )
      : 0;
  const totalBytes = queue.reduce((sum, item) => sum + item.file.size, 0);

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
          title="Create an event before uploading photos"
          description="Every uploaded wedding photo belongs to an event gallery with its own private QR token and AI face-search index."
          actionLabel="Create Your First Event"
          actionIcon={FolderPlus}
          onAction={() => navigate('/dashboard/events/new')}
        />
      </PageTransition>
    );
  }

  return (
    <PageTransition className="space-y-8">
      {/* Header & Event Selector */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="space-y-2">
          <Link
            to={selectedEventId ? `/dashboard/events/${selectedEventId}` : '/dashboard/events'}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-charcoal"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {routeEventId ? 'Back to Event' : 'Back to My Events'}
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-serif text-3xl font-semibold text-charcoal sm:text-4xl">
              Upload Wedding Photos
            </h1>
            <Badge
              variant={
                socketState === 'connected'
                  ? 'success'
                  : socketState === 'reconnecting'
                    ? 'warning'
                    : 'outline'
              }
              size="sm"
              dot={socketState !== 'offline'}
            >
              {socketState === 'connected'
                ? 'Live'
                : socketState === 'reconnecting'
                  ? 'Reconnecting…'
                  : 'Standard Mode'}
            </Badge>
          </div>
          <p className="text-sm text-muted">
            Concurrent uploads (3 at a time) with automatic thumbnails and BullMQ job queuing.
          </p>
        </div>

        <div className="w-full space-y-1.5 lg:w-80">
          <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
            Target Wedding Event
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

      {/* Large Drag-and-Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          enqueueFiles(e.dataTransfer.files);
        }}
        onClick={() => fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
        }}
        className={cn(
          'group flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-14 text-center transition-all duration-200 sm:py-16',
          isDragging
            ? 'border-gold bg-gold-subtle/50 scale-[1.005] shadow-card'
            : 'border-border-strong bg-cream hover:border-gold/75 hover:bg-white'
        )}
      >
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-blush-deep/40 bg-blush-soft text-gold shadow-soft transition-transform duration-200 group-hover:scale-105">
          <UploadCloud className="h-7 w-7" strokeWidth={1.6} />
        </div>
        <h2 className="font-serif text-2xl font-semibold text-charcoal">
          Drag &amp; drop wedding photos here
        </h2>
        <p className="mt-2 max-w-md text-sm text-muted">
          or click to browse from your computer. Supports JPG, PNG, and WebP up to 15 MB each.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <Badge variant="gold" size="sm">Max 3 concurrent</Badge>
          <Badge variant="outline" size="sm">Auto thumbnails</Badge>
          <Badge variant="outline" size="sm">BullMQ AI queue</Badge>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            enqueueFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {/* Overall Upload Summary + Per-File Progress List */}
      {liveFeed.length > 0 && (
        <Card variant="ivory" padding="sm" className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-gold">
            Live Feed
          </span>
          {liveFeed.map((entry) => (
            <Badge
              key={entry.id}
              variant={
                entry.type === 'indexed'
                  ? 'success'
                  : entry.type === 'failed'
                    ? 'danger'
                    : 'default'
              }
              size="sm"
            >
              {entry.label}
            </Badge>
          ))}
        </Card>
      )}

      {queue.length > 0 && (
        <Card variant="white" className="space-y-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="font-serif text-xl font-semibold text-charcoal">
                  Upload Progress
                </h3>
                {isProcessingQueue && <Spinner size="sm" />}
                <Badge variant="gold" size="sm">{overallProgress}%</Badge>
              </div>
              <p className="text-xs text-muted">
                {completedCount} of {totalCount} uploaded · {formatSize(totalBytes)} total
                {uploadingCount > 0 ? ` · ${uploadingCount} active` : ''}
                {failedCount > 0 ? ` · ${failedCount} failed` : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {failedCount > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={RefreshCw}
                  onClick={handleRetryAllFailed}
                >
                  Retry Failed ({failedCount})
                </Button>
              )}
              {!isProcessingQueue && completedCount === totalCount && (
                <Button variant="ghost" size="sm" onClick={() => setQueue([])}>
                  Clear Completed
                </Button>
              )}
            </div>
          </div>

          {/* Overall Progress Bar */}
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-ivory-dark">
            <motion.div
              animate={{ width: `${overallProgress}%` }}
              transition={{ duration: 0.25 }}
              className="h-full rounded-full bg-gradient-to-r from-gold to-gold-light"
            />
          </div>

          {/* Per-file cards */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {queue.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 rounded-xl border border-border bg-ivory/65 p-2.5"
              >
                <img
                  src={item.preview}
                  alt={item.file.name}
                  className="h-14 w-14 shrink-0 rounded-lg object-cover bg-ivory-dark"
                />

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-xs font-medium text-charcoal">
                      {item.file.name}
                    </p>
                    {item.status === 'done' && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                    )}
                    {item.status === 'error' && (
                      <AlertCircle className="h-4 w-4 shrink-0 text-danger" />
                    )}
                    {item.status === 'queued' && (
                      <button
                        type="button"
                        onClick={() => handleRemoveQueueItem(item.id)}
                        aria-label="Remove from queue"
                        className="text-muted hover:text-charcoal"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {item.status === 'error' ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] text-danger">
                        {item.error}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRetryItem(item)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md bg-danger-bg px-2 py-0.5 text-[10px] font-semibold text-danger hover:bg-danger hover:text-white"
                      >
                        <RefreshCw className="h-2.5 w-2.5" />
                        Retry
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-ivory-dark">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all duration-200',
                            item.status === 'done' ? 'bg-success' : 'bg-gold'
                          )}
                          style={{ width: `${item.progress}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-muted">
                        {formatSize(item.file.size)} ·{' '}
                        {item.status === 'done'
                          ? 'Uploaded & queued for AI'
                          : item.status === 'uploading'
                            ? `${item.progress}%`
                            : 'Waiting in queue'}
                      </p>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Masonry Event Gallery */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-charcoal">
              Event Gallery
            </h2>
            <p className="text-xs text-muted">
              Click any image for full-screen lightbox · Select multiple for bulk delete.
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            leftIcon={RefreshCw}
            onClick={() => fetchGallery(selectedEventId, pagination.page)}
          >
            Refresh Gallery
          </Button>
        </div>

        {loadingGallery ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            <Skeleton className="aspect-[4/5] rounded-2xl" />
            <Skeleton className="aspect-[4/3] rounded-2xl" />
            <Skeleton className="aspect-[4/5] rounded-2xl" />
            <Skeleton className="aspect-square rounded-2xl" />
          </div>
        ) : (
          <PhotoGallery
            photos={galleryPhotos}
            onDeletePhoto={handleDeletePhoto}
            onBulkDelete={handleBulkDelete}
            emptyFallback={
              <EmptyState
                compact
                icon={Images}
                title="No photos in this gallery yet"
                description="Drop images above to see them appear instantly in the lazy-loaded masonry gallery."
              />
            }
          />
        )}

        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border pt-4 text-xs text-muted">
            <span>
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} photos)
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={pagination.page <= 1}
                onClick={() => fetchGallery(selectedEventId, pagination.page - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => fetchGallery(selectedEventId, pagination.page + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </section>
    </PageTransition>
  );
}

export default UploadPhotos;
