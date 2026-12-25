import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  Images,
  Plus,
  Search,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/services/api';
import { PageTransition } from '@/components/common/PageTransition';
import { ErrorState } from '@/components/common/ErrorState';
import { EventCard } from '@/components/events/EventCard';
import { EventFormWizard } from '@/components/events/EventFormWizard';
import {
  Button,
  EmptyState,
  Modal,
  PhotoCardSkeleton,
} from '@/components/ui';
import { cn } from '@/lib/cn';

const STATUS_TABS = [
  { key: 'all', label: 'All Events' },
  { key: 'live', label: 'Live' },
  { key: 'draft', label: 'Drafts' },
  { key: 'processing', label: 'Processing' },
  { key: 'archived', label: 'Archived' },
];

export function EventsListPage() {
  const [events, setEvents] = useState([]);
  const [counts, setCounts] = useState({
    all: 0,
    live: 0,
    draft: 0,
    processing: 0,
    archived: 0,
  });
  const [pagination, setPagination] = useState({
    page: 1,
    totalPages: 1,
    total: 0,
    hasNextPage: false,
    hasPrevPage: false,
  });

  const [statusFilter, setStatusFilter] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  // Modal states
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [deletingEvent, setDeletingEvent] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchEvents = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const { data } = await api.get('/events', {
        params: {
          page,
          limit: 9,
          status: statusFilter,
          search: searchQuery,
        },
        skipErrorToast: true,
      });
      setEvents(data.events || []);
      setPagination(data.pagination);
      if (data.counts) setCounts(data.counts);
    } catch (err) {
      setError(err.friendlyMessage || 'Could not load your wedding events.');
    } finally {
      setIsLoading(false);
    }
  }, [page, statusFilter, searchQuery]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  const handleDuplicate = async (event) => {
    try {
      await api.post(`/events/${event.id}/duplicate`, {}, { skipErrorToast: true });
      toast.success(`Duplicated "${event.eventName}" as a draft.`);
      fetchEvents();
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not duplicate event.');
    }
  };

  const handleToggleArchive = async (event) => {
    const nextStatus = event.status === 'archived' ? 'draft' : 'archived';
    try {
      await api.put(
        `/events/${event.id}`,
        { status: nextStatus },
        { skipErrorToast: true }
      );
      toast.success(
        nextStatus === 'archived'
          ? `"${event.eventName}" archived.`
          : `"${event.eventName}" restored to draft.`
      );
      fetchEvents();
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not update event status.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingEvent) return;
    setIsDeleting(true);
    try {
      await api.delete(`/events/${deletingEvent.id}`, { skipErrorToast: true });
      toast.success(`Deleted "${deletingEvent.eventName}".`);
      setDeletingEvent(null);
      fetchEvents();
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not delete event.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <PageTransition className="space-y-7">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">
            Event Management
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-semibold text-charcoal sm:text-4xl">
            My Events
          </h1>
          <p className="mt-1 text-sm text-muted">
            Organize wedding galleries, cover imagery, QR codes, and guest privacy settings.
          </p>
        </div>

        <Button leftIcon={Plus} onClick={() => setCreateModalOpen(true)}>
          Create Event
        </Button>
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div
          role="tablist"
          aria-label="Filter events by status"
          className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-border bg-cream p-1.5"
        >
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setStatusFilter(tab.key);
                  setPage(1);
                }}
                className={cn(
                  'relative inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors',
                  active ? 'text-ivory' : 'text-muted hover:text-charcoal'
                )}
              >
                {active && (
                  <motion.span
                    layoutId="eventsActiveTab"
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-0 rounded-xl bg-charcoal shadow-soft"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
                <span
                  className={cn(
                    'relative z-10 rounded-full px-1.5 py-0.5 text-[10px]',
                    active ? 'bg-white/20 text-ivory' : 'bg-ivory-dark text-muted'
                  )}
                >
                  {counts[tab.key] ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-80">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by event name or venue…"
            className="h-11 w-full rounded-xl border border-border bg-cream pl-10 pr-4 text-sm text-charcoal placeholder:text-muted-light transition-colors focus:border-gold focus:bg-white focus:outline-none focus:ring-3 focus:ring-gold/15"
          />
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <PhotoCardSkeleton />
          <PhotoCardSkeleton />
          <PhotoCardSkeleton />
        </div>
      ) : error ? (
        <ErrorState
          title="Could not load events"
          description={error}
          onRetry={fetchEvents}
        />
      ) : events.length === 0 ? (
        <EmptyState
          icon={searchQuery || statusFilter !== 'all' ? Images : FolderPlus}
          title={
            searchQuery || statusFilter !== 'all'
              ? 'No matching events found'
              : 'Create your first wedding event'
          }
          description={
            searchQuery || statusFilter !== 'all'
              ? 'Try adjusting your search query or switching to a different status tab.'
              : 'Launch an editorial gallery with a unique unguessable QR token and AI face search in under a minute.'
          }
          actionLabel={
            searchQuery || statusFilter !== 'all' ? 'Clear Filters' : 'Create Event'
          }
          onAction={() => {
            if (searchQuery || statusFilter !== 'all') {
              setSearchInput('');
              setStatusFilter('all');
              setPage(1);
            } else {
              setCreateModalOpen(true);
            }
          }}
        />
      ) : (
        <>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                onEdit={(ev) => setEditingEvent(ev)}
                onDuplicate={handleDuplicate}
                onToggleArchive={handleToggleArchive}
                onDelete={(ev) => setDeletingEvent(ev)}
              />
            ))}
          </div>

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-border/80 pt-5 text-xs text-muted">
              <span>
                Page <strong className="text-charcoal">{pagination.page}</strong> of{' '}
                <strong className="text-charcoal">{pagination.totalPages}</strong> ({pagination.total} total)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={ChevronLeft}
                  disabled={!pagination.hasPrevPage}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  rightIcon={ChevronRight}
                  disabled={!pagination.hasNextPage}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Create Event Multi-Step Modal */}
      <Modal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Create Wedding Event"
        description="Complete three quick steps to launch your private gallery."
        size="lg"
      >
        <EventFormWizard
          onCancel={() => setCreateModalOpen(false)}
          onSuccess={() => {
            setCreateModalOpen(false);
            setPage(1);
            fetchEvents();
          }}
        />
      </Modal>

      {/* Edit Event Multi-Step Modal */}
      <Modal
        isOpen={Boolean(editingEvent)}
        onClose={() => setEditingEvent(null)}
        title="Edit Wedding Event"
        description="Update details, cover imagery, or guest privacy settings."
        size="lg"
      >
        {editingEvent && (
          <EventFormWizard
            initialEvent={editingEvent}
            onCancel={() => setEditingEvent(null)}
            onSuccess={() => {
              setEditingEvent(null);
              fetchEvents();
            }}
          />
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deletingEvent)}
        onClose={() => !isDeleting && setDeletingEvent(null)}
        title="Delete Event?"
        description="This permanently removes the event and all associated photo records."
        size="sm"
        footer={
          <>
            <Button
              variant="ghost"
              size="sm"
              disabled={isDeleting}
              onClick={() => setDeletingEvent(null)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={isDeleting}
              loadingText="Deleting…"
              onClick={handleConfirmDelete}
            >
              Delete Permanently
            </Button>
          </>
        }
      >
        <p className="text-sm text-charcoal/85">
          Are you sure you want to delete{' '}
          <strong className="font-semibold">{deletingEvent?.eventName}</strong>? Its
          QR access token will stop working immediately.
        </p>
      </Modal>
    </PageTransition>
  );
}

export default EventsListPage;
