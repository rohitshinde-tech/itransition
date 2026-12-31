import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { createRng, pickOne } from './seedService.js';
import { synthesizeTrailerAudio } from './audioService.js';
import {
  escapeFilterPath,
  getFfmpegInfo,
  getFfmpegStatus,
  runFfmpeg,
} from './ffmpegService.js';
import {
  renderCreditsOverlayPng,
  renderPosterOverlayPng,
  renderTaglineOverlayPng,
  renderTitleOverlayPng,
} from './textOverlayService.js';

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
    // Impact has limited Cyrillic glyphs on some builds; mark safe set
    cyrillicSafe: !/impact/i.test(file),
  }));

  return fontCatalogCache;
}

export function getAssetStats() {
  const clips = getClipCatalog();
  const fonts = getFontCatalog();
  const ffmpeg = getFfmpegStatus();
  const n = clips.length;
  const clipPermutations = n >= 3 ? n * (n - 1) * (n - 2) : n;
  const gradeCount = 10;
  const transitionCombos = 8 * 8;
  const animationCount = 4;
  return {
    clipCount: n,
    fontCount: fonts.length,
    ffmpegReady: ffmpeg.ready,
    ffmpegPath: ffmpeg.binaryName,
    ffmpeg,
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
    const err = new Error(
      'No video clips found in server/assets/clips/. Run "npm run setup:media" to fetch cinematic footage clips.'
    );
    err.publicMessage = 'Video assets are not available on the server.';
    err.status = 503;
    throw err;
  }

  const rng = createRng('clip-select', spec.key);
  const desiredTags = new Set(spec.genreTags || []);
  const matched = catalog.filter((clip) => clip.tags.some((t) => desiredTags.has(t)));
  const pool = matched.length >= 6 ? matched : catalog;

  const chosen = [];
  const used = new Set();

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
    // Windows dev fallback only if bundled assets haven't been copied yet
    const winArial = 'C:/Windows/Fonts/arialbd.ttf';
    if (fs.existsSync(winArial)) {
      return { file: 'arialbd.ttf', fullPath: winArial, cyrillicSafe: true };
    }
    const err = new Error('No fonts found in server/assets/fonts/.');
    err.publicMessage = 'Typography assets are not available on the server.';
    err.status = 503;
    throw err;
  }
  const pool = spec.isCyrillic ? fonts.filter((f) => f.cyrillicSafe) : fonts;
  const activePool = pool.length > 0 ? pool : fonts;
  return activePool[spec.fontChoiceIndex % activePool.length];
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

function writeTempFile(tempDir, name, content) {
  const filePath = path.join(tempDir, name);
  fs.writeFileSync(filePath, content, 'utf-8');
  return filePath;
}

function wrapTitleLines(title, maxChars = 20) {
  if (title.length <= maxChars) return [title];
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
  return lines.slice(0, 3);
}

/**
 * Builds camera motion filter using clean single-quoted expressions
 * (no redundant backslash-comma escaping inside single quotes).
 */
function buildMotionFilter(motion, w, h, fps, segDur) {
  const oversizeW = Math.round(w * 1.16);
  const oversizeH = Math.round(h * 1.16);
  const maxX = Math.max(0, oversizeW - w);
  const maxY = Math.max(0, oversizeH - h);
  const d = segDur.toFixed(2);

  let xExpr = `${Math.round(maxX / 2)}`;
  let yExpr = `${Math.round(maxY / 2)}`;

  if (motion === 'pan-left') {
    xExpr = `${maxX}*(1-min(1,t/${d}))`;
  } else if (motion === 'pan-right') {
    xExpr = `${maxX}*min(1,t/${d})`;
  } else if (motion === 'zoom-in') {
    yExpr = `${maxY}*min(1,t/${d})`;
    xExpr = `${Math.round(maxX / 2)}*(1+0.3*sin(t))`;
  } else {
    yExpr = `${maxY}*(1-min(1,t/${d}))`;
  }

  return `scale=${oversizeW}:${oversizeH}:force_original_aspect_ratio=increase,crop=${w}:${h}:x='${xExpr}':y='${yExpr}',setsar=1,fps=${fps}`;
}

function buildVisualGradeFilters(spec, filters, { includeNoise = false, includeScrimAt = null } = {}) {
  const chain = [];
  if (filters.eq) chain.push(`eq=${spec.colorGrade.eq}`);
  if (filters.colorbalance) chain.push(`colorbalance=${spec.colorGrade.cb}`);
  if (includeNoise && filters.noise) chain.push('noise=alls=7:allf=t');
  if (filters.vignette) chain.push('vignette=PI/4');
  if (includeScrimAt !== null && filters.drawbox) {
    chain.push(`drawbox=x=0:y=0:w=iw:h=ih:color=black@0.42:t=fill:enable='gte(t,${includeScrimAt.toFixed(2)})'`);
  }
  return chain;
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
 * Supports both native `drawtext` and `@resvg/resvg-js` PNG `overlay` fallback.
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
      const info = getFfmpegInfo();
      const clips = selectClipsForSpec(spec);
      const primary = clips[0];
      const font = selectFontForSpec(spec);
      const w = config.trailerWidth;
      const h = config.trailerHeight;
      const barH = Math.round(h * 0.085);
      const trimStart = Math.max(
        0.2,
        Math.min(Math.max(0.2, primary.duration - 1.2), primary.duration * spec.clipTrimFactors[0] * 0.7)
      );

      const titleLines = wrapTitleLines(spec.title.toUpperCase(), 20);
      const titleSize = spec.title.length > 24 ? 30 : spec.title.length > 16 ? 36 : 42;
      const metaText = `${spec.genre.toUpperCase()}  •  ${spec.year}`;
      const taglineText = spec.tagline.toUpperCase();

      const baseChain = [
        `scale=${w}:${h}:force_original_aspect_ratio=increase`,
        `crop=${w}:${h}`,
        ...(spec.clipFlips[0] && info.filters.hflip ? ['hflip'] : []),
        ...buildVisualGradeFilters(spec, info.filters),
        ...(info.filters.drawbox
          ? [
              'drawbox=x=0:y=0:w=iw:h=ih:color=black@0.28:t=fill',
              `drawbox=x=0:y=0:w=iw:h=${barH}:color=black@0.92:t=fill`,
              `drawbox=x=0:y=ih-${barH}:w=iw:h=${barH}:color=black@0.92:t=fill`,
            ]
          : []),
      ];

      const tmpOut = path.join(jobTemp, 'poster.jpg');
      let args;
      let filterGraph;

      if (info.textRenderer === 'drawtext' && info.filters.drawtext) {
        const tagFile = writeTempFile(jobTemp, 'tag.txt', taglineText);
        const titleFile = writeTempFile(jobTemp, 'title.txt', titleLines.join('\n'));
        const metaFile = writeTempFile(jobTemp, 'meta.txt', metaText);
        const fontEsc = escapeFilterPath(font.fullPath);
        const tagY = titleLines.length >= 2 ? 'h*0.26' : 'h*0.33';
        const alignOpt = info.drawtextOptions.text_align ? ':text_align=C' : '';

        filterGraph = [
          `[0:v]${baseChain.join(',')}`,
          `drawtext=fontfile='${fontEsc}':textfile='${escapeFilterPath(tagFile)}':fontsize=13:fontcolor=0xFBBF24:x=(w-text_w)/2:y=${tagY}:shadowcolor=black@0.9:shadowx=2:shadowy=2`,
          `drawtext=fontfile='${fontEsc}':textfile='${escapeFilterPath(titleFile)}'${alignOpt}:fontsize=${titleSize}:fontcolor=white:line_spacing=8:x=(w-text_w)/2:y=(h-text_h)/2:shadowcolor=black@0.92:shadowx=3:shadowy=3`,
          `drawtext=fontfile='${fontEsc}':textfile='${escapeFilterPath(metaFile)}':fontsize=12:fontcolor=0xE2E8F0@0.92:x=(w-text_w)/2:y=h-${barH}-24:shadowcolor=black@0.9:shadowx=1:shadowy=1[vout]`,
        ].join(',');

        const scriptPath = writeTempFile(jobTemp, 'poster.ffscript', filterGraph);
        args = [
          '-y',
          '-ss', trimStart.toFixed(2),
          '-i', primary.fullPath,
          '-filter_complex_script', scriptPath,
          '-map', '[vout]',
          '-frames:v', '1',
          '-q:v', '3',
          tmpOut,
        ];
      } else {
        const overlayPng = path.join(jobTemp, 'poster-overlay.png');
        renderPosterOverlayPng({
          outputPath: overlayPng,
          width: w,
          height: h,
          barHeight: barH,
          fontPath: font.fullPath,
          tagline: taglineText,
          titleLines,
          titleSize,
          metaText,
        });

        filterGraph = `[0:v]${baseChain.join(',')}[vbase];[vbase][1:v]overlay=0:0:format=auto[vout]`;
        const scriptPath = writeTempFile(jobTemp, 'poster.ffscript', filterGraph);
        args = [
          '-y',
          '-ss', trimStart.toFixed(2),
          '-i', primary.fullPath,
          '-i', overlayPng,
          '-filter_complex_script', scriptPath,
          '-map', '[vout]',
          '-frames:v', '1',
          '-q:v', '3',
          tmpOut,
        ];
      }

      await runFfmpeg(args, {
        timeoutMs: 25000,
        filterGraph,
        label: `poster:${spec.key}`,
      });

      if (!fs.existsSync(tmpOut) || fs.statSync(tmpOut).size < 1000) {
        throw new Error('Generated poster file is empty or invalid');
      }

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
 * Generates and caches a full cinematic MP4 trailer (~7–8 seconds, H.264 + AAC stereo):
 * - 3 distinct real clips selected deterministically by genre & seed
 * - Variable playback speed, trim offset, horizontal flip, and camera motion
 * - Hollywood color grading, subtle film grain, vignette, and 2.39:1 letterbox bars
 * - Two FFmpeg transitions (`xfade`, with safe concat fallback if unavailable)
 * - Animated tagline bumper, director/cast card, and movie title drop
 *   via either `drawtext` OR `@resvg/resvg-js` PNG `overlay` fallback
 * - Uses `-filter_complex_script` file so filter expressions are never mangled by shell/CLI escaping
 * - Deterministically synthesized stereo soundtrack muxed as AAC stereo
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
      const info = getFfmpegInfo();
      const clips = selectClipsForSpec(spec);
      const font = selectFontForSpec(spec);
      const w = config.trailerWidth;
      const h = config.trailerHeight;
      const fps = config.trailerFps;
      const [d0, d1, d2] = spec.segmentDurations;
      const td = spec.transitionDuration;
      const useXfade = Boolean(info.filters.xfade);
      const totalDur = Number((useXfade ? d0 + d1 + d2 - td * 2 : d0 + d1 + d2).toFixed(2));
      const offset1 = Number((useXfade ? d0 - td : d0).toFixed(2));
      const offset2 = Number((useXfade ? d0 + d1 - td * 2 : d0 + d1).toFixed(2));

      // Generate synchronized cinematic stereo audio track (PCM WAV -> AAC stereo)
      const wavPath = path.join(jobTemp, 'soundtrack.wav');
      synthesizeTrailerAudio(wavPath, spec.audioSpec, totalDur, [offset1, offset2], spec.key);

      const segInputs = [];
      const segFilters = [];

      for (let i = 0; i < 3; i++) {
        const clip = clips[i];
        const segDur = spec.segmentDurations[i];
        const speed = spec.clipSpeeds[i];
        const requiredSource = segDur * speed + 0.5;
        const maxStart = Math.max(0, clip.duration - requiredSource);
        const start = Number((maxStart * spec.clipTrimFactors[i]).toFixed(2));

        segInputs.push(
          '-stream_loop', '-1',
          '-ss', String(start),
          '-t', (requiredSource + 0.4).toFixed(2),
          '-i', clip.fullPath
        );

        const motion = buildMotionFilter(spec.clipMotions[i], w, h, fps, segDur);
        const flipPart = spec.clipFlips[i] && info.filters.hflip ? 'hflip,' : '';
        segFilters.push(
          `[${i}:v]setpts=(PTS-STARTPTS)/${speed},${motion},${flipPart}trim=duration=${segDur},setpts=PTS-STARTPTS,format=yuv420p[v${i}]`
        );
      }

      // Compute typography timings anchored to the clip cuts
      const tagStart = 0.25;
      const tagEnd = Math.max(1.6, offset1 + 0.15);
      const castStart = offset1 + 0.25;
      const castEnd = Math.max(castStart + 1.4, offset2 + 0.1);
      const titleStart = offset2 + 0.2;
      const titleEnd = totalDur - 0.1;

      const barH = Math.round(h * 0.088);
      const titleLines = wrapTitleLines(spec.title.toUpperCase(), 20);
      const titleSize = spec.title.length > 26 ? 28 : spec.title.length > 18 ? 34 : 40;
      const metaText = `${spec.genre.toUpperCase()}  •  ${spec.year}`;
      const taglineText = spec.tagline.toUpperCase();
      const directorText = spec.directorText.toUpperCase();
      const castText = spec.starringText.toUpperCase();

      const mergeChain = useXfade
        ? [
            `[v0][v1]xfade=transition=${spec.transitions[0]}:duration=${td}:offset=${offset1}[vx1]`,
            `[vx1][v2]xfade=transition=${spec.transitions[1]}:duration=${td}:offset=${offset2}[vxf]`,
          ]
        : [`[v0][v1][v2]concat=n=3:v=1:a=0[vxf]`];

      const gradeAndBars = [
        ...buildVisualGradeFilters(spec, info.filters, {
          includeNoise: true,
          includeScrimAt: titleStart - 0.1,
        }),
        ...(info.filters.drawbox
          ? [
              `drawbox=x=0:y=0:w=iw:h=${barH}:color=black:t=fill`,
              `drawbox=x=0:y=ih-${barH}:w=iw:h=${barH}:color=black:t=fill`,
            ]
          : []),
      ];

      const extraInputs = [];
      let filterLines;

      if (info.textRenderer === 'drawtext' && info.filters.drawtext) {
        const tagFile = writeTempFile(jobTemp, 'tag.txt', taglineText);
        const directorFile = writeTempFile(jobTemp, 'director.txt', directorText);
        const castFile = writeTempFile(jobTemp, 'cast.txt', castText);
        const titleFile = writeTempFile(jobTemp, 'title.txt', titleLines.join('\n'));
        const metaFile = writeTempFile(jobTemp, 'meta.txt', metaText);
        const fontEsc = escapeFilterPath(font.fullPath);
        const alignOpt = info.drawtextOptions.text_align ? ':text_align=C' : '';

        // Clean single-quoted expressions: NO backslash escaping before commas inside '...'
        const fadeAlpha = (s, e, fi = 0.35, fo = 0.35) =>
          `if(lt(t,${s.toFixed(2)}),0,if(lt(t,${(s + fi).toFixed(2)}),(t-${s.toFixed(2)})/${fi},if(lt(t,${(e - fo).toFixed(2)}),1,if(lt(t,${e.toFixed(2)}),(${e.toFixed(2)}-t)/${fo},0))))`;

        const yTitleExpr =
          spec.titleAnimation.id === 'fade-rise'
            ? `(h-text_h)/2+16*max(0,1-(t-${titleStart.toFixed(2)})/0.7)`
            : spec.titleAnimation.id === 'slam-center'
            ? `(h-text_h)/2-10*max(0,1-(t-${titleStart.toFixed(2)})/0.25)`
            : `(h-text_h)/2`;

        const xTitleExpr =
          spec.titleAnimation.id === 'drift-left'
            ? `(w-text_w)/2+26*max(0,1-(t-${titleStart.toFixed(2)})/1.2)`
            : `(w-text_w)/2`;

        const textChain = [
          `drawtext=fontfile='${fontEsc}':textfile='${escapeFilterPath(tagFile)}':fontsize=20:fontcolor=0xFBBF24:x=(w-text_w)/2:y=(h-text_h)/2:alpha='${fadeAlpha(tagStart, tagEnd)}':shadowcolor=black@0.9:shadowx=2:shadowy=2`,
          `drawtext=fontfile='${fontEsc}':textfile='${escapeFilterPath(directorFile)}':fontsize=15:fontcolor=0xE2E8F0:x=(w-text_w)/2:y=(h*0.42):alpha='${fadeAlpha(castStart, castEnd)}':shadowcolor=black@0.9:shadowx=2:shadowy=2`,
          `drawtext=fontfile='${fontEsc}':textfile='${escapeFilterPath(castFile)}':fontsize=17:fontcolor=white:x=(w-text_w)/2:y=(h*0.54):alpha='${fadeAlpha(castStart + 0.18, castEnd)}':shadowcolor=black@0.9:shadowx=2:shadowy=2`,
          `drawtext=fontfile='${fontEsc}':textfile='${escapeFilterPath(titleFile)}'${alignOpt}:fontsize=${titleSize}:fontcolor=white:line_spacing=8:x='${xTitleExpr}':y='${yTitleExpr}':alpha='${fadeAlpha(titleStart, titleEnd, 0.3, 0.5)}':shadowcolor=black@0.95:shadowx=3:shadowy=3`,
          `drawtext=fontfile='${fontEsc}':textfile='${escapeFilterPath(metaFile)}':fontsize=13:fontcolor=0xFBBF24:x=(w-text_w)/2:y=h-${barH}-26:alpha='${fadeAlpha(titleStart + 0.3, titleEnd, 0.3, 0.45)}':shadowcolor=black@0.9:shadowx=2:shadowy=2`,
        ];

        const globalFade = info.filters.fade
          ? [`fade=t=in:st=0:d=0.35`, `fade=t=out:st=${(totalDur - 0.55).toFixed(2)}:d=0.55`]
          : [];

        filterLines = [
          ...segFilters,
          ...mergeChain,
          `[vxf]${[...gradeAndBars, ...textChain, ...globalFade].join(',')}[vout]`,
        ];
      } else {
        // Fallback renderer using @resvg/resvg-js transparent PNGs + FFmpeg overlay + fade(alpha=1).
        // Works on stripped Linux FFmpeg binaries that lack libfreetype/drawtext.
        const tagPng = renderTaglineOverlayPng({
          outputPath: path.join(jobTemp, 'ov-tag.png'),
          width: w,
          height: h,
          fontPath: font.fullPath,
          tagline: taglineText,
        });
        const creditsPng = renderCreditsOverlayPng({
          outputPath: path.join(jobTemp, 'ov-credits.png'),
          width: w,
          height: h,
          fontPath: font.fullPath,
          directorText,
          castText,
        });
        const titlePng = renderTitleOverlayPng({
          outputPath: path.join(jobTemp, 'ov-title.png'),
          width: w,
          height: h,
          barHeight: barH,
          fontPath: font.fullPath,
          titleLines,
          titleSize,
          metaText,
        });

        // Input indices: 0,1,2 = clips; 3 = wav audio; 4,5,6 = PNG overlays
        extraInputs.push(
          '-loop', '1', '-t', String(totalDur), '-i', tagPng,
          '-loop', '1', '-t', String(totalDur), '-i', creditsPng,
          '-loop', '1', '-t', String(totalDur), '-i', titlePng
        );

        const ovFade = (idx, label, s, e, fi = 0.35, fo = 0.35) =>
          `[${idx}:v]fps=${fps},format=rgba,fade=t=in:st=${s.toFixed(2)}:d=${fi}:alpha=1,fade=t=out:st=${(e - fo).toFixed(2)}:d=${fo}:alpha=1[${label}]`;

        const titleOvY =
          spec.titleAnimation.id === 'fade-rise'
            ? `16*max(0,1-(t-${titleStart.toFixed(2)})/0.7)`
            : spec.titleAnimation.id === 'slam-center'
            ? `-10*max(0,1-(t-${titleStart.toFixed(2)})/0.25)`
            : '0';

        const titleOvX =
          spec.titleAnimation.id === 'drift-left'
            ? `26*max(0,1-(t-${titleStart.toFixed(2)})/1.2)`
            : '0';

        const globalFade = info.filters.fade
          ? `,fade=t=in:st=0:d=0.35,fade=t=out:st=${(totalDur - 0.55).toFixed(2)}:d=0.55`
          : '';

        filterLines = [
          ...segFilters,
          ...mergeChain,
          `[vxf]${gradeAndBars.join(',')}[vgraded]`,
          ovFade(4, 'otag', tagStart, tagEnd),
          ovFade(5, 'ocred', castStart, castEnd),
          ovFade(6, 'otitle', titleStart, titleEnd, 0.3, 0.5),
          `[vgraded][otag]overlay=x=0:y=0:enable='between(t,${tagStart.toFixed(2)},${tagEnd.toFixed(2)})'[vt1]`,
          `[vt1][ocred]overlay=x=0:y=0:enable='between(t,${castStart.toFixed(2)},${castEnd.toFixed(2)})'[vt2]`,
          `[vt2][otitle]overlay=x='${titleOvX}':y='${titleOvY}':enable='between(t,${titleStart.toFixed(2)},${titleEnd.toFixed(2)})'${globalFade},format=yuv420p[vout]`,
        ];
      }

      const filterGraph = filterLines.join(';\n');
      const scriptPath = writeTempFile(jobTemp, 'trailer.ffscript', filterGraph);
      const tmpOut = path.join(jobTemp, 'trailer.mp4');

      await runFfmpeg(
        [
          '-y',
          ...segInputs,
          '-i', wavPath,
          ...extraInputs,
          '-filter_complex_script', scriptPath,
          '-map', '[vout]',
          '-map', '3:a',
          '-c:v', 'libx264',
          '-preset', 'ultrafast',
          '-crf', '26',
          '-pix_fmt', 'yuv420p',
          '-c:a', 'aac',
          '-ac', '2',
          '-b:a', '128k',
          '-shortest',
          '-movflags', '+faststart',
          '-t', String(totalDur),
          tmpOut,
        ],
        {
          timeoutMs: 90000,
          filterGraph,
          label: `trailer:${spec.key}`,
        }
      );

      if (!fs.existsSync(tmpOut) || fs.statSync(tmpOut).size < 10000) {
        throw new Error('Generated trailer file is empty or invalid');
      }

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
