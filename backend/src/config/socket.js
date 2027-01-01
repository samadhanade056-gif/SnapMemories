import { Server } from 'socket.io';
import { env } from './env.js';
import { verifyAuthToken } from '../utils/token.js';
import { User } from '../models/User.js';
import { Event } from '../models/Event.js';
import { Photo } from '../models/Photo.js';

let ioInstance = null;
let studioNamespace = null;
let guestNamespace = null;

function parseCookies(cookieHeader = '') {
  const result = {};
  for (const pair of cookieHeader.split(';')) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = decodeURIComponent(pair.slice(idx + 1).trim());
    result[key] = val;
  }
  return result;
}

export function getIO() {
  return ioInstance;
}

export function initSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: env.clientOrigins,
      credentials: true,
      methods: ['GET', 'POST'],
    },
    transports: ['websocket', 'polling'],
    pingInterval: 25000,
    pingTimeout: 20000,
  });

  /* ------------------------------------------------------------------------ */
  /* Authenticated Photographer / Admin Namespace: /studio                    */
  /* ------------------------------------------------------------------------ */
  studioNamespace = ioInstance.of('/studio');

  studioNamespace.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers?.cookie || '');
      const token =
        cookies[env.cookieName] ||
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization?.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.split(' ')[1]
          : null);

      if (!token) {
        return next(new Error('Authentication required for /studio socket.'));
      }

      const decoded = verifyAuthToken(token);
      const user = await User.findById(decoded.sub).select('name email role studioName');
      if (!user) {
        return next(new Error('Account not found.'));
      }

      socket.user = user;
      return next();
    } catch {
      return next(new Error('Invalid or expired session token.'));
    }
  });

  studioNamespace.on('connection', (socket) => {
    socket.on('join:event', async ({ eventId } = {}, ack) => {
      try {
        if (!eventId) {
          return ack?.({ ok: false, error: 'eventId required' });
        }
        const event = await Event.findById(eventId).select('photographerId');
        if (!event) {
          return ack?.({ ok: false, error: 'Event not found' });
        }
        const isOwner = event.photographerId.toString() === socket.user._id.toString();
        if (!isOwner && socket.user.role !== 'admin') {
          return ack?.({ ok: false, error: 'Forbidden' });
        }

        const room = `event:${eventId}`;
        await socket.join(room);
        return ack?.({ ok: true, room });
      } catch {
        return ack?.({ ok: false, error: 'Failed to join event room' });
      }
    });

    socket.on('leave:event', ({ eventId } = {}) => {
      if (eventId) socket.leave(`event:${eventId}`);
    });
  });

  /* ------------------------------------------------------------------------ */
  /* Public Guest Namespace: /guest (authenticated strictly via qrToken)      */
  /* ------------------------------------------------------------------------ */
  guestNamespace = ioInstance.of('/guest');

  guestNamespace.use(async (socket, next) => {
    try {
      const qrToken = socket.handshake.auth?.qrToken || socket.handshake.query?.qrToken;
      if (!qrToken || typeof qrToken !== 'string' || qrToken.trim().length < 6) {
        return next(new Error('Valid qrToken is required.'));
      }

      const event = await Event.findOne({ qrToken: qrToken.trim() }).select(
        '_id status settings.expiryDate'
      );
      if (!event || event.status === 'draft' || event.status === 'archived') {
        return next(new Error('Gallery is unavailable.'));
      }
      if (
        event.settings?.expiryDate &&
        new Date(event.settings.expiryDate).getTime() < Date.now()
      ) {
        return next(new Error('Gallery link expired.'));
      }

      socket.eventId = event._id.toString();
      socket.qrToken = qrToken.trim();
      return next();
    } catch {
      return next(new Error('Could not authorize guest socket.'));
    }
  });

  guestNamespace.on('connection', (socket) => {
    const room = `guest:${socket.eventId}`;
    socket.join(room);
    socket.emit('guest:connected', { eventId: socket.eventId });
  });

  console.log('[SOCKET.IO] Initialized /studio (auth) and /guest (qrToken) namespaces.');
  return ioInstance;
}

/* -------------------------------------------------------------------------- */
/* Event Emitters                                                             */
/* -------------------------------------------------------------------------- */
export function emitPhotoUploaded(eventId, payload, { broadcastGuest = true } = {}) {
  const id = String(eventId);
  studioNamespace?.to(`event:${id}`).emit('photo:uploaded', payload);
  if (broadcastGuest) {
    guestNamespace?.to(`guest:${id}`).emit('photo:uploaded', payload);
  }
}

export function emitPhotoApproved(eventId, payload) {
  const id = String(eventId);
  studioNamespace?.to(`event:${id}`).emit('photo:approved', payload);
  guestNamespace?.to(`guest:${id}`).emit('photo:approved', payload);
  // Also emit photo:uploaded to guests so approved photos animate right into the live gallery
  guestNamespace?.to(`guest:${id}`).emit('photo:uploaded', payload);
}

export function emitUploadTokenConnected(eventId, payload) {
  const id = String(eventId);
  studioNamespace?.to(`event:${id}`).emit('upload:token-connected', payload);
}

export function emitPhotoProcessed(eventId, payload, { includeUrlsForGuests = true } = {}) {
  const id = String(eventId);
  studioNamespace?.to(`event:${id}`).emit('photo:processed', payload);
  if (includeUrlsForGuests) {
    guestNamespace?.to(`guest:${id}`).emit('photo:processed', payload);
  } else {
    // Strip photo URLs when broadcasting index completion to Private "Only You" albums
    guestNamespace?.to(`guest:${id}`).emit('photo:processed', {
      eventId: payload?.eventId,
      aiStatus: payload?.aiStatus,
      privateOnlyYou: true,
    });
  }
}

export function emitAiProgress(eventId, progress) {
  const id = String(eventId);
  studioNamespace?.to(`event:${id}`).emit('ai:progress', progress);
}

export async function broadcastEventAiProgress(eventId) {
  if (!studioNamespace) return;
  try {
    const countsAgg = await Photo.aggregate([
      { $match: { eventId: eventId } },
      {
        $group: {
          _id: '$aiStatus',
          count: { $sum: 1 },
          faces: { $sum: { $ifNull: ['$totalFaces', 0] } },
        },
      },
    ]);

    const counts = { completed: 0, processing: 0, pending: 0, failed: 0 };
    let totalFaces = 0;
    for (const row of countsAgg) {
      if (row._id in counts) counts[row._id] = row.count;
      totalFaces += row.faces || 0;
    }

    const total = counts.completed + counts.processing + counts.pending + counts.failed;
    const percent = total > 0 ? Math.round((counts.completed / total) * 100) : 0;

    emitAiProgress(eventId, {
      eventId: String(eventId),
      total,
      completed: counts.completed,
      processing: counts.processing,
      pending: counts.pending,
      failed: counts.failed,
      totalFaces,
      percent,
    });
  } catch {
    // Non-fatal real-time broadcast helper
  }
}
