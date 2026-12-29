import axios from 'axios';
import toast from 'react-hot-toast';

const TOKEN_STORAGE_KEY = 'snapmemories_auth_token';
const GUEST_TOKEN_STORAGE_KEY = 'snapmemories_guest_session';

const rawBaseURL = (import.meta.env.VITE_API_URL || '/api').trim();
const baseURL = rawBaseURL.replace(/\/+$/, '') || '/api';

/**
 * Shared Axios instance configured for SnapMemories API.
 * - Attaches Bearer auth token automatically when present.
 * - Normalizes error messages across network, validation, and server failures.
 * - Triggers toast notifications for actionable errors (opt out with `{ skipErrorToast: true }`).
 * - Dispatches a window event on 401 so auth contexts can react cleanly without circular imports.
 */
const api = axios.create({
  baseURL,
  // 90s accommodates Render free-tier cold starts (20–60s) and large Cloudinary uploads
  timeout: 90000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage failures (e.g., restricted private browsing)
  }
}

export function clearAuthToken() {
  setAuthToken(null);
}

export function getGuestSessionToken() {
  try {
    return sessionStorage.getItem(GUEST_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setGuestSessionToken(token) {
  try {
    if (token) {
      sessionStorage.setItem(GUEST_TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(GUEST_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage failures
  }
}

// Request interceptor: attach JWT or guest session token & preserve multipart boundaries
api.interceptors.request.use(
  (config) => {
    const token = getAuthToken();
    if (token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    const guestToken = getGuestSessionToken();
    if (guestToken && !config.headers['X-Guest-Session']) {
      config.headers['X-Guest-Session'] = guestToken;
    }

    // Let browser set multipart boundary automatically for FormData payloads
    if (config.data instanceof FormData) {
      delete config.headers['Content-Type'];
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Extract a clean, human-readable error message from Axios error responses
export function extractApiErrorMessage(error) {
  if (!error) return 'An unexpected error occurred.';

  if (error.response?.data) {
    const data = error.response.data;
    if (typeof data.message === 'string' && data.message.trim()) return data.message;
    if (typeof data.error === 'string' && data.error.trim()) return data.error;
    if (Array.isArray(data.errors) && data.errors.length > 0) {
      const first = data.errors[0];
      return typeof first === 'string' ? first : first?.message || first?.msg || 'Validation failed.';
    }
  }

  if (error.code === 'ECONNABORTED') {
    return 'The request timed out. Please try again.';
  }

  if (error.message === 'Network Error') {
    return 'Unable to reach the server. Please check your connection.';
  }

  return error.message || 'Something went wrong. Please try again.';
}

// Response interceptor: normalize errors, handle 401 expiry, surface helpful toasts
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const config = error.config || {};
    const message = extractApiErrorMessage(error);

    const normalizedError = Object.assign(error, {
      friendlyMessage: message,
      statusCode: status || 0,
    });

    if (status === 401 && !config.skipAuthRedirect) {
      const hadToken = Boolean(getAuthToken());
      clearAuthToken();

      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('snapmemories:unauthorized', {
            detail: { status, message, hadToken },
          })
        );
      }

      // Notify signed-in users whose session expired
      if (hadToken && !config.skipErrorToast) {
        toast.error('Your session has expired. Please sign in again.', {
          id: 'auth-expired',
        });
      }
      return Promise.reject(normalizedError);
    }

    if (!config.skipErrorToast) {
      if (status === 403) {
        toast.error(message || 'You do not have permission to perform this action.');
      } else if (status === 429) {
        toast.error('Too many requests. Please wait a moment and try again.', {
          id: 'rate-limit',
        });
      } else if (status >= 500) {
        toast.error('Our servers hit a snag. Please try again shortly.');
      } else if (!status) {
        toast.error(message, { id: 'network-error' });
      } else {
        toast.error(message);
      }
    }

    return Promise.reject(normalizedError);
  }
);

export default api;
