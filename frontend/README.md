# SnapMemories — Frontend

Editorial wedding photo sharing SaaS built with **React + Vite + Tailwind CSS v4**, **Framer Motion**, **React Router**, **Axios**, **Lucide Icons**, and **React Hot Toast**.

## Quick Start

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173`.

## Production Build

```bash
npm run build
npm run preview
```

## Structure

- `src/index.css` — Tailwind v4 `@theme` design tokens (ivory, charcoal, champagne gold, blush, muted, Playfair Display, Inter)
- `src/services/api.js` — Axios instance with auth/guest session & error toast interceptors
- `src/components/ui/` — Reusable UI primitives (`Button`, `Input`, `Textarea`, `Card`, `Modal`, `Badge`, `Skeleton`, `EmptyState`, `Spinner`)
- `src/components/common/` — `Logo`, `ErrorState`, `PageTransition`, `PlaceholderPage`
- `src/layouts/` — `PublicLayout`, `DashboardLayout`, `GuestLayout`
- `src/routes/AppRouter.jsx` — React Router setup for Public, Auth, Photographer Dashboard, Admin Console, and Guest QR routes
- `src/pages/` — Placeholder & showcase pages for every route
