"""Fetch OpenStreetMap roads, buildings and places along the route (ODbL)."""
import json, subprocess, sys, time
from pathlib import Path
from shapely.geometry import LineString
raw = Path(__file__).parent / 'raw'
c = json.load(open(raw/'route.json'))['routes'][0]['geometry']['coordinates']
line = list(LineString(c).simplify(0.00005).coords)
print(len(line), 'query points')
els = {}
N = 90
for i in range(0, len(line)-1, N):
    pts = ','.join(f'{y:.5f},{x:.5f}' for x, y in line[i:i+N+1])
    q = f'''[out:json][timeout:120];(
way[highway](around:120,{pts});
way[building](around:70,{pts});
relation[building](around:70,{pts});
way[waterway](around:150,{pts});
way[natural](around:150,{pts});
way[landuse](around:150,{pts});
nwr[amenity=fuel](around:80,{pts});
node[place](around:1200,{pts});
nwr[tourism](around:150,{pts});
);out body geom;'''
    for k in range(6):
        host = ['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter'][k%2]
        r = subprocess.run(['curl','-s','-m','150','-A','terrain-builder/0.1','--data-urlencode','data@-',host],input=q.encode(),capture_output=True).stdout
        try: d = json.loads(r); break
        except Exception: print('retry', r[:120]); time.sleep(8)
    else: sys.exit('overpass failed')
    for e in d['elements']: els[(e['type'],e['id'])] = e
    print(i, len(els)); time.sleep(2)
json.dump(list(els.values()), open(raw/'osm.json','w'))
