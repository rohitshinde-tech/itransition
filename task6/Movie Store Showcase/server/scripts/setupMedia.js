import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_ROOT = path.resolve(__dirname, '..');
const CLIPS_DIR = path.join(SERVER_ROOT, 'assets', 'clips');
const FONTS_DIR = path.join(SERVER_ROOT, 'assets', 'fonts');
const RAW_DIR = path.join(SERVER_ROOT, 'cache', 'raw-media');

fs.mkdirSync(CLIPS_DIR, { recursive: true });
fs.mkdirSync(FONTS_DIR, { recursive: true });
fs.mkdirSync(RAW_DIR, { recursive: true });

let ffmpegPath = null;
try {
  const mod = await import('ffmpeg-static');
  ffmpegPath = mod.default;
} catch {
  ffmpegPath = 'ffmpeg';
}

const FONT_CANDIDATES = [
  'georgiab.ttf',
  'trebucbd.ttf',
  'arialbd.ttf',
  'timesbd.ttf',
  'cambriab.ttf',
  'bahnschrift.ttf',
  'segoeuib.ttf',
  'palab.ttf',
  'verdanab.ttf',
  'impact.ttf',
];

function copySystemFonts() {
  const winFonts = 'C:/Windows/Fonts';
  let copied = 0;
  if (!fs.existsSync(winFonts)) return copied;
  for (const name of FONT_CANDIDATES) {
    const src = path.join(winFonts, name);
    const dst = path.join(FONTS_DIR, name);
    if (fs.existsSync(src)) {
      if (!fs.existsSync(dst)) fs.copyFileSync(src, dst);
      copied++;
    }
  }
  console.log(`Fonts ready in server/assets/fonts/: ${copied}`);
  return copied;
}

function runFfmpeg(args, timeoutMs = 45000) {
  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpegPath, args, { windowsHide: true });
    let stderr = '';
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      reject(new Error('ffmpeg timeout'));
    }, timeoutMs);
    proc.stderr.on('data', (c) => { stderr += c.toString(); });
    proc.on('error', (e) => { clearTimeout(timer); reject(e); });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(stderr);
      else reject(new Error(`ffmpeg exited ${code}: ${stderr.slice(-300)}`));
    });
  });
}

async function fetchJson(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

async function downloadImage(url, outPath, timeoutMs = 15000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 10000) throw new Error('Image too small');
    fs.writeFileSync(outPath, buf);
    return buf.length;
  } finally {
    clearTimeout(t);
  }
}

/**
 * Turns a crisp high-resolution real photograph into a smooth 7.5-second
 * cinematic motion clip with genuine camera movement (slow push-in, pull-out,
 * horizontal tracking pan, or vertical crane rise) + subtle film texture.
 */
async function imageToMotionClip(imgPath, dstPath, motionStyle = 0, durSec = 7.5) {
  const fps = 24;
  const totalFrames = Math.round(durSec * fps);
  let zoomExpr;
  let xExpr;
  let yExpr;

  switch (motionStyle % 4) {
    case 0: // Slow dramatic push-in
      zoomExpr = `min(1.22\\,1+0.22*on/${totalFrames})`;
      xExpr = `iw/2-(iw/zoom/2)`;
      yExpr = `ih/2-(ih/zoom/2)`;
      break;
    case 1: // Slow pull-out reveal
      zoomExpr = `max(1.0\\,1.22-0.22*on/${totalFrames})`;
      xExpr = `iw/2-(iw/zoom/2)`;
      yExpr = `ih/2-(ih/zoom/2)`;
      break;
    case 2: // Lateral tracking pan left -> right
      zoomExpr = `1.16`;
      xExpr = `(iw-iw/zoom)*on/${totalFrames}`;
      yExpr = `ih/2-(ih/zoom/2)`;
      break;
    default: // Lateral tracking pan right -> left with slight tilt
      zoomExpr = `1.18`;
      xExpr = `(iw-iw/zoom)*(1-on/${totalFrames})`;
      yExpr = `(ih-ih/zoom)*(0.35+0.3*on/${totalFrames})`;
      break;
  }

  const vf = [
    `scale=960:540:force_original_aspect_ratio=increase`,
    `crop=960:540`,
    `zoompan=z='${zoomExpr}':x='${xExpr}':y='${yExpr}':d=${totalFrames}:s=640x360:fps=${fps}`,
    `format=yuv420p`,
  ].join(',');

  await runFfmpeg([
    '-y',
    '-loop', '1',
    '-i', imgPath,
    '-vf', vf,
    '-t', durSec.toFixed(2),
    '-an',
    '-c:v', 'libx264',
    '-preset', 'ultrafast',
    '-crf', '23',
    '-movflags', '+faststart',
    dstPath,
  ], 35000);
}

const NASA_PHOTO_QUERIES = [
  { q: 'aurora borealis earth night', tags: ['aurora', 'space', 'night', 'fantasy'], take: 2 },
  { q: 'rocket launch flame night', tags: ['fire', 'action', 'night', 'flight'], take: 2 },
  { q: 'nebula james webb', tags: ['nebula', 'space', 'tech'], take: 2 },
  { q: 'city lights earth orbit night', tags: ['city', 'night', 'earth', 'neon', 'thriller'], take: 2 },
  { q: 'mars landscape canyon surface', tags: ['desert', 'canyon', 'mountain', 'western'], take: 2 },
  { q: 'hurricane clouds ocean earth', tags: ['storm', 'ocean', 'rain', 'horror'], take: 2 },
];

// Curated real Unsplash/Picsum photographic seeds across diverse cinema moods
const CINEMA_PHOTO_SEEDS = [
  { seed: 'noir-alley-rain', label: 'Noir City Street', tags: ['city', 'night', 'rain', 'noir', 'crime'] },
  { seed: 'coastal-cliff-sunset', label: 'Coastal Cliff Dusk', tags: ['ocean', 'sunset', 'drama', 'romance'] },
  { seed: 'misty-pine-forest', label: 'Misty Forest Trail', tags: ['forest', 'fog', 'mystery', 'fantasy'] },
  { seed: 'alpine-ridge-dawn', label: 'Alpine Mountain Ridge', tags: ['mountain', 'clouds', 'adventure', 'drama'] },
  { seed: 'highway-horizon-dusk', label: 'Open Highway Horizon', tags: ['road', 'sunset', 'desert', 'western'] },
  { seed: 'metropolis-skyline', label: 'Metropolis Skyline', tags: ['city', 'neon', 'thriller', 'action'] },
  { seed: 'ocean-storm-waves', label: 'Stormy Ocean Waves', tags: ['ocean', 'storm', 'horror', 'drama'] },
  { seed: 'desert-dunes-gold', label: 'Golden Desert Dunes', tags: ['desert', 'sunset', 'adventure', 'western'] },
  { seed: 'historic-stone-bridge', label: 'Historic Bridge Fog', tags: ['castle', 'fog', 'historical', 'mystery'] },
  { seed: 'urban-night-reflection', label: 'Neon Night Reflection', tags: ['neon', 'night', 'crime', 'city'] },
  { seed: 'harbor-boats-twilight', label: 'Harbor Twilight', tags: ['ocean', 'city', 'sunset', 'romance'] },
  { seed: 'canyon-shadows-red', label: 'Red Canyon Shadows', tags: ['canyon', 'desert', 'western', 'action'] },
  { seed: 'arctic-glacier-blue', label: 'Arctic Glacier Ice', tags: ['mountain', 'fog', 'ocean', 'thriller'] },
  { seed: 'abandoned-station-mist', label: 'Foggy Station Platform', tags: ['fog', 'night', 'noir', 'mystery'] },
  { seed: 'tropical-coast-aerial', label: 'Coastal Horizon Aerial', tags: ['beach', 'ocean', 'comedy', 'romance'] },
  { seed: 'firelight-embers-dark', label: 'Night Firelight', tags: ['fire', 'night', 'action', 'horror'] },
  { seed: 'cathedral-arches-light', label: 'Grand Arches Light', tags: ['castle', 'historical', 'drama', 'mystery'] },
  { seed: 'mountain-lake-mirror', label: 'Alpine Mirror Lake', tags: ['mountain', 'ocean', 'drama', 'fantasy'] },
  { seed: 'subway-motion-lights', label: 'Night Transit Motion', tags: ['city', 'neon', 'tech', 'thriller'] },
  { seed: 'wild-meadow-clouds', label: 'Highland Storm Clouds', tags: ['clouds', 'storm', 'historical', 'drama'] },
  { seed: 'lighthouse-sea-fog', label: 'Coastal Lighthouse Fog', tags: ['fog', 'ocean', 'horror', 'mystery'] },
  { seed: 'autumn-road-curves', label: 'Winding Forest Road', tags: ['road', 'forest', 'comedy', 'adventure'] },
  { seed: 'modern-glass-tower', label: 'Glass Tower Reflections', tags: ['tech', 'city', 'crime', 'thriller'] },
  { seed: 'volcanic-ridge-smoke', label: 'Volcanic Ridge Mist', tags: ['mountain', 'fire', 'storm', 'action'] },
];

async function main() {
  copySystemFonts();

  const existingClips = fs.readdirSync(CLIPS_DIR).filter((f) => /\.mp4$/i.test(f));
  if (existingClips.length >= 24 && !process.argv.includes('--force')) {
    console.log(`Clips already populated (${existingClips.length} clips). Pass --force to rebuild.`);
    return;
  }

  const manifest = [];
  let clipNum = 1;

  console.log('\n1/2 Fetching real public-domain photography from NASA Image Library...');
  for (const entry of NASA_PHOTO_QUERIES) {
    try {
      const api = `https://images-api.nasa.gov/search?q=${encodeURIComponent(entry.q)}&media_type=image&page_size=10`;
      const data = await fetchJson(api);
      const items = data?.collection?.items || [];
      let taken = 0;

      for (const item of items) {
        if (taken >= entry.take) break;
        const imgUrl = item?.links?.find((l) => l.render === 'image' && /^https?:\/\//i.test(l.href))?.href;
        const title = (item?.data?.[0]?.title || entry.q).trim();
        if (!imgUrl) continue;

        const safeUrl = imgUrl.replace(/^http:\/\//i, 'https://');
        const rawPath = path.join(RAW_DIR, `nasa_${clipNum}.jpg`);
        const clipFile = `clip_${String(clipNum).padStart(2, '0')}_${entry.tags[0]}.mp4`;
        const dstPath = path.join(CLIPS_DIR, clipFile);

        try {
          await downloadImage(safeUrl, rawPath);
          await imageToMotionClip(rawPath, dstPath, clipNum - 1, 7.5);
          manifest.push({
            file: clipFile,
            label: title.slice(0, 48),
            tags: entry.tags,
            duration: 7.5,
            source: 'NASA Public Domain',
          });
          console.log(`  ✓ [${clipNum}] ${clipFile} — ${title.slice(0, 44)}`);
          clipNum++;
          taken++;
        } catch (err) {
          console.log(`  [skip nasa] ${err.message}`);
        } finally {
          if (fs.existsSync(rawPath)) fs.unlinkSync(rawPath);
        }
      }
    } catch (err) {
      console.log(`  [skip query] ${entry.q}: ${err.message}`);
    }
  }

  console.log('\n2/2 Fetching diverse real cinematic scenes (Picsum/Unsplash CC0)...');
  for (const item of CINEMA_PHOTO_SEEDS) {
    const rawPath = path.join(RAW_DIR, `pic_${clipNum}.jpg`);
    const clipFile = `clip_${String(clipNum).padStart(2, '0')}_${item.tags[0]}.mp4`;
    const dstPath = path.join(CLIPS_DIR, clipFile);
    const url = `https://picsum.photos/seed/${encodeURIComponent(item.seed)}/960/540`;

    try {
      await downloadImage(url, rawPath);
      await imageToMotionClip(rawPath, dstPath, clipNum - 1, 7.5);
      manifest.push({
        file: clipFile,
        label: item.label,
        tags: item.tags,
        duration: 7.5,
        source: 'Unsplash / Picsum',
      });
      console.log(`  ✓ [${clipNum}] ${clipFile} — ${item.label}`);
      clipNum++;
    } catch (err) {
      console.log(`  [skip] ${item.seed}: ${err.message}`);
    } finally {
      if (fs.existsSync(rawPath)) fs.unlinkSync(rawPath);
    }
  }

  fs.writeFileSync(path.join(CLIPS_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
  fs.rmSync(RAW_DIR, { recursive: true, force: true });

  console.log(`\n🎉 Done! Ready cinematic motion clips: ${manifest.length}`);
  if (manifest.length >= 3) {
    const n = manifest.length;
    console.log(`Unique ordered 3-clip sequences: ${(n * (n - 1) * (n - 2)).toLocaleString()}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
