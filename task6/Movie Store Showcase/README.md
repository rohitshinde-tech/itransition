# CineVault Showcase — Deterministic Movie Store & Trailer Generator

Full-stack single-page Movie Store Showcase with server-side deterministic generation, independent parameter streams, zero hardcoded locale strings, unlimited pagination/infinite scrolling, ZIP export, and real FFmpeg-rendered H.264/AAC cinematic trailers with synthesized stereo soundtracks.

## Features

- **4 External Locales (zero hardcoded region words in code)**:
  - `en-US` — English (USA)
  - `de-DE` — German (Germany)
  - `uk-UA` — Ukrainian (Ukraine)
  - `es-ES` — Spanish (Spain)
  - Add any language by dropping a new JSON file into `server/locales/`.
- **64-bit Deterministic Seed System**:
  - SHA-256 + `seedrandom` derives completely isolated RNG streams for core movie data, likes, reviews (per review index), trailer visuals, and trailer audio.
  - Supports custom seeds (64-bit decimal, hex, or text) and random seed generation (`GET /api/seed/random`).
  - Changing likes or reviews never alters movie titles, actors, genres, years, or trailers.
- **Probabilistic Fractional Likes & Reviews (`0.0 – 10.0`)**:
  - `0` produces exactly 0; `10` produces exactly 10; fractional values (e.g., `0.5`, `3.7`) realize exact expected averages probabilistically.
- **Table View (Pagination + Expandable Rows + ZIP Export)**:
  - Unlimited server-side pagination with Previous/Next and jump-to-page input.
  - Trailer, likes, and reviews stay hidden until a row is expanded.
  - **Export ZIP** builds a valid ZIP archive of real `.mp4` trailers for the current page named by movie title (using `JSZip`).
- **Gallery View (Infinite Scroll)**:
  - Responsive poster-card grid powered by `IntersectionObserver` with strict deduplication by sequence index and zero hardcoded batch limits.
  - Likes & reviews hidden by default; click any card to open the full detail modal with trailer playback.
- **Cinematic FFmpeg Trailer Engine**:
  - 36 real photographic motion clips (12 NASA public-domain + 24 Unsplash/Picsum scenes) = **42,840 ordered 3-clip sequences**.
  - Combined with 10 Hollywood color grades, 64 `xfade` transition pairs, 4 title animations, variable speeds/flips/camera motions, 2.39:1 letterbox bars, film grain, vignette, and 10 bundled TTF fonts (Cyrillic-safe fallback for `uk-UA`).
  - Pure Node.js stereo PCM WAV soundtrack synthesizer (chord pads, sub-bass pulse, taiko drums, transition whoosh/booms, and brass BRAAAM title drop) muxed as AAC into every `.mp4`.
  - Disk cache + HTTP Range streaming (`206 Partial Content`) for instant scrubbing and replay.
- **Bonus**: ~22% of catalog entries are generated as **Original Series** with deterministic season and episode counts.

## Quick Start

```bash
# 1. Install dependencies
npm run install:all

# 2. (Optional) Rebuild fonts & 36 cinematic video clips
npm run setup:media

# 3. Start backend (http://localhost:4000) and frontend (http://localhost:5173)
npm run dev
```

### Production Build & Single-Server Start

```bash
npm run build
npm start
# Open http://localhost:4000
```

### Run Automated Verification Suite

With the server running on `http://localhost:4000`:

```bash
npm run test:api
```
