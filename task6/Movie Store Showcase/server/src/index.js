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

// Centralized JSON error handler
app.use((err, _req, res, _next) => {
  console.error('[SERVER ERROR]', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
  });
});

app.listen(config.port, () => {
  const stats = getAssetStats();
  console.log(`🎬 CineVault Server running at http://localhost:${config.port}`);
  console.log(`   Locales loaded: ${loadedLocales.join(', ')}`);
  console.log(`   Video clips: ${stats.clipCount} (${stats.uniqueClipSequences.toLocaleString()} ordered 3-clip sequences)`);
  console.log(`   Fonts loaded: ${stats.fontCount} | FFmpeg ready: ${stats.ffmpegReady}`);
});
