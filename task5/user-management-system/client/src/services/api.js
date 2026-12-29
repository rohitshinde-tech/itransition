import axios from 'axios';

export function resolveApiBaseUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return '/api';
  }
  return /\/api$/i.test(trimmed) ? trimmed : `${trimmed}/api`;
}

const baseURL = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL);

const api = axios.create({
  baseURL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

const PUBLIC_AUTH_PATHS = ['/auth/login', '/auth/register', '/auth/verify-email', '/auth/logout'];

function isHtmlResponse(response) {
  const contentType = String(response?.headers?.['content-type'] || '').toLowerCase();
  if (contentType.includes('text/html')) {
    return true;
  }
  return typeof response?.data === 'string' && response.data.trimStart().startsWith('<');
}

api.interceptors.response.use(
  (response) => {
    if (isHtmlResponse(response)) {
      const error = new Error(
        'Unexpected HTML response from the server. Check that VITE_API_BASE_URL points to your backend API URL (ending with /api).'
      );
      error.code = 'INVALID_API_RESPONSE';
      error.response = response;
      return Promise.reject(error);
    }
    return response;
  },
  (error) => {
    const status = error?.response?.status;
    const requestUrl = error?.config?.url || '';
    const isPublicAuthCall = PUBLIC_AUTH_PATHS.some((path) => requestUrl.includes(path));
    const skipUnauthorizedHandler = Boolean(error?.config?.skipUnauthorizedHandler);

    if (status === 401 && !isPublicAuthCall && !skipUnauthorizedHandler && unauthorizedHandler) {
      const code = error?.response?.data?.code || 'AUTH_REQUIRED';
      const message =
        error?.response?.data?.message || 'Your session has ended. Please log in again.';
      unauthorizedHandler({ code, message, url: requestUrl });
    }

    return Promise.reject(error);
  }
);

export default api;
