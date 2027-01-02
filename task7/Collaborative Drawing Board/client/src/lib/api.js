function normalizeBaseUrl(raw, { stripApiSuffix = false } = {}) {
  if (typeof raw !== 'string') return '';
  let value = raw.trim().replace(/^['"]|['"]$/g, '');
  if (!value) return '';
  value = value.replace(/\/+$/, '');
  if (stripApiSuffix) {
    value = value.replace(/\/api$/i, '');
  }
  return value.replace(/\/+$/, '');
}

export const API_BASE = normalizeBaseUrl(import.meta.env.VITE_API_URL, {
  stripApiSuffix: true,
});

const REQUEST_TIMEOUT_MS = 20000;

function formatNetworkError(error, url) {
  if (error?.name === 'AbortError') {
    return `Request timed out while contacting ${url}. If the backend is waking up on Render, please wait a moment and retry.`;
  }

  if (!API_BASE && !import.meta.env.DEV) {
    return `VITE_API_URL is not configured for this production build, so the request to ${url} cannot reach your backend service.`;
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const detail = error?.message ? ` (${error.message})` : '';
  return `Unable to reach the server at ${url}. Verify that the backend is running, VITE_API_URL is set correctly, and CLIENT_ORIGIN allows ${origin || 'this frontend'}.${detail}`;
}

async function request(path, options = {}) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${API_BASE}${normalizedPath}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(url, {
      ...options,
      signal: options.signal || controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
  } catch (error) {
    throw new Error(formatNetworkError(error, url));
  } finally {
    clearTimeout(timeoutId);
  }

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');

  let data = null;
  if (isJson) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  } else {
    let textSnippet = '';
    try {
      const text = await response.text();
      textSnippet = text.trim().slice(0, 140);
    } catch {
      textSnippet = '';
    }

    if (response.ok) {
      throw new Error(
        `Unexpected non-JSON response from ${url}. Check that VITE_API_URL points to your backend service (not the frontend).`
      );
    }

    const detail = textSnippet ? `: ${textSnippet}` : '';
    const error = new Error(
      `Request to ${url} failed with status ${response.status}${detail}`
    );
    error.status = response.status;
    throw error;
  }

  if (!response.ok) {
    const codeSuffix = data?.code ? ` (${data.code})` : '';
    const error = new Error(
      data?.error
        ? `${data.error}${data.error.includes(data.code || '') ? '' : codeSuffix}`
        : `Request failed with status ${response.status}.`
    );
    error.status = response.status;
    error.code = data?.code;
    throw error;
  }

  if (data === null) {
    throw new Error(`Received empty JSON response from ${url}.`);
  }

  return data;
}

export function checkHealth() {
  return request('/health');
}

export function fetchBoards() {
  return request('/api/boards');
}

export function createBoardApi({ name, createdBy }) {
  return request('/api/boards', {
    method: 'POST',
    body: JSON.stringify({ name, createdBy }),
  });
}

export function fetchBoardById(boardId) {
  return request(`/api/boards/${encodeURIComponent(boardId)}`);
}
