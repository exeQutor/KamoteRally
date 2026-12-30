"""Small GLB reader and writer, plus mesh helpers, for 4_convert_models.py."""
import io, json, struct, sys
import numpy as np
try: from PIL import Image
except ImportError: sys.path.append('/usr/lib/python3/dist-packages'); from PIL import Image
CT = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
class Glb:
    def __init__(s, path):
        d = open(path, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; s.g = json.loads(d[20:20+n]); s.b = d[28+n:]
    def acc(s, i):
        a = s.g['accessors'][i]; v = s.g['bufferViews'][a['bufferView']]; t = np.dtype('<'+CT[a['componentType']]); c = NC[a['type']]; o = v.get('byteOffset', 0)+a.get('byteOffset', 0); st = v.get('byteStride') or t.itemsize*c
        if st == t.itemsize*c: r = np.frombuffer(s.b, t, a['count']*c, o).reshape(-1, c)
        else: r = np.stack([np.frombuffer(s.b, t, c, o+k*st) for k in range(a['count'])])
        r = r.copy(); return r.astype('f4')/np.iinfo(t).max if a.get('normalized') else r
    def image(s, i): v = s.g['bufferViews'][s.g['images'][i]['bufferView']]; o = v.get('byteOffset', 0); return Image.open(io.BytesIO(s.b[o:o+v['byteLength']]))
    def tex(s, ref): return s.image(s.g['textures'][ref['index']]['source']) if ref else None
    def parts(s):
        """every mesh piece in world space: name, material index, P, N, U, I, node matrix"""
        out = []
        def walk(i, M):
            n = s.g['nodes'][i]
            if 'matrix' in n: L = np.array(n['matrix'], float).reshape(4, 4).T
            else:
                L = np.eye(4); x, y, z, w = n.get('rotation', [0, 0, 0, 1])
                L[:3, :3] = np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])*np.array(n.get('scale', [1, 1, 1])); L[:3, 3] = n.get('translation', [0, 0, 0])
            W = M@L
            if 'mesh' in n:
                for p in s.g['meshes'][n['mesh']]['primitives']:
                    A = p['attributes']; P = s.acc(A['POSITION']); N = s.acc(A['NORMAL']) if 'NORMAL' in A else np.zeros_like(P); U = s.acc(A['TEXCOORD_0']) if 'TEXCOORD_0' in A else np.zeros((len(P), 2), 'f4'); I = s.acc(p['indices']).reshape(-1, 3).astype(int) if 'indices' in p else np.arange(len(P)).reshape(-1, 3)
                    out.append(dict(name=n.get('name', ''), mat=p.get('material'), P=P@W[:3, :3].T+W[:3, 3], N=unit(N@np.linalg.inv(W[:3, :3])), U=U, I=I if np.linalg.det(W[:3, :3]) > 0 else I[:, ::-1], M=W, L=P))
            for c in n.get('children', []): walk(c, W)
        for r in s.g['scenes'][s.g.get('scene', 0)]['nodes']: walk(r, np.eye(4))
        return out
unit = lambda v: v/np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-9)
def islands(P, I, tol):
    """connected pieces after welding vertices closer than tol; returns a label per triangle"""
    _, w = np.unique(np.round(P/tol).astype(int), axis=0, return_inverse=True); w = w.ravel(); up = np.arange(w.max()+1)
    T = w[I]
    while True:
        m = up[T].min(1); new = up.copy()
        for k in range(3): np.minimum.at(new, T[:, k], m)
        new = new[new]
        if (new == up).all(): return up[T[:, 0]]
        up = new
def compact(m): u, i = np.unique(m['I'], return_inverse=True); return dict(I=i.reshape(-1, 3), **{a: m[a][u] for a in 'PNUC'})
def dedupe(m):
    m = compact(m)
    k = np.round(np.hstack([m['P']*2e4, m['N']*50, m['U']*4096, m['C']*255])).astype('i8'); _, i, inv = np.unique(k, axis=0, return_index=True, return_inverse=True)
    I = inv.ravel()[m['I']]; I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]; return dict(P=m['P'][i], N=m['N'][i], U=m['U'][i], C=m['C'][i], I=I)
def join(ms):
    o = np.cumsum([0]+[len(m['P']) for m in ms]); return dict(I=np.concatenate([m['I']+k for m, k in zip(ms, o)]), **{a: np.concatenate([m[a] for m in ms]) for a in 'PNUC'})
def write(path, nodes, mats, credit):
    """nodes: {name: (pivot, {material: mesh})}; mats: {name: dict(col, mr, nor = images, color, rough, metal, alpha, double)}"""
    g = dict(asset=dict(version='2.0', copyright=credit), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], buffers=[]); blob = bytearray(); seen = {}
    def view(b): 
        while len(blob) % 4: blob.append(0)
        g['bufferViews'].append(dict(buffer=0, byteOffset=len(blob), byteLength=len(b))); blob.extend(b); return len(g['bufferViews'])-1
    def tex(im):
        if id(im) not in seen:
            f = io.BytesIO(); al = im.mode == 'RGBA'; im.save(f, 'PNG', optimize=True) if al else im.convert('RGB').save(f, 'JPEG', quality=88)
            g.setdefault('images', []).append(dict(bufferView=view(f.getvalue()), mimeType='image/png' if al else 'image/jpeg')); g.setdefault('textures', []).append(dict(source=len(g['images'])-1)); seen[id(im)] = len(g['textures'])-1
        return dict(index=seen[id(im)])
    mi = {}
    for k, m in mats.items():
        p = dict(baseColorFactor=[*m.get('color', (1, 1, 1)), m.get('opacity', 1)], roughnessFactor=m.get('rough', 1), metallicFactor=m.get('metal', 0)); q = dict(name=k, pbrMetallicRoughness=p, doubleSided=bool(m.get('double')))
        if m.get('col') is not None: p['baseColorTexture'] = tex(m['col'])
        if m.get('mr') is not None: p['metallicRoughnessTexture'] = tex(m['mr']); p['roughnessFactor'] = p['metallicFactor'] = 1
        if m.get('nor') is not None: q['normalTexture'] = tex(m['nor'])
        if m.get('alpha'): q.update(alphaMode='MASK', alphaCutoff=.4)
        if m.get('opacity', 1) < 1: q['alphaMode'] = 'BLEND'
        mi[k] = len(g['materials']); g['materials'].append(q)
    def acc(a, t, typ, mm=False):
        d = dict(bufferView=view(a.astype(t).tobytes()), componentType={'<f4': 5126, '<u4': 5125, '<u2': 5123, 'u1': 5121}[t], count=len(a) if typ != 'SCALAR' else a.size, type=typ)
        if t == 'u1': d['normalized'] = True
        if mm: d.update(min=a.min(0).astype(float).tolist(), max=a.max(0).astype(float).tolist())
        g['accessors'].append(d); return len(g['accessors'])-1
    total = 0
    for name, (piv, by) in nodes.items():
        prims = []
        for k, m in by.items():
            m = dedupe(m); total += len(m['I']); P = (m['P']-np.array(piv)).astype('f4'); C = np.hstack([m['C'], np.ones((len(P), 1))])
            prims.append(dict(material=mi[k], indices=acc(m['I'].ravel(), '<u2' if len(P) < 65535 else '<u4', 'SCALAR'), attributes=dict(POSITION=acc(P, '<f4', 'VEC3', True), NORMAL=acc(m['N'], '<f4', 'VEC3'), TEXCOORD_0=acc(m['U'], '<f4', 'VEC2'), COLOR_0=acc(np.clip(C*255, 0, 255), 'u1', 'VEC4'))))
        g['meshes'].append(dict(primitives=prims)); g['nodes'].append(dict(name=name, mesh=len(g['meshes'])-1, translation=[float(v) for v in piv])); g['scenes'][0]['nodes'].append(len(g['nodes'])-1)
    while len(blob) % 4: blob.append(0)
    g['buffers'] = [dict(byteLength=len(blob))]; j = json.dumps(g, separators=(',', ':')).encode(); j += b' '*(-len(j) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28+len(j)+len(blob))+struct.pack('<I4s', len(j), b'JSON')+j+struct.pack('<I4s', len(blob), b'BIN\0')+blob); print(path.split('/')[-1], total, 'triangles', round((28+len(j)+len(blob))/1e6, 2), 'MB')
