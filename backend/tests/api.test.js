import request from 'supertest';
import app from '../src/app.js';
import { decryptAtRest, encryptAtRest } from '../src/utils/crypto.js';
import {
  FACE_VECTOR_SIZE,
  cosineSimilarityBuffer,
  vectorToBuffer,
} from '../src/config/qdrant.js';

describe('SnapMemories — Backend API & Security Suite', () => {
  test('GET /api/health returns 200 and service metadata', async () => {
    const res = await request(app).get('/api/health');
    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.service).toBe('snapmemories-backend');
  });

  test('Protected routes reject unauthenticated requests with 401', async () => {
    const endpoints = [
      ['get', '/api/auth/me'],
      ['get', '/api/auth/history'],
      ['get', '/api/dashboard/stats'],
      ['get', '/api/events'],
      ['get', '/api/admin/overview'],
      ['get', '/api/admin/auth-logs'],
      ['get', '/api/admin/complaints'],
      ['get', '/api/ai/status'],
      ['post', '/api/ai/process'],
      ['get', '/api/selections/notifications'],
    ];

    for (const [method, url] of endpoints) {
      const res = await request(app)[method](url);
      expect(res.statusCode).toBe(401);
      expect(res.body.success).toBe(false);
    }
  });

  test('POST /api/capture/upload rejects missing X-Upload-Token with 401', async () => {
    const res = await request(app).post('/api/capture/upload');
    expect(res.statusCode).toBe(401);
  });

  test('GET /api/photos/signed/:id rejects tampered HMAC signature with 403', async () => {
    const res = await request(app).get(
      '/api/photos/signed/507f1f77bcf86cd799439011?exp=9999999999&sig=tampered'
    );
    expect(res.statusCode).toBe(403);
  });

  test('POST /api/ai/search requires explicit consent checkbox', async () => {
    const res = await request(app)
      .post('/api/ai/search')
      .send({ qrToken: 'validlength123', consentAccepted: false });
    expect(res.statusCode).toBe(400);
    expect(res.body.message.toLowerCase()).toContain('consent');
  });

  test('DELETE /api/ai/face-data/:token rejects short invalid tokens with 400', async () => {
    const res = await request(app).delete('/api/ai/face-data/short');
    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('Input sanitiser strips NoSQL $ operators & handles bad login cleanly', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: { $gt: '' }, password: 'secret' });
    // After stripping $gt, email becomes {} -> Zod validation returns 400
    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('AES-256-GCM biometric encryption round-trip succeeds', () => {
    const original = JSON.stringify({ x1: 12.5, y1: 30.2, x2: 140, y2: 190 });
    const encrypted = encryptAtRest(original);
    expect(encrypted).not.toEqual(original);
    expect(encrypted.split(':')).toHaveLength(3);
    expect(decryptAtRest(encrypted)).toEqual(original);
  });

  test('Security headers from Helmet are present', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBeDefined();
  });

  test('MongoDB vector fallback buffer & cosine similarity are exact', () => {
    const a = new Array(FACE_VECTOR_SIZE).fill(0);
    a[0] = 0.6;
    a[1] = 0.8;
    const b = new Array(FACE_VECTOR_SIZE).fill(0);
    b[0] = -0.8;
    b[1] = 0.6;
    const bufA = vectorToBuffer(a);
    expect(bufA.byteLength).toBe(FACE_VECTOR_SIZE * 4);
    expect(cosineSimilarityBuffer(a, bufA)).toBeCloseTo(1.0, 5);
    expect(cosineSimilarityBuffer(b, bufA)).toBeCloseTo(0.0, 5);
  });
});
