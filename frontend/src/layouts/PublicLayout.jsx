import { useState, useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, X, ArrowUpRight, Instagram, Mail } from 'lucide-react';
import { Logo } from '@/components/common/Logo';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';

const navLinks = [
  { label: 'How It Works', to: '/#how-it-works', isHash: true },
  { label: 'Features', to: '/features' },
  { label: 'Pricing', to: '/pricing' },
  { label: 'Guest Demo', to: '/g/aarav-ananya' },
];

export function PublicLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const isLanding = location.pathname === '/';
  const overlayNav = isLanding && !scrolled && !mobileOpen;

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 36);
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleNavClick = (event, link) => {
    if (link.isHash && isLanding) {
      event.preventDefault();
      const targetId = link.to.split('#')[1];
      const target = document.getElementById(targetId);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      setMobileOpen(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-ivory text-charcoal">
      {/* Glassmorphism Sticky/Overlay Navbar */}
      <header
        className={cn(
          'z-40 transition-all duration-300',
          isLanding ? 'fixed inset-x-0 top-0' : 'sticky top-0',
          overlayNav
            ? 'border-b border-white/10 bg-charcoal/20 backdrop-blur-md'
            : scrolled
              ? 'glass-surface shadow-soft'
              : 'border-b border-transparent bg-ivory/75 backdrop-blur-md'
        )}
      >
        <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Logo tone={overlayNav ? 'light' : 'dark'} />

          {/* Desktop Navigation */}
          <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
            {navLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                onClick={(e) => handleNavClick(e, link)}
                className={({ isActive }) =>
                  cn(
                    'rounded-xl px-4 py-2 text-sm font-medium transition-colors',
                    overlayNav
                      ? 'text-ivory/85 hover:bg-white/10 hover:text-ivory'
                      : isActive && !link.isHash
                        ? 'bg-blush-soft text-charcoal'
                        : 'text-muted hover:bg-ivory-dark/70 hover:text-charcoal'
                  )
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          {/* Desktop Actions */}
          <div className="hidden items-center gap-3 md:flex">
            <Link to="/login">
              <Button
                variant="ghost"
                size="sm"
                className={
                  overlayNav
                    ? 'text-ivory hover:bg-white/12 hover:text-ivory'
                    : undefined
                }
              >
                Sign in
              </Button>
            </Link>
            <Link to="/register">
              <Button size="sm" rightIcon={ArrowUpRight}>
                Get Started
              </Button>
            </Link>
          </div>

          {/* Mobile Hamburger */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className={cn(
              'inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-colors md:hidden',
              overlayNav
                ? 'border-white/25 bg-white/10 text-ivory hover:bg-white/20'
                : 'border-border bg-cream/80 text-charcoal hover:bg-ivory-dark'
            )}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden border-t border-border bg-cream/95 backdrop-blur-xl md:hidden"
            >
              <nav className="flex flex-col gap-1 px-4 py-4">
                {navLinks.map((link) => (
                  <NavLink
                    key={link.to}
                    to={link.to}
                    onClick={(e) => handleNavClick(e, link)}
                    className={({ isActive }) =>
                      cn(
                        'rounded-xl px-4 py-3 text-sm font-medium transition-colors',
                        isActive && !link.isHash
                          ? 'bg-blush-soft text-charcoal'
                          : 'text-muted hover:bg-ivory-dark hover:text-charcoal'
                      )
                    }
                  >
                    {link.label}
                  </NavLink>
                ))}
                <div className="mt-3 flex flex-col gap-2.5 border-t border-border pt-4">
                  <Link to="/login">
                    <Button variant="outline" fullWidth>
                      Sign in
                    </Button>
                  </Link>
                  <Link to="/register">
                    <Button fullWidth rightIcon={ArrowUpRight}>
                      Start Free Studio
                    </Button>
                  </Link>
                </div>
              </nav>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        <Outlet />
      </main>

      {/* Editorial Footer */}
      <footer className="border-t border-border bg-charcoal text-ivory">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
          <div className="grid gap-10 md:grid-cols-12">
            <div className="space-y-4 md:col-span-5">
              <Logo tone="light" />
              <p className="max-w-sm text-sm leading-relaxed text-ivory/70">
                Editorial wedding photo galleries with private, instant AI face search.
                Crafted for luxury photographers and unforgettable guest experiences.
              </p>
              <div className="flex items-center gap-3 pt-1">
                <a
                  href="mailto:hello@snapmemories.ai"
                  aria-label="Email SnapMemories"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-ivory/75 transition-colors hover:border-gold hover:text-gold-light"
                >
                  <Mail className="h-4 w-4" />
                </a>
                <a
                  href="#instagram"
                  onClick={(e) => e.preventDefault()}
                  aria-label="Instagram"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-ivory/75 transition-colors hover:border-gold hover:text-gold-light"
                >
                  <Instagram className="h-4 w-4" />
                </a>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
              <div>
                <h4 className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-gold-light">
                  Platform
                </h4>
                <ul className="mt-4 space-y-2.5 text-sm text-ivory/70">
                  <li>
                    <Link to="/features" className="transition-colors hover:text-ivory">
                      Features
                    </Link>
                  </li>
                  <li>
                    <Link to="/pricing" className="transition-colors hover:text-ivory">
                      Pricing
                    </Link>
                  </li>
                  <li>
                    <Link to="/g/aarav-ananya" className="transition-colors hover:text-ivory">
                      Live Guest Demo
                    </Link>
                  </li>
                  <li>
                    <Link to="/dashboard" className="transition-colors hover:text-ivory">
                      Studio Portal
                    </Link>
                  </li>
                </ul>
              </div>

              <div>
                <h4 className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-gold-light">
                  Company
                </h4>
                <ul className="mt-4 space-y-2.5 text-sm text-ivory/70">
                  <li>
                    <Link to="/about" className="transition-colors hover:text-ivory">
                      Our Story
                    </Link>
                  </li>
                  <li>
                    <Link to="/register" className="transition-colors hover:text-ivory">
                      For Photographers
                    </Link>
                  </li>
                  <li>
                    <Link to="/admin" className="transition-colors hover:text-ivory">
                      Admin Console
                    </Link>
                  </li>
                </ul>
              </div>

              <div>
                <h4 className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-gold-light">
                  Legal
                </h4>
                <ul className="mt-4 space-y-2.5 text-sm text-ivory/70">
                  <li>
                    <Link to="/privacy" className="transition-colors hover:text-ivory">
                      Privacy Policy
                    </Link>
                  </li>
                  <li>
                    <Link to="/terms" className="transition-colors hover:text-ivory">
                      Terms of Service
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-8 text-xs text-ivory/55 sm:flex-row">
            <p>© {new Date().getFullYear()} SnapMemories. All rights reserved.</p>
            <p className="text-center">
              Designed by{' '}
              <span className="font-medium text-gold-light">Samadhan Ade</span>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default PublicLayout;
