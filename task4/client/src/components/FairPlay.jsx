import { useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

function CopyButton({ value, label }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={`Copy ${label}`}
      className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-300 hover:bg-slate-700 hover:text-white transition-colors shrink-0 cursor-pointer"
    >
      {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

export default function FairPlay({
  commitment,
  reveal,
  verification,
  loading = false,
}) {
  const [showDetails, setShowDetails] = useState(false);

  const isRevealed = Boolean(reveal);
  const isVerified = verification?.verified === true;
  const isFailed = isRevealed && verification && verification.verified === false;

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div
            className={`p-2 rounded-lg border ${
              isVerified
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                : isFailed
                  ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                  : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-400'
            }`}
          >
            {isVerified ? (
              <ShieldCheck className="w-5 h-5" />
            ) : isFailed ? (
              <ShieldAlert className="w-5 h-5" />
            ) : (
              <Lock className="w-5 h-5" />
            )}
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Provably Fair (HMAC-SHA256)
            </h3>
            <p className="text-xs text-slate-400">
              {loading
                ? 'Generating server commitment...'
                : isVerified
                  ? 'Client independently verified the computer did not change its move.'
                  : isFailed
                    ? 'Verification failed! Commitment does not match revealed move and nonce.'
                    : 'The computer locked its move before your selection.'}
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${
            isVerified
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
              : isFailed
                ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                : 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300'
          }`}
        >
          {isVerified && <ShieldCheck className="w-3.5 h-3.5" />}
          {isFailed && <ShieldAlert className="w-3.5 h-3.5" />}
          {!isRevealed && <Lock className="w-3.5 h-3.5" />}
          {isVerified ? 'Verified' : isFailed ? 'Failed' : 'Committed'}
        </span>
      </div>

      {/* Commitment Hash (always visible before and after move) */}
      <div className="space-y-3">
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Server Commitment Hash (Sent Before Your Turn)
            </span>
            {commitment && <CopyButton value={commitment} label="commitment hash" />}
          </div>
          <p className="font-mono text-xs text-indigo-300 break-all leading-relaxed">
            {commitment || '—'}
          </p>
        </div>

        {/* Revealed data after player chooses */}
        {isRevealed && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Revealed Computer Move
                </span>
              </div>
              <p className="text-sm font-semibold text-slate-100">{reveal.computerMove}</p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Secret Nonce (HMAC Key)
                </span>
                <CopyButton value={reveal.nonce} label="nonce" />
              </div>
              <p className="font-mono text-xs text-slate-300 break-all leading-relaxed">
                {reveal.nonce}
              </p>
            </div>
          </div>
        )}

        {/* Expandable technical proof */}
        <button
          type="button"
          onClick={() => setShowDetails((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
        >
          {showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          {showDetails ? 'Hide verification details' : 'How verification works'}
        </button>

        {showDetails && (
          <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3.5 text-xs text-slate-400 space-y-2">
            <p>
              Formula:{' '}
              <code className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-200">
                HMAC-SHA256(key = nonce, message = computerMove)
              </code>
            </p>
            <ol className="list-decimal list-inside space-y-1">
              <li>Server picks a random move and 256-bit nonce before your turn.</li>
              <li>Server sends only the HMAC-SHA256 hash to lock its choice.</li>
              <li>After you select, server reveals its move and secret nonce.</li>
              <li>Your browser recomputes the hash via Web Crypto API and compares both values.</li>
            </ol>
            {verification?.computedHash && (
              <div className="pt-2 border-t border-slate-800">
                <span className="block text-[11px] uppercase tracking-wider text-slate-500 mb-1">
                  Browser Recomputed Hash
                </span>
                <p
                  className={`font-mono text-xs break-all ${
                    isVerified ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {verification.computedHash}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
