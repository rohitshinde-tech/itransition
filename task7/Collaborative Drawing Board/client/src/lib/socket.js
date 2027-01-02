import { io } from 'socket.io-client';

function normalizeUrl(raw, { stripApiSuffix = false } = {}) {
  if (typeof raw !== 'string') return '';
  let value = raw.trim().replace(/^['"]|['"]$/g, '');
  if (!value) return '';
  value = value.replace(/\/+$/, '');
  if (stripApiSuffix) {
    value = value.replace(/\/api$/i, '');
  }
  return value.replace(/\/+$/, '');
}

const explicitSocketUrl = normalizeUrl(import.meta.env.VITE_SOCKET_URL);
const fallbackApiUrl = normalizeUrl(import.meta.env.VITE_API_URL, {
  stripApiSuffix: true,
});

// In local dev without env vars, undefined connects via Vite's same-origin proxy.
// In production, use VITE_SOCKET_URL (or fall back to normalized VITE_API_URL).
export const SOCKET_URL = explicitSocketUrl || fallbackApiUrl || undefined;

export function createBoardSocket() {
  return io(SOCKET_URL, {
    path: '/socket.io',
    transports: ['websocket', 'polling'],
    withCredentials: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 15000,
    autoConnect: true,
  });
}
