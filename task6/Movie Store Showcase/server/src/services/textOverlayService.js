import fs from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function resolveFontFamily(fontPath) {
  // We load the exact TTF file into fontFiles; resvg matches the first font family in the file.
  // Passing a generic fallback alongside the loaded font ensures zero missing glyphs.
  const base = String(fontPath || '').toLowerCase();
  if (base.includes('georgia')) return 'Georgia';
  if (base.includes('times')) return 'Times New Roman';
  if (base.includes('cambria')) return 'Cambria';
  if (base.includes('palab') || base.includes('palatino')) return 'Palatino Linotype';
  if (base.includes('trebuc')) return 'Trebuchet MS';
  if (base.includes('bahnschrift')) return 'Bahnschrift';
  if (base.includes('segoe')) return 'Segoe UI';
  if (base.includes('verdana')) return 'Verdana';
  if (base.includes('impact')) return 'Impact';
  return 'Arial';
}

function renderSvgToPng(svg, fontPath, outputPath) {
  const fontFiles = fontPath && fs.existsSync(fontPath) ? [fontPath] : [];
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'original' },
    font: {
      fontFiles,
      loadSystemFonts: fontFiles.length === 0,
      defaultFontFamily: resolveFontFamily(fontPath),
    },
  });
  const rendered = resvg.render();
  fs.writeFileSync(outputPath, rendered.asPng());
  return outputPath;
}

function shadowFilterDef() {
  return `
    <defs>
      <filter id="drop" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="2" dy="3" stdDeviation="2.5" flood-color="#000000" flood-opacity="0.92"/>
      </filter>
    </defs>
  `;
}

/**
 * Renders a full-frame transparent poster overlay PNG (tagline + centered title + genre/year).
 */
export function renderPosterOverlayPng({
  outputPath,
  width,
  height,
  barHeight,
  fontPath,
  tagline,
  titleLines,
  titleSize,
  metaText,
}) {
  const family = escapeXml(resolveFontFamily(fontPath));
  const lineHeight = titleSize + 8;
  const totalTitleH = titleLines.length * lineHeight;
  const startY = (height - totalTitleH) / 2 + titleSize * 0.78;
  const tagY = titleLines.length >= 2 ? height * 0.27 : height * 0.34;
  const metaY = height - barHeight - 14;

  const titleSvgLines = titleLines
    .map(
      (line, idx) =>
        `<text x="${width / 2}" y="${(startY + idx * lineHeight).toFixed(1)}" text-anchor="middle" font-family="${family}, sans-serif" font-weight="700" font-size="${titleSize}" fill="#FFFFFF" letter-spacing="1.5" filter="url(#drop)">${escapeXml(line)}</text>`
    )
    .join('\n');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  ${shadowFilterDef()}
  <text x="${width / 2}" y="${tagY.toFixed(1)}" text-anchor="middle" font-family="${family}, sans-serif" font-weight="700" font-size="13" fill="#FBBF24" letter-spacing="2.2" filter="url(#drop)">${escapeXml(tagline)}</text>
  ${titleSvgLines}
  <text x="${width / 2}" y="${metaY.toFixed(1)}" text-anchor="middle" font-family="${family}, sans-serif" font-weight="600" font-size="12" fill="#E2E8F0" fill-opacity="0.94" letter-spacing="1.8" filter="url(#drop)">${escapeXml(metaText)}</text>
</svg>`;

  return renderSvgToPng(svg, fontPath, outputPath);
}

/**
 * Renders Beat 1 transparent overlay PNG: localized tagline bumper ("THIS FALL", etc.).
 */
export function renderTaglineOverlayPng({ outputPath, width, height, fontPath, tagline }) {
  const family = escapeXml(resolveFontFamily(fontPath));
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  ${shadowFilterDef()}
  <text x="${width / 2}" y="${(height / 2 + 7).toFixed(1)}" text-anchor="middle" font-family="${family}, sans-serif" font-weight="700" font-size="22" fill="#FBBF24" letter-spacing="3.5" filter="url(#drop)">${escapeXml(tagline)}</text>
</svg>`;
  return renderSvgToPng(svg, fontPath, outputPath);
}

/**
 * Renders Beat 2 transparent overlay PNG: Director + Starring cast card.
 */
export function renderCreditsOverlayPng({ outputPath, width, height, fontPath, directorText, castText }) {
  const family = escapeXml(resolveFontFamily(fontPath));
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  ${shadowFilterDef()}
  <text x="${width / 2}" y="${(height * 0.45).toFixed(1)}" text-anchor="middle" font-family="${family}, sans-serif" font-weight="600" font-size="14" fill="#E2E8F0" letter-spacing="2.2" filter="url(#drop)">${escapeXml(directorText)}</text>
  <text x="${width / 2}" y="${(height * 0.56).toFixed(1)}" text-anchor="middle" font-family="${family}, sans-serif" font-weight="700" font-size="17" fill="#FFFFFF" letter-spacing="1.4" filter="url(#drop)">${escapeXml(castText)}</text>
</svg>`;
  return renderSvgToPng(svg, fontPath, outputPath);
}

/**
 * Renders Beat 3 transparent overlay PNG: centered multi-line hero movie title + genre/year footer.
 */
export function renderTitleOverlayPng({
  outputPath,
  width,
  height,
  barHeight,
  fontPath,
  titleLines,
  titleSize,
  metaText,
}) {
  const family = escapeXml(resolveFontFamily(fontPath));
  const lineHeight = titleSize + 8;
  const totalTitleH = titleLines.length * lineHeight;
  const startY = (height - totalTitleH) / 2 + titleSize * 0.78;
  const metaY = height - barHeight - 16;

  const titleSvgLines = titleLines
    .map(
      (line, idx) =>
        `<text x="${width / 2}" y="${(startY + idx * lineHeight).toFixed(1)}" text-anchor="middle" font-family="${family}, sans-serif" font-weight="700" font-size="${titleSize}" fill="#FFFFFF" letter-spacing="1.8" filter="url(#drop)">${escapeXml(line)}</text>`
    )
    .join('\n');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  ${shadowFilterDef()}
  ${titleSvgLines}
  <text x="${width / 2}" y="${metaY.toFixed(1)}" text-anchor="middle" font-family="${family}, sans-serif" font-weight="700" font-size="13" fill="#FBBF24" letter-spacing="2" filter="url(#drop)">${escapeXml(metaText)}</text>
</svg>`;

  return renderSvgToPng(svg, fontPath, outputPath);
}
