import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import ffmpegPath from 'ffmpeg-static';
import { config } from '../config.js';
import { createRng, pickOne } from './seedService.js';
import { synthesizeTrailerAudio } from './audioService.js';

const inFlightTrailers = new Map();
const inFlightPosters = new Map();

let clipCatalogCache = null;
let fontCatalogCache = null;

function ensureDirs() {
  for (const dir of [config.clipsDir, config.fontsDir, config.trailerCacheDir, config.posterCacheDir, config.tempDir]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

/**
 * Escapes a filesystem path for use inside FFmpeg filter arguments (Windows-safe).
 */
function escapeFilterPath(filePath) {
  return path.resolve(filePath).replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

/**
 * Discovers all available `.mp4` / `.mov` / `.webm` clips in `server/assets/clips/`
 * and merges optional tag metadata from `manifest.json`.
 */
export function getClipCatalog(forceReload = false) {
  if (clipCatalogCache && !forceReload) return clipCatalogCache;
  ensureDirs();

  let manifest = [];
  const manifestPath = path.join(config.clipsDir, 'manifest.json');
  if (fs.existsSync(manifestPath)) {
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    } catch {
      manifest = [];
    }
  }
  const metaByFile = new Map(manifest.map((item) => [item.file, item]));

  const files = fs
    .readdirSync(config.clipsDir)
    .filter((f) => /\.(mp4|mov|mkv|webm)$/i.test(f))
    .sort();

  clipCatalogCache = files.map((file) => {
    const meta = metaByFile.get(file) || {};
    return {
      file,
      fullPath: path.join(config.clipsDir, file),
      label: meta.label || path.basename(file, path.extname(file)),
      duration: Number(meta.duration || 8),
      tags: Array.isArray(meta.tags) ? meta.tags : ['general'],
      source: meta.source || 'local',
    };
  });

  return clipCatalogCache;
}

/**
 * Discovers bundled cinematic TTF fonts in `server/assets/fonts/`.
 */
export function getFontCatalog(forceReload = false) {
  if (fontCatalogCache && !forceReload) return fontCatalogCache;
  ensureDirs();

  const files = fs
    .readdirSync(config.fontsDir)
    .filter((f) => /\.ttf$/i.test(f))
    .sort();

  fontCatalogCache = files.map((file) => ({
    file,
    fullPath: path.join(config.fontsDir, file),
    // Impact has limited Cyrillic glyphs on some Windows builds; mark safe set
    cyrillicSafe: !/impact/i.test(file),
  }));

  return fontCatalogCache;
}

export function getAssetStats() {
  const clips = getClipCatalog();
  const fonts = getFontCatalog();
  const n = clips.length;
  const clipPermutations = n >= 3 ? n * (n - 1) * (n - 2) : n;
  const gradeCount = 10;
  const transitionCombos = 8 * 8;
  const animationCount = 4;
  return {
    clipCount: n,
    fontCount: fonts.length,
    ffmpegReady: Boolean(ffmpegPath && fs.existsSync(ffmpegPath)),
    ffmpegPath: ffmpegPath ? path.basename(ffmpegPath) : null,
    uniqueClipSequences: clipPermutations,
    estimatedCombinations: clipPermutations * gradeCount * transitionCombos * animationCount * 6,
    clips: clips.slice(0, 40).map((c) => ({ file: c.file, label: c.label, tags: c.tags, duration: c.duration })),
  };
}

/**
 * Deterministically picks 3 distinct clips preferentially matching the movie's genre tags.
 */
function selectClipsForSpec(spec) {
  const catalog = getClipCatalog();
  if (catalog.length === 0) {
    throw new Error(
      'No video clips found in server/assets/clips/. Run "npm run setup:media" to fetch cinematic footage clips.'
    );
  }

  const rng = createRng('clip-select', spec.key);
  const desiredTags = new Set(spec.genreTags || []);
  const matched = catalog.filter((clip) => clip.tags.some((t) => desiredTags.has(t)));
  const pool = matched.length >= 6 ? matched : catalog;

  const chosen = [];
  const used = new Set();

  // Pick 2 genre-matched clips + 1 wider-catalog clip for extra variety
  const sources = [pool, pool, catalog];
  for (let i = 0; i < 3; i++) {
    const candidates = sources[i].filter((c) => !used.has(c.file));
    const fallback = catalog.filter((c) => !used.has(c.file));
    const pickPool = candidates.length > 0 ? candidates : fallback.length > 0 ? fallback : catalog;
    const clip = pickOne(rng, pickPool);
    chosen.push(clip);
    used.add(clip.file);
  }
  return chosen;
}

function selectFontForSpec(spec) {
  const fonts = getFontCatalog();
  if (fonts.length === 0) {
    // Fallback to Windows system font if bundled fonts haven't been copied yet
    const winArial = 'C:/Windows/Fonts/arialbd.ttf';
    if (fs.existsSync(winArial)) {
      return { file: 'arialbd.ttf', fullPath: winArial, cyrillicSafe: true };
    }
    throw new Error('No fonts found in server/assets/fonts/. Run "npm run setup:media".');
  }
  const pool = spec.isCyrillic ? fonts.filter((f) => f.cyrillicSafe) : fonts;
  const activePool = pool.length > 0 ? pool : fonts;
  return activePool[spec.fontChoiceIndex % activePool.length];
}

function runFfmpeg(args, timeoutMs = 45000) {
  return new Promise((resolve, reject) => {
    if (!ffmpegPath) {
      return reject(new Error('ffmpeg-static binary is not available'));
    }

    const proc = spawn(ffmpegPath, args, { windowsHide: true });
    let stderr = '';
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      reject(new Error(`FFmpeg timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      if (stderr.length > 6000) {
        stderr = stderr.slice(-6000);
      }
    });

    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });

    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`FFmpeg exited with code ${code}: ${stderr.slice(-900)}`));
      }
    });
  });
}

function pruneCacheDir(dirPath, maxFiles) {
  try {
    const entries = fs
      .readdirSync(dirPath)
      .filter((f) => /\.(mp4|jpg)$/i.test(f))
      .map((name) => {
        const full = path.join(dirPath, name);
        return { full, mtime: fs.statSync(full).mtimeMs };
      });
    if (entries.length <= maxFiles) return;
    entries.sort((a, b) => a.mtime - b.mtime);
    const toRemove = entries.length - maxFiles;
    for (let i = 0; i < toRemove; i++) {
      fs.unlinkSync(entries[i].full);
    }
  } catch {
    // Non-critical cache maintenance error
  }
}

function writeTempText(tempDir, prefix, content) {
  const filePath = path.join(tempDir, `${prefix}.txt`);
  fs.writeFileSync(filePath, content, 'utf-8');
  return filePath;
}

function wrapTitle(title, maxChars = 22) {
  if (title.length <= maxChars) return title;
  const words = title.split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    if ((current + ' ' + word).trim().length > maxChars && current) {
      lines.push(current.trim());
      current = word;
    } else {
      current = (current + ' ' + word).trim();
    }
  }
  if (current) lines.push(current.trim());
  return lines.slice(0, 3).join('\n');
}

function buildMotionFilter(motion, w, h, fps, segDur) {
  // Subtle dynamic scale + animated crop gives real cinematic camera motion
  // without slow frame-by-frame zoompan overhead.
  const oversizeW = Math.round(w * 1.16);
  const oversizeH = Math.round(h * 1.16);
  const maxX = Math.max(0, oversizeW - w);
  const maxY = Math.max(0, oversizeH - h);
  const d = segDur.toFixed(2);

  let xExpr = `${Math.round(maxX / 2)}`;
  let yExpr = `${Math.round(maxY / 2)}`;

  if (motion === 'pan-left') {
    xExpr = `${maxX}*(1-min(1\\,t/${d}))`;
  } else if (motion === 'pan-right') {
    xExpr = `${maxX}*min(1\\,t/${d})`;
  } else if (motion === 'zoom-in') {
    yExpr = `${maxY}*min(1\\,t/${d})`;
    xExpr = `${Math.round(maxX / 2)}*(1+0.3*sin(t))`;
  } else {
    yExpr = `${maxY}*(1-min(1\\,t/${d}))`;
  }

  return `scale=${oversizeW}:${oversizeH}:force_original_aspect_ratio=increase,crop=${w}:${h}:x='${xExpr}':y='${yExpr}',setsar=1,fps=${fps}`;
}

export function getTrailerCachePath(spec) {
  return path.join(config.trailerCacheDir, `${spec.key}.mp4`);
}

export function getPosterCachePath(spec) {
  return path.join(config.posterCacheDir, `${spec.key}.jpg`);
}

export function isTrailerCached(spec) {
  const p = getTrailerCachePath(spec);
  return fs.existsSync(p) && fs.statSync(p).size > 10000;
}

/**
 * Generates and caches a real JPEG freeze-frame poster with color-graded footage
 * and the exact localized movie title, tagline, and genre rendered on top.
 */
export async function renderPoster(spec) {
  ensureDirs();
  const outPath = getPosterCachePath(spec);
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 2000) {
    return outPath;
  }
  if (inFlightPosters.has(spec.key)) {
    return inFlightPosters.get(spec.key);
  }

  const job = (async () => {
    const jobTemp = path.join(config.tempDir, `poster-${spec.key}-${Date.now()}`);
    fs.mkdirSync(jobTemp, { recursive: true });
    try {
      const clips = selectClipsForSpec(spec);
      const primary = clips[0];
      const font = selectFontForSpec(spec);
      const w = config.trailerWidth;
      const h = config.trailerHeight;
      const trimStart = Math.max(0.2, Math.min(Math.max(0.2, primary.duration - 1.2), primary.duration * spec.clipTrimFactors[0] * 0.7));

      const tagFile = writeTempText(jobTemp, 'tag', spec.tagline.toUpperCase());
      const metaFile = writeTempText(jobTemp, 'meta', `${spec.genre.toUpperCase()}  •  ${spec.year}`);
      const fontEsc = escapeFilterPath(font.fullPath);

      const barH = Math.round(h * 0.085);
      const wrappedTitle = wrapTitle(spec.title.toUpperCase(), 20);
      const lineCount = wrappedTitle.split('\n').length;
      const titleFile = writeTempText(jobTemp, 'title', wrappedTitle);
      const titleSize = spec.title.length > 24 ? 30 : spec.title.length > 16 ? 36 : 42;
      const tagY = lineCount >= 2 ? 'h*0.26' : 'h*0.33';

      const vf = [
        `scale=${w}:${h}:force_original_aspect_ratio=increase`,
        `crop=${w}:${h}`,
        spec.clipFlips[0] ? 'hflip' : 'null',
        `eq=${spec.colorGrade.eq}`,
        `colorbalance=${spec.colorGrade.cb}`,
        'vignette=PI/4',
        `drawbox=x=0:y=0:w=iw:h=ih:color=black@0.28:t=fill`,
        `drawbox=x=0:y=0:w=iw:h=${barH}:color=black@0.92:t=fill`,
        `drawbox=x=0:y=ih-${barH}:w=iw:h=${barH}:color=black@0.92:t=fill`,
        `drawtext=fontfile='${fontEsc}':textfile='${escapeFilterPath(tagFile)}':fontsize=13:fontcolor=0xFBBF24:x=(w-text_w)/2:y=${tagY}:shadowcolor=black@0.9:shadowx=2:shadowy=2`,
        `drawtext=fontfile='${fontEsc}':textfile='${escapeFilterPath(titleFile)}':text_align=C:fontsize=${titleSize}:fontcolor=white:line_spacing=8:x=(w-text_w)/2:y=(h-text_h)/2:shadowcolor=black@0.92:shadowx=3:shadowy=3`,
        `drawtext=fontfile='${fontEsc}':textfile='${escapeFilterPath(metaFile)}':fontsize=12:fontcolor=0xE2E8F0@0.92:x=(w-text_w)/2:y=h-${barH}-24:shadowcolor=black@0.9:shadowx=1:shadowy=1`,
      ].join(',');

      const tmpOut = path.join(jobTemp, 'poster.jpg');
      await runFfmpeg([
        '-y',
        '-ss', trimStart.toFixed(2),
        '-i', primary.fullPath,
        '-frames:v', '1',
        '-vf', vf,
        '-q:v', '3',
        tmpOut,
      ], 20000);

      fs.renameSync(tmpOut, outPath);
      pruneCacheDir(config.posterCacheDir, config.maxCacheFiles * 2);
      return outPath;
    } finally {
      inFlightPosters.delete(spec.key);
      fs.rmSync(jobTemp, { recursive: true, force: true });
    }
  })();

  inFlightPosters.set(spec.key, job);
  return job;
}

/**
 * Generates and caches a full cinematic MP4 trailer (~7–8 seconds, H.264 + AAC):
 * - 3 distinct real video clips selected deterministically by genre & seed
 * - Random playback speed, trim offset, horizontal flip, and camera motion
 * - Hollywood color grading + vignette + subtle film grain + 2.39:1 letterbox bars
 * - Two FFmpeg `xfade` transitions
 * - Animated typography: tagline bumper, director/cast card, and movie title drop
 * - Deterministically synthesized stereo soundtrack with brass BRAAAM & cut SFX
 */
export async function renderTrailer(spec) {
  ensureDirs();
  const outPath = getTrailerCachePath(spec);
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 10000) {
    return outPath;
  }
  if (inFlightTrailers.has(spec.key)) {
    return inFlightTrailers.get(spec.key);
  }

  const job = (async () => {
    const jobTemp = path.join(config.tempDir, `tr-${spec.key}-${Date.now()}`);
    fs.mkdirSync(jobTemp, { recursive: true });
    try {
      const clips = selectClipsForSpec(spec);
      const font = selectFontForSpec(spec);
      const w = config.trailerWidth;
      const h = config.trailerHeight;
      const fps = config.trailerFps;
      const [d0, d1, d2] = spec.segmentDurations;
      const td = spec.transitionDuration;
      const totalDur = Number((d0 + d1 + d2 - td * 2).toFixed(2));
      const offset1 = Number((d0 - td).toFixed(2));
      const offset2 = Number((d0 + d1 - td * 2).toFixed(2));

      // Generate synchronized cinematic stereo audio track
      const wavPath = path.join(jobTemp, 'soundtrack.wav');
      synthesizeTrailerAudio(wavPath, spec.audioSpec, totalDur, [offset1, offset2], spec.key);

      // Prepare UTF-8 text files for FFmpeg drawtext (supports Cyrillic, umlauts, accents, punctuation)
      const tagFile = writeTempText(jobTemp, 'tag', spec.tagline.toUpperCase());
      const directorFile = writeTempText(jobTemp, 'director', spec.directorText.toUpperCase());
      const castFile = writeTempText(jobTemp, 'cast', spec.starringText.toUpperCase());
      const titleFile = writeTempText(jobTemp, 'title', wrapTitle(spec.title.toUpperCase(), 20));
      const metaFile = writeTempText(jobTemp, 'meta', `${spec.genre.toUpperCase()}  •  ${spec.year}`);
      const fontEsc = escapeFilterPath(font.fullPath);

      const segInputs = [];
      const segFilters = [];

      for (let i = 0; i < 3; i++) {
        const clip = clips[i];
        const segDur = spec.segmentDurations[i];
        const speed = spec.clipSpeeds[i];
        const requiredSource = segDur * speed + 0.5;
        const maxStart = Math.max(0, clip.duration - requiredSource);
        const start = Number((maxStart * spec.clipTrimFactors[i]).toFixed(2));

        // Loop input gently if a source clip is shorter than needed
        segInputs.push('-stream_loop', '-1', '-ss', String(start), '-t', (requiredSource + 0.4).toFixed(2), '-i', clip.fullPath);

        const motion = buildMotionFilter(spec.clipMotions[i], w, h, fps, segDur);
        segFilters.push(
          `[${i}:v]setpts=(PTS-STARTPTS)/${speed},${motion},${spec.clipFlips[i] ? 'hflip,' : ''}trim=duration=${segDur},setpts=PTS-STARTPTS,format=yuv420p[v${i}]`
        );
      }

      // Compute typography timings anchored to the actual clip cuts
      const tagStart = 0.25;
      const tagEnd = Math.max(1.6, offset1 + 0.15);
      const castStart = offset1 + 0.25;
      const castEnd = Math.max(castStart + 1.4, offset2 + 0.1);
      const titleStart = offset2 + 0.2;
      const titleEnd = totalDur - 0.1;

      const barH = Math.round(h * 0.088);
      const titleSize = spec.title.length > 26 ? 28 : spec.title.length > 18 ? 34 : 40;

      // Subtle animated alpha expression for smooth cinema fade-in / fade-out
      const fadeAlpha = (s, e, fi = 0.35, fo = 0.35) =>
        `if(lt(t\\,${s.toFixed(2)})\\,0\\,if(lt(t\\,${(s + fi).toFixed(2)})\\,(t-${s.toFixed(2)})/${fi}\\,if(lt(t\\,${(e - fo).toFixed(2)})\\,1\\,if(lt(t\\,${e.toFixed(2)})\\,(${e.toFixed(2)}-t)/${fo}\\,0))))`;

      const yTitleExpr =
        spec.titleAnimation.id === 'fade-rise'
          ? `(h-text_h)/2+16*max(0\\,1-(t-${titleStart.toFixed(2)})/0.7)`
          : spec.titleAnimation.id === 'slam-center'
          ? `(h-text_h)/2-10*max(0\\,1-(t-${titleStart.toFixed(2)})/0.25)`
          : `(h-text_h)/2`;

      const xTitleExpr =
        spec.titleAnimation.id === 'drift-left'
          ? `(w-text_w)/2+26*max(0\\,1-(t-${titleStart.toFixed(2)})/1.2)`
          : `(w-text_w)/2`;

      const filterComplex = [
        ...segFilters,
        `[v0][v1]xfade=transition=${spec.transitions[0]}:duration=${td}:offset=${offset1}[vx1]`,
        `[vx1][v2]xfade=transition=${spec.transitions[1]}:duration=${td}:offset=${offset2}[vxf]`,
        `[vxf]` +
          [
            `eq=${spec.colorGrade.eq}`,
            `colorbalance=${spec.colorGrade.cb}`,
            `noise=alls=7:allf=t`,
            `vignette=PI/4`,
            // Subtle dark scrim during final title drop for maximum theatrical legibility
            `drawbox=x=0:y=0:w=iw:h=ih:color=black@0.42:t=fill:enable='gte(t,${(titleStart - 0.1).toFixed(2)})'`,
            // Cinemascope 2.39:1 letterbox bars
            `drawbox=x=0:y=0:w=iw:h=${barH}:color=black:t=fill`,
            `drawbox=x=0:y=ih-${barH}:w=iw:h=${barH}:color=black:t=fill`,
            // Beat 1: Tagline bumper ("THIS FALL", localized!)
            `drawtext=fontfile='${fontEsc}':textfile='${escapeFilterPath(tagFile)}':fontsize=20:fontcolor=0xFBBF24:x=(w-text_w)/2:y=(h-text_h)/2:alpha='${fadeAlpha(tagStart, tagEnd)}':shadowcolor=black@0.9:shadowx=2:shadowy=2`,
            // Beat 2: Director & starring cast cards
            `drawtext=fontfile='${fontEsc}':textfile='${escapeFilterPath(directorFile)}':fontsize=15:fontcolor=0xE2E8F0:x=(w-text_w)/2:y=(h*0.42):alpha='${fadeAlpha(castStart, castEnd)}':shadowcolor=black@0.9:shadowx=2:shadowy=2`,
            `drawtext=fontfile='${fontEsc}':textfile='${escapeFilterPath(castFile)}':fontsize=17:fontcolor=white:x=(w-text_w)/2:y=(h*0.54):alpha='${fadeAlpha(castStart + 0.18, castEnd)}':shadowcolor=black@0.9:shadowx=2:shadowy=2`,
            // Beat 3: Hero Movie Title reveal + Genre/Year footer
            `drawtext=fontfile='${fontEsc}':textfile='${escapeFilterPath(titleFile)}':text_align=C:fontsize=${titleSize}:fontcolor=white:line_spacing=8:x='${xTitleExpr}':y='${yTitleExpr}':alpha='${fadeAlpha(titleStart, titleEnd, 0.3, 0.5)}':shadowcolor=black@0.95:shadowx=3:shadowy=3`,
            `drawtext=fontfile='${fontEsc}':textfile='${escapeFilterPath(metaFile)}':fontsize=13:fontcolor=0xFBBF24:x=(w-text_w)/2:y=h-${barH}-26:alpha='${fadeAlpha(titleStart + 0.3, titleEnd, 0.3, 0.45)}':shadowcolor=black@0.9:shadowx=2:shadowy=2`,
            // Global theatrical fade-in and fade-out
            `fade=t=in:st=0:d=0.35`,
            `fade=t=out:st=${(totalDur - 0.55).toFixed(2)}:d=0.55`,
          ].join(',') +
          `[vout]`,
      ].join(';');

      const tmpOut = path.join(jobTemp, 'trailer.mp4');
      await runFfmpeg([
        '-y',
        ...segInputs,
        '-i', wavPath,
        '-filter_complex', filterComplex,
        '-map', '[vout]',
        '-map', '3:a',
        '-c:v', 'libx264',
        '-preset', 'ultrafast',
        '-crf', '26',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac',
        '-b:a', '128k',
        '-shortest',
        '-movflags', '+faststart',
        '-t', String(totalDur),
        tmpOut,
      ], 60000);

      fs.renameSync(tmpOut, outPath);
      pruneCacheDir(config.trailerCacheDir, config.maxCacheFiles);
      return outPath;
    } finally {
      inFlightTrailers.delete(spec.key);
      fs.rmSync(jobTemp, { recursive: true, force: true });
    }
  })();

  inFlightTrailers.set(spec.key, job);
  return job;
}
