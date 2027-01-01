import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { Download, Heart, Images } from 'lucide-react';
import api from '@/services/api';
import { Button, EmptyState, Skeleton } from '@/components/ui';

export function GuestFavoritesPage() {
  const { qrToken, event, isDemo, favoriteIds, toggleFavorite } = useOutletContext();
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);

  const allowDownload = event?.settings?.allowDownload ?? true;
  const privateOnlyYou = !isDemo && event?.settings?.privateOnlyYou !== false;

  useEffect(() => {
    if (isDemo || !event) {
      setPhotos([]);
      setLoading(false);
      return;
    }
    if (privateOnlyYou) {
      try {
        const cached = JSON.parse(
          sessionStorage.getItem(`snapmemories_matched_photos_${qrToken}`) || '[]'
        );
        setPhotos(cached.filter((p) => favoriteIds.includes(p.id)));
      } catch {
        setPhotos([]);
      }
      setLoading(false);
      return;
    }
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const { data } = await api.get(`/guest/${qrToken}/photos`, {
          params: { page: 1, limit: 48 },
          skipErrorToast: true,
          skipAuthRedirect: true,
        });
        if (active) {
          setPhotos((data.photos || []).filter((p) => favoriteIds.includes(p.id)));
        }
      } catch {
        if (active) setPhotos([]);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [qrToken, event, isDemo, favoriteIds, privateOnlyYou]);

  return (
    <div className="space-y-6 px-4 py-6 sm:px-6">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-charcoal">Saved Favorites</h1>
        <p className="mt-1 text-xs text-muted">
          {favoriteIds.length} heart{favoriteIds.length === 1 ? '' : 's'} saved during your session.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Skeleton className="aspect-[4/5] rounded-2xl" />
          <Skeleton className="aspect-[4/5] rounded-2xl" />
        </div>
      ) : photos.length === 0 ? (
        <EmptyState
          icon={Heart}
          title="No favorites saved yet"
          description={
            privateOnlyYou
              ? 'Scan your selfie first and tap the heart on any of your matched photos to bookmark them here.'
              : 'Tap the heart icon on any wedding photo to bookmark it here for quick downloading.'
          }
          compact
        >
          <Link to={privateOnlyYou ? `/g/${qrToken}/search` : `/g/${qrToken}`}>
            <Button variant="outline" size="sm" leftIcon={Images}>
              {privateOnlyYou ? 'Find My Photos' : 'Browse Gallery'}
            </Button>
          </Link>
        </EmptyState>
      ) : (
        <div className="columns-2 gap-3 space-y-3 sm:columns-3">
          {photos.map((photo) => (
            <div
              key={photo.id}
              className="relative break-inside-avoid overflow-hidden rounded-2xl border border-border bg-cream shadow-soft"
            >
              <img
                src={photo.thumbnailUrl || photo.imageUrl}
                alt="Saved wedding photo"
                loading="lazy"
                className="block w-full object-cover"
              />
              <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleFavorite(photo.id)}
                  aria-label="Remove favorite"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-blush text-danger shadow-soft"
                >
                  <Heart className="h-4 w-4 fill-danger" />
                </button>
                {allowDownload && (
                  <a
                    href={photo.imageUrl}
                    download={photo.originalName || 'favorite.jpg'}
                    aria-label="Download photo"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-charcoal/55 text-ivory hover:bg-gold"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default GuestFavoritesPage;
