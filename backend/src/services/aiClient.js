import fs from 'node:fs';
import path from 'node:path';
import { LOCAL_PHOTOS_DIR } from '../config/cloudinary.js';

const isProduction = process.env.NODE_ENV === 'production';
const rawAiUrl = (process.env.AI_SERVICE_URL || '').trim().replace(/\/+$/, '');
const AI_SERVICE_URL = rawAiUrl || (isProduction ? '' : 'http://127.0.0.1:8000');
const AI_SERVICE_API_KEY = process.env.AI_SERVICE_API_KEY || '';
const AI_TIMEOUT_MS = Number(process.env.AI_SERVICE_TIMEOUT_MS) || 90000;
const AI_HEALTH_TIMEOUT_MS = Number(process.env.AI_HEALTH_TIMEOUT_MS) || 15000;

function getHeaders(extra = {}) {
  return {
    'X-API-Key': AI_SERVICE_API_KEY,
    ...extra,
  };
}

/**
 * Calls the FastAPI POST /detect-embed endpoint.
 * - For remote Cloudinary URLs: sends JSON `{ image_url }`.
 * - For local development files (`publicId` starting with `local:`): reads bytes & sends multipart `file`.
 */
export async function detectAndEmbedPhoto({ imageUrl, publicId }) {
  if (!AI_SERVICE_URL) {
    throw new Error('AI_SERVICE_URL is not configured in production.');
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    let response;

    if (publicId && publicId.startsWith('local:')) {
      const relative = publicId.replace(/^local:/, '');
      const fullPath = path.join(LOCAL_PHOTOS_DIR, relative);
      if (!fullPath.startsWith(LOCAL_PHOTOS_DIR) || !fs.existsSync(fullPath)) {
        throw new Error(`Local photo file not found: ${relative}`);
      }

      const buffer = await fs.promises.readFile(fullPath);
      const ext = path.extname(fullPath).toLowerCase();
      const mime =
        ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';

      const form = new FormData();
      form.append('file', new Blob([buffer], { type: mime }), path.basename(fullPath));

      response = await fetch(`${AI_SERVICE_URL}/detect-embed`, {
        method: 'POST',
        headers: getHeaders(),
        body: form,
        signal: controller.signal,
      });
    } else {
      response = await fetch(`${AI_SERVICE_URL}/detect-embed`, {
        method: 'POST',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ image_url: imageUrl }),
        signal: controller.signal,
      });
    }

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(
        `AI service returned HTTP ${response.status}: ${errBody || response.statusText}`
      );
    }

    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Calls FastAPI POST /detect-embed with a guest selfie file buffer.
 */
export async function detectAndEmbedBuffer(buffer, { filename = 'selfie.jpg', mimetype = 'image/jpeg' } = {}) {
  if (!AI_SERVICE_URL) {
    throw new Error('AI_SERVICE_URL is not configured in production.');
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const form = new FormData();
    form.append('file', new Blob([buffer], { type: mimetype }), filename);

    const response = await fetch(`${AI_SERVICE_URL}/detect-embed`, {
      method: 'POST',
      headers: getHeaders(),
      body: form,
      signal: controller.signal,
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(
        `AI service returned HTTP ${response.status}: ${errBody || response.statusText}`
      );
    }

    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Lightweight reachability check against FastAPI GET /health (15s timeout to tolerate cold starts).
 */
export async function checkAiServiceHealth() {
  if (!AI_SERVICE_URL) {
    return {
      ready: false,
      url: null,
      error: 'AI_SERVICE_URL not configured',
    };
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AI_HEALTH_TIMEOUT_MS);

  try {
    const response = await fetch(`${AI_SERVICE_URL}/health`, {
      method: 'GET',
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        ready: false,
        url: AI_SERVICE_URL,
        error: `HTTP ${response.status}`,
      };
    }

    const body = await response.json().catch(() => ({}));
    return {
      ready: body.model_loaded !== false,
      status: body.status || 'ok',
      model: body.model || null,
      provider: body.provider || null,
      url: AI_SERVICE_URL,
    };
  } catch (err) {
    return {
      ready: false,
      url: AI_SERVICE_URL,
      error:
        err.name === 'AbortError'
          ? `Timed out (${Math.round(AI_HEALTH_TIMEOUT_MS / 1000)}s)`
          : err.message || 'Unreachable',
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Non-blocking warm-up ping fired when a guest opens an event gallery so the
 * free-tier AI service is already awake by the time they snap a selfie.
 */
let lastWarmAt = 0;
export function warmAiService() {
  if (!AI_SERVICE_URL) return;
  const now = Date.now();
  if (now - lastWarmAt < 60_000) return; // debounce to at most once per minute
  lastWarmAt = now;
  fetch(`${AI_SERVICE_URL}/health`, { method: 'GET' }).catch(() => {});
}
