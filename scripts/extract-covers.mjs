import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCatalog, resolveItemFile, getCatalogPath } from '../src/catalog.js';
import { getPageBuffer } from '../src/archive.js';
import { COVERS_DIR, ROOT_DIR } from '../src/config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function slugify(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function coverBaseName(item) {
  return slugify((item.series || '') + '-' + (item.issueLabel || item.issue || '0') + '-' + (item.year || 'x'));
}

function extFromMime(mime, name) {
  const n = String(name || '').toLowerCase();
  if (n.endsWith('.png')) return 'png';
  if (n.endsWith('.webp')) return 'webp';
  if (n.endsWith('.gif')) return 'gif';
  if (n.endsWith('.avif')) return 'avif';
  const m = String(mime || '').toLowerCase();
  if (m.includes('png')) return 'png';
  if (m.includes('webp')) return 'webp';
  if (m.includes('gif')) return 'gif';
  if (m.includes('avif')) return 'avif';
  return 'jpg';
}

async function exists(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

async function main() {
  const limitArg = process.argv.find((a) => a.startsWith('--limit='));
  const limit = limitArg ? Number(limitArg.split('=')[1]) : Infinity;
  const force = process.argv.includes('--force');

  const catalog = await loadCatalog({ force: true });
  const items = catalog.items;
  await fs.mkdir(COVERS_DIR, { recursive: true });

  let done = 0;
  let skipped = 0;
  let failed = 0;

  for (const item of items) {
    if (done >= limit) break;

    const base = coverBaseName(item);
    // if a cover file already exists (any ext), reuse it
    let existing = null;
    for (const ext of ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif']) {
      const p = path.join(COVERS_DIR, base + '.' + ext);
      if (await exists(p)) { existing = 'covers/' + base + '.' + ext; break; }
    }

    if (existing && !force) {
      if (item.cover !== existing) {
        item.cover = existing;
      }
      skipped++;
      continue;
    }

    const abs = resolveItemFile(item);
    if (!abs) {
      console.warn('[skip] caminho inválido:', item.id);
      failed++;
      continue;
    }

    try {
      const page = await getPageBuffer({ itemId: item.id, absPath: abs, pageIndex: 0 });
      const ext = extFromMime(page.mime, page.name);
      const outName = base + '.' + ext;
      const outPath = path.join(COVERS_DIR, outName);
      await fs.writeFile(outPath, page.buffer);
      item.cover = 'covers/' + outName;
      done++;
      console.log(`[ok] ${item.title} -> ${outName}`);
    } catch (err) {
      failed++;
      console.warn(`[erro] ${item.title}: ${err?.message || err}`);
    }
  }

  // Save catalog (preserve structure)
  const raw = JSON.parse(await fs.readFile(getCatalogPath(), 'utf8'));
  const byId = new Map(items.map((it) => [it.id, it]));
  for (const it of (raw.items || [])) {
    const fresh = byId.get(it.id);
    if (fresh && fresh.cover) it.cover = fresh.cover;
  }
  raw.generatedAt = new Date().toISOString();
  await fs.writeFile(getCatalogPath(), JSON.stringify(raw, null, 2), 'utf8');

  console.log('---');
  console.log(`Capas geradas: ${done} | já existiam: ${skipped} | falhas: ${failed}`);
  console.log(`Catálogo atualizado: ${getCatalogPath()}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
