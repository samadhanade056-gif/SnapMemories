# SnapMemories — Production Deployment, Security & Operations Guide

## Architecture Overview

| Service | Host Recommendation | Port |
| --- | --- | --- |
| **Frontend (React + Vite)** | Vercel | HTTPS (443) |
| **Backend API + Socket.IO** | Render / Railway / AWS ECS | 5000 |
| **FTP Ingest Server (`ftp-srv`)** | Dedicated EC2 / VPS VM (needs passive ports) | 2121 + `30000-30100` |
| **AI Service (FastAPI)** | GPU host (RunPod / AWS g4dn / Modal) or CPU VM | 8000 |
| **MongoDB** | MongoDB Atlas (M10+ for backups) | 27017 |
| **Qdrant** | Qdrant Cloud | 6333 |
| **Redis (BullMQ)** | Redis Cloud / Upstash | 6379 |
| **Media Storage** | Cloudinary (authenticated signed delivery) | HTTPS |

---

## 1. Local Full-Stack with Docker Compose

```powershell
cd d:\SnapMemories
docker compose up --build -d
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/api/health`
- Qdrant Dashboard: `http://localhost:6333/dashboard`
- FastAPI AI Docs: `http://localhost:8000/docs`

---

## 2. Step-by-Step Cloud Deployment

### A. MongoDB Atlas
1. Create a cluster in your nearest region (e.g., `ap-south-1` Mumbai).
2. Create a least-privilege database user (readWrite on `snapmemories_ai`).
3. Enable **Network Access** allowlist (Render/AWS egress IPs or VPC peering).
4. Enable **Automated Continuous Backups / Point-in-Time Recovery**.

### B. Qdrant Cloud
1. Provision a cluster in the same region as your backend.
2. Generate an API key and record `QDRANT_URL` + `QDRANT_API_KEY`.
3. Backend auto-creates the `snapmemories_faces` collection (512-d Cosine) with a keyword payload index on `eventId`.

### C. Redis (BullMQ)
1. Create a managed Redis instance (Redis Cloud or Upstash TLS `rediss://`).
2. Save `REDIS_URL`.

### D. AI Service (FastAPI — GPU or CPU Host)
1. **Commercial License Check**: Before paid launch, swap InsightFace `buffalo_l` (non-commercial research weights) for commercially licensed weights or a licensed API.
2. Build & run `ai-service/Dockerfile`:
   ```bash
   docker build -t snapmemories-ai ./ai-service
   docker run -d --restart unless-stopped -p 8000:8000 \
     -e AI_SERVICE_API_KEY="<strong-32+-char-key>" \
     -e ALLOW_PRIVATE_IMAGE_URLS="false" \
     -v /data/ai-models:/app/models \
     snapmemories-ai
   ```
3. Restrict port `8000` in your security group so **only the Backend API** can reach it.

### E. Backend API (Render or AWS ECS)
1. Deploy from `./backend/Dockerfile`.
2. Enable **sticky sessions** / WebSockets for Socket.IO.
3. Set `NODE_ENV=production`, `CLIENT_URL=https://app.yourdomain.com`, `FRONTEND_URL=https://app.yourdomain.com`.
4. Confirm `/api/health` is configured as the liveness check.

### F. FTP Ingest Server (Dedicated VM)
1. Provision a small Linux VM with a static public IPv4 address.
2. Open firewall ports: `2121/tcp` and `30000:30100/tcp`.
3. Issue a Let's Encrypt certificate (`certbot certonly --standalone -d ftp.yourdomain.com`).
4. Run `backend/ftp-server/Dockerfile` with `FTP_PASV_URL=<public-ip>`, `FTP_TLS_CERT_PATH`, `FTP_TLS_KEY_PATH`, and `FTP_ALLOW_PLAIN=false` (enable only on private VPNs for legacy cameras).

### G. Frontend (Vercel)
1. Import repository with Root Directory set to `frontend`.
2. Build command: `npm run build` · Output directory: `dist`.
3. Set `VITE_API_URL=https://api.yourdomain.com/api` and `VITE_SOCKET_URL=https://api.yourdomain.com`.
4. Add `https://app.yourdomain.com` to backend `CLIENT_URL`.

---

## 3. Environment Variable Checklist

### Backend (`backend/.env`)
- `NODE_ENV=production`
- `PORT=5000`
- `CLIENT_URL`, `FRONTEND_URL`
- `MONGODB_URI`
- `JWT_SECRET` (64-byte random hex)
- `BIOMETRIC_ENCRYPTION_KEY` (64-byte random hex — **never rotate without migrating encrypted fields!**)
- `BIOMETRIC_RETENTION_DAYS=30`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- `REDIS_URL`
- `QDRANT_URL`, `QDRANT_API_KEY`, `QDRANT_COLLECTION=snapmemories_faces`
- `AI_SERVICE_URL`, `AI_SERVICE_API_KEY`
- `FACE_MATCH_THRESHOLD=0.45`
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`
- `SENTRY_DSN` *(optional — error monitoring)*

### Frontend (`frontend/.env`)
- `VITE_API_URL`
- `VITE_SOCKET_URL`
- `VITE_RAZORPAY_KEY_ID` *(public key only — never secrets!)*
- `VITE_SENTRY_DSN` *(optional)*

---

## 4. Monitoring (Sentry)

- Backend: Install `@sentry/node` and call `Sentry.init({ dsn: process.env.SENTRY_DSN })` at the top of `src/server.js`.
- Frontend: Install `@sentry/react` and call `Sentry.init({ dsn: import.meta.env.VITE_SENTRY_DSN })` in `src/main.jsx`.
- Alert rules: Monitor `5xx` spikes, BullMQ failed-job queue depth, AI service latency > 5s, and FTP lockout bursts.

---

## 5. Backup & Disaster Recovery Plan

- **MongoDB Atlas**: Daily automated snapshots (30-day retention) + continuous oplog backup (PITR). Test restore quarterly into a staging cluster.
- **Cloudinary**: Enable auto-backup to an S3/GCS bucket for original wedding photos (zero data-loss SLA for irreplaceable weddings!).
- **Qdrant**: Schedule weekly snapshots via Qdrant Cloud — remember vectors are also **fully reproducible** by running `POST /api/ai/process` (`force: true`) on any event's original photos.
- **Secrets**: Store in AWS Secrets Manager / Doppler / Render Secret Groups — never commit `.env` files.
- **Biometric Retention**: Automated daily sweep (`jobs/biometricRetentionJob.js`) purges face vectors and consent logs `BIOMETRIC_RETENTION_DAYS` after each event while preserving original wedding photos.
