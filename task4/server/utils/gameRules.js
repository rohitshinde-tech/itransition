// Default move list required by the game specification
export const DEFAULT_MOVES = ['Rock', 'Paper', 'Scissors'];

const MAX_MOVE_NAME_LENGTH = 30;

/**
 * Validates a list of move names for generalized Rock-Paper-Scissors.
 * Requirements:
 * - Must be an array of at least 3 moves
 * - Must have an odd number of moves (so every move beats N/2 and loses to N/2)
 * - Every move must be a non-empty string (<= 30 chars)
 * - Move names must be unique (case-insensitive)
 */
export function validateMoves(moves) {
  if (!Array.isArray(moves)) {
    return {
      valid: false,
      error: 'Moves must be provided as a list.',
    };
  }

  const trimmed = moves.map((m) => (typeof m === 'string' ? m.trim() : ''));

  if (trimmed.some((m) => m.length === 0)) {
    return {
      valid: false,
      error: 'Every move must have a non-empty name.',
    };
  }

  if (trimmed.some((m) => m.length > MAX_MOVE_NAME_LENGTH)) {
    return {
      valid: false,
      error: `Move names must be ${MAX_MOVE_NAME_LENGTH} characters or fewer.`,
    };
  }

  if (trimmed.length < 3) {
    return {
      valid: false,
      error: `At least 3 moves are required (currently ${trimmed.length}).`,
    };
  }

  if (trimmed.length % 2 === 0) {
    return {
      valid: false,
      error: `Number of moves must be odd (currently ${trimmed.length}). Add or remove 1 move.`,
    };
  }

  const seen = new Set();
  for (const move of trimmed) {
    const key = move.toLowerCase();
    if (seen.has(key)) {
      return {
        valid: false,
        error: `Duplicate move name found: "${move}". All move names must be unique.`,
      };
    }
    seen.add(key);
  }

  return {
    valid: true,
    moves: trimmed,
    beatsCount: Math.floor(trimmed.length / 2),
  };
}

/**
 * Determines the round outcome using generalized circular RPS rules.
 * For N odd moves:
 *   Each move beats the PREVIOUS floor(N / 2) moves in circular order,
 *   and loses to the remaining floor(N / 2) moves.
 *
 * Example (N = 3): [Rock, Paper, Scissors], half = 1
 *   - Rock (0) beats Scissors (2) [1 step back] and loses to Paper (1)
 *   - Paper (1) beats Rock (0) [1 step back] and loses to Scissors (2)
 *   - Scissors (2) beats Paper (1) [1 step back] and loses to Rock (0)
 *
 * @returns {'Win' | 'Lose' | 'Draw'} Result from the player's perspective.
 */
export function determineWinner(moves, playerMove, computerMove) {
  const n = moves.length;
  const playerIndex = moves.indexOf(playerMove);
  const computerIndex = moves.indexOf(computerMove);

  if (playerIndex === -1) {
    throw new Error(`Invalid player move: "${playerMove}".`);
  }
  if (computerIndex === -1) {
    throw new Error(`Invalid computer move: "${computerMove}".`);
  }

  if (playerIndex === computerIndex) {
    return 'Draw';
  }

  const half = Math.floor(n / 2);
  // How many steps backward (circularly) the computer move is from the player move
  const stepsBack = (playerIndex - computerIndex + n) % n;

  return stepsBack >= 1 && stepsBack <= half ? 'Win' : 'Lose';
}

/**
 * Builds a concise human-readable explanation for a round outcome.
 */
export function explainOutcome(moves, playerMove, computerMove, result) {
  if (result === 'Draw') {
    return `Both chose ${playerMove}.`;
  }

  const n = moves.length;
  const pIdx = moves.indexOf(playerMove);
  const cIdx = moves.indexOf(computerMove);

  if (result === 'Win') {
    const steps = (pIdx - cIdx + n) % n;
    return `${playerMove} beats ${computerMove} (${steps} ${steps === 1 ? 'step' : 'steps'} before in circular order).`;
  }

  const steps = (cIdx - pIdx + n) % n;
  return `${computerMove} beats ${playerMove} (${steps} ${steps === 1 ? 'step' : 'steps'} before in circular order).`;
}

/**
 * Returns the full rule breakdown (beats / losesTo) for every move in order.
 */
export function buildRuleTable(moves) {
  const n = moves.length;
  const half = Math.floor(n / 2);

  return moves.map((move, index) => {
    const beats = [];
    const losesTo = [];

    for (let offset = 1; offset <= half; offset++) {
      beats.push(moves[(index - offset + n) % n]);
      losesTo.push(moves[(index + offset) % n]);
    }

    return { move, index, beats, losesTo };
  });
}
