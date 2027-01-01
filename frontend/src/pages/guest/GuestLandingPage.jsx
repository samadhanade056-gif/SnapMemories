import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useOutletContext } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Heart,
  Images,
  Lock,
  MapPin,
  ScanFace,
  Sparkles,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/services/api';
import { createGuestSocket } from '@/services/socket';
import { Badge, Button, EmptyState, Input, Modal, Skeleton } from '@/components/ui';
import { cn } from '@/lib/cn';

const DEMO_PHOTOS = [
  {
    id: 'demo-p1',
    imageUrl: 'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1200&q=80',
    thumbnailUrl: 'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=700&q=80',
    originalName: 'Golden Hour Portrait.jpg',
  },
  {
    id: 'demo-p2',
    imageUrl: 'https://images.unsplash.com/photo-1606800052052-a08af7148866?auto=format&fit=crop&w=1200&q=80',
    thumbnailUrl: 'https://images.unsplash.com/photo-1606800052052-a08af7148866?auto=format&fit=crop&w=700&q=80',
    originalName: 'Ceremony Vows.jpg',
  },
  {
    id: 'demo-p3',
    imageUrl: 'https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=1200&q=80',
    thumbnailUrl: 'https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=700&q=80',
    originalName: 'Mandap Moments.jpg',
  },
  {
    id: 'demo-p4',
    imageUrl: 'https://images.unsplash.com/photo-1520854221256-17451cc331bf?auto=format&fit=crop&w=1200&q=80',
    thumbnailUrl: 'https://images.unsplash.com/photo-1520854221256-17451cc331bf?auto=format&fit=crop&w=700&q=80',
    originalName: 'Champagne Toast.jpg',
  },
  {
    id: 'demo-p5',
    imageUrl: 'https://images.unsplash.com/photo-1465495976277-4387d4b0b4c6?auto=format&fit=crop&w=1200&q=80',
    thumbnailUrl: 'https://images.unsplash.com/photo-1465495976277-4387d4b0b4c6?auto=format&fit=crop&w=700&q=80',
    originalName: 'Floral Aisle.jpg',
  },
  {
    id: 'demo-p6',
    imageUrl: 'https://images.unsplash.com/photo-1522673607200-164d1b6ce486?auto=format&fit=crop&w=1200&q=80',
    thumbnailUrl: 'https://images.unsplash.com/photo-1522673607200-164d1b6ce486?auto=format&fit=crop&w=700&q=80',
    originalName: 'Twilight Dance.jpg',
  },
];

function formatDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

export function GuestLandingPage() {
  const {
    qrToken,
    event,
    isLoading,
    accessError,
    isDemo,
    favoriteIds,
    toggleFavorite,
    guestName,
    setGuestName,
  } = useOutletContext();

  const [photos, setPhotos] = useState(isDemo ? DEMO_PHOTOS : []);
  const [loadingPhotos, setLoadingPhotos] = useState(!isDemo);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const [nameInput, setNameInput] = useState('');
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [clientName, setClientName] = useState(guestName || '');
  const [clientContact, setClientContact] = useState('');
  const [photoNotes, setPhotoNotes] = useState({});
  const [isSubmittingSelections, setIsSubmittingSelections] = useState(false);
  const newPhotoCountRef = useRef(0);
  const newToastTimerRef = useRef(null);

  const needsName = Boolean(event?.settings?.requireGuestName && !guestName && !isDemo);
  const allowDownload = event?.settings?.allowDownload ?? true;
  const privateOnlyYou = !isDemo && event?.settings?.privateOnlyYou !== false;
  const faceSearchEnabled = privateOnlyYou || (event?.settings?.faceSearchEnabled ?? true);
  const albumQuota = Number(event?.settings?.albumQuota) || 0;
  const [matchedPhotos, setMatchedPhotos] = useState([]);

  useEffect(() => {
    if (!privateOnlyYou || !qrToken) {
      setMatchedPhotos([]);
      return;
    }
    try {
      const cached = JSON.parse(
        sessionStorage.getItem(`snapmemories_matched_photos_${qrToken}`) || '[]'
      );
      setMatchedPhotos(Array.isArray(cached) ? cached : []);
    } catch {
      setMatchedPhotos([]);
    }
  }, [privateOnlyYou, qrToken]);

  useEffect(() => {
    if (guestName && !clientName) setClientName(guestName);
  }, [guestName, clientName]);

  const handleToggleHeart = (photoId) => {
    const isAlreadyFav = favoriteIds.includes(photoId);
    if (!isAlreadyFav && albumQuota > 0 && favoriteIds.length >= albumQuota) {
      toast.error(`Selection limit reached (${albumQuota} photos max for this album).`);
      return;
    }
    toggleFavorite(photoId);
    toast.success(isAlreadyFav ? 'Removed from selections' : 'Added to My Selections!', {
      id: `fav-${photoId}`,
    });
  };

  const handleSubmitSelections = async (e) => {
    e.preventDefault();
    if (clientName.trim().length < 2) {
      toast.error('Please enter your full name.');
      return;
    }
    if (clientContact.trim().length < 5) {
      toast.error('Please enter your phone number or email.');
      return;
    }
    if (favoriteIds.length === 0) {
      toast.error('Select at least one photo first.');
      return;
    }
    if (isDemo) {
      toast.success('Demo mode — selections submitted preview!');
      setSubmitModalOpen(false);
      return;
    }

    setIsSubmittingSelections(true);
    try {
      const items = favoriteIds.map((photoId) => ({
        photoId,
        note: photoNotes[photoId] || '',
      }));
      const { data } = await api.post(
        `/selections/guest/${qrToken}/submit`,
        {
          name: clientName.trim(),
          contact: clientContact.trim(),
          items,
        },
        { skipErrorToast: true, skipAuthRedirect: true }
      );
      toast.success(data.message || 'Selections sent to your photographer!');
      setGuestName(clientName.trim());
      setSubmitModalOpen(false);
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not submit selections.');
    } finally {
      setIsSubmittingSelections(false);
    }
  };

  const fetchPhotos = useCallback(
    async (pageNum = 1, append = false) => {
      if (privateOnlyYou) {
        setPhotos([]);
        setHasNextPage(false);
        setLoadingPhotos(false);
        return;
      }
      if (isDemo || !event) {
        setPhotos(DEMO_PHOTOS);
        setLoadingPhotos(false);
        return;
      }
      setLoadingPhotos(true);
      try {
        const { data } = await api.get(`/guest/${qrToken}/photos`, {
          params: { page: pageNum, limit: 24 },
          skipErrorToast: true,
          skipAuthRedirect: true,
        });
        setPhotos((prev) => (append ? [...prev, ...(data.photos || [])] : data.photos || []));
        setHasNextPage(Boolean(data.pagination?.hasNextPage));
        setPage(pageNum);
      } catch (err) {
        toast.error(err.friendlyMessage || 'Could not load gallery photos.');
      } finally {
        setLoadingPhotos(false);
      }
    },
    [isDemo, event, qrToken, privateOnlyYou]
  );

  useEffect(() => {
    if (event) fetchPhotos(1, false);
  }, [event, fetchPhotos]);

  // Real-time guest Socket.IO updates (/guest namespace scoped by qrToken)
  useEffect(() => {
    if (isDemo || !event || !qrToken) return undefined;

    const socket = createGuestSocket(qrToken);

    socket.on('photo:uploaded', (payload) => {
      if (privateOnlyYou) return;
      const incoming = payload?.photo;
      if (incoming?.id) {
        setPhotos((prev) =>
          prev.some((p) => p.id === incoming.id) ? prev : [incoming, ...prev]
        );
      }

      // Batch rapid uploads into one friendly toast with a Refresh action
      newPhotoCountRef.current += 1;
      clearTimeout(newToastTimerRef.current);
      newToastTimerRef.current = setTimeout(() => {
        const count = newPhotoCountRef.current;
        newPhotoCountRef.current = 0;
        if (count > 0) {
          toast(
            (t) => (
              <div className="flex items-center gap-3 text-xs">
                <span className="font-medium text-charcoal">
                  {count} new photo{count === 1 ? '' : 's'} just added!
                </span>
                <button
                  type="button"
                  onClick={() => {
                    toast.dismiss(t.id);
                    fetchPhotos(1, false);
                  }}
                  className="rounded-lg bg-gold px-2.5 py-1 font-semibold text-white hover:bg-gold-hover"
                >
                  Refresh
                </button>
              </div>
            ),
            { id: 'guest-new-photos', duration: 6000 }
          );
        }
      }, 900);
    });

    socket.on('photo:processed', (payload) => {
      if (payload?.aiStatus !== 'completed') return;
      try {
        const savedSession = sessionStorage.getItem(`snapmemories_selfie_session_${qrToken}`);
        if (savedSession) {
          toast(
            (t) => (
              <div className="flex items-center gap-3 text-xs">
                <span className="font-medium text-charcoal">
                  New photos indexed — check for new matches of you!
                </span>
                <Link
                  to={`/g/${qrToken}/search`}
                  onClick={() => toast.dismiss(t.id)}
                  className="rounded-lg bg-charcoal px-2.5 py-1 font-semibold text-ivory"
                >
                  View
                </Link>
              </div>
            ),
            { id: 'guest-new-matches', duration: 6000 }
          );
        }
      } catch {
        // Ignore sessionStorage errors
      }
    });

    return () => {
      clearTimeout(newToastTimerRef.current);
      socket.disconnect();
    };
  }, [isDemo, event, qrToken, fetchPhotos, privateOnlyYou]);

  // Lightbox keyboard navigation
  useEffect(() => {
    if (lightboxIndex === null) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e) => {
      if (e.key === 'Escape') setLightboxIndex(null);
      if (e.key === 'ArrowRight') setLightboxIndex((i) => (i + 1) % photos.length);
      if (e.key === 'ArrowLeft') setLightboxIndex((i) => (i - 1 + photos.length) % photos.length);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [lightboxIndex, photos.length]);

  const scrollToGallery = () => {
    document.getElementById('guest-gallery')?.scrollIntoView({ behavior: 'smooth' });
  };

  if (isLoading) {
    return (
      <div className="space-y-6 px-4 py-6">
        <Skeleton className="h-[60dvh] w-full rounded-3xl" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="aspect-[4/5] rounded-2xl" />
          <Skeleton className="aspect-[4/5] rounded-2xl" />
        </div>
      </div>
    );
  }

  if (accessError) {
    const isExpired = accessError.status === 410;
    return (
      <div className="px-4 py-12">
        <EmptyState
          icon={isExpired ? Clock : Lock}
          title={isExpired ? 'Gallery Link Expired' : 'Gallery Unavailable'}
          description={accessError.message}
        />
      </div>
    );
  }

  if (!event) return null;

  const activePhoto = lightboxIndex !== null ? photos[lightboxIndex] : null;
  const activeIsFav = activePhoto ? favoriteIds.includes(activePhoto.id) : false;

  return (
    <div className="space-y-10">
      {/* Mobile-First Editorial Hero */}
      <section className="px-3 pt-4 sm:px-6 sm:pt-6">
        <div className="relative overflow-hidden rounded-[2rem] border border-border bg-charcoal shadow-elevated">
          {event.coverImage ? (
            <img
              src={event.coverImage}
              alt={event.eventName}
              className="h-[58dvh] min-h-[420px] max-h-[600px] w-full object-cover opacity-75"
            />
          ) : (
            <div className="h-[54dvh] min-h-[380px] w-full bg-gradient-to-br from-charcoal via-[#3a2f29] to-[#6b5324]" />
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-charcoal/95 via-charcoal/40 to-charcoal/20" />

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-x-0 bottom-0 space-y-5 p-6 text-center text-ivory sm:p-10"
          >
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Badge variant="gold" size="sm" icon={Sparkles}>
                Welcome {guestName ? `, ${guestName}` : 'Guest'}
              </Badge>
              {privateOnlyYou ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-charcoal/65 px-3 py-1 text-[11px] font-medium text-gold-light backdrop-blur-sm">
                  <Lock className="h-3 w-3" />
                  Private Album · Only Your Photos
                </span>
              ) : (
                <span className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-medium backdrop-blur-sm">
                  {(event.totalPhotos || photos.length).toLocaleString()} photos
                </span>
              )}
            </div>

            <div className="space-y-2">
              <h1 className="font-serif text-4xl font-semibold leading-tight sm:text-5xl">
                {event.eventName}
              </h1>
              <p className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-ivory/80 sm:text-sm">
                {event.eventDate && (
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-gold-light" />
                    {formatDate(event.eventDate)}
                  </span>
                )}
                {event.location && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-gold-light" />
                    {event.location}
                  </span>
                )}
              </p>
            </div>

            {/* Primary Mobile-First CTAs */}
            <div className="mx-auto flex max-w-md flex-col gap-3 pt-1 sm:flex-row">
              {faceSearchEnabled ? (
                <Link to={`/g/${qrToken}/search`} className="flex-1">
                  <Button size="lg" fullWidth leftIcon={ScanFace}>
                    {privateOnlyYou ? 'Unlock My Photos (Selfie)' : 'Find My Photos (Selfie)'}
                  </Button>
                </Link>
              ) : (
                <Button size="lg" fullWidth disabled leftIcon={ScanFace} className="flex-1">
                  Selfie Search Off
                </Button>
              )}

              {!privateOnlyYou && (
                <Button
                  variant="outline"
                  size="lg"
                  fullWidth
                  leftIcon={Images}
                  onClick={scrollToGallery}
                  className="flex-1 border-ivory/40 bg-white/12 text-ivory backdrop-blur-md hover:border-ivory hover:bg-white/22"
                >
                  View All Photos
                </Button>
              )}
            </div>
            {privateOnlyYou && (
              <p className="mx-auto max-w-sm text-[11px] leading-relaxed text-ivory/75">
                Privacy protection is ON — only photos you appear in will be unlocked.
                No other guest photos are shown.
              </p>
            )}
          </motion.div>
        </div>
      </section>

      {/* Private Album Gate (shows ONLY matched photos after selfie scan) OR Public Masonry Gallery */}
      {privateOnlyYou ? (
        matchedPhotos.length > 0 ? (
          <section id="guest-gallery" className="space-y-5 px-4 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-charcoal sm:text-3xl">
                  Your Matched Photos ({matchedPhotos.length})
                </h2>
                <p className="text-xs text-muted">
                  Private view — only photos matching your selfie (75%+ confidence) are shown.
                </p>
              </div>
              <Link to={`/g/${qrToken}/search`}>
                <Button variant="outline" size="sm" leftIcon={ScanFace}>
                  Rescan Selfie
                </Button>
              </Link>
            </div>
            <div className="columns-2 gap-3 space-y-3 sm:columns-3 sm:gap-4 sm:space-y-4">
              {matchedPhotos.map((photo, index) => {
                const isFav = favoriteIds.includes(photo.id);
                return (
                  <div
                    key={photo.id}
                    className="group relative break-inside-avoid overflow-hidden rounded-2xl border border-border bg-cream shadow-soft"
                  >
                    <img
                      src={photo.thumbnailUrl || photo.imageUrl}
                      alt={`Your matched photo ${index + 1}`}
                      loading="lazy"
                      className="block w-full object-cover"
                    />
                    {typeof photo.matchPercent === 'number' && (
                      <div className="absolute left-2.5 top-2.5">
                        <Badge
                          variant="gold"
                          size="sm"
                          className="border-gold/40 bg-charcoal/80 text-gold-light backdrop-blur-sm"
                        >
                          {photo.matchPercent}% match
                        </Badge>
                      </div>
                    )}
                    <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleHeart(photo.id)}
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
                      {allowDownload && (
                        <a
                          href={photo.imageUrl}
                          download={photo.originalName || `my-photo-${index + 1}.jpg`}
                          aria-label="Download photo"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-charcoal/45 text-ivory backdrop-blur-md hover:bg-gold"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ) : (
          <section className="px-4 sm:px-6">
            <div className="mx-auto max-w-lg rounded-3xl border border-gold/30 bg-cream p-8 text-center shadow-soft space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gold-subtle text-gold">
                <Lock className="h-7 w-7" />
              </div>
              <h2 className="font-serif text-2xl font-semibold text-charcoal sm:text-3xl">
                Scan Your Face to Unlock Your Gallery
              </h2>
              <p className="text-sm leading-relaxed text-muted">
                To protect every guest&apos;s privacy, the gallery is hidden until you scan your selfie.
                Only photos that match your face (<strong className="text-charcoal">75%+</strong>) will be shown.
              </p>
              <div className="pt-2">
                <Link to={`/g/${qrToken}/search`}>
                  <Button size="lg" leftIcon={ScanFace}>
                    Scan Selfie to View My Photos
                  </Button>
                </Link>
              </div>
            </div>
          </section>
        )
      ) : (
        <section id="guest-gallery" className="space-y-5 px-4 sm:px-6">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-charcoal sm:text-3xl">
              Wedding Gallery
            </h2>
            <p className="text-xs text-muted">
              Tap any photo to view full-screen
              {allowDownload ? ' or download in HD.' : '.'}
            </p>
          </div>
          {favoriteIds.length > 0 && (
            <Link to={`/g/${qrToken}/favorites`}>
              <Badge variant="blush" icon={Heart}>
                {favoriteIds.length} Saved
              </Badge>
            </Link>
          )}
        </div>

        {loadingPhotos && photos.length === 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Skeleton className="aspect-[4/5] rounded-2xl" />
            <Skeleton className="aspect-[4/3] rounded-2xl" />
            <Skeleton className="aspect-[4/5] rounded-2xl" />
            <Skeleton className="aspect-square rounded-2xl" />
          </div>
        ) : photos.length === 0 ? (
          <EmptyState
            icon={Images}
            title="Photos are arriving soon"
            description="The photographer hasn't published photos yet. Refresh shortly to see the first wedding highlights!"
            compact
          />
        ) : (
          <div className="columns-2 gap-3 space-y-3 sm:columns-3 sm:gap-4 sm:space-y-4">
            {photos.map((photo, index) => {
              const isFav = favoriteIds.includes(photo.id);
              return (
                <motion.div
                  key={photo.id}
                  layout
                  initial={{ opacity: 0, y: 12, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  className="group relative break-inside-avoid overflow-hidden rounded-2xl border border-border bg-cream shadow-soft"
                >
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(index)}
                    className="block w-full focus:outline-none"
                    aria-label={`View photo ${index + 1}`}
                  >
                    <img
                      src={photo.thumbnailUrl || photo.imageUrl}
                      alt={photo.originalName || `Wedding memory ${index + 1}`}
                      loading="lazy"
                      className="block w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  </button>

                  {/* Floating Heart & Download Actions */}
                  <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleHeart(photo.id)}
                      aria-label={isFav ? 'Remove from selections' : 'Add to selections'}
                      className={cn(
                        'inline-flex h-8.5 w-8.5 items-center justify-center rounded-full backdrop-blur-md transition-all',
                        isFav
                          ? 'bg-blush text-danger shadow-soft'
                          : 'bg-charcoal/45 text-ivory hover:bg-charcoal/75'
                      )}
                    >
                      <Heart className={cn('h-4 w-4', isFav && 'fill-danger')} />
                    </button>

                    {allowDownload && (
                      <a
                        href={photo.imageUrl}
                        download={photo.originalName || `wedding-${index + 1}.jpg`}
                        onClick={(e) => e.stopPropagation()}
                        aria-label="Download photo"
                        className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-full bg-charcoal/45 text-ivory backdrop-blur-md transition-colors hover:bg-gold hover:text-white"
                      >
                        <Download className="h-4 w-4" />
                      </a>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        {hasNextPage && (
          <div className="flex justify-center pt-4">
            <Button
              variant="outline"
              isLoading={loadingPhotos}
              onClick={() => fetchPhotos(page + 1, true)}
            >
              Load More Photos
            </Button>
          </div>
        )}
      </section>
      )}

      {/* Full-Screen Guest Lightbox */}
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
                  <span className="text-xs text-ivory/70">
                    {lightboxIndex + 1} / {photos.length}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleFavorite(activePhoto.id)}
                      className={cn(
                        'inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors',
                        activeIsFav
                          ? 'border-blush bg-blush/20 text-blush'
                          : 'border-white/20 bg-white/10 text-ivory hover:bg-white/20'
                      )}
                    >
                      <Heart className={cn('h-3.5 w-3.5', activeIsFav && 'fill-blush')} />
                      <span>{activeIsFav ? 'Saved' : 'Save'}</span>
                    </button>

                    {allowDownload && (
                      <a
                        href={activePhoto.imageUrl}
                        download={activePhoto.originalName || 'wedding-memory.jpg'}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-gold/50 bg-gold px-3 text-xs font-semibold text-white hover:bg-gold-hover"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download</span>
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
                  {photos.length > 1 && (
                    <button
                      type="button"
                      aria-label="Previous photo"
                      onClick={() => setLightboxIndex((i) => (i - 1 + photos.length) % photos.length)}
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
                    alt="Wedding memory"
                    className="max-h-full max-w-full rounded-xl object-contain shadow-2xl"
                  />

                  {photos.length > 1 && (
                    <button
                      type="button"
                      aria-label="Next photo"
                      onClick={() => setLightboxIndex((i) => (i + 1) % photos.length)}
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

      {/* Optional Guest Name Gate Modal */}
      <Modal
        isOpen={needsName}
        onClose={() => {}}
        closeOnOverlayClick={false}
        showCloseButton={false}
        title={`Welcome to ${event.eventName}`}
        description="Please share your name before viewing this private wedding gallery."
        size="sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (nameInput.trim().length < 2) {
              toast.error('Please enter your name.');
              return;
            }
            setGuestName(nameInput.trim());
            toast.success(`Welcome, ${nameInput.trim()}!`);
          }}
          className="space-y-4"
        >
          <Input
            label="Your Name"
            required
            placeholder="e.g., Priya Verma"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
          />
          <Button type="submit" fullWidth>
            Enter Gallery
          </Button>
        </form>
      </Modal>

      {/* Floating "My Selections (N)" Bar */}
      <AnimatePresence>
        {favoriteIds.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            className="pointer-events-none fixed inset-x-0 bottom-20 z-30 flex justify-center px-4"
          >
            <div className="pointer-events-auto flex w-full max-w-md items-center justify-between gap-3 rounded-2xl border border-gold/50 bg-charcoal px-4 py-3 text-ivory shadow-elevated backdrop-blur-md">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gold text-white">
                  <Heart className="h-4 w-4 fill-white" />
                </span>
                <div>
                  <p className="text-xs font-semibold">
                    My Selections ({favoriteIds.length}
                    {albumQuota > 0 ? ` / ${albumQuota}` : ''})
                  </p>
                  <p className="text-[10px] text-ivory/70">
                    {albumQuota > 0
                      ? `${Math.max(0, albumQuota - favoriteIds.length)} remaining in quota`
                      : 'Ready to send to photographer'}
                  </p>
                </div>
              </div>

              <Button size="sm" onClick={() => setSubmitModalOpen(true)}>
                Submit
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Submit Selections Modal */}
      <Modal
        isOpen={submitModalOpen}
        onClose={() => !isSubmittingSelections && setSubmitModalOpen(false)}
        title={`Submit Selections (${favoriteIds.length}${albumQuota > 0 ? ` / ${albumQuota}` : ''})`}
        description="Add optional retouch notes and your contact details so your photographer can prepare your album."
        size="lg"
      >
        <form onSubmit={handleSubmitSelections} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Your Full Name"
              required
              placeholder="e.g., Ananya Sharma"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
            />
            <Input
              label="Phone or Email"
              required
              placeholder="e.g., +91 98200 12345"
              value={clientContact}
              onChange={(e) => setClientContact(e.target.value)}
            />
          </div>

          <div className="max-h-60 space-y-2.5 overflow-y-auto pr-1">
            {favoriteIds.map((pid) => {
              const photo = photos.find((p) => p.id === pid);
              if (!photo) return null;
              return (
                <div
                  key={pid}
                  className="flex items-center gap-3 rounded-xl border border-border bg-ivory/70 p-2"
                >
                  <img
                    src={photo.thumbnailUrl || photo.imageUrl}
                    alt="Selected"
                    className="h-12 w-12 shrink-0 rounded-lg object-cover"
                  />
                  <input
                    type="text"
                    placeholder="Optional note (e.g., Print 8×10, brighten)"
                    value={photoNotes[pid] || ''}
                    onChange={(e) =>
                      setPhotoNotes((prev) => ({ ...prev, [pid]: e.target.value }))
                    }
                    className="h-9 flex-1 rounded-lg border border-border bg-white px-3 text-xs text-charcoal placeholder:text-muted-light focus:border-gold focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => toggleFavorite(pid)}
                    aria-label="Remove selection"
                    className="p-1.5 text-muted hover:text-danger"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSubmitModalOpen(false)}
            >
              Keep Browsing
            </Button>
            <Button
              type="submit"
              isLoading={isSubmittingSelections}
              loadingText="Submitting…"
            >
              Send to Photographer
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default GuestLandingPage;
