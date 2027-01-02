import { useState } from 'react';
import { ArrowRight, Users, Layers, Undo2 } from 'lucide-react';
import { Logo } from './Logo.jsx';

export function WelcomeScreen({ initialNickname = '', onEnter }) {
  const [nickname, setNickname] = useState(initialNickname);
  const [error, setError] = useState('');

  const handleSubmit = (event) => {
    event.preventDefault();
    const cleaned = nickname.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      setError('Please enter a nickname to continue.');
      return;
    }
    if (cleaned.length > 40) {
      setError('Nickname must be 40 characters or fewer.');
      return;
    }
    setError('');
    onEnter(cleaned);
  };

  return (
    <div className="min-h-screen w-full canvas-dot-grid flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md">
        <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xl shadow-slate-900/5 p-7 sm:p-8">
          <div className="flex flex-col items-center text-center">
            <Logo size="lg" />
            <h1 className="mt-5 text-xl font-semibold tracking-tight text-slate-900">
              Think together on a live canvas
            </h1>
            <p className="mt-2 text-sm text-slate-500 leading-relaxed max-w-xs">
              Enter your nickname to create or join a shared drawing board. No account required.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4" noValidate>
            <div>
              <label
                htmlFor="nickname-input"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Your nickname
              </label>
              <input
                id="nickname-input"
                type="text"
                value={nickname}
                onChange={(e) => {
                  setNickname(e.target.value);
                  if (error) setError('');
                }}
                placeholder="e.g. Alex, Maya, Jordan"
                maxLength={40}
                autoFocus
                autoComplete="off"
                className={`w-full rounded-xl border bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-all focus:bg-white focus:ring-2 ${
                  error
                    ? 'border-red-300 focus:border-red-500 focus:ring-red-100'
                    : 'border-slate-200 focus:border-indigo-500 focus:ring-indigo-100'
                }`}
              />
              {error && (
                <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">
                  {error}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm shadow-indigo-600/20 hover:bg-indigo-700 active:scale-[0.99] transition-all cursor-pointer"
            >
              <span>Enter workspace</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-7 pt-6 border-t border-slate-100 grid grid-cols-3 gap-3 text-center">
            <div className="flex flex-col items-center gap-1.5">
              <div className="h-8 w-8 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center text-slate-600">
                <Users className="h-4 w-4" />
              </div>
              <span className="text-[11px] font-medium text-slate-500">Live sync</span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <div className="h-8 w-8 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center text-slate-600">
                <Undo2 className="h-4 w-4" />
              </div>
              <span className="text-[11px] font-medium text-slate-500">Per-user undo</span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <div className="h-8 w-8 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center text-slate-600">
                <Layers className="h-4 w-4" />
              </div>
              <span className="text-[11px] font-medium text-slate-500">Saved in MySQL</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
