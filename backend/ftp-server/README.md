# SnapMemories — Professional Camera FTP/FTPS Ingest Server

Standalone `ftp-srv` ingest server accepting JPEG photos straight from **Canon**, **Nikon**, and **Sony** Wi-Fi/Ethernet cameras into `ingestPhoto(source="ftp")`.

## Local Setup

```powershell
cd d:\SnapMemories\backend\ftp-server
npm install
Copy-Item .env.example .env
# Match MONGODB_URI & JWT_SECRET with ../backend/.env
npm run dev
```

## Security & Legacy Camera Compatibility

- **Explicit FTPS (TLS)**: Strongly recommended! Set `FTP_TLS_CERT_PATH` and `FTP_TLS_KEY_PATH` (e.g., Let's Encrypt fullchain + privkey).
- **Older Camera Note**: Some legacy DSLR bodies (older Canon EOS, Nikon D-series, early Sony Alpha) only support **plain FTP** without TLS. Only enable `FTP_ALLOW_PLAIN=true` on trusted venue networks/VPNs, and always revoke camera credentials immediately after the wedding.
- **Per-connection Jail**: Every session is jailed to a temporary OS directory (`/tmp/snapmemories-ftp-jails/<sessionId>`), allows **only JPEG** files, blocks partial/temp/RAW extensions, validates JPEG magic bytes, ingests via `ingestPhoto(source="ftp")`, and deletes the temp file immediately.

## Production Deployment Notes

### 1. Open Ports & Firewall (`ufw` / Cloud Security Group)

```bash
# Control port (use 21 in production or 2121 if unprivileged)
sudo ufw allow 2121/tcp

# Passive data port range (MUST match FTP_PASV_MIN / FTP_PASV_MAX)
sudo ufw allow 30000:30100/tcp
```

Set `FTP_PASV_URL` to your server's **public IPv4 address or DNS hostname** (never `127.0.0.1` in production), or camera transfers will hang on `LIST`/`STOR`.

### 2. TLS Certificate (Let's Encrypt)

```bash
sudo certbot certonly --standalone -d ftp.yourdomain.com
```

Mount into Docker:
```bash
docker build -f ftp-server/Dockerfile -t snapmemories-ftp-server .
docker run -d \
  -p 2121:2121 \
  -p 30000-30100:30000-30100 \
  --env-file ftp-server/.env \
  -v /etc/letsencrypt:/etc/letsencrypt:ro \
  snapmemories-ftp-server
```
