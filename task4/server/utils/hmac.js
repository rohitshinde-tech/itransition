import crypto from 'node:crypto';

/**
 * Generates a cryptographically secure random nonce (256-bit hex string).
 */
export function generateNonce() {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Randomly selects a move using Node's cryptographically secure randomInt.
 */
export function pickRandomMove(moves) {
  const index = crypto.randomInt(0, moves.length);
  return {
    move: moves[index],
    index,
  };
}

/**
 * Creates an HMAC-SHA256 hex commitment using the secret nonce as key
 * and the computer's move as the message.
 */
export function createCommitment(move, nonce) {
  return crypto
    .createHmac('sha256', nonce)
    .update(move, 'utf8')
    .digest('hex');
}

/**
 * Verifies an HMAC-SHA256 commitment in constant time.
 */
export function verifyCommitment(move, nonce, expectedCommitment) {
  if (typeof move !== 'string' || typeof nonce !== 'string' || typeof expectedCommitment !== 'string') {
    return false;
  }

  const actualHex = createCommitment(move, nonce);
  const actualBuf = Buffer.from(actualHex, 'hex');
  const expectedBuf = Buffer.from(expectedCommitment, 'hex');

  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

/**
 * Creates a complete pre-committed computer round before the player selects.
 */
export function generateRoundCommitment(moves) {
  const { move: computerMove, index: computerIndex } = pickRandomMove(moves);
  const nonce = generateNonce();
  const commitment = createCommitment(computerMove, nonce);
  const roundId = crypto.randomUUID();

  return {
    roundId,
    computerMove,
    computerIndex,
    nonce,
    commitment,
  };
}
