import fs from 'node:fs';
import JSZip from 'jszip';
import { config } from '../config.js';
import { generateCoreMovie } from './movieService.js';
import { renderTrailer } from './trailerService.js';

function sanitizeFileName(title, index) {
  const cleaned = String(title || `movie-${index}`)
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
    .replace(/\s+/g, '_')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 80);
  return cleaned || `movie_${index}`;
}

/**
 * Generates a valid ZIP archive containing real `.mp4` trailer files for every
 * movie on the requested Table View page, named using the movie title.
 * Limits rendering concurrency so CPU remains responsive.
 */
export async function buildPageTrailersZip({ seed, locale, page = 1, pageSize = 12 }) {
  const startIndex = (page - 1) * pageSize + 1;
  const movies = [];
  for (let i = 0; i < pageSize; i++) {
    movies.push(generateCoreMovie(seed, locale, startIndex + i));
  }

  const zip = new JSZip();
  const usedNames = new Set();
  const manifestLines = [
    `CineVault Showcase — Trailer Archive`,
    `Seed: ${seed}`,
    `Locale: ${locale}`,
    `Page: ${page} (Items ${startIndex}..${startIndex + pageSize - 1})`,
    `Generated: ${new Date().toISOString()}`,
    '',
  ];

  const concurrency = Math.max(1, Math.min(4, config.exportConcurrency || 2));
  let cursor = 0;
  let successCount = 0;
  let failureCount = 0;

  async function worker() {
    while (cursor < movies.length) {
      const idx = cursor++;
      const movie = movies[idx];
      let baseName = sanitizeFileName(movie.title, movie.index);
      if (usedNames.has(baseName.toLowerCase())) {
        baseName = `${baseName}_${movie.index}`;
      }
      usedNames.add(baseName.toLowerCase());
      const fileName = `${baseName}.mp4`;

      try {
        const videoPath = await renderTrailer(movie._trailerSpec);
        const buffer = await fs.promises.readFile(videoPath);
        zip.file(fileName, buffer);
        successCount++;
        manifestLines.push(`[OK] ${movie.index}. ${movie.title} -> ${fileName} (${Math.round(buffer.length / 1024)} KB)`);
      } catch (err) {
        failureCount++;
        console.error(`[EXPORT ZIP ERROR] movie=${movie.index} "${movie.title}":`, err);
        manifestLines.push(`[FAILED] ${movie.index}. ${movie.title} -> ${err.publicMessage || 'Trailer render failed'}`);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  manifestLines.push('', `Summary: ${successCount} exported, ${failureCount} failed.`);
  zip.file('MANIFEST.txt', manifestLines.join('\n'));

  const zipBuffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'STORE', // MP4s are already compressed; STORE is way faster!
  });

  return {
    buffer: zipBuffer,
    fileName: `cinevault_${locale}_page${page}_seed_${String(seed).slice(0, 12)}.zip`,
    successCount,
    failureCount,
  };
}
