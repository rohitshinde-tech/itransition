const API_BASE = import.meta.env.VITE_API_URL || '';

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // Keep default status message
    }
    throw new Error(message);
  }
  return res.json();
}

export async function getLocales() {
  return fetchJson(`${API_BASE}/api/locales`);
}

export async function getRandomSeed() {
  return fetchJson(`${API_BASE}/api/seed/random?format=decimal`);
}

export async function getAssetStats() {
  return fetchJson(`${API_BASE}/api/assets/stats`);
}

export async function getMoviesBatch({ seed, locale, page, pageSize = 12, likes, reviews, signal }) {
  const params = new URLSearchParams({
    seed: String(seed),
    locale: String(locale),
    page: String(page),
    pageSize: String(pageSize),
    likes: String(likes),
    reviews: String(reviews),
  });
  const res = await fetch(`${API_BASE}/api/movies?${params.toString()}`, { signal });
  if (!res.ok) {
    let message = `Failed to generate catalog (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // Ignore parse error
    }
    throw new Error(message);
  }
  return res.json();
}

export function buildExportZipUrl({ seed, locale, page, pageSize = 12 }) {
  const params = new URLSearchParams({
    seed: String(seed),
    locale: String(locale),
    page: String(page),
    pageSize: String(pageSize),
  });
  return `${API_BASE}/api/export/zip?${params.toString()}`;
}

export function resolveMediaUrl(relativeUrl) {
  if (!relativeUrl) return '';
  if (/^https?:\/\//i.test(relativeUrl)) return relativeUrl;
  return `${API_BASE}${relativeUrl}`;
}
