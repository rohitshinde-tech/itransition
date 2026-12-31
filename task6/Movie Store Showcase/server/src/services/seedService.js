import crypto from 'node:crypto';
import seedrandom from 'seedrandom';

/**
 * Generates a cryptographically random 64-bit unsigned integer seed
 * represented as a 16-character uppercase hexadecimal string (or decimal if requested).
 * 64 bits easily exceeds the 48-bit minimum requirement.
 */
export function generateRandomSeed(format = 'decimal') {
  const buf = crypto.randomBytes(8);
  const value = buf.readBigUInt64BE(0);
  if (format === 'hex') {
    return value.toString(16).padStart(16, '0').toUpperCase();
  }
  // Decimal representation up to 20 digits (full 64-bit unsigned integer).
  return value.toString(10);
}

/**
 * Normalizes any user-provided seed string into a canonical trimmed string.
 * Supports full 64-bit decimals, hex strings, or arbitrary seed phrases.
 */
export function normalizeSeed(seed) {
  if (seed === undefined || seed === null) {
    return '4829104758291047';
  }
  const str = String(seed).trim();
  return str.length > 0 ? str : '0';
}

/**
 * Computes a deterministic SHA-256 hex digest for an arbitrary tuple of stream keys.
 * Because SHA-256 is cryptographically avalanche-uniform, modifying any single
 * component (e.g. likesAvg or streamName) produces completely independent streams.
 */
export function deriveHash(...parts) {
  const hash = crypto.createHash('sha256');
  for (const part of parts) {
    hash.update(String(part));
    hash.update('\x1f');
  }
  return hash.digest('hex');
}

/**
 * Creates a deterministic, independent PRNG stream from arbitrary key components.
 * Uses SHA-256 to combine the user seed, page/index, locale, and stream identifier
 * so streams never collide or correlate.
 */
export function createRng(...parts) {
  const digest = deriveHash(...parts);
  return seedrandom(digest);
}

/**
 * Deterministically combines user seed and page number (for batch-level identity).
 */
export function combineSeedAndPage(userSeed, pageNumber) {
  const norm = normalizeSeed(userSeed);
  const page = Math.max(1, Math.floor(Number(pageNumber) || 1));
  return deriveHash('batch', norm, page).slice(0, 16);
}

/**
 * Picks a deterministic random element from an array.
 */
export function pickOne(rng, list) {
  if (!Array.isArray(list) || list.length === 0) {
    return '';
  }
  return list[Math.floor(rng() * list.length)];
}

/**
 * Picks N unique elements from an array deterministically (Fisher-Yates partial shuffle).
 */
export function pickUnique(rng, list, count) {
  const copy = [...list];
  const n = Math.min(count, copy.length);
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(rng() * (copy.length - i));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}

/**
 * Deterministic inclusive integer range [min, max].
 */
export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/**
 * Deterministic float range [min, max).
 */
export function randFloat(rng, min, max) {
  return min + rng() * (max - min);
}

/**
 * Probabilistically realizes a fractional average count in [0, 10].
 * - 0 always returns 0.
 * - 10 always returns 10.
 * - For k + f (where k = floor(avg), f = avg - k):
 *   returns k + 1 with probability f, and k with probability 1 - f.
 * Exact expected value equals `avg` across generated movies.
 */
export function sampleFractionalCount(avg, rng) {
  const clamped = Math.max(0, Math.min(10, Number(avg) || 0));
  if (clamped === 0) return 0;
  if (clamped === 10) return 10;
  const base = Math.floor(clamped);
  const frac = clamped - base;
  return rng() < frac ? Math.min(10, base + 1) : base;
}

/**
 * Computes approximate bit entropy/length hint for displaying seed strength.
 */
export function describeSeedBits(seed) {
  const s = normalizeSeed(seed);
  if (/^\d+$/.test(s)) {
    try {
      const bi = BigInt(s);
      if (bi === 0n) return 1;
      return bi.toString(2).length;
    } catch {
      return Math.min(128, s.length * 4);
    }
  }
  if (/^0x[0-9a-f]+$/i.test(s) || /^[0-9a-f]{12,}$/i.test(s)) {
    const hex = s.replace(/^0x/i, '');
    return hex.length * 4;
  }
  return s.length * 6;
}
