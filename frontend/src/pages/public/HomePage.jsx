import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ScanFace,
  QrCode,
  Sparkles,
  Camera,
  ShieldCheck,
  Zap,
  Heart,
  ImagePlus,
  BellRing,
} from 'lucide-react';
import toast from 'react-hot-toast';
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
  Modal,
  PhotoCardSkeleton,
  Spinner,
} from '@/components/ui';

const highlights = [
  {
    icon: ScanFace,
    title: 'Instant AI Face Search',
    description:
      'Guests take a quick selfie in their mobile browser and discover every candid moment they appear in within seconds.',
  },
  {
    icon: QrCode,
    title: 'Zero-Login QR Galleries',
    description:
      'Print elegant champagne-gold table cards. Guests scan once, browse effortlessly, and save favorites without creating accounts.',
  },
  {
    icon: Zap,
    title: 'Live Socket.IO Indexing',
    description:
      'Upload wedding bursts straight from the reception. BullMQ and InsightFace index new faces in real time as guests celebrate.',
  },
];

export function HomePage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [showSkeletons, setShowSkeletons] = useState(false);

  return (
    <div className="editorial-grid-bg">
      {/* Editorial Hero Section */}
      <section className="mx-auto max-w-7xl px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:px-8 lg:pb-28 lg:pt-24">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-16">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-7 lg:col-span-6"
          >
            <Badge variant="gold" icon={Sparkles}>
              Editorial Wedding Photo SaaS
            </Badge>

            <h1 className="font-serif text-4xl font-semibold leading-[1.1] text-charcoal sm:text-5xl lg:text-[3.6rem]">
              Every cherished frame,{' '}
              <span className="italic text-gold">found in a heartbeat.</span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-muted sm:text-lg">
              SnapMemories pairs luxury wedding galleries with private, effortless
              AI face search. Photographers deliver magic faster; guests find every
              portrait from a single QR scan.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link to="/register">
                <Button size="lg" rightIcon={ArrowRight}>
                  Create Your Studio
                </Button>
              </Link>
              <Link to="/g/aarav-ananya">
                <Button variant="outline" size="lg" leftIcon={ScanFace}>
                  Try Guest Experience
                </Button>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-4 text-xs font-medium text-muted">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-gold" />
                Private vector indexing
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Camera className="h-4 w-4 text-gold" />
                Built for multi-photographer studios
              </span>
            </div>
          </motion.div>

          {/* Editorial Frame Composition */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="relative lg:col-span-6"
          >
            <div className="relative mx-auto max-w-lg">
              <div className="overflow-hidden rounded-[2rem] border border-border bg-cream p-3 shadow-elevated">
                <div className="relative flex aspect-[4/5] flex-col justify-between overflow-hidden rounded-[1.5rem] bg-gradient-to-br from-blush via-[#f7ece7] to-[#e9d5b8] p-7">
                  <div className="flex items-center justify-between">
                    <Badge variant="charcoal" size="sm">
                      Aarav &amp; Ananya
                    </Badge>
                    <span className="rounded-full bg-white/75 px-3 py-1 text-[11px] font-semibold text-charcoal backdrop-blur-sm">
                      1,248 Photos
                    </span>
                  </div>

                  <div className="flex flex-col items-center justify-center text-center">
                    <div className="mb-4 flex h-18 w-18 items-center justify-center rounded-full border border-white/70 bg-white/45 text-charcoal shadow-soft backdrop-blur-md">
                      <Heart className="h-8 w-8 fill-gold/25 text-gold" strokeWidth={1.5} />
                    </div>
                    <p className="font-serif text-3xl font-medium italic text-charcoal sm:text-4xl">
                      Udaipur Palace
                    </p>
                    <p className="mt-2 text-xs font-medium uppercase tracking-[0.2em] text-charcoal/70">
                      December Edition · Live Gallery
                    </p>
                  </div>

                  <div className="glass-card flex items-center justify-between rounded-2xl px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold text-white shadow-gold">
                        <ScanFace className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-charcoal">
                          34 matching photos found
                        </p>
                        <p className="text-[11px] text-muted">
                          AI face match completed in 0.4s
                        </p>
                      </div>
                    </div>
                    <Badge variant="success" size="sm">
                      Ready
                    </Badge>
                  </div>
                </div>
              </div>

              {/* Floating secondary card */}
              <div className="glass-card -bottom-6 -left-4 mt-4 flex items-center gap-3 rounded-2xl px-4 py-3 sm:absolute sm:mt-0 sm:max-w-[230px]">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-charcoal text-gold">
                  <QrCode className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-charcoal">Scan Table QR</p>
                  <p className="text-[11px] text-muted">No app install or login</p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="grid gap-6 md:grid-cols-3">
          {highlights.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.title} hoverable padding="lg">
                <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-blush-deep/35 bg-blush-soft text-gold">
                  <Icon className="h-5.5 w-5.5" strokeWidth={1.75} />
                </div>
                <CardHeader className="p-0 pb-2">
                  <CardTitle>{item.title}</CardTitle>
                </CardHeader>
                <CardDescription>{item.description}</CardDescription>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Interactive Design System Preview Section */}
      <section className="border-t border-border/80 bg-cream/60 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <Badge variant="blush">UI Foundation</Badge>
              <h2 className="mt-3 font-serif text-3xl font-semibold text-charcoal sm:text-4xl">
                Design System Showcase
              </h2>
              <p className="mt-2 max-w-xl text-sm text-muted">
                Every reusable component in <code>src/components/ui</code> styled with ivory,
                charcoal, champagne gold, blush, Playfair Display, and Inter.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Button
                variant="outline"
                size="sm"
                leftIcon={BellRing}
                onClick={() => toast.success('Gallery link copied to clipboard!')}
              >
                Trigger Toast
              </Button>
              <Button size="sm" onClick={() => setModalOpen(true)}>
                Open Modal
              </Button>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Buttons, Badges &amp; Inputs</CardTitle>
                <CardDescription>
                  Interactive variants with accessible focus states and Framer Motion feedback.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex flex-wrap gap-2.5">
                  <Button variant="gold" size="sm">Primary Gold</Button>
                  <Button variant="outline" size="sm">Outline</Button>
                  <Button variant="ghost" size="sm">Ghost</Button>
                  <Button variant="charcoal" size="sm">Charcoal</Button>
                  <Button variant="gold" size="sm" isLoading loadingText="Indexing…" />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="gold" dot>AI Indexed</Badge>
                  <Badge variant="blush">Editorial</Badge>
                  <Badge variant="success" dot>Live</Badge>
                  <Badge variant="warning">Processing</Badge>
                  <Badge variant="outline">Draft</Badge>
                  <Spinner size="sm" />
                </div>

                <Input
                  label="Wedding Gallery Title"
                  placeholder="e.g., Meera & Kabir — Jaipur Palace"
                  helperText="Guests will see this title when scanning the table QR code."
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>Skeleton &amp; Empty States</CardTitle>
                  <CardDescription>
                    Toggle between live loading skeletons and editorial empty states.
                  </CardDescription>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowSkeletons((prev) => !prev)}
                >
                  {showSkeletons ? 'Show Empty' : 'Show Skeleton'}
                </Button>
              </CardHeader>
              <CardContent>
                {showSkeletons ? (
                  <div className="grid grid-cols-2 gap-3">
                    <PhotoCardSkeleton />
                    <PhotoCardSkeleton />
                  </div>
                ) : (
                  <EmptyState
                    compact
                    icon={ImagePlus}
                    title="No photos uploaded yet"
                    description="Drag & drop wedding highlights to begin instant AI face indexing."
                    actionLabel="Preview Upload Route"
                    onAction={() => toast('Navigate to /dashboard/events/demo-01/upload', { icon: '📸' })}
                  />
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Share Wedding Gallery"
        description="Send guests straight to the mobile-first QR experience."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setModalOpen(false);
                toast.success('Invitation modal action confirmed!');
              }}
            >
              Copy Guest Link
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Public Guest URL"
            readOnly
            value="https://snapmemories.ai/g/aarav-ananya"
          />
          <p className="text-xs leading-relaxed text-muted">
            Guests never need a password or app download. Opening this URL launches the
            editorial gallery with optional selfie-based AI face search.
          </p>
        </div>
      </Modal>
    </div>
  );
}

export default HomePage;
