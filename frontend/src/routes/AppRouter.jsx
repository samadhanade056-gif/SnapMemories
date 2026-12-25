import { createBrowserRouter, useRouteError, Link } from 'react-router-dom';
import { PublicLayout } from '@/layouts/PublicLayout';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { GuestLayout } from '@/layouts/GuestLayout';
import { ProtectedRoute, PublicOnlyRoute } from '@/components/auth/ProtectedRoute';
import { ErrorState } from '@/components/common/ErrorState';
import { Button } from '@/components/ui/Button';

// Public pages
import { Landing } from '@/pages/Landing';
import { HomePage } from '@/pages/public/HomePage';
import { PricingPage } from '@/pages/public/PricingPage';
import { FeaturesPage } from '@/pages/public/FeaturesPage';
import { AboutPage } from '@/pages/public/AboutPage';
import { PrivacyPage } from '@/pages/public/PrivacyPage';
import { TermsPage } from '@/pages/public/TermsPage';

// Auth pages
import { LoginPage } from '@/pages/auth/LoginPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage';

// Photographer Dashboard pages
import { Dashboard } from '@/pages/Dashboard';
import { UploadPhotos } from '@/pages/UploadPhotos';
import { LiveCamera } from '@/pages/LiveCamera';
import { EventsListPage } from '@/pages/dashboard/EventsListPage';
import { CreateEventPage } from '@/pages/dashboard/CreateEventPage';
import { EventDetailPage } from '@/pages/dashboard/EventDetailPage';
import { EventQRPage } from '@/pages/dashboard/EventQRPage';
import { EventAnalyticsPage } from '@/pages/dashboard/EventAnalyticsPage';
import { AIProcessingPage } from '@/pages/dashboard/AIProcessingPage';
import { ClientSelectionsPage } from '@/pages/dashboard/ClientSelectionsPage';
import { BillingPage } from '@/pages/dashboard/BillingPage';
import { SettingsPage } from '@/pages/dashboard/SettingsPage';

// Admin Dashboard pages
import { AdminOverviewPage } from '@/pages/admin/AdminOverviewPage';
import { AdminPhotographersPage } from '@/pages/admin/AdminPhotographersPage';
import { AdminEventsPage } from '@/pages/admin/AdminEventsPage';
import { AdminSubscriptionsPage } from '@/pages/admin/AdminSubscriptionsPage';
import { AdminPaymentsPage } from '@/pages/admin/AdminPaymentsPage';
import { AdminStoragePage } from '@/pages/admin/AdminStoragePage';
import { AdminReportsPage } from '@/pages/admin/AdminReportsPage';
import { AdminSettingsPage } from '@/pages/admin/AdminSettingsPage';

// Guest QR pages
import { GuestLandingPage } from '@/pages/guest/GuestLandingPage';
import { SelfieSearch } from '@/pages/SelfieSearch';
import { CapturePage } from '@/pages/CapturePage';
import { GuestFavoritesPage } from '@/pages/guest/GuestFavoritesPage';

// System pages
import { NotFoundPage } from '@/pages/NotFoundPage';

function RouteErrorFallback() {
  const error = useRouteError();
  const message =
    error?.statusText ||
    error?.message ||
    'An unexpected error occurred while rendering this route.';

  return (
    <div className="flex min-h-dvh items-center justify-center bg-ivory p-6">
      <ErrorState
        title="We hit a snag loading this page"
        description={message}
        onRetry={() => window.location.reload()}
        secondaryAction={
          <Link to="/">
            <Button variant="outline" size="sm">
              Go Home
            </Button>
          </Link>
        }
        className="w-full max-w-lg"
      />
    </div>
  );
}

export const router = createBrowserRouter([
  // Public Marketing & Auth Routes
  {
    element: <PublicLayout />,
    errorElement: <RouteErrorFallback />,
    children: [
      { index: true, element: <Landing /> },
      { path: '/design-system', element: <HomePage /> },
      { path: '/features', element: <FeaturesPage /> },
      { path: '/pricing', element: <PricingPage /> },
      { path: '/about', element: <AboutPage /> },
      { path: '/privacy', element: <PrivacyPage /> },
      { path: '/terms', element: <TermsPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/reset-password/:token', element: <ResetPasswordPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },

  // Split-screen Auth Routes (redirect signed-in users to their role dashboard)
  {
    element: <PublicOnlyRoute />,
    errorElement: <RouteErrorFallback />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
    ],
  },

  // Photographer Studio Dashboard Routes (Protected: photographer or admin)
  {
    path: '/dashboard',
    element: (
      <ProtectedRoute allowedRoles={['photographer', 'admin']}>
        <DashboardLayout role="photographer" />
      </ProtectedRoute>
    ),
    errorElement: <RouteErrorFallback />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'events', element: <EventsListPage /> },
      { path: 'events/new', element: <CreateEventPage /> },
      { path: 'events/:eventId', element: <EventDetailPage /> },
      { path: 'events/:eventId/upload', element: <UploadPhotos /> },
      { path: 'events/:eventId/qr', element: <EventQRPage /> },
      { path: 'events/:eventId/analytics', element: <EventAnalyticsPage /> },
      { path: 'upload', element: <UploadPhotos /> },
      { path: 'live-camera', element: <LiveCamera /> },
      { path: 'ai-processing', element: <AIProcessingPage /> },
      { path: 'selections', element: <ClientSelectionsPage /> },
      { path: 'billing', element: <BillingPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },

  // Platform Admin Console Routes (Protected: admin only)
  {
    path: '/admin',
    element: (
      <ProtectedRoute allowedRoles={['admin']}>
        <DashboardLayout role="admin" />
      </ProtectedRoute>
    ),
    errorElement: <RouteErrorFallback />,
    children: [
      { index: true, element: <AdminOverviewPage /> },
      { path: 'photographers', element: <AdminPhotographersPage /> },
      { path: 'events', element: <AdminEventsPage /> },
      { path: 'subscriptions', element: <AdminSubscriptionsPage /> },
      { path: 'payments', element: <AdminPaymentsPage /> },
      { path: 'storage', element: <AdminStoragePage /> },
      { path: 'reports', element: <AdminReportsPage /> },
      { path: 'settings', element: <AdminSettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },

  // Standalone Mobile Camera Capture PWA (UploadToken auth, no login)
  {
    path: '/capture/:token',
    element: <CapturePage />,
    errorElement: <RouteErrorFallback />,
  },

  // Guest QR Gallery Routes (No Login Required)
  {
    path: '/g/:qrToken',
    element: <GuestLayout />,
    errorElement: <RouteErrorFallback />,
    children: [
      { index: true, element: <GuestLandingPage /> },
      { path: 'gallery', element: <GuestLandingPage /> },
      { path: 'search', element: <SelfieSearch /> },
      { path: 'favorites', element: <GuestFavoritesPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

export default router;
