import { useState, useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard,
  Images,
  FolderPlus,
  CreditCard,
  Settings,
  ShieldCheck,
  Users,
  ReceiptText,
  CalendarHeart,
  HardDrive,
  Flag,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Search,
  Bell,
  UploadCloud,
  Radio,
  ScanFace,
  Heart,
  LogOut,
  ExternalLink,
} from 'lucide-react';
import { Logo } from '@/components/common/Logo';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';
import api from '@/services/api';
import { cn } from '@/lib/cn';

const photographerNav = [
  { label: 'Overview', to: '/dashboard', icon: LayoutDashboard, end: true },
  { label: 'My Events', to: '/dashboard/events', icon: Images },
  { label: 'Create Event', to: '/dashboard/events/new', icon: FolderPlus },
  { label: 'Upload Photos', to: '/dashboard/upload', icon: UploadCloud },
  { label: 'Live Camera', to: '/dashboard/live-camera', icon: Radio },
  { label: 'AI Processing', to: '/dashboard/ai-processing', icon: ScanFace },
  { label: 'Client Selections', to: '/dashboard/selections', icon: Heart },
  { label: 'Subscription', to: '/dashboard/billing', icon: CreditCard },
  { label: 'Settings', to: '/dashboard/settings', icon: Settings },
];

const adminNav = [
  { label: 'Overview', to: '/admin', icon: ShieldCheck, end: true },
  { label: 'Photographers', to: '/admin/photographers', icon: Users },
  { label: 'Events', to: '/admin/events', icon: CalendarHeart },
  { label: 'Subscriptions', to: '/admin/subscriptions', icon: Layers },
  { label: 'Payments', to: '/admin/payments', icon: ReceiptText },
  { label: 'Storage', to: '/admin/storage', icon: HardDrive },
  { label: 'Reports & Complaints', to: '/admin/reports', icon: Flag },
  { label: 'Platform Settings', to: '/admin/settings', icon: Settings },
];

export function DashboardLayout({ role = 'photographer' }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const notifRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  useEffect(() => {
    let active = true;
    async function loadNotifications() {
      try {
        const { data } = await api.get('/selections/notifications', {
          skipErrorToast: true,
        });
        if (active) {
          setNotifications(data.notifications || []);
          setUnreadCount(data.unreadCount || 0);
        }
      } catch {
        // Ignore silent notification polling errors
      }
    }
    loadNotifications();
    const timer = setInterval(loadNotifications, 20000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [location.pathname]);

  useEffect(() => {
    if (!notifOpen) return undefined;
    const onOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [notifOpen]);

  const handleMarkAllRead = async () => {
    try {
      await api.post('/selections/notifications/read-all', {}, { skipErrorToast: true });
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch {
      // Ignore
    }
  };

  const isAdmin = role === 'admin';
  const navItems = isAdmin ? adminNav : photographerNav;

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const handleSignOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const displayName =
    user?.studioName || user?.name || (isAdmin ? 'Platform Admin' : 'Studio Account');
  const displaySub = user?.email || (isAdmin ? 'admin@snapmemories.ai' : 'Photographer');
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'SM';

  const SidebarContent = ({ collapsed = false }) => (
    <div className="flex h-full flex-col">
      {/* Brand Header */}
      <div
        className={cn(
          'flex h-16 shrink-0 items-center border-b border-border/80 px-4',
          collapsed ? 'justify-center' : 'justify-between'
        )}
      >
        <Logo to={isAdmin ? '/admin' : '/dashboard'} size="sm" collapsed={collapsed} />
        {!collapsed && (
          <Badge variant={isAdmin ? 'charcoal' : 'gold'} size="sm">
            {isAdmin ? 'Admin' : 'Studio'}
          </Badge>
        )}
      </div>

      {/* Navigation Links */}
      <nav aria-label="Dashboard navigation" className="flex-1 space-y-1.5 overflow-y-auto p-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                cn(
                  'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200',
                  collapsed && 'justify-center px-2',
                  isActive
                    ? 'bg-charcoal text-ivory shadow-soft'
                    : 'text-muted hover:bg-ivory-dark hover:text-charcoal'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={cn(
                      'h-4.5 w-4.5 shrink-0 transition-colors',
                      isActive ? 'text-gold-light' : 'text-muted group-hover:text-charcoal'
                    )}
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </>
              )}
            </NavLink>
          );
        })}

        {/* Role Switch Shortcut for Preview */}
        {!collapsed && (
          <div className="mt-6 border-t border-border/80 pt-5">
            <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-light">
              Quick Links
            </p>
            <div className="mt-2 space-y-1">
              <Link
                to={isAdmin ? '/dashboard' : '/admin'}
                className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-muted transition-colors hover:bg-ivory-dark hover:text-charcoal"
              >
                <span>{isAdmin ? 'Studio Dashboard' : 'Admin Console'}</span>
                <ExternalLink className="h-3.5 w-3.5 opacity-60" />
              </Link>
              <Link
                to="/g/aarav-ananya"
                className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-muted transition-colors hover:bg-ivory-dark hover:text-charcoal"
              >
                <span>Preview Guest QR App</span>
                <ExternalLink className="h-3.5 w-3.5 opacity-60" />
              </Link>
            </div>
          </div>
        )}
      </nav>

      {/* Sidebar Footer */}
      <div className="shrink-0 border-t border-border/80 p-3">
        <div
          className={cn(
            'flex items-center gap-3 rounded-xl bg-ivory/90 p-2.5 border border-border/70',
            collapsed && 'justify-center p-2'
          )}
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blush font-serif text-sm font-semibold text-charcoal">
            {initials}
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-charcoal">
                {displayName}
              </p>
              <p className="truncate text-xs text-muted">
                {displaySub}
              </p>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          title={collapsed ? 'Sign out' : undefined}
          className={cn(
            'mt-2 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-muted transition-colors hover:bg-danger-bg hover:text-danger',
            collapsed && 'justify-center px-2'
          )}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Sign out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh bg-ivory text-charcoal">
      {/* Desktop Collapsible Sidebar */}
      <motion.aside
        animate={{ width: sidebarCollapsed ? 76 : 264 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        className="sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border bg-cream lg:flex"
      >
        <SidebarContent collapsed={sidebarCollapsed} />
      </motion.aside>

      {/* Mobile Slide-Over Sidebar */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-charcoal/45 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="fixed inset-y-0 left-0 z-10 flex w-72 max-w-[85vw] flex-col border-r border-border bg-cream shadow-elevated"
            >
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close sidebar"
                className="absolute right-3 top-3.5 inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted hover:bg-ivory-dark hover:text-charcoal"
              >
                <X className="h-5 w-5" />
              </button>
              <SidebarContent collapsed={false} />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Topbar */}
        <header className="glass-surface sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            {/* Mobile menu trigger */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-cream text-charcoal hover:bg-ivory-dark lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Desktop collapse toggle */}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden h-9 w-9 items-center justify-center rounded-xl border border-border bg-cream text-muted transition-colors hover:bg-ivory-dark hover:text-charcoal lg:inline-flex"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4.5 w-4.5" />
              ) : (
                <PanelLeftClose className="h-4.5 w-4.5" />
              )}
            </button>

            {/* Quick Search */}
            <div className="relative hidden w-64 sm:block md:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="search"
                placeholder={isAdmin ? 'Search studios or weddings…' : 'Search events, couples…'}
                className="h-9.5 w-full rounded-xl border border-border bg-cream/90 pl-9.5 pr-3 text-sm text-charcoal placeholder:text-muted-light transition-colors focus:border-gold focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold/15"
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {!isAdmin && (
              <Link to="/dashboard/upload" className="hidden sm:block">
                <Button size="sm" leftIcon={UploadCloud}>
                  Upload Photos
                </Button>
              </Link>
            )}

            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notifications"
                className="relative inline-flex h-9.5 w-9.5 items-center justify-center rounded-xl border border-border bg-cream text-muted transition-colors hover:bg-ivory-dark hover:text-charcoal"
              >
                <Bell className="h-4.5 w-4.5" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-white ring-2 ring-cream">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-border bg-cream shadow-elevated"
                  >
                    <div className="flex items-center justify-between border-b border-border/80 px-4 py-3">
                      <span className="font-serif text-sm font-semibold text-charcoal">
                        Notifications
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          className="text-[11px] font-semibold text-gold hover:text-gold-hover"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-border/60">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-6 text-center text-xs text-muted">
                          No client notifications yet.
                        </p>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            className={cn('px-4 py-3 text-xs', !n.read && 'bg-gold-subtle/40')}
                          >
                            <p className="font-semibold text-charcoal">{n.title}</p>
                            <p className="mt-0.5 text-muted">{n.message}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default DashboardLayout;
