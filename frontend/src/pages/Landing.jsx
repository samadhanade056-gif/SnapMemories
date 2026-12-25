import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  Heart,
  ImagePlus,
  Layers,
  Pause,
  Play,
  QrCode,
  Radio,
  ScanFace,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  UploadCloud,
  Users,
  Zap,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, Input, Textarea } from '@/components/ui';
import { cn } from '@/lib/cn';

/* -------------------------------------------------------------------------- */
/* Curated Unsplash Wedding Photography Placeholders                          */
/* -------------------------------------------------------------------------- */
const IMAGES = {
  heroBg:
    'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=2000&q=80',
  selfieAvatar:
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80',
  groupWedding:
    'https://images.unsplash.com/photo-1511285560929-80b456fea0bc?auto=format&fit=crop&w=1400&q=80',
  ceremony1:
    'https://images.unsplash.com/photo-1606800052052-a08af7148866?auto=format&fit=crop&w=900&q=80',
  ceremony2:
    'https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=900&q=80',
  ceremony3:
    'https://images.unsplash.com/photo-1465495976277-4387d4b0b4c6?auto=format&fit=crop&w=900&q=80',
  ceremony4:
    'https://images.unsplash.com/photo-1522673607200-164d1b6ce486?auto=format&fit=crop&w=900&q=80',
  reception1:
    'https://images.unsplash.com/photo-1520854221256-17451cc331bf?auto=format&fit=crop&w=900&q=80',
  reception2:
    'https://images.unsplash.com/photo-1529636798458-92182e662485?auto=format&fit=crop&w=900&q=80',
  portrait1:
    'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=300&q=80',
  portrait2:
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80',
  portrait3:
    'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=300&q=80',
};

/* -------------------------------------------------------------------------- */
/* Reusable Scroll-Reveal Animation Presets                                   */
/* -------------------------------------------------------------------------- */
const reveal = {
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.18 },
  transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] },
};

/* -------------------------------------------------------------------------- */
/* Data                                                                       */
/* -------------------------------------------------------------------------- */
const steps = [
  {
    number: '01',
    icon: UploadCloud,
    title: 'Upload',
    description:
      'Drop hundreds of ceremony or reception photos straight from your laptop or studio workflow into Cloudinary.',
  },
  {
    number: '02',
    icon: ScanFace,
    title: 'AI Detects',
    description:
      'InsightFace and BullMQ workers detect every face in the background and index encrypted embeddings in Qdrant.',
  },
  {
    number: '03',
    icon: QrCode,
    title: 'Scan QR',
    description:
      'Place champagne-gold QR cards on dinner tables. Guests scan with their phone camera — no app or login needed.',
  },
  {
    number: '04',
    icon: Sparkles,
    title: 'Find Photos',
    description:
      'One quick selfie returns every candid smile, group toast, and dance-floor moment they appear in within a second.',
  },
];

const detectedFaces = [
  {
    id: 'face-1',
    label: 'Bride · Ananya',
    confidence: '99.4%',
    boxClass: 'top-[22%] left-[25%] w-[16%] h-[27%]',
    matches: 142,
  },
  {
    id: 'face-2',
    label: 'Groom · Aarav',
    confidence: '98.9%',
    boxClass: 'top-[19%] left-[44%] w-[16%] h-[28%]',
    matches: 138,
  },
  {
    id: 'face-3',
    label: 'Guest · Priya',
    confidence: '97.8%',
    boxClass: 'top-[26%] left-[64%] w-[14%] h-[24%]',
    matches: 29,
  },
];

const liveFeedPool = [
  {
    id: 'live-1',
    moment: 'Golden Hour Vows',
    time: 'Just now',
    faces: 4,
    uploader: 'Camera A · Rohan',
    image: IMAGES.ceremony1,
  },
  {
    id: 'live-2',
    moment: 'Mandap Laughter',
    time: '12s ago',
    faces: 7,
    uploader: 'Camera B · Mira',
    image: IMAGES.ceremony2,
  },
  {
    id: 'live-3',
    moment: 'Aisle Celebration',
    time: '28s ago',
    faces: 12,
    uploader: 'Camera A · Rohan',
    image: IMAGES.ceremony3,
  },
  {
    id: 'live-4',
    moment: 'Champagne Toast',
    time: '45s ago',
    faces: 6,
    uploader: 'Camera C · Dev',
    image: IMAGES.reception1,
  },
  {
    id: 'live-5',
    moment: 'Twilight First Dance',
    time: '1m ago',
    faces: 9,
    uploader: 'Camera B · Mira',
    image: IMAGES.ceremony4,
  },
];

const photographerFeatures = [
  {
    icon: Layers,
    title: 'Bulk Smart Uploads',
    description:
      'Queue thousands of high-res frames concurrently with automatic Cloudinary optimization and ceremony tagging.',
  },
  {
    icon: ShieldCheck,
    title: 'Isolated Event Privacy',
    description:
      'Every wedding lives in its own filtered Qdrant vector namespace so guest selfies never cross between events.',
  },
  {
    icon: QrCode,
    title: 'Branded QR Table Kits',
    description:
      'Download print-ready ivory and champagne-gold table cards matching your studio logo and couple monogram.',
  },
  {
    icon: Zap,
    title: 'Live Socket.IO Indexing',
    description:
      'Watch uploads turn from "Queued" to "AI Indexed" in real time while guests browse fresh reception photos.',
  },
  {
    icon: BarChart3,
    title: 'Guest Engagement Insights',
    description:
      'See selfie searches, top downloaded portraits, peak QR scan hours, and shareable client recap metrics.',
  },
  {
    icon: CreditCard,
    title: 'Razorpay Subscriptions',
    description:
      'Automated INR billing, GST-ready invoices, and effortless plan upgrades right as your wedding season grows.',
  },
];

const guestScreens = [
  {
    id: 'scan',
    step: 'Step 1 of 4',
    title: 'Scan & Enter Instantly',
    caption: 'A luxury editorial welcome cover tailored to the couple — zero passwords, zero app store downloads.',
    badge: 'Table QR Card',
    image: IMAGES.ceremony1,
    overlayType: 'welcome',
  },
  {
    id: 'selfie',
    step: 'Step 2 of 4',
    title: 'Snap One Quick Selfie',
    caption: 'Privacy-first in-browser selfie capture converts to a temporary vector and is never added to public galleries.',
    badge: 'Private Search',
    image: IMAGES.selfieAvatar,
    overlayType: 'selfie',
  },
  {
    id: 'results',
    step: 'Step 3 of 4',
    title: 'Every Moment, Found',
    caption: 'Within 400ms, guests see a curated grid of every candid, portrait, and family frame they appear in.',
    badge: '34 Matches Found',
    image: IMAGES.ceremony2,
    overlayType: 'results',
  },
  {
    id: 'save',
    step: 'Step 4 of 4',
    title: 'Save & Share in HD',
    caption: 'Heart favorites, download crisp originals, or share straight to WhatsApp and Instagram stories.',
    badge: 'One-Tap Download',
    image: IMAGES.reception1,
    overlayType: 'save',
  },
];

const pricingPlans = [
  {
    id: 'starter',
    name: 'Starter',
    monthly: 1499,
    yearly: 1199,
    description: 'Ideal for independent photographers delivering intimate weddings.',
    cta: 'Start Free',
    features: [
      'Up to 3 active wedding events',
      '10,000 AI-indexed photos',
      'Printable QR gallery cards',
      'Guest mobile gallery & downloads',
      'Email support',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    monthly: 3999,
    yearly: 3199,
    popular: true,
    description: 'Everything growing wedding studios need for multi-day destination shoots.',
    cta: 'Start Free Trial',
    features: [
      'Unlimited wedding events',
      '75,000 AI-indexed photos',
      'Live Socket.IO reception feed',
      'Custom studio branding & domain',
      'Guest engagement analytics',
      'Priority BullMQ AI queue',
    ],
  },
  {
    id: 'studio',
    name: 'Studio',
    monthly: 8999,
    yearly: 7199,
    description: 'High-volume photography teams running parallel weddings every weekend.',
    cta: 'Contact Sales',
    features: [
      'Up to 10 photographer seats',
      '250,000 AI-indexed photos',
      'Dedicated AI processing lane',
      'White-label client portals',
      'Razorpay invoice & GST reports',
      'Dedicated success manager',
    ],
  },
];

const testimonials = [
  {
    quote:
      'At a 600-guest Udaipur wedding, guests were literally finding their reception portraits before the dessert course ended. Couples now ask for SnapMemories by name.',
    name: 'Rohan Malhotra',
    role: 'Founder, Malhotra Fine Art Weddings',
    avatar: IMAGES.portrait2,
  },
  {
    quote:
      'We used to spend three weeks sending Google Drive links that nobody wanted to scroll through. Now our table QR cards turn delivery into our biggest referral engine.',
    name: 'Neha Kulkarni',
    role: 'Lead Photographer, Ivory & Film Studio',
    avatar: IMAGES.portrait1,
  },
  {
    quote:
      'The design feels like a luxury print magazine, not a tech app. Every aunt and cousin used the selfie search effortlessly without asking a single question.',
    name: 'Kavya & Siddharth',
    role: 'Bride & Groom · Jaipur Palace Wedding',
    avatar: IMAGES.portrait3,
  },
];

const faqs = [
  {
    q: 'Do wedding guests need to create an account or download an app?',
    a: 'Never. Guests simply scan the event QR code with their phone camera to open the mobile-first web gallery and optionally run a selfie search immediately.',
  },
  {
    q: 'How private is guest selfie data and AI face recognition?',
    a: 'Each wedding event has its own strictly isolated Qdrant vector partition. Guest search selfies are used strictly to compute a one-time similarity query and are never shared across events or sold.',
  },
  {
    q: 'How fast are newly uploaded photos searchable during a live reception?',
    a: 'As soon as a photo finishes uploading to Cloudinary, BullMQ dispatches it to our InsightFace FastAPI worker. Face embeddings typically finish indexing in 1–3 seconds and push live to guests via Socket.IO.',
  },
  {
    q: 'Can I customize the gallery and QR cards with my photography studio brand?',
    a: 'Yes. Pro and Studio plans let you display your studio logo, custom cover photography, ivory-and-gold print-ready QR table cards, and optional watermarks.',
  },
  {
    q: 'How do subscriptions and payments work?',
    a: 'All plans are billed securely via Razorpay in INR with monthly or yearly billing (20% off annually). You can upgrade, downgrade, or pause anytime between wedding seasons.',
  },
];

/* -------------------------------------------------------------------------- */
/* Landing Page Component                                                     */
/* -------------------------------------------------------------------------- */
export function Landing() {
  const [activeFaceIndex, setActiveFaceIndex] = useState(0);
  const [livePaused, setLivePaused] = useState(false);
  const [liveStream, setLiveStream] = useState(liveFeedPool.slice(0, 4));
  const [, setLiveCursor] = useState(4);
  const [guestIndex, setGuestIndex] = useState(0);
  const [billingCycle, setBillingCycle] = useState('yearly');
  const [openFaq, setOpenFaq] = useState(0);
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactForm, setContactForm] = useState({
    name: '',
    email: '',
    studio: '',
    message: '',
  });

  // Cycle active bounding box in AI Face Recognition demo
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveFaceIndex((prev) => (prev + 1) % detectedFaces.length);
    }, 2800);
    return () => clearInterval(timer);
  }, []);

  // Simulate live photos arriving via Socket.IO in Live Photo Sharing section
  useEffect(() => {
    if (livePaused) return undefined;
    const timer = setInterval(() => {
      setLiveCursor((prev) => {
        const nextIdx = (prev + 1) % liveFeedPool.length;
        const incoming = {
          ...liveFeedPool[nextIdx],
          id: `${liveFeedPool[nextIdx].id}-${Date.now()}`,
          time: 'Just now',
        };
        setLiveStream((current) => [
          incoming,
          ...current.slice(0, 3).map((item, idx) => ({
            ...item,
            time: idx === 0 ? '8s ago' : idx === 1 ? '22s ago' : '41s ago',
          })),
        ]);
        return nextIdx;
      });
    }, 3400);
    return () => clearInterval(timer);
  }, [livePaused]);

  const handleContactSubmit = (event) => {
    event.preventDefault();
    if (!contactForm.name.trim() || !contactForm.email.trim() || !contactForm.message.trim()) {
      toast.error('Please fill in your name, email, and message.');
      return;
    }
    setContactSubmitting(true);
    setTimeout(() => {
      setContactSubmitting(false);
      toast.success('Thank you! Our studio team will reach out within 24 hours.');
      setContactForm({ name: '', email: '', studio: '', message: '' });
    }, 700);
  };

  const scrollToHowItWorks = () => {
    document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
  };

  const activeFace = detectedFaces[activeFaceIndex];
  const currentGuestScreen = guestScreens[guestIndex];

  return (
    <div className="bg-ivory text-charcoal">
      {/* ==================================================================== */}
      {/* 1. HERO SECTION (Full-screen wedding background + floating phone)     */}
      {/* ==================================================================== */}
      <section className="relative flex min-h-[100dvh] items-center overflow-hidden bg-charcoal pt-22 pb-16 lg:py-24">
        {/* Background Photo + Warm Dark Editorial Overlay */}
        <div className="absolute inset-0">
          <img
            src={IMAGES.heroBg}
            alt="Bride and groom celebrating during golden hour wedding ceremony"
            className="h-full w-full object-cover object-center opacity-70 scale-[1.02]"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#1c1917]/90 via-[#1c1917]/68 to-[#1c1917]/40" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1c1917]/85 via-transparent to-[#1c1917]/45" />
        </div>

        <div className="relative z-10 mx-auto grid w-full max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8">
          {/* Left Copy */}
          <motion.div
            initial={{ opacity: 0, y: 26 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-7 lg:col-span-7"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-charcoal/55 px-4 py-1.5 text-xs font-medium text-gold-light backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5 text-gold" />
              <span>AI-Powered Wedding Photo Sharing</span>
            </div>

            <h1 className="font-serif text-4xl font-semibold leading-[1.06] tracking-tight text-ivory sm:text-6xl xl:text-[4.4rem]">
              Every Moment.
              <br />
              Every Face.
              <br />
              <span className="italic text-gold-light">Every Memory.</span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-ivory/80 sm:text-lg">
              Elevate every wedding gallery with editorial craftsmanship and instant AI
              face search. Photographers upload effortlessly; guests scan a table QR and
              discover every portrait of themselves in seconds.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link to="/register">
                <Button size="lg" rightIcon={ArrowRight}>
                  Start Free
                </Button>
              </Link>
              <Button
                variant="outline"
                size="lg"
                onClick={scrollToHowItWorks}
                className="border-ivory/35 bg-white/10 text-ivory backdrop-blur-md hover:border-ivory hover:bg-white/20"
              >
                See How It Works
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-x-7 gap-y-2 pt-3 text-xs font-medium text-ivory/75">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-4 w-4 text-gold-light" />
                No guest login or app install
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-gold-light" />
                Event-isolated face privacy
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Zap className="h-4 w-4 text-gold-light" />
                0.4s average match speed
              </span>
            </div>
          </motion.div>

          {/* Right Floating Phone Mockup (Selfie Search) */}
          <motion.div
            initial={{ opacity: 0, y: 36 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.85, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="flex justify-center lg:col-span-5 lg:justify-end"
          >
            <motion.div
              animate={{ y: [0, -10, 0] }}
              transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut' }}
              className="relative w-full max-w-[300px]"
            >
              {/* Soft gold ambient glow behind phone */}
              <div
                aria-hidden="true"
                className="absolute -inset-6 rounded-[3rem] bg-gold/20 blur-3xl"
              />

              {/* Phone Shell */}
              <div className="relative overflow-hidden rounded-[2.6rem] border-[6px] border-[#292524] bg-ivory p-2 shadow-2xl">
                {/* Notch */}
                <div className="mx-auto mb-2 h-5 w-24 rounded-full bg-[#1c1917]" />

                {/* Screen Content */}
                <div className="overflow-hidden rounded-[2rem] bg-cream">
                  <div className="flex items-center justify-between border-b border-border/80 px-4 py-3">
                    <div>
                      <p className="font-serif text-sm font-semibold text-charcoal">
                        Aarav &amp; Ananya
                      </p>
                      <p className="text-[10px] text-muted">AI Selfie Search</p>
                    </div>
                    <Badge variant="gold" size="sm">
                      Live
                    </Badge>
                  </div>

                  {/* Selfie Scan Preview */}
                  <div className="relative mx-3 mt-3 overflow-hidden rounded-2xl bg-charcoal">
                    <img
                      src={IMAGES.selfieAvatar}
                      alt="Guest selfie preview inside phone mockup"
                      className="h-44 w-full object-cover object-top"
                    />
                    {/* Animated corner brackets */}
                    <div className="absolute inset-x-10 inset-y-6 rounded-2xl border border-gold-light/85">
                      <span className="absolute -left-0.5 -top-0.5 h-3.5 w-3.5 rounded-tl border-l-2 border-t-2 border-gold" />
                      <span className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-tr border-r-2 border-t-2 border-gold" />
                      <span className="absolute -bottom-0.5 -left-0.5 h-3.5 w-3.5 rounded-bl border-b-2 border-l-2 border-gold" />
                      <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-br border-b-2 border-r-2 border-gold" />
                    </div>
                    {/* Animated scanning beam */}
                    <motion.div
                      animate={{ top: ['12%', '84%', '12%'] }}
                      transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
                      className="absolute inset-x-6 h-0.5 bg-gradient-to-r from-transparent via-gold-light to-transparent shadow-[0_0_12px_rgba(229,207,134,0.9)]"
                    />
                    <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 rounded-full bg-charcoal/80 px-3 py-1 text-[10px] font-medium text-ivory backdrop-blur-sm">
                      Matched 34 photos · 0.4s
                    </div>
                  </div>

                  {/* Matched Thumbnails */}
                  <div className="p-3">
                    <div className="mb-2 flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-charcoal">Your Memories</span>
                      <span className="text-gold font-medium">View all</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[IMAGES.ceremony1, IMAGES.ceremony2, IMAGES.reception1].map(
                        (src, idx) => (
                          <div
                            key={src}
                            className="relative overflow-hidden rounded-xl aspect-square bg-ivory-dark"
                          >
                            <img
                              src={src}
                              alt={`Matched wedding photo ${idx + 1}`}
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute bottom-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-white/85 text-gold">
                              <Heart className="h-2.5 w-2.5 fill-gold" />
                            </span>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Floating Pill */}
              <div className="glass-card absolute -left-8 bottom-14 hidden items-center gap-2.5 rounded-2xl px-3.5 py-2.5 sm:flex">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-success-bg text-success">
                  <ScanFace className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-charcoal">99.4% Match</p>
                  <p className="text-[10px] text-muted">Face vector verified</p>
                </div>
              </div>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 2. HOW IT WORKS (4 animated steps)                                   */}
      {/* ==================================================================== */}
      <section
        id="how-it-works"
        className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-24 lg:px-8"
      >
        <motion.div {...reveal} className="mx-auto max-w-2xl text-center">
          <Badge variant="gold" dot>
            How It Works
          </Badge>
          <h2 className="mt-4 font-serif text-3xl font-semibold text-charcoal sm:text-5xl">
            From camera card to every guest&apos;s phone in four effortless steps
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
            Engineered to feel invisible at the reception and magical long after the last dance.
          </p>
        </motion.div>

        <div className="relative mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {/* Subtle desktop connector line */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-[12%] right-[12%] top-12 hidden h-px bg-gradient-to-r from-transparent via-gold/45 to-transparent lg:block"
          />

          {steps.map((step, index) => {
            const Icon = step.icon;
            return (
              <motion.div
                key={step.number}
                initial={{ opacity: 0, y: 26 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{
                  duration: 0.5,
                  delay: index * 0.1,
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                <Card hoverable padding="lg" className="relative h-full text-center">
                  <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-gold/30 bg-blush-soft text-gold shadow-soft">
                    <Icon className="h-7 w-7" strokeWidth={1.6} />
                  </div>
                  <span className="font-serif text-xs font-semibold tracking-[0.2em] text-gold">
                    STEP {step.number}
                  </span>
                  <h3 className="mt-2 font-serif text-2xl font-semibold text-charcoal">
                    {step.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-muted">
                    {step.description}
                  </p>
                </Card>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 3. AI FACE RECOGNITION (Split layout + animated detection boxes)     */}
      {/* ==================================================================== */}
      <section
        id="ai-recognition"
        className="border-y border-border/80 bg-cream/70 py-20 sm:py-24"
      >
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:px-8">
          {/* Interactive Detection Canvas */}
          <motion.div {...reveal} className="lg:col-span-7">
            <div className="overflow-hidden rounded-[2rem] border border-border bg-white p-3 shadow-elevated">
              <div className="relative overflow-hidden rounded-[1.5rem] aspect-[16/11] bg-charcoal">
                <img
                  src={IMAGES.groupWedding}
                  alt="Wedding couple and friends during AI face detection demo"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-charcoal/15" />

                {/* Subtle scanning horizontal beam */}
                <motion.div
                  animate={{ top: ['4%', '94%', '4%'] }}
                  transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                  className="pointer-events-none absolute inset-x-0 h-0.5 bg-gradient-to-r from-transparent via-gold-light/90 to-transparent shadow-[0_0_16px_rgba(229,207,134,0.85)]"
                />

                {/* Animated Face Bounding Boxes */}
                {detectedFaces.map((face, idx) => {
                  const isActive = idx === activeFaceIndex;
                  return (
                    <button
                      key={face.id}
                      type="button"
                      onClick={() => setActiveFaceIndex(idx)}
                      aria-label={`Inspect detected face: ${face.label}`}
                      className={cn(
                        'absolute rounded-xl border-2 transition-all duration-300',
                        face.boxClass,
                        isActive
                          ? 'border-gold shadow-[0_0_0_4px_rgba(201,162,39,0.22)] bg-gold/10'
                          : 'border-white/55 hover:border-gold-light'
                      )}
                    >
                      <span
                        className={cn(
                          'absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-semibold shadow-soft transition-all',
                          isActive
                            ? 'bg-gold text-white scale-100 opacity-100'
                            : 'bg-charcoal/75 text-ivory/90 scale-95 opacity-80'
                        )}
                      >
                        {face.confidence}
                      </span>
                    </button>
                  );
                })}

                {/* Bottom Glass HUD */}
                <div className="glass-card absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-2.5 w-2.5 rounded-full bg-gold animate-pulse" />
                    <span className="text-xs font-semibold text-charcoal">
                      {activeFace.label}
                    </span>
                    <span className="text-xs text-muted">
                      · {activeFace.matches} photos matched
                    </span>
                  </div>
                  <Badge variant="success" size="sm">
                    InsightFace + Qdrant
                  </Badge>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Copy Column */}
          <motion.div
            {...reveal}
            transition={{ duration: 0.55, delay: 0.1 }}
            className="space-y-6 lg:col-span-5"
          >
            <Badge variant="blush" icon={ScanFace}>
              AI Face Recognition
            </Badge>
            <h2 className="font-serif text-3xl font-semibold leading-tight text-charcoal sm:text-4xl lg:text-5xl">
              Precision detection tuned for real wedding light
            </h2>
            <p className="text-sm leading-relaxed text-muted sm:text-base">
              Candlelit receptions, side profiles, sunglasses, and joyful crowd shots — our
              InsightFace + OpenCV pipeline finds every face reliably and indexes embeddings
              strictly inside each couple&apos;s private Qdrant collection.
            </p>

            <div className="space-y-3 pt-2">
              {detectedFaces.map((face, idx) => (
                <button
                  key={face.id}
                  type="button"
                  onClick={() => setActiveFaceIndex(idx)}
                  className={cn(
                    'flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition-all',
                    idx === activeFaceIndex
                      ? 'border-gold bg-gold-subtle/65 shadow-soft'
                      : 'border-border bg-cream hover:border-border-strong'
                  )}
                >
                  <div>
                    <p className="text-sm font-semibold text-charcoal">{face.label}</p>
                    <p className="text-xs text-muted">{face.matches} indexed appearances</p>
                  </div>
                  <Badge variant={idx === activeFaceIndex ? 'gold' : 'outline'} size="sm">
                    {face.confidence}
                  </Badge>
                </button>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 4. LIVE PHOTO SHARING (Timeline with photos arriving live)           */}
      {/* ==================================================================== */}
      <section
        id="live-sharing"
        className="editorial-grid-bg mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-24 lg:px-8"
      >
        <div className="grid items-start gap-12 lg:grid-cols-12">
          <motion.div {...reveal} className="space-y-6 lg:col-span-5 lg:sticky lg:top-28">
            <Badge variant="success" dot>
              Real-Time via Socket.IO
            </Badge>
            <h2 className="font-serif text-3xl font-semibold leading-tight text-charcoal sm:text-4xl lg:text-5xl">
              Watch the wedding unfold live as shots arrive
            </h2>
            <p className="text-sm leading-relaxed text-muted sm:text-base">
              Multi-photographer teams upload straight from the reception desk. Every photo
              streams into the guest timeline automatically while BullMQ indexes faces behind
              the scenes.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                variant="outline"
                size="sm"
                leftIcon={livePaused ? Play : Pause}
                onClick={() => setLivePaused((prev) => !prev)}
              >
                {livePaused ? 'Resume Live Demo' : 'Pause Live Demo'}
              </Button>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
                <Radio className={cn('h-3.5 w-3.5', !livePaused && 'text-success animate-pulse')} />
                {livePaused ? 'Paused' : 'Simulating live stream'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3">
              <Card padding="sm" variant="white">
                <p className="font-serif text-2xl font-semibold text-charcoal">1.8s</p>
                <p className="text-xs text-muted">Upload to searchable</p>
              </Card>
              <Card padding="sm" variant="white">
                <p className="font-serif text-2xl font-semibold text-charcoal">Multi-Cam</p>
                <p className="text-xs text-muted">Parallel team sync</p>
              </Card>
            </div>
          </motion.div>

          {/* Animated Timeline */}
          <div className="relative lg:col-span-7">
            <div
              aria-hidden="true"
              className="absolute bottom-6 left-5 top-6 w-px bg-gradient-to-b from-gold via-border-strong to-transparent"
            />
            <div className="space-y-4">
              <AnimatePresence initial={false} mode="popLayout">
                {liveStream.map((entry, idx) => (
                  <motion.div
                    key={entry.id}
                    layout
                    initial={{ opacity: 0, x: 24, scale: 0.97 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                    className="relative pl-12"
                  >
                    {/* Timeline Node */}
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute left-3 top-7 h-4 w-4 rounded-full border-2 border-ivory shadow-soft',
                        idx === 0 ? 'bg-gold ring-4 ring-gold/20' : 'bg-border-strong'
                      )}
                    />
                    <Card
                      padding="sm"
                      variant={idx === 0 ? 'white' : 'default'}
                      className={cn(
                        'flex flex-col gap-4 sm:flex-row sm:items-center',
                        idx === 0 && 'border-gold/45 shadow-card'
                      )}
                    >
                      <div className="h-24 w-full shrink-0 overflow-hidden rounded-xl sm:w-32 bg-ivory-dark">
                        <img
                          src={entry.image}
                          alt={entry.moment}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="font-serif text-lg font-semibold text-charcoal">
                            {entry.moment}
                          </h3>
                          <Badge variant={idx === 0 ? 'gold' : 'outline'} size="sm">
                            {entry.time}
                          </Badge>
                        </div>
                        <p className="flex flex-wrap items-center gap-3 text-xs text-muted">
                          <span className="inline-flex items-center gap-1">
                            <Camera className="h-3.5 w-3.5" />
                            {entry.uploader}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3.5 w-3.5" />
                            {entry.faces} faces indexed
                          </span>
                        </p>
                      </div>
                    </Card>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 5. PHOTOGRAPHER FEATURES (6-card icon grid)                          */}
      {/* ==================================================================== */}
      <section
        id="features"
        className="border-t border-border/80 bg-cream/65 py-20 sm:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <motion.div {...reveal} className="mx-auto max-w-2xl text-center">
            <Badge variant="gold">For Photography Studios</Badge>
            <h2 className="mt-4 font-serif text-3xl font-semibold text-charcoal sm:text-5xl">
              Built for the pace of luxury wedding weekends
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
              Everything your studio needs to deliver faster, impress couples, and turn guests into
              future bookings.
            </p>
          </motion.div>

          <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {photographerFeatures.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <motion.div
                  key={feature.title}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.45, delay: (index % 3) * 0.08 }}
                >
                  <Card hoverable padding="lg" className="h-full">
                    <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-blush-deep/35 bg-blush-soft text-gold">
                      <Icon className="h-5.5 w-5.5" strokeWidth={1.7} />
                    </div>
                    <h3 className="font-serif text-xl font-semibold text-charcoal">
                      {feature.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted">
                      {feature.description}
                    </p>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 6. GUEST EXPERIENCE (Phone mockup carousel)                          */}
      {/* ==================================================================== */}
      <section
        id="guest-experience"
        className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-24 lg:px-8"
      >
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <motion.div {...reveal} className="space-y-6 lg:col-span-6">
            <Badge variant="blush">Guest Experience</Badge>
            <h2 className="font-serif text-3xl font-semibold leading-tight text-charcoal sm:text-5xl">
              Effortless on every guest&apos;s phone
            </h2>
            <p className="max-w-lg text-sm leading-relaxed text-muted sm:text-base">
              Designed mobile-first so grandparents and friends alike can scan, snap a selfie,
              and download keepsakes in seconds.
            </p>

            {/* Step Selector List */}
            <div className="space-y-2.5 pt-2">
              {guestScreens.map((screen, idx) => (
                <button
                  key={screen.id}
                  type="button"
                  onClick={() => setGuestIndex(idx)}
                  className={cn(
                    'flex w-full items-start gap-4 rounded-2xl border p-4 text-left transition-all',
                    idx === guestIndex
                      ? 'border-gold bg-cream shadow-card'
                      : 'border-transparent hover:border-border hover:bg-cream/60'
                  )}
                >
                  <span
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-semibold',
                      idx === guestIndex
                        ? 'bg-gold text-white'
                        : 'bg-ivory-dark text-muted'
                    )}
                  >
                    {idx + 1}
                  </span>
                  <div>
                    <p className="font-serif text-lg font-semibold text-charcoal">
                      {screen.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted">
                      {screen.caption}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </motion.div>

          {/* Interactive Phone Carousel */}
          <motion.div {...reveal} className="flex flex-col items-center lg:col-span-6">
            <div className="relative flex items-center gap-4 sm:gap-6">
              <button
                type="button"
                aria-label="Previous guest screen"
                onClick={() =>
                  setGuestIndex((prev) => (prev - 1 + guestScreens.length) % guestScreens.length)
                }
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-cream text-charcoal shadow-soft transition-colors hover:border-gold hover:text-gold"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>

              <div className="w-[275px] overflow-hidden rounded-[2.6rem] border-[6px] border-charcoal bg-ivory p-2 shadow-elevated sm:w-[300px]">
                <div className="mx-auto mb-2 h-5 w-24 rounded-full bg-charcoal" />
                <div className="relative h-[440px] overflow-hidden rounded-[2rem] bg-cream">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={currentGuestScreen.id}
                      initial={{ opacity: 0, x: 28 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -28 }}
                      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                      className="flex h-full flex-col"
                    >
                      <div className="relative flex-1 overflow-hidden">
                        <img
                          src={currentGuestScreen.image}
                          alt={currentGuestScreen.title}
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-charcoal/80 via-charcoal/15 to-transparent" />
                        <div className="absolute left-3 top-3">
                          <Badge variant="gold" size="sm">
                            {currentGuestScreen.badge}
                          </Badge>
                        </div>

                        {currentGuestScreen.overlayType === 'selfie' && (
                          <div className="absolute inset-x-12 inset-y-16 rounded-2xl border-2 border-dashed border-gold-light" />
                        )}

                        <div className="absolute inset-x-4 bottom-4 text-ivory">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-light">
                            {currentGuestScreen.step}
                          </p>
                          <p className="mt-1 font-serif text-xl font-semibold">
                            {currentGuestScreen.title}
                          </p>
                        </div>
                      </div>

                      {/* Mock bottom pill */}
                      <div className="flex items-center justify-around border-t border-border bg-cream px-4 py-3 text-[10px] font-medium text-muted">
                        <span className={cn(guestIndex === 0 && 'text-charcoal font-semibold')}>
                          <QrCode className="mx-auto mb-0.5 h-4 w-4" />
                          Scan
                        </span>
                        <span className={cn(guestIndex === 1 && 'text-gold font-semibold')}>
                          <ScanFace className="mx-auto mb-0.5 h-4 w-4" />
                          Find Me
                        </span>
                        <span className={cn(guestIndex === 2 && 'text-charcoal font-semibold')}>
                          <ImagePlus className="mx-auto mb-0.5 h-4 w-4" />
                          Matches
                        </span>
                        <span className={cn(guestIndex === 3 && 'text-gold font-semibold')}>
                          <Download className="mx-auto mb-0.5 h-4 w-4" />
                          Save
                        </span>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>

              <button
                type="button"
                aria-label="Next guest screen"
                onClick={() => setGuestIndex((prev) => (prev + 1) % guestScreens.length)}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-cream text-charcoal shadow-soft transition-colors hover:border-gold hover:text-gold"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>

            {/* Carousel Dots */}
            <div className="mt-5 flex items-center gap-2">
              {guestScreens.map((screen, idx) => (
                <button
                  key={screen.id}
                  type="button"
                  aria-label={`View screen: ${screen.title}`}
                  onClick={() => setGuestIndex(idx)}
                  className={cn(
                    'h-2 rounded-full transition-all',
                    idx === guestIndex ? 'w-7 bg-gold' : 'w-2 bg-border-strong hover:bg-muted'
                  )}
                />
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 7. PRICING (Starter / Pro / Studio with Monthly / Yearly toggle)     */}
      {/* ==================================================================== */}
      <section
        id="pricing"
        className="border-t border-border/80 bg-charcoal py-20 text-ivory sm:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <motion.div {...reveal} className="mx-auto max-w-2xl text-center">
            <Badge variant="gold" icon={Sparkles}>
              Transparent Pricing
            </Badge>
            <h2 className="mt-4 font-serif text-3xl font-semibold text-ivory sm:text-5xl">
              Plans crafted for every wedding season
            </h2>
            <p className="mt-3 text-sm text-ivory/70 sm:text-base">
              Powered by Razorpay. Switch billing cycles or upgrade anytime.
            </p>

            {/* Monthly / Yearly Toggle */}
            <div className="mt-8 inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/8 p-1.5 backdrop-blur-sm">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={cn(
                  'rounded-full px-5 py-2 text-xs font-semibold transition-all',
                  billingCycle === 'monthly'
                    ? 'bg-ivory text-charcoal shadow-soft'
                    : 'text-ivory/75 hover:text-ivory'
                )}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('yearly')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold transition-all',
                  billingCycle === 'yearly'
                    ? 'bg-gold text-white shadow-gold'
                    : 'text-ivory/75 hover:text-ivory'
                )}
              >
                Yearly
                <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px]">
                  Save 20%
                </span>
              </button>
            </div>
          </motion.div>

          <div className="mt-14 grid items-stretch gap-6 md:grid-cols-3">
            {pricingPlans.map((plan, index) => {
              const price = billingCycle === 'yearly' ? plan.yearly : plan.monthly;
              return (
                <motion.div
                  key={plan.id}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.5, delay: index * 0.08 }}
                  className={cn(
                    'relative flex flex-col rounded-2xl border p-7 transition-transform duration-300',
                    plan.popular
                      ? 'border-gold bg-ivory text-charcoal shadow-elevated md:-translate-y-3'
                      : 'border-white/15 bg-white/6 text-ivory backdrop-blur-sm hover:border-white/30'
                  )}
                >
                  {plan.popular && (
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                      <Badge variant="gold" size="lg" className="bg-gold text-white border-gold shadow-gold">
                        Most Popular
                      </Badge>
                    </div>
                  )}

                  <div>
                    <h3
                      className={cn(
                        'font-serif text-2xl font-semibold',
                        plan.popular ? 'text-charcoal' : 'text-ivory'
                      )}
                    >
                      {plan.name}
                    </h3>
                    <p
                      className={cn(
                        'mt-1.5 text-sm',
                        plan.popular ? 'text-muted' : 'text-ivory/70'
                      )}
                    >
                      {plan.description}
                    </p>

                    <div className="mt-6 flex items-baseline gap-1.5">
                      <span className="font-serif text-4xl font-semibold sm:text-5xl">
                        ₹{price.toLocaleString('en-IN')}
                      </span>
                      <span
                        className={cn(
                          'text-xs font-medium',
                          plan.popular ? 'text-muted' : 'text-ivory/65'
                        )}
                      >
                        / month
                      </span>
                    </div>
                    <p
                      className={cn(
                        'mt-1 text-[11px]',
                        plan.popular ? 'text-muted' : 'text-ivory/55'
                      )}
                    >
                      {billingCycle === 'yearly'
                        ? 'Billed annually · 20% off applied'
                        : 'Billed monthly · Cancel anytime'}
                    </p>
                  </div>

                  <ul className="my-7 flex-1 space-y-3 border-t border-current/12 pt-6 text-sm">
                    {plan.features.map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <Check
                          className={cn(
                            'mt-0.5 h-4 w-4 shrink-0',
                            plan.popular ? 'text-gold' : 'text-gold-light'
                          )}
                        />
                        <span className={plan.popular ? 'text-charcoal/90' : 'text-ivory/85'}>
                          {item}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <Link to="/register">
                    <Button
                      fullWidth
                      variant={plan.popular ? 'gold' : 'outline'}
                      className={
                        !plan.popular
                          ? 'border-white/25 bg-white/5 text-ivory hover:border-gold-light hover:bg-white/12'
                          : undefined
                      }
                    >
                      {plan.cta}
                    </Button>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 8A. TESTIMONIALS                                                     */}
      {/* ==================================================================== */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-24 lg:px-8">
        <motion.div {...reveal} className="mx-auto max-w-2xl text-center">
          <Badge variant="blush">Loved by Studios &amp; Couples</Badge>
          <h2 className="mt-4 font-serif text-3xl font-semibold text-charcoal sm:text-5xl">
            Stories from the wedding floor
          </h2>
        </motion.div>

        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {testimonials.map((item, idx) => (
            <motion.div
              key={item.name}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.5, delay: idx * 0.08 }}
            >
              <Card hoverable padding="lg" className="flex h-full flex-col justify-between">
                <div>
                  <div className="mb-4 flex items-center gap-1 text-gold">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className="h-4 w-4 fill-gold" />
                    ))}
                  </div>
                  <p className="font-serif text-lg italic leading-relaxed text-charcoal">
                    &ldquo;{item.quote}&rdquo;
                  </p>
                </div>

                <div className="mt-6 flex items-center gap-3 border-t border-border/80 pt-4">
                  <img
                    src={item.avatar}
                    alt={item.name}
                    className="h-11 w-11 rounded-full object-cover ring-2 ring-blush"
                  />
                  <div>
                    <p className="text-sm font-semibold text-charcoal">{item.name}</p>
                    <p className="text-xs text-muted">{item.role}</p>
                  </div>
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 8B. FAQ ACCORDION                                                    */}
      {/* ==================================================================== */}
      <section className="border-y border-border/80 bg-cream/65 py-20 sm:py-24">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <motion.div {...reveal} className="text-center">
            <Badge variant="gold">FAQ</Badge>
            <h2 className="mt-4 font-serif text-3xl font-semibold text-charcoal sm:text-4xl">
              Frequently asked questions
            </h2>
          </motion.div>

          <div className="mt-10 space-y-3">
            {faqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className={cn(
                    'overflow-hidden rounded-2xl border bg-cream transition-colors',
                    isOpen ? 'border-gold/55 shadow-soft' : 'border-border'
                  )}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4.5 text-left"
                  >
                    <span className="font-serif text-base font-semibold text-charcoal sm:text-lg">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={cn(
                        'h-5 w-5 shrink-0 text-gold transition-transform duration-200',
                        isOpen && 'rotate-180'
                      )}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <p className="border-t border-border/60 px-5 pb-5 pt-3.5 text-sm leading-relaxed text-muted">
                          {item.a}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 8C. CONTACT FORM (Footer follows seamlessly via PublicLayout)        */}
      {/* ==================================================================== */}
      <section
        id="contact"
        className="mx-auto max-w-2xl px-4 py-20 sm:px-6 sm:py-24 lg:px-8"
      >
        <motion.div {...reveal}>
          <Card padding="lg" variant="white">
            <form onSubmit={handleContactSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Your Name"
                  required
                  placeholder="e.g., Arjun Mehta"
                  value={contactForm.name}
                  onChange={(e) =>
                    setContactForm((prev) => ({ ...prev, name: e.target.value }))
                  }
                />
                <Input
                  label="Email Address"
                  type="email"
                  required
                  placeholder="studio@example.com"
                  value={contactForm.email}
                  onChange={(e) =>
                    setContactForm((prev) => ({ ...prev, email: e.target.value }))
                  }
                />
              </div>
              <Input
                label="Studio Name / Wedding Date"
                placeholder="Optional — e.g., Lumière Weddings (Dec 2026)"
                value={contactForm.studio}
                onChange={(e) =>
                  setContactForm((prev) => ({ ...prev, studio: e.target.value }))
                }
              />
              <Textarea
                label="Message"
                required
                rows={4}
                placeholder="Tell us about your photo volume, team size, or upcoming event…"
                value={contactForm.message}
                onChange={(e) =>
                  setContactForm((prev) => ({ ...prev, message: e.target.value }))
                }
              />
              <Button
                type="submit"
                size="lg"
                fullWidth
                isLoading={contactSubmitting}
                loadingText="Sending message…"
                rightIcon={Send}
              >
                Send Message
              </Button>
            </form>
          </Card>
        </motion.div>
      </section>
    </div>
  );
}

export default Landing;
