"""Bake raw map data into data/*.bin + data/world.json for the game.
Game axes: x = east, y = up, z = south, metres, origin at LAT0/LON0."""
import json, math, numpy as np, rasterio
from pathlib import Path
from scipy.ndimage import map_coordinates, gaussian_filter, gaussian_filter1d
from shapely.geometry import LineString, Point, Polygon
from shapely.affinity import translate
root = Path(__file__).parent; raw = root/'raw'; out = root.parent/'data'; out.mkdir(exist_ok=True)
LAT0, LON0 = 10.417, 123.8175
KX, KY = 111320*math.cos(math.radians(LAT0)), 110600
P = lambda lon, lat: ((lon-LON0)*KX, -(lat-LAT0)*KY)

with rasterio.open(raw/'dem.tif') as d: Z = d.read(1); inv = ~d.transform
Zs = gaussian_filter(Z, 0.8)
def dem(x, z):
    col, row = inv*(np.asarray(x)/KX+LON0, -np.asarray(z)/KY+LAT0)
    return map_coordinates(Zs, [row-.5, col-.5], order=1, mode='nearest')

# ---- main route: 2 m stations
c = np.array([P(*p) for p in json.load(open(raw/'route.json'))['routes'][0]['geometry']['coordinates']])
keep = np.r_[True, np.hypot(*np.diff(c, axis=0).T) > .3]; c = c[keep]
def resample(p, step):
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; n = max(2, int(round(s[-1]/step))+1)
    t = np.linspace(0, s[-1], n); return np.c_[np.interp(t, s, p[:,0]), np.interp(t, s, p[:,1])]
r = resample(c, 1); r = np.c_[gaussian_filter1d(r[:,0], 5, mode='nearest'), gaussian_filter1d(r[:,1], 5, mode='nearest')]
r = resample(r, 2); n = len(r); line = LineString(r); S = np.arange(n)*line.length/(n-1)
h = gaussian_filter1d(dem(r[:,0], r[:,1]).astype(float), 40, mode='nearest')      # sigma 80 m
g = np.clip(np.diff(h)/2, -.16, .16); g = gaussian_filter1d(g, 6)
level = np.zeros(n); level[(S > 238) & (S < 264)] = 1     # level the sharp Salinas/Veterans corner
g *= 1-gaussian_filter1d(level, 3)[:-1]
h2 = h[0]+np.r_[0, np.cumsum(g*2)]
fix = gaussian_filter1d(h-h2, 150, mode='nearest'); h2 += fix; h2 = np.maximum(h2, 3)
print('length', line.length, 'grade max', np.abs(np.diff(h2)/2).max(), 'cut/fill p95', np.percentile(np.abs(h2-dem(r[:,0],r[:,1])), 95))

osm = json.load(open(raw/'osm.json'))
hw = np.full(n, 3.4); surf = np.zeros(n)
roads = []
for e in osm:
    t = e.get('tags', {})
    if e['type'] != 'way' or 'highway' not in t or len(e['geometry']) < 2: continue
    gl = LineString([P(q['lon'], q['lat']) for q in e['geometry']])
    if gl.interpolate(.5, normalized=True).distance(line) < 4 and t['highway'] == 'primary':
        a, b = sorted(line.project(Point(gl.coords[k])) for k in (0, -1)); m = (S >= a-1) & (S <= b+1)
        if t.get('lanes') == '4': hw[m] = 6.6
        if t.get('surface') == 'concrete': surf[m] = 1
    elif t['highway'] in ('residential','tertiary','secondary','unclassified','service','track','primary','primary_link','living_street'):
        roads.append((t, gl))
hw[(S > 42) & (S < 150)] = 6.6   # Salinas Drive; before that is the Shell forecourt
hw = gaussian_filter1d(hw, 6, mode='nearest')
dx, dz = np.gradient(r[:,0]), np.gradient(r[:,1]); ddx, ddz = np.gradient(dx), np.gradient(dz)
curv = gaussian_filter1d((dx*ddz-dz*ddx)/np.maximum((dx*dx+dz*dz)**1.5, 1e-6), 3)   # + = right-hand bend
print('min radius', 1/np.abs(curv).max(), 'radius p99', 1/np.percentile(np.abs(curv), 99))
np.c_[r[:,0], h2, r[:,1], hw, surf, curv].astype('<f4').tofile(out/'route.bin')

# ---- side roads, clipped to the corridor, elevation eased into the main road
corr = line.buffer(110); core = line.buffer(3); side = []
for t, gl in roads:
    q = gl.intersection(corr).difference(core)
    for part in getattr(q, 'geoms', [q]):
        if part.geom_type != 'LineString' or part.length < 8: continue
        p = resample(np.array(part.coords), 3)
        w = {'tertiary': 3, 'secondary': 3.3, 'primary': 3.4, 'residential': 2.6, 'unclassified': 2.4}.get(t['highway'], 1.8)
        y = gaussian_filter1d(dem(p[:,0], p[:,1]).astype(float), 8, mode='nearest')
        for i, (x, z) in enumerate(p):
            pt = Point(x, z); dd = pt.distance(line)
            k = np.clip((70-dd)/60, 0, 1); k = k*k*(3-2*k)
            y[i] += (np.interp(line.project(pt), S, h2)-y[i])*k
        dirt = int(t.get('surface') in ('dirt','ground','unpaved','gravel','earth') or t['highway'] == 'track')
        side.append(dict(w=w, d=dirt, p=[[round(float(a),2), round(float(b),2), round(float(cc),2)] for a, b, cc in zip(p[:,0], y, p[:,1])]))

# ---- buildings lining the road
B = []; dropped = 0
for e in osm:
    t = e.get('tags', {})
    if e['type'] != 'way' or 'building' not in t or len(e['geometry']) < 4: continue
    pg = Polygon([P(q['lon'], q['lat']) for q in e['geometry']]).buffer(0)
    if pg.geom_type != 'Polygon' or pg.area < 6: continue
    pg = Polygon(pg.exterior).simplify(.35); d = pg.distance(line)
    if d > 40: continue
    s = line.project(pg.centroid); need = np.interp(s, S, hw)+1.6
    near = line.interpolate(s); ox, oz = pg.centroid.x-near.x, pg.centroid.y-near.y; ol = math.hypot(ox, oz) or 1
    for _ in range(12):
        if pg.distance(line) >= need: break
        pg = translate(pg, ox/ol*.6, oz/ol*.6)
    else: dropped += 1; continue
    pts = list(pg.exterior.coords)[:-1]
    if Polygon(pts).exterior.is_ccw: pts = pts[::-1]
    lv = t.get('building:levels'); city = s < 6000; seed = e['id'] % 997/997; ar = pg.area
    if lv: lv = int(float(lv))
    elif t['building'] in ('roof','hut','shed','carport'): lv = 1
    elif city: lv = 1 if ar < 60 else (2+int(seed*3) if ar > 350 else 1+int(seed*2.6))
    else: lv = 2 if (ar > 90 and seed > .55) else 1
    B.append(dict(s=round(s), l=lv, k=t['building'], n=t.get('name'), f=int(t.get('amenity') == 'fuel'), a=round(ar), r=round(seed, 3), p=[[round(x, 2), round(z, 2)] for x, z in pts]))
# Lahug to Busay is thinly mapped in OSM: add Overture footprints (Google, Microsoft) where nothing stands yet
if (raw/'overture.json').exists():
    import zlib
    from shapely.strtree import STRtree
    from shapely.ops import unary_union
    placed = [Polygon(b['p']).buffer(0) for b in B]; tree = STRtree(placed); fresh = []
    lanes = unary_union([LineString([(q[0], q[2]) for q in r_['p']]).buffer(r_['w']+.3) for r_ in side if line.project(Point(r_['p'][0][0], r_['p'][0][2])) < 6300])
    k8 = int(8/2); tx, tz = r[k8+1]-r[k8]; tl = math.hypot(tx, tz); shell = Point(r[k8][0]-tz/tl*(hw[k8]+8), r[k8][1]+tx/tl*(hw[k8]+8)).buffer(9)
    why = dict(far=0, small=0, dup=0, road=0, lane=0, shell=0, added=0)
    todo = []
    for o in json.load(open(raw/'overture.json')):
        if o['src'] == 'OpenStreetMap': continue
        pg = Polygon([P(*q) for q in o['p']]).buffer(0)
        if pg.geom_type != 'Polygon': continue
        pg = Polygon(pg.exterior).simplify(.35)
        if pg.distance(line) > 40 or line.project(pg.centroid) >= 6000: why['far'] += 1
        elif pg.area < 9: why['small'] += 1
        else: todo.append((pg, o))
    clash = lambda pg, q: pg.intersection(q).area > .08*min(pg.area, q.area)
    for pg, o in sorted(todo, key=lambda t: -t[0].area):
        s = line.project(pg.centroid); need = np.interp(s, S, hw)+1.6; near = line.interpolate(s); ox, oz = pg.centroid.x-near.x, pg.centroid.y-near.y; ol = math.hypot(ox, oz) or 1
        for _ in range(8):
            if pg.distance(line) >= need: break
            pg = translate(pg, ox/ol*.6, oz/ol*.6)
        else: why['road'] += 1; continue
        if pg.intersects(shell): why['shell'] += 1; continue
        if pg.intersection(lanes).area > .12*pg.area: why['lane'] += 1; continue
        if any(clash(pg, placed[i]) for i in tree.query(pg)) or any(clash(pg, q) for q in fresh if q.distance(pg) == 0): why['dup'] += 1; continue
        fresh.append(pg); why['added'] += 1
        pts = list(pg.exterior.coords)[:-1]
        if pg.exterior.is_ccw: pts = pts[::-1]
        ar = pg.area; seed = zlib.crc32(o['id'].encode()) % 997/997
        lv = o['l'] or (round(o['h']/3.05) if o['h'] else None) or (1 if ar < 45 else 2+int(seed*3) if ar > 350 else 1+int(seed*2.6))
        B.append(dict(s=round(s), l=max(1, int(lv)), k='yes', n=o['n'], f=0, a=round(ar), r=round(seed, 3), p=[[round(x, 2), round(z, 2)] for x, z in pts]))
    print('overture', why)
B.sort(key=lambda b: b['s'])

pois = []
for e in osm:
    t = e.get('tags', {}); nm = t.get('name')
    if not nm or not ('place' in t or 'tourism' in t or t.get('amenity') == 'fuel'): continue
    q = e if 'lat' in e else (e.get('geometry') or [e.get('bounds') and dict(lat=e['bounds']['minlat'], lon=e['bounds']['minlon'])])[0]
    if not q: continue
    x, z = P(q['lon'], q['lat']); pt = Point(x, z)
    if pt.distance(line) < 120: pois.append(dict(n=nm, s=round(line.project(pt)), t='place' if 'place' in t else t.get('tourism', 'fuel'), x=round(x, 1), z=round(z, 1), d=round(pt.distance(line))))
pois.sort(key=lambda p: p['s'])

# ---- 24 m heightmap, decimetres, 4 km margin
m = 4000; x0, z0 = np.floor(r.min(0)/192)*192-m//192*192; x1, z1 = np.ceil(r.max(0)/192)*192+m//192*192
xs, zs = np.arange(x0, x1+1, 24), np.arange(z0, z1+1, 24); X, Zg = np.meshgrid(xs, zs)
H = dem(X, Zg); (H*10).round().astype('<i2').tofile(out/'dem.bin')
json.dump(dict(length=line.length, stations=n, dem=dict(x0=x0, z0=z0, step=24, nx=len(xs), nz=len(zs)), side=side, buildings=B, pois=pois), open(out/'world.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print('side', len(side), 'buildings', len(B), 'dropped', dropped, 'dem', H.shape, H.min(), H.max())
for p in pois: print(p['s'], p['t'], p['n'], p['d'])
