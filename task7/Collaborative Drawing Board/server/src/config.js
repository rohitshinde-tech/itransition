import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

export function normalizeOrigin(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/\/+$/, '');
}

const DEFAULT_ORIGINS = 'http://localhost:5173,http://127.0.0.1:5173';
const parsedPort = Number.parseInt(process.env.PORT || '4000', 10);

export const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 4000,
  clientOrigins: (process.env.CLIENT_ORIGIN || DEFAULT_ORIGINS)
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean),
  databaseUrl: process.env.DATABASE_URL || '',
};
