import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const CATALOGO_DIR = path.join(ROOT, 'catalogo');
const COVER_DIR = path.join(CATALOGO_DIR, 'covers');
const DATA_DIR = path.join(CATALOGO_DIR, 'data');

const seriesDirs = [
  { dir: 'Action Comics', series: 'Action Comics' },
  { dir: 'Detective Comics', series: 'Detective Comics' },
  { dir: 'New Fun', series: 'New Fun' },
];

function slugify(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function parseFile(filename) {
  const ext = path.extname(filename).toLowerCase().replace('.', '');
  if (!['cbr', 'cbz', 'pdf'].includes(ext)) return null;
  const name = path.basename(filename, path.extname(filename));
  let issueNum = null; let issueLabel = null; let year = null;
  const m = name.match(/(?:^|[^0-9])0*(\d{1,4}(?:\.\d+)?)(?!\d)/);
  if (m) {
    issueNum = parseFloat(m[1]);
    issueLabel = m[1].replace(/^0+(?=\d)/, '');
    if (issueLabel.startsWith('.')) issueLabel = '0' + issueLabel;
  }
  const ym = name.match(/\((\d{4})\)/);
  if (ym) year = parseInt(ym[1], 10);
  const isAnnual = /annual/i.test(name);
  if (isAnnual && ym) { issueNum = year; issueLabel = 'Annual ' + year; }
  return { issueNum, issueLabel, year, ext, isAnnual, baseName: name };
}

function sectionFor(item) {
  const s = item.series;
  const n = item.issue;
  const y = item.year;
  if (s === 'New Fun') return 'classicos';
  if (s === 'Action Comics') {
    if (n === 1 && y === 1938) return 'classicos';
    if ((n >= 0 && n <= 29) && y >= 2011 && y <= 2014) return 'action-new52';
    if (n >= 844 && n <= 863 && y >= 2006 && y <= 2008) return 'action-superman-brainiac';
    if (n >= 987 && n <= 992) return 'action-oz-effect';
    if (n >= 1030 && n <= 1046) return 'action-warworld';
    if (n >= 1070 && n <= 1081) return 'action-superstars';
    return 'action-outros';
  }
  if (s === 'Detective Comics') {
    if ([27, 38, 359].includes(n)) return 'classicos';
    if (n >= 469 && n <= 479 && y >= 1977 && y <= 1979) return 'detective-englehart';
    if (n >= 871 && n <= 881) return 'detective-black-mirror';
    if ((n >= 0 && n <= 29) && y >= 2011 && y <= 2013) return 'detective-new52';
    if (n >= 934 && n <= 981) return 'detective-rebirth';
    if (n >= 1062 && n <= 1089) return 'detective-gotham-nocturne';
    return 'detective-outros';
  }
  return 'outros';
}

function synopsisFor(it) {
  const s = it.series;
  const n = it.issue;
  const y = it.year;
  if (s === 'New Fun' && n === 1) return 'A primeira revista em quadrinhos da história da DC (então National Allied), com conteúdo 100% original. Um marco absoluto dos quadrinhos.';
  if (s === 'New Fun') return 'Edição da antologia histórica New Fun, a série que deu origem à DC Comics. Aventuras, faroeste e humor da Era de Ouro.';
  if (s === 'Action Comics' && n === 1 && y === 1938) return 'A estreia do Superman por Jerry Siegel e Joe Shuster. O nascimento do super-herói e da Era de Ouro dos quadrinhos.';
  if (s === 'Action Comics' && n >= 0 && n <= 29 && y >= 2011 && y <= 2014) return 'Fase New 52 de Grant Morrison: um Superman jovem, rebelde e em camiseta jeans, reinventando as origens do herói para uma nova geração.';
  if (s === 'Action Comics' && n >= 844 && n <= 863) return 'Aclamada fase de Geoff Johns e Richard Donner com arte de Gary Frank. Inclui "Last Son" e a definitiva saga "Brainiac" — Superman no seu melhor.';
  if (s === 'Action Comics' && n >= 987 && n <= 992) return '"The Oz Effect": o mistério de Mr. Oz atinge o coração de Superman. Reviravolta emocional na era Rebirth, por Dan Jurgens.';
  if (s === 'Action Comics' && n >= 1030 && n <= 1046) return '"Warworld Saga": Phillip Kennedy Johnson entrega um épico de ficção científica em que Superman lidera uma revolta em Warworld. Uma das melhores sagas modernas do personagem.';
  if (s === 'Action Comics' && n >= 1070 && n <= 1081) return 'Era "Superman Superstars": grandes equipes criativas assumem Action Comics com arcos celebratórios, começando por Mark Waid e Clayton Henry.';
  if (s === 'Detective Comics' && n === 27) return 'A primeira aparição do Batman (1939), por Bob Kane e Bill Finger. "The Case of the Chemical Syndicate" — o nascimento do Cavaleiro das Trevas.';
  if (s === 'Detective Comics' && n === 38) return 'A estreia de Robin, o Garoto-Prodígio (Dick Grayson). A dupla dinâmica nasce aqui.';
  if (s === 'Detective Comics' && n === 359) return 'A estreia da Batgirl (Barbara Gordon), por Gardner Fox e Carmine Infantino. Um marco da Era de Prata.';
  if (s === 'Detective Comics' && n >= 469 && n <= 479) return '"Strange Apparitions": Steve Englehart, Marshall Rogers e Terry Austin entregam um Batman definitivo — Coringa, Hugo Strange, Deadshot e o clima que inspirou o filme de 1989.';
  if (s === 'Detective Comics' && n >= 871 && n <= 881) return '"The Black Mirror": obra-prima de Scott Snyder com arte de Jock e Francesco Francavilla. Dick Grayson como Batman em um thriller sombrio e psicológico em Gotham.';
  if (s === 'Detective Comics' && n >= 0 && n <= 29 && y >= 2011 && y <= 2013) return 'Fase New 52 de John Layman e Jason Fabok: Batman como detetive engenhoso enfrentando o Pinguim Imperador. Tramas inteligentes e bem amarradas.';
  if (s === 'Detective Comics' && n >= 934 && n <= 981) return 'Era Rebirth por James Tynion IV: Batman monta uma equipe (Batwoman, Tim Drake, Stephanie Brown, Cassandra Cain, Clayface) para proteger Gotham. Grande saga de família.';
  if (s === 'Detective Comics' && n >= 1062 && n <= 1089) return '"Gotham Nocturne": Ram V e Rafael Albuquerque constroem um Batman gótico, operístico e sobrenatural. Uma das fases mais aclamadas da era recente.';
  return `${s} #${it.issueLabel || it.issue}${y ? ' (' + y + ')' : ''}. Edição da sua coleção HQflix.`;
}

async function exists(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

async function main() {
  const items = [];
  for (const sd of seriesDirs) {
    const full = path.join(ROOT, sd.dir);
    if (!(await exists(full))) continue;
    const files = (await fs.readdir(full)).filter((f) => /\.(cbr|cbz|pdf)$/i.test(f));
    for (const f of files) {
      const info = parseFile(f);
      if (!info) continue;
      const baseName = slugify(sd.series + '-' + (info.issueLabel || '0') + '-' + (info.year || 'x'));
      let cover = null;
      for (const extCover of ['jpg', 'jpeg', 'png', 'webp']) {
        const p = path.join(COVER_DIR, baseName + '.' + extCover);
        if (await exists(p)) { cover = 'covers/' + baseName + '.' + extCover; break; }
      }
      const st = await fs.stat(path.join(full, f));
      const item = {
        id: slugify(sd.series + '-' + (info.issueLabel || '0') + '-' + (info.year || 'x') + '-' + info.baseName).slice(0, 120),
        series: sd.series,
        issue: info.issueNum,
        issueLabel: info.issueLabel,
        year: info.year,
        isAnnual: info.isAnnual,
        format: info.ext,
        title: info.isAnnual ? (sd.series + ' Annual ' + (info.year || '')) : (sd.series + ' #' + (info.issueLabel || '?')),
        subtitle: info.year ? '(' + info.year + ')' : '',
        file: sd.dir + '/' + f,
        cover,
        size: st.size,
      };
      item.section = sectionFor(item);
      item.badges = [];
      item.recommended = false;
      item.synopsis = synopsisFor(item);
      items.push(item);
    }
  }

  items.sort((a, b) => {
    if (a.series !== b.series) return a.series.localeCompare(b.series);
    if ((a.issue ?? 99999) !== (b.issue ?? 99999)) return (a.issue ?? 99999) - (b.issue ?? 99999);
    return (a.year ?? 0) - (b.year ?? 0);
  });

  const sectionMeta = [
    { id: 'classicos', title: 'Clássicos Históricos', subtitle: 'Os marcos que fundaram a DC e definiram seus heróis', accent: '#d4a017', order: 1 },
    { id: 'action-new52', title: 'Action Comics — Era New 52 (Grant Morrison)', subtitle: 'O Superman jovem reinventado por Grant Morrison (2011–2013)', accent: '#4ea1ff', order: 2 },
    { id: 'action-superman-brainiac', title: 'Action Comics — Superman & Brainiac (Johns/Donner)', subtitle: 'A fase moderna definitiva com Gary Frank (2006–2008)', accent: '#5ab4ff', order: 3 },
    { id: 'action-oz-effect', title: 'Action Comics — The Oz Effect', subtitle: 'O mistério de Mr. Oz abala Superman (Rebirth)', accent: '#7bc8ff', order: 4 },
    { id: 'action-warworld', title: 'Action Comics — Warworld Saga', subtitle: 'O épico sci-fi de Phillip Kennedy Johnson (2021–2023)', accent: '#ff6b4a', order: 5 },
    { id: 'action-superstars', title: 'Action Comics — Superman Superstars', subtitle: 'A era recente de Action Comics (2024)', accent: '#6ea8ff', order: 6 },
    { id: 'action-outros', title: 'Action Comics — Outras edições', subtitle: 'Mais edições de Action Comics na sua coleção', accent: '#4ea1ff', order: 7 },
    { id: 'detective-englehart', title: 'Detective Comics — Strange Apparitions', subtitle: 'Englehart & Rogers: o clássico definitivo (1977–1978)', accent: '#b48cff', order: 8 },
    { id: 'detective-black-mirror', title: 'Detective Comics — The Black Mirror', subtitle: 'Scott Snyder: thriller sombrio com Dick Grayson (2011)', accent: '#c084fc', order: 9 },
    { id: 'detective-new52', title: 'Detective Comics — Era New 52', subtitle: 'John Layman: Batman detetivesco e engenhoso (2011–2013)', accent: '#a78bfa', order: 10 },
    { id: 'detective-rebirth', title: 'Detective Comics — Rebirth: Bat-Família', subtitle: 'James Tynion IV: a equipe de Gotham (2016–2018)', accent: '#f0c46c', order: 11 },
    { id: 'detective-gotham-nocturne', title: 'Detective Comics — Gotham Nocturne', subtitle: 'Ram V: o Batman gótico e operístico (2022–2025)', accent: '#9f7aea', order: 12 },
    { id: 'detective-outros', title: 'Detective Comics — Outras edições', subtitle: 'Mais edições de Detective Comics na sua coleção', accent: '#a78bfa', order: 13 },
  ];

  for (const it of items) {
    let badges = [];
    if (it.series === 'Action Comics' && it.issue === 1 && it.year === 1938) badges = ['Marco histórico', '1ª aparição Superman'];
    else if (it.series === 'Detective Comics' && it.issue === 27) badges = ['Marco histórico', '1ª aparição Batman'];
    else if (it.series === 'Detective Comics' && it.issue === 38) badges = ['Marco histórico', '1ª aparição Robin'];
    else if (it.series === 'Detective Comics' && it.issue === 359) badges = ['Marco histórico', '1ª Batgirl'];
    else if (it.series === 'New Fun' && it.issue === 1) badges = ['Marco histórico', '1ª HQ da DC'];
    else if (it.series === 'New Fun') badges = ['Histórico'];
    else if (it.section === 'action-warworld' && it.issue === 1030) badges = ['Início da saga', 'Recomendado'];
    else if (it.section === 'detective-black-mirror' && it.issue === 871) badges = ['Início do arco', 'Recomendado'];
    else if (it.section === 'detective-englehart' && it.issue === 469) badges = ['Clássico', 'Recomendado'];
    else if (it.section === 'action-superman-brainiac' && it.issue === 844) badges = ['Recomendado'];
    else if (it.section === 'action-oz-effect' && it.issue === 987) badges = ['Recomendado'];
    else if (it.section === 'detective-gotham-nocturne' && it.issue === 1062) badges = ['Início do arco', 'Recomendado'];
    else if (it.section === 'action-new52' && it.issue === 1 && it.year === 2011) badges = ['Início da fase', 'Morrison'];
    else if (it.section === 'detective-rebirth' && it.issue === 934) badges = ['Início da fase', 'Bat-Família'];
    else if (it.section === 'detective-new52' && it.issue === 0 && it.year === 2012 && it.series === 'Detective Comics') badges = ['Ano Zero'];
    else if (it.section === 'action-new52' && it.issue === 0 && it.year === 2012 && it.series === 'Action Comics') badges = ['Ano Zero'];
    it.badges = badges;
    it.recommended = badges.some((b) => /recomendado|marco|clássico|início/i.test(b));
  }

  const sectionCounts = {};
  for (const it of items) sectionCounts[it.section] = (sectionCounts[it.section] || 0) + 1;
  const usedSections = sectionMeta.filter((s) => sectionCounts[s.id]).map((s) => ({ ...s, count: sectionCounts[s.id] }));

  const catalog = { brand: 'HQflix', generatedAt: new Date().toISOString(), sections: usedSections, items };
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(path.join(DATA_DIR, 'catalog.json'), JSON.stringify(catalog, null, 2));
  console.log(`Manifest gerado: ${items.length} HQs`);
  console.log(JSON.stringify(sectionCounts, null, 2));
}

main().catch((err) => {
  console.error('Falha ao gerar manifest:', err);
  process.exit(1);
});
