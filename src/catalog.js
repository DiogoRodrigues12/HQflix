import fs from 'node:fs/promises';
import path from 'node:path';
import { CATALOG_PATH, DATA_DIR, ROOT_DIR, normalizeSlashes } from './config.js';

let cached = null;
let cachedMtime = 0;

function safeStatMtimeMs(stat) {
  return stat && typeof stat.mtimeMs === 'number' ? stat.mtimeMs : 0;
}

export function normalizeCatalog(raw) {
  const data = raw && typeof raw === 'object' ? raw : {};
  const sections = Array.isArray(data.sections) ? data.sections : [];
  const items = Array.isArray(data.items) ? data.items : [];

  const normalizedItems = items.map((item) => {
    const it = item && typeof item === 'object' ? { ...item } : {};
    it.id = String(it.id || '').trim();
    it.title = String(it.title || '').trim();
    it.series = String(it.series || '').trim();
    it.file = normalizeSlashes(String(it.file || '').trim());
    it.cover = normalizeSlashes(String(it.cover || '').trim());
    it.issue = typeof it.issue === 'number' ? it.issue : (Number.isFinite(Number(it.issue)) ? Number(it.issue) : null);
    it.year = typeof it.year === 'number' ? it.year : (Number.isFinite(Number(it.year)) ? Number(it.year) : null);
    it.size = typeof it.size === 'number' ? it.size : (Number.isFinite(Number(it.size)) ? Number(it.size) : 0);
    it.section = String(it.section || '').trim();
    it.badges = Array.isArray(it.badges) ? it.badges : [];
    it.recommended = !!it.recommended;
    it.synopsis = String(it.synopsis || '').trim();
    return it;
  }).filter((it) => it.id && it.file);

  const byId = new Map();
  for (const item of normalizedItems) byId.set(item.id, item);

  const normalizedSections = sections.map((s) => {
    const sec = s && typeof s === 'object' ? { ...s } : {};
    sec.id = String(sec.id || '').trim();
    sec.title = String(sec.title || '').trim();
    sec.subtitle = String(sec.subtitle || '').trim();
    sec.accent = String(sec.accent || '').trim();
    sec.order = Number.isFinite(Number(sec.order)) ? Number(sec.order) : 999;
    sec.count = Number.isFinite(Number(sec.count)) ? Number(sec.count) : 0;
    return sec;
  }).filter((s) => s.id);

  // Recompute section counts from actual items (source of truth)
  const counts = new Map();
  for (const item of normalizedItems) {
    counts.set(item.section, (counts.get(item.section) || 0) + 1);
  }
  for (const sec of normalizedSections) {
    sec.count = counts.get(sec.id) || 0;
  }

  return {
    ...data,
    brand: data.brand || 'HQflix',
    generatedAt: data.generatedAt || null,
    sections: normalizedSections,
    items: normalizedItems,
    _byId: byId,
  };
}

export async function loadCatalog({ force = false } = {}) {
  const stat = await fs.stat(CATALOG_PATH);
  const mtime = safeStatMtimeMs(stat);
  if (!force && cached && cachedMtime === mtime) return cached;

  const raw = await fs.readFile(CATALOG_PATH, 'utf8');
  const parsed = JSON.parse(raw);
  const normalized = normalizeCatalog(parsed);
  cached = normalized;
  cachedMtime = mtime;
  return normalized;
}

export async function getCatalogPublic({ force = false } = {}) {
  const cat = await loadCatalog({ force });
  // Strip internal index
  const { _byId, ...pub } = cat;
  return pub;
}

export async function getItemById(id) {
  const cat = await loadCatalog();
  return cat._byId.get(String(id || '').trim()) || null;
}

export async function getAllItems() {
  const cat = await loadCatalog();
  return cat.items;
}

export function resolveItemFile(item) {
  if (!item || !item.file) return null;
  // item.file is relative to ROOT_DIR (e.g. "Action Comics/...")
  const normalized = normalizeSlashes(item.file).replace(/^\/+/, '');
  const abs = path.resolve(ROOT_DIR, normalized);
  const rootWithSep = ROOT_DIR.endsWith(path.sep) ? ROOT_DIR : ROOT_DIR + path.sep;
  if (!abs.startsWith(rootWithSep)) return null;
  return abs;
}

export async function ensureDataDir() {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

export function getCatalogPath() {
  return CATALOG_PATH;
}
