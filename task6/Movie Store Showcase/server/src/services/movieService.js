import {
  combineSeedAndPage,
  createRng,
  deriveHash,
  normalizeSeed,
  pickOne,
  pickUnique,
  randFloat,
  randInt,
  sampleFractionalCount,
} from './seedService.js';
import { createSeededFaker, getLocaleData } from './localizationService.js';
import { selectAudioSpec } from './audioService.js';

const COLOR_GRADES = [
  { id: 'teal-orange', label: 'Teal & Orange Blockbuster', eq: 'contrast=1.18:brightness=-0.02:saturation=1.22', cb: 'rs=0.06:gs=-0.01:bs=-0.05:rm=0.02:bm=0.04:rh=-0.04:bh=0.07', accent: '#f59e0b' },
  { id: 'noir', label: 'Neo-Noir Monochrome', eq: 'contrast=1.36:brightness=-0.04:saturation=0.08', cb: 'rs=0.0:gs=0.0:bs=0.0', accent: '#e2e8f0' },
  { id: 'cyberpunk', label: 'Neon Cyberpunk', eq: 'contrast=1.25:brightness=-0.01:saturation=1.45', cb: 'rs=0.08:gs=-0.06:bs=0.14:rm=0.04:bm=0.1:rh=-0.05:bh=0.12', accent: '#22d3ee' },
  { id: 'golden-hour', label: 'Golden Hour 35mm', eq: 'contrast=1.12:brightness=0.02:saturation=1.18', cb: 'rs=0.09:gs=0.03:bs=-0.08:rh=0.1:gh=0.04:bh=-0.06', accent: '#fbbf24' },
  { id: 'arctic', label: 'Cold Arctic Steel', eq: 'contrast=1.2:brightness=0.01:saturation=0.82', cb: 'rs=-0.08:gs=0.01:bs=0.12:rh=-0.06:bh=0.1', accent: '#38bdf8' },
  { id: 'vintage-35', label: 'Vintage 35mm Film', eq: 'contrast=1.08:brightness=0.01:saturation=0.9', cb: 'rs=0.07:gs=0.03:bs=-0.05:rm=0.04:gm=0.01:bm=-0.03', accent: '#fb923c' },
  { id: 'emerald-scifi', label: 'Emerald Sci-Fi Grade', eq: 'contrast=1.22:brightness=-0.02:saturation=1.15', cb: 'rs=-0.06:gs=0.09:bs=0.03:rm=-0.04:gm=0.06:bm=0.02', accent: '#34d399' },
  { id: 'crimson-thriller', label: 'Crimson Thriller', eq: 'contrast=1.28:brightness=-0.05:saturation=1.2', cb: 'rs=0.12:gs=-0.05:bs=-0.04:rh=0.08:gh=-0.02:bh=-0.02', accent: '#f43f5e' },
  { id: 'bleach-bypass', label: 'Bleach Bypass', eq: 'contrast=1.4:brightness=-0.03:saturation=0.52', cb: 'rs=-0.02:gs=0.0:bs=0.03', accent: '#cbd5e1' },
  { id: 'amber-drama', label: 'Amber Prestige Drama', eq: 'contrast=1.14:brightness=-0.01:saturation=1.1', cb: 'rs=0.07:gs=0.02:bs=-0.05:rh=0.06:bh=-0.03', accent: '#f59e0b' },
];

const TRANSITIONS = [
  'fade',
  'fadeblack',
  'wipeleft',
  'wiperight',
  'smoothleft',
  'smoothright',
  'dissolve',
  'circleopen',
];

const TITLE_ANIMATIONS = [
  { id: 'fade-rise', label: 'Fade & Rise' },
  { id: 'slam-center', label: 'Center Slam' },
  { id: 'drift-left', label: 'Cinematic Drift' },
  { id: 'type-reveal', label: 'Title Reveal' },
];

const CAMERA_MOTIONS = ['zoom-in', 'zoom-out', 'pan-left', 'pan-right'];

function fillTemplate(template, vars) {
  return template.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? '');
}

/**
 * Generates core movie identity & metadata deterministically.
 * Depends ONLY on (seed, locale, globalIndex) — NEVER on likesAvg or reviewsAvg.
 */
export function generateCoreMovie(userSeed, localeCode, globalIndex) {
  const seed = normalizeSeed(userSeed);
  const loc = getLocaleData(localeCode);
  const rng = createRng('movie', seed, loc.code, globalIndex);
  const faker = createSeededFaker(loc.code, rng);

  const genre = pickOne(rng, loc.genres);
  const template = pickOne(rng, loc.titleTemplates);
  const words = loc.titleWords;

  const title = fillTemplate(template, {
    adj: pickOne(rng, words.adjectives),
    noun: pickOne(rng, words.nouns),
    abstract: pickOne(rng, words.abstractNouns),
    place: pickOne(rng, words.places),
    verb: pickOne(rng, words.verbs),
    suffix: pickOne(rng, words.suffixes),
  }).replace(/\s+/g, ' ').trim();

  // Generate 3–4 realistic localized actor names via Faker
  const actorCount = randInt(rng, 3, 4);
  const actors = Array.from({ length: actorCount }, () => faker.person.fullName());
  const director = faker.person.fullName();
  const studio = pickOne(rng, loc.studios);

  // Release year between 1984 and 2026
  const year = randInt(rng, 1984, 2026);
  const rating = Number(randFloat(rng, 6.1, 9.6).toFixed(1));
  const tagline = pickOne(rng, loc.taglines);

  // Optional Series-with-Seasons enhancement (~22% of catalog entries are original series)
  const isSeries = rng() < 0.22;
  const seasons = isSeries ? randInt(rng, 1, 6) : null;
  const episodes = isSeries ? seasons * randInt(rng, 6, 12) : null;
  const runtimeMinutes = isSeries ? randInt(rng, 38, 62) : randInt(rng, 84, 168);

  const synopsis = fillTemplate(pickOne(rng, loc.synopsisTemplates), {
    protagonist: pickOne(rng, loc.synopsisElements.protagonists),
    threat: pickOne(rng, loc.synopsisElements.threats),
    goal: pickOne(rng, loc.synopsisElements.goals),
    location: pickOne(rng, loc.synopsisElements.locations),
    twist: pickOne(rng, loc.synopsisElements.twists),
  });

  // Deterministic independent trailer stream (also unaffected by likes/reviews!)
  const trailerRng = createRng('trailer', seed, loc.code, globalIndex);
  const audioRng = createRng('trailer-audio', seed, loc.code, globalIndex);

  const colorGrade = pickOne(trailerRng, COLOR_GRADES);
  const transition1 = pickOne(trailerRng, TRANSITIONS);
  const transition2 = pickOne(trailerRng, TRANSITIONS);
  const titleAnimation = pickOne(trailerRng, TITLE_ANIMATIONS);
  const clipCount = 3;
  const segmentDurations = [
    Number(randFloat(trailerRng, 2.55, 2.95).toFixed(2)),
    Number(randFloat(trailerRng, 2.55, 2.95).toFixed(2)),
    Number(randFloat(trailerRng, 3.0, 3.5).toFixed(2)),
  ];
  const transitionDuration = 0.55;
  const totalDuration = Number(
    (segmentDurations.reduce((a, b) => a + b, 0) - transitionDuration * 2).toFixed(2)
  );

  const clipSpeeds = Array.from({ length: clipCount }, () => Number(randFloat(trailerRng, 0.82, 1.32).toFixed(2)));
  const clipFlips = Array.from({ length: clipCount }, () => trailerRng() < 0.45);
  const clipMotions = Array.from({ length: clipCount }, () => pickOne(trailerRng, CAMERA_MOTIONS));
  const clipTrimFactors = Array.from({ length: clipCount }, () => Number(trailerRng().toFixed(4)));
  const fontChoiceIndex = Math.floor(trailerRng() * 100);
  const audioSpec = selectAudioSpec(audioRng);

  const movieId = deriveHash('id', seed, loc.code, globalIndex).slice(0, 12);
  const genreTags = loc.genreClipTags?.[genre] || ['city', 'ocean', 'mountain', 'night'];

  const trailerSpec = {
    key: deriveHash('trailer-key', seed, loc.code, globalIndex, title).slice(0, 20),
    genreTags,
    colorGrade,
    transitions: [transition1, transition2],
    transitionDuration,
    segmentDurations,
    totalDuration,
    titleAnimation,
    clipSpeeds,
    clipFlips,
    clipMotions,
    clipTrimFactors,
    fontChoiceIndex,
    audioSpec,
    tagline,
    title,
    starringText: `${loc.credits.starring} ${actors.slice(0, 2).join(' • ')}`,
    directorText: `${loc.credits.aFilmBy} ${director}`,
    year,
    genre,
    isCyrillic: Boolean(loc.isCyrillic),
  };

  return {
    id: movieId,
    index: globalIndex,
    title,
    actors,
    director,
    studio,
    year,
    genre,
    rating,
    tagline,
    synopsis,
    isSeries,
    seasons,
    episodes,
    runtimeMinutes,
    locale: loc.code,
    trailer: {
      duration: totalDuration,
      colorGrade: colorGrade.label,
      accent: colorGrade.accent,
      transition: `${transition1} / ${transition2}`,
      animation: titleAnimation.label,
      score: audioSpec.label,
      bpm: audioSpec.bpm,
      clipCount,
      posterUrl: `/api/movies/poster?seed=${encodeURIComponent(seed)}&locale=${encodeURIComponent(loc.code)}&index=${globalIndex}`,
      videoUrl: `/api/movies/trailer?seed=${encodeURIComponent(seed)}&locale=${encodeURIComponent(loc.code)}&index=${globalIndex}`,
      statusUrl: `/api/movies/trailer/status?seed=${encodeURIComponent(seed)}&locale=${encodeURIComponent(loc.code)}&index=${globalIndex}`,
    },
    _trailerSpec: trailerSpec,
  };
}

/**
 * Generates likes count strictly from its own independent RNG stream.
 * Changing likesAvg NEVER affects movie title, cast, genre, reviews, or trailer.
 */
export function generateLikesCount(userSeed, localeCode, globalIndex, likesAvg) {
  const seed = normalizeSeed(userSeed);
  const rng = createRng('likes', seed, localeCode, globalIndex);
  return sampleFractionalCount(likesAvg, rng);
}

/**
 * Generates reviews strictly from independent RNG streams.
 * Crucially, review item `r` uses stream `('review-item', seed, locale, globalIndex, r)`,
 * so increasing/decreasing reviewsAvg ONLY adds or removes trailing reviews without
 * altering existing review texts, movie metadata, likes, or trailers.
 */
export function generateReviews(userSeed, localeCode, globalIndex, reviewsAvg) {
  const seed = normalizeSeed(userSeed);
  const loc = getLocaleData(localeCode);
  const countRng = createRng('reviews-count', seed, loc.code, globalIndex);
  const count = sampleFractionalCount(reviewsAvg, countRng);

  const reviews = [];
  for (let r = 0; r < count; r++) {
    const itemRng = createRng('review-item', seed, loc.code, globalIndex, r);
    const faker = createSeededFaker(loc.code, itemRng);
    const author = faker.person.fullName();
    const headline = pickOne(itemRng, loc.reviews.headlines);
    const text = [
      pickOne(itemRng, loc.reviews.openers),
      pickOne(itemRng, loc.reviews.middles),
      pickOne(itemRng, loc.reviews.closers),
    ].join(' ');
    const rating = Number(randFloat(itemRng, 2.5, 5.0).toFixed(1));
    const daysAgo = randInt(itemRng, 1, 720);

    reviews.push({
      id: deriveHash('rev', seed, loc.code, globalIndex, r).slice(0, 10),
      author,
      headline,
      text,
      rating,
      daysAgo,
    });
  }

  return reviews;
}

/**
 * Generates a deterministic batch (page) of movies with no hardcoded max limit.
 */
export function generateMovieBatch({ seed, locale, page = 1, pageSize = 12, likes = 3.5, reviews = 2.0 }) {
  const normSeed = normalizeSeed(seed);
  const loc = getLocaleData(locale);
  const safePage = Math.max(1, Math.floor(Number(page) || 1));
  const safeSize = Math.max(1, Math.min(40, Math.floor(Number(pageSize) || 12)));
  const batchToken = combineSeedAndPage(normSeed, safePage);
  const startIndex = (safePage - 1) * safeSize + 1;

  const items = [];
  for (let i = 0; i < safeSize; i++) {
    const globalIndex = startIndex + i;
    const core = generateCoreMovie(normSeed, loc.code, globalIndex);
    const likesCount = generateLikesCount(normSeed, loc.code, globalIndex, likes);
    const reviewItems = generateReviews(normSeed, loc.code, globalIndex, reviews);
    const { _trailerSpec, ...publicMovie } = core;

    items.push({
      ...publicMovie,
      likes: likesCount,
      reviews: reviewItems,
      reviewsCount: reviewItems.length,
    });
  }

  return {
    seed: normSeed,
    locale: loc.code,
    page: safePage,
    pageSize: safeSize,
    batchToken,
    likesAvg: Number(likes),
    reviewsAvg: Number(reviews),
    startIndex,
    endIndex: startIndex + safeSize - 1,
    hasMore: true, // Unlimited stream — no hardcoded maximum page count
    items,
  };
}
