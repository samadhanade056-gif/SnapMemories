import Redis from 'ioredis';
import { Queue, Worker } from 'bullmq';
import { processPhotoJob } from '../../jobs/photoProcessor.js';

export const PHOTO_QUEUE_NAME = 'photo-processing';

const redisUrl = (process.env.REDIS_URL || '').trim();
const isProduction = process.env.NODE_ENV === 'production';
const effectiveRedisUrl = redisUrl || (isProduction ? '' : 'redis://127.0.0.1:6379');

let connection = null;
let photoQueue = null;
let photoWorker = null;
let redisReady = false;
let warnedUnavailable = false;

// Lightweight in-process async queue used automatically when Redis is offline
const LOCAL_CONCURRENCY = 2;
const localQueue = [];
let localActive = 0;

async function runLocalJobWithRetry(payload, attempt = 1) {
  try {
    const result = await processPhotoJob(payload);
    console.log(
      `[QUEUE:IN-PROCESS] Processed photo ${payload?.photoId} (faces: ${result?.totalFaces ?? 0})`
    );
  } catch (err) {
    console.error(
      `[QUEUE:IN-PROCESS] Photo ${payload?.photoId} failed (attempt ${attempt}/2):`,
      err?.message || err
    );
    if (attempt < 2) {
      setTimeout(() => {
        localQueue.push({ payload, attempt: attempt + 1 });
        drainLocalQueue();
      }, 2000 * attempt);
    }
  }
}

function drainLocalQueue() {
  while (localActive < LOCAL_CONCURRENCY && localQueue.length > 0) {
    const next = localQueue.shift();
    localActive += 1;
    setImmediate(async () => {
      try {
        await runLocalJobWithRetry(next.payload, next.attempt);
      } finally {
        localActive -= 1;
        drainLocalQueue();
      }
    });
  }
}

function logUnavailableOnce(message) {
  if (!warnedUnavailable) {
    warnedUnavailable = true;
    console.warn(
      `[QUEUE] ${message} — running AI jobs automatically via in-process background queue.`
    );
  }
}

export function isQueueReady() {
  return redisReady && Boolean(photoQueue);
}

export function initPhotoQueue() {
  if (photoQueue) return photoQueue;

  if (!effectiveRedisUrl) {
    logUnavailableOnce('REDIS_URL not configured in production');
    return null;
  }

  try {
    connection = new Redis(effectiveRedisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      lazyConnect: true,
      retryStrategy(times) {
        if (times > 3) {
          logUnavailableOnce(`Redis unreachable at ${effectiveRedisUrl}`);
          return null;
        }
        return Math.min(times * 500, 2000);
      },
    });

    connection.on('ready', () => {
      redisReady = true;
      warnedUnavailable = false;
      console.log(
        `[QUEUE] Redis connected (${effectiveRedisUrl}) — BullMQ "${PHOTO_QUEUE_NAME}" worker active.`
      );
    });

    connection.on('error', (err) => {
      redisReady = false;
      logUnavailableOnce(`Redis connection error (${err.code || err.message})`);
    });

    connection.connect().catch((err) => {
      logUnavailableOnce(`Redis connect skipped (${err.code || err.message})`);
    });

    photoQueue = new Queue(PHOTO_QUEUE_NAME, {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2500 },
        removeOnComplete: 500,
        removeOnFail: 500,
      },
    });

    // Connected BullMQ Worker executing /backend/jobs/photoProcessor.js
    photoWorker = new Worker(
      PHOTO_QUEUE_NAME,
      async (job) => processPhotoJob(job.data),
      {
        connection,
        concurrency: 2,
      }
    );

    photoWorker.on('error', () => {
      // Handled gracefully by connection error listener above
    });

    photoWorker.on('completed', (job, result) => {
      console.log(
        `[BULLMQ:${PHOTO_QUEUE_NAME}] Job ${job.id} completed:`,
        result
      );
    });

    photoWorker.on('failed', (job, err) => {
      console.error(
        `[BULLMQ:${PHOTO_QUEUE_NAME}] Job ${job?.id} failed (attempt ${job?.attemptsMade}):`,
        err?.message
      );
    });

    return photoQueue;
  } catch (err) {
    logUnavailableOnce(`Queue init failed (${err.message})`);
    return null;
  }
}

export async function enqueuePhotoProcessing(payload) {
  if (!photoQueue) {
    initPhotoQueue();
  }

  if (redisReady && photoQueue) {
    try {
      const job = await photoQueue.add('detect-faces', payload);
      return { queued: true, mode: 'bullmq', jobId: job.id };
    } catch (err) {
      logUnavailableOnce(`Failed to enqueue job (${err.message})`);
    }
  }

  // Redis offline: execute AI face detection automatically via in-process background queue
  const jobId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  localQueue.push({ payload, attempt: 1 });
  drainLocalQueue();
  console.log(
    `[QUEUE:IN-PROCESS] Auto-queued photo ${payload?.photoId} for AI processing (${jobId})`
  );
  return { queued: true, mode: 'in-process', jobId };
}

export async function closePhotoQueue() {
  await Promise.allSettled([
    photoWorker?.close(),
    photoQueue?.close(),
    connection?.quit(),
  ]);
  photoWorker = null;
  photoQueue = null;
  connection = null;
  redisReady = false;
}
