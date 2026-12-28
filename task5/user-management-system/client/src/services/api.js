import axios from 'axios';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';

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

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const requestUrl = error?.config?.url || '';
    const isPublicAuthCall = PUBLIC_AUTH_PATHS.some((path) => requestUrl.includes(path));

    if (status === 401 && !isPublicAuthCall && unauthorizedHandler) {
      const code = error?.response?.data?.code || 'AUTH_REQUIRED';
      const message =
        error?.response?.data?.message || 'Your session has ended. Please log in again.';
      unauthorizedHandler({ code, message, url: requestUrl });
    }

    return Promise.reject(error);
  }
);

export default api;
