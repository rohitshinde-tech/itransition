import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Clapperboard, AlertCircle, Film, Sparkles, CheckCircle2 } from 'lucide-react';
import {
  buildExportZipUrl,
  getAssetStats,
  getLocales,
  getMoviesBatch,
  getRandomSeed,
} from './api.js';
import Toolbar from './components/Toolbar.jsx';
import TableView from './components/TableView.jsx';
import GalleryView from './components/GalleryView.jsx';

const PAGE_SIZE = 12;
const DEFAULT_SEED = '482910475829104759';

const FALLBACK_UI = {
  appTitle: 'CineVault Showcase',
  appSubtitle: 'Deterministic Movie & Trailer Generator',
  language: 'Language',
  seed: 'Seed',
  randomSeed: 'Random',
  likesAvg: 'Likes / Movie',
  reviewsAvg: 'Reviews / Movie',
  tableView: 'Table',
  galleryView: 'Gallery',
  exportZip: 'Export ZIP',
  exporting: 'Exporting...',
  page: 'Page',
  previous: 'Previous',
  next: 'Next',
  showing: 'Showing',
  ofUnlimited: 'unlimited stream',
  columns: { index: '#', title: 'Title', actors: 'Cast', year: 'Year', genre: 'Genre', details: 'Details' },
  playTrailer: 'Play Trailer',
  pauseTrailer: 'Pause',
  replayTrailer: 'Replay',
  renderingTrailer: 'Rendering cinematic trailer...',
  downloadMp4: 'Download MP4',
  likes: 'Likes',
  reviews: 'Reviews',
  noReviews: 'No reviews generated.',
  expand: 'Expand',
  collapse: 'Collapse',
  loading: 'Generating catalog batch...',
  loadingMore: 'Loading more titles...',
  errorTitle: 'Unable to load movie catalog',
  retry: 'Retry',
  trailerSpecs: 'Trailer Specs',
  colorGrade: 'Color Grade',
  transition: 'Transition',
  score: 'Soundtrack',
  cast: 'Starring',
  director: 'Director',
  studio: 'Studio',
  runtime: 'Runtime',
  resetNotice: 'Parameters updated — view reset to start',
};

export default function App() {
  const [locales, setLocales] = useState([]);
  const [locale, setLocale] = useState('en-US');
  const [seedInput, setSeedInput] = useState(DEFAULT_SEED);
  const [activeSeed, setActiveSeed] = useState(DEFAULT_SEED);
  const [seedBits, setSeedBits] = useState(59);
  const [likesAvg, setLikesAvg] = useState(3.7);
  const [reviewsAvg, setReviewsAvg] = useState(2.3);
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'gallery'

  const [tablePage, setTablePage] = useState(1);
  const [galleryPage, setGalleryPage] = useState(1);
  const [movies, setMovies] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isRandomizing, setIsRandomizing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);
  const [assetStats, setAssetStats] = useState(null);

  const abortRef = useRef(null);
  const loadMoreLockRef = useRef(false);

  const currentLocaleObj = useMemo(
    () => locales.find((l) => l.code === locale) || null,
    [locales, locale]
  );
  const ui = currentLocaleObj?.ui || FALLBACK_UI;
  const credits = currentLocaleObj?.credits || null;

  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type });
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Load locales & asset stats on mount
  useEffect(() => {
    let alive = true;
    Promise.all([getLocales(), getAssetStats()])
      .then(([locData, statsData]) => {
        if (!alive) return;
        setLocales(locData.locales || []);
        if (locData.defaultLocale) {
          setLocale(locData.defaultLocale);
        }
        setAssetStats(statsData);
      })
      .catch(() => {
        // Fallback UI handles temporary disconnect cleanly
      });
    return () => {
      alive = false;
    };
  }, []);

  // Debounce free-text seed typing for snappy live updates
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setActiveSeed(seedInput.trim() || '0');
    }, 180);
    return () => window.clearTimeout(timer);
  }, [seedInput]);

  // Reset pagination & scroll position whenever any generation parameter changes
  const resetToStart = useCallback(() => {
    setTablePage(1);
    setGalleryPage(1);
    loadMoreLockRef.current = false;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleLocaleChange = (nextLocale) => {
    setLocale(nextLocale);
    resetToStart();
  };

  const handleSeedInputChange = (val) => {
    setSeedInput(val);
    resetToStart();
  };

  const handleLikesChange = (val) => {
    setLikesAvg(val);
    resetToStart();
  };

  const handleReviewsChange = (val) => {
    setReviewsAvg(val);
    resetToStart();
  };

  const handleRandomSeed = async () => {
    setIsRandomizing(true);
    try {
      const data = await getRandomSeed();
      setSeedInput(data.seed);
      setActiveSeed(data.seed);
      setSeedBits(data.bits);
      resetToStart();
    } catch {
      // Fallback client 64-bit random generation if backend briefly unavailable
      const arr = new Uint32Array(2);
      crypto.getRandomValues(arr);
      const val = ((BigInt(arr[0]) << 32n) | BigInt(arr[1])).toString(10);
      setSeedInput(val);
      setActiveSeed(val);
      resetToStart();
    } finally {
      setIsRandomizing(false);
    }
  };

  const handleViewModeChange = (mode) => {
    if (mode === viewMode) return;
    setViewMode(mode);
    setTablePage(1);
    setGalleryPage(1);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  // Primary batch loader (Table View page OR Gallery View batch 1)
  const fetchPrimaryBatch = useCallback(async () => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    const targetPage = viewMode === 'table' ? tablePage : 1;
    setIsLoading(true);
    setError('');

    try {
      const batch = await getMoviesBatch({
        seed: activeSeed,
        locale,
        page: targetPage,
        pageSize: PAGE_SIZE,
        likes: likesAvg,
        reviews: reviewsAvg,
        signal: controller.signal,
      });
      setMovies(batch.items || []);
      if (batch.seedBits) setSeedBits(batch.seedBits);
      if (viewMode === 'gallery') {
        setGalleryPage(1);
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      setError(err.message || ui.errorTitle);
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [activeSeed, locale, likesAvg, reviewsAvg, tablePage, viewMode, ui.errorTitle]);

  useEffect(() => {
    fetchPrimaryBatch();
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchPrimaryBatch]);

  // Infinite scroll loader for Gallery View (strict deduplication by movie.index)
  const handleLoadMoreGallery = useCallback(async () => {
    if (viewMode !== 'gallery' || isLoading || loadMoreLockRef.current) return;
    loadMoreLockRef.current = true;
    setIsLoadingMore(true);

    const nextPage = galleryPage + 1;
    try {
      const batch = await getMoviesBatch({
        seed: activeSeed,
        locale,
        page: nextPage,
        pageSize: PAGE_SIZE,
        likes: likesAvg,
        reviews: reviewsAvg,
      });
      setMovies((prev) => {
        const seen = new Set(prev.map((m) => m.index));
        const fresh = (batch.items || []).filter((m) => !seen.has(m.index));
        return [...prev, ...fresh];
      });
      setGalleryPage(nextPage);
    } catch (err) {
      showToast(err.message || 'Failed to load next batch', 'error');
    } finally {
      setIsLoadingMore(false);
      loadMoreLockRef.current = false;
    }
  }, [viewMode, isLoading, galleryPage, activeSeed, locale, likesAvg, reviewsAvg, showToast]);

  // ZIP Export for current Table View page
  const handleExportZip = async () => {
    setIsExporting(true);
    showToast('Rendering & packaging page trailers into ZIP...', 'info');
    try {
      const url = buildExportZipUrl({
        seed: activeSeed,
        locale,
        page: tablePage,
        pageSize: PAGE_SIZE,
      });
      const res = await fetch(url);
      if (!res.ok) {
        let msg = `ZIP export failed (${res.status})`;
        try {
          const data = await res.json();
          if (data?.error) msg = data.error;
        } catch {
          // ignore
        }
        throw new Error(msg);
      }
      const blob = await res.blob();
      const disp = res.headers.get('Content-Disposition') || '';
      const match = disp.match(/filename="([^"]+)"/);
      const fileName = match ? match[1] : `cinevault_page${tablePage}.zip`;

      const okCount = res.headers.get('X-Export-Success') || '?';
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);

      showToast(`Exported ${okCount} trailers as ${fileName}`, 'success');
    } catch (err) {
      showToast(err.message || 'Export failed', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#07090f] text-slate-100">
      {/* Subtle cinematic ambient background glow */}
      <div className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[420px] bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.12),transparent_65%)]" />

      {/* App Header */}
      <header className="border-b border-slate-800/70 bg-[#07090f]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-500/40 bg-gradient-to-br from-amber-500/25 to-amber-600/10 shadow-lg shadow-amber-500/10">
              <Clapperboard className="h-6 w-6 text-amber-400" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-wide text-white sm:text-[26px]">
                {ui.appTitle}
              </h1>
              <p className="text-xs text-slate-400">{ui.appSubtitle}</p>
            </div>
          </div>

          {assetStats && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1 text-slate-300">
                <Film className="h-3.5 w-3.5 text-amber-400" />
                <strong className="font-mono text-slate-100">{assetStats.clipCount}</strong> clips
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1 text-slate-300">
                <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                <strong className="font-mono text-slate-100">
                  {assetStats.estimatedCombinations?.toLocaleString() || '—'}
                </strong>{' '}
                trailer combos
              </span>
            </div>
          )}
        </div>
      </header>

      {/* Single-Row Sticky Horizontal Toolbar */}
      <Toolbar
        ui={ui}
        locales={locales}
        locale={locale}
        onLocaleChange={handleLocaleChange}
        seedInput={seedInput}
        seedBits={seedBits}
        onSeedInputChange={handleSeedInputChange}
        onRandomSeed={handleRandomSeed}
        likesAvg={likesAvg}
        onLikesChange={handleLikesChange}
        reviewsAvg={reviewsAvg}
        onReviewsChange={handleReviewsChange}
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        isRandomizing={isRandomizing}
      />

      {/* Main Content */}
      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
        {error ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 px-6 py-14 text-center">
            <AlertCircle className="mb-3 h-10 w-10 text-rose-400" />
            <h2 className="text-lg font-semibold text-white">{ui.errorTitle}</h2>
            <p className="mt-1 max-w-md text-sm text-rose-200/80">{error}</p>
            <button
              type="button"
              onClick={fetchPrimaryBatch}
              className="mt-5 rounded-xl bg-amber-500 px-5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
            >
              {ui.retry}
            </button>
          </div>
        ) : viewMode === 'table' ? (
          <TableView
            movies={movies}
            page={tablePage}
            pageSize={PAGE_SIZE}
            onPageChange={setTablePage}
            isLoading={isLoading}
            ui={ui}
            credits={credits}
            onExportZip={handleExportZip}
            isExporting={isExporting}
          />
        ) : (
          <GalleryView
            movies={movies}
            isLoading={isLoading}
            isLoadingMore={isLoadingMore}
            onLoadMore={handleLoadMoreGallery}
            ui={ui}
            credits={credits}
          />
        )}
      </main>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed right-5 bottom-5 z-50 animate-fade-in-up">
          <div
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-2xl backdrop-blur-md ${
              toast.type === 'error'
                ? 'border-rose-500/40 bg-rose-950/90 text-rose-200'
                : toast.type === 'success'
                ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-200'
                : 'border-amber-500/40 bg-slate-900/95 text-amber-200'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertCircle className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
}
