import express from 'express';
import compression from 'compression';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { CATALOGO_DIR, PORT, HOST, AUTH_USER, AUTH_PASS } from './src/config.js';
import { loadCatalog, getCatalogPublic, getItemById } from './src/catalog.js';
import { getArchiveMeta, getPageBuffer } from './src/archive.js';
import { ensureLocalFileForItem, getStorageInfo } from './src/storage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.use(compression());

function isAuthEnabled() {
  return Boolean(AUTH_USER && AUTH_PASS);
}

function unauthorized(res) {
  res.set('WWW-Authenticate', 'Basic realm="HQflix", charset="UTF-8"');
  res.status(401).send('Autenticação necessária.');
}

function basicAuth(req, res, next) {
  if (!isAuthEnabled()) return next();
  // allow health check without auth (useful for local checks)
  if (req.path === '/api/health') return next();

  const header = String(req.headers.authorization || '');
  if (!header.startsWith('Basic ')) return unauthorized(res);
  let decoded = '';
  try {
    decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
  } catch {
    return unauthorized(res);
  }
  const idx = decoded.indexOf(':');
  const user = idx >= 0 ? decoded.slice(0, idx) : decoded;
  const pass = idx >= 0 ? decoded.slice(idx + 1) : '';
  if (user === AUTH_USER && pass === AUTH_PASS) return next();
  return unauthorized(res);
}

app.use(basicAuth);

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

function parsePage(raw) {
  const n = Number.parseInt(String(raw || ''), 10);
  if (!Number.isFinite(n) || n < 1) return null;
  return n - 1; // 0-based
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, name: 'HQflix', ts: new Date().toISOString(), storage: getStorageInfo() });
});

app.get('/api/catalog', asyncHandler(async (req, res) => {
  const force = req.query.refresh === '1' || req.query.refresh === 'true';
  const catalog = await getCatalogPublic({ force });
  res.set('Cache-Control', 'no-store');
  res.json(catalog);
}));

app.get('/api/read/:id/meta', asyncHandler(async (req, res) => {
  const item = await getItemById(req.params.id);
  if (!item) return res.status(404).json({ error: 'HQ não encontrada.' });
  const fileRef = await ensureLocalFileForItem(item);

  const meta = await getArchiveMeta({ itemId: item.id, absPath: fileRef.path });
  res.set('Cache-Control', 'no-store');
  res.json({
    id: item.id,
    title: item.title,
    series: item.series,
    issue: item.issue,
    issueLabel: item.issueLabel ?? (item.issue != null ? String(item.issue) : null),
    year: item.year,
    section: item.section,
    format: item.format,
    synopsis: item.synopsis,
    cover: item.cover || null,
    size: item.size || 0,
    badges: item.badges || [],
    totalPages: meta.totalPages,
    archiveType: meta.type,
  });
}));

app.get('/api/read/:id/page/:page', asyncHandler(async (req, res) => {
  const item = await getItemById(req.params.id);
  if (!item) return res.status(404).json({ error: 'HQ não encontrada.' });
  const fileRef = await ensureLocalFileForItem(item);

  const pageIndex = parsePage(req.params.page);
  if (pageIndex == null) return res.status(400).json({ error: 'Número de página inválido.' });

  const page = await getPageBuffer({ itemId: item.id, absPath: fileRef.path, pageIndex });
  res.set('Content-Type', page.mime);
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.set('X-Page-Count', String(page.total));
  res.send(page.buffer);
}));

// Alias: /api/read/:id/pages (metadata list) - handy for thumbnails
app.get('/api/read/:id/pages', asyncHandler(async (req, res) => {
  const item = await getItemById(req.params.id);
  if (!item) return res.status(404).json({ error: 'HQ não encontrada.' });
  const fileRef = await ensureLocalFileForItem(item);
  const meta = await getArchiveMeta({ itemId: item.id, absPath: fileRef.path });
  res.set('Cache-Control', 'no-store');
  res.json({ id: item.id, totalPages: meta.totalPages, pages: meta.pages });
}));

app.use('/catalogo', express.static(CATALOGO_DIR, {
  extensions: ['html'],
  etag: true,
  maxAge: 0,
  setHeaders(res, filePath) {
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.html' || ext === '.json') res.setHeader('Cache-Control', 'no-store');
    else if (ext === '.css' || ext === '.js' || ext === '.mjs') res.setHeader('Cache-Control', 'no-cache');
    else res.setHeader('Cache-Control', 'public, max-age=604800');
  },
}));

app.get('/', (_req, res) => res.redirect('/catalogo/'));
app.get('/catalogo', (_req, res) => res.redirect('/catalogo/'));

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Endpoint não encontrado.' });
});

app.use((err, _req, res, _next) => {
  const status = Number(err?.status) || 500;
  const message = err?.message || 'Erro interno no servidor.';
  console.error('[HQflix] Erro:', message);
  if (res.headersSent) return;
  res.status(status).json({ error: message });
});

async function start() {
  try { await loadCatalog(); console.log('[HQflix] Catálogo carregado.'); }
  catch (err) { console.warn('[HQflix] Aviso: catálogo não carregado na inicialização:', err?.message || err); }

  app.listen(PORT, HOST, () => {
    console.log('');
    console.log('  HQflix rodando!');
    console.log(`  ➜  http://${HOST}:${PORT}/catalogo/`);
    if (isAuthEnabled()) console.log('  🔒 Login/senha ativados (HQFLIX_USER/HQFLIX_PASS).');
    else console.log('  🔓 Sem login (defina HQFLIX_USER e HQFLIX_PASS para proteger).');
    console.log('');
  });
}

export default app;

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun && !process.env.VERCEL) {
  start().catch((err) => {
    console.error('[HQflix] Falha ao iniciar servidor:', err);
    process.exit(1);
  });
}
