import React from 'react';
import {
  Globe2,
  Hash,
  Shuffle,
  Heart,
  MessageSquareText,
  Table2,
  LayoutGrid,
} from 'lucide-react';

export default function Toolbar({
  ui,
  locales,
  locale,
  onLocaleChange,
  seedInput,
  seedBits,
  onSeedInputChange,
  onRandomSeed,
  likesAvg,
  onLikesChange,
  reviewsAvg,
  onReviewsChange,
  viewMode,
  onViewModeChange,
  isRandomizing,
}) {
  const clamp = (val) => Math.max(0, Math.min(10, Number.isFinite(val) ? val : 0));

  return (
    <section
      aria-label="Generation controls"
      className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#07090f]/90 backdrop-blur-xl"
    >
      <div className="mx-auto max-w-[1440px] px-4 py-3 sm:px-6">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          {/* Primary horizontal control row */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:flex-row lg:items-center lg:gap-4 xl:flex-nowrap">
            {/* Language Selection */}
            <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 lg:w-[205px] lg:shrink-0">
              <Globe2 className="h-4 w-4 shrink-0 text-amber-400" />
              <label className="sr-only" htmlFor="locale-select">
                {ui.language}
              </label>
              <select
                id="locale-select"
                value={locale}
                onChange={(e) => onLocaleChange(e.target.value)}
                className="w-full cursor-pointer bg-transparent text-sm font-medium text-slate-100 outline-none [&>option]:bg-slate-900"
              >
                {locales.map((loc) => (
                  <option key={loc.code} value={loc.code}>
                    {loc.nativeLabel}
                  </option>
                ))}
              </select>
            </div>

            {/* Seed Configuration + Random Button */}
            <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/70 pl-3 pr-1.5 py-1.5 lg:w-[310px] lg:shrink-0">
              <Hash className="h-4 w-4 shrink-0 text-amber-400" />
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="seed-input" className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {ui.seed}
                  </label>
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-amber-300">
                    {seedBits}-bit
                  </span>
                </div>
                <input
                  id="seed-input"
                  type="text"
                  value={seedInput}
                  onChange={(e) => onSeedInputChange(e.target.value)}
                  spellCheck={false}
                  placeholder="Enter seed..."
                  className="w-full bg-transparent font-mono text-xs font-medium text-slate-100 outline-none placeholder:text-slate-600"
                />
              </div>
              <button
                type="button"
                onClick={onRandomSeed}
                disabled={isRandomizing}
                title={ui.randomSeed}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-500/15 px-2.5 py-2 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/25 active:scale-95 disabled:opacity-50"
              >
                <Shuffle className={`h-3.5 w-3.5 ${isRandomizing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{ui.randomSeed}</span>
              </button>
            </div>

            {/* Likes per Movie */}
            <div className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-1.5 lg:w-[215px] lg:shrink-0">
              <Heart className="h-4 w-4 shrink-0 text-rose-400" />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="likes-input" className="truncate text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {ui.likesAvg}
                  </label>
                  <input
                    id="likes-input"
                    type="number"
                    min="0"
                    max="10"
                    step="0.1"
                    value={likesAvg}
                    onChange={(e) => onLikesChange(clamp(parseFloat(e.target.value)))}
                    className="w-12 rounded border border-slate-700/80 bg-slate-950/80 px-1 py-0.5 text-right font-mono text-[11px] font-semibold text-rose-300 outline-none focus:border-amber-500"
                  />
                </div>
                <input
                  type="range"
                  min="0"
                  max="10"
                  step="0.1"
                  aria-label={ui.likesAvg}
                  value={likesAvg}
                  onChange={(e) => onLikesChange(clamp(parseFloat(e.target.value)))}
                  className="cinema-slider w-full"
                />
              </div>
            </div>

            {/* Reviews per Movie */}
            <div className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-1.5 lg:w-[215px] lg:shrink-0">
              <MessageSquareText className="h-4 w-4 shrink-0 text-sky-400" />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="reviews-input" className="truncate text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {ui.reviewsAvg}
                  </label>
                  <input
                    id="reviews-input"
                    type="number"
                    min="0"
                    max="10"
                    step="0.1"
                    value={reviewsAvg}
                    onChange={(e) => onReviewsChange(clamp(parseFloat(e.target.value)))}
                    className="w-12 rounded border border-slate-700/80 bg-slate-950/80 px-1 py-0.5 text-right font-mono text-[11px] font-semibold text-sky-300 outline-none focus:border-amber-500"
                  />
                </div>
                <input
                  type="range"
                  min="0"
                  max="10"
                  step="0.1"
                  aria-label={ui.reviewsAvg}
                  value={reviewsAvg}
                  onChange={(e) => onReviewsChange(clamp(parseFloat(e.target.value)))}
                  className="cinema-slider w-full"
                />
              </div>
            </div>
          </div>

          {/* View Mode Switcher */}
          <div className="flex shrink-0 items-center self-start rounded-xl border border-slate-800 bg-slate-900/80 p-1 xl:self-auto">
            <button
              type="button"
              onClick={() => onViewModeChange('table')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                viewMode === 'table'
                  ? 'bg-amber-500 text-slate-950 shadow-sm shadow-amber-500/30'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              {ui.tableView}
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('gallery')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                viewMode === 'gallery'
                  ? 'bg-amber-500 text-slate-950 shadow-sm shadow-amber-500/30'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              {ui.galleryView}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
