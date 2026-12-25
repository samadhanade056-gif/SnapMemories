import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import { FtpSrv } from 'ftp-srv';

// Load ftp-server/.env first, falling back to backend/.env for shared DB/Cloudinary vars
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

import { connectDB, disconnectDB } from '../src/config/db.js';
import { initPhotoQueue, closePhotoQueue } from '../src/queues/photoQueue.js';
import { FtpCredential } from '../src/models/FtpCredential.js';
import { FtpSessionLog } from '../src/models/FtpSessionLog.js';
import { Event } from '../src/models/Event.js';
import { ingestPhoto } from '../src/services/ingestPhoto.js';

const FTP_HOST = process.env.FTP_HOST || '0.0.0.0';
const FTP_PORT = Number(process.env.FTP_PORT) || 2121;
const FTP_PASV_URL = process.env.FTP_PASV_URL || '127.0.0.1';
const FTP_PASV_MIN = Number(process.env.FTP_PASV_MIN) || 30000;
const FTP_PASV_MAX = Number(process.env.FTP_PASV_MAX) || 30100;
const FTP_MAX_CONNECTIONS = Number(process.env.FTP_MAX_CONNECTIONS) || 30;
const FTP_MAX_PER_IP = Number(process.env.FTP_MAX_PER_IP) || 5;
const FTP_MAX_FAILED_LOGINS = Number(process.env.FTP_MAX_FAILED_LOGINS) || 5;
const FTP_LOCKOUT_MS = Number(process.env.FTP_LOCKOUT_MS) || 15 * 60 * 1000;
const FTP_MAX_FILE_SIZE_BYTES = Number(process.env.FTP_MAX_FILE_SIZE_BYTES) || 15 * 1024 * 1024;
const FTP_ALLOW_PLAIN = process.env.FTP_ALLOW_PLAIN !== 'false';

const TLS_CERT_PATH = process.env.FTP_TLS_CERT_PATH || '';
const TLS_KEY_PATH = process.env.FTP_TLS_KEY_PATH || '';

const JAIL_BASE_DIR = path.join(os.tmpdir(), 'snapmemories-ftp-jails');
fs.mkdirSync(JAIL_BASE_DIR, { recursive: true });

// Connection counters & failed login throttling maps
let activeConnections = 0;
const activeByIp = new Map();
const failedLoginsByKey = new Map();

function isThrottled(key) {
  const rec = failedLoginsByKey.get(key);
  if (!rec) return false;
  if (Date.now() - rec.firstAttempt > FTP_LOCKOUT_MS) {
    failedLoginsByKey.delete(key);
    return false;
  }
  return rec.count >= FTP_MAX_FAILED_LOGINS;
}

function recordFailedLogin(key) {
  const now = Date.now();
  const rec = failedLoginsByKey.get(key);
  if (!rec || now - rec.firstAttempt > FTP_LOCKOUT_MS) {
    failedLoginsByKey.set(key, { count: 1, firstAttempt: now });
  } else {
    rec.count += 1;
  }
}

function isAllowedJpegFilename(filename = '') {
  const base = path.basename(filename).toLowerCase();
  // Ignore partial, temporary, hidden, or RAW files
  if (
    !base ||
    base.startsWith('.') ||
    base.endsWith('.tmp') ||
    base.endsWith('.part') ||
    base.endsWith('.partial') ||
    base.endsWith('.cr2') ||
    base.endsWith('.cr3') ||
    base.endsWith('.nef') ||
    base.endsWith('.arw') ||
    base.includes('.~')
  ) {
    return false;
  }
  return base.endsWith('.jpg') || base.endsWith('.jpeg');
}

function hasJpegMagicBytes(buffer) {
  return (
    buffer &&
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  );
}

async function safeLogSession(doc) {
  try {
    await FtpSessionLog.create(doc);
  } catch (err) {
    console.warn('[FTP:LOG] Could not persist session log:', err.message);
  }
}

function cleanupDir(dirPath) {
  if (!dirPath || !dirPath.startsWith(JAIL_BASE_DIR)) return;
  fs.rm(dirPath, { recursive: true, force: true }, () => {});
}

async function startFtpServer() {
  await connectDB();
  initPhotoQueue();

  let tlsOptions = false;
  if (TLS_CERT_PATH && TLS_KEY_PATH && fs.existsSync(TLS_CERT_PATH) && fs.existsSync(TLS_KEY_PATH)) {
    tlsOptions = {
      key: fs.readFileSync(TLS_KEY_PATH),
      cert: fs.readFileSync(TLS_CERT_PATH),
    };
    console.log('[FTP] Explicit FTPS (TLS) enabled.');
  } else if (!FTP_ALLOW_PLAIN) {
    throw new Error('TLS cert/key missing and FTP_ALLOW_PLAIN is false.');
  } else {
    console.warn(
      '[FTP] Running in PLAIN FTP mode (configure FTP_TLS_CERT_PATH/KEY_PATH for FTPS in production).'
    );
  }

  const ftpServer = new FtpSrv({
    url: `ftp://${FTP_HOST}:${FTP_PORT}`,
    pasv_url: FTP_PASV_URL,
    pasv_min: FTP_PASV_MIN,
    pasv_max: FTP_PASV_MAX,
    tls: tlsOptions,
    anonymous: false,
    greeting: 'SnapMemories Camera Ingest Server Ready',
    blacklist: ['DELE', 'RMD', 'RNFR', 'RNTO', 'SITE'],
  });

  ftpServer.on('login', async ({ connection, username, password }, resolve, reject) => {
    const ip = connection?.ip || 'unknown';
    const throttleKey = `${ip}:${username}`;

    // Connection caps
    const ipCount = activeByIp.get(ip) || 0;
    if (activeConnections >= FTP_MAX_CONNECTIONS || ipCount >= FTP_MAX_PER_IP) {
      console.warn(`[FTP] Connection cap exceeded for ${ip}`);
      await safeLogSession({ username, ip, action: 'throttled', detail: 'Connection cap reached' });
      return reject(new Error('Too many active connections. Please try again shortly.'));
    }

    // Failed login throttling
    if (isThrottled(throttleKey)) {
      console.warn(`[FTP] Locked out ${throttleKey}`);
      await safeLogSession({ username, ip, action: 'throttled', detail: 'Failed-login lockout' });
      return reject(new Error('Too many failed login attempts. Try again in 15 minutes.'));
    }

    try {
      const cred = await FtpCredential.findOne({ username }).select('+passwordHash');
      if (!cred || cred.revoked || new Date(cred.expiresAt).getTime() < Date.now()) {
        recordFailedLogin(throttleKey);
        await safeLogSession({
          eventId: cred?.eventId || null,
          credentialId: cred?._id || null,
          username,
          ip,
          action: 'login_failed',
          detail: !cred ? 'Unknown username' : cred.revoked ? 'Credential revoked' : 'Credential expired',
        });
        return reject(new Error('Invalid, expired, or revoked FTP credentials.'));
      }

      const valid = await cred.verifyPassword(password);
      if (!valid) {
        recordFailedLogin(throttleKey);
        await safeLogSession({
          eventId: cred.eventId,
          credentialId: cred._id,
          username,
          ip,
          action: 'login_failed',
          detail: 'Incorrect password',
        });
        return reject(new Error('Invalid FTP username or password.'));
      }

      const event = await Event.findById(cred.eventId).select('eventName status');
      if (!event || event.status === 'archived') {
        await safeLogSession({
          eventId: cred.eventId,
          credentialId: cred._id,
          username,
          ip,
          action: 'login_failed',
          detail: 'Event archived or deleted',
        });
        return reject(new Error('Target wedding event is archived or unavailable.'));
      }

      // Reset throttle counter & create isolated per-connection temporary jail
      failedLoginsByKey.delete(throttleKey);
      const sessionId = crypto.randomBytes(12).toString('hex');
      const jailDir = path.join(JAIL_BASE_DIR, sessionId);
      const uploadDir = path.join(jailDir, 'upload');
      fs.mkdirSync(uploadDir, { recursive: true });

      activeConnections += 1;
      activeByIp.set(ip, ipCount + 1);

      await FtpCredential.updateOne(
        { _id: cred._id },
        { $set: { lastLoginAt: new Date() } }
      );
      await safeLogSession({
        eventId: cred.eventId,
        credentialId: cred._id,
        username,
        ip,
        action: 'login_ok',
        detail: `Session ${sessionId} started for ${cred.label}`,
      });

      // Handle completed uploads -> validate -> ingestPhoto(source="ftp") -> delete temp file
      connection.on('STOR', async (error, filePath) => {
        if (error || !filePath) return;

        const originalName = path.basename(filePath);
        try {
          if (!isAllowedJpegFilename(originalName)) {
            await safeLogSession({
              eventId: cred.eventId,
              credentialId: cred._id,
              username,
              ip,
              action: 'file_rejected',
              detail: `Ignored non-JPEG or temp file: ${originalName}`,
            });
            return;
          }

          const stat = await fs.promises.stat(filePath);
          if (stat.size === 0 || stat.size > FTP_MAX_FILE_SIZE_BYTES) {
            await safeLogSession({
              eventId: cred.eventId,
              credentialId: cred._id,
              username,
              ip,
              action: 'file_rejected',
              detail: `Invalid file size (${stat.size} bytes): ${originalName}`,
            });
            return;
          }

          const buffer = await fs.promises.readFile(filePath);
          if (!hasJpegMagicBytes(buffer)) {
            await safeLogSession({
              eventId: cred.eventId,
              credentialId: cred._id,
              username,
              ip,
              action: 'file_rejected',
              detail: `Invalid JPEG header bytes: ${originalName}`,
            });
            return;
          }

          const result = await ingestPhoto(
            {
              buffer,
              size: buffer.length,
              mimetype: 'image/jpeg',
              originalname: originalName,
            },
            cred.eventId.toString(),
            'ftp',
            {
              uploaderId: null,
              uploaderLabel: cred.label,
            }
          );

          await FtpCredential.updateOne(
            { _id: cred._id },
            {
              $inc: result.duplicate ? {} : { uploadCount: 1 },
              $set: {
                lastFileReceivedAt: new Date(),
                lastFileName: originalName,
              },
            }
          );

          await safeLogSession({
            eventId: cred.eventId,
            credentialId: cred._id,
            username,
            ip,
            action: 'file_ingested',
            detail: result.duplicate
              ? `Duplicate skipped: ${originalName}`
              : `Ingested ${originalName} (${buffer.length} bytes)`,
          });
          console.log(`[FTP] Ingested ${originalName} for event ${cred.eventId} (${cred.label})`);
        } catch (err) {
          console.error(`[FTP] Failed ingesting ${originalName}:`, err.message);
          await safeLogSession({
            eventId: cred.eventId,
            credentialId: cred._id,
            username,
            ip,
            action: 'file_rejected',
            detail: `Ingest error on ${originalName}: ${err.message}`,
          });
        } finally {
          // Always delete temp file immediately after ingest attempt
          await fs.promises.unlink(filePath).catch(() => {});
        }
      });

      connection.once('close', async () => {
        activeConnections = Math.max(0, activeConnections - 1);
        const cur = activeByIp.get(ip) || 1;
        if (cur <= 1) activeByIp.delete(ip);
        else activeByIp.set(ip, cur - 1);

        cleanupDir(jailDir);
        await safeLogSession({
          eventId: cred.eventId,
          credentialId: cred._id,
          username,
          ip,
          action: 'disconnect',
          detail: `Session ${sessionId} closed`,
        });
      });

      return resolve({ root: jailDir, cwd: '/upload' });
    } catch (err) {
      console.error('[FTP] Login handler error:', err.message);
      return reject(new Error('Internal authentication error.'));
    }
  });

  await ftpServer.listen();
  console.log(
    `[FTP] SnapMemories Camera Ingest Server listening on ftp://${FTP_HOST}:${FTP_PORT} (PASV ${FTP_PASV_MIN}-${FTP_PASV_MAX})`
  );

  const shutdown = async () => {
    console.log('\n[FTP] Shutting down...');
    await ftpServer.close().catch(() => {});
    await closePhotoQueue().catch(() => {});
    await disconnectDB().catch(() => {});
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startFtpServer().catch((err) => {
  console.error('[FTP:BOOT] Failed to start:', err.message);
  process.exit(1);
});
