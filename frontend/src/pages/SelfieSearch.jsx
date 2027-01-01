import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  Check,
  Images,
  Lock,
  ScanFace,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  AlertCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/services/api';
import { MyPhotos } from '@/components/guest/MyPhotos';
import { Badge, Button, Card, EmptyState } from '@/components/ui';
import { cn } from '@/lib/cn';

const SELFIE_TIPS = [
  'Face the camera directly with soft front lighting',
  'Make sure only your face is inside the oval',
  'Remove sunglasses, masks, or heavy shadows',
  'Keep your expression relaxed or naturally smiling',
];

const SCAN_MESSAGES = [
  'Checking selfie clarity…',
  'Extracting encrypted facial signature…',
  'Searching wedding memories…',
  'Sorting your best matches…',
];

const DEMO_SELFIE_MATCHES = [
  {
    id: 'demo-m1',
    imageUrl: 'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1200&q=80',
    thumbnailUrl: 'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=700&q=80',
    originalName: 'Golden Hour Portrait.jpg',
    matchPercent: 97,
    similarityScore: 0.97,
  },
  {
    id: 'demo-m2',
    imageUrl: 'https://images.unsplash.com/photo-1606800052052-a08af7148866?auto=format&fit=crop&w=1200&q=80',
    thumbnailUrl: 'https://images.unsplash.com/photo-1606800052052-a08af7148866?auto=format&fit=crop&w=700&q=80',
    originalName: 'Ceremony Vows.jpg',
    matchPercent: 94,
    similarityScore: 0.94,
  },
  {
    id: 'demo-m3',
    imageUrl: 'https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=1200&q=80',
    thumbnailUrl: 'https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=700&q=80',
    originalName: 'Mandap Moments.jpg',
    matchPercent: 91,
    similarityScore: 0.91,
  },
  {
    id: 'demo-m4',
    imageUrl: 'https://images.unsplash.com/photo-1520854221256-17451cc331bf?auto=format&fit=crop&w=1200&q=80',
    thumbnailUrl: 'https://images.unsplash.com/photo-1520854221256-17451cc331bf?auto=format&fit=crop&w=700&q=80',
    originalName: 'Champagne Toast.jpg',
    matchPercent: 88,
    similarityScore: 0.88,
  },
];

export function SelfieSearch() {
  const {
    qrToken,
    event,
    accessError,
    isDemo,
    favoriteIds,
    toggleFavorite,
    guestName,
  } = useOutletContext();

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);

  const privateOnlyYou = !isDemo && event?.settings?.privateOnlyYou !== false;
  const [step, setStep] = useState(1); // 1: consent, 2: capture, 3: scanning, 4: results
  const [consentChecked, setConsentChecked] = useState(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [capturedFile, setCapturedFile] = useState(null);
  const [scanError, setScanError] = useState('');
  const [scanMsgIdx, setScanMsgIdx] = useState(0);

  const [results, setResults] = useState([]);
  const [deletionToken, setDeletionToken] = useState('');
  const [allowDownload, setAllowDownload] = useState(true);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [stopCamera, previewUrl]);

  // Cycle animated scanning status labels
  useEffect(() => {
    if (step !== 3) return undefined;
    const timer = setInterval(() => {
      setScanMsgIdx((prev) => (prev + 1) % SCAN_MESSAGES.length);
    }, 1100);
    return () => clearInterval(timer);
  }, [step]);

  const startCamera = async () => {
    setCameraError('');
    setScanError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access is not supported in this browser.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 720 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError(
        'Camera permission was denied or unavailable. You can upload a selfie from your gallery instead.'
      );
      setCameraActive(false);
    }
  };

  const handleCapture = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const width = video.videoWidth || 720;
    const height = video.videoHeight || 960;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    // Mirror horizontally so saved selfie matches front-camera preview
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], 'guest-selfie.jpg', { type: 'image/jpeg' });
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(URL.createObjectURL(blob));
        setCapturedFile(file);
        setScanError('');
        stopCamera();
      },
      'image/jpeg',
      0.92
    );
  };

  const handleFileUpload = (file) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Please upload a JPG, PNG, or WebP selfie.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Selfie must be under 10 MB.');
      return;
    }
    stopCamera();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));
    setCapturedFile(file);
    setScanError('');
  };

  const handleRunSearch = async () => {
    if (!capturedFile) {
      toast.error('Please take or upload a selfie first.');
      return;
    }

    setStep(3);
    setScanError('');
    setScanMsgIdx(0);

    // Demo gallery preview (/g/aarav-ananya, etc.): simulate scan locally
    if (isDemo) {
      setTimeout(() => {
        setResults(DEMO_SELFIE_MATCHES);
        setDeletionToken('');
        setAllowDownload(true);
        toast.success('Demo preview — showing sample matched photos.');
        setStep(4);
      }, 1500);
      return;
    }

    const formData = new FormData();
    formData.append('qrToken', qrToken);
    formData.append('consentAccepted', 'true');
    formData.append('guestName', guestName || '');
    formData.append('selfie', capturedFile);

    try {
      const { data } = await api.post('/ai/search', formData, {
        timeout: 120000, // allow free-tier AI service cold start (up to ~70s) + matching
        skipErrorToast: true,
        skipAuthRedirect: true,
      });

      setResults(data.results || []);
      setDeletionToken(data.deletionToken || '');
      setAllowDownload(data.event?.allowDownload ?? event?.settings?.allowDownload ?? true);
      try {
        sessionStorage.setItem(
          `snapmemories_matched_photos_${qrToken}`,
          JSON.stringify(data.results || [])
        );
        sessionStorage.setItem(
          `snapmemories_selfie_session_${qrToken}`,
          JSON.stringify({
            deletionToken: data.deletionToken || '',
            matchedCount: data.count || 0,
            searchedAt: new Date().toISOString(),
          })
        );
      } catch {
        // Ignore storage failures
      }
      setStep(4);
    } catch (err) {
      const msg =
        err.friendlyMessage ||
        'Could not complete selfie search. Please try another photo.';
      setScanError(msg);
      toast.error(msg);
      setStep(2);
    }
  };

  const handleResetToCapture = () => {
    setCapturedFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
    setScanError('');
    setStep(2);
  };

  const handleDataDeleted = () => {
    try {
      sessionStorage.removeItem(`snapmemories_selfie_session_${qrToken}`);
      sessionStorage.removeItem(`snapmemories_matched_photos_${qrToken}`);
    } catch {
      // Ignore
    }
    setResults([]);
    setDeletionToken('');
    setCapturedFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
    setConsentChecked(false);
    setStep(1);
  };

  if (accessError) {
    return (
      <div className="px-4 py-12">
        <EmptyState
          icon={Lock}
          title="Face Search Unavailable"
          description={accessError.message}
        />
      </div>
    );
  }

  if (event?.settings?.faceSearchEnabled === false && !privateOnlyYou) {
    return (
      <div className="px-4 py-12">
        <EmptyState
          icon={ScanFace}
          title="Selfie Search Is Disabled"
          description="The photographer has turned off AI face search for this event. You can still browse all wedding photos."
          compact
        >
          <Link to={`/g/${qrToken}`}>
            <Button leftIcon={Images}>Browse All Photos</Button>
          </Link>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Compact Step Indicator (Steps 1–3) */}
      {step < 4 && (
        <div className="mb-6 flex items-center justify-center gap-2 text-[11px] font-semibold">
          {['Consent', 'Selfie', 'Scan', 'Matches'].map((label, idx) => {
            const num = idx + 1;
            const active = step === num;
            const done = step > num;
            return (
              <div key={label} className="flex items-center gap-2">
                <span
                  className={cn(
                    'inline-flex h-6 items-center gap-1 rounded-full px-2.5 transition-colors',
                    active
                      ? 'bg-gold text-white shadow-gold'
                      : done
                        ? 'bg-success-bg text-success'
                        : 'bg-ivory-dark text-muted'
                  )}
                >
                  {done ? <Check className="h-3 w-3" /> : num}
                  <span className="hidden sm:inline">{label}</span>
                </span>
                {idx < 3 && <span className="h-px w-4 bg-border-strong" />}
              </div>
            );
          })}
        </div>
      )}

      <AnimatePresence mode="wait">
        {/* ================================================================= */}
        {/* STEP 1: PRIVACY & CONSENT                                         */}
        {/* ================================================================= */}
        {step === 1 && (
          <motion.div
            key="step-consent"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.28 }}
          >
            <Card variant="white" padding="lg" className="space-y-6">
              <div className="text-center space-y-2.5">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-gold/35 bg-gold-subtle text-gold shadow-soft">
                  <ShieldCheck className="h-7 w-7" strokeWidth={1.7} />
                </div>
                <Badge variant="gold" size="sm">Privacy First</Badge>
                <h1 className="font-serif text-3xl font-semibold text-charcoal">
                  Find your wedding photos
                </h1>
                <p className="mx-auto max-w-md text-sm leading-relaxed text-muted">
                  Before we scan your selfie, here&apos;s exactly how your face data is handled in plain language.
                </p>
              </div>

              <div className="space-y-3 rounded-2xl border border-border bg-ivory/80 p-5 text-sm">
                <div className="flex items-start gap-3">
                  <ScanFace className="mt-0.5 h-4.5 w-4.5 shrink-0 text-gold" />
                  <p className="text-charcoal/85">
                    <strong className="text-charcoal">One-time use:</strong> We temporarily
                    convert your selfie into a math vector only to find your photos in{' '}
                    <strong>{event?.eventName || 'this wedding gallery'}</strong>.
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <Sparkles className="mt-0.5 h-4.5 w-4.5 shrink-0 text-gold" />
                  <p className="text-charcoal/85">
                    <strong className="text-charcoal">Zero retention:</strong> Your selfie
                    image and face vector are processed in memory and{' '}
                    <strong>immediately discarded</strong> — never stored, sold, or reused across other events.
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <Trash2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-gold" />
                  <p className="text-charcoal/85">
                    <strong className="text-charcoal">Instant deletion:</strong> A minimal
                    consent record (timestamp, event, purpose) is logged. You can erase it
                    anytime with one tap on &ldquo;Delete my face data&rdquo;.
                  </p>
                </div>
              </div>

              {/* Required Consent Checkbox */}
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-cream p-4 transition-colors hover:border-gold/60">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5 h-4.5 w-4.5 rounded border-border-strong accent-gold"
                />
                <span className="text-xs leading-relaxed text-charcoal/90 sm:text-sm">
                  {privateOnlyYou
                    ? 'I agree to the one-time use of my selfie solely to unlock only the photos I appear in. No other guest photos are shown.'
                    : 'I agree to the one-time use of my selfie solely to find my photos in this event gallery. I understand I can browse all photos instead without using face search.'}
                </span>
              </label>

              <div className="flex flex-col gap-3 sm:flex-row">
                <Button
                  size="lg"
                  fullWidth
                  disabled={!consentChecked}
                  onClick={() => setStep(2)}
                  leftIcon={ScanFace}
                >
                  I Agree &amp; Continue
                </Button>
                {!privateOnlyYou && (
                  <Link to={`/g/${qrToken}`} className="sm:w-auto">
                    <Button variant="outline" size="lg" fullWidth>
                      Browse All Instead
                    </Button>
                  </Link>
                )}
              </div>
            </Card>
          </motion.div>
        )}

        {/* ================================================================= */}
        {/* STEP 2: CAMERA CAPTURE (OVAL GUIDE) OR UPLOAD                     */}
        {/* ================================================================= */}
        {step === 2 && (
          <motion.div
            key="step-capture"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.28 }}
          >
            <Card variant="white" padding="lg" className="space-y-6">
              <div className="text-center space-y-1.5">
                <h2 className="font-serif text-3xl font-semibold text-charcoal">
                  Take a quick selfie
                </h2>
                <p className="text-xs text-muted sm:text-sm">
                  Center your face inside the golden oval or upload a solo photo.
                </p>
              </div>

              {(scanError || cameraError) && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger-bg px-4 py-3 text-xs font-medium text-danger"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{scanError || cameraError}</span>
                </div>
              )}

              {/* Viewfinder / Preview Frame */}
              <div className="relative mx-auto aspect-[3/4] max-w-[320px] overflow-hidden rounded-[2rem] border-2 border-border bg-charcoal shadow-elevated">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Your selfie preview"
                    className="h-full w-full object-cover"
                  />
                ) : cameraActive ? (
                  <>
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="h-full w-full -scale-x-100 object-cover"
                    />
                    {/* Champagne-Gold Face-Guide Oval Overlay */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    >
                      <div className="h-[62%] w-[64%] rounded-[50%] border-[3px] border-dashed border-gold-light shadow-[0_0_0_999px_rgba(28,25,23,0.45)]" />
                    </div>
                  </>
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center text-ivory">
                    <div className="flex h-28 w-24 items-center justify-center rounded-[50%] border-2 border-dashed border-gold-light/70 bg-white/5">
                      <Camera className="h-8 w-8 text-gold-light" strokeWidth={1.5} />
                    </div>
                    <p className="text-xs text-ivory/75">
                      Ready to find every frame you appear in?
                    </p>
                    <Button size="sm" leftIcon={Camera} onClick={startCamera}>
                      Enable Camera
                    </Button>
                  </div>
                )}

                <canvas ref={canvasRef} className="hidden" />
              </div>

              {/* Action Controls */}
              <div className="flex flex-wrap items-center justify-center gap-3">
                {previewUrl ? (
                  <>
                    <Button variant="outline" onClick={handleResetToCapture}>
                      Retake
                    </Button>
                    <Button size="lg" leftIcon={ScanFace} onClick={handleRunSearch}>
                      Find My Photos
                    </Button>
                  </>
                ) : cameraActive ? (
                  <>
                    <Button variant="outline" onClick={stopCamera}>
                      Cancel
                    </Button>
                    <Button size="lg" leftIcon={Camera} onClick={handleCapture}>
                      Capture Selfie
                    </Button>
                  </>
                ) : (
                  <>
                    <Button leftIcon={Camera} onClick={startCamera}>
                      Use Camera
                    </Button>
                    <Button
                      variant="outline"
                      leftIcon={Upload}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Upload Selfie
                    </Button>
                  </>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="user"
                  className="hidden"
                  onChange={(e) => {
                    handleFileUpload(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </div>

              {/* Tips List */}
              <div className="rounded-2xl border border-border/80 bg-ivory/80 p-4">
                <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-charcoal">
                  Tips for the best matches
                </p>
                <ul className="grid gap-2 text-xs text-muted sm:grid-cols-2">
                  {SELFIE_TIPS.map((tip) => (
                    <li key={tip} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Card>
          </motion.div>
        )}

        {/* ================================================================= */}
        {/* STEP 3: ANIMATED "SCANNING FACES..." STATE                        */}
        {/* ================================================================= */}
        {step === 3 && (
          <motion.div
            key="step-scanning"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="py-10 text-center"
          >
            <Card variant="white" padding="lg" className="space-y-6">
              <div className="relative mx-auto h-44 w-44">
                {/* Pulsing outer rings */}
                <motion.div
                  animate={{ scale: [1, 1.18, 1], opacity: [0.55, 0.1, 0.55] }}
                  transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute inset-0 rounded-full border-2 border-gold"
                />
                <div className="relative h-full w-full overflow-hidden rounded-full border-4 border-gold/70 bg-ivory-dark shadow-elevated">
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt="Scanning your selfie"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <ScanFace className="h-12 w-12 text-gold" />
                    </div>
                  )}

                  {/* Sweeping scan line */}
                  <motion.div
                    animate={{ top: ['0%', '96%', '0%'] }}
                    transition={{ duration: 2.1, repeat: Infinity, ease: 'easeInOut' }}
                    className="absolute inset-x-0 h-1 bg-gradient-to-r from-transparent via-gold-light to-transparent shadow-[0_0_16px_rgba(201,162,39,0.95)]"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <h2 className="font-serif text-3xl font-semibold text-charcoal">
                  Scanning faces…
                </h2>
                <p className="text-sm font-medium text-gold">
                  {SCAN_MESSAGES[scanMsgIdx]}
                </p>
                <p className="text-xs text-muted">
                  Your selfie stays strictly in memory and is deleted right after matching.
                </p>
              </div>
            </Card>
          </motion.div>
        )}

        {/* ================================================================= */}
        {/* STEP 4: RESULTS (MyPhotos.jsx)                                    */}
        {/* ================================================================= */}
        {step === 4 && (
          <motion.div
            key="step-results"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
          >
            <MyPhotos
              qrToken={qrToken}
              results={results}
              allowDownload={allowDownload}
              privateOnlyYou={privateOnlyYou}
              deletionToken={deletionToken}
              favoriteIds={favoriteIds}
              onToggleFavorite={toggleFavorite}
              onTryAgain={handleResetToCapture}
              onDataDeleted={handleDataDeleted}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default SelfieSearch;
