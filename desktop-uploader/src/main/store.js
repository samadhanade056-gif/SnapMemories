import fs from 'node:fs';
import path from 'node:path';

/**
 * Crash-safe atomic JSON persistence stored inside Electron's userData directory.
 * Preserves watched folder, token, uploaded SHA-256 hashes, and pending/failed queue
 * across app restarts and unexpected reboots.
 */
export class PersistentStore {
  constructor(dataDir) {
    this.filePath = path.join(dataDir, 'snapmemories-state.json');
    this.state = {
      serverUrl: 'http://localhost:5000',
      uploadToken: '',
      eventLabel: '',
      shooterLabel: '',
      watchFolder: '',
      resizeEnabled: true,
      resizeMaxEdge: 2500,
      resizeQuality: 85,
      uploadedHashes: [],
      queue: [],
      totalSent: 0,
    };
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        this.state = { ...this.state, ...parsed };

        // Reset any mid-flight 'uploading' jobs back to 'pending' after crash/reboot
        this.state.queue = (this.state.queue || []).map((item) =>
          item.status === 'uploading'
            ? { ...item, status: 'pending', nextRetryAt: 0 }
            : item
        );
      }
    } catch {
      // Keep clean default state if store file is corrupted
    }
  }

  save() {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmpPath = `${this.filePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), 'utf-8');
      fs.renameSync(tmpPath, this.filePath);
    } catch (err) {
      console.error('[STORE] Failed to persist state:', err.message);
    }
  }

  get(key) {
    return this.state[key];
  }

  getAll() {
    return this.state;
  }

  patch(updates) {
    this.state = { ...this.state, ...updates };
    this.save();
    return this.state;
  }

  hasUploadedHash(hash) {
    return this.state.uploadedHashes.includes(hash);
  }

  addUploadedHash(hash) {
    if (!hash || this.state.uploadedHashes.includes(hash)) return;
    this.state.uploadedHashes.push(hash);
    // Keep last 50,000 hashes bounded
    if (this.state.uploadedHashes.length > 50000) {
      this.state.uploadedHashes = this.state.uploadedHashes.slice(-50000);
    }
    this.save();
  }
}
