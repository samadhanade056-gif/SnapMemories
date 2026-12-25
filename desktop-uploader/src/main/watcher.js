import fs from 'node:fs';
import path from 'node:path';
import chokidar from 'chokidar';

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg']);
const IGNORED_SUFFIXES = ['.tmp', '.part', '.partial', '.cr2', '.cr3', '.nef', '.arw', '.dng'];

function isJpegCandidate(filePath) {
  const base = path.basename(filePath).toLowerCase();
  if (!base || base.startsWith('.') || base.includes('.~')) return false;
  if (IGNORED_SUFFIXES.some((s) => base.endsWith(s))) return false;
  return ALLOWED_EXTENSIONS.has(path.extname(base));
}

/**
 * Waits until a newly written tethered photo stops growing (file size is stable
 * across consecutive polls) so partial Lightroom / Capture One exports are never uploaded.
 */
export async function waitForStableFile(filePath, { pollMs = 700, stableChecks = 2, maxWaitMs = 30000 } = {}) {
  const started = Date.now();
  let lastSize = -1;
  let stableCount = 0;

  while (Date.now() - started < maxWaitMs) {
    try {
      const stat = await fs.promises.stat(filePath);
      if (stat.size > 0 && stat.size === lastSize) {
        stableCount += 1;
        if (stableCount >= stableChecks) {
          return stat.size;
        }
      } else {
        stableCount = 0;
        lastSize = stat.size;
      }
    } catch {
      return null; // File removed or renamed mid-write
    }
    await new Promise((r) => setTimeout(r, pollMs));
  }

  return lastSize > 0 ? lastSize : null;
}

export class FolderWatcher {
  constructor(onNewFile) {
    this.watcher = null;
    this.folder = '';
    this.onNewFile = onNewFile;
    this.inFlightPaths = new Set();
  }

  async start(folderPath) {
    await this.stop();
    if (!folderPath || !fs.existsSync(folderPath)) return false;

    this.folder = folderPath;
    this.watcher = chokidar.watch(folderPath, {
      ignored: /(^|[/\\])\../,
      persistent: true,
      ignoreInitial: false, // Picks up existing unsynced JPEGs on restart/reboot!
      depth: 3,
      awaitWriteFinish: {
        stabilityThreshold: 1200,
        pollInterval: 300,
      },
    });

    const handlePath = async (filePath) => {
      if (!isJpegCandidate(filePath) || this.inFlightPaths.has(filePath)) return;
      this.inFlightPaths.add(filePath);

      try {
        const stableSize = await waitForStableFile(filePath);
        if (stableSize && stableSize > 0) {
          this.onNewFile(filePath, stableSize);
        }
      } finally {
        this.inFlightPaths.delete(filePath);
      }
    };

    this.watcher.on('add', handlePath);
    this.watcher.on('change', handlePath);
    return true;
  }

  async stop() {
    if (this.watcher) {
      await this.watcher.close().catch(() => {});
      this.watcher = null;
    }
    this.folder = '';
    this.inFlightPaths.clear();
  }
}
