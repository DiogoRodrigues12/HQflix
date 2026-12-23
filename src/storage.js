import fs from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { S3Client, GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';

import {
  FILE_CACHE_DIR,
  R2_BUCKET,
  R2_ENDPOINT,
  R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY,
  isR2Configured,
  normalizeSlashes,
} from './config.js';
import { resolveItemFile } from './catalog.js';

let s3 = null;
function getS3() {
  if (!isR2Configured()) return null;
  if (s3) return s3;
  s3 = new S3Client({
    region: 'auto',
    endpoint: R2_ENDPOINT,
    credentials: {
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
    },
    forcePathStyle: true,
  });
  return s3;
}

function safeKeyFromFile(file) {
  // keep path structure but normalize slashes and strip leading slashes
  const norm = normalizeSlashes(String(file || '')).replace(/^\/+/, '');
  return norm;
}

function cachePathForKey(key) {
  // preserve extension, use a stable hashed folder-ish name to avoid weird chars issues
  const ext = path.extname(key) || '';
  const base = Buffer.from(key).toString('base64url').slice(0, 120);
  return path.join(FILE_CACHE_DIR, base + ext);
}

async function existsNonEmpty(p) {
  try {
    const st = await fs.stat(p);
    return st.isFile() && st.size > 0;
  } catch {
    return false;
  }
}

async function downloadFromR2(key, destPath) {
  const client = getS3();
  if (!client) {
    const err = new Error('R2 não configurado.');
    err.status = 500;
    throw err;
  }

  await fs.mkdir(path.dirname(destPath), { recursive: true });
  const tmp = destPath + '.tmp-' + process.pid + '-' + Date.now();

  const res = await client.send(new GetObjectCommand({
    Bucket: R2_BUCKET,
    Key: key,
  }));

  const body = res.Body;
  if (!body) {
    const err = new Error('Objeto R2 vazio.');
    err.status = 502;
    throw err;
  }

  const nodeStream = body instanceof Readable ? body : Readable.fromWeb(body);
  await pipeline(nodeStream, createWriteStream(tmp));
  await fs.rename(tmp, destPath);
  return destPath;
}

async function headR2(key) {
  const client = getS3();
  if (!client) return null;
  try {
    const res = await client.send(new HeadObjectCommand({ Bucket: R2_BUCKET, Key: key }));
    return { size: Number(res.ContentLength || 0), etag: res.ETag || null };
  } catch {
    return null;
  }
}

/**
 * Resolve an item to a readable local file path.
 * - Prefer local file (dev/PC).
 * - Otherwise download from R2 to cache.
 */
export async function ensureLocalFileForItem(item) {
  const local = resolveItemFile(item);
  if (local) {
    if (await existsNonEmpty(local)) return { path: local, source: 'local', key: null };
  }

  if (!isR2Configured()) {
    const err = new Error('Arquivo local não encontrado e R2 não configurado.');
    err.status = 404;
    throw err;
  }

  const key = safeKeyFromFile(item?.file);
  if (!key) {
    const err = new Error('Item sem caminho de arquivo.');
    err.status = 400;
    throw err;
  }

  const cached = cachePathForKey(key);
  if (await existsNonEmpty(cached)) {
    return { path: cached, source: 'r2-cache', key };
  }

  // Optional: could check head first, but GetObject gives clear error anyway.
  await downloadFromR2(key, cached);
  return { path: cached, source: 'r2', key };
}

export function getStorageInfo() {
  return {
    r2Configured: isR2Configured(),
    bucket: R2_BUCKET || null,
  };
}
