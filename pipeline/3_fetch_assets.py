"""Download the CC0 Poly Haven assets the game uses into assets/polyhaven/."""
import json, hashlib, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
out = Path(__file__).parent.parent/'assets'/'polyhaven'; UA = {'User-Agent': 'asset-fetch/0.1'}
TEX = 'asphalt_02 dirty_concrete concrete_pavement leafy_grass brown_mud_dry corrugated_iron painted_plaster_wall rough_block_wall bark_brown_02 rock_face_03'.split()
MOD, SKY = 'shrub_03 weed_plant_02 fern_02'.split(), 'table_mountain_1_puresky'
raw = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read()
api = lambda i: json.loads(raw('https://api.polyhaven.com/files/'+i))
jobs = []
def add(f, path): jobs.append((f['url'], out/path, f['md5']))
for t in TEX:
    a = api(t)
    for k, n in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('arm', 'arm')): add(a[k]['1k']['jpg'], f'{t}/{n}.jpg')
for m in MOD:
    g = api(m)['gltf']['1k']['gltf']; add(g, f'{m}/{m}.gltf')
    for p, f in g['include'].items():
        assert '..' not in p and not p.startswith('/'); add(f, f'{m}/{p}')
add(api(SKY)['hdri']['2k']['hdr'], 'late_afternoon.hdr')
def fetch(j):
    u, p, md5 = j
    if p.exists() and hashlib.md5(p.read_bytes()).hexdigest() == md5: return p.stat().st_size
    d = raw(u); assert hashlib.md5(d).hexdigest() == md5, u
    p.parent.mkdir(parents=True, exist_ok=True); p.write_bytes(d); return len(d)
with ThreadPoolExecutor(6) as ex: n = list(ex.map(fetch, jobs))
print(len(n), 'files', round(sum(n)/1e6, 1), 'MB')
