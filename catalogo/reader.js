const STORE_KEY = 'hqflix.v1';
const PREFS_KEY = 'hqflix.reader.v1';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));

function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
function pad2(n) { return String(n).padStart(2, '0'); }

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function loadStore() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY));
    if (raw && typeof raw === 'object') {
      return {
        favs: Array.isArray(raw.favs) ? raw.favs : [],
        recent: Array.isArray(raw.recent) ? raw.recent : [],
        progress: raw.progress && typeof raw.progress === 'object' ? raw.progress : {},
        notes: raw.notes && typeof raw.notes === 'object' ? raw.notes : {},
        bookmarks: raw.bookmarks && typeof raw.bookmarks === 'object' ? raw.bookmarks : {},
      };
    }
  } catch { /* ignore */ }
  return { favs: [], recent: [], progress: {}, notes: {}, bookmarks: {} };
}
function saveStore() { localStorage.setItem(STORE_KEY, JSON.stringify(store)); }

function loadPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY));
    if (raw && typeof raw === 'object') return raw;
  } catch { /* ignore */ }
  return {};
}
function savePrefs() { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); }

function toast(msg) {
  const wrap = $('#toastWrap');
  if (!wrap) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .2s ease'; }, 1800);
  setTimeout(() => el.remove(), 2100);
}

function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (!n) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let v = n;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  const digits = v >= 100 || i === 0 ? 0 : v >= 10 ? 1 : 2;
  return `${v.toFixed(digits)} ${units[i]}`;
}

function coverUrl(item) {
  if (!item || !item.cover) return null;
  const c = String(item.cover).replace(/^\/+/, '');
  if (!c) return null;
  return c.startsWith('catalogo/') ? c.replace(/^catalogo\//, '') : c;
}

function seriesAccent(series) {
  const s = String(series || '').toLowerCase();
  if (s.includes('action')) return ['#ffb347', '#ff5e62'];
  if (s.includes('detective')) return ['#7aa7ff', '#4de1c1'];
  if (s.includes('new fun')) return ['#f7c86a', '#f05a7e'];
  return ['#8fb3ff', '#ff8a3d'];
}

function prettyIssue(item) {
  if (item?.issueLabel) return String(item.issueLabel).startsWith('#') ? item.issueLabel : `#${item.issueLabel}`;
  if (item?.issue == null) return '';
  return `#${item.issue}`;
}

function getId() {
  const u = new URL(window.location.href);
  return (u.searchParams.get('id') || '').trim();
}

function apiBase() {
  // works when served by our node server; also works if base tag points to /catalogo/
  return window.location.origin;
}

function pageImageUrl(id, page1) {
  return `${apiBase()}/api/read/${encodeURIComponent(id)}/page/${page1}`;
}

function metaUrl(id) {
  return `${apiBase()}/api/read/${encodeURIComponent(id)}/meta`;
}

const store = loadStore();
const prefs = loadPrefs();

const state = {
  id: getId(),
  meta: null,
  total: 0,
  page: 1, // 1-based
  fit: prefs.fit || 'screen',
  mode: prefs.mode || 'single', // single | double
  zoom: Number.isFinite(Number(prefs.zoom)) ? clamp(Number(prefs.zoom), 50, 250) : 100,
  rotation: 0,
  panel: false,
  panelTab: 'info',
  fullscreen: false,
  pseudoFullscreen: false,
  loading: false,
  pendingToken: 0,
  thumbsBuilt: false,
  saveTimer: null,
};

const els = {
  app: $('#app'),
  backBtn: $('#backBtn'),
  seriesLabel: $('#seriesLabel'),
  titleLabel: $('#titleLabel'),
  pageCurrent: $('#pageCurrent'),
  pageTotal: $('#pageTotal'),
  savePill: $('#savePill'),
  saveDot: $('#saveDot'),
  saveText: $('#saveText'),
  btnBookmark: $('#btnBookmark'),
  btnFullscreen: $('#btnFullscreen'),
  btnPanel: $('#btnPanel'),
  fsHud: $('#fsHud'),
  fsPrev: $('#fsPrev'),
  fsNext: $('#fsNext'),
  fsExit: $('#fsExit'),
  fsPageLabel: $('#fsPageLabel'),
  stage: $('#stage'),
  stageWrap: $('#stageWrap'),
  spread: $('#spread'),
  slotA: $('#slotA'),
  slotB: $('#slotB'),
  imgA: $('#imgA'),
  imgB: $('#imgB'),
  skeletonA: $('#skeletonA'),
  skeletonB: $('#skeletonB'),
  pageLoading: $('#pageLoading'),
  zonePrev: $('#zonePrev'),
  zoneNext: $('#zoneNext'),
  stageState: $('#stageState'),
  stageStateTitle: $('#stageStateTitle'),
  stageStateMsg: $('#stageStateMsg'),
  stageStateIcon: $('#stageStateIcon'),
  btnRetry: $('#btnRetry'),
  btnPrev: $('#btnPrev'),
  btnNext: $('#btnNext'),
  pageSlider: $('#pageSlider'),
  pageInput: $('#pageInput'),
  scrubberHint: $('#scrubberHint'),
  progressPct: $('#progressPct'),
  btnZoomOut: $('#btnZoomOut'),
  btnZoomIn: $('#btnZoomIn'),
  btnZoomReset: $('#btnZoomReset'),
  zoomLabel: $('#zoomLabel'),
  fitSelect: $('#fitSelect'),
  modeSelect: $('#modeSelect'),
  btnRotate: $('#btnRotate'),
  btnHelp: $('#btnHelp'),
  sidePanel: $('#sidePanel'),
  btnClosePanel: $('#btnClosePanel'),
  thumbs: $('#thumbs'),
  bookmarksList: $('#bookmarksList'),
  bookmarksEmpty: $('#bookmarksEmpty'),
  btnAddBookmarkHere: $('#btnAddBookmarkHere'),
  infoCover: $('#infoCover'),
  infoSeries: $('#infoSeries'),
  infoTitle: $('#infoTitle'),
  infoSub: $('#infoSub'),
  infoSynopsis: $('#infoSynopsis'),
  infoFormat: $('#infoFormat'),
  infoSize: $('#infoSize'),
  infoPages: $('#infoPages'),
  infoProgress: $('#infoProgress'),
  btnMarkRead: $('#btnMarkRead'),
  btnMarkReadLabel: $('#btnMarkReadLabel'),
  helpOverlay: $('#helpOverlay'),
  btnCloseHelp: $('#btnCloseHelp'),
};

function setSaveStatus(kind, text) {
  els.savePill.classList.remove('saving', 'error');
  if (kind) els.savePill.classList.add(kind);
  els.saveText.textContent = text;
}

function scheduleSaveDone() {
  clearTimeout(state.saveTimer);
  setSaveStatus('saving', 'Salvando...');
  state.saveTimer = setTimeout(() => setSaveStatus('', 'Progresso salvo'), 350);
}

function persistProgress() {
  if (!state.meta || !state.total) return;
  const prev = store.progress[state.id] && typeof store.progress[state.id] === 'object' ? store.progress[state.id] : {};
  const completed = !!prev.completed || (state.page >= state.total);
  store.progress[state.id] = {
    ...prev,
    page: state.page,
    total: state.total,
    pct: Math.max(0, Math.min(100, (state.page / state.total) * 100)),
    completed,
    updatedAt: Date.now(),
  };
  // recent
  store.recent = [state.id, ...(store.recent || []).filter((x) => x !== state.id)].slice(0, 30);
  saveStore();
  scheduleSaveDone();
  syncProgressUI();
}

function markCompleted(val) {
  if (!state.meta) return;
  const prev = store.progress[state.id] && typeof store.progress[state.id] === 'object' ? store.progress[state.id] : {};
  const next = { ...prev, total: state.total || prev.total || 0, updatedAt: Date.now() };
  if (val) {
    next.completed = true;
    next.page = state.total || next.page || 0;
    next.pct = 100;
  } else {
    next.completed = false;
    next.pct = state.total ? Math.max(0, Math.min(100, (state.page / state.total) * 100)) : 0;
  }
  store.progress[state.id] = next;
  store.recent = [state.id, ...(store.recent || []).filter((x) => x !== state.id)].slice(0, 30);
  saveStore();
  syncProgressUI();
  toast(val ? 'Marcada como conclu?da.' : 'Marcada como n?o conclu?da.');
}

function syncProgressUI() {
  const p = store.progress[state.id];
  const pct = p && p.completed ? 100 : (state.total ? Math.round((state.page / state.total) * 100) : 0);
  els.progressPct.textContent = pct + '%';
  els.infoProgress.textContent = p?.completed ? 'Conclu?da' : (state.page > 0 ? `P?gina ${state.page} de ${state.total} (${pct}%)` : 'N?o iniciado');
  const completed = !!p?.completed;
  els.btnMarkReadLabel.textContent = completed ? 'Marcar como n?o conclu?da' : 'Marcar como conclu?da';
  els.btnMarkRead.classList.toggle('is-completed', completed);
}

function getBookmarks() {
  const list = store.bookmarks && Array.isArray(store.bookmarks[state.id]) ? store.bookmarks[state.id] : [];
  return list.slice().sort((a, b) => (a.page || 0) - (b.page || 0));
}
function setBookmarks(list) {
  if (!store.bookmarks || typeof store.bookmarks !== 'object') store.bookmarks = {};
  store.bookmarks[state.id] = list;
  saveStore();
}
function isBookmarked(page) {
  return getBookmarks().some((b) => b.page === page);
}
function toggleBookmark(page = state.page) {
  const list = getBookmarks();
  const idx = list.findIndex((b) => b.page === page);
  if (idx >= 0) {
    list.splice(idx, 1);
    setBookmarks(list);
    toast(`Marcador removido da p?gina ${page}.`);
  } else {
    list.push({ page, label: `P?gina ${page}`, createdAt: Date.now() });
    setBookmarks(list);
    toast(`P?gina ${page} marcada.`);
  }
  renderBookmarks();
  syncBookmarkButton();
}
function removeBookmark(page) {
  setBookmarks(getBookmarks().filter((b) => b.page !== page));
  renderBookmarks();
  syncBookmarkButton();
}
function syncBookmarkButton() {
  const on = isBookmarked(state.page);
  els.btnBookmark.classList.toggle('active', on);
  els.btnBookmark.setAttribute('aria-pressed', on ? 'true' : 'false');
  els.btnBookmark.title = on ? 'Remover marcador (B)' : 'Adicionar marcador (B)';
  const path = els.btnBookmark.querySelector('path');
  if (path) path.setAttribute('fill', on ? 'currentColor' : 'none');
}

function renderBookmarks() {
  const list = getBookmarks();
  els.bookmarksList.innerHTML = '';
  els.bookmarksEmpty.style.display = list.length ? 'none' : 'block';
  for (const b of list) {
    const row = document.createElement('div');
    row.className = 'bookmark-item';
    row.tabIndex = 0;
    row.setAttribute('role', 'button');
    row.dataset.page = String(b.page);
    row.innerHTML = `
      <span class="bookmark-page">${b.page}</span>
      <span class="bookmark-label">${escapeHtml(b.label || ('P?gina ' + b.page))}</span>
      <button class="bookmark-del" type="button" aria-label="Remover marcador da p?gina ${b.page}" data-del="${b.page}">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>`;
    row.addEventListener('click', (e) => {
      const del = e.target.closest('[data-del]');
      if (del) { e.preventDefault(); e.stopPropagation(); removeBookmark(Number(del.dataset.del)); return; }
      goToPage(Number(row.dataset.page));
    });
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goToPage(Number(row.dataset.page)); }
    });
    els.bookmarksList.appendChild(row);
  }
}

function updateDocumentTitle() {
  if (!state.meta) return;
  const label = state.meta.issueLabel ? (' #' + String(state.meta.issueLabel).replace(/^#/, '')) : (state.meta.issue != null ? ' #' + state.meta.issue : '');
  document.title = `${state.meta.series || 'HQ'}${label} - p.${state.page} | HQflix`;
}

function syncTop() {
  els.pageCurrent.textContent = String(state.page);
  els.pageTotal.textContent = String(state.total || '-');
  els.pageSlider.max = String(Math.max(1, state.total));
  els.pageSlider.value = String(state.page);
  els.pageInput.max = String(Math.max(1, state.total));
  els.pageInput.value = String(state.page);
  const pct = state.total > 1 ? ((state.page - 1) / (state.total - 1)) * 100 : 0;
  els.pageSlider.style.setProperty('--p', pct + '%');
  const atStart = state.page <= 1;
  const atEnd = state.page >= state.total;
  els.btnPrev.disabled = atStart;
  els.btnNext.disabled = atEnd;
  els.zonePrev.disabled = atStart;
  els.zoneNext.disabled = atEnd;
  if (els.fsPageLabel) els.fsPageLabel.textContent = `${state.page} / ${state.total || '-'}`;
  if (els.fsPrev) els.fsPrev.disabled = atStart;
  if (els.fsNext) els.fsNext.disabled = atEnd;
  syncBookmarkButton();
  syncProgressUI();
  updateDocumentTitle();
}

function setLoading(on) {
  state.loading = on;
  els.pageLoading.classList.toggle('show', on);
}

function showStageError(title, msg) {
  els.stageState.hidden = false;
  els.stageStateTitle.textContent = title;
  els.stageStateMsg.textContent = msg;
}
function hideStageError() {
  els.stageState.hidden = true;
}

function applyLayout() {
  els.spread.dataset.fit = state.fit;
  els.spread.dataset.mode = state.mode;
  els.fitSelect.value = state.fit;
  els.modeSelect.value = state.mode;
  els.zoomLabel.textContent = state.zoom + '%';

  // Zoom via transform for fine control. Keep fit modes as base.
  const z = state.zoom / 100;
  els.spread.style.transform = z === 1 ? '' : `scale(${z})`;
  // When zoomed in or using scrollable fits, allow scrolling
  const scrollable = z > 1 || state.fit === 'width' || state.fit === 'original' || state.fit === 'height';
  els.stage.style.overflow = scrollable ? 'auto' : 'hidden';
  els.stage.style.alignItems = (state.fit === 'width' || state.fit === 'original') ? 'flex-start' : 'center';
  els.stage.style.justifyContent = 'center';

  // In double mode show slot B
  const double = state.mode === 'double';
  els.slotB.hidden = !double;
}

function pagesForCurrent() {
  if (state.mode !== 'double' || state.total <= 1) return [state.page];
  // If on page 1, show alone (cover). Otherwise show pairs.
  if (state.page === 1) return [1];
  // make even/odd pair starting at current's pair
  const left = state.page % 2 === 0 ? state.page : state.page - 1;
  const right = left + 1;
  const pages = [left];
  if (right <= state.total) pages.push(right);
  return pages;
}

function normalizePageForMode(p) {
  p = clamp(p, 1, Math.max(1, state.total));
  if (state.mode !== 'double') return p;
  if (p <= 1) return 1;
  // snap to pair start (even page)
  return p % 2 === 0 ? p : p - 1;
}

function preloadAround(page) {
  const targets = new Set();
  for (let d = 1; d <= 3; d++) {
    const a = page + d;
    const b = page - d;
    if (a <= state.total) targets.add(a);
    if (b >= 1) targets.add(b);
  }
  // also preload pair partner
  if (state.mode === 'double') {
    const pair = pagesForCurrent();
    if (pair[1]) targets.add(pair[1] + 1);
  }
  for (const n of targets) {
    const img = new Image();
    img.decoding = 'async';
    img.src = pageImageUrl(state.id, n);
  }
}

function setImg(el, skeleton, url, alt) {
  return new Promise((resolve) => {
    skeleton.classList.add('show');
    el.classList.add('loading');
    el.classList.remove('error');
    el.alt = alt;

    const done = (ok) => {
      el.classList.remove('loading');
      skeleton.classList.remove('show');
      if (!ok) el.classList.add('error');
      resolve(ok);
    };

    // Avoid showing stale image while loading
    const onLoad = () => { cleanup(); done(true); };
    const onError = () => { cleanup(); done(false); };
    const cleanup = () => {
      el.removeEventListener('load', onLoad);
      el.removeEventListener('error', onError);
    };

    el.addEventListener('load', onLoad);
    el.addEventListener('error', onError);

    // cache-bust not needed; we want browser cache
    if (el.src === url && el.complete && el.naturalWidth > 0) {
      cleanup();
      done(true);
      return;
    }
    el.src = url;
  });
}

async function renderCurrentPage() {
  if (!state.meta) return;
  hideStageError();
  const token = ++state.pendingToken;
  const pages = pagesForCurrent();
  const pA = pages[0];
  const pB = pages[1] || null;

  setLoading(true);
  syncTop();
  applyLayout();

  const jobs = [];
  jobs.push(setImg(els.imgA, els.skeletonA, pageImageUrl(state.id, pA), `P?gina ${pA} de ${state.total}`));
  if (pB) {
    els.slotB.hidden = false;
    jobs.push(setImg(els.imgB, els.skeletonB, pageImageUrl(state.id, pB), `P?gina ${pB} de ${state.total}`));
  } else {
    els.imgB.removeAttribute('src');
    els.skeletonB.classList.remove('show');
    els.slotB.hidden = state.mode !== 'double' ? true : true; // hide when no partner
  }

  const results = await Promise.all(jobs);
  if (token !== state.pendingToken) return; // stale
  setLoading(false);

  if (results.some((ok) => !ok)) {
    // If both failed, show error
    const allFailed = results.every((ok) => !ok);
    if (allFailed) {
      showStageError('N?o foi poss?vel carregar esta p?gina', 'O arquivo pode estar indispon?vel ou corrompido. Tente novamente.');
      setSaveStatus('error', 'Erro ao carregar');
      return;
    }
  }

  persistProgress();
  preloadAround(pA);
  highlightThumb();
}

function scrollStageToTop() {
  els.stage.scrollTop = 0;
  els.stage.scrollLeft = 0;
}

function goToPage(n, opts = {}) {
  if (!state.total) return;
  const next = normalizePageForMode(Number(n));
  if (!Number.isFinite(next)) return;
  state.page = next;
  scrollStageToTop();
  renderCurrentPage();
  if (opts.focusStage) els.stage.focus?.();
}

function nextPage() {
  if (!state.total) return;
  if (state.mode === 'double') {
    if (state.page === 1) return goToPage(2);
    const pair = pagesForCurrent();
    const last = pair[pair.length - 1];
    if (last >= state.total) return;
    return goToPage(last + 1);
  }
  if (state.page < state.total) goToPage(state.page + 1);
}

function prevPage() {
  if (!state.total) return;
  if (state.mode === 'double') {
    if (state.page <= 1) return;
    if (state.page === 2) return goToPage(1);
    const left = state.page % 2 === 0 ? state.page : state.page - 1;
    return goToPage(Math.max(1, left - 2));
  }
  if (state.page > 1) goToPage(state.page - 1);
}

function setFit(fit) {
  state.fit = fit;
  prefs.fit = fit;
  savePrefs();
  applyLayout();
}
function setMode(mode) {
  state.mode = mode;
  prefs.mode = mode;
  savePrefs();
  state.page = normalizePageForMode(state.page);
  applyLayout();
  renderCurrentPage();
}
function setZoom(z) {
  state.zoom = clamp(Math.round(z), 50, 250);
  prefs.zoom = state.zoom;
  savePrefs();
  applyLayout();
}
function stepZoom(delta) { setZoom(state.zoom + delta); }
function resetZoom() { setZoom(100); }

function rotate() {
  state.rotation = (state.rotation + 90) % 360;
  els.imgA.style.transform = state.rotation ? `rotate(${state.rotation}deg)` : '';
  els.imgB.style.transform = state.rotation ? `rotate(${state.rotation}deg)` : '';
}

let _fsHudTimer = null;
function showFsHud() {
  if (!els.fsHud || !state.fullscreen) return;
  els.fsHud.classList.add('show');
  els.fsHud.classList.remove('hide');
  clearTimeout(_fsHudTimer);
  _fsHudTimer = setTimeout(() => {
    if (!state.fullscreen) return;
    // keep visible if focus is inside HUD
    if (els.fsHud.contains(document.activeElement)) return;
    els.fsHud.classList.remove('show');
    els.fsHud.classList.add('hide');
  }, 2200);
}
function hideFsHud() {
  if (!els.fsHud) return;
  els.fsHud.classList.remove('show');
  els.fsHud.classList.add('hide');
}

function toggleFullscreen() {
  const doc = document;
  const el = document.documentElement;
  const canNative = !!(el.requestFullscreen || el.webkitRequestFullscreen);
  if (canNative) {
    if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
      const p = el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen();
      if (p && typeof p.catch === 'function') p.catch(() => { state.pseudoFullscreen = !state.pseudoFullscreen; syncFullscreenIcon(); });
    } else {
      const p = doc.exitFullscreen ? doc.exitFullscreen() : doc.webkitExitFullscreen?.();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  } else {
    // Fallback (e.g. some mobile browsers): pseudo-fullscreen
    state.pseudoFullscreen = !state.pseudoFullscreen;
    syncFullscreenIcon();
  }
}
function syncFullscreenIcon() {
  const on = !!(document.fullscreenElement || document.webkitFullscreenElement || state.pseudoFullscreen);
  state.fullscreen = on;
  els.app.classList.toggle('is-fullscreen', on);
  els.btnFullscreen.classList.toggle('active', on);
  els.btnFullscreen.setAttribute('aria-pressed', on ? 'true' : 'false');
  if (on) {
    // maximize reading area
    closePanel();
    if (state.fit !== 'screen' && state.fit !== 'width') setFit('screen');
    showFsHud();
  } else {
    hideFsHud();
  }
  // re-apply layout after chrome changes size
  requestAnimationFrame(() => applyLayout());
}

function openPanel(tab) {
  state.panel = true;
  els.app.dataset.panel = 'open';
  els.btnPanel.setAttribute('aria-expanded', 'true');
  els.sidePanel.setAttribute('aria-hidden', 'false');
  if (tab) switchTab(tab);
  if (state.panelTab === 'pages') ensureThumbs();
}
function closePanel() {
  state.panel = false;
  els.app.dataset.panel = 'closed';
  els.btnPanel.setAttribute('aria-expanded', 'false');
  els.sidePanel.setAttribute('aria-hidden', 'true');
}
function togglePanel(tab) {
  if (state.panel && (!tab || state.panelTab === tab)) closePanel();
  else openPanel(tab || state.panelTab);
}

function switchTab(tab) {
  state.panelTab = tab;
  $$('.panel-tab').forEach((btn) => {
    const on = btn.dataset.tab === tab;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
    btn.tabIndex = on ? 0 : -1;
  });
  $$('.panel-pane').forEach((pane) => {
    const on = pane.id === 'tab' + tab.charAt(0).toUpperCase() + tab.slice(1);
    pane.classList.toggle('active', on);
    pane.hidden = !on;
  });
  if (tab === 'pages') ensureThumbs();
}

function ensureThumbs() {
  if (state.thumbsBuilt || !state.total) return;
  state.thumbsBuilt = true;
  const frag = document.createDocumentFragment();
  // Render lazily in chunks to keep UI responsive
  const batch = 24;
  let i = 1;
  function renderBatch() {
    const end = Math.min(state.total, i + batch - 1);
    for (; i <= end; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'thumb';
      btn.dataset.page = String(i);
      btn.setAttribute('aria-label', `Ir para p?gina ${i}`);
      btn.innerHTML = `
        <div class="thumb-img-wrap">
          <img loading="lazy" decoding="async" src="${pageImageUrl(state.id, i)}" alt="Miniatura da p?gina ${i}">
        </div>
        <span class="thumb-num">${i}</span>`;
      btn.addEventListener('click', () => goToPage(i));
      frag.appendChild(btn);
    }
    els.thumbs.appendChild(frag);
    highlightThumb();
    if (i <= state.total) {
      // schedule next batch
      (window.requestIdleCallback || ((fn) => setTimeout(fn, 16)))(renderBatch);
    }
  }
  renderBatch();
}

function highlightThumb() {
  if (!state.thumbsBuilt) return;
  const pages = new Set(pagesForCurrent());
  $$('.thumb', els.thumbs).forEach((el) => {
    const p = Number(el.dataset.page);
    const on = pages.has(p);
    el.classList.toggle('active', on);
    if (on) {
      // keep active thumb visible when panel open
      // but don't be aggressive
    }
  });
}

function renderMeta() {
  const m = state.meta;
  const issue = m.issueLabel ? ('#' + String(m.issueLabel).replace(/^#/, '')) : (m.issue != null ? ('#' + m.issue) : '');
  const title = m.title || ((m.series || 'HQ') + (issue ? ' ' + issue : ''));
  els.seriesLabel.textContent = m.series || 'HQ';
  els.titleLabel.textContent = title;
  els.infoSeries.textContent = m.series || 'HQ';
  els.infoTitle.textContent = title;
  const subParts = [];
  if (issue) subParts.push(issue);
  if (m.year) subParts.push(String(m.year));
  if (m.section) subParts.push(String(m.section));
  els.infoSub.textContent = subParts.join(' • ') || '—';
  els.infoSynopsis.textContent = m.synopsis || 'Sem sinopse cadastrada para esta edição.';
  els.infoFormat.textContent = (m.format || m.archiveType || '—').toString().toUpperCase();
  els.infoSize.textContent = formatBytes(m.size);
  els.infoPages.textContent = String(state.total || 0);

  // cover
  const url = coverUrl(m);
  const [a,b] = seriesAccent(m.series);
  if (url) {
    els.infoCover.innerHTML = `<img src="${escapeHtml(url)}" alt="Capa de ${escapeHtml(title)}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="cover-fallback" style="display:none;background:linear-gradient(180deg,${a}33,#111 85%)"><span style="font-size:12px;font-weight:800;letter-spacing:.12em;color:rgba(255,255,255,.75);text-transform:uppercase">${escapeHtml(m.series||'HQ')}</span><span style="font-family:'Barlow Condensed',sans-serif;font-size:56px;font-weight:800;line-height:.9;margin-top:auto">${escapeHtml(issue||'HQ')}</span><span style="color:rgba(255,255,255,.7);font-weight:700;margin-top:8px">${escapeHtml(String(m.year||''))}</span></div>`;
  } else {
    els.infoCover.innerHTML = `<div class="cover-fallback" style="background:linear-gradient(180deg,${a}55,${b}22 45%, #111 100%)"><span style="font-size:12px;font-weight:800;letter-spacing:.12em;color:rgba(255,255,255,.75);text-transform:uppercase">${escapeHtml(m.series||'HQ')}</span><span style="font-family:'Barlow Condensed',sans-serif;font-size:56px;font-weight:800;line-height:.9;margin-top:auto">${escapeHtml(issue||'HQ')}</span><span style="color:rgba(255,255,255,.7);font-weight:700;margin-top:8px">${escapeHtml(String(m.year||''))}</span></div>`;
  }
}

function showHelp(show) {
  els.helpOverlay.hidden = !show;
  els.helpOverlay.setAttribute('aria-hidden', show ? 'false' : 'true');
}
function toggleHelp() { showHelp(els.helpOverlay.hidden); }

function isTypingContext(target) {
  if (!target) return false;
  const tag = (target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if (target.isContentEditable) return true;
  return false;
}

function wireEvents() {
  els.btnPrev.addEventListener('click', prevPage);
  els.btnNext.addEventListener('click', nextPage);
  els.zonePrev.addEventListener('click', prevPage);
  els.zoneNext.addEventListener('click', nextPage);

  els.pageSlider.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    els.pageCurrent.textContent = String(v);
    const pct = state.total > 1 ? ((v - 1) / (state.total - 1)) * 100 : 0;
    els.pageSlider.style.setProperty('--p', pct + '%');
  });
  els.pageSlider.addEventListener('change', (e) => goToPage(Number(e.target.value)));

  const commitPageInput = () => {
    const v = Number(els.pageInput.value);
    if (Number.isFinite(v)) goToPage(v);
    else els.pageInput.value = String(state.page);
  };
  els.pageInput.addEventListener('change', commitPageInput);
  els.pageInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); commitPageInput(); els.pageInput.blur(); }
  });

  els.btnZoomIn.addEventListener('click', () => stepZoom(10));
  els.btnZoomOut.addEventListener('click', () => stepZoom(-10));
  els.btnZoomReset.addEventListener('click', resetZoom);

  els.fitSelect.addEventListener('change', (e) => setFit(e.target.value));
  els.modeSelect.addEventListener('change', (e) => setMode(e.target.value));
  els.btnRotate.addEventListener('click', rotate);

  els.btnFullscreen.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', syncFullscreenIcon);
  document.addEventListener('webkitfullscreenchange', syncFullscreenIcon);

  // Fullscreen HUD
  if (els.fsPrev) els.fsPrev.addEventListener('click', (e) => { e.stopPropagation(); prevPage(); showFsHud(); });
  if (els.fsNext) els.fsNext.addEventListener('click', (e) => { e.stopPropagation(); nextPage(); showFsHud(); });
  if (els.fsExit) els.fsExit.addEventListener('click', (e) => { e.stopPropagation(); toggleFullscreen(); });
  const revealHud = () => { if (state.fullscreen) showFsHud(); };
  ['mousemove','pointermove','touchstart','click'].forEach(evt => {
    els.stageWrap.addEventListener(evt, revealHud, { passive: true });
  });

  els.btnPanel.addEventListener('click', () => togglePanel());
  els.btnClosePanel.addEventListener('click', closePanel);
  $$('.panel-tab').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));

  els.btnBookmark.addEventListener('click', () => toggleBookmark());
  els.btnAddBookmarkHere.addEventListener('click', () => toggleBookmark());

  els.btnMarkRead.addEventListener('click', () => {
    const p = store.progress[state.id];
    markCompleted(!(p && p.completed));
  });

  els.btnHelp.addEventListener('click', toggleHelp);
  els.btnCloseHelp.addEventListener('click', () => showHelp(false));
  els.helpOverlay.addEventListener('click', (e) => { if (e.target === els.helpOverlay) showHelp(false); });

  els.btnRetry.addEventListener('click', () => renderCurrentPage());

  // keyboard
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented) return;
    if (isTypingContext(e.target)) return;

    if (!els.helpOverlay.hidden && e.key === 'Escape') { e.preventDefault(); showHelp(false); return; }
    if (!els.helpOverlay.hidden) return;

    const key = e.key.toLowerCase();
    if (key === 'arrowright' || key === 'pagedown' || (key === ' ' && !e.shiftKey)) { e.preventDefault(); nextPage(); return; }
    if (key === 'arrowleft' || key === 'pageup' || (key === ' ' && e.shiftKey)) { e.preventDefault(); prevPage(); return; }
    if (key === 'home') { e.preventDefault(); goToPage(1); return; }
    if (key === 'end') { e.preventDefault(); goToPage(state.total); return; }
    if (key === '+' || key === '=') { e.preventDefault(); stepZoom(10); return; }
    if (key === '-' || key === '_') { e.preventDefault(); stepZoom(-10); return; }
    if (key === '0') { e.preventDefault(); resetZoom(); return; }
    if (key === 'f') { e.preventDefault(); toggleFullscreen(); return; }
    if (key === 'd') { e.preventDefault(); setMode(state.mode === 'double' ? 'single' : 'double'); return; }
    if (key === 's') { e.preventDefault(); cycleFit(); return; }
    if (key === 'r') { e.preventDefault(); rotate(); return; }
    if (key === 'b') { e.preventDefault(); toggleBookmark(); return; }
    if (key === 'i') { e.preventDefault(); togglePanel(); return; }
    if (key === 'g') { e.preventDefault(); els.pageInput.focus(); els.pageInput.select(); return; }
    if (key === '?' ) { e.preventDefault(); toggleHelp(); return; }
    if (key === 'escape') {
      if (state.panel) { e.preventDefault(); closePanel(); return; }
      if (state.fullscreen) { e.preventDefault(); toggleFullscreen(); return; }
      window.location.href = 'index.html';
    }
  });

  // Wheel zoom with ctrl
  els.stage.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    stepZoom(e.deltaY < 0 ? 10 : -10);
  }, { passive: false });

  // Touch swipe
  let touch = null;
  els.stage.addEventListener('touchstart', (e) => {
    if (!e.changedTouches || e.changedTouches.length !== 1) return;
    const t = e.changedTouches[0];
    touch = { x: t.clientX, y: t.clientY, time: Date.now() };
  }, { passive: true });
  els.stage.addEventListener('touchend', (e) => {
    if (!touch || !e.changedTouches || e.changedTouches.length !== 1) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touch.x;
    const dy = t.clientY - touch.y;
    const dt = Date.now() - touch.time;
    touch = null;
    if (dt > 700) return;
    if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    if (dx < 0) nextPage(); else prevPage();
  }, { passive: true });
}

function cycleFit() {
  const order = ['screen', 'width', 'height', 'original'];
  const idx = order.indexOf(state.fit);
  setFit(order[(idx + 1) % order.length]);
  toast('Ajuste: ' + labelFit(state.fit));
}
function labelFit(fit) {
  return ({ screen: 'Tela inteira', width: 'Largura', height: 'Altura', original: 'Original' })[fit] || fit;
}

async function init() {
  try {
    if (!state.id) {
      showStageError('Nenhuma HQ selecionada', 'Abra uma HQ pelo catálogo para começar a leitura.');
      els.seriesLabel.textContent = 'Leitor';
      els.titleLabel.textContent = 'Nenhuma HQ selecionada';
      return;
    }

    applyLayout();
    wireEvents();
    setSaveStatus('', 'Carregando...');

    const res = await fetch(metaUrl(state.id), { headers: { 'Accept': 'application/json' } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || ('Erro HTTP ' + res.status));

    state.meta = data;
    state.total = Number(data.totalPages) || 0;
    if (!state.total) throw new Error('Esta HQ não possui páginas legíveis.');

    // restore progress
    const p = store.progress[state.id];
    if (p && Number.isFinite(Number(p.page)) && Number(p.page) >= 1) {
      state.page = clamp(Number(p.page), 1, state.total);
    } else {
      state.page = 1;
    }
    state.page = normalizePageForMode(state.page);

    // clamp prefs
    state.fit = ['screen','width','height','original'].includes(state.fit) ? state.fit : 'screen';
    state.mode = ['single','double'].includes(state.mode) ? state.mode : 'single';
    state.zoom = clamp(Number(state.zoom) || 100, 50, 250);

    renderMeta();
    applyLayout();
    renderBookmarks();
    syncBookmarkButton();
    syncTop();
    setSaveStatus('', 'Pronto');

    await renderCurrentPage();
  } catch (err) {
    console.error('[reader] init error', err);
    showStageError('Não foi possível abrir esta HQ', err?.message || 'Erro desconhecido.');
    setSaveStatus('error', 'Erro');
  }
}

init();
