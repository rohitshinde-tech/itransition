import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const SERVER_ROOT = path.resolve(__dirname, '..');
export const PROJECT_ROOT = path.resolve(SERVER_ROOT, '..');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });
dotenv.config({ path: path.join(SERVER_ROOT, '.env') });

export const config = {
  port: Number(process.env.PORT || 4000),
  corsOrigin: process.env.CORS_ORIGIN || '*',
  localesDir: path.join(SERVER_ROOT, 'locales'),
  assetsDir: path.join(SERVER_ROOT, 'assets'),
  clipsDir: path.join(SERVER_ROOT, 'assets', 'clips'),
  fontsDir: path.join(SERVER_ROOT, 'assets', 'fonts'),
  cacheDir: path.join(SERVER_ROOT, 'cache'),
  trailerCacheDir: path.join(SERVER_ROOT, 'cache', 'trailers'),
  posterCacheDir: path.join(SERVER_ROOT, 'cache', 'posters'),
  tempDir: path.join(SERVER_ROOT, 'cache', 'tmp'),
  clientDistDir: path.join(PROJECT_ROOT, 'client', 'dist'),
  maxCacheFiles: Number(process.env.MAX_CACHE_FILES || 250),
  trailerWidth: Number(process.env.TRAILER_WIDTH || 640),
  trailerHeight: Number(process.env.TRAILER_HEIGHT || 360),
  trailerFps: Number(process.env.TRAILER_FPS || 24),
  exportConcurrency: Number(process.env.EXPORT_CONCURRENCY || 2),
  defaultPageSize: 12,
  maxPageSize: 40,
};
