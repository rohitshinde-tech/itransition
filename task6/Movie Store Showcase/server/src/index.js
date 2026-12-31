import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { loadLocales } from './services/localizationService.js';
import { getAssetStats } from './services/trailerService.js';
import apiRouter from './routes/api.js';

const loadedLocales = loadLocales();
const app = express();

app.use(
  cors({
    origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(','),
    exposedHeaders: ['X-Export-Success', 'X-Export-Failed', 'Content-Disposition'],
  })
);
app.use(express.json());

app.use('/api', apiRouter);

// Serve built React app in production mode if present
if (fs.existsSync(config.clientDistDir)) {
  app.use(express.static(config.clientDistDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(config.clientDistDir, 'index.html'));
  });
}

// Centralized JSON error handler (logs full detail server-side, hides internals from clients)
app.use((err, _req, res, _next) => {
  console.error('[SERVER ERROR]', err);
  const status = err.status || 500;
  const publicMessage = err.publicMessage || (status < 500 ? err.message : 'Internal server error');
  res.status(status).json({ error: publicMessage });
});

app.listen(config.port, () => {
  const stats = getAssetStats();
  const ff = stats.ffmpeg;
  console.log(`🎬 CineVault Server running at http://localhost:${config.port}`);
  console.log(`   Locales loaded: ${loadedLocales.join(', ')}`);
  console.log(`   Video clips: ${stats.clipCount} (${stats.uniqueClipSequences.toLocaleString()} ordered 3-clip sequences)`);
  console.log(`   Fonts loaded: ${stats.fontCount} | FFmpeg ready: ${ff.ready} (${ff.source}: ${ff.binaryName || 'none'})`);
  console.log(`   FFmpeg version: ${ff.version || 'unavailable'} | Text renderer: ${ff.textRenderer}`);
  const missingFilters = Object.entries(ff.filters || {})
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  if (missingFilters.length > 0) {
    console.warn(`   Missing FFmpeg filters (fallbacks active): ${missingFilters.join(', ')}`);
  }
});
