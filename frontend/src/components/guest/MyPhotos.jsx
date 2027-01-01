import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Flag,
  Heart,
  Images,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/services/api';
import { Badge, Button, Card, EmptyState, Modal } from '@/components/ui';
import { cn } from '@/lib/cn';

export function MyPhotos({
  qrToken,
  results = [],
  allowDownload = true,
  privateOnlyYou = false,
  deletionToken = '',
  favoriteIds = [],
  onToggleFavorite,
  onTryAgain,
  onDataDeleted,
}) {
  const [hiddenIds, setHiddenIds] = useState([]);
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [isDeletingData, setIsDeletingData] = useState(false);

const MIN_MATCH_PERCENT = 75;

  const getMatchPercent = (photo) =>
    typeof photo.matchPercent === 'number'
      ? photo.matchPercent
      : typeof photo.similarityScore === 'number'
        ? Math.min(99, Math.round(photo.similarityScore * 100))
        : 0;

  const visiblePhotos = results.filter(
    (p) => !hiddenIds.includes(p.id) && getMatchPercent(p) >= MIN_MATCH_PERCENT
  );
  const activePhoto = lightboxIndex !== null ? visiblePhotos[lightboxIndex] : null;

  useEffect(() => {
    if (lightboxIndex === null) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e) => {
      if (e.key === 'Escape') setLightboxIndex(null);
      if (e.key === 'ArrowRight') {
        setLightboxIndex((i) => (i + 1) % visiblePhotos.length);
      }
      if (e.key === 'ArrowLeft') {
        setLightboxIndex((i) => (i - 1 + visiblePhotos.length) % visiblePhotos.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [lightboxIndex, visiblePhotos.length]);

  const handleReportNotMe = async (photoId) => {
    setHiddenIds((prev) => [...prev, photoId]);
    if (lightboxIndex !== null) setLightboxIndex(null);

    if (deletionToken) {
      api
        .post(
          '/ai/report-mismatch',
          { deletionToken, photoId },
          { skipErrorToast: true, skipAuthRedirect: true }
        )
        .catch(() => {});
    }
    toast.success("Got it — we've removed that photo from your matches.");
  };

  const handleDeleteFaceData = async () => {
    setIsDeletingData(true);
    try {
      if (deletionToken) {
        await api.delete(`/ai/face-data/${deletionToken}`, {
          skipErrorToast: true,
          skipAuthRedirect: true,
        });
      }
      setDeleteModalOpen(false);
      toast.success('Your face data and search session have been deleted.');
      onDataDeleted?.();
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not delete face data.');
    } finally {
      setIsDeletingData(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <Card variant="white" padding="lg" className="text-center space-y-3">
        <div className="mx-auto flex w-fit items-center gap-1.5 rounded-full bg-gold-subtle px-3 py-1 text-xs font-semibold text-[#8a6d10]">
          <ShieldCheck className="h-3.5 w-3.5 text-gold" />
          Selfie not saved · Sorted by match confidence
        </div>

        <h2 className="font-serif text-3xl font-semibold text-charcoal sm:text-4xl">
          {visiblePhotos.length === 1
            ? 'We found 1 photo of you'
            : `We found ${visiblePhotos.length} photos of you`}
        </h2>

        <p className="mx-auto max-w-md text-xs leading-relaxed text-muted sm:text-sm">
          Tap any frame to view full-screen, report a mismatch with &ldquo;Not me&rdquo;, or
          download keepsakes.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <Button variant="outline" size="sm" leftIcon={RefreshCw} onClick={onTryAgain}>
            New Selfie
          </Button>
          {!privateOnlyYou && (
            <Link to={`/g/${qrToken}`}>
              <Button variant="ghost" size="sm" leftIcon={Images}>
                Browse all photos instead
              </Button>
            </Link>
          )}
        </div>
      </Card>

      {/* Results Masonry or Friendly Zero-Match State */}
      {visiblePhotos.length === 0 ? (
        <EmptyState
          icon={Images}
          title="No matching photos found yet"
          description={
            privateOnlyYou
              ? 'This private album only shows photos you appear in (75%+ match). Try a brighter, straight-on solo selfie.'
              : 'Try a brighter, straight-on solo selfie — or browse all wedding photos while the photographer finishes uploading.'
          }
          actionLabel="Try Another Selfie"
          onAction={onTryAgain}
          compact
        >
          {!privateOnlyYou && (
            <Link to={`/g/${qrToken}`}>
              <Button variant="outline" size="sm" leftIcon={Images}>
                Browse all photos instead
              </Button>
            </Link>
          )}
        </EmptyState>
      ) : (
        <div className="columns-2 gap-3 space-y-3 sm:columns-3 sm:gap-4 sm:space-y-4">
          {visiblePhotos.map((photo, index) => {
            const isFav = favoriteIds.includes(photo.id);
            const matchPct = getMatchPercent(photo);

            return (
              <div
                key={photo.id}
                className="group relative break-inside-avoid overflow-hidden rounded-2xl border border-border bg-cream shadow-soft"
              >
                <button
                  type="button"
                  onClick={() => setLightboxIndex(index)}
                  className="block w-full focus:outline-none"
                >
                  <img
                    src={photo.thumbnailUrl || photo.imageUrl}
                    alt={`Matched photo ${index + 1}`}
                    loading="lazy"
                    className="block w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </button>

                {/* Match Confidence Badge */}
                <div className="absolute left-2.5 top-2.5">
                  <Badge variant="gold" size="sm" className="bg-charcoal/80 text-gold-light border-gold/40 backdrop-blur-sm">
                    {matchPct}% match
                  </Badge>
                </div>

                {/* Heart & Download */}
                <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
                  {onToggleFavorite && (
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(photo.id)}
                      aria-label={isFav ? 'Remove favorite' : 'Save favorite'}
                      className={cn(
                        'inline-flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-md transition-colors',
                        isFav
                          ? 'bg-blush text-danger'
                          : 'bg-charcoal/45 text-ivory hover:bg-charcoal/75'
                      )}
                    >
                      <Heart className={cn('h-3.5 w-3.5', isFav && 'fill-danger')} />
                    </button>
                  )}
                  {allowDownload && (
                    <a
                      href={photo.imageUrl}
                      download={photo.originalName || `my-photo-${index + 1}.jpg`}
                      onClick={(e) => e.stopPropagation()}
                      aria-label="Download photo"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-charcoal/45 text-ivory backdrop-blur-md hover:bg-gold"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>

                {/* Bottom "Not me" Report Strip */}
                <div className="flex items-center justify-between border-t border-border/70 px-3 py-2 text-[11px]">
                  <span className="text-muted">#{index + 1} best match</span>
                  <button
                    type="button"
                    onClick={() => handleReportNotMe(photo.id)}
                    className="inline-flex items-center gap-1 font-medium text-muted transition-colors hover:text-danger"
                  >
                    <Flag className="h-3 w-3" />
                    Not me
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Privacy & Data Deletion Footer */}
      <Card variant="ivory" padding="md">
        <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-charcoal">
              Your Privacy Controls
            </p>
            <p className="text-[11px] text-muted">
              Your selfie was processed in memory and already discarded. You can also erase your consent record right now.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            leftIcon={Trash2}
            onClick={() => setDeleteModalOpen(true)}
            className="shrink-0 border-danger/35 text-danger hover:bg-danger-bg hover:border-danger"
          >
            Delete my face data
          </Button>
        </div>
      </Card>

      {/* Lightbox */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {activePhoto && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 flex flex-col bg-[#141110]/96 backdrop-blur-md"
                role="dialog"
                aria-modal="true"
              >
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 text-ivory">
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs text-ivory/75">
                      {lightboxIndex + 1} / {visiblePhotos.length}
                    </span>
                    <Badge variant="gold" size="sm">
                      {activePhoto.matchPercent || Math.round((activePhoto.similarityScore || 0) * 100)}% match
                    </Badge>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleReportNotMe(activePhoto.id)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-medium text-ivory hover:bg-danger"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      <span>Not me</span>
                    </button>
                    {allowDownload && (
                      <a
                        href={activePhoto.imageUrl}
                        download={activePhoto.originalName || 'my-wedding-photo.jpg'}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gold px-3 text-xs font-semibold text-white hover:bg-gold-hover"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Download</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(null)}
                      aria-label="Close lightbox"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-ivory hover:bg-white/25"
                    >
                      <X className="h-4.5 w-4.5" />
                    </button>
                  </div>
                </div>

                <div className="relative flex flex-1 items-center justify-center p-4 sm:p-8">
                  {visiblePhotos.length > 1 && (
                    <button
                      type="button"
                      aria-label="Previous photo"
                      onClick={() =>
                        setLightboxIndex((i) => (i - 1 + visiblePhotos.length) % visiblePhotos.length)
                      }
                      className="absolute left-3 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-charcoal/70 text-ivory"
                    >
                      <ChevronLeft className="h-6 w-6" />
                    </button>
                  )}

                  <motion.img
                    key={activePhoto.id}
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    src={activePhoto.imageUrl}
                    alt="Matched wedding memory"
                    className="max-h-full max-w-full rounded-xl object-contain shadow-2xl"
                  />

                  {visiblePhotos.length > 1 && (
                    <button
                      type="button"
                      aria-label="Next photo"
                      onClick={() => setLightboxIndex((i) => (i + 1) % visiblePhotos.length)}
                      className="absolute right-3 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-charcoal/70 text-ivory"
                    >
                      <ChevronRight className="h-6 w-6" />
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Delete Face Data Confirm Modal */}
      <Modal
        isOpen={deleteModalOpen}
        onClose={() => !isDeletingData && setDeleteModalOpen(false)}
        title="Delete my face data?"
        description="This immediately erases your consent record, mismatch reports, and clears this session's matches."
        size="sm"
        footer={
          <>
            <Button
              variant="ghost"
              size="sm"
              disabled={isDeletingData}
              onClick={() => setDeleteModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={isDeletingData}
              loadingText="Deleting…"
              onClick={handleDeleteFaceData}
            >
              Delete Forever
            </Button>
          </>
        }
      >
        <p className="text-sm text-charcoal/85">
          Your original wedding event photos uploaded by the photographer remain untouched. Only
          your selfie-search consent record and local session data will be deleted.
        </p>
      </Modal>
    </div>
  );
}

export default MyPhotos;
