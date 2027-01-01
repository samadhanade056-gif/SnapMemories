import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useParams } from 'react-router-dom';
import { Images, ScanFace, Heart, Sparkles } from 'lucide-react';
import api from '@/services/api';
import { cn } from '@/lib/cn';

const DEMO_SLUGS = new Set(['aarav-ananya', 'meera-kabir', 'diya-vikram']);

function formatDemoSlug(slug) {
  return slug
    .split('-')
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' & ');
}

export function GuestLayout() {
  const { qrToken = '' } = useParams();
  const basePath = `/g/${qrToken}`;
  const isDemo = DEMO_SLUGS.has(qrToken);

  const [event, setEvent] = useState(null);
  const [isLoading, setIsLoading] = useState(!isDemo);
  const [accessError, setAccessError] = useState(null);

  const favStorageKey = `snapmemories_favs_${qrToken}`;
  const nameStorageKey = `snapmemories_guest_name_${qrToken}`;

  const [favoriteIds, setFavoriteIds] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(favStorageKey) || '[]');
    } catch {
      return [];
    }
  });

  const [guestName, setGuestNameState] = useState(() => {
    try {
      return sessionStorage.getItem(nameStorageKey) || '';
    } catch {
      return '';
    }
  });

  const setGuestName = useCallback(
    (name) => {
      setGuestNameState(name);
      try {
        sessionStorage.setItem(nameStorageKey, name);
      } catch {
        // Ignore storage failures
      }
    },
    [nameStorageKey]
  );

  useEffect(() => {
    try {
      setFavoriteIds(JSON.parse(localStorage.getItem(favStorageKey) || '[]'));
    } catch {
      setFavoriteIds([]);
    }
  }, [favStorageKey]);

  useEffect(() => {
    if (isDemo) {
      setEvent({
        id: 'demo',
        eventName: formatDemoSlug(qrToken),
        eventDate: '2026-12-19',
        location: 'Taj Lake Palace, Udaipur',
        coverImage:
          'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1600&q=80',
        status: 'live',
        totalPhotos: 6,
        isDemo: true,
        settings: {
          allowDownload: true,
          requireGuestName: false,
          faceSearchEnabled: true,
          privateOnlyYou: false,
          expiryDate: null,
        },
      });
      setIsLoading(false);
      setAccessError(null);
      return;
    }

    let active = true;
    async function loadGuestEvent() {
      setIsLoading(true);
      setAccessError(null);
      try {
        const { data } = await api.get(`/guest/${qrToken}`, {
          skipErrorToast: true,
          skipAuthRedirect: true,
        });
        if (active) setEvent(data.event);
      } catch (err) {
        if (active) {
          setEvent(null);
          setAccessError({
            status: err.statusCode || 404,
            message: err.friendlyMessage || 'This wedding gallery could not be opened.',
          });
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }

    loadGuestEvent();
    return () => {
      active = false;
    };
  }, [qrToken, isDemo]);

  const toggleFavorite = useCallback(
    async (photoId) => {
      const exists = favoriteIds.includes(photoId);
      const next = exists
        ? favoriteIds.filter((id) => id !== photoId)
        : [...favoriteIds, photoId];

      setFavoriteIds(next);
      try {
        localStorage.setItem(favStorageKey, JSON.stringify(next));
      } catch {
        // Ignore storage failures
      }

      if (!isDemo && event?.id) {
        api
          .post(
            `/guest/${qrToken}/photos/${photoId}/favorite`,
            { isSelected: !exists },
            { skipErrorToast: true, skipAuthRedirect: true }
          )
          .catch(() => {});
      }
    },
    [favoriteIds, favStorageKey, isDemo, event?.id, qrToken]
  );

  const privateOnlyYou = !isDemo && event?.settings?.privateOnlyYou !== false;

  const guestTabs = [
    ...(!privateOnlyYou
      ? [{ label: 'Gallery', to: `${basePath}`, icon: Images, end: true }]
      : []),
    { label: 'Find Me', to: `${basePath}/search`, icon: ScanFace, highlight: true },
    {
      label: favoriteIds.length > 0 ? `Saved (${favoriteIds.length})` : 'Saved',
      to: `${basePath}/favorites`,
      icon: Heart,
    },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-ivory text-charcoal">
      {/* Minimal Mobile-First Sticky Header */}
      <header className="glass-surface sticky top-0 z-40">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
          <Link to={basePath} className="min-w-0">
            <p className="truncate font-serif text-base font-semibold text-charcoal sm:text-lg">
              {event?.eventName || 'Wedding Gallery'}
            </p>
            <p className="flex items-center gap-1 text-[10px] font-medium text-muted sm:text-[11px]">
              <Sparkles className="h-3 w-3 text-gold" aria-hidden="true" />
              SnapMemories
            </p>
          </Link>

          <Link
            to={`${basePath}/search`}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-gold/35 bg-gold-subtle px-3.5 text-xs font-semibold text-[#8a6d10] transition-colors hover:bg-gold hover:text-white"
          >
            <ScanFace className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Selfie Search</span>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-4xl flex-1 pb-28">
        <Outlet
          context={{
            qrToken,
            event,
            isLoading,
            accessError,
            isDemo,
            favoriteIds,
            toggleFavorite,
            guestName,
            setGuestName,
          }}
        />
      </main>

      {/* Floating Mobile-First Bottom Navigation Pill */}
      <nav
        aria-label="Guest gallery navigation"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-safe"
      >
        <div className="pointer-events-auto mb-2 flex w-full max-w-sm items-center justify-around rounded-2xl border border-border/90 bg-cream/95 p-1.5 shadow-elevated backdrop-blur-xl">
          {guestTabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                className={({ isActive }) =>
                  cn(
                    'flex flex-1 flex-col items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-medium transition-all duration-200',
                    isActive
                      ? tab.highlight
                        ? 'bg-gold text-white shadow-gold'
                        : 'bg-charcoal text-ivory shadow-soft'
                      : 'text-muted hover:bg-ivory-dark/70 hover:text-charcoal'
                  )
                }
              >
                <Icon className="h-4.5 w-4.5" strokeWidth={1.85} aria-hidden="true" />
                <span>{tab.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default GuestLayout;
