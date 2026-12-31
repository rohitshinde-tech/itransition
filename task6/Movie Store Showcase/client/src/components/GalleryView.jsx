import React, { useEffect, useRef, useState } from 'react';
import { Play, ChevronDown, X, Loader2, Tv, Film } from 'lucide-react';
import { resolveMediaUrl } from '../api.js';
import MovieDetails from './MovieDetails.jsx';

function GalleryPosterCard({ movie, ui, onOpen }) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <article
      className="group animate-fade-in-up flex flex-col overflow-hidden rounded-2xl border border-slate-800/80 bg-slate-900/50 transition duration-300 hover:-translate-y-0.5 hover:border-amber-500/40 hover:shadow-xl hover:shadow-black/50"
    >
      {/* Poster / Trailer Freeze Frame */}
      <button
        type="button"
        onClick={() => onOpen(movie, true)}
        className="relative aspect-video w-full overflow-hidden bg-slate-950 text-left"
      >
        {!imgFailed ? (
          <img
            src={resolveMediaUrl(movie.trailer.posterUrl)}
            alt={movie.title}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-900 to-black p-4 text-center">
            <Film className="mb-1.5 h-6 w-6 text-amber-500/70" />
            <span className="font-display text-lg font-bold uppercase text-white">
              {movie.title}
            </span>
          </div>
        )}

        <div className="absolute inset-0 flex items-center justify-center bg-black/0 transition duration-200 group-hover:bg-black/35">
          <span className="flex h-12 w-12 scale-90 items-center justify-center rounded-full bg-amber-500/90 text-slate-950 opacity-0 shadow-lg transition duration-200 group-hover:scale-100 group-hover:opacity-100">
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          </span>
        </div>

        <span className="absolute top-2.5 left-2.5 rounded-md bg-black/75 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300 backdrop-blur-sm">
          #{movie.index}
        </span>

        {movie.isSeries && (
          <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-md bg-indigo-600/90 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
            <Tv className="h-2.5 w-2.5" />
            {movie.seasons}S
          </span>
        )}
      </button>

      {/* Core Metadata (likes & reviews intentionally hidden by default) */}
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-1 font-display text-lg font-bold tracking-wide text-slate-100">
            {movie.title}
          </h3>
          <span className="shrink-0 font-mono text-xs font-medium text-slate-400">
            {movie.year}
          </span>
        </div>

        <p className="line-clamp-1 text-xs text-slate-400">{movie.actors.join(', ')}</p>

        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <span className="truncate rounded-full border border-slate-700/80 bg-slate-800/70 px-2.5 py-0.5 text-[11px] font-medium text-slate-200">
            {movie.genre}
          </span>
          <button
            type="button"
            onClick={() => onOpen(movie, false)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-semibold text-amber-300 transition hover:bg-amber-500 hover:text-slate-950"
          >
            {ui.expand}
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
}

export default function GalleryView({
  movies,
  isLoading,
  isLoadingMore,
  onLoadMore,
  ui,
  credits,
}) {
  const [selected, setSelected] = useState(null); // { movie, autoPlay }
  const sentinelRef = useRef(null);

  // Sync selected movie if likes/reviews updated in background
  const activeMovie = selected
    ? movies.find((m) => m.index === selected.movie.index) || selected.movie
    : null;

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !isLoading && !isLoadingMore) {
          onLoadMore();
        }
      },
      { rootMargin: '400px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [onLoadMore, isLoading, isLoadingMore, movies.length]);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);

  return (
    <div className="space-y-6">
      {/* Gallery Grid */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {isLoading && movies.length === 0
          ? Array.from({ length: 12 }).map((_, idx) => (
              <div
                key={idx}
                className="animate-pulse overflow-hidden rounded-2xl border border-slate-800/70 bg-slate-900/50"
              >
                <div className="aspect-video w-full bg-slate-800" />
                <div className="space-y-2.5 p-4">
                  <div className="h-5 w-3/4 rounded bg-slate-800" />
                  <div className="h-3 w-full rounded bg-slate-800" />
                  <div className="flex justify-between pt-2">
                    <div className="h-5 w-16 rounded-full bg-slate-800" />
                    <div className="h-6 w-16 rounded-lg bg-slate-800" />
                  </div>
                </div>
              </div>
            ))
          : movies.map((movie) => (
              <GalleryPosterCard
                key={`${movie.index}-${movie.id}`}
                movie={movie}
                ui={ui}
                onOpen={(m, autoPlay) => setSelected({ movie: m, autoPlay })}
              />
            ))}
      </div>

      {/* Infinite Scroll Sentinel */}
      <div ref={sentinelRef} className="flex min-h-[80px] items-center justify-center">
        {isLoadingMore && (
          <div className="inline-flex items-center gap-2.5 rounded-full border border-slate-800 bg-slate-900/80 px-5 py-2.5 text-xs font-medium text-amber-300">
            <Loader2 className="h-4 w-4 animate-spin" />
            {ui.loadingMore}
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {activeMovie && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setSelected(null)}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-fade-in-up relative my-auto w-full max-w-5xl rounded-2xl border border-slate-700/80 bg-[#0b101b] p-5 shadow-2xl shadow-black/80 sm:p-6"
          >
            <button
              type="button"
              onClick={() => setSelected(null)}
              aria-label={ui.collapse}
              className="absolute top-4 right-4 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-slate-700 bg-slate-900/90 text-slate-300 transition hover:border-amber-500 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="mb-3 pr-10 font-mono text-xs text-slate-400">
              #{activeMovie.index} • {activeMovie.genre} • {activeMovie.year}
            </div>
            <MovieDetails
              movie={activeMovie}
              ui={ui}
              credits={credits}
              autoPlayTrailer={selected?.autoPlay}
            />
          </div>
        </div>
      )}
    </div>
  );
}
