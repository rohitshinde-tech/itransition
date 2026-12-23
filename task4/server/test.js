import assert from 'node:assert/strict';
import {
  DEFAULT_MOVES,
  validateMoves,
  determineWinner,
  buildRuleTable,
} from './utils/gameRules.js';
import {
  generateRoundCommitment,
  createCommitment,
  verifyCommitment,
} from './utils/hmac.js';

console.log('Running MoveMaster backend unit tests...\n');

// 1. Default RPS (3 moves)
assert.deepEqual(DEFAULT_MOVES, ['Rock', 'Paper', 'Scissors']);
assert.equal(validateMoves(DEFAULT_MOVES).valid, true);
assert.equal(determineWinner(DEFAULT_MOVES, 'Rock', 'Scissors'), 'Win');
assert.equal(determineWinner(DEFAULT_MOVES, 'Rock', 'Paper'), 'Lose');
assert.equal(determineWinner(DEFAULT_MOVES, 'Rock', 'Rock'), 'Draw');
assert.equal(determineWinner(DEFAULT_MOVES, 'Paper', 'Rock'), 'Win');
assert.equal(determineWinner(DEFAULT_MOVES, 'Paper', 'Scissors'), 'Lose');
assert.equal(determineWinner(DEFAULT_MOVES, 'Scissors', 'Paper'), 'Win');
assert.equal(determineWinner(DEFAULT_MOVES, 'Scissors', 'Rock'), 'Lose');
console.log('✓ 3-move default Rock Paper Scissors rules passed');

// 2. Five-move configuration
const fiveMoves = ['Rock', 'Paper', 'Scissors', 'Lizard', 'Spock'];
assert.equal(validateMoves(fiveMoves).valid, true);
// Rock beats previous 2 (Spock, Lizard) and loses to next 2 (Paper, Scissors)
assert.equal(determineWinner(fiveMoves, 'Rock', 'Spock'), 'Win');
assert.equal(determineWinner(fiveMoves, 'Rock', 'Lizard'), 'Win');
assert.equal(determineWinner(fiveMoves, 'Rock', 'Paper'), 'Lose');
assert.equal(determineWinner(fiveMoves, 'Rock', 'Scissors'), 'Lose');
assert.equal(determineWinner(fiveMoves, 'Rock', 'Rock'), 'Draw');
const fiveRules = buildRuleTable(fiveMoves);
for (const entry of fiveRules) {
  assert.equal(entry.beats.length, 2);
  assert.equal(entry.losesTo.length, 2);
}
console.log('✓ 5-move circular rules passed');

// 3. Seven-move configuration (symmetry check: total wins == total losses)
const sevenMoves = ['Fire', 'Water', 'Air', 'Earth', 'Lightning', 'Shadow', 'Light'];
assert.equal(validateMoves(sevenMoves).valid, true);
let wins = 0;
let losses = 0;
let draws = 0;
for (const p of sevenMoves) {
  let moveWins = 0;
  let moveLosses = 0;
  for (const c of sevenMoves) {
    const res = determineWinner(sevenMoves, p, c);
    if (res === 'Win') { wins++; moveWins++; }
    else if (res === 'Lose') { losses++; moveLosses++; }
    else draws++;
  }
  assert.equal(moveWins, 3);
  assert.equal(moveLosses, 3);
}
assert.equal(wins, 21);
assert.equal(losses, 21);
assert.equal(draws, 7);
console.log('✓ 7-move circular rules & balance passed');

// 4. Reordering changes rules dynamically
const reordered = ['Scissors', 'Paper', 'Rock'];
assert.equal(determineWinner(reordered, 'Rock', 'Paper'), 'Win');
assert.equal(determineWinner(reordered, 'Rock', 'Scissors'), 'Lose');
console.log('✓ Reordered moves dynamically update rules');

// 5. Validation rejects invalid configurations
assert.equal(validateMoves([]).valid, false);
assert.equal(validateMoves(['Rock']).valid, false);
assert.equal(validateMoves(['Rock', 'Paper']).valid, false);
assert.equal(validateMoves(['Rock', 'Paper', 'Scissors', 'Lizard']).valid, false);
assert.equal(validateMoves(['Rock', 'Paper', 'Scissors', 'Lizard', 'Spock', 'Fire']).valid, false);
assert.equal(validateMoves(['Rock', 'rock', 'Paper']).valid, false);
assert.equal(validateMoves(['Rock', '   ', 'Paper']).valid, false);
assert.equal(validateMoves('not-an-array').valid, false);
console.log('✓ Invalid configurations (even, <3, duplicate, empty) rejected');

// 6. HMAC commitment & tamper detection
const round = generateRoundCommitment(fiveMoves);
assert.ok(fiveMoves.includes(round.computerMove));
assert.equal(round.nonce.length, 64);
assert.equal(round.commitment.length, 64);
assert.equal(verifyCommitment(round.computerMove, round.nonce, round.commitment), true);
// Tampered move must fail verification
const otherMove = fiveMoves.find((m) => m !== round.computerMove);
assert.equal(verifyCommitment(otherMove, round.nonce, round.commitment), false);
// Tampered nonce must fail verification
assert.equal(verifyCommitment(round.computerMove, '0'.repeat(64), round.commitment), false);
// Tampered hash must fail verification
const fakeHash = createCommitment(otherMove, round.nonce);
assert.equal(verifyCommitment(round.computerMove, round.nonce, fakeHash), false);
console.log('✓ HMAC-SHA256 generation, verification, and tamper detection passed');

console.log('\nAll backend unit tests passed!');
