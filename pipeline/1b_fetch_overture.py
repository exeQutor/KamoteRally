"""Fetch Overture Maps building footprints around the first 6 km (Lahug to Busay).
Reads only the matching parts of the public files and stops at CAP megabytes."""
import json, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import pyarrow as pa, pyarrow.parquet as pq
from shapely import from_wkb
from shapely.geometry import LineString
REL, CAP = '2026-12-16.0', 150
raw = Path(__file__).parent/'raw'
c = json.load(open(raw/'route.json'))['routes'][0]['geometry']['coordinates']
cut = next(i for i, p in enumerate(c) if LineString(c[:i+2]).length*110000 > 6600)
xs, ys = [p[0] for p in c[:cut]], [p[1] for p in c[:cut]]; pad = .0012
W, S, E, N = min(xs)-pad, min(ys)-pad, max(xs)+pad, max(ys)+pad
get = lambda u: json.load(urllib.request.urlopen(u, timeout=30))
base = f'https://stac.overturemaps.org/{REL}/buildings/building/'
boxes = get(base+'collection.json')['extent']['spatial']['bbox'][1:]
hits = [i for i, b in enumerate(boxes) if b[0] <= E and b[2] >= W and b[1] <= N and b[3] >= S]
print('area', [round(v, 4) for v in (W, S, E, N)], 'files', hits)
used = 0
class Remote:  # seekable HTTP file that counts what it downloads
    closed = False
    def __init__(self, url):
        self.url, self.pos = url, 0
        self.size = int(urllib.request.urlopen(urllib.request.Request(url, method='HEAD'), timeout=30).headers['Content-Length'])
    def seek(self, o, w=0): self.pos = o if w == 0 else self.pos+o if w == 1 else self.size+o; return self.pos
    def tell(self): return self.pos
    def readable(self): return True
    def seekable(self): return True
    def writable(self): return False
    def flush(self): pass
    def close(self): self.closed = True
    def read(self, n=-1):
        global used
        n = self.size-self.pos if n is None or n < 0 else min(n, self.size-self.pos)
        if n <= 0: return b''
        if used+n > CAP*1e6: sys.exit(f'stopped: next read would pass {CAP} MB (used {used/1e6:.0f})')
        used += n; r = urllib.request.Request(self.url, headers={'Range': f'bytes={self.pos}-{self.pos+n-1}'})
        d = urllib.request.urlopen(r, timeout=60).read(); self.pos += len(d); return d
out = []
for i in hits:
    item = get(f'{base}{i:05d}/{i:05d}.json')
    url = next(a['href'] for a in item['assets'].values() if a['href'].startswith('https') and 'amazonaws' in a['href'])
    f = pq.ParquetFile(pa.PythonFile(Remote(url), mode='r')); md = f.metadata
    col = {md.schema.column(k).path: k for k in range(md.num_columns)}
    st = lambda g, k: md.row_group(g).column(col['bbox.'+k]).statistics
    rg = [g for g in range(md.num_row_groups) if st(g, 'xmin').min <= E and st(g, 'xmax').max >= W and st(g, 'ymin').min <= N and st(g, 'ymax').max >= S]
    print('file', i, 'row groups', len(rg), 'of', md.num_row_groups, f'footer {used/1e6:.1f} MB')
    for g in rg:
        for r in f.read_row_group(g, columns=['id', 'geometry', 'bbox', 'height', 'num_floors', 'subtype', 'class', 'names', 'sources'], use_threads=False).to_pylist():
            b = r['bbox']
            if b['xmin'] > E or b['xmax'] < W or b['ymin'] > N or b['ymax'] < S: continue
            q = from_wkb(r['geometry']); q = max(q.geoms, key=lambda k: k.area) if q.geom_type == 'MultiPolygon' else q
            out.append(dict(id=r['id'], h=r['height'], l=r['num_floors'], k=r['class'], n=(r['names'] or {}).get('primary'), src=(r['sources'] or [{}])[0].get('dataset'), p=[list(k[:2]) for k in q.exterior.coords]))
json.dump(out, open(raw/'overture.json', 'w'))
print(len(out), 'buildings,', f'{used/1e6:.1f} MB downloaded')
