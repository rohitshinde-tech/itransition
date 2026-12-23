import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_MOVES,
  validateMoves,
  determineWinner,
  explainOutcome,
  buildRuleTable,
} from './utils/gameRules.js';
import { generateRoundCommitment } from './utils/hmac.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientDistPath = path.resolve(__dirname, '..', 'client', 'dist');
const clientIndexPath = path.join(clientDistPath, 'index.html');

const app = express();
const PORT = process.env.PORT || 5000;
const HOST = '0.0.0.0';

// In-memory store for active committed rounds (no database required).
// Each round stores the computer's locked move and nonce until the player chooses once.
const activeRounds = new Map();
const ROUND_TTL_MS = 60 * 60 * 1000; // 1 hour

function pruneExpiredRounds() {
  const now = Date.now();
  for (const [roundId, round] of activeRounds.entries()) {
    if (now - round.createdAt > ROUND_TTL_MS) {
      activeRounds.delete(roundId);
    }
  }
}

// Periodically clean up abandoned rounds so memory stays small
const cleanupTimer = setInterval(pruneExpiredRounds, 10 * 60 * 1000);
cleanupTimer.unref();

// Middleware
app.use(cors());
app.use(express.json());

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'MoveMaster API is running',
    timestamp: new Date().toISOString(),
  });
});

// Returns the default moves and their generated rules
app.get('/api/defaults', (req, res) => {
  res.json({
    moves: DEFAULT_MOVES,
    rules: buildRuleTable(DEFAULT_MOVES),
  });
});

// Validates a custom move configuration and returns its circular rule table
app.post('/api/rules/validate', (req, res) => {
  const validation = validateMoves(req.body?.moves);
  if (!validation.valid) {
    return res.status(400).json({
      valid: false,
      error: validation.error,
    });
  }

  return res.json({
    valid: true,
    moves: validation.moves,
    beatsCount: validation.beatsCount,
    rules: buildRuleTable(validation.moves),
  });
});

// Step 1 of fair play: server commits to its move BEFORE the player selects.
// Only roundId and the HMAC-SHA256 commitment hash are sent to the client.
app.post('/api/round/start', (req, res) => {
  pruneExpiredRounds();

  const requestedMoves = req.body?.moves ?? DEFAULT_MOVES;
  const validation = validateMoves(requestedMoves);

  if (!validation.valid) {
    return res.status(400).json({ error: validation.error });
  }

  const { roundId, computerMove, computerIndex, nonce, commitment } =
    generateRoundCommitment(validation.moves);

  activeRounds.set(roundId, {
    moves: validation.moves,
    computerMove,
    computerIndex,
    nonce,
    commitment,
    createdAt: Date.now(),
  });

  return res.status(201).json({
    roundId,
    commitment,
    moves: validation.moves,
  });
});

// Step 2 of fair play: player submits their move for an existing committed round.
// Server computes the result using the locked move, reveals computerMove + nonce,
// and deletes the round so it can never be replayed or altered.
app.post('/api/round/play', (req, res) => {
  const { roundId, playerMove } = req.body ?? {};

  if (!roundId || typeof roundId !== 'string') {
    return res.status(400).json({ error: 'A valid roundId is required.' });
  }

  const round = activeRounds.get(roundId);
  if (!round) {
    return res.status(404).json({
      error: 'Round not found, expired, or already completed. Please start a new round.',
    });
  }

  const normalizedPlayerMove = typeof playerMove === 'string' ? playerMove.trim() : '';
  if (!round.moves.includes(normalizedPlayerMove)) {
    return res.status(400).json({
      error: `"${normalizedPlayerMove}" is not a valid move for this round.`,
    });
  }

  // Delete round immediately so it is strictly single-use
  activeRounds.delete(roundId);

  const result = determineWinner(round.moves, normalizedPlayerMove, round.computerMove);
  const explanation = explainOutcome(
    round.moves,
    normalizedPlayerMove,
    round.computerMove,
    result
  );

  return res.json({
    roundId,
    playerMove: normalizedPlayerMove,
    computerMove: round.computerMove,
    result,
    nonce: round.nonce,
    commitment: round.commitment,
    moves: round.moves,
    explanation,
  });
});

// Return JSON 404 for unknown API routes so they never hit the SPA fallback
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Serve React production build from ../client/dist
app.use(express.static(clientDistPath));

// Express 5-compatible SPA fallback (excludes /api and /api/*)
app.get(/^(?!\/api(?:\/|$)).*/, (req, res) => {
  if (!fs.existsSync(clientIndexPath)) {
    return res.status(503).send(
      'Frontend production build not found. Run "npm --prefix client run build" first.'
    );
  }
  return res.sendFile(clientIndexPath);
});

// Handle malformed JSON bodies cleanly
app.use((err, req, res, next) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }
  return next(err);
});

app.listen(PORT, HOST, () => {
  console.log(`MoveMaster server running at http://${HOST}:${PORT}`);
  if (!fs.existsSync(clientIndexPath)) {
    console.warn(`Warning: React build not found at ${clientDistPath}`);
  }
});
