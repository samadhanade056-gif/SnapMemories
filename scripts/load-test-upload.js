/**
 * Upload pipeline load test script (Node 22 native fetch + FormData).
 *
 * Usage:
 *   node scripts/load-test-upload.js --url http://localhost:5000 --token YOUR_UPLOAD_TOKEN --requests 30 --concurrency 5
 */
import crypto from 'node:crypto';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, idx, arr) => {
    if (cur.startsWith('--')) acc.push([cur.slice(2), arr[idx + 1] || 'true']);
    return acc;
  }, [])
);

const BASE_URL = (args.url || 'http://localhost:5000').replace(/\/+$/, '');
const TOKEN = args.token || process.env.LOAD_TEST_TOKEN || '';
const TOTAL_REQUESTS = Math.max(1, Number(args.requests) || 20);
const CONCURRENCY = Math.max(1, Number(args.concurrency) || 5);

// Tiny valid 1x1 JPEG bytes (unique trailing comment per request avoids dedup skipping)
const MIN_JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64'
);

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

async function run() {
  if (!TOKEN) {
    console.error('Provide --token <X-Upload-Token> (create a desktop token in your event dashboard).');
    process.exit(1);
  }

  console.log(
    `Starting load test: ${TOTAL_REQUESTS} uploads @ concurrency=${CONCURRENCY} -> ${BASE_URL}/api/capture/upload`
  );

  const latencies = [];
  let ok = 0;
  let failed = 0;
  let cursor = 0;
  const startedAt = Date.now();

  async function worker() {
    while (cursor < TOTAL_REQUESTS) {
      const idx = cursor;
      cursor += 1;
      const reqStart = Date.now();

      try {
        // Append unique random bytes so SHA-256 hash differs per synthetic shot
        const payload = Buffer.concat([MIN_JPEG, crypto.randomBytes(8)]);
        const form = new FormData();
        form.append('photo', new Blob([payload], { type: 'image/jpeg' }), `loadtest-${idx}.jpg`);

        const res = await fetch(`${BASE_URL}/api/capture/upload`, {
          method: 'POST',
          headers: { 'X-Upload-Token': TOKEN },
          body: form,
        });

        latencies.push(Date.now() - reqStart);
        if (res.ok) ok += 1;
        else {
          failed += 1;
          console.warn(`  [${idx}] HTTP ${res.status}`);
        }
      } catch (err) {
        failed += 1;
        console.warn(`  [${idx}] ERROR: ${err.message}`);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, TOTAL_REQUESTS) }, worker));

  const elapsedSec = Math.max(0.01, (Date.now() - startedAt) / 1000);
  latencies.sort((a, b) => a - b);

  console.log('\n--- Load Test Summary ---');
  console.log(`Total Requests : ${TOTAL_REQUESTS}`);
  console.log(`Succeeded      : ${ok}`);
  console.log(`Failed         : ${failed}`);
  console.log(`Throughput     : ${(TOTAL_REQUESTS / elapsedSec).toFixed(2)} req/s`);
  console.log(`Latency p50    : ${percentile(latencies, 50)} ms`);
  console.log(`Latency p95    : ${percentile(latencies, 95)} ms`);
  console.log(`Latency p99    : ${percentile(latencies, 99)} ms`);
}

run();
