import os, zipfile, json, re, io
from pathlib import Path

base = Path(r"D:\User\Diogo\Documents\DC")
covers = base / "catalogo" / "covers"
covers.mkdir(parents=True, exist_ok=True)
catalog = json.loads((base / "catalogo" / "data" / "catalog.json").read_text(encoding="utf-8"))

def slugify(s):
    import unicodedata
    s = unicodedata.normalize('NFKD', s).encode('ascii','ignore').decode('ascii')
    s = re.sub(r'[^a-zA-Z0-9]+', '-', s.lower()).strip('-')
    return s

def is_image(name):
    return name.lower().split('.')[-1] in ('jpg','jpeg','png','webp','gif')

def natural_key(name):
    return [int(t) if t.isdigit() else t.lower() for t in re.findall(r'\d+|\D+', name)]

updated = 0
for item in catalog['items']:
    series = item['series']
    issue_label = str(item.get('issueLabel', item.get('issue','0')))
    year = item.get('year') or 'x'
    base_name = slugify(f"{series}-{issue_label}-{year}")
    # skip if exists
    existing = None
    for ext in ('jpg','png','webp'):
        p = covers / f"{base_name}.{ext}"
        if p.exists() and p.stat().st_size > 1000:
            existing = p.name
            break
    if existing:
        item['cover'] = 'covers/' + existing
        continue
    fpath = base / item['file']
    if not fpath.exists():
        continue
    if fpath.suffix.lower() == '.cbz':
        try:
            with zipfile.ZipFile(fpath, 'r') as z:
                imgs = [n for n in z.namelist() if is_image(n) and not n.endswith('/')]
                if not imgs:
                    continue
                imgs.sort(key=natural_key)
                # pick first non-tiny image (sometimes folder.jpg is cover, sometimes 000)
                pick = imgs[0]
                # prefer an image that looks like a cover or page 1
                for n in imgs:
                    bn = os.path.basename(n).lower()
                    if 'cover' in bn or '000' in bn or '001' in bn or 'page01' in bn or 'page001' in bn:
                        pick = n
                        break
                data = z.read(pick)
                ext = pick.lower().split('.')[-1]
                if ext == 'jpeg': ext = 'jpg'
                out = covers / f"{base_name}.{ext}"
                out.write_bytes(data)
                item['cover'] = 'covers/' + out.name
                updated += 1
        except Exception as e:
            pass
    # CBR: skip (no rar tool)

(base / "catalogo" / "data" / "catalog.json").write_text(json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"covers_extracted={updated}")
print(f"items_with_cover={sum(1 for i in catalog['items'] if i.get('cover'))}")
