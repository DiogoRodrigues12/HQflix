import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, '..');
export const CATALOGO_DIR = path.join(ROOT_DIR, 'catalogo');
export const DATA_DIR = path.join(CATALOGO_DIR, 'data');
export const COVERS_DIR = path.join(CATALOGO_DIR, 'covers');
export const CACHE_DIR = path.join(ROOT_DIR, '.hqflix-cache');
export const PAGE_CACHE_DIR = path.join(CACHE_DIR, 'pages');
export const CATALOG_PATH = path.join(DATA_DIR, 'catalog.json');

export const PORT = Number(process.env.PORT) || 8787;
export const HOST = process.env.HOST || '127.0.0.1';

export const AUTH_USER = String(process.env.HQFLIX_USER || '').trim();
export const AUTH_PASS = String(process.env.HQFLIX_PASS || '');

export const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.bmp']);
export const ARCHIVE_EXTS = new Set(['.cbr', '.cbz', '.zip', '.rar']);

export function isImageName(name = '') {
  return IMAGE_EXTS.has(path.extname(String(name)).toLowerCase());
}

export function normalizeSlashes(p = '') {
  return String(p).replace(/\\/g, '/');
}
