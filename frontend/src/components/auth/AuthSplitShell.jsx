import { motion } from 'framer-motion';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { Logo } from '@/components/common/Logo';

export function AuthSplitShell({
  imageUrl,
  imageAlt,
  quote,
  quoteAuthor,
  children,
}) {
  return (
    <div className="grid min-h-dvh bg-ivory lg:grid-cols-12">
      {/* Left Editorial Photography Column */}
      <div className="relative hidden overflow-hidden bg-charcoal lg:col-span-6 lg:flex lg:flex-col lg:justify-between lg:p-12 xl:col-span-7">
        <img
          src={imageUrl}
          alt={imageAlt}
          className="absolute inset-0 h-full w-full object-cover object-center opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-charcoal/92 via-charcoal/45 to-charcoal/40" />

        <div className="relative z-10 flex items-center justify-between">
          <Logo tone="light" />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-charcoal/50 px-3.5 py-1 text-xs font-medium text-gold-light backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5 text-gold" />
            Studio Portal
          </span>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 max-w-xl space-y-6"
        >
          <blockquote className="font-serif text-3xl italic leading-snug text-ivory xl:text-4xl">
            &ldquo;{quote}&rdquo;
          </blockquote>
          <p className="text-sm font-medium tracking-wide text-gold-light">
            — {quoteAuthor}
          </p>

          <div className="flex flex-wrap items-center gap-5 border-t border-white/15 pt-5 text-xs text-ivory/75">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-gold-light" />
              Encrypted httpOnly JWT sessions
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-gold-light" />
              Event-isolated AI face indexing
            </span>
          </div>
        </motion.div>
      </div>

      {/* Right Form Column */}
      <div className="flex flex-col justify-between px-4 py-8 sm:px-8 lg:col-span-6 lg:px-14 lg:py-10 xl:col-span-5">
        <div className="flex items-center justify-between lg:justify-end">
          <div className="lg:hidden">
            <Logo size="sm" />
          </div>
          <a
            href="/"
            className="text-xs font-medium text-muted transition-colors hover:text-charcoal"
          >
            ← Back to website
          </a>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto my-8 w-full max-w-md"
        >
          {children}
        </motion.div>

        <p className="text-center text-[11px] text-muted-light">
          © {new Date().getFullYear()} SnapMemories · Protected by bcrypt &amp; TLS
        </p>
      </div>
    </div>
  );
}

export default AuthSplitShell;
