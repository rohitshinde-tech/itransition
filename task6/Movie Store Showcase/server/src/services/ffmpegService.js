import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import ffmpegStaticPath from 'ffmpeg-static';

const REQUIRED_FILTERS = [
  'drawtext',
  'xfade',
  'fade',
  'scale',
  'format',
  'overlay',
  'drawbox',
  'eq',
  'colorbalance',
  'noise',
  'vignette',
  'crop',
  'setsar',
  'hflip',
  'trim',
  'setpts',
  'null',
];

let cachedInfo = null;

function parseFiltersOutput(stdout) {
  const available = new Set();
  for (const line of (stdout || '').split(/\r?\n/)) {
    // FFmpeg -filters lines look like: " TSC drawtext  V->V  ..."
    const match = line.match(/^\s*[.A-Z]{2,3}\s+([a-zA-Z0-9_]+)\s+/);
    if (match) {
      available.add(match[1]);
    }
  }
  return available;
}

function inspectCandidate(binPath, source) {
  if (!binPath) return null;
  if (source !== 'system' && !fs.existsSync(binPath)) return null;

  const verRes = spawnSync(binPath, ['-hide_banner', '-version'], {
    encoding: 'utf-8',
    timeout: 8000,
    windowsHide: true,
  });
  if (verRes.error || verRes.status !== 0) {
    return null;
  }

  const versionLine = (verRes.stdout || '').split(/\r?\n/)[0]?.trim() || 'unknown';
  const filtersRes = spawnSync(binPath, ['-hide_banner', '-filters'], {
    encoding: 'utf-8',
    timeout: 8000,
    windowsHide: true,
  });
  const filterSet = parseFiltersOutput(filtersRes.stdout);

  const filters = {};
  for (const name of REQUIRED_FILTERS) {
    filters[name] = filterSet.has(name);
  }

  let drawtextOptions = {
    text_align: false,
    textfile: false,
    alpha: false,
    line_spacing: false,
  };
  if (filters.drawtext) {
    const dtRes = spawnSync(binPath, ['-hide_banner', '-h', 'filter=drawtext'], {
      encoding: 'utf-8',
      timeout: 8000,
      windowsHide: true,
    });
    const help = dtRes.stdout || '';
    drawtextOptions = {
      text_align: help.includes('text_align'),
      textfile: help.includes('textfile'),
      alpha: help.includes('alpha'),
      line_spacing: help.includes('line_spacing'),
    };
  }

  return {
    path: binPath,
    source,
    version: versionLine,
    filters,
    drawtextOptions,
  };
}

/**
 * Resolves and caches the best available FFmpeg binary & its compiled filter capabilities.
 * Order:
 *   1. FFMPEG_PATH env var (explicit override)
 *   2. System `ffmpeg` on PATH if it supports drawtext while ffmpeg-static does not
 *   3. Bundled `ffmpeg-static` binary
 */
export function getFfmpegInfo(forceRefresh = false) {
  if (cachedInfo && !forceRefresh) return cachedInfo;

  const envPath = process.env.FFMPEG_PATH?.trim();
  let chosen = null;

  if (envPath) {
    chosen = inspectCandidate(envPath, 'env');
    if (!chosen) {
      console.warn(`[FFMPEG] Configured FFMPEG_PATH is not executable: ${envPath}`);
    }
  }

  if (!chosen) {
    const staticInfo = inspectCandidate(ffmpegStaticPath, 'ffmpeg-static');
    const systemInfo = inspectCandidate('ffmpeg', 'system');

    if (staticInfo?.filters.drawtext) {
      chosen = staticInfo;
    } else if (systemInfo?.filters.drawtext) {
      chosen = systemInfo;
    } else {
      chosen = staticInfo || systemInfo;
    }
  }

  if (!chosen) {
    cachedInfo = {
      ready: false,
      path: null,
      source: 'none',
      version: null,
      filters: Object.fromEntries(REQUIRED_FILTERS.map((f) => [f, false])),
      drawtextOptions: { text_align: false, textfile: false, alpha: false, line_spacing: false },
      textRenderer: 'none',
    };
    return cachedInfo;
  }

  const forcedRenderer = (process.env.TEXT_RENDERER || 'auto').toLowerCase();
  let textRenderer = chosen.filters.drawtext ? 'drawtext' : 'svg-overlay';
  if (forcedRenderer === 'overlay' || forcedRenderer === 'svg-overlay') {
    textRenderer = 'svg-overlay';
  } else if (forcedRenderer === 'drawtext' && chosen.filters.drawtext) {
    textRenderer = 'drawtext';
  }

  cachedInfo = {
    ready: true,
    ...chosen,
    textRenderer,
  };
  return cachedInfo;
}

export function getFfmpegStatus() {
  const info = getFfmpegInfo();
  return {
    ready: info.ready,
    source: info.source,
    binaryName: info.path ? path.basename(info.path) : null,
    version: info.version,
    textRenderer: info.textRenderer,
    filters: {
      drawtext: info.filters.drawtext,
      xfade: info.filters.xfade,
      fade: info.filters.fade,
      scale: info.filters.scale,
      format: info.filters.format,
      overlay: info.filters.overlay,
      drawbox: info.filters.drawbox,
      eq: info.filters.eq,
      colorbalance: info.filters.colorbalance,
      noise: info.filters.noise,
      vignette: info.filters.vignette,
    },
    drawtextOptions: info.drawtextOptions,
  };
}

/**
 * Escapes a filesystem path for use inside single-quoted FFmpeg filter options
 * (such as `fontfile='...'` and `textfile='...'`).
 * Handles Windows drive colons, backslashes, spaces, and embedded single quotes cleanly.
 */
export function escapeFilterPath(filePath) {
  return path
    .resolve(filePath)
    .replace(/\\/g, '/')
    .replace(/'/g, "'\\''")
    .replace(/:/g, '\\:');
}

/**
 * Executes FFmpeg safely using child_process.spawn() with an argument array (no shell).
 * Logs full diagnostic context on the server on failure while attaching a sanitized
 * public message for HTTP responses.
 */
export function runFfmpeg(args, { timeoutMs = 45000, filterGraph = '', label = 'ffmpeg-job' } = {}) {
  const info = getFfmpegInfo();
  if (!info.ready || !info.path) {
    const err = new Error('FFmpeg binary is not available on the server.');
    err.publicMessage = 'Video encoder is unavailable on the server.';
    err.status = 503;
    return Promise.reject(err);
  }

  return new Promise((resolve, reject) => {
    const proc = spawn(info.path, args, {
      windowsHide: true,
      shell: false,
    });

    let stderr = '';
    const maxStderr = 16000;
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      console.error(`[FFMPEG TIMEOUT] job=${label} bin=${info.path} timeoutMs=${timeoutMs}`);
      if (filterGraph) {
        console.error(`[FFMPEG TIMEOUT FILTER GRAPH] ${filterGraph}`);
      }
      const err = new Error(`FFmpeg timed out after ${timeoutMs}ms`);
      err.publicMessage = 'Trailer rendering timed out. Please try again.';
      err.status = 504;
      reject(err);
    }, timeoutMs);

    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      if (stderr.length > maxStderr) {
        stderr = stderr.slice(-maxStderr);
      }
    });

    proc.on('error', (spawnErr) => {
      clearTimeout(timer);
      console.error(`[FFMPEG SPAWN ERROR] job=${label} bin=${info.path}`, spawnErr);
      const err = new Error(`Failed to start FFmpeg: ${spawnErr.message}`);
      err.publicMessage = 'Unable to start video encoder on the server.';
      err.status = 500;
      reject(err);
    });

    proc.on('close', (code, signal) => {
      clearTimeout(timer);
      if (code === 0) {
        resolve({ stderr });
        return;
      }

      console.error(
        [
          `[FFMPEG ERROR] job=${label} exitCode=${code} signal=${signal || 'none'}`,
          `  binary: ${info.path} (${info.source})`,
          `  version: ${info.version}`,
          `  textRenderer: ${info.textRenderer}`,
          `  args: ${JSON.stringify(args)}`,
          filterGraph ? `  filterGraph:\n${filterGraph}` : '',
          `  stderr:\n${stderr.slice(-3000)}`,
        ]
          .filter(Boolean)
          .join('\n')
      );

      const err = new Error(`FFmpeg exited with code ${code} (${label})`);
      err.exitCode = code;
      err.publicMessage = 'Unable to render trailer video right now. Please retry.';
      err.status = 500;
      reject(err);
    });
  });
}
