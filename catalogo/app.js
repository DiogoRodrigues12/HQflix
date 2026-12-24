/* HQflix catalog app */
const STORE_KEY = 'hqflix.v1';

window.addEventListener('error', (e) => {
  try {
    const box = document.getElementById('catalogRows');
    if (box && !box.dataset.rendered) {
      box.innerHTML = '<div class="empty-state" style="display:flex"><div class="empty-icon">!</div><h3>Erro no script</h3><p>' + String((e && e.message) || e).replace(/[&<>]/g,'') + '</p><p style="margin-top:8px;color:#888;font-size:12px">' + String((e && e.filename) || '') + ':' + String((e && e.lineno) || '') + '</p></div>';
    }
  } catch (_) {}
});
window.addEventListener('unhandledrejection', (e) => {
  try {
    const box = document.getElementById('catalogRows');
    if (box && !box.dataset.rendered) {
      const msg = (e && e.reason && (e.reason.message || e.reason)) || 'Promise rejeitada';
      box.innerHTML = '<div class="empty-state" style="display:flex"><div class="empty-icon">!</div><h3>Erro ao carregar</h3><p>' + String(msg).replace(/[&<>]/g,'') + '</p></div>';
    }
  } catch (_) {}
});
const $ = (s, el=document) => el.querySelector(s);
const $$ = (s, el=document) => Array.from(el.querySelectorAll(s));
const state = { data:null, items:[], byId:new Map(), sections:[], route:'home', search:'', filterSeries:'all', filterSection:'all', filterStatus:'all', sort:'recommended', modalItem:null, heroIndex:0, heroItems:[], heroTimer:null };

function loadStore(){ try { return JSON.parse(localStorage.getItem(STORE_KEY)) || { favs:[], recent:[], progress:{}, notes:{}, bookmarks:{} }; } catch { return { favs:[], recent:[], progress:{}, notes:{}, bookmarks:{} }; } }
const store = loadStore();
function saveStore(){ localStorage.setItem(STORE_KEY, JSON.stringify(store)); }

function escapeHtml(s){ return String(s??'').replace(/[&<>"']/g, c=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }
function normalize(s){ return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''); }
function fmtBytes(n){ if(n==null||isNaN(n)) return '—'; const u=['B','KB','MB','GB']; let i=0,v=Number(n); while(v>=1024&&i<u.length-1){v/=1024;i++;} return (i===0?v:v.toFixed(v>=100?0:v>=10?1:2))+' '+u[i]; }
function coverUrl(item){ if(!item||!item.cover) return null; return item.cover.startsWith('covers/') ? item.cover : ('covers/'+item.cover); }
function seriesAccent(series){ if(series==='Action Comics') return ['#4da3ff','#ff5a3d']; if(series==='Detective Comics') return ['#7c6cff','#4dd2ff']; if(series==='New Fun') return ['#ffb347','#ff5e7e']; return ['#ff3d5a','#ff8a3d']; }
function prettyIssue(it){ return it.isAnnual ? ('Annual '+(it.year||'')) : ('#'+it.issueLabel); }
function getProgress(id){ return store.progress[id] || null; }
function isFav(id){ return (store.favs||[]).includes(id); }
function setFav(id,val){ const i=store.favs.indexOf(id); if(val && i===-1) store.favs.push(id); if(!val && i!==-1) store.favs.splice(i,1); saveStore(); }
function toggleFav(id){ setFav(id,!isFav(id)); updateFavButtons(id); renderHome(); renderMyList(); renderLibrary(); syncModalIf(id); }
function getStatus(id){ const p=getProgress(id); if(p&&p.completed) return 'read'; if(p && ((p.page||0)>0 || (p.pct||0)>0)) return 'reading'; return 'unread'; }
function statusLabel(id){ const s=getStatus(id); return s==='read'?'Concluído':s==='reading'?'Lendo':'Não lido'; }
function progressPct(id){ const p=getProgress(id); if(!p) return 0; if(p.completed) return 100; if(p.pct) return Math.max(0,Math.min(100,p.pct)); if(p.total>0) return Math.max(0,Math.min(100, ((p.page||0)/(p.total))*100)); return 0; }
function markRead(id,val=true){ const p=store.progress[id]||{page:0,total:0,pct:0,completed:false,updatedAt:0}; p.completed=!!val; if(p.completed){ p.pct=100; if(p.total && !p.page) p.page=p.total; } else if(p.pct===100){ p.pct=0; p.page=0; } p.updatedAt=Date.now(); store.progress[id]=p; saveStore(); renderHome(); renderLibrary(); renderMyList(); syncModalIf(id); }
function touchRecent(id){ store.recent=[id,...(store.recent||[]).filter(x=>x!==id)].slice(0,30); saveStore(); }
function openReader(id){ touchRecent(id); window.location.href = `reader.html?id=${encodeURIComponent(id)}`; }

function coverHTML(item, extraClass='', eager=false){
  const url = coverUrl(item);
  const [a,b] = seriesAccent(item.series);
  const safeSeries = escapeHtml(item.series.toUpperCase());
  const safeIssue = escapeHtml(prettyIssue(item));
  const safeYear = escapeHtml(String(item.year||'—'));
  if(url){
    const imgAttrs = eager ? `src="${escapeHtml(url)}" loading="eager" fetchpriority="high"` : `data-src="${escapeHtml(url)}" loading="lazy"`;
    return `<div class="cover ${extraClass}"><img ${imgAttrs} decoding="async" alt="${escapeHtml(item.title)}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="cover-fallback" style="display:none;--ph-a:${a};--ph-b:${b}"><span class="cover-fallback-series">${safeSeries}</span><span class="cover-fallback-issue">${safeIssue}</span><span class="cover-fallback-year">${safeYear}</span></div></div>`;
  }
  return `<div class="cover ${extraClass}"><div class="cover-fallback" style="--ph-a:${a};--ph-b:${b}"><span class="cover-fallback-series">${safeSeries}</span><span class="cover-fallback-issue">${safeIssue}</span><span class="cover-fallback-year">${safeYear}</span></div></div>`;
}
function badgesHTML(item, limit=2){ const b=(item.badges||[]).slice(0,limit); return b.length?`<div class="card-badges">${b.map(x=>`<span class="badge badge-sm">${escapeHtml(x)}</span>`).join('')}</div>`:''; }
function cardHTML(item, opts={}){
  const pct = progressPct(item.id);
  const fav = isFav(item.id);
  const status = getStatus(item.id);
  const [a,b] = seriesAccent(item.series);
  const meta = [item.year||'—', (item.format||'').toUpperCase()].filter(Boolean).join(' • ');
  const showProgress = pct>0 || status==='reading' || status==='read';
  return `
  <article class="card ${opts.compact?'card-compact':''}" data-id="${escapeHtml(item.id)}" tabindex="0" role="button" aria-label="Abrir detalhes de ${escapeHtml(item.title)}">
    <div class="card-cover-wrap" style="--ph-a:${a};--ph-b:${b}">
      ${coverHTML(item,'', !!opts.eager)}
      <div class="card-overlay">
        <button class="card-play" data-action="read" data-id="${escapeHtml(item.id)}" aria-label="Ler ${escapeHtml(item.title)}">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><path d="M8 5.5v13l11-6.5L8 5.5z"/></svg>
        </button>
      </div>
      <div class="card-topline">
        <span class="card-format">${escapeHtml((item.format||'').toUpperCase())}</span>
        ${fav?'<span class="card-fav" aria-label="Favorito">♥</span>':''}
      </div>
      ${showProgress?`<div class="card-progress"><span class="card-progress-bar" style="width:${pct}%"></span></div>`:''}
    </div>
    <div class="card-body">
      <p class="card-series">${escapeHtml(item.series)}</p>
      <h3 class="card-title">${escapeHtml(item.title)}</h3>
      <div class="card-meta">
        <span>${escapeHtml(meta)}</span>
        ${status!=='unread'?`<span class="card-status card-status-${status}">${escapeHtml(statusLabel(item.id))}</span>`:''}
      </div>
      ${badgesHTML(item)}
    </div>
  </article>`;
}

function getFeatured(){
  const picks = [
    'action-comics-1-1938-action-comics-001-1938-digital-shadowcat-empire',
    'detective-comics-27-1939-detective-comics-027-1939-batman-story-only-digital-monafekk-empire',
    'action-comics-1030-2021-action-comics-1030-2021-digital-blackmanta-empire',
    'detective-comics-871-2011-detective-comics-871-2011-digital-shadowcat-empire',
    'new-fun-1-1935-01-new-fun-001-1935',
    'detective-comics-1062-2022-detective-comics-1062-2022-web-covers-only-digital-empire-u-scan'
  ];
  const items = picks.map(id=>state.byId.get(id)).filter(Boolean);
  if(items.length >= 4) return items;
  const extra = state.items.filter(i=>(i.badges||[]).length && !picks.includes(i.id)).slice(0, 6-items.length);
  return [...items, ...extra].slice(0,6);
}

function renderHero(){
  const featured = getFeatured();
  if(!featured.length) return;
  state.heroItems = featured;
  state.heroIndex = ((state.heroIndex % featured.length) + featured.length) % featured.length;
  const item = featured[state.heroIndex];
  const section = state.sections.find(s=>s.id===item.section);
  const [a,b] = seriesAccent(item.series);
  const cover = coverUrl(item);
  const backdrop = $('#heroBackdropArt');
  if (backdrop) {
    const isMobile = window.matchMedia && window.matchMedia('(max-width: 860px)').matches;
    backdrop.innerHTML = (!isMobile && cover)
      ? `<img src="${escapeHtml(cover)}" alt="" class="hero-bg-img" loading="eager" decoding="async" fetchpriority="low"><div class="hero-bg-scrim"></div>`
      : `<div class="hero-bg-fallback" style="--ph-a:${a};--ph-b:${b}"></div><div class="hero-bg-scrim"></div>`;
  }
  const eyebrow = $('#heroEyebrowText'); if (eyebrow) eyebrow.textContent = section ? section.title : item.series;
  const title = $('#heroTitle'); if (title) title.textContent = item.title;
  const meta = $('#heroMeta'); if (meta) meta.innerHTML = `
    <span class="meta-pill meta-pill-accent">${escapeHtml(item.series)}</span>
    <span class="meta-pill">${escapeHtml(prettyIssue(item))}</span>
    <span class="meta-pill">${item.year||'Ano desconhecido'}</span>
    <span class="meta-pill">${escapeHtml((item.format||'').toUpperCase())}</span>`;
  const desc = $('#heroDesc'); if (desc) desc.textContent = item.synopsis || section?.description || '';
  const badges = (item.badges||[]).map(b=>`<span class="badge">${escapeHtml(b)}</span>`).join('');
  const badgesEl = $('#heroBadges'); if (badgesEl) badgesEl.innerHTML = badges;
  const readBtn = $('#heroReadBtn'); if (readBtn) readBtn.onclick = () => openReader(item.id);
  const infoBtn = $('#heroInfoBtn'); if (infoBtn) infoBtn.onclick = () => openModal(item.id);
  const _heroArt = $('#heroCoverArt');
  if (_heroArt) _heroArt.innerHTML = coverHTML(item,'hero-poster-cover',true);
  const dots = $('#heroProgress');
  if (dots) {
    dots.innerHTML = featured.map((_,i)=>`<button class="hero-dot ${i===state.heroIndex?'active':''}" data-hero="${i}" aria-label="Destaque ${i+1}"></button>`).join('');
    dots.querySelectorAll('[data-hero]').forEach(btn=>btn.onclick=()=>{ state.heroIndex=Number(btn.dataset.hero); renderHero(); startHeroAuto(); });
  }
}
function stepHero(dir=1){ const featured = state.heroItems.length?state.heroItems:getFeatured(); if(!featured.length) return; state.heroIndex = (state.heroIndex + dir + featured.length) % featured.length; renderHero(); }
function startHeroAuto(){ stopHeroAuto(); state.heroTimer = setInterval(()=>stepHero(1), 6500); }
function stopHeroAuto(){ if(state.heroTimer) clearInterval(state.heroTimer); state.heroTimer=null; }

function getContinueItems(){
  const recent = (store.recent||[]).map(id=>state.byId.get(id)).filter(Boolean);
  const inProgress = state.items.filter(i=>{ const p=getProgress(i.id); return p && !p.completed && ((p.page||0)>0 || (p.pct||0)>0); });
  const merged = []; const seen = new Set();
  for(const it of [...recent, ...inProgress]){ if(it && !seen.has(it.id)){ seen.add(it.id); merged.push(it); } }
  return merged.slice(0,18);
}
function getFavItems(){ return state.items.filter(i=>isFav(i.id)); }

function rowHTML({id,kicker,title,subtitle,items,moreRoute=null}){
  if(!items.length) return '';
  const shown = items.slice(0, 24);
  return `
  <section class="row-section" id="row-${escapeHtml(id)}">
    <div class="row-header">
      <div class="row-header-left">
        <p class="eyebrow"><span class="eyebrow-line"></span>${escapeHtml(kicker||'Coleção')}</p>
        <h2 class="row-title">${escapeHtml(title)}</h2>
        ${subtitle?`<p class="row-subtitle">${escapeHtml(subtitle)}</p>`:''}
      </div>
      <div class="row-actions">
        ${moreRoute?`<button class="btn-ghost" data-goto="${escapeHtml(moreRoute)}" data-filter-section="${escapeHtml(id)}">Ver tudo</button>`:''}
        <div class="row-arrows">
          <button class="row-arrow" data-scroll="rowbody-${escapeHtml(id)}" data-dir="-1" aria-label="Rolar para esquerda"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg></button>
          <button class="row-arrow" data-scroll="rowbody-${escapeHtml(id)}" data-dir="1" aria-label="Rolar para direita"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6l6 6-6 6"/></svg></button>
        </div>
      </div>
    </div>
    <div class="row-scroller" id="rowbody-${escapeHtml(id)}">
      ${shown.map((it)=>cardHTML(it,{eager: false})).join('')}
    </div>
  </section>`;
}

function renderHome(){
  const continueItems = getContinueItems();
  const continueSection = $('#continueSection');
  const continueRow = $('#continueRow');
  if (continueSection && continueRow) {
    if(continueItems.length){
      continueSection.style.display = '';
      continueRow.innerHTML = continueItems.slice(0, 24).map((it)=>cardHTML(it,{compact:true, eager: false})).join('');
    } else {
      continueSection.style.display = 'none';
      continueRow.innerHTML = '';
    }
  }
  const allRows = [];
  for (const sec of state.sections) {
    const items = state.items.filter(i => i.section === sec.id);
    if (!items.length) continue;
    allRows.push(rowHTML({ id: sec.id, kicker: sec.kicker || 'Coleção', title: sec.title, subtitle: sec.description, items, moreRoute: 'library' }));
  }
  const first = allRows.slice(0, 2).join('');
  const rest = allRows.slice(2);
  const container = $('#catalogRows');
  container.innerHTML = first || `<div class="empty-state" style="display:flex"><div class="empty-icon">?</div><h3>Nenhuma HQ encontrada</h3><p>O catálogo está vazio.</p></div>`;
  bindRowControls($('#homeView'));
  bindCards($('#homeView'));
  if (rest.length) {
    const renderRest = () => {
      if (!container || !container.isConnected) return;
      container.insertAdjacentHTML('beforeend', rest.join(''));
      bindRowControls($('#homeView'));
      bindCards($('#homeView'));
    };
    if ('requestIdleCallback' in window) requestIdleCallback(renderRest, { timeout: 1200 });
    else setTimeout(renderRest, 400);
  }
}

function bindRowControls(root=document){
  $$('.row-arrow[data-scroll]', root).forEach(btn=>{
    btn.onclick = () => {
      const scroller = document.getElementById(btn.dataset.scroll);
      if(!scroller) return;
      const dir = Number(btn.dataset.dir||1);
      scroller.scrollBy({left: dir * Math.max(320, scroller.clientWidth*0.75), behavior:'smooth'});
    };
  });
  $$('[data-goto]', root).forEach(el=>{
    if(el.dataset.boundGoto) return;
    el.dataset.boundGoto = '1';
    el.addEventListener('click', (e)=>{
      const route = el.dataset.goto;
      const filterSection = el.dataset.filterSection;
      if(filterSection){ state.filterSection = filterSection; syncLibraryControls(); }
      if(route) { e.preventDefault(); navigate(route); }
    });
  });
}

let _imgObserver = null;
function getImgObserver(){
  if (_imgObserver) return _imgObserver;
  if (!('IntersectionObserver' in window)) return null;
  _imgObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const img = entry.target;
      const src = img.getAttribute('data-src');
      if (src) { img.src = src; img.removeAttribute('data-src'); }
      _imgObserver.unobserve(img);
    });
  }, { rootMargin: '300px 0px' });
  return _imgObserver;
}
function hydrateLazyImages(root=document){
  const imgs = (root.querySelectorAll ? root : document).querySelectorAll('img[data-src]');
  const obs = getImgObserver();
  imgs.forEach(img => {
    if (obs) obs.observe(img);
    else { img.src = img.getAttribute('data-src'); img.removeAttribute('data-src'); }
  });
}

function bindCards(root=document){
  $$('.card[data-id]', root).forEach(card=>{
    if(card.dataset.boundCard) return;
    card.dataset.boundCard = '1';
    card.addEventListener('click', (e)=>{
      const play = e.target.closest('[data-action="read"]');
      if(play){ e.preventDefault(); e.stopPropagation(); openReader(play.dataset.id); return; }
      openModal(card.dataset.id);
    });
    card.addEventListener('keydown', (e)=>{ if(e.key==='Enter' || e.key===' '){ e.preventDefault(); openModal(card.dataset.id); } });
  });
  hydrateLazyImages(root);
}

function syncLibraryControls(){
  const selSeries = $('#filterSeries');
  const selSection = $('#filterSection');
  if(selSeries && !selSeries.dataset.ready){
    const series = [...new Set(state.items.map(i=>i.series))];
    selSeries.innerHTML = `<option value="all">Todas as séries</option>` + series.map(s=>`<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
    selSeries.dataset.ready = '1';
  }
  if(selSection && !selSection.dataset.ready){
    selSection.innerHTML = `<option value="all">Todas as partes</option>` + state.sections.map(sec=>`<option value="${escapeHtml(sec.id)}">${escapeHtml(sec.title)}</option>`).join('');
    selSection.dataset.ready = '1';
  }
  if(selSeries) selSeries.value = state.filterSeries;
  if(selSection) selSection.value = state.filterSection;
  if($('#filterStatus')) $('#filterStatus').value = state.filterStatus;
  if($('#filterSort')) $('#filterSort').value = state.sort;
  if($('#librarySearch')) $('#librarySearch').value = state.search;
}

function applyFilters(){
  const q = normalize(state.search.trim());
  const series = state.filterSeries;
  const section = state.filterSection;
  const status = state.filterStatus;
  let list = state.items.filter(it=>{
    if(series!=='all' && it.series!==series) return false;
    if(section!=='all' && it.section!==section) return false;
    if(status!=='all' && getStatus(it.id)!==status) return false;
    if(q){
      const sec = state.sections.find(s=>s.id===it.section);
      const hay = normalize([it.title,it.series,it.issueLabel,it.year,it.format,sec?.title,sec?.description,(it.badges||[]).join(' '),it.synopsis].join(' '));
      if(!hay.includes(q)) return false;
    }
    return true;
  });
  const sort = state.sort;
  list.sort((a,b)=>{
    if(sort==='recent-read'){
      const pa=getProgress(a.id)?.updatedAt||0, pb=getProgress(b.id)?.updatedAt||0;
      if(pb!==pa) return pb-pa;
    }
    if(sort==='year-desc') return (b.year||0)-(a.year||0) || a.issue-b.issue;
    if(sort==='year-asc') return (a.year||0)-(b.year||0) || a.issue-b.issue;
    if(sort==='series-asc') return a.series.localeCompare(b.series,'pt-BR') || a.issue-b.issue || (a.year||0)-(b.year||0);
    if(sort==='issue-asc') return a.series.localeCompare(b.series,'pt-BR') || a.issue-b.issue || (a.year||0)-(b.year||0);
    if(sort==='issue-desc') return a.series.localeCompare(b.series,'pt-BR') || b.issue-a.issue || (b.year||0)-(a.year||0);
    // recommended: section order then recommended badge then issue
    const sa = state.sections.findIndex(s=>s.id===a.section);
    const sb = state.sections.findIndex(s=>s.id===b.section);
    if(sa!==sb) return sa-sb;
    const ra = (a.recommended?1:0) + ((a.badges||[]).length?0.1:0);
    const rb = (b.recommended?1:0) + ((b.badges||[]).length?0.1:0);
    if(rb!==ra) return rb-ra;
    if(a.series!==b.series) return a.series.localeCompare(b.series,'pt-BR');
    return a.issue-b.issue || (a.year||0)-(b.year||0);
  });
  return list;
}

function renderLibrary(){
  syncLibraryControls();
  const list = applyFilters();
  const key = [state.search,state.filterSeries,state.filterSection,state.filterStatus,state.sort].join('|');
  if (state._libKey !== key) { state._libKey = key; state.libraryLimit = 48; }
  $('#libraryCount').textContent = `${list.length} HQ${list.length===1?'':'s'}`;
  $('#libraryResultsCount').textContent = `${list.length} resultado${list.length===1?'':'s'}${state.search?` para "${state.search}"`:''}`;
  const grid = $('#libraryGrid');
  const limit = state.libraryLimit || 48;
  const shown = list.slice(0, limit);
  grid.innerHTML = shown.map((it)=>cardHTML(it,{eager: false})).join('');
  $('#libraryEmpty').style.display = list.length ? 'none' : 'flex';
  let moreWrap = document.getElementById('libraryMoreWrap');
  if (!moreWrap) {
    moreWrap = document.createElement('div');
    moreWrap.id = 'libraryMoreWrap';
    moreWrap.style.cssText = 'display:flex;justify-content:center;padding:18px 0 8px;';
    grid.insertAdjacentElement('afterend', moreWrap);
  }
  const remaining = Math.max(0, list.length - shown.length);
  moreWrap.innerHTML = remaining > 0
    ? `<button class="btn-ghost" id="libraryMoreBtn" type="button">Carregar mais (${remaining})</button>`
    : '';
  const moreBtn = document.getElementById('libraryMoreBtn');
  if (moreBtn) moreBtn.onclick = () => { state.libraryLimit = (state.libraryLimit || 48) + 48; renderLibrary(); };
  bindCards(grid);
}

function renderMyList(){
  const favs = getFavItems();
  const history = getContinueItems();
  const favGrid = $('#mylistGrid');
  favGrid.innerHTML = favs.map(it=>cardHTML(it)).join('');
  $('#mylistEmpty').style.display = favs.length ? 'none' : 'flex';
  const histGrid = $('#historyGrid');
  histGrid.innerHTML = history.map(it=>cardHTML(it,{compact:true})).join('');
  $('#historyEmpty').style.display = history.length ? 'none' : 'flex';
  bindCards($('#mylistView'));
}

function openModal(id){
  const item = state.byId.get(id);
  if(!item) return;
  state.modalItem = item;
  const section = state.sections.find(s=>s.id===item.section);
  const [a,b] = seriesAccent(item.series);
  const cover = coverUrl(item);
  $('#modalHeroBg').innerHTML = cover ? `<img src="${escapeHtml(cover)}" alt="" class="modal-hero-img" loading="lazy" decoding="async">` : `<div class="modal-hero-fallback" style="--ph-a:${a};--ph-b:${b}"></div>`;
  $('#modalCover').innerHTML = coverHTML(item,'modal-cover-art',true);
  $('#modalSeries').textContent = item.series;
  $('#modalTitle').textContent = item.title;
  $('#modalMetaLine').innerHTML = `
    <span>${escapeHtml(prettyIssue(item))}</span>
    <span class="dot-sep"></span>
    <span>${item.year||'Ano desconhecido'}</span>
    <span class="dot-sep"></span>
    <span>${escapeHtml(section?.title || 'Coleção')}</span>`;
  const p = getProgress(item.id);
  const pct = progressPct(item.id);
  $('#modalReadLabel').textContent = p && (p.page>0||p.pct>0) && !p.completed ? 'Continuar lendo' : 'Ler agora';
  const fav = isFav(item.id);
  $('#modalListIcon').textContent = fav ? '♥' : '+';
  $('#modalListLabel').textContent = fav ? 'Na minha lista' : 'Minha lista';
  $('#modalMarkReadBtn').classList.toggle('is-read', !!(p&&p.completed));
  $('#modalSynopsis').textContent = item.synopsis || section?.description || 'Sem sinopse cadastrada.';
  $('#modalTags').innerHTML = [
    `<span class="tag">${escapeHtml(item.series)}</span>`,
    `<span class="tag">${escapeHtml(section?.title || 'Coleção')}</span>`,
    ...((item.badges||[]).map(b=>`<span class="tag tag-accent">${escapeHtml(b)}</span>`))
  ].join('');
  $('#modalFormat').textContent = (item.format||'').toUpperCase() || '—';
  $('#modalSize').textContent = fmtBytes(item.size);
  $('#modalFile').textContent = item.file || '—';
  $('#modalFile').title = item.file || '';
  $('#modalProgress').innerHTML = p ? `
    <div class="modal-progress-row"><span>${p.completed ? 'Concluído' : (p.page>0?`Página ${p.page}${p.total?` de ${p.total}`:''}`:'Em progresso')}</span><span>${Math.round(pct)}%</span></div>
    <div class="modal-progress-track"><span class="modal-progress-bar" style="width:${pct}%"></span></div>
  ` : `<p class="muted">Você ainda não começou esta HQ.</p>`;
  $('#modalReadBtn').onclick = () => openReader(item.id);
  $('#modalListBtn').onclick = () => toggleFav(item.id);
  $('#modalMarkReadBtn').onclick = () => markRead(item.id, !(getProgress(item.id)?.completed));
  $('#modalCopyPath').onclick = async () => {
    const path = item.file ? item.file.replace(/\//g,'\\') : '';
    try { await navigator.clipboard.writeText(path); toast('Caminho copiado.'); }
    catch { prompt('Copie o caminho do arquivo:', path); }
  };

  // More from same section
  const more = state.items.filter(i=>i.section===item.section && i.id!==item.id).slice(0,18);
  $('#modalMoreTitle').textContent = section ? `Mais em ${section.title}` : 'Mais desta coleção';
  $('#modalMoreRow').innerHTML = more.map(it=>cardHTML(it,{compact:true})).join('');
  bindCards($('#modalMoreRow'));

  $('#detailModal').classList.add('open');
  $('#detailModal').setAttribute('aria-hidden','false');
  document.body.style.overflow = 'hidden';
}
function closeModal(){
  $('#detailModal').classList.remove('open');
  $('#detailModal').setAttribute('aria-hidden','true');
  document.body.style.overflow = '';
  state.modalItem = null;
}
function syncModalIf(id){
  if(state.modalItem && state.modalItem.id===id && $('#detailModal').classList.contains('open')){
    const keep = state.modalItem.id;
    openModal(keep);
  }
}
function updateFavButtons(id){
  // lightweight; full rerenders are cheap enough here
}

function navigate(route){
  state.route = route;
  $$('.view').forEach(v=>v.style.display='none');
  const map = {home:'#homeView', library:'#libraryView', mylist:'#mylistView'};
  const target = $(map[route] || '#homeView');
  if (target) target.style.display = '';
  $$('.nav-link[data-route]').forEach(a=>a.classList.toggle('active', a.dataset.route===route));
  $$('.mobile-menu-link[data-route]').forEach(a=>a.classList.toggle('active', a.dataset.route===route));
  const mm = $('#mobileMenu');
  if (mm) mm.classList.remove('open');
  const mt = $('#menuToggle') || $('#mobileNavToggle');
  if (mt) { mt.classList.remove('open'); mt.setAttribute('aria-expanded','false'); }
  window.scrollTo({top:0, behavior:'smooth'});
  if(route==='library') renderLibrary();
  if(route==='mylist') renderMyList();
  if(route==='home') renderHome();
}

function toast(msg){
  let t = $('.toast');
  if(!t){ t=document.createElement('div'); t.className='toast'; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(()=>t.classList.remove('show'), 1800);
}

function bindGlobalEvents(){
  // Mobile menu (support both ID conventions)
  const menuToggle = $('#menuToggle') || $('#mobileNavToggle');
  const mobileMenu = $('#mobileMenu');
  if (menuToggle && mobileMenu) {
    menuToggle.onclick = ()=>{ menuToggle.classList.toggle('open'); mobileMenu.classList.toggle('open'); const open = mobileMenu.classList.contains('open'); menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false'); mobileMenu.setAttribute('aria-hidden', open ? 'false' : 'true'); };
  }
  $$('.nav-link[data-route]').forEach(a=>a.onclick=(e)=>{ e.preventDefault(); navigate(a.dataset.route); });
  $$('.mobile-menu-link[data-route]').forEach(a=>a.onclick=(e)=>{ e.preventDefault(); navigate(a.dataset.route); if(mobileMenu){ mobileMenu.classList.remove('open'); } if(menuToggle){ menuToggle.classList.remove('open'); menuToggle.setAttribute('aria-expanded','false'); } });
  $$('[data-goto]').forEach(a=>{ a.addEventListener('click', (e)=>{ const r=a.dataset.goto; const fs=a.dataset.filterSection; if(fs){ state.filterSection=fs; syncLibraryControls(); } if(r){ e.preventDefault(); navigate(r); } }); });

  const modalBackdrop = $('#modalBackdrop');
  const modalClose = $('#modalClose');
  if (modalBackdrop) modalBackdrop.onclick = closeModal;
  if (modalClose) modalClose.onclick = closeModal;
  document.addEventListener('keydown', (e)=>{
    if(e.key==='Escape'){
      const modal = $('#detailModal');
      if(modal && modal.classList.contains('open')) closeModal();
      if(mobileMenu && mobileMenu.classList.contains('open')){ mobileMenu.classList.remove('open'); if(menuToggle){ menuToggle.classList.remove('open'); menuToggle.setAttribute('aria-expanded','false'); } }
    }
  });

  // Search (support both ID conventions)
  const searchInput = $('#globalSearch') || $('#searchInput');
  const searchClear = $('#searchClear');
  const searchToggle = $('#searchToggle');
  const searchWrap = $('#searchWrap');
  const onSearch = (val)=>{
    state.search = val;
    if(searchClear) searchClear.style.display = val ? '' : 'none';
    if(state.route!=='library') navigate('library'); else renderLibrary();
  };
  if (searchInput) {
    searchInput.addEventListener('input', (e)=> onSearch(e.target.value));
    searchInput.addEventListener('keydown', (e)=>{ if(e.key==='Escape'){ searchInput.value=''; onSearch(''); searchInput.blur(); if(searchWrap) searchWrap.classList.remove('open'); } });
  }
  if (searchClear) searchClear.onclick = ()=>{ if(searchInput) searchInput.value=''; onSearch(''); if(searchInput) searchInput.focus(); };
  if (searchToggle && searchWrap) {
    searchToggle.onclick = (e)=>{
      e.preventDefault();
      const willOpen = !searchWrap.classList.contains('open');
      searchWrap.classList.toggle('open', willOpen);
      searchToggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      if(willOpen && searchInput) searchInput.focus();
      if(!willOpen && searchInput && !searchInput.value){ /* keep state */ }
    };
    document.addEventListener('click', (e)=>{
      if(!searchWrap.contains(e.target) && !(searchInput && searchInput.value)){
        searchWrap.classList.remove('open');
        searchToggle.setAttribute('aria-expanded','false');
      }
    });
  }
  // Keyboard shortcut "/" to focus search
  document.addEventListener('keydown', (e)=>{
    if(e.key==='/' && !e.ctrlKey && !e.metaKey && !e.altKey){
      const tag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
      if(tag==='input' || tag==='textarea' || tag==='select' || document.activeElement?.isContentEditable) return;
      e.preventDefault();
      if(searchWrap) searchWrap.classList.add('open');
      if(searchInput) searchInput.focus();
    }
  });

  const filterSeries = $('#filterSeries');
  const filterSection = $('#filterSection');
  const filterSort = $('#filterSort');
  const filterStatus = $('#filterStatus');
  const librarySearch = $('#librarySearch');
  const clearFilters = $('#clearFilters');
  if (filterSeries) filterSeries.onchange = e=>{ state.filterSeries=e.target.value; renderLibrary(); };
  if (filterSection) filterSection.onchange = e=>{ state.filterSection=e.target.value; renderLibrary(); };
  if (filterSort) filterSort.onchange = e=>{ state.sort=e.target.value; renderLibrary(); };
  if (filterStatus) filterStatus.onchange = e=>{ state.filterStatus=e.target.value; renderLibrary(); };
  if (librarySearch) librarySearch.addEventListener('input', e=>{ state.search=e.target.value; if(searchInput && searchInput!==librarySearch) searchInput.value=state.search; if(searchClear) searchClear.style.display = state.search ? '' : 'none'; renderLibrary(); });
  if (clearFilters) clearFilters.onclick = ()=>{ state.filterSeries='all'; state.filterSection='all'; state.filterStatus='all'; state.sort='recommended'; state.search=''; if(searchInput) searchInput.value=''; if(librarySearch) librarySearch.value=''; if(searchClear) searchClear.style.display='none'; syncLibraryControls(); renderLibrary(); };

  const clearHistoryBtn = $('#clearHistoryBtn');
  if (clearHistoryBtn) clearHistoryBtn.onclick = ()=>{ store.recent=[]; saveStore(); renderMyList(); renderHome(); toast('Histórico limpo.'); };
  $('#mylistGoHome')?.addEventListener('click', (e)=>{ e.preventDefault(); navigate('home'); });

  window.addEventListener('scroll', ()=>{ const tb=$('#topbar'); if(tb) tb.classList.toggle('scrolled', window.scrollY > 10); }, {passive:true});

  // hero dot clicks (delegated)
  document.addEventListener('click', (e)=>{
    const dot = e.target.closest('.hero-dot[data-hero]');
    if(dot){ state.heroIndex = Number(dot.dataset.hero); renderHero(); startHeroAuto(); }
  });
}

async function init(){
  bindGlobalEvents();
  try {
    const res = await fetch('data/catalog.json', {cache:'no-store'});
    if(!res.ok) throw new Error('HTTP '+res.status);
    state.data = await res.json();
  } catch (err) {
    console.error(err);
    $('#catalogRows').innerHTML = `<div class="empty-state" style="display:flex"><div class="empty-icon">!</div><h3>Não foi possível carregar o catálogo</h3><p>Abra pelo <strong>Iniciar-HQflix.cmd</strong> (servidor local) para o catálogo funcionar corretamente.<br><small style="color:#888">${escapeHtml(err.message)}</small></p></div>`;
    $('#footerStats').textContent = 'Erro ao carregar catálogo.';
    $('#heroEyebrowText').textContent = 'Use o Iniciar-HQflix.cmd';
    $('#heroTitle').textContent = 'HQFLIX';
    $('#heroDesc').textContent = 'Para carregar o catálogo e o leitor CBR, execute o arquivo Iniciar-HQflix.cmd na pasta DC. Ele abre um servidor local e o site automaticamente.';
    return;
  }
  state.items = (state.data.items||[]).map(it=>({ ...it, issue: Number(it.issue) }));
  state.sections = state.data.sections || [];
  state.byId = new Map(state.items.map(it=>[it.id,it]));
  window.__HQFLIX__ = { state, store };

  const total = state.items.length;
  const seriesCount = new Set(state.items.map(i=>i.series)).size;
  $('#footerStats').textContent = `${total} HQs • ${seriesCount} séries • ${state.sections.length} coleções curadas`;

  syncLibraryControls();
  renderHero();
  startHeroAuto();
  try {
    renderHome();
    const cr = $('#catalogRows');
    if (cr && cr.children.length) cr.dataset.rendered = '1';
  } catch (err) {
    console.error('renderHome failed', err);
    const cr = $('#catalogRows');
    if (cr) cr.innerHTML = `<div class="empty-state" style="display:flex"><div class="empty-icon">!</div><h3>Erro ao renderizar o catálogo</h3><p>${escapeHtml(err.message)}</p><p style="margin-top:8px;color:#888;font-size:12px">${escapeHtml(err.stack||'')}</p></div>`;
  }

  const hash = (location.hash||'').replace('#','');
  if(['home','library','mylist'].includes(hash)) navigate(hash);
  else navigate('home');

  document.addEventListener('visibilitychange', ()=>{ if(document.hidden) stopHeroAuto(); else startHeroAuto(); });
}

init().catch((err) => {
  console.error('HQflix init fatal:', err);
  const box = document.getElementById('catalogRows');
  if (box) {
    box.innerHTML = '<div class="empty-state" style="display:flex"><div class="empty-icon">!</div><h3>Erro ao iniciar o HQflix</h3><p>' + String((err && err.message) || err).replace(/[&<>]/g,'') + '</p><p style="margin-top:8px;color:#888;font-size:12px">' + String((err && err.stack) || '').replace(/[&<>]/g,'').slice(0,600) + '</p></div>';
  }
});
