import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, '..');
export const CATALOGO_DIR = path.join(ROOT_DIR, 'catalogo');
export const DATA_DIR = path.join(CATALOGO_DIR, 'data');
export const COVERS_DIR = path.join(CATALOGO_DIR, 'covers');

const DEFAULT_CACHE_DIR = path.join(ROOT_DIR, '.hqflix-cache');
const TMP_CACHE_DIR = path.join(process.env.TMPDIR || process.env.TEMP || '/tmp', 'hqflix-cache');
export const CACHE_DIR = process.env.HQFLIX_CACHE_DIR
  ? path.resolve(process.env.HQFLIX_CACHE_DIR)
  : (process.env.VERCEL ? TMP_CACHE_DIR : DEFAULT_CACHE_DIR);
export const PAGE_CACHE_DIR = path.join(CACHE_DIR, 'pages');
export const FILE_CACHE_DIR = path.join(CACHE_DIR, 'files');
export const CATALOG_PATH = path.join(DATA_DIR, 'catalog.json');

export const PORT = Number(process.env.PORT) || 8787;
export const HOST = process.env.HOST || '127.0.0.1';

export const AUTH_USER = String(process.env.HQFLIX_USER || '').trim();
export const AUTH_PASS = String(process.env.HQFLIX_PASS || '');

// Cloudflare R2 (S3-compatible) - opcional
export const R2_ACCOUNT_ID = String(process.env.R2_ACCOUNT_ID || '').trim();
export const R2_ACCESS_KEY_ID = String(process.env.R2_ACCESS_KEY_ID || '').trim();
export const R2_SECRET_ACCESS_KEY = String(process.env.R2_SECRET_ACCESS_KEY || '').trim();
export const R2_BUCKET = String(process.env.R2_BUCKET || 'hqs').trim();
export const R2_ENDPOINT = String(process.env.R2_ENDPOINT || '').trim() ||
  (R2_ACCOUNT_ID ? `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : '');

export function isR2Configured() {
  return Boolean(R2_ENDPOINT && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET);
}

export const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.bmp']);
export const ARCHIVE_EXTS = new Set(['.cbr', '.cbz', '.zip', '.rar']);

export function isImageName(name = '') {
  return IMAGE_EXTS.has(path.extname(String(name)).toLowerCase());
}

export function normalizeSlashes(p = '') {
  return String(p).replace(/\\/g, '/');
}
