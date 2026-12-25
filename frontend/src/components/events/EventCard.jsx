import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Archive,
  Calendar,
  Copy,
  Edit3,
  Images,
  MapPin,
  MoreVertical,
  QrCode,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Badge, Card } from '@/components/ui';
import { cn } from '@/lib/cn';

export const EVENT_STATUS_META = {
  live: { label: 'Live', variant: 'success', dot: true },
  processing: { label: 'Processing', variant: 'warning', dot: true },
  draft: { label: 'Draft', variant: 'outline', dot: false },
  archived: { label: 'Archived', variant: 'default', dot: false },
};

export function formatEventDate(value) {
  if (!value) return 'Date TBD';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date TBD';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function EventCard({
  event,
  onEdit,
  onDuplicate,
  onToggleArchive,
  onDelete,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleOutsideClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  const statusMeta = EVENT_STATUS_META[event.status] || EVENT_STATUS_META.draft;
  const isArchived = event.status === 'archived';
  const photoCount = event.totalPhotos ?? event.photoCount ?? 0;

  return (
    <Card
      padding="none"
      hoverable
      className="group relative flex h-full flex-col overflow-visible"
    >
      {/* Cover Image */}
      <Link
        to={`/dashboard/events/${event.id}`}
        className="relative block aspect-[16/10] w-full overflow-hidden rounded-t-2xl bg-gradient-to-br from-blush via-[#f6ece6] to-[#e9d7b9]"
      >
        {event.coverImage ? (
          <img
            src={event.coverImage}
            alt={event.eventName}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center">
            <Sparkles className="h-7 w-7 text-gold/80" strokeWidth={1.5} />
            <p className="mt-2 font-serif text-xl italic text-charcoal/80">
              {event.eventName}
            </p>
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-charcoal/35 via-transparent to-charcoal/15 opacity-70 transition-opacity group-hover:opacity-90" />

        {/* Status Badge */}
        <div className="absolute left-3.5 top-3.5">
          <Badge variant={statusMeta.variant} size="sm" dot={statusMeta.dot}>
            {statusMeta.label}
          </Badge>
        </div>

        {/* Photo count pill */}
        <div className="absolute bottom-3 left-3.5 inline-flex items-center gap-1.5 rounded-full bg-charcoal/70 px-2.5 py-1 text-[11px] font-medium text-ivory backdrop-blur-sm">
          <Images className="h-3.5 w-3.5 text-gold-light" />
          <span>{photoCount.toLocaleString()} photos</span>
        </div>
      </Link>

      {/* Card Menu Trigger (outside link to avoid nested interaction) */}
      <div ref={menuRef} className="absolute right-3 top-3 z-20">
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setMenuOpen((prev) => !prev);
          }}
          aria-label={`Actions for ${event.eventName}`}
          aria-expanded={menuOpen}
          className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-cream/90 text-charcoal shadow-soft backdrop-blur-sm transition-colors hover:bg-white hover:text-gold"
        >
          <MoreVertical className="h-4 w-4" />
        </button>

        <AnimatePresence>
          {menuOpen && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.97 }}
              transition={{ duration: 0.16 }}
              role="menu"
              className="absolute right-0 mt-1.5 w-44 overflow-hidden rounded-xl border border-border bg-cream py-1 shadow-elevated"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onEdit?.(event);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-charcoal transition-colors hover:bg-ivory-dark"
              >
                <Edit3 className="h-3.5 w-3.5 text-muted" />
                Edit event
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onDuplicate?.(event);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-charcoal transition-colors hover:bg-ivory-dark"
              >
                <Copy className="h-3.5 w-3.5 text-muted" />
                Duplicate
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onToggleArchive?.(event);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-charcoal transition-colors hover:bg-ivory-dark"
              >
                {isArchived ? (
                  <>
                    <RotateCcw className="h-3.5 w-3.5 text-muted" />
                    Restore to draft
                  </>
                ) : (
                  <>
                    <Archive className="h-3.5 w-3.5 text-muted" />
                    Archive
                  </>
                )}
              </button>

              <div className="my-1 border-t border-border/80" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onDelete?.(event);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-danger transition-colors hover:bg-danger-bg"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Content Body */}
      <div className="flex flex-1 flex-col justify-between gap-4 p-5">
        <div className="space-y-1.5">
          <Link
            to={`/dashboard/events/${event.id}`}
            className="block truncate font-serif text-xl font-semibold text-charcoal transition-colors hover:text-gold"
          >
            {event.eventName}
          </Link>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 shrink-0" />
              {formatEventDate(event.eventDate)}
            </span>
            {event.location && (
              <span className="inline-flex min-w-0 items-center gap-1 truncate">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{event.location}</span>
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-border/75 pt-3.5">
          <span
            className={cn(
              'text-[11px] font-medium',
              event.settings?.faceSearchEnabled ? 'text-success' : 'text-muted'
            )}
          >
            {event.settings?.faceSearchEnabled ? '● AI Face Search On' : '○ Face Search Off'}
          </span>

          <div className="flex items-center gap-1.5">
            <Link
              to={`/dashboard/events/${event.id}?tab=qr`}
              className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[11px] font-medium text-charcoal transition-colors hover:border-gold hover:text-gold"
            >
              <QrCode className="h-3 w-3" />
              QR
            </Link>
            <Link
              to={`/dashboard/events/${event.id}`}
              className="rounded-lg bg-charcoal px-2.5 py-1 text-[11px] font-medium text-ivory transition-colors hover:bg-gold hover:text-white"
            >
              Manage
            </Link>
          </div>
        </div>
      </div>
    </Card>
  );
}

export default EventCard;
