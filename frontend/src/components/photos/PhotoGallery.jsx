import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ScanFace,
  Trash2,
  X,
} from 'lucide-react';
import { Badge, Button, Modal } from '@/components/ui';
import { cn } from '@/lib/cn';

function formatBytes(bytes = 0) {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const aiStatusMeta = {
  completed: { label: 'Indexed', variant: 'success' },
  processing: { label: 'Scanning', variant: 'warning' },
  failed: { label: 'AI Error', variant: 'danger' },
  pending: { label: 'AI Queued', variant: 'gold' },
};

export function PhotoGallery({
  photos = [],
  onDeletePhoto,
  onBulkDelete,
  selectable = true,
  emptyFallback = null,
}) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Drop stale selections whenever photos array changes
  useEffect(() => {
    const valid = new Set(photos.map((p) => p.id));
    setSelectedIds((prev) => prev.filter((id) => valid.has(id)));
  }, [photos]);

  // Keyboard navigation for full-screen lightbox
  useEffect(() => {
    if (lightboxIndex === null) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (event) => {
      if (event.key === 'Escape') {
        setLightboxIndex(null);
      } else if (event.key === 'ArrowRight') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % photos.length
        );
      } else if (event.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + photos.length) % photos.length
        );
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [lightboxIndex, photos.length]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAll = () => setSelectedIds(photos.map((p) => p.id));
  const clearSelection = () => setSelectedIds([]);

  const handleConfirmBulkDelete = async () => {
    if (!onBulkDelete || selectedIds.length === 0) return;
    setIsDeleting(true);
    try {
      await onBulkDelete(selectedIds);
      setSelectedIds([]);
      setBulkModalOpen(false);
    } finally {
      setIsDeleting(false);
    }
  };

  const activePhoto =
    lightboxIndex !== null && photos[lightboxIndex] ? photos[lightboxIndex] : null;

  if (photos.length === 0) {
    return emptyFallback;
  }

  return (
    <div className="space-y-4">
      {/* Multi-select Toolbar */}
      {selectable && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-cream px-4 py-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-medium text-charcoal">
              {photos.length} photo{photos.length === 1 ? '' : 's'}
            </span>
            {selectedIds.length > 0 && (
              <Badge variant="gold" size="sm">
                {selectedIds.length} selected
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedIds.length < photos.length ? (
              <Button variant="ghost" size="sm" onClick={selectAll}>
                Select All
              </Button>
            ) : (
              <Button variant="ghost" size="sm" onClick={clearSelection}>
                Clear
              </Button>
            )}

            {selectedIds.length > 0 && (
              <>
                <Button variant="outline" size="sm" onClick={clearSelection}>
                  Deselect
                </Button>
                {onBulkDelete && (
                  <Button
                    variant="danger"
                    size="sm"
                    leftIcon={Trash2}
                    onClick={() => setBulkModalOpen(true)}
                  >
                    Delete ({selectedIds.length})
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Masonry Photo Grid (CSS columns for natural aspect ratios) */}
      <div className="columns-2 gap-4 space-y-4 sm:columns-3 lg:columns-4">
        {photos.map((photo, index) => {
          const isSelected = selectedIds.includes(photo.id);
          const aiMeta = aiStatusMeta[photo.aiStatus] || aiStatusMeta.pending;

          return (
            <div
              key={photo.id}
              className={cn(
                'group relative break-inside-avoid overflow-hidden rounded-2xl border bg-cream shadow-soft transition-all duration-200',
                isSelected
                  ? 'border-gold ring-3 ring-gold/25'
                  : 'border-border hover:border-border-strong hover:shadow-card'
              )}
            >
              <button
                type="button"
                onClick={() => setLightboxIndex(index)}
                className="block w-full focus:outline-none"
                aria-label={`Open photo ${photo.originalName || index + 1}`}
              >
                <img
                  src={photo.thumbnailUrl || photo.imageUrl || photo.url}
                  alt={photo.originalName || `Wedding photo ${index + 1}`}
                  loading="lazy"
                  className="block w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </button>

              {/* Top Overlay Controls */}
              <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-2.5 bg-gradient-to-b from-charcoal/45 to-transparent opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
                {selectable ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSelect(photo.id);
                    }}
                    aria-label={isSelected ? 'Deselect photo' : 'Select photo'}
                    className={cn(
                      'pointer-events-auto flex h-7 w-7 items-center justify-center rounded-lg border transition-all',
                      isSelected
                        ? 'border-gold bg-gold text-white shadow-gold'
                        : 'border-white/70 bg-charcoal/40 text-white backdrop-blur-xs hover:bg-charcoal/70'
                    )}
                  >
                    {isSelected && <Check className="h-4 w-4" strokeWidth={3} />}
                  </button>
                ) : (
                  <span />
                )}

                {onDeletePhoto && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeletePhoto(photo.id);
                    }}
                    aria-label="Delete photo"
                    className="pointer-events-auto flex h-7 w-7 items-center justify-center rounded-lg bg-charcoal/55 text-ivory backdrop-blur-xs transition-colors hover:bg-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Keep checkbox visible when item is selected even on desktop hover-off */}
              {selectable && isSelected && (
                <button
                  type="button"
                  onClick={() => toggleSelect(photo.id)}
                  aria-label="Deselect photo"
                  className="absolute left-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-lg border border-gold bg-gold text-white shadow-gold"
                >
                  <Check className="h-4 w-4" strokeWidth={3} />
                </button>
              )}

              {/* Bottom Status Pill */}
              <div className="flex items-center justify-between gap-2 px-3 py-2 text-[11px]">
                <Badge variant={aiMeta.variant} size="sm">
                  {aiMeta.label}
                </Badge>
                <span className="inline-flex items-center gap-1 text-muted">
                  <ScanFace className="h-3 w-3" />
                  {photo.totalFaces ?? photo.faceCount ?? 0}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Full-Screen Keyboard Lightbox */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {activePhoto && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="fixed inset-0 z-50 flex flex-col bg-[#141110]/96 backdrop-blur-md"
                role="dialog"
                aria-modal="true"
                aria-label="Photo lightbox"
              >
                {/* Top Bar */}
                <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3 text-ivory sm:px-6">
                  <div className="min-w-0">
                    <p className="truncate font-serif text-base font-medium">
                      {activePhoto.originalName || `Photo ${lightboxIndex + 1}`}
                    </p>
                    <p className="text-xs text-ivory/60">
                      {lightboxIndex + 1} / {photos.length} ·{' '}
                      {formatBytes(activePhoto.size || activePhoto.sizeBytes)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <a
                      href={activePhoto.imageUrl || activePhoto.url}
                      download={activePhoto.originalName || 'wedding-photo.jpg'}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-medium text-ivory transition-colors hover:bg-white/20"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Download</span>
                    </a>
                    {onDeletePhoto && (
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeletePhoto(activePhoto.id);
                          setLightboxIndex(null);
                        }}
                        aria-label="Delete photo"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-ivory transition-colors hover:bg-danger"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(null)}
                      aria-label="Close lightbox"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-ivory transition-colors hover:bg-white/25"
                    >
                      <X className="h-4.5 w-4.5" />
                    </button>
                  </div>
                </div>

                {/* Image Viewport */}
                <div className="relative flex flex-1 items-center justify-center overflow-hidden p-4 sm:p-10">
                  {photos.length > 1 && (
                    <button
                      type="button"
                      aria-label="Previous photo"
                      onClick={() =>
                        setLightboxIndex((prev) => (prev - 1 + photos.length) % photos.length)
                      }
                      className="absolute left-3 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-charcoal/70 text-ivory backdrop-blur-sm transition-colors hover:border-gold hover:text-gold-light sm:left-6"
                    >
                      <ChevronLeft className="h-6 w-6" />
                    </button>
                  )}

                  <motion.img
                    key={activePhoto.id}
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.22 }}
                    src={activePhoto.imageUrl || activePhoto.url}
                    alt={activePhoto.originalName || 'Wedding photo'}
                    className="max-h-full max-w-full rounded-xl object-contain shadow-2xl"
                  />

                  {photos.length > 1 && (
                    <button
                      type="button"
                      aria-label="Next photo"
                      onClick={() =>
                        setLightboxIndex((prev) => (prev + 1) % photos.length)
                      }
                      className="absolute right-3 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-charcoal/70 text-ivory backdrop-blur-sm transition-colors hover:border-gold hover:text-gold-light sm:right-6"
                    >
                      <ChevronRight className="h-6 w-6" />
                    </button>
                  )}
                </div>

                <p className="pb-3 text-center text-[11px] text-ivory/45">
                  Use ← / → arrow keys to navigate · Press Esc to close
                </p>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Bulk Delete Confirm Modal */}
      <Modal
        isOpen={bulkModalOpen}
        onClose={() => !isDeleting && setBulkModalOpen(false)}
        title={`Delete ${selectedIds.length} Selected Photo${selectedIds.length === 1 ? '' : 's'}?`}
        description="These photos will be permanently deleted from storage and this gallery."
        size="sm"
        footer={
          <>
            <Button
              variant="ghost"
              size="sm"
              disabled={isDeleting}
              onClick={() => setBulkModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={isDeleting}
              loadingText="Deleting…"
              onClick={handleConfirmBulkDelete}
            >
              Delete Selected
            </Button>
          </>
        }
      >
        <p className="text-sm text-charcoal/85">
          This action removes the selected files and updates event photo counts immediately.
        </p>
      </Modal>
    </div>
  );
}

export default PhotoGallery;
