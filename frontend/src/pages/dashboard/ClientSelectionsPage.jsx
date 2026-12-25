import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Download,
  FileSpreadsheet,
  FolderPlus,
  GripVertical,
  Heart,
  MessageSquare,
  Plus,
  Save,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/services/api';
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
  Input,
  Skeleton,
} from '@/components/ui';
import { cn } from '@/lib/cn';

const VIEW_TABS = [
  { id: 'clients', label: 'By Client', icon: Users },
  { id: 'ranking', label: 'Most Selected', icon: Trophy },
  { id: 'album', label: 'Album Builder', icon: BookOpen },
];

export function ClientSelectionsPage() {
  const navigate = useNavigate();

  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [loadingEvents, setLoadingEvents] = useState(true);

  const [activeView, setActiveView] = useState('clients');
  const [data, setData] = useState(null);
  const [loadingData, setLoadingData] = useState(false);
  const [activeClientId, setActiveClientId] = useState('');

  // Album builder state
  const [albumId, setAlbumId] = useState('');
  const [albumName, setAlbumName] = useState('Main Wedding Album');
  const [albumItems, setAlbumItems] = useState([]); // ordered array of photo objects
  const [dragIdx, setDragIdx] = useState(null);
  const [isSavingAlbum, setIsSavingAlbum] = useState(false);

  // Load photographer events
  useEffect(() => {
    let active = true;
    async function loadEvents() {
      setLoadingEvents(true);
      try {
        const res = await api.get('/events', {
          params: { limit: 50, sort: 'newest' },
          skipErrorToast: true,
        });
        if (!active) return;
        const list = res.data.events || [];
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

  const fetchSelections = useCallback(async (eventId) => {
    if (!eventId) return;
    setLoadingData(true);
    try {
      const res = await api.get(`/selections/event/${eventId}`, {
        skipErrorToast: true,
      });
      setData(res.data);

      const clients = res.data.clients || [];
      setActiveClientId((prev) =>
        clients.some((c) => c.id === prev) ? prev : clients[0]?.id || ''
      );

      // Seed album builder from first existing album or top-ranked selections
      const firstAlbum = res.data.albums?.[0];
      if (firstAlbum) {
        setAlbumId(firstAlbum.id);
        setAlbumName(firstAlbum.albumName);
        setAlbumItems(firstAlbum.photos || []);
      } else {
        setAlbumId('');
        setAlbumName('Main Wedding Album');
        setAlbumItems((res.data.mostSelectedRanking || []).map((r) => r.photo));
      }
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not load client selections.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    fetchSelections(selectedEventId);
  }, [selectedEventId, fetchSelections]);

  const handleDragStart = (index) => setDragIdx(index);

  const handleDrop = (targetIndex) => {
    if (dragIdx === null || dragIdx === targetIndex) {
      setDragIdx(null);
      return;
    }
    setAlbumItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(dragIdx, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
    setDragIdx(null);
  };

  const moveItem = (index, delta) => {
    setAlbumItems((prev) => {
      const nextIdx = index + delta;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(nextIdx, 0, moved);
      return next;
    });
  };

  const removeFromAlbum = (photoId) => {
    setAlbumItems((prev) => prev.filter((p) => p.id !== photoId));
  };

  const addToAlbum = (photo) => {
    setAlbumItems((prev) =>
      prev.some((p) => p.id === photo.id) ? prev : [...prev, photo]
    );
    toast.success('Added to Album Builder.');
  };

  const handleSaveAlbum = async () => {
    if (albumName.trim().length < 2) {
      toast.error('Please enter an album name.');
      return;
    }
    setIsSavingAlbum(true);
    try {
      const res = await api.post(
        `/selections/event/${selectedEventId}/albums`,
        {
          albumId: albumId || undefined,
          albumName: albumName.trim(),
          photoIds: albumItems.map((p) => p.id),
        },
        { skipErrorToast: true }
      );
      setAlbumId(res.data.album.id);
      toast.success(res.data.message || 'Album saved!');
      fetchSelections(selectedEventId);
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not save album.');
    } finally {
      setIsSavingAlbum(false);
    }
  };

  const handleDeleteAlbum = async (id) => {
    try {
      await api.delete(`/selections/albums/${id}`, { skipErrorToast: true });
      toast.success('Album deleted.');
      fetchSelections(selectedEventId);
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not delete album.');
    }
  };

  const handleExportCsv = () => {
    const query = activeView === 'clients' && activeClientId ? `?clientId=${activeClientId}` : '';
    window.open(`/api/selections/event/${selectedEventId}/export/csv${query}`, '_blank');
  };

  const handleExportZip = () => {
    const params = new URLSearchParams();
    if (activeView === 'album' && albumId) params.set('albumId', albumId);
    else if (activeView === 'clients' && activeClientId) params.set('clientId', activeClientId);
    const qs = params.toString() ? `?${params.toString()}` : '';
    window.open(`/api/selections/event/${selectedEventId}/export/zip${qs}`, '_blank');
  };

  if (loadingEvents) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <PageTransition>
        <EmptyState
          icon={FolderPlus}
          title="No wedding events yet"
          description="Create an event and share its QR code so clients can submit album photo selections."
          actionLabel="Create Event"
          actionIcon={FolderPlus}
          onAction={() => navigate('/dashboard/events/new')}
        />
      </PageTransition>
    );
  }

  const clients = data?.clients || [];
  const selectionsByClient = data?.selectionsByClient || {};
  const ranking = data?.mostSelectedRanking || [];
  const albums = data?.albums || [];
  const activeClientSelections = selectionsByClient[activeClientId] || [];

  return (
    <PageTransition className="space-y-7">
      {/* Header & Controls */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="space-y-1.5">
          <Badge variant="blush" icon={Heart}>
            Album Proofing
          </Badge>
          <h1 className="font-serif text-3xl font-semibold text-charcoal sm:text-4xl">
            Client Selections
          </h1>
          <p className="text-sm text-muted">
            Review submitted favorites, inspect notes, rank top picks, and arrange print albums.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="h-10 rounded-xl border border-border bg-cream px-3 text-sm font-medium text-charcoal focus:border-gold focus:outline-none"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.eventName}
              </option>
            ))}
          </select>

          <Button
            variant="outline"
            size="sm"
            leftIcon={FileSpreadsheet}
            disabled={ranking.length === 0}
            onClick={handleExportCsv}
          >
            Export CSV
          </Button>
          <Button
            size="sm"
            leftIcon={Download}
            disabled={ranking.length === 0}
            onClick={handleExportZip}
          >
            Download ZIP
          </Button>
        </div>
      </div>

      {/* Mode Switcher Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-border bg-cream p-1.5">
        {VIEW_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveView(tab.id)}
              className={cn(
                'relative inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors sm:text-sm',
                active ? 'text-ivory' : 'text-muted hover:text-charcoal'
              )}
            >
              {active && (
                <motion.span
                  layoutId="selectionViewTab"
                  transition={{ duration: 0.22 }}
                  className="absolute inset-0 rounded-xl bg-charcoal shadow-soft"
                />
              )}
              <Icon className="relative z-10 h-4 w-4" />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {loadingData ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          <Skeleton className="aspect-[4/5] rounded-2xl" />
          <Skeleton className="aspect-[4/5] rounded-2xl" />
          <Skeleton className="aspect-[4/5] rounded-2xl" />
          <Skeleton className="aspect-[4/5] rounded-2xl" />
        </div>
      ) : clients.length === 0 && activeView !== 'album' ? (
        <EmptyState
          icon={Heart}
          title="No client submissions yet"
          description="When couples or guests submit their hearted photos from the QR gallery, their selections and notes will appear right here."
          compact
        />
      ) : (
        <>
          {/* VIEW 1: PER-CLIENT TABS */}
          {activeView === 'clients' && (
            <div className="space-y-6">
              <div className="flex flex-wrap gap-2">
                {clients.map((client) => {
                  const isActive = client.id === activeClientId;
                  return (
                    <button
                      key={client.id}
                      type="button"
                      onClick={() => setActiveClientId(client.id)}
                      className={cn(
                        'rounded-2xl border px-4 py-2.5 text-left transition-all',
                        isActive
                          ? 'border-gold bg-gold-subtle/80 shadow-soft'
                          : 'border-border bg-cream hover:border-border-strong'
                      )}
                    >
                      <p className="text-sm font-semibold text-charcoal">{client.name}</p>
                      <p className="text-[11px] text-muted">
                        {client.contact} · {client.selectionCount} photos
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {activeClientSelections.map((sel) => (
                  <Card key={sel.id} padding="none" className="overflow-hidden">
                    <div className="relative aspect-[4/5] bg-ivory-dark">
                      <img
                        src={sel.photo.thumbnailUrl || sel.photo.imageUrl}
                        alt={sel.photo.originalName}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => addToAlbum(sel.photo)}
                        className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-charcoal/80 px-2.5 py-1 text-[10px] font-semibold text-ivory backdrop-blur-sm hover:bg-gold"
                      >
                        <Plus className="h-3 w-3" />
                        Album
                      </button>
                    </div>
                    <div className="space-y-1.5 p-3.5">
                      <p className="truncate text-xs font-medium text-charcoal">
                        {sel.photo.originalName}
                      </p>
                      {sel.note ? (
                        <p className="flex items-start gap-1.5 rounded-lg bg-blush-soft px-2.5 py-1.5 text-[11px] text-charcoal/85">
                          <MessageSquare className="mt-0.5 h-3 w-3 shrink-0 text-gold" />
                          <span>{sel.note}</span>
                        </p>
                      ) : (
                        <p className="text-[11px] text-muted-light italic">No note</p>
                      )}
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* VIEW 2: MOST SELECTED RANKING */}
          {activeView === 'ranking' && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {ranking.map((entry, idx) => (
                <Card key={entry.photoId} padding="none" hoverable className="overflow-hidden">
                  <div className="relative aspect-[4/5] bg-ivory-dark">
                    <img
                      src={entry.photo.thumbnailUrl || entry.photo.imageUrl}
                      alt={entry.photo.originalName}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute left-2.5 top-2.5">
                      <Badge
                        variant={idx < 3 ? 'gold' : 'charcoal'}
                        size="sm"
                      >
                        #{idx + 1} · {entry.selectionCount} pick{entry.selectionCount === 1 ? '' : 's'}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 p-3.5">
                    <p className="truncate text-xs font-medium text-charcoal">
                      {entry.photo.originalName}
                    </p>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => addToAlbum(entry.photo)}
                      className="h-7 px-2 text-[11px]"
                    >
                      + Album
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}

          {/* VIEW 3: DRAG-AND-DROP ALBUM BUILDER */}
          {activeView === 'album' && (
            <div className="space-y-6">
              <Card variant="white" padding="lg">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                  <div className="w-full max-w-sm">
                    <Input
                      label="Album Name"
                      value={albumName}
                      onChange={(e) => setAlbumName(e.target.value)}
                      placeholder="e.g., Main Wedding Album"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {albumId && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setAlbumId('');
                          setAlbumName('New Album');
                        }}
                      >
                        New Album
                      </Button>
                    )}
                    <Button
                      leftIcon={Save}
                      isLoading={isSavingAlbum}
                      onClick={handleSaveAlbum}
                    >
                      Save Album Order ({albumItems.length})
                    </Button>
                  </div>
                </div>

                {albumItems.length === 0 ? (
                  <EmptyState
                    compact
                    icon={BookOpen}
                    title="Your album builder is empty"
                    description="Click '+ Album' on photos inside the By Client or Most Selected tabs to build your ordered spread sequence."
                    className="mt-6"
                  />
                ) : (
                  <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {albumItems.map((photo, idx) => (
                      <div
                        key={photo.id}
                        draggable
                        onDragStart={() => handleDragStart(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => handleDrop(idx)}
                        className={cn(
                          'group flex flex-col overflow-hidden rounded-2xl border bg-ivory transition-all cursor-grab active:cursor-grabbing',
                          dragIdx === idx ? 'border-gold opacity-60' : 'border-border'
                        )}
                      >
                        <div className="relative aspect-[4/3] bg-ivory-dark">
                          <img
                            src={photo.thumbnailUrl || photo.imageUrl}
                            alt={photo.originalName}
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-charcoal/80 px-2 py-0.5 text-[10px] font-semibold text-gold-light">
                            <GripVertical className="h-3 w-3" />
                            #{idx + 1}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1 px-2.5 py-2">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-label="Move earlier"
                              disabled={idx === 0}
                              onClick={() => moveItem(idx, -1)}
                              className="rounded-lg p-1 text-muted hover:bg-ivory-dark hover:text-charcoal disabled:opacity-30"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Move later"
                              disabled={idx === albumItems.length - 1}
                              onClick={() => moveItem(idx, 1)}
                              className="rounded-lg p-1 text-muted hover:bg-ivory-dark hover:text-charcoal disabled:opacity-30"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            aria-label="Remove from album"
                            onClick={() => removeFromAlbum(photo.id)}
                            className="rounded-lg p-1 text-muted hover:bg-danger-bg hover:text-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {albums.length > 0 && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-lg">Saved Albums</CardTitle>
                    <CardDescription>Click an album to load its saved photo order.</CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {albums.map((alb) => (
                      <div
                        key={alb.id}
                        className={cn(
                          'flex items-center justify-between rounded-xl border p-3.5',
                          alb.id === albumId
                            ? 'border-gold bg-gold-subtle/50'
                            : 'border-border bg-ivory/70'
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setAlbumId(alb.id);
                            setAlbumName(alb.albumName);
                            setAlbumItems(alb.photos || []);
                          }}
                          className="text-left"
                        >
                          <p className="font-serif text-base font-semibold text-charcoal">
                            {alb.albumName}
                          </p>
                          <p className="text-xs text-muted">{alb.photos?.length || 0} photos</p>
                        </button>
                        <button
                          type="button"
                          aria-label="Delete album"
                          onClick={() => handleDeleteAlbum(alb.id)}
                          className="rounded-lg p-1.5 text-muted hover:bg-danger-bg hover:text-danger"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </>
      )}
    </PageTransition>
  );
}

export default ClientSelectionsPage;
