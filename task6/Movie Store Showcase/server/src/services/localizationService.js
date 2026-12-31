import fs from 'node:fs';
import path from 'node:path';
import { Faker, allLocales, en } from '@faker-js/faker';
import { config } from '../config.js';

const localeRegistry = new Map();
const fakerRegistry = new Map();

/**
 * Loads all external locale JSON definitions from `server/locales/`.
 * Adding, removing, or modifying a language requires zero source-code changes.
 */
export function loadLocales() {
  localeRegistry.clear();
  fakerRegistry.clear();

  if (!fs.existsSync(config.localesDir)) {
    throw new Error(`Locales directory not found: ${config.localesDir}`);
  }

  const files = fs
    .readdirSync(config.localesDir)
    .filter((file) => file.endsWith('.json'))
    .sort();

  for (const file of files) {
    const fullPath = path.join(config.localesDir, file);
    const raw = fs.readFileSync(fullPath, 'utf-8');
    const data = JSON.parse(raw);
    if (!data?.code) {
      continue;
    }
    localeRegistry.set(data.code, data);

    const primaryFakerLocale = allLocales[data.fakerLocale] || en;
    const fakerInstance = new Faker({
      locale: primaryFakerLocale === en ? [en] : [primaryFakerLocale, en],
    });
    fakerRegistry.set(data.code, fakerInstance);
  }

  if (localeRegistry.size === 0) {
    throw new Error('No valid locale JSON files found in server/locales/');
  }

  return [...localeRegistry.keys()];
}

export function getDefaultLocaleCode() {
  if (localeRegistry.has('en-US')) return 'en-US';
  return localeRegistry.keys().next().value;
}

export function isValidLocale(code) {
  return localeRegistry.has(code);
}

export function getLocaleData(code) {
  if (localeRegistry.has(code)) {
    return localeRegistry.get(code);
  }
  return localeRegistry.get(getDefaultLocaleCode());
}

/**
 * Returns a seeded Faker instance scoped to the requested locale.
 * Calling faker.seed(...) before use guarantees exact determinism per stream.
 */
export function createSeededFaker(code, rngFloat) {
  const data = getLocaleData(code);
  const primaryFakerLocale = allLocales[data.fakerLocale] || en;
  const faker = new Faker({
    locale: primaryFakerLocale === en ? [en] : [primaryFakerLocale, en],
  });
  // Derive a 32-bit unsigned seed from our SHA-256 stream RNG
  faker.seed(Math.floor(rngFloat() * 0xffffffff));
  return faker;
}

/**
 * Public metadata list for GET /api/locales (includes localized UI dictionary
 * so the frontend never needs hardcoded region-specific strings).
 */
export function getAvailableLocales() {
  return [...localeRegistry.values()].map((loc) => ({
    code: loc.code,
    label: loc.label,
    nativeLabel: loc.nativeLabel,
    shortLabel: loc.shortLabel || loc.code.slice(0, 2).toUpperCase(),
    isCyrillic: Boolean(loc.isCyrillic),
    ui: loc.ui,
    credits: loc.credits,
  }));
}
