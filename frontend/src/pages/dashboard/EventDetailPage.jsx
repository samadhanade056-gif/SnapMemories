import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Calendar,
  Camera,
  Heart,
  Images,
  MapPin,
  QrCode,
  Settings,
  Trash2,
  UploadCloud,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/services/api';
import { PageTransition } from '@/components/common/PageTransition';
import { ErrorState } from '@/components/common/ErrorState';
import { EVENT_STATUS_META, formatEventDate } from '@/components/events/EventCard';
import { EventFormWizard } from '@/components/events/EventFormWizard';
import { PhotoGallery } from '@/components/photos/PhotoGallery';
import { QrSharingTab } from '@/components/events/QrSharingTab';
import { UploadTokensPanel } from '@/components/events/UploadTokensPanel';
import { CameraSetupWizard } from '@/components/events/CameraSetupWizard';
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

const TABS = [
  { id: 'photos', label: 'Photos', icon: Images },
  { id: 'guests', label: 'Guests', icon: Users },
  { id: 'selections', label: 'Selections', icon: Heart },
  { id: 'qr', label: 'QR & Sharing', icon: QrCode },
  { id: 'camera', label: 'Camera Setup', icon: Camera },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function EventDetailPage() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = TABS.some((t) => t.id === searchParams.get('tab'))
    ? searchParams.get('tab')
    : 'photos';

  const [activeTab, setActiveTab] = useState(initialTab);
  const [event, setEvent] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchEvent = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/events/${eventId}`, { skipErrorToast: true });
      setEvent(data.event);
      setPhotos(data.photos || []);
    } catch (err) {
      setError(err.friendlyMessage || 'Could not load this wedding event.');
    } finally {
      setIsLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    fetchEvent();
  }, [fetchEvent]);

  const changeTab = (tabId) => {
    setActiveTab(tabId);
    setSearchParams(tabId === 'photos' ? {} : { tab: tabId }, { replace: true });
  };

  const handleDeletePhoto = async (photoId) => {
    try {
      await api.delete(`/photos/${photoId}`, { skipErrorToast: true });
      setPhotos((prev) => prev.filter((p) => p.id !== photoId));
      setEvent((prev) =>
        prev ? { ...prev, totalPhotos: Math.max(0, (prev.totalPhotos || 1) - 1) } : prev
      );
      toast.success('Photo deleted.');
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not delete photo.');
    }
  };

  const handleBulkDeletePhotos = async (photoIds) => {
    try {
      const { data } = await api.post(
        '/photos/bulk-delete',
        { photoIds },
        { skipErrorToast: true }
      );
      const removed = new Set(data.deletedIds || photoIds);
      setPhotos((prev) => prev.filter((p) => !removed.has(p.id)));
      setEvent((prev) =>
        prev
          ? {
              ...prev,
              totalPhotos: Math.max(0, (prev.totalPhotos || 0) - (data.deletedCount || photoIds.length)),
            }
          : prev
      );
      toast.success(`Deleted ${data.deletedCount || photoIds.length} photos.`);
    } catch (err) {
      toast.error(err.friendlyMessage || 'Bulk delete failed.');
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await api.delete(`/events/${event.id}`, { skipErrorToast: true });
      toast.success('Event deleted permanently.');
      navigate('/dashboard/events', { replace: true });
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not delete event.');
    } finally {
      setIsDeleting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-52 w-full rounded-2xl" />
        <Skeleton className="h-12 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (error || !event) {
    return (
      <ErrorState
        title="Event unavailable"
        description={error || 'This event could not be found.'}
        onRetry={fetchEvent}
        secondaryAction={
          <Link to="/dashboard/events">
            <Button variant="outline" size="sm">
              Back to My Events
            </Button>
          </Link>
        }
      />
    );
  }

  const statusMeta = EVENT_STATUS_META[event.status] || EVENT_STATUS_META.draft;
  const selectedPhotos = photos.filter((p) => p.isSelected);

  return (
    <PageTransition className="space-y-6">
      {/* Breadcrumb */}
      <Link
        to="/dashboard/events"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-charcoal"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to My Events
      </Link>

      {/* Hero Cover Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-border bg-charcoal shadow-card">
        {event.coverImage ? (
          <img
            src={event.coverImage}
            alt={event.eventName}
            className="h-56 w-full object-cover opacity-70 sm:h-64"
          />
        ) : (
          <div className="h-56 w-full bg-gradient-to-br from-charcoal via-[#322b26] to-[#594726] sm:h-64" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-charcoal/92 via-charcoal/45 to-charcoal/20" />

        <div className="absolute inset-x-0 bottom-0 flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-end sm:p-8">
          <div className="space-y-2 text-ivory">
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge variant={statusMeta.variant} dot={statusMeta.dot}>
                {statusMeta.label}
              </Badge>
              <span className="text-xs text-ivory/80">
                {event.totalPhotos.toLocaleString()} photos
              </span>
            </div>
            <h1 className="font-serif text-3xl font-semibold sm:text-4xl">
              {event.eventName}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ivory/80">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-gold-light" />
                {formatEventDate(event.eventDate)}
              </span>
              {event.location && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-gold-light" />
                  {event.location}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link to={`/dashboard/events/${event.id}/upload`}>
              <Button size="sm" leftIcon={UploadCloud}>
                Upload Photos
              </Button>
            </Link>
            <Button
              variant="outline"
              size="sm"
              leftIcon={QrCode}
              onClick={() => changeTab('qr')}
              className="border-ivory/35 bg-white/10 text-ivory backdrop-blur-md hover:border-ivory hover:bg-white/20"
            >
              QR Card
            </Button>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Event detail sections"
        className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-border bg-cream p-1.5"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => changeTab(tab.id)}
              className={cn(
                'relative inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors sm:text-sm',
                active ? 'text-ivory' : 'text-muted hover:text-charcoal'
              )}
            >
              {active && (
                <motion.span
                  layoutId="eventDetailTab"
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute inset-0 rounded-xl bg-charcoal shadow-soft"
                />
              )}
              <Icon className="relative z-10 h-4 w-4" />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'photos' && (
        <PhotoGallery
          photos={photos}
          onDeletePhoto={handleDeletePhoto}
          onBulkDelete={handleBulkDeletePhotos}
          emptyFallback={
            <EmptyState
              icon={UploadCloud}
              title="No wedding photos uploaded yet"
              description="Upload ceremony highlights to start automatic AI face detection and populate this event gallery."
              actionLabel="Upload Photos"
              actionIcon={UploadCloud}
              onAction={() => navigate(`/dashboard/events/${event.id}/upload`)}
            />
          }
        />
      )}

      {activeTab === 'guests' && (
        <div className="grid gap-6 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Guest Access Policy</CardTitle>
              <CardDescription>Live privacy settings applied on QR scan.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted">Private Album (Only You)</span>
                <Badge variant={event.settings?.privateOnlyYou !== false ? 'gold' : 'outline'} size="sm">
                  {event.settings?.privateOnlyYou !== false ? 'Private' : 'Public Gallery'}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">AI Face Search</span>
                <Badge variant={event.settings?.faceSearchEnabled ? 'success' : 'outline'} size="sm">
                  {event.settings?.faceSearchEnabled ? 'Enabled' : 'Disabled'}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">HD Downloads</span>
                <Badge variant={event.settings?.allowDownload ? 'success' : 'outline'} size="sm">
                  {event.settings?.allowDownload ? 'Allowed' : 'View only'}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Require Guest Name</span>
                <Badge variant={event.settings?.requireGuestName ? 'gold' : 'outline'} size="sm">
                  {event.settings?.requireGuestName ? 'Required' : 'Anonymous'}
                </Badge>
              </div>
            </CardContent>
          </Card>

          <div className="md:col-span-2">
            <EmptyState
              compact
              icon={Users}
              title={`${event.clientCount || 0} guests connected`}
              description="Guest activity, selfie search logs, and optional guest names will appear here once guests scan the QR code."
            />
          </div>
        </div>
      )}

      {activeTab === 'selections' && (
        selectedPhotos.length === 0 ? (
          <EmptyState
            icon={Heart}
            title="No client selections yet"
            description="When the couple or guests favorite photos in the gallery, their curated shortlist will appear here for album proofing."
          />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {selectedPhotos.map((photo) => (
              <Card key={photo.id} padding="none" className="overflow-hidden">
                <img
                  src={photo.thumbnailUrl || photo.url}
                  alt="Selected favorite"
                  className="aspect-[4/5] w-full object-cover"
                />
              </Card>
            ))}
          </div>
        )
      )}

      {activeTab === 'qr' && (
        <div className="space-y-6">
          <QrSharingTab
            event={event}
            onEventUpdated={(updated) => setEvent(updated)}
          />
          <UploadTokensPanel eventId={event.id} />
        </div>
      )}

      {activeTab === 'camera' && (
        <CameraSetupWizard eventId={event.id} />
      )}

      {activeTab === 'settings' && (
        <div className="space-y-6">
          <Card variant="white" padding="lg">
            <CardHeader className="px-0 pt-0">
              <CardTitle>Event Settings</CardTitle>
              <CardDescription>
                Update event details, cover photo, or guest privacy rules.
              </CardDescription>
            </CardHeader>
            <EventFormWizard
              initialEvent={event}
              submitLabel="Save Settings"
              onSuccess={(updated) => setEvent(updated)}
            />
          </Card>

          <Card className="border-danger/30 bg-danger-bg/50">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h3 className="font-serif text-lg font-semibold text-danger">
                  Danger Zone
                </h3>
                <p className="text-xs text-muted">
                  Permanently delete this event, revoke its QR token, and remove all photo records.
                </p>
              </div>
              <Button variant="danger" size="sm" leftIcon={Trash2} onClick={() => setDeleteOpen(true)}>
                Delete Event
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={deleteOpen}
        onClose={() => !isDeleting && setDeleteOpen(false)}
        title="Delete Event Permanently?"
        description="This action cannot be undone."
        size="sm"
        footer={
          <>
            <Button variant="ghost" size="sm" disabled={isDeleting} onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={isDeleting}
              loadingText="Deleting…"
              onClick={handleDelete}
            >
              Delete Forever
            </Button>
          </>
        }
      >
        <p className="text-sm text-charcoal/85">
          All metadata, guest access tokens, and photo references for{' '}
          <strong>{event.eventName}</strong> will be permanently erased.
        </p>
      </Modal>
    </PageTransition>
  );
}

export default EventDetailPage;
