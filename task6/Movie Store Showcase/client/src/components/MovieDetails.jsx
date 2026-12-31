import React, { useState } from 'react';
import {
  Heart,
  MessageSquareText,
  Star,
  Clock,
  Building2,
  Clapperboard,
  Users,
  Sparkles,
  Tv,
  ChevronDown,
  ChevronUp,
  Music2,
  Palette,
  Scissors,
} from 'lucide-react';
import TrailerPlayer from './TrailerPlayer.jsx';

export default function MovieDetails({ movie, ui, credits, autoPlayTrailer = false }) {
  const [reviewsExpanded, setReviewsExpanded] = useState(true);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left column: Trailer + Technical Specs */}
      <div className="space-y-4 lg:col-span-6">
        <TrailerPlayer movie={movie} ui={ui} autoPlay={autoPlayTrailer} />

        {/* Trailer Composition Specs */}
        <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-3.5">
          <div className="mb-2.5 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
            <Sparkles className="h-3.5 w-3.5" />
            {ui.trailerSpecs}
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3">
            <div className="rounded-lg bg-slate-900/70 px-2.5 py-2">
              <div className="flex items-center gap-1 text-[10px] text-slate-400">
                <Palette className="h-3 w-3 text-amber-400" />
                {ui.colorGrade}
              </div>
              <div className="mt-0.5 truncate font-medium text-slate-100">
                {movie.trailer.colorGrade}
              </div>
            </div>
            <div className="rounded-lg bg-slate-900/70 px-2.5 py-2">
              <div className="flex items-center gap-1 text-[10px] text-slate-400">
                <Scissors className="h-3 w-3 text-sky-400" />
                {ui.transition}
              </div>
              <div className="mt-0.5 truncate font-medium text-slate-100">
                {movie.trailer.transition}
              </div>
            </div>
            <div className="rounded-lg bg-slate-900/70 px-2.5 py-2">
              <div className="flex items-center gap-1 text-[10px] text-slate-400">
                <Music2 className="h-3 w-3 text-emerald-400" />
                {ui.score}
              </div>
              <div className="mt-0.5 truncate font-medium text-slate-100">
                {movie.trailer.score} ({movie.trailer.bpm} BPM)
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right column: Metadata, Synopsis, Likes & Reviews */}
      <div className="flex flex-col gap-4 lg:col-span-6">
        <div className="space-y-3 rounded-xl border border-slate-800/80 bg-slate-950/50 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                  {movie.genre}
                </span>
                {movie.isSeries ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/20 px-2 py-0.5 text-[11px] font-semibold text-indigo-300">
                    <Tv className="h-3 w-3" />
                    {credits?.seriesBadge || 'Series'} • {movie.seasons} {credits?.seasonsLabel || 'Seasons'} ({movie.episodes} {credits?.episodeLabel || 'Episodes'})
                  </span>
                ) : (
                  <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                    {credits?.movieBadge || 'Film'}
                  </span>
                )}
              </div>
              <h3 className="font-display text-2xl font-bold tracking-wide text-white sm:text-3xl">
                {movie.title}
              </h3>
              <p className="mt-0.5 text-xs font-medium uppercase tracking-widest text-amber-400/90">
                {movie.tagline}
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-sm font-bold text-amber-300">
              <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
              {movie.rating}
            </div>
          </div>

          <p className="text-sm leading-relaxed text-slate-300">{movie.synopsis}</p>

          <div className="grid grid-cols-1 gap-2 border-t border-slate-800/80 pt-3 text-xs text-slate-300 sm:grid-cols-2">
            <div className="flex items-center gap-2">
              <Users className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span className="text-slate-400">{ui.cast}:</span>
              <span className="truncate font-medium text-slate-200">{movie.actors.join(', ')}</span>
            </div>
            <div className="flex items-center gap-2">
              <Clapperboard className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span className="text-slate-400">{ui.director}:</span>
              <span className="truncate font-medium text-slate-200">{movie.director}</span>
            </div>
            <div className="flex items-center gap-2">
              <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span className="text-slate-400">{ui.studio}:</span>
              <span className="truncate font-medium text-slate-200">{movie.studio}</span>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span className="text-slate-400">{ui.runtime}:</span>
              <span className="font-medium text-slate-200">
                {movie.runtimeMinutes} {credits?.runtimeUnit || 'min'} • {movie.year}
              </span>
            </div>
          </div>
        </div>

        {/* Likes & Reviews panel */}
        <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-4">
          <button
            type="button"
            onClick={() => setReviewsExpanded((prev) => !prev)}
            className="flex w-full items-center justify-between gap-3 text-left"
          >
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-300">
                <Heart className="h-3.5 w-3.5 fill-current" />
                {movie.likes} {ui.likes}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500/15 px-2.5 py-1 text-xs font-semibold text-sky-300">
                <MessageSquareText className="h-3.5 w-3.5" />
                {movie.reviewsCount} {ui.reviews}
              </span>
            </div>
            {reviewsExpanded ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>

          {reviewsExpanded && (
            <div className="mt-3 max-h-60 space-y-2.5 overflow-y-auto pr-1">
              {movie.reviews.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-800 bg-slate-900/40 px-3 py-4 text-center text-xs text-slate-400">
                  {ui.noReviews}
                </p>
              ) : (
                movie.reviews.map((rev) => (
                  <article
                    key={rev.id}
                    className="rounded-lg border border-slate-800/70 bg-slate-900/60 p-3"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-100">{rev.author}</span>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-amber-300">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {rev.rating.toFixed(1)}
                      </span>
                    </div>
                    <h4 className="text-xs font-semibold text-amber-200/90">{rev.headline}</h4>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">{rev.text}</p>
                  </article>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
