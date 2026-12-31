import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Download,
  Loader2,
  AlertCircle,
  Film,
} from 'lucide-react';
import { resolveMediaUrl } from '../api.js';

export default function TrailerPlayer({ movie, ui, autoPlay = false }) {
  const [mode, setMode] = useState(autoPlay ? 'loading' : 'poster'); // poster | loading | playing | error
  const [muted, setMuted] = useState(false);
  const [posterError, setPosterError] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [attempt, setAttempt] = useState(0);
  const videoRef = useRef(null);

  const posterUrl = resolveMediaUrl(movie.trailer.posterUrl);
  const videoUrl = resolveMediaUrl(movie.trailer.videoUrl);
  const streamUrl = attempt > 0 ? `${videoUrl}&retry=${attempt}` : videoUrl;
  const downloadUrl = `${videoUrl}&download=1`;

  useEffect(() => {
    setMode(autoPlay ? 'loading' : 'poster');
    setPosterError(false);
    setErrorMsg('');
    setAttempt(0);
  }, [movie.trailer.videoUrl, autoPlay]);

  const handleStartPlay = () => {
    setErrorMsg('');
    setAttempt((prev) => (mode === 'error' ? prev + 1 : prev));
    setMode('loading');
  };

  const handleReplay = () => {
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.play().catch(() => {});
      setMode('playing');
    } else {
      handleStartPlay();
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (videoRef.current) {
      videoRef.current.muted = next;
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="group relative aspect-video w-full overflow-hidden rounded-xl border border-slate-800 bg-black shadow-2xl shadow-black/60">
        {mode === 'poster' && (
          <>
            {!posterError ? (
              <img
                src={posterUrl}
                alt={`${movie.title} trailer freeze frame`}
                onError={() => setPosterError(true)}
                className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-slate-950 to-black px-6 text-center">
                <Film className="mb-2 h-8 w-8 text-amber-500/70" />
                <p className="font-display text-2xl font-bold uppercase tracking-wide text-white">
                  {movie.title}
                </p>
                <p className="mt-1 text-xs uppercase tracking-widest text-amber-400">
                  {movie.genre} • {movie.year}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={handleStartPlay}
              className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/25 transition hover:bg-black/40"
            >
              <span className="flex h-16 w-16 items-center justify-center rounded-full border border-amber-400/60 bg-amber-500/90 text-slate-950 shadow-xl shadow-amber-500/30 transition duration-200 group-hover:scale-110">
                <Play className="ml-1 h-7 w-7 fill-current" />
              </span>
              <span className="rounded-full bg-black/75 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-white backdrop-blur-sm">
                {ui.playTrailer} • {movie.trailer.duration}s
              </span>
            </button>
          </>
        )}

        {(mode === 'loading' || mode === 'playing') && (
          <>
            <video
              key={`${videoUrl}-${attempt}`}
              ref={videoRef}
              src={streamUrl}
              poster={posterUrl}
              controls
              autoPlay
              muted={muted}
              playsInline
              preload="metadata"
              onCanPlay={() => {
                setMode('playing');
                videoRef.current?.play().catch(() => {});
              }}
              onError={() => {
                setMode('error');
                setErrorMsg('Unable to render or stream this trailer. Verify video assets and FFmpeg on the server.');
              }}
              className="h-full w-full object-cover"
            />
            {mode === 'loading' && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-black/70 backdrop-blur-xs">
                <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
                <p className="text-xs font-semibold tracking-wide text-slate-200">
                  {ui.renderingTrailer}
                </p>
                <p className="text-[11px] text-slate-400">
                  FFmpeg • {movie.trailer.colorGrade}
                </p>
              </div>
            )}
          </>
        )}

        {mode === 'error' && (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-slate-950 px-6 text-center">
            <AlertCircle className="h-8 w-8 text-rose-400" />
            <p className="text-xs text-slate-300">{errorMsg}</p>
            <button
              type="button"
              onClick={handleStartPlay}
              className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
            >
              {ui.retry}
            </button>
          </div>
        )}
      </div>

      {/* Controls strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          {mode !== 'poster' && (
            <>
              <button
                type="button"
                onClick={handleReplay}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-slate-300 transition hover:border-slate-700 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {ui.replayTrailer}
              </button>
              <button
                type="button"
                onClick={toggleMute}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-slate-300 transition hover:border-slate-700 hover:text-white"
              >
                {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                {muted ? 'Muted' : 'Sound On'}
              </button>
            </>
          )}
        </div>
        <a
          href={downloadUrl}
          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 font-medium text-amber-300 transition hover:bg-amber-500/20"
        >
          <Download className="h-3.5 w-3.5" />
          {ui.downloadMp4}
        </a>
      </div>
    </div>
  );
}
