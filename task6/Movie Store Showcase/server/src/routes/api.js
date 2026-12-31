import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import {
  describeSeedBits,
  generateRandomSeed,
  normalizeSeed,
} from '../services/seedService.js';
import {
  getAvailableLocales,
  getDefaultLocaleCode,
  isValidLocale,
} from '../services/localizationService.js';
import {
  generateCoreMovie,
  generateMovieBatch,
} from '../services/movieService.js';
import {
  getAssetStats,
  isTrailerCached,
  renderPoster,
  renderTrailer,
} from '../services/trailerService.js';
import { buildPageTrailersZip } from '../services/exportService.js';

const router = Router();

const batchQuerySchema = z.object({
  seed: z.string().min(1).max(128).optional(),
  locale: z.string().min(2).max(16).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(config.maxPageSize).default(config.defaultPageSize),
  likes: z.coerce.number().min(0).max(10).default(3.5),
  reviews: z.coerce.number().min(0).max(10).default(2.0),
});

const itemQuerySchema = z.object({
  seed: z.string().min(1).max(128).optional(),
  locale: z.string().min(2).max(16).optional(),
  index: z.coerce.number().int().min(1),
});

const exportQuerySchema = z.object({
  seed: z.string().min(1).max(128).optional(),
  locale: z.string().min(2).max(16).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(24).default(config.defaultPageSize),
});

router.get('/health', (_req, res) => {
  res.json({
    ok: true,
    timestamp: new Date().toISOString(),
    assets: getAssetStats(),
  });
});

router.get('/locales', (_req, res) => {
  res.json({
    defaultLocale: getDefaultLocaleCode(),
    locales: getAvailableLocales(),
  });
});

router.get('/seed/random', (req, res) => {
  const format = req.query.format === 'hex' ? 'hex' : 'decimal';
  const seed = generateRandomSeed(format);
  res.json({
    seed,
    bits: describeSeedBits(seed),
    format,
  });
});

router.get('/assets/stats', (_req, res) => {
  res.json(getAssetStats());
});

router.get('/movies', (req, res) => {
  const parsed = batchQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid query parameters',
      details: parsed.error.flatten().fieldErrors,
    });
  }

  const { page, pageSize, likes, reviews } = parsed.data;
  const seed = normalizeSeed(parsed.data.seed);
  const locale = parsed.data.locale && isValidLocale(parsed.data.locale)
    ? parsed.data.locale
    : getDefaultLocaleCode();

  const batch = generateMovieBatch({ seed, locale, page, pageSize, likes, reviews });
  return res.json({
    ...batch,
    seedBits: describeSeedBits(seed),
  });
});

router.get('/movies/poster', async (req, res, next) => {
  const parsed = itemQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid poster query parameters' });
  }
  try {
    const seed = normalizeSeed(parsed.data.seed);
    const locale = parsed.data.locale && isValidLocale(parsed.data.locale)
      ? parsed.data.locale
      : getDefaultLocaleCode();
    const movie = generateCoreMovie(seed, locale, parsed.data.index);
    const posterPath = await renderPoster(movie._trailerSpec);
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    return res.sendFile(posterPath);
  } catch (err) {
    return next(err);
  }
});

router.get('/movies/trailer/status', (req, res) => {
  const parsed = itemQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid status query parameters' });
  }
  const seed = normalizeSeed(parsed.data.seed);
  const locale = parsed.data.locale && isValidLocale(parsed.data.locale)
    ? parsed.data.locale
    : getDefaultLocaleCode();
  const movie = generateCoreMovie(seed, locale, parsed.data.index);
  res.json({
    ready: isTrailerCached(movie._trailerSpec),
    key: movie._trailerSpec.key,
    duration: movie._trailerSpec.totalDuration,
  });
});

router.get('/movies/trailer', async (req, res, next) => {
  const parsed = itemQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid trailer query parameters' });
  }
  try {
    const seed = normalizeSeed(parsed.data.seed);
    const locale = parsed.data.locale && isValidLocale(parsed.data.locale)
      ? parsed.data.locale
      : getDefaultLocaleCode();
    const movie = generateCoreMovie(seed, locale, parsed.data.index);
    const videoPath = await renderTrailer(movie._trailerSpec);
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    if (req.query.download === '1') {
      const safeName = movie.title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '').replace(/\s+/g, '_');
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(safeName || 'trailer')}.mp4`);
    }
    return res.sendFile(videoPath);
  } catch (err) {
    return next(err);
  }
});

router.get('/export/zip', async (req, res, next) => {
  const parsed = exportQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid export parameters',
      details: parsed.error.flatten().fieldErrors,
    });
  }
  try {
    const seed = normalizeSeed(parsed.data.seed);
    const locale = parsed.data.locale && isValidLocale(parsed.data.locale)
      ? parsed.data.locale
      : getDefaultLocaleCode();
    const { buffer, fileName, successCount, failureCount } = await buildPageTrailersZip({
      seed,
      locale,
      page: parsed.data.page,
      pageSize: parsed.data.pageSize,
    });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('X-Export-Success', String(successCount));
    res.setHeader('X-Export-Failed', String(failureCount));
    return res.send(buffer);
  } catch (err) {
    return next(err);
  }
});

export default router;
