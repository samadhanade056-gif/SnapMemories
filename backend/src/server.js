import http from 'node:http';
import app from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { assertRequiredEnv, env } from './config/env.js';
import { closePhotoQueue, initPhotoQueue } from './queues/photoQueue.js';
import { ensureFacesCollection } from './config/qdrant.js';
import { initSocket } from './config/socket.js';
import {
  startBiometricRetentionScheduler,
  stopBiometricRetentionScheduler,
} from '../jobs/biometricRetentionJob.js';

let server;

async function startServer() {
  try {
    assertRequiredEnv();
    await connectDB();
    initPhotoQueue();
    ensureFacesCollection().catch(() => {});
    startBiometricRetentionScheduler();

    const httpServer = http.createServer(app);
    initSocket(httpServer);

    server = httpServer.listen(env.port, () => {
      console.log(
        `[SERVER] SnapMemories API running on http://localhost:${env.port} (${env.nodeEnv})`
      );
    });
  } catch (error) {
    console.error('[BOOT] Failed to start server:', error.message);
    process.exit(1);
  }
}

async function shutdown(signal) {
  console.log(`\n[SHUTDOWN] Received ${signal}. Closing server gracefully...`);
  if (server) {
    server.close(async () => {
      stopBiometricRetentionScheduler();
      await closePhotoQueue();
      await disconnectDB();
      console.log('[SHUTDOWN] Cleanup complete. Exiting.');
      process.exit(0);
    });
  } else {
    await disconnectDB();
    process.exit(0);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (err) => {
  console.error('[UNHANDLED REJECTION]', err);
  shutdown('unhandledRejection');
});

startServer();
