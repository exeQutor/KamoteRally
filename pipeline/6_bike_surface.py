"""Makes assets/made/bike-*.jpg, the bike's roughness (green) and metalness (blue) maps, with red telling rust (0.4) from dirt (1) on bare metal, from the shape and colours in assets/models/bike.glb.
Bare metal 0.2 and metallic, paint 0.5, rust and dirt 0.9 and not metallic. Dirt sits low down and in crevices, rust in patches on bare metal.
Run after 4_convert_models.py: python3 pipeline/6_bike_surface.py (needs Pillow)"""
import io, json, math, struct, sys
from array import array
from pathlib import Path
from PIL import Image
ROOT = Path(__file__).parent.parent; N = 512
METAL, PAINT, DULL = .2, .5, .9
d = (ROOT/'assets/models/bike.glb').read_bytes(); n = struct.unpack('<I', d[12:16])[0]; g = json.loads(d[20:20+n]); B = d[28+n:]
CT = {5120: ('b', 127), 5121: ('B', 255), 5122: ('h', 32767), 5123: ('H', 65535), 5125: ('I', 1), 5126: ('f', 1)}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def acc(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t, m = CT[a['componentType']]; c = NC[a['type']]; o = v.get('byteOffset', 0)+a.get('byteOffset', 0); s = struct.Struct('<%d%s' % (c, t)); st = v.get('byteStride', s.size); k = m if a.get('normalized') else 1
    return [tuple(x/k for x in s.unpack_from(B, o+j*st)) if k != 1 else s.unpack_from(B, o+j*st) for j in range(a['count'])]
def image(ref): v = g['bufferViews'][g['images'][g['textures'][ref['index']]['source']]['bufferView']]; o = v.get('byteOffset', 0); return Image.open(io.BytesIO(B[o:o+v['byteLength']])).convert('RGB').resize((N, N), Image.BOX)
def ss(a, b, x): x = min(1, max(0, (x-a)/(b-a))); return x*x*(3-2*x)
def h(x, y, z, s): v = (x*374761393 ^ y*668265263 ^ z*1442695041 ^ s*1274126177) & 0xffffffff; v = (v ^ v >> 13)*1274126177 & 0xffffffff; return ((v ^ v >> 16) & 0xffff)/65535
def noise(x, y, z, s):
    i, j, k = math.floor(x), math.floor(y), math.floor(z); a, b, c = x-i, y-j, z-k; a, b, c = a*a*(3-2*a), b*b*(3-2*b), c*c*(3-2*c); r = 0
    for u, p in ((0, 1-a), (1, a)):
        for v, q in ((0, 1-b), (1, b)): r += p*q*(h(i+u, j+v, k, s)*(1-c)+h(i+u, j+v, k+1, s)*c)
    return r
def places(mat): # where on the bike each texel lies
    P = [None]*(N*N)
    for nd in g['nodes']:
        if 'mesh' not in nd: continue
        t = nd.get('translation', [0, 0, 0])
        for p in g['meshes'][nd['mesh']]['primitives']:
            if p['material'] != mat: continue
            pos, uv = acc(p['attributes']['POSITION']), acc(p['attributes']['TEXCOORD_0']); I = [q[0] for q in acc(p['indices'])] if 'indices' in p else range(len(pos))
            for q in range(0, len(I), 3):
                T = I[q:q+3]; (ax, ay), (bx, by), (cx, cy) = [((uv[i][0])*N-.5, (uv[i][1])*N-.5) for i in T]; A = [[pos[i][m]+t[m] for m in range(3)] for i in T]; D = (bx-ax)*(cy-ay)-(cx-ax)*(by-ay)
                if abs(D) < 1e-9 or max(ax, bx, cx)-min(ax, bx, cx) > N: continue
                for y in range(math.floor(min(ay, by, cy)), math.ceil(max(ay, by, cy))+1):
                    for x in range(math.floor(min(ax, bx, cx)), math.ceil(max(ax, bx, cx))+1):
                        v = ((x-ax)*(cy-ay)-(cx-ax)*(y-ay))/D; w = ((bx-ax)*(y-ay)-(x-ax)*(by-ay))/D; u = 1-v-w
                        if u >= -.02 and v >= -.02 and w >= -.02: P[y % N*N+x % N] = (*(u*A[0][m]+v*A[1][m]+w*A[2][m] for m in range(3)), nd['name'] in ('wf', 'wr'))
    seen = sum(p is not None for p in P)
    for _ in range(4): # a margin, so that seams do not show
        Q = P[:]
        for k, p in enumerate(P):
            if p is None: Q[k] = P[k-1] or P[(k+1) % (N*N)] or P[k-N] or P[(k+N) % (N*N)]
        P = Q
    return P, seen
for mat, m in enumerate(g['materials']):
    p = m['pbrMetallicRoughness']; old = p.get('metallicRoughnessTexture')
    if not old: continue
    P, seen = places(mat); C = image(p['baseColorTexture']).load(); O = image(old).load(); out = Image.new('RGB', (N, N)); px = out.load(); rows = [0]*4
    for k, at in enumerate(P):
        x, y = k % N, k//N; ao, rough, metal = O[x, y]; ao /= 255; bare = metal > 128; r, gr, b = C[x, y]
        base = DULL-.05 if m['name'] == 'caucho' else METAL if bare else .75 if rough > 122 and max(r, gr, b)-min(r, gr, b) < 24 else PAINT # tyres; bare metal; seat and rubber; paint
        grime = rust = 0
        if at:
            X, Y, Z = at[0]+7, at[1], at[2]; box = Y > .5 and (abs(at[0]) > .17 or Z < -.55) and not at[3] # the aluminium luggage does not rust, it only gets dusty along the bottom
            f = noise(X*11, Y*6, Z*11, 1)*.4+noise(X*38, Y*20, Z*38, 2)*.3+noise(X*110, Y*70, Z*110, 3)*.3; low = .4 if at[3] else 1-ss(.15, .75, Y) # wheels turn, so theirs is even all round
            if box: low = .75*(1-ss(.56, .7, Y))
            grime = ss(.5, .78, low*.4+(1-ao)*.1+f*.55)
            if bare and not box: rust = ss(.55, .68, noise(X*14, Y*14, Z*14, 4)*.4+noise(X*48, Y*48, Z*48, 5)*.3+noise(X*130, Y*130, Z*130, 7)*.3+(1-ao)*.05); grime = max(grime, rust)
            base += (noise(X*8, Y*8, Z*8, 6)-.5)*.08 # handling marks
            rows[0 if grime > .5 else 1 if bare else 2] += 1
        px[x, y] = (round(255*(1-.6*rust)) if bare else 0, round(255*(base+(max(DULL, base)-base)*grime)), round(255*(1-grime) if bare else 0))
    out.save(ROOT/f"assets/made/bike-{m['name']}.jpg", quality=90, subsampling=0, optimize=True); s = sum(rows) or 1
    print(m['name'], f'used {seen*100//(N*N)}%', f'grime {rows[0]*100//s}% bare metal {rows[1]*100//s}% paint, rubber {rows[2]*100//s}%')
