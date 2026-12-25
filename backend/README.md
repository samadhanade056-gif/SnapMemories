# SnapMemories — Backend API

Node.js + Express + MongoDB authentication API with JWT in httpOnly cookies, bcrypt password hashing, Zod validation, helmet, CORS, and rate limiting.

## Quick Start

```powershell
cd d:\SnapMemories\backend
Copy-Item .env.example .env
# Edit .env to set MONGODB_URI and a 32+ char JWT_SECRET
npm install
npm run dev
```

Generate a strong JWT secret:

```powershell
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

## Endpoints

- `GET /api/health` — API health check
- `POST /api/auth/register` — Register photographer account (sets httpOnly JWT cookie)
- `POST /api/auth/login` — Authenticate user (sets httpOnly JWT cookie)
- `GET /api/auth/me` — Fetch authenticated user profile (`protect` middleware)
- `POST /api/auth/logout` — Clear httpOnly JWT cookie

## Middleware

- `protect` — Verifies JWT from httpOnly cookie (or `Authorization: Bearer <token>` fallback)
- `authorize(...roles)` — Role guard factory (e.g., `authorize('admin')`, `authorize('photographer', 'admin')`)
