export const DEFAULT_MOVES = ['Rock', 'Paper', 'Scissors'];

const STORAGE_KEY = 'movemaster_moves_v1';
const MAX_MOVE_NAME_LENGTH = 30;

// Meaningful pool for random new move generation
const RANDOM_MOVE_POOL = [
  'Lizard',
  'Spock',
  'Fire',
  'Water',
  'Air',
  'Earth',
  'Lightning',
  'Shadow',
  'Light',
  'Frost',
  'Metal',
  'Storm',
  'Blade',
  'Shield',
  'Flame',
  'Venom',
  'Meteor',
  'Phoenix',
  'Dragon',
  'Wolf',
  'Viper',
  'Crystal',
  'Quake',
  'Tide',
  'Gale',
  'Nova',
  'Solar',
  'Lunar',
  'Void',
  'Titan',
  'Ghost',
  'Arrow',
  'Hammer',
  'Aegis',
  'Sponge',
  'Thorns',
  'Magma',
  'Plasma',
  'Echo',
  'Prism',
];

/**
 * Validates a move configuration.
 * Must be an odd number >= 3 of unique, non-empty names.
 */
export function validateMoves(moves) {
  if (!Array.isArray(moves)) {
    return { valid: false, error: 'Moves must be a list.' };
  }

  const trimmed = moves.map((m) => (typeof m === 'string' ? m.trim() : ''));

  if (trimmed.some((m) => m.length === 0)) {
    return { valid: false, error: 'Every move must have a non-empty name.' };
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
      error: `Number of moves must be odd (currently ${trimmed.length}, even). Add or remove 1 move to save.`,
    };
  }

  const seen = new Set();
  for (const move of trimmed) {
    const key = move.toLowerCase();
    if (seen.has(key)) {
      return {
        valid: false,
        error: `Duplicate move name "${move}". Each move must have a unique name.`,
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
 * Dynamically builds the circular rule table for the current move order.
 * Each move beats the previous floor(N / 2) moves and loses to the next floor(N / 2).
 */
export function buildRuleTable(moves) {
  const n = moves.length;
  if (n < 3 || n % 2 === 0) return [];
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

/**
 * Picks a meaningful unused move name at random.
 */
export function generateRandomMoveName(existingMoves = []) {
  const used = new Set(existingMoves.map((m) => m.trim().toLowerCase()));
  const available = RANDOM_MOVE_POOL.filter((name) => !used.has(name.toLowerCase()));

  if (available.length > 0) {
    const randomIndex = Math.floor(Math.random() * available.length);
    return available[randomIndex];
  }

  // Fallback if all base names are already in use
  const prefixes = ['Iron', 'Neon', 'Apex', 'Prime', 'Hyper', 'Cyber', 'Astral', 'Vortex'];
  const bases = ['Blade', 'Strike', 'Pulse', 'Force', 'Guard', 'Spark', 'Wave', 'Core'];
  for (let attempt = 0; attempt < 50; attempt++) {
    const candidate = `${prefixes[Math.floor(Math.random() * prefixes.length)]} ${
      bases[Math.floor(Math.random() * bases.length)]
    }`;
    if (!used.has(candidate.toLowerCase())) {
      return candidate;
    }
  }

  return `Move ${existingMoves.length + 1}`;
}

/**
 * Loads saved moves from localStorage, falling back to DEFAULT_MOVES if missing or invalid.
 */
export function loadSavedMoves() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...DEFAULT_MOVES];
    const parsed = JSON.parse(raw);
    const check = validateMoves(parsed);
    return check.valid ? check.moves : [...DEFAULT_MOVES];
  } catch {
    return [...DEFAULT_MOVES];
  }
}

/**
 * Saves a validated move list to localStorage.
 */
export function saveMoves(moves) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(moves));
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}
