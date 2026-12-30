import json, math
from collections import Counter
from pathlib import Path
from shapely.geometry import LineString, Point, Polygon
raw=Path(__file__).parent/'raw'
o=json.load(open(raw/'osm.json'))
c=json.load(open(raw/'route.json'))['routes'][0]['geometry']['coordinates']
LAT0,LON0=10.417,123.8175
kx=111320*math.cos(math.radians(LAT0)); ky=110600
P=lambda lon,lat:((lon-LON0)*kx,(lat-LAT0)*ky)
line=LineString([P(*p) for p in c]); print('len',round(line.length))
bk=Counter(); lv=Counter(); near=Counter(); hw=Counter()
for e in o:
    t=e.get('tags',{})
    if e['type']=='way' and 'building' in t:
        g=[P(q['lon'],q['lat']) for q in e['geometry']]
        if len(g)<4: continue
        pg=Polygon(g); d=pg.distance(line); s=line.project(pg.centroid)
        lv[t.get('building:levels') or t.get('height')]+=1
        if d<40: bk[int(s//2000)*2]+=1
        near[min(int(d//10)*10,60)]+=1
    if e['type']=='way' and 'highway' in t: hw[t['highway']]+=1
print('buildings <40m by km',sorted(bk.items())); print('by dist',sorted(near.items())); print('levels',lv.most_common(8)); print(hw.most_common())
print(Counter((k,e['tags'][k]) for e in o for k in('natural','landuse','waterway','tourism') if k in e.get('tags',{})).most_common(30))
for e in o:
    t=e.get('tags',{})
    if 'place' in t and e['type']=='node':
        p=Point(P(e['lon'],e['lat'])); print('place',t.get('name'),t['place'],round(line.project(p)/1000,1),'km off',round(p.distance(line)))
    if t.get('amenity')=='fuel': 
        q=e if 'lat' in e else e['geometry'][0] if 'geometry' in e else None
        if q: p=Point(P(q['lon'],q['lat'])); print('fuel',e['type'],t.get('name'),round(line.project(p)/1000,2),round(p.distance(line)))
main=[]
for e in o:
    t=e.get('tags',{})
    if e['type']=='way' and 'highway' in t and len(e['geometry'])>1:
        g=LineString([P(q['lon'],q['lat']) for q in e['geometry']])
        m=g.interpolate(.5,normalized=True)
        if m.distance(line)<1.5 and g.length>15 and t['highway'] in('primary','secondary','tertiary','trunk'):
            main.append((round(line.project(m)/1000,2),round(g.length),t.get('name'),t['highway'],t.get('oneway'),t.get('lanes'),t.get('surface'),t.get('width'),t.get('bridge')))
for m in sorted(main,key=lambda m:m[0]): print(m)
