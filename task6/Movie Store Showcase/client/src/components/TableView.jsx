import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Archive,
  Loader2,
  Tv,
} from 'lucide-react';
import MovieDetails from './MovieDetails.jsx';

export default function TableView({
  movies,
  page,
  pageSize,
  onPageChange,
  isLoading,
  ui,
  credits,
  onExportZip,
  isExporting,
}) {
  const [expandedId, setExpandedId] = useState(null);
  const [jumpValue, setJumpValue] = useState('');

  const startIdx = (page - 1) * pageSize + 1;
  const endIdx = startIdx + Math.max(0, movies.length - 1);

  const handleToggle = (movieId) => {
    setExpandedId((prev) => (prev === movieId ? null : movieId));
  };

  const handleJumpSubmit = (e) => {
    e.preventDefault();
    const target = parseInt(jumpValue, 10);
    if (Number.isFinite(target) && target >= 1) {
      setExpandedId(null);
      onPageChange(target);
      setJumpValue('');
    }
  };

  return (
    <div className="space-y-4">
      {/* Table Top Bar: Batch Info + Export ZIP + Pagination */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-800/80 bg-slate-900/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-xs text-slate-400">
            {ui.showing}{' '}
            <span className="font-mono font-semibold text-slate-100">
              #{startIdx}–#{endIdx}
            </span>{' '}
            <span className="text-slate-600">•</span>{' '}
            <span className="text-amber-400/90">{ui.ofUnlimited}</span>
          </div>

          <button
            type="button"
            onClick={onExportZip}
            disabled={isExporting || isLoading || movies.length === 0}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-1.5 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/25 active:scale-95 disabled:opacity-50"
          >
            {isExporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Archive className="h-3.5 w-3.5" />
            )}
            {isExporting ? ui.exporting : ui.exportZip}
          </button>
        </div>

        {/* Pagination Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={page <= 1 || isLoading}
            onClick={() => {
              setExpandedId(null);
              onPageChange(page - 1);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            {ui.previous}
          </button>

          <span className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-1.5 font-mono text-xs font-semibold text-amber-300">
            {ui.page} {page}
          </span>

          <form onSubmit={handleJumpSubmit} className="hidden items-center sm:flex">
            <input
              type="number"
              min="1"
              placeholder="#"
              value={jumpValue}
              onChange={(e) => setJumpValue(e.target.value)}
              aria-label="Go to page number"
              className="w-16 rounded-lg border border-slate-800 bg-slate-950/80 px-2 py-1.5 text-center font-mono text-xs text-slate-200 outline-none placeholder:text-slate-600 focus:border-amber-500"
            />
          </form>

          <button
            type="button"
            disabled={isLoading}
            onClick={() => {
              setExpandedId(null);
              onPageChange(page + 1);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300 disabled:opacity-40"
          >
            {ui.next}
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Responsive Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-800/80 bg-slate-900/40 shadow-xl shadow-black/30">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-800/80 bg-slate-950/70 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="w-16 px-4 py-3.5">{ui.columns.index}</th>
                <th className="px-4 py-3.5">{ui.columns.title}</th>
                <th className="px-4 py-3.5">{ui.columns.actors}</th>
                <th className="w-24 px-4 py-3.5">{ui.columns.year}</th>
                <th className="w-36 px-4 py-3.5">{ui.columns.genre}</th>
                <th className="w-28 px-4 py-3.5 text-right">{ui.columns.details}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-sm">
              {isLoading && movies.length === 0
                ? Array.from({ length: 8 }).map((_, idx) => (
                    <tr key={idx} className="animate-pulse">
                      <td className="px-4 py-4">
                        <div className="h-4 w-8 rounded bg-slate-800" />
                      </td>
                      <td className="px-4 py-4">
                        <div className="h-4 w-48 rounded bg-slate-800" />
                      </td>
                      <td className="px-4 py-4">
                        <div className="h-4 w-64 rounded bg-slate-800" />
                      </td>
                      <td className="px-4 py-4">
                        <div className="h-4 w-12 rounded bg-slate-800" />
                      </td>
                      <td className="px-4 py-4">
                        <div className="h-5 w-20 rounded-full bg-slate-800" />
                      </td>
                      <td className="px-4 py-4 text-right">
                        <div className="ml-auto h-6 w-16 rounded bg-slate-800" />
                      </td>
                    </tr>
                  ))
                : movies.map((movie) => {
                    const isExpanded = expandedId === movie.id;
                    return (
                      <React.Fragment key={`${movie.index}-${movie.id}`}>
                        <tr
                          onClick={() => handleToggle(movie.id)}
                          className={`cursor-pointer transition ${
                            isExpanded
                              ? 'bg-amber-500/[0.06]'
                              : 'hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-400">
                            {movie.index}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-slate-100">
                                {movie.title}
                              </span>
                              {movie.isSeries && (
                                <span className="inline-flex items-center gap-1 rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-300">
                                  <Tv className="h-2.5 w-2.5" />
                                  {movie.seasons}S
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="max-w-xs truncate px-4 py-3.5 text-xs text-slate-300">
                            {movie.actors.join(', ')}
                          </td>
                          <td className="px-4 py-3.5 font-mono text-xs text-slate-300">
                            {movie.year}
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="inline-flex rounded-full border border-slate-700/80 bg-slate-800/70 px-2.5 py-0.5 text-[11px] font-medium text-slate-200">
                              {movie.genre}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggle(movie.id);
                              }}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                                isExpanded
                                  ? 'bg-amber-500 text-slate-950'
                                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white'
                              }`}
                            >
                              {isExpanded ? ui.collapse : ui.expand}
                              {isExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-[#0a0e18]">
                            <td colSpan={6} className="animate-fade-in-up border-t border-amber-500/20 p-5">
                              <MovieDetails movie={movie} ui={ui} credits={credits} />
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Pagination */}
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          disabled={page <= 1 || isLoading}
          onClick={() => {
            setExpandedId(null);
            onPageChange(page - 1);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-amber-500/50 disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          {ui.previous}
        </button>
        <span className="px-2 font-mono text-xs text-slate-400">
          {ui.page} <strong className="text-amber-300">{page}</strong>
        </span>
        <button
          type="button"
          disabled={isLoading}
          onClick={() => {
            setExpandedId(null);
            onPageChange(page + 1);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-amber-500/50 disabled:opacity-40"
        >
          {ui.next}
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
