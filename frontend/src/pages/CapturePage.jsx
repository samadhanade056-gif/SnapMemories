import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  RefreshCw,
  RotateCcw,
  SwitchCamera,
  Trash2,
  Wifi,
  WifiOff,
  Zap,
  ZapOff,
  Images,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  clearUploadedShots,
  listShotsByToken,
  saveShot,
  updateShot,
} from '@/lib/captureDb';
import { compressAndFixOrientation } from '@/lib/imageProcessor';
import { Badge, Button, Spinner } from '@/components/ui';
import { cn } from '@/lib/cn';

const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');

export function CapturePage() {
  const { token = '' } = useParams();
  const tokenKey = token.slice(0, 16);

  const nativeInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const wakeLockRef = useRef(null);
  const uploadingRef = useRef(false);

  const [eventInfo, setEventInfo] = useState(null);
  const [shooter, setShooter] = useState(null);
  const [authError, setAuthError] = useState('');
  const [loadingInfo, setLoadingInfo] = useState(true);

  const [liveMode, setLiveMode] = useState(false);
  const [facingMode, setFacingMode] = useState('environment');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const [shots, setShots] = useState([]);
  const [queueOpen, setQueueOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isCompressing, setIsCompressing] = useState(false);
  const [shutterFlash, setShutterFlash] = useState(false);

  // Register Service Worker for installable PWA shell
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  // Wake Lock API: keep mobile screen awake while photographer shoots
  useEffect(() => {
    let active = true;
    const requestWakeLock = async () => {
      try {
        if ('wakeLock' in navigator && document.visibilityState === 'visible') {
          wakeLockRef.current = await navigator.wakeLock.request('screen');
        }
      } catch {
        // Silently ignore unsupported or battery-saver denials
      }
    };

    requestWakeLock();
    const handleVisibility = () => {
      if (active && document.visibilityState === 'visible') requestWakeLock();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      wakeLockRef.current?.release?.().catch(() => {});
    };
  }, []);

  // Load event & shooter metadata
  useEffect(() => {
    let active = true;
    async function loadCaptureInfo() {
      setLoadingInfo(true);
      setAuthError('');
      try {
        const res = await fetch(`${API_BASE}/capture/info`, {
          headers: { 'X-Upload-Token': token },
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.message || 'Invalid or expired capture link.');
        }
        if (active) {
          setEventInfo(data.event);
          setShooter(data.shooter);
        }
      } catch (err) {
        if (active) setAuthError(err.message || 'Capture link unavailable.');
      } finally {
        if (active) setLoadingInfo(false);
      }
    }
    loadCaptureInfo();
    return () => {
      active = false;
    };
  }, [token]);

  // Hydrate offline queue from IndexedDB
  const reloadQueue = useCallback(async () => {
    try {
      const stored = await listShotsByToken(tokenKey);
      setShots(stored);
    } catch {
      // Ignore IndexedDB unavailable errors
    }
  }, [tokenKey]);

  useEffect(() => {
    reloadQueue();
  }, [reloadQueue]);

  // Upload a single queued record to POST /api/capture/upload
  const uploadShotRecord = useCallback(
    async (record) => {
      await updateShot(record.id, { status: 'uploading', error: '' });
      setShots((prev) =>
        prev.map((s) => (s.id === record.id ? { ...s, status: 'uploading', error: '' } : s))
      );

      const form = new FormData();
      form.append('photo', record.blob, record.filename || `shot-${record.createdAt}.jpg`);

      try {
        const res = await fetch(`${API_BASE}/capture/upload`, {
          method: 'POST',
          headers: { 'X-Upload-Token': token },
          body: form,
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.message || `Upload failed (HTTP ${res.status})`);
        }

        await updateShot(record.id, { status: 'uploaded', error: '' });
        setShots((prev) =>
          prev.map((s) => (s.id === record.id ? { ...s, status: 'uploaded', error: '' } : s))
        );

        if (data.eventStats?.totalPhotos !== undefined) {
          setEventInfo((prev) =>
            prev ? { ...prev, totalPhotos: data.eventStats.totalPhotos } : prev
          );
        }
        if (!data.duplicate) {
          setShooter((prev) =>
            prev ? { ...prev, uploadCount: (prev.uploadCount || 0) + 1 } : prev
          );
          toast.success('Shot uploaded & queued for AI!', { id: 'capture-upload-ok' });
        } else {
          toast('Duplicate shot skipped.', { icon: 'ℹ️' });
        }
        return true;
      } catch (err) {
        const msg = err.message || 'Network error';
        await updateShot(record.id, {
          status: 'failed',
          error: msg,
          attempts: (record.attempts || 0) + 1,
        });
        setShots((prev) =>
          prev.map((s) =>
            s.id === record.id
              ? { ...s, status: 'failed', error: msg, attempts: (s.attempts || 0) + 1 }
              : s
          )
        );
        return false;
      }
    },
    [token]
  );

  // Flush all pending shots sequentially when online
  const flushPendingQueue = useCallback(
    async ({ includeFailed = false } = {}) => {
      if (uploadingRef.current || !navigator.onLine) return;
      uploadingRef.current = true;
      try {
        const list = await listShotsByToken(tokenKey);
        const candidates = list
          .filter((s) => s.status === 'pending' || (includeFailed && s.status === 'failed'))
          .reverse(); // FIFO upload order

        for (const item of candidates) {
          if (!navigator.onLine) break;
          await uploadShotRecord(item);
        }
      } finally {
        uploadingRef.current = false;
      }
    },
    [tokenKey, uploadShotRecord]
  );

  // Monitor online/offline state and auto-retry pending queue on reconnect
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      toast.success('Back online — syncing pending shots…', { id: 'net-online' });
      flushPendingQueue({ includeFailed: true });
    };
    const onOffline = () => {
      setIsOnline(false);
      toast('Offline — shots saved safely on device.', { id: 'net-offline', icon: '📡' });
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [flushPendingQueue]);

  // Enqueue captured blob/file: compress + EXIF fix -> IndexedDB -> background upload
  const processAndQueueCapture = async (fileOrBlob, filename = 'capture.jpg') => {
    // Haptic feedback on capture
    navigator.vibrate?.(35);
    setShutterFlash(true);
    setTimeout(() => setShutterFlash(false), 140);

    setIsCompressing(true);
    try {
      const { blob, thumbDataUrl } = await compressAndFixOrientation(fileOrBlob, {
        maxEdge: 2500,
        quality: 0.85,
      });

      const record = {
        id: `shot-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        tokenKey,
        blob,
        thumbDataUrl,
        filename: filename.replace(/\.\w+$/, '') + '.jpg',
        status: 'pending',
        error: '',
        attempts: 0,
        createdAt: Date.now(),
      };

      await saveShot(record);
      setShots((prev) => [record, ...prev]);

      if (navigator.onLine) {
        flushPendingQueue();
      } else {
        toast('Saved offline — will upload automatically when online.', { icon: '💾' });
      }
    } catch {
      toast.error('Could not process photo. Please try again.');
    } finally {
      setIsCompressing(false);
    }
  };

  // Stop live getUserMedia stream
  const stopLiveCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setTorchSupported(false);
    setTorchOn(false);
  }, []);

  // Start live getUserMedia stream
  const startLiveCamera = useCallback(
    async (mode = facingMode) => {
      stopLiveCamera();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        const track = stream.getVideoTracks()[0];
        const caps = track?.getCapabilities?.();
        setTorchSupported(Boolean(caps?.torch));
      } catch {
        toast.error('Live camera unavailable — use Open Camera for native shooting.');
        setLiveMode(false);
      }
    },
    [facingMode, stopLiveCamera]
  );

  useEffect(() => {
    if (liveMode) {
      startLiveCamera(facingMode);
    } else {
      stopLiveCamera();
    }
    return () => stopLiveCamera();
  }, [liveMode, facingMode, startLiveCamera, stopLiveCamera]);

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks?.()[0];
    if (!track || !torchSupported) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch {
      toast.error('Flash toggle not supported on this device.');
    }
  };

  const handleLiveShutter = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (blob) processAndQueueCapture(blob, `live-${Date.now()}.jpg`);
      },
      'image/jpeg',
      0.92
    );
  };

  const pendingCount = shots.filter((s) => s.status === 'pending' || s.status === 'uploading').length;
  const uploadedCount = shots.filter((s) => s.status === 'uploaded').length;
  const failedCount = shots.filter((s) => s.status === 'failed').length;

  if (loadingInfo) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#141110] text-ivory">
        <Spinner size="lg" label="Opening shooter camera…" />
      </div>
    );
  }

  if (authError) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#141110] px-6 text-center text-ivory">
        <AlertCircle className="h-12 w-12 text-danger" />
        <h1 className="mt-4 font-serif text-3xl font-semibold">Link Unavailable</h1>
        <p className="mt-2 max-w-sm text-sm text-ivory/70">{authError}</p>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-dvh flex-col bg-[#141110] text-ivory select-none overflow-hidden">
      {/* Shutter Flash Effect */}
      <AnimatePresence>
        {shutterFlash && (
          <motion.div
            initial={{ opacity: 0.8 }}
            animate={{ opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="pointer-events-none fixed inset-0 z-50 bg-white"
          />
        )}
      </AnimatePresence>

      {/* Top HUD */}
      <header className="relative z-20 flex items-center justify-between gap-3 border-b border-white/10 bg-[#141110]/85 px-4 py-3 backdrop-blur-md">
        <div className="min-w-0">
          <p className="truncate font-serif text-base font-semibold text-ivory">
            {eventInfo?.eventName}
          </p>
          <p className="flex items-center gap-1.5 text-[11px] text-gold-light">
            <span>{shooter?.label}</span>
            <span className="text-ivory/40">·</span>
            <span className="text-ivory/70">{shooter?.uploadCount || 0} shots uploaded</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold',
              isOnline ? 'bg-success/25 text-[#9ee0b8]' : 'bg-danger/30 text-[#ffb4b4]'
            )}
          >
            {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {isOnline ? 'Online' : 'Offline'}
          </span>

          <button
            type="button"
            onClick={() => setQueueOpen(true)}
            className="relative inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 text-xs font-semibold text-ivory"
          >
            <Images className="h-3.5 w-3.5 text-gold-light" />
            <span>{shots.length}</span>
            {(pendingCount > 0 || failedCount > 0) && (
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  failedCount > 0 ? 'bg-danger' : 'bg-gold animate-pulse'
                )}
              />
            )}
          </button>
        </div>
      </header>

      {/* Main Viewfinder Stage */}
      <main className="relative flex flex-1 flex-col items-center justify-center overflow-hidden">
        {liveMode ? (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              className={cn(
                'h-full w-full object-cover',
                facingMode === 'user' && '-scale-x-100'
              )}
            />

            {/* Floating Camera Controls */}
            <div className="absolute right-4 top-4 flex flex-col gap-2.5">
              <button
                type="button"
                aria-label="Switch front or back camera"
                onClick={() =>
                  setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                }
                className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-black/55 text-ivory backdrop-blur-md"
              >
                <SwitchCamera className="h-5 w-5" />
              </button>

              {torchSupported && (
                <button
                  type="button"
                  aria-label="Toggle flash"
                  onClick={handleToggleTorch}
                  className={cn(
                    'flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md',
                    torchOn
                      ? 'border-gold bg-gold text-white'
                      : 'border-white/25 bg-black/55 text-ivory'
                  )}
                >
                  {torchOn ? <Zap className="h-5 w-5" /> : <ZapOff className="h-5 w-5" />}
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="flex max-w-sm flex-col items-center px-6 text-center space-y-6">
            <div className="flex h-28 w-28 items-center justify-center rounded-full border border-gold/40 bg-gold/10 shadow-[0_0_60px_rgba(201,162,39,0.18)]">
              <Camera className="h-12 w-12 text-gold-light" strokeWidth={1.4} />
            </div>
            <div className="space-y-2">
              <h1 className="font-serif text-3xl font-semibold text-ivory">
                Shoot &amp; Sync Live
              </h1>
              <p className="text-xs leading-relaxed text-ivory/70">
                Use your phone&apos;s native full-resolution camera or switch to Live View.
                Shots are auto-compressed and queued safely offline if Wi-Fi drops.
              </p>
            </div>

            <div className="grid w-full grid-cols-3 gap-2 text-center text-[11px]">
              <div className="rounded-xl border border-white/10 bg-white/5 py-2.5">
                <p className="font-serif text-lg font-semibold text-gold-light">{pendingCount}</p>
                <p className="text-ivory/60">Pending</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 py-2.5">
                <p className="font-serif text-lg font-semibold text-[#9ee0b8]">{uploadedCount}</p>
                <p className="text-ivory/60">Uploaded</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 py-2.5">
                <p className="font-serif text-lg font-semibold text-[#ffb4b4]">{failedCount}</p>
                <p className="text-ivory/60">Failed</p>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Shutter Bar */}
      <footer className="relative z-20 border-t border-white/10 bg-[#141110]/92 px-6 py-5 pb-safe backdrop-blur-md">
        <div className="mx-auto flex max-w-md items-center justify-between gap-4">
          {/* Toggle Live View vs Native Camera */}
          <button
            type="button"
            onClick={() => setLiveMode((prev) => !prev)}
            className="flex h-12 w-12 flex-col items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-[9px] font-medium text-ivory"
          >
            {liveMode ? <Camera className="h-4.5 w-4.5" /> : <SwitchCamera className="h-4.5 w-4.5" />}
            <span className="mt-0.5">{liveMode ? 'Native' : 'Live'}</span>
          </button>

          {/* Champagne Gold Shutter Button */}
          {liveMode ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={handleLiveShutter}
              disabled={isCompressing}
              aria-label="Capture photo"
              className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-gold-light bg-gold/20 p-1.5 shadow-[0_0_32px_rgba(201,162,39,0.45)]"
            >
              <span className="h-full w-full rounded-full bg-gold transition-colors active:bg-gold-light" />
            </motion.button>
          ) : (
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => nativeInputRef.current?.click()}
              disabled={isCompressing}
              className="flex h-16 flex-1 items-center justify-center gap-2.5 rounded-full bg-gold px-6 text-sm font-semibold text-white shadow-gold"
            >
              <Camera className="h-5 w-5" />
              <span>{isCompressing ? 'Optimizing…' : 'Open Camera'}</span>
            </motion.button>
          )}

          {/* Retry Failed Shortcut */}
          <button
            type="button"
            onClick={() => {
              if (failedCount > 0) flushPendingQueue({ includeFailed: true });
              else setQueueOpen(true);
            }}
            className="flex h-12 w-12 flex-col items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-[9px] font-medium text-ivory"
          >
            <RefreshCw className={cn('h-4.5 w-4.5', pendingCount > 0 && 'animate-spin text-gold-light')} />
            <span className="mt-0.5">{failedCount > 0 ? 'Retry' : 'Queue'}</span>
          </button>
        </div>

        <input
          ref={nativeInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) processAndQueueCapture(file, file.name);
            e.target.value = '';
          }}
        />
      </footer>

      {/* Offline Queue Slide-Over Drawer */}
      <AnimatePresence>
        {queueOpen && (
          <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/65 backdrop-blur-xs">
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.25 }}
              className="max-h-[80dvh] rounded-t-3xl border-t border-white/15 bg-[#1c1917] p-5 text-ivory"
            >
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="font-serif text-xl font-semibold">Upload Queue</h2>
                  <p className="text-[11px] text-ivory/60">
                    {pendingCount} pending · {uploadedCount} uploaded · {failedCount} failed
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {failedCount > 0 && (
                    <Button
                      size="sm"
                      leftIcon={RotateCcw}
                      onClick={() => flushPendingQueue({ includeFailed: true })}
                    >
                      Retry all
                    </Button>
                  )}
                  <button
                    type="button"
                    onClick={() => setQueueOpen(false)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/10"
                  >
                    <X className="h-4.5 w-4.5" />
                  </button>
                </div>
              </div>

              <div className="max-h-[55dvh] space-y-2 overflow-y-auto pr-1">
                {shots.length === 0 ? (
                  <p className="py-10 text-center text-xs text-ivory/50">
                    No shots captured on this device yet.
                  </p>
                ) : (
                  shots.map((shot) => (
                    <div
                      key={shot.id}
                      className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-2"
                    >
                      <img
                        src={shot.thumbDataUrl}
                        alt="Captured shot"
                        className="h-12 w-12 shrink-0 rounded-lg object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium">{shot.filename}</p>
                        <p className="text-[10px] text-ivory/60">
                          {shot.status === 'uploaded' && 'Uploaded to gallery'}
                          {shot.status === 'uploading' && 'Uploading…'}
                          {shot.status === 'pending' && 'Saved offline — waiting'}
                          {shot.status === 'failed' && (shot.error || 'Upload failed')}
                        </p>
                      </div>
                      <Badge
                        size="sm"
                        variant={
                          shot.status === 'uploaded'
                            ? 'success'
                            : shot.status === 'failed'
                              ? 'danger'
                              : 'gold'
                        }
                      >
                        {shot.status === 'uploaded' && <CheckCircle2 className="h-3 w-3" />}
                        {shot.status === 'pending' && <Clock className="h-3 w-3" />}
                        {shot.status === 'failed' && <AlertCircle className="h-3 w-3" />}
                        {shot.status}
                      </Badge>
                    </div>
                  ))
                )}
              </div>

              {uploadedCount > 0 && (
                <div className="mt-4 flex justify-end border-t border-white/10 pt-3">
                  <button
                    type="button"
                    onClick={async () => {
                      await clearUploadedShots(tokenKey);
                      reloadQueue();
                    }}
                    className="inline-flex items-center gap-1.5 text-xs text-ivory/65 hover:text-ivory"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear uploaded history
                  </button>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default CapturePage;
