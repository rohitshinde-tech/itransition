/**
 * Converts an ArrayBuffer to a lowercase hexadecimal string.
 */
function bufferToHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Independently computes HMAC-SHA256 in the browser using the Web Crypto API.
 * Uses the secret nonce as the HMAC key and the computer move as the message,
 * matching Node.js crypto.createHmac('sha256', nonce).update(move, 'utf8').digest('hex').
 */
export async function computeHmacSha256(move, nonce) {
  const encoder = new TextEncoder();
  const keyData = encoder.encode(nonce);
  const messageData = encoder.encode(move);

  const cryptoKey = await window.crypto.subtle.importKey(
    'raw',
    keyData,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await window.crypto.subtle.sign('HMAC', cryptoKey, messageData);
  return bufferToHex(signature);
}

/**
 * Verifies that HMAC-SHA256(nonce, move) matches the commitment hash
 * received BEFORE the player selected their move.
 */
export async function verifyCommitment(move, nonce, expectedCommitment) {
  if (!move || !nonce || !expectedCommitment) {
    return { verified: false, computedHash: '' };
  }

  try {
    const computedHash = await computeHmacSha256(move, nonce);
    const verified = computedHash.toLowerCase() === expectedCommitment.toLowerCase();
    return { verified, computedHash };
  } catch {
    return { verified: false, computedHash: '' };
  }
}
