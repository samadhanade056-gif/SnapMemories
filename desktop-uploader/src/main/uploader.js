import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';

const MAX_CONCURRENCY = 3;
const MAX_RETRIES = 6;

function computeSha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

/**
 * Persistent 3-wide concurrent upload queue:
 * - SHA-256 deduplication against local store AND backend
 * - Optional sharp resize before upload (e.g., 2500px), keeping original untouched on disk!
 * - Exponential backoff auto-retry on network/server failure
 * - Live upload speed calculation (KB/s / MB/s)
 * - Pause / Resume support
 */
export class UploadQueueManager {
  constructor(store, onUpdate) {
    this.store = store;
    this.onUpdate = onUpdate;
    this.paused = false;
    this.activeCount = 0;
    this.connectionStatus = 'disconnected'; // disconnected | online | offline | error
    this.lastError = '';
    this.speedSamples = []; // [{ ts, bytes }]
    this.tickTimer = null;
  }

  startLoop() {
    if (this.tickTimer) return;
    this.tickTimer = setInterval(() => this.pump(), 1000);
    this.pump();
  }

  stopLoop() {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    this.emit();
    if (!this.paused) this.pump();
  }

  setConnectionStatus(status, error = '') {
    this.connectionStatus = status;
    this.lastError = error;
    this.emit();
  }

  getSpeedBytesPerSec() {
    const now = Date.now();
    this.speedSamples = this.speedSamples.filter((s) => now - s.ts <= 10000);
    const totalBytes = this.speedSamples.reduce((sum, s) => sum + s.bytes, 0);
    return Math.round(totalBytes / 10);
  }

  enqueueFile(filePath, size = 0) {
    const queue = this.store.get('queue') || [];
    const normalized = path.normalize(filePath);
    if (queue.some((item) => item.filePath === normalized && item.status !== 'failed')) {
      return;
    }

    const entry = {
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      filePath: normalized,
      filename: path.basename(normalized),
      size,
      status: 'pending',
      attempts: 0,
      nextRetryAt: 0,
      error: '',
      createdAt: Date.now(),
    };

    const nextQueue = [entry, ...queue].slice(0, 500);
    this.store.patch({ queue: nextQueue });
    this.emit();
    this.pump();
  }

  retryAllFailed() {
    const queue = (this.store.get('queue') || []).map((item) =>
      item.status === 'failed'
        ? { ...item, status: 'pending', attempts: 0, nextRetryAt: 0, error: '' }
        : item
    );
    this.store.patch({ queue });
    this.emit();
    this.pump();
  }

  clearCompleted() {
    const queue = (this.store.get('queue') || []).filter(
      (item) => item.status !== 'uploaded' && item.status !== 'duplicate'
    );
    this.store.patch({ queue });
    this.emit();
  }

  updateItem(id, patch) {
    const queue = (this.store.get('queue') || []).map((item) =>
      item.id === id ? { ...item, ...patch } : item
    );
    this.store.patch({ queue });
    this.emit();
  }

  pump() {
    if (this.paused) return;
    const token = this.store.get('uploadToken');
    if (!token) return;

    while (this.activeCount < MAX_CONCURRENCY) {
      const now = Date.now();
      const queue = this.store.get('queue') || [];
      const next = queue.find(
        (item) => item.status === 'pending' && (item.nextRetryAt || 0) <= now
      );
      if (!next) break;

      this.activeCount += 1;
      this.processItem(next).finally(() => {
        this.activeCount -= 1;
        this.pump();
      });
    }
  }

  async processItem(item) {
    this.updateItem(item.id, { status: 'uploading', error: '' });

    try {
      if (!fs.existsSync(item.filePath)) {
        this.updateItem(item.id, { status: 'failed', error: 'File moved or deleted' });
        return;
      }

      const originalBuffer = await fs.promises.readFile(item.filePath);
      const fileHash = computeSha256(originalBuffer);

      // Skip already-uploaded files by local SHA-256 hash cache
      if (this.store.hasUploadedHash(fileHash)) {
        this.updateItem(item.id, { status: 'duplicate', error: 'Already uploaded (hash match)' });
        return;
      }

      // Optional resize before upload (original file on disk is NEVER modified)
      let uploadBuffer = originalBuffer;
      if (this.store.get('resizeEnabled')) {
        const maxEdge = Number(this.store.get('resizeMaxEdge')) || 2500;
        const quality = Number(this.store.get('resizeQuality')) || 85;
        try {
          uploadBuffer = await sharp(originalBuffer)
            .rotate()
            .resize({ width: maxEdge, height: maxEdge, fit: 'inside', withoutEnlargement: true })
            .jpeg({ quality, mozjpeg: true })
            .toBuffer();
        } catch {
          uploadBuffer = originalBuffer;
        }
      }

      const serverUrl = (this.store.get('serverUrl') || 'http://localhost:5000').replace(/\/+$/, '');
      const token = this.store.get('uploadToken');

      const form = new FormData();
      form.append('source', 'desktop_uploader');
      form.append('photos', new Blob([uploadBuffer], { type: 'image/jpeg' }), item.filename);

      const response = await fetch(`${serverUrl}/api/photos/upload`, {
        method: 'POST',
        headers: {
          'X-Upload-Token': token,
        },
        body: form,
      });

      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body.message || `HTTP ${response.status}`);
      }

      this.speedSamples.push({ ts: Date.now(), bytes: uploadBuffer.length });
      this.store.addUploadedHash(fileHash);

      const isDup = (body.duplicates?.length || 0) > 0 && (body.uploaded?.length || 0) === 0;
      const totalSent = isDup
        ? this.store.get('totalSent') || 0
        : (this.store.get('totalSent') || 0) + 1;

      this.store.patch({ totalSent });
      this.setConnectionStatus('online', '');
      this.updateItem(item.id, {
        status: isDup ? 'duplicate' : 'uploaded',
        size: uploadBuffer.length,
        error: isDup ? 'Skipped duplicate on server' : '',
      });
    } catch (err) {
      const nextAttempts = (item.attempts || 0) + 1;
      const errMsg = err.message || 'Upload failed';
      this.setConnectionStatus('error', errMsg);

      if (nextAttempts < MAX_RETRIES) {
        // Exponential backoff: 2s, 4s, 8s, 16s, 32s...
        const delayMs = Math.min(60000, Math.pow(2, nextAttempts) * 1000);
        this.updateItem(item.id, {
          status: 'pending',
          attempts: nextAttempts,
          nextRetryAt: Date.now() + delayMs,
          error: `Retry #${nextAttempts} in ${Math.round(delayMs / 1000)}s (${errMsg})`,
        });
      } else {
        this.updateItem(item.id, {
          status: 'failed',
          attempts: nextAttempts,
          error: errMsg,
        });
      }
    }
  }

  getSnapshot() {
    const queue = this.store.get('queue') || [];
    return {
      serverUrl: this.store.get('serverUrl'),
      hasToken: Boolean(this.store.get('uploadToken')),
      eventLabel: this.store.get('eventLabel'),
      shooterLabel: this.store.get('shooterLabel'),
      watchFolder: this.store.get('watchFolder'),
      resizeEnabled: Boolean(this.store.get('resizeEnabled')),
      resizeMaxEdge: Number(this.store.get('resizeMaxEdge')) || 2500,
      paused: this.paused,
      connectionStatus: this.connectionStatus,
      lastError: this.lastError,
      speedBytesPerSec: this.getSpeedBytesPerSec(),
      totalSent: this.store.get('totalSent') || 0,
      activeUploads: this.activeCount,
      counts: {
        pending: queue.filter((q) => q.status === 'pending').length,
        uploading: queue.filter((q) => q.status === 'uploading').length,
        uploaded: queue.filter((q) => q.status === 'uploaded').length,
        duplicate: queue.filter((q) => q.status === 'duplicate').length,
        failed: queue.filter((q) => q.status === 'failed').length,
      },
      queue: queue.slice(0, 80),
    };
  }

  emit() {
    this.onUpdate?.(this.getSnapshot());
  }
}
