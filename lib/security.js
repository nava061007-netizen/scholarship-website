const crypto = require('node:crypto');

const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  crypto.createHash('sha256').update('scholarcompass-hackathon-secret-v1').digest('hex');

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

/**
 * Hash a password with a per-user random salt using scrypt.
 */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Verify a password against a stored scrypt hash using timing-safe comparison.
 */
function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

/**
 * Create an HMAC-SHA256 signed session token containing userId and expiration.
 */
function signSessionToken(userId) {
  const payload = {
    uid: userId,
    exp: Date.now() + SESSION_TTL_MS,
    jti: crypto.randomBytes(8).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

/**
 * Verify and decode an HMAC-SHA256 signed session token.
 */
function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload.uid || !payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

/**
 * Generate a cryptographically random 6-digit OTP code.
 */
function generateOtpCode() {
  const num = crypto.randomInt(100000, 1000000);
  return String(num);
}

/**
 * Check if an email belongs to an academic/student domain.
 */
function isAcademicEmail(email) {
  if (!email || typeof email !== 'string') return false;
  const normalized = email.trim().toLowerCase();
  const match = normalized.match(/^[^\s@]+@([^\s@]+\.[^\s@]+)$/);
  if (!match) return false;
  const domain = match[1];
  return (
    domain.endsWith('.edu') ||
    domain.endsWith('.ac.uk') ||
    domain.endsWith('.edu.in') ||
    domain.endsWith('.ac.in') ||
    domain.endsWith('.edu.au') ||
    domain.endsWith('.edu.ca') ||
    domain.includes('.edu.') ||
    domain.includes('university') ||
    domain.includes('college')
  );
}

/**
 * Create a SHA-256 fingerprint for uploaded student ID verification metadata.
 */
function fingerprintDocument(fileName, contentBase64) {
  return crypto
    .createHash('sha256')
    .update(`${fileName}:${contentBase64 || 'sample'}`)
    .digest('hex')
    .slice(0, 16)
    .toUpperCase();
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    cookies[key] = val;
  }
  return cookies;
}

module.exports = {
  SESSION_TTL_MS,
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
  generateOtpCode,
  isAcademicEmail,
  fingerprintDocument,
  parseCookies,
};
