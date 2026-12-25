import net from 'node:net';
import mongoose from 'mongoose';
import { Event } from '../models/Event.js';
import {
  FtpCredential,
  generateFtpPassword,
  generateFtpUsername,
  hashFtpPassword,
} from '../models/FtpCredential.js';
import { FtpSessionLog } from '../models/FtpSessionLog.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';

function assertObjectId(id, label = 'ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${label}.`);
  }
}

function assertEventOwnership(event, user) {
  if (!event) throw new ApiError(404, 'Event not found.');
  const isOwner = event.photographerId.toString() === user._id.toString();
  if (!isOwner && user.role !== 'admin') {
    throw new ApiError(403, 'You do not have permission to manage this event.');
  }
}

function getFtpConnectionConfig() {
  return {
    host: process.env.FTP_PUBLIC_HOST || '127.0.0.1',
    port: Number(process.env.FTP_PORT) || 2121,
    passiveRange: `${process.env.FTP_PASV_MIN || 30000}-${process.env.FTP_PASV_MAX || 30100}`,
    ftpsEnabled: Boolean(process.env.FTP_TLS_CERT_PATH && process.env.FTP_TLS_KEY_PATH),
    folder: '/upload',
  };
}

/**
 * @route   POST /api/events/:eventId/ftp-credentials
 * @desc    Generate per-event FTP credentials (random username/password, shown ONCE, stored hashed)
 * @access  Private (photographer | admin)
 */
export const createFtpCredential = asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  assertEventOwnership(event, req.user);

  const label = String(req.body?.label || 'Camera 1').trim();
  const expiresInHours = Math.min(24 * 90, Math.max(1, Number(req.body?.expiresInHours) || 72));

  if (label.length < 2) {
    throw new ApiError(400, 'Please provide a camera label (at least 2 characters).');
  }

  const username = generateFtpUsername();
  const rawPassword = generateFtpPassword();
  const passwordHash = await hashFtpPassword(rawPassword);
  const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);

  const cred = await FtpCredential.create({
    eventId: event._id,
    photographerId: req.user._id,
    label,
    username,
    passwordHash,
    remoteFolder: '/upload',
    expiresAt,
  });

  return res.status(201).json({
    success: true,
    message: `FTP credentials generated for "${label}". Save the password now — it is shown only once.`,
    credential: cred.toJSON(),
    password: rawPassword,
    connection: getFtpConnectionConfig(),
  });
});

/**
 * @route   GET /api/events/:eventId/ftp-credentials
 * @desc    List FTP credentials, connection config, and recent session logs
 * @access  Private (photographer | admin)
 */
export const listFtpCredentials = asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  assertEventOwnership(event, req.user);

  const [credentials, recentLogs] = await Promise.all([
    FtpCredential.find({ eventId: event._id }).sort({ createdAt: -1 }),
    FtpSessionLog.find({ eventId: event._id }).sort({ createdAt: -1 }).limit(15),
  ]);

  const latestFileCred = credentials
    .filter((c) => c.lastFileReceivedAt)
    .sort((a, b) => new Date(b.lastFileReceivedAt) - new Date(a.lastFileReceivedAt))[0];

  return res.status(200).json({
    success: true,
    connection: getFtpConnectionConfig(),
    credentials: credentials.map((c) => c.toJSON()),
    recentLogs: recentLogs.map((l) => l.toJSON()),
    lastFileReceived: latestFileCred
      ? {
          at: latestFileCred.lastFileReceivedAt,
          fileName: latestFileCred.lastFileName,
          cameraLabel: latestFileCred.label,
        }
      : null,
  });
});

/**
 * @route   PATCH /api/events/:eventId/ftp-credentials/:credId/revoke
 * @desc    Revoke an FTP credential immediately
 * @access  Private (photographer | admin)
 */
export const revokeFtpCredential = asyncHandler(async (req, res) => {
  const { eventId, credId } = req.params;
  assertObjectId(eventId, 'event ID');
  assertObjectId(credId, 'credential ID');

  const event = await Event.findById(eventId);
  assertEventOwnership(event, req.user);

  const cred = await FtpCredential.findOne({ _id: credId, eventId: event._id });
  if (!cred) throw new ApiError(404, 'FTP credential not found.');

  cred.revoked = true;
  await cred.save();

  return res.status(200).json({
    success: true,
    message: `FTP access revoked for "${cred.label}".`,
    credential: cred.toJSON(),
  });
});

/**
 * @route   POST /api/events/:eventId/ftp-credentials/:credId/regenerate
 * @desc    Rotate password, extend expiry, un-revoke credential (password shown once)
 * @access  Private (photographer | admin)
 */
export const regenerateFtpCredential = asyncHandler(async (req, res) => {
  const { eventId, credId } = req.params;
  assertObjectId(eventId, 'event ID');
  assertObjectId(credId, 'credential ID');

  const event = await Event.findById(eventId);
  assertEventOwnership(event, req.user);

  const cred = await FtpCredential.findOne({ _id: credId, eventId: event._id });
  if (!cred) throw new ApiError(404, 'FTP credential not found.');

  const expiresInHours = Math.min(24 * 90, Math.max(1, Number(req.body?.expiresInHours) || 72));
  const rawPassword = generateFtpPassword();
  cred.passwordHash = await hashFtpPassword(rawPassword);
  cred.revoked = false;
  cred.expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);
  await cred.save();

  return res.status(200).json({
    success: true,
    message: `New FTP password generated for "${cred.label}".`,
    credential: cred.toJSON(),
    password: rawPassword,
    connection: getFtpConnectionConfig(),
  });
});

/**
 * @route   POST /api/events/:eventId/ftp-credentials/test
 * @desc    TCP reachability check against the standalone FTP ingest server
 * @access  Private (photographer | admin)
 */
export const testFtpServerConnection = asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  assertEventOwnership(event, req.user);

  const config = getFtpConnectionConfig();
  const targetHost = process.env.FTP_INTERNAL_HOST || '127.0.0.1';
  const targetPort = config.port;

  const startedAt = Date.now();
  const reachable = await new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(2500);

    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });

    socket.connect(targetPort, targetHost);
  });

  const latencyMs = Date.now() - startedAt;

  return res.status(200).json({
    success: true,
    reachable,
    latencyMs,
    connection: config,
    message: reachable
      ? `FTP server is reachable on port ${targetPort} (${latencyMs} ms).`
      : `FTP ingest server is not listening on ${targetHost}:${targetPort}. Start /backend/ftp-server and try again.`,
  });
});
