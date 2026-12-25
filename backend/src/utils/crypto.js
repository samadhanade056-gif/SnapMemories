import crypto from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';

function getEncryptionKey() {
  const raw =
    process.env.BIOMETRIC_ENCRYPTION_KEY ||
    process.env.JWT_SECRET ||
    'dev-only-biometric-key-change-in-production';
  return crypto.createHash('sha256').update(raw).digest();
}

/**
 * Encrypts sensitive biometric metadata at rest using AES-256-GCM.
 * Returns colon-delimited payload: `ivHex:authTagHex:cipherHex`.
 */
export function encryptAtRest(plaintext) {
  if (plaintext === null || plaintext === undefined || plaintext === '') return '';
  const text = typeof plaintext === 'string' ? plaintext : JSON.stringify(plaintext);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts AES-256-GCM encrypted payload.
 */
export function decryptAtRest(payload) {
  if (!payload || typeof payload !== 'string') return null;
  const parts = payload.split(':');
  if (parts.length !== 3) return null;

  const [ivHex, tagHex, cipherHex] = parts;
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    getEncryptionKey(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(cipherHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}
