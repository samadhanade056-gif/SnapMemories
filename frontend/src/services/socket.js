import { io } from 'socket.io-client';

// Empty string uses same-origin (Vite dev proxy forwards /socket.io with ws: true)
const SOCKET_BASE_URL = import.meta.env.VITE_SOCKET_URL || '';

function resolveUrl(namespace) {
  const base = SOCKET_BASE_URL.replace(/\/+$/, '');
  return base ? `${base}${namespace}` : namespace;
}

/**
 * Authenticated photographer/admin socket (/studio namespace).
 * Sends httpOnly JWT cookie automatically via `withCredentials: true`.
 * Automatically reconnects with exponential backoff and never throws synchronously.
 */
export function createStudioSocket() {
  return io(resolveUrl('/studio'), {
    withCredentials: true,
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 8,
    reconnectionDelay: 1200,
    reconnectionDelayMax: 10000,
    timeout: 10000,
  });
}

/**
 * Public guest socket (/guest namespace), scoped strictly by event `qrToken`.
 */
export function createGuestSocket(qrToken) {
  return io(resolveUrl('/guest'), {
    auth: { qrToken },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 8,
    reconnectionDelay: 1500,
    reconnectionDelayMax: 12000,
    timeout: 10000,
  });
}
