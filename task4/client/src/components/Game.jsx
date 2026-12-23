import { useCallback, useEffect, useState } from 'react';
import {
  RotateCcw,
  Loader2,
  AlertCircle,
  Trophy,
  XCircle,
  Equal,
  Info,
  ChevronDown,
  ChevronUp,
  RefreshCw,
} from 'lucide-react';
import MoveButton from './MoveButton.jsx';
import FairPlay from './FairPlay.jsx';
import { buildRuleTable } from '../utils/gameRules.js';
import { verifyCommitment } from '../utils/hmac.js';

export default function Game({ moves, apiBase, onOpenSettings }) {
  const [roundId, setRoundId] = useState(null);
  const [commitment, setCommitment] = useState('');
  const [startingRound, setStartingRound] = useState(true);
  const [submittingMove, setSubmittingMove] = useState(false);
  const [error, setError] = useState('');

  // Revealed state after the player selects a move
  const [reveal, setReveal] = useState(null);
  const [verification, setVerification] = useState(null);
  const [showRules, setShowRules] = useState(false);

  const beatsCount = Math.floor(moves.length / 2);
  const ruleTable = buildRuleTable(moves);
  const movesSignature = moves.join('||');

  // Step 1: ask server to generate & lock its move before player selects
  const startNewRound = useCallback(async () => {
    setStartingRound(true);
    setSubmittingMove(false);
    setError('');
    setReveal(null);
    setVerification(null);
    setRoundId(null);
    setCommitment('');

    try {
      const res = await fetch(`${apiBase}/api/round/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moves }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not start a new round. Make sure the backend server is running.');
      }

      setRoundId(data.roundId);
      setCommitment(data.commitment);
    } catch (err) {
      setError(
        err.message || 'Could not reach the game server. Make sure the backend is running.'
      );
    } finally {
      setStartingRound(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiBase, movesSignature]);

  useEffect(() => {
    startNewRound();
  }, [startNewRound]);

  // Step 2: submit player move, reveal computer move + nonce, and verify HMAC independently
  const handleSelectMove = async (playerMove) => {
    if (!roundId || submittingMove || reveal) return;

    const lockedCommitment = commitment; // Snapshot the hash received BEFORE selection
    setSubmittingMove(true);
    setError('');

    try {
      const res = await fetch(`${apiBase}/api/round/play`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roundId, playerMove }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to complete round.');
      }

      const verifyResult = await verifyCommitment(
        data.computerMove,
        data.nonce,
        lockedCommitment
      );

      setReveal(data);
      setVerification(verifyResult);
    } catch (err) {
      setError(err.message || 'Failed to submit your move.');
    } finally {
      setSubmittingMove(false);
    }
  };

  const resultMeta = {
    Win: {
      label: 'You Win!',
      icon: Trophy,
      box: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
    },
    Lose: {
      label: 'You Lose',
      icon: XCircle,
      box: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
    },
    Draw: {
      label: 'Draw',
      icon: Equal,
      box: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
    },
  };

  const activeResult = reveal ? resultMeta[reveal.result] : null;
  const ResultIcon = activeResult?.icon;

  return (
    <div className="space-y-6">
      {/* Top status bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-3">
        <div className="flex items-center gap-2 text-sm text-slate-300">
          <span className="inline-flex items-center rounded-md bg-indigo-500/15 border border-indigo-500/30 px-2 py-0.5 text-xs font-semibold text-indigo-300">
            {moves.length} Moves
          </span>
          <span className="text-slate-400">
            Each move beats the previous <strong className="text-slate-200">{beatsCount}</strong> in circular order
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowRules((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
            Rules
            {showRules ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
          >
            Customize
          </button>
        </div>
      </div>

      {/* Collapsible dynamic circular rules panel */}
      {showRules && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
            Active Move Order &amp; Rules
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {ruleTable.map((entry) => (
              <div
                key={entry.move}
                className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs"
              >
                <div className="font-semibold text-slate-100 mb-1.5">
                  <span className="text-slate-500 font-mono mr-1.5">#{entry.index + 1}</span>
                  {entry.move}
                </div>
                <p className="text-emerald-400/90">
                  Beats: <span className="text-slate-300">{entry.beats.join(', ')}</span>
                </p>
                <p className="text-rose-400/90 mt-0.5">
                  Loses to: <span className="text-slate-300">{entry.losesTo.join(', ')}</span>
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Error alert */}
      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={startNewRound}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 px-3 py-1 text-xs font-medium text-rose-100 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Main Arena */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
        {startingRound ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-400">
            <Loader2 className="w-7 h-7 animate-spin text-indigo-400" />
            <p className="text-sm">Computer is locking in a secret move...</p>
          </div>
        ) : reveal ? (
          <div className="space-y-6">
            {/* Result Banner */}
            <div
              className={`flex flex-col sm:flex-row items-center justify-between gap-4 rounded-xl border px-5 py-4 ${activeResult.box}`}
            >
              <div className="flex items-center gap-3">
                <ResultIcon className="w-8 h-8 shrink-0" />
                <div>
                  <h2 className="text-2xl font-bold tracking-tight">{activeResult.label}</h2>
                  <p className="text-sm opacity-90">{reveal.explanation}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={startNewRound}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
                Play Again
              </button>
            </div>

            {/* Side-by-side comparison */}
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-4">
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-center text-slate-400">
                  Your Move
                </p>
                <MoveButton
                  move={reveal.playerMove}
                  index={moves.indexOf(reveal.playerMove)}
                  variant={
                    reveal.result === 'Win'
                      ? 'win'
                      : reveal.result === 'Lose'
                        ? 'lose'
                        : 'player'
                  }
                  disabled
                />
              </div>

              <div className="text-center font-bold text-slate-500 text-lg px-2">VS</div>

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-center text-slate-400">
                  Computer Move
                </p>
                <MoveButton
                  move={reveal.computerMove}
                  index={moves.indexOf(reveal.computerMove)}
                  variant={
                    reveal.result === 'Lose'
                      ? 'win'
                      : reveal.result === 'Win'
                        ? 'lose'
                        : 'computer'
                  }
                  disabled
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="text-center">
              <h2 className="text-xl font-bold tracking-tight text-slate-100">
                Choose Your Move
              </h2>
              <p className="text-sm text-slate-400 mt-1">
                {submittingMove
                  ? 'Revealing computer move and verifying fairness...'
                  : 'The computer has already locked its choice below. Pick yours to reveal.'}
              </p>
            </div>

            <div
              className={`grid gap-3 ${
                moves.length === 3
                  ? 'grid-cols-1 sm:grid-cols-3'
                  : moves.length === 5
                    ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
                    : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
              }`}
            >
              {moves.map((move, index) => (
                <MoveButton
                  key={`${index}-${move}`}
                  move={move}
                  index={index}
                  onClick={handleSelectMove}
                  disabled={submittingMove || !roundId}
                  compact={moves.length > 5}
                />
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Cryptographic Fair Play Panel */}
      <FairPlay
        commitment={commitment}
        reveal={reveal}
        verification={verification}
        loading={startingRound}
      />
    </div>
  );
}
