import { useState } from 'react';
import { Swords, Gamepad2, Settings as SettingsIcon } from 'lucide-react';
import Game from './components/Game.jsx';
import Settings from './components/Settings.jsx';
import { loadSavedMoves, saveMoves } from './utils/gameRules.js';

// In dev, Vite proxies /api to http://localhost:5000.
// In production, set VITE_API_URL to your deployed backend origin.
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export default function App() {
  const [activeView, setActiveView] = useState('game');
  const [moves, setMoves] = useState(() => loadSavedMoves());

  const handleSaveMoves = (newMoves) => {
    setMoves(newMoves);
    saveMoves(newMoves);
    setActiveView('game');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Header Navigation */}
      <header className="sticky top-0 z-10 border-b border-slate-800 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto max-w-5xl px-4 py-3.5 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setActiveView('game')}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <div className="p-2 rounded-xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-400">
              <Swords className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight leading-tight">
                MoveMaster
              </h1>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                Customizable Rock Paper Scissors
              </p>
            </div>
          </button>

          <nav className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setActiveView('game')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                activeView === 'game'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
              }`}
            >
              <Gamepad2 className="w-4 h-4" />
              Game
            </button>
            <button
              type="button"
              onClick={() => setActiveView('settings')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                activeView === 'settings'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
              }`}
            >
              <SettingsIcon className="w-4 h-4" />
              Settings
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto max-w-5xl w-full px-4 py-8">
        {activeView === 'game' ? (
          <Game
            moves={moves}
            apiBase={API_BASE}
            onOpenSettings={() => setActiveView('settings')}
          />
        ) : (
          <Settings moves={moves} onSaveMoves={handleSaveMoves} />
        )}
      </main>

      <footer className="border-t border-slate-900 py-4 text-center text-xs text-slate-500">
        MoveMaster · Generalized Circular Rules · HMAC-SHA256 Fair Play
      </footer>
    </div>
  );
}
