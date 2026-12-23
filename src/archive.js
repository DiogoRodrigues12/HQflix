import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { createExtractorFromData, createExtractorFromFile } from 'node-unrar-js';
import AdmZip from 'adm-zip';
import { PAGE_CACHE_DIR, isImageName, normalizeSlashes } from './config.js';

const indexCache = new Map(); // absPath -> { mtimeMs, size, entries, type }

function naturalCompare(a, b) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

function extFromName(name) {
  const ext = path.extname(String(name || '')).toLowerCase();
  return ext || '.jpg';
}

function mimeFromName(name) {
  const ext = extFromName(name);
  switch (ext) {
    case '.jpg':
    case '.jpeg': return 'image/jpeg';
    case '.png': return 'image/png';
    case '.webp': return 'image/webp';
    case '.gif': return 'image/gif';
    case '.avif': return 'image/avif';
    case '.bmp': return 'image/bmp';
    default: return 'application/octet-stream';
  }
}

function isArchiveRar(absPath) {
  const ext = path.extname(absPath).toLowerCase();
  if (ext === '.cbr' || ext === '.rar') return true;
  if (ext === '.cbz' || ext === '.zip') return false;
  // unknown: sniff
  try {
    const fd = fsSync.openSync(absPath, 'r');
    const buf = Buffer.alloc(8);
    fsSync.readSync(fd, buf, 0, 8, 0);
    fsSync.closeSync(fd);
    // RAR signature "Rar!\x1A\x07" or RAR5 "Rar!\x1A\x07\x01\x00"
    if (buf[0] === 0x52 && buf[1] === 0x61 && buf[2] === 0x72 && buf[3] === 0x21) return true;
    // ZIP signature PK\x03\x04
    if (buf[0] === 0x50 && buf[1] === 0x4B) return false;
  } catch { /* ignore */ }
  return false;
}

async function listZipEntries(absPath) {
  const zip = new AdmZip(absPath);
  const entries = zip.getEntries()
    .filter((e) => !e.isDirectory && isImageName(e.entryName))
    .map((e) => ({ name: normalizeSlashes(e.entryName), size: e.header?.size || 0 }))
    .sort((a, b) => naturalCompare(a.name, b.name));
  return entries;
}

function toArrayBuffer(buf) {
  // Efficiently get an ArrayBuffer view/copy from a Node Buffer.
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

async function listRarEntries(absPath) {
  // Prefer file-based extractor (avoids loading the whole archive into JS memory).
  try {
    const extractor = await createExtractorFromFile({ filepath: absPath });
    const list = extractor.getFileList();
    const headers = [...list.fileHeaders];
    return headers
      .filter((h) => !h.flags?.directory && isImageName(h.name))
      .map((h) => ({ name: normalizeSlashes(h.name), size: h.unpSize || 0 }))
      .sort((a, b) => naturalCompare(a.name, b.name));
  } catch {
    // Fallback: data-based extractor (more compatible in some environments)
    const data = await fs.readFile(absPath);
    const extractor = await createExtractorFromData({ data: toArrayBuffer(data) });
    const list = extractor.getFileList();
    const headers = [...list.fileHeaders];
    return headers
      .filter((h) => !h.flags?.directory && isImageName(h.name))
      .map((h) => ({ name: normalizeSlashes(h.name), size: h.unpSize || 0 }))
      .sort((a, b) => naturalCompare(a.name, b.name));
  }
}

export async function getArchiveIndex(absPath) {
  let stat;
  try { stat = await fs.stat(absPath); }
  catch (err) {
    const e = new Error('Arquivo da HQ não encontrado no disco. Verifique se o arquivo ainda existe na pasta.');
    e.status = 404;
    throw e;
  }
  const key = absPath;
  const cached = indexCache.get(key);
  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) return cached;

  const rar = isArchiveRar(absPath);
  let entries;
  let type = rar ? 'rar' : 'zip';
  let primaryErr = null;
  try {
    entries = rar ? await listRarEntries(absPath) : await listZipEntries(absPath);
  } catch (err) {
    primaryErr = err;
    // fallback: try the other format (some files are misnamed)
    try {
      if (rar) {
        entries = await listZipEntries(absPath);
        type = 'zip';
      } else {
        entries = await listRarEntries(absPath);
        type = 'rar';
      }
    } catch {
      // Surface the original error (more relevant than the fallback error)
      const e = new Error(`Não foi possível ler o arquivo (${path.basename(absPath)}): ${primaryErr?.message || String(primaryErr)}`);
      e.status = 422;
      e.cause = primaryErr;
      throw e;
    }
  }

  if (!entries.length) {
    const e = new Error('Nenhuma imagem encontrada dentro do arquivo.');
    e.status = 422;
    throw e;
  }

  const result = { mtimeMs: stat.mtimeMs, size: stat.size, entries, type };
  indexCache.set(key, result);
  return result;
}

async function extractZipPage(absPath, entryName) {
  const zip = new AdmZip(absPath);
  const entry = zip.getEntries().find((e) => normalizeSlashes(e.entryName) === entryName);
  if (!entry) {
    const e = new Error('Página não encontrada no arquivo.');
    e.status = 404;
    throw e;
  }
  return entry.getData();
}

async function extractRarPage(absPath, entryName) {
  const data = await fs.readFile(absPath);
  const extractor = await createExtractorFromData({ data: toArrayBuffer(data) });
  // node-unrar-js expects the exact internal name; our entryName is normalized to /
  // Try exact match first, then backslash variant.
  let extracted = extractor.extract({ files: [entryName] });
  let files = [...extracted.files];
  let f = files.find((x) => x.extraction);
  if (!f) {
    const alt = entryName.replace(/\//g, '\\');
    extracted = extractor.extract({ files: [alt] });
    files = [...extracted.files];
    f = files.find((x) => x.extraction);
  }
  if (!f || !f.extraction) {
    // Fallback: extract all and pick by normalized name (some archives store odd separators)
    const all = extractor.extract();
    const allFiles = [...all.files];
    const want = entryName.replace(/\\/g, '/');
    f = allFiles.find((x) => normalizeSlashes(x.fileHeader?.name || '') === want && x.extraction);
  }
  if (!f || !f.extraction) {
    const e = new Error('Página não encontrada no arquivo.');
    e.status = 404;
    throw e;
  }
  return Buffer.from(f.extraction);
}

function cacheKeyFor(itemId, pageIndex, entryName) {
  const ext = extFromName(entryName).replace(/[^a-z0-9.]/gi, '') || '.jpg';
  const safeId = String(itemId).replace(/[^a-z0-9._-]/gi, '_').slice(0, 120) || 'item';
  const name = `p-${String(pageIndex + 1).padStart(4, '0')}${ext}`;
  return { dir: path.join(PAGE_CACHE_DIR, safeId), file: name, full: path.join(PAGE_CACHE_DIR, safeId, name) };
}

export async function getPageBuffer({ itemId, absPath, pageIndex }) {
  const index = await getArchiveIndex(absPath);
  const entry = index.entries[pageIndex];
  if (!entry) {
    const e = new Error('Página fora do intervalo.');
    e.status = 404;
    throw e;
  }

  const ck = cacheKeyFor(itemId, pageIndex, entry.name);
  try {
    const cached = await fs.readFile(ck.full);
    if (cached && cached.length > 0) {
      return { buffer: cached, name: entry.name, mime: mimeFromName(entry.name), total: index.entries.length, cached: true };
    }
  } catch { /* miss */ }

  const buffer = index.type === 'zip'
    ? await extractZipPage(absPath, entry.name)
    : await extractRarPage(absPath, entry.name);

  await fs.mkdir(ck.dir, { recursive: true });
  await fs.writeFile(ck.full, buffer);
  return { buffer, name: entry.name, mime: mimeFromName(entry.name), total: index.entries.length, cached: false };
}

export async function getArchiveMeta({ itemId, absPath }) {
  const index = await getArchiveIndex(absPath);
  return {
    totalPages: index.entries.length,
    type: index.type,
    pages: index.entries.map((e, i) => ({ index: i, name: path.posix.basename(e.name), size: e.size })),
  };
}

export function getMime(name) {
  return mimeFromName(name);
}
