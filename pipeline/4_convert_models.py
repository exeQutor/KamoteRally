"""Turn the downloaded Sketchfab models (assets/incoming, CC BY 4.0) into compact game models (assets/models).
Forward is +z, up is y, metres, ground at y = 0. Moving parts become nodes of their own; lettering and logos are removed."""
import subprocess, tempfile
from pathlib import Path
from glb import *
from PIL import ImageDraw, ImageFilter, ImageFont, ImageOps
R = Path(__file__).parent.parent; SRC, OUT = R/'assets'/'incoming', R/'assets'/'models'; OUT.mkdir(exist_ok=True)
def mesh(p, sel=None, S=1, off=(0, 0, 0), c=(1, 1, 1)):
    I = p['I'] if sel is None else p['I'][sel]; return compact(dict(P=p['P']*S+np.array(off), N=p['N'], U=p['U'], C=np.tile(np.array(c, float), (len(p['P']), 1)), I=I))
def simplify(m, ratio, err=.02):
    m = dedupe(m)
    with tempfile.TemporaryDirectory() as t:
        m['P'].astype('<f4').tofile(t+'/p'); m['I'].astype('<u4').tofile(t+'/i')
        js = "import{MeshoptSimplifier as S}from'%s/node_modules/three/examples/jsm/libs/meshopt_simplifier.module.js';import fs from'fs';await S.ready;const r=(f,T)=>{const b=fs.readFileSync(f);return new T(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))};const i=r('%s/i',Uint32Array);fs.writeFileSync('%s/o',Buffer.from(S.simplify(i,r('%s/p',Float32Array),3,Math.floor(i.length*%f/3)*3,%f)[0].buffer))" % (R, t, t, t, ratio, err)
        subprocess.run(['node', '--input-type=module', '-e', js], check=True); m['I'] = np.fromfile(t+'/o', '<u4').reshape(-1, 3).astype(int)
    return compact(m)
size = lambda im, n: im.convert('RGBA' if im.mode == 'RGBA' else 'RGB').resize((n, n), Image.LANCZOS)
def group(items):
    out = {}
    for k, m in items: out.setdefault(k, []).append(m)
    return {k: join(v) for k, v in out.items()}
box = lambda q: (q.min(0), q.max(0))

def bike():
    G = Glb(SRC/'akt_tt_ds_200_repainted.glb'); ps = G.parts(); S = .0026; off = (0, 287.6*S, -.04); nodes = {'body': [], 'front': [], 'wf': [], 'wr': []}; M = [m['name'] for m in G.g['materials']]
    whole = {**{k: 'wf' for k in (0, 1, 6, 44, 45)}, **{k: 'wr' for k in (51, 52, 55, 30, 31, 57)}, **{k: 'front' for k in (53, 60, 61, 78, 32, 33, 49, 50, 81, 82, 83, 76)}}
    dark = None
    for k, p in enumerate(ps):
        if k == 33: # crossbar pad with a brand name on it: point it at a plain dark spot of the texture
            L = islands(p['P'], p['I'], .05)
            for l in np.unique(L):
                if (L == l).sum() == 32: v = np.unique(p['I'][L == l]); p['U'][v] = p['U'][p['I'][L != l][0, 0]]
        if k in whole: nodes[whole[k]].append((M[p['mat']], mesh(p, None, S, off))); continue
        if k in (2, 3, 25): # fork legs, boots, yokes and brake hose turn with the bars; the rest stays on the frame
            L = islands(p['P'], p['I'], .05); fr = np.zeros(len(L), bool)
            for l in np.unique(L):
                a, b = box(p['P'][p['I'][L == l].ravel()]); c = (a+b)/2
                if (k == 2 and c[2] > 135) or (k == 3 and c[2] > 140) or (k == 25 and c[2] > 180): fr |= L == l
            nodes['front'].append((M[p['mat']], mesh(p, fr, S, off))); nodes['body'].append((M[p['mat']], mesh(p, ~fr, S, off))); continue
        nodes['body'].append((M[p['mat']], mesh(p, None, S, off)))
    mats = {}
    for m in G.g['materials']:
        b = m['pbrMetallicRoughness']; t = {'col': G.tex(b.get('baseColorTexture')), 'mr': G.tex(b.get('metallicRoughnessTexture')), 'nor': G.tex(m.get('normalTexture'))}; n = m['name']
        if n == 'GLASS': mats[n] = dict(color=(.82, .9, .95), rough=.08, metal=.1); continue
        if n == 'material': # tank graphics: letters become plain red
            a = np.asarray(t['col'].convert('RGB')).astype(int); w = (a.min(2) > 75) & (a.max(2)-a.min(2) < 60); w = np.asarray(Image.fromarray((w*255).astype('u1')).filter(ImageFilter.MaxFilter(7))) > 0; near = np.asarray(Image.fromarray((((a[..., 0] > 120) & (a[..., 1] < 70))*255).astype('u1')).filter(ImageFilter.MaxFilter(91))) > 0
            a[w & near] = (205, 32, 30); a[w & ~near] = (40, 40, 40); t['col'] = Image.fromarray(a.astype('u1'))
        if n == 'cobre': t['col'] = Image.new('RGB', (8, 8), (150, 140, 118)); t['nor'] = None; t['mr'] = None; mats[n] = dict(col=t['col'], rough=.42, metal=.75); continue
        mats[n] = dict(col=size(t['col'], 1024), mr=size(t['mr'], 512), nor=size(t['nor'], 512) if n in ('plastic', 'plastic_0') else None)
    ax = lambda k: (np.array(box(ps[k]['P'])).mean(0)*S+np.array(off)).tolist(); wf, wr = ax(1), ax(52); head = [0, 116.9*S+off[1], 155.2*S+off[2]]
    write(str(OUT/'bike.glb'), {'body': ((0, 0, 0), group(nodes['body'])), 'front': (head, group(nodes['front'])), 'wf': (wf, group(nodes['wf'])), 'wr': (wr, group(nodes['wr']))}, mats, 'Akt Tt Ds 200 repainted by EmanuelRestrepoVelez, CC BY 4.0, modified'); print(' axles', np.round(wf, 3), np.round(wr, 3), 'head', np.round(head, 3))

def cars():
    G = Glb(SRC/'generic_passenger_car_pack.glb'); ps = G.parts(); S = .0009; T = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float); nodes, mats, shared = {}, {}, {}
    pick = {'Compact': 'compact', 'Hatchback': 'hatch', 'minivan': 'minivan', 'Offroad': 'offroad', 'Pickup': 'pickup', 'Sedan': 'sedan', 'SUV': 'suv', 'Wagon': 'wagon'}
    def tex(ref, n):
        k = (G.g['textures'][ref['index']]['source'], n)
        if k not in shared: shared[k] = size(G.tex(ref), n)
        return shared[k]
    for pre, name in pick.items():
        body = [p for p in ps if p['name'].startswith(pre) and 'ody_' in p['name'] and not p['name'].startswith('Wheel')]; inv = np.linalg.inv(body[0]['M']); items = []; low = 1e9; wheels = {}
        near = lambda P: P@inv[:3, :3].T+inv[:3, 3]; k0 = np.abs(np.linalg.det(inv[:3, :3]))**(1/3); k1 = np.abs(np.linalg.det(body[0]['M'][:3, :3]))**(1/3)
        def conv(p): L = near(p['P'])@T.T*S; N = unit(p['N']@inv[:3, :3].T@T.T); return dict(P=L, N=N, U=p['U'], C=np.ones((len(L), 3)), I=p['I'])
        ext = max(np.abs(near(body[0]['P'])).max(0))*S
        for p in body:
            m = G.g['materials'][p['mat']]; kind = 'glass' if m['name'].startswith('Glass') else 'optics' if m['name'].startswith('Optics') else name; items.append((kind, conv(p))); b = m['pbrMetallicRoughness']
            if kind == name:
                a = np.asarray(tex(b['baseColorTexture'], 1024).convert('RGB')).astype(float)/255; r = np.asarray(tex(b['metallicRoughnessTexture'], 1024).convert('RGB')).astype(float)/255; pm = np.asarray(Image.fromarray((((r[..., 1] < .25) & (r[..., 2] < .3))*255).astype('u1')).filter(ImageFilter.MinFilter(3))).astype(float)/255
                v = a.max(2); key = np.percentile(v[pm > .5], 80); g = np.clip(v/key, 0, 1.1)*.9; a = np.where(pm[..., None] > .5, g[..., None], a); a[..., 0] = np.where(pm > .5, g, a[..., 0]) # paint becomes grey: the game tints it
                r2 = np.dstack([pm, r[..., 1], r[..., 2]]); mats[name] = dict(col=Image.fromarray((np.clip(a, 0, 1)*255).astype('u1')), mr=Image.fromarray((r2*255).astype('u1')).resize((512, 512)))
            elif kind == 'glass': mats['glass'] = dict(color=(.03, .045, .055), rough=.06, metal=.4)
            else: mats['optics'] = dict(col=tex(b['baseColorTexture'], 512), rough=.25, metal=.1)
        for p in ps:
            if not p['name'].startswith('Wheel'): continue
            c = conv(p); m = c['P'].mean(0)
            if abs(m[0]) < 1.3 and abs(m[2]) < 2.6 and abs(m[1]) < 1: wheels.setdefault((m[0] > 0, m[2] > 0), []).append((p, c))
        lo = min(c['P'][:, 1].min() for w in wheels.values() for _, c in w); up = np.array([0, -lo, 0]); q = np.concatenate([m['P'] for _, m in items]); mid = np.array([0, 0, -(q[:, 2].min()+q[:, 2].max())/2]); sh = up+mid
        for _, m in items: m['P'] = m['P']+sh
        nodes[name+':body'] = ((0, 0, 0), group(items)); info = []
        for i, (k, w) in enumerate(sorted(wheels.items())):
            its = []
            for p, c in w:
                mt = G.g['materials'][p['mat']]; b = mt['pbrMetallicRoughness']; c['P'] = c['P']+sh; key = name+'_wheel'; its.append((key, c))
                if 'Wheel' in mt['name'] or 'Wheek' in mt['name']: mats[key] = dict(col=tex(b['baseColorTexture'], 512), rough=.6, metal=.15)
            its = group(its); P = np.concatenate([m['P'] for m in its.values()]); c = (P.min(0)+P.max(0))/2; nodes[f'{name}:w{i}'] = (c.tolist(), its); info.append((round(c[0], 2), round(c[2], 2), round((P[:, 1].max()-P[:, 1].min())/2, 3)))
        a, b = box(q); print(' ', name, 'size', np.round(b-a, 2), 'wheels', info)
    write(str(OUT/'cars.glb'), nodes, mats, 'Generic passenger car pack by Comrade1280, CC BY 4.0, modified')

def jeepney():
    G = Glb(SRC/'jeepney.glb'); ps = G.parts(); S = .262; off = np.array([-.83*S, 2.854*S, 4.2*S]); body, wheels = [], {}; spots = [(x, z) for x in (-2.6, 4.25) for z in (4.32, -11.29)]
    flat = {1: (.5, .03, .03), 2: (.02, .02, .02), 3: (.8, .3, .02), 7: (.25, .25, .25), 8: (.42, .32, .24), 9: (.4, .2, .14), 10: (.022, .022, .024), 12: (.5, .5, .5), 13: (.4, .3, .25), 14: (.62, .64, .66), 15: (.1, .1, .1), 16: (.42, .42, .43), 6: (.02, .2, .5)}
    im = G.image(0).convert('RGB'); d = ImageDraw.Draw(im); lab = Image.new('RGB', (543, 133), (250, 246, 232)); e = ImageDraw.Draw(lab); f = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
    e.rectangle((5, 5, 537, 127), outline=(190, 25, 30), width=6); e.text((271, 46), 'LAHUG - BUSAY', font=f(56), fill=(190, 25, 30), anchor='mm'); e.text((271, 100), 'BALAMBAN', font=f(40), fill=(20, 60, 140), anchor='mm'); im.paste(ImageOps.flip(lab), (10, 886))
    for k, p in enumerate(ps):
        m = p['mat']
        if m in (4, 5) or p['name'] in ('Object_15', 'Object_14', 'Object_13', 'Object_20', 'Object_16', 'Object_21', 'Object_3'): continue # see-through sheets, route boards of another city, dashboard clutter
        key, c = ('livery', (1, 1, 1)) if m in (0, 11) else ('plain', flat[m]); L = islands(p['P'], p['I'], .002); own = np.zeros(len(L), bool)
        for l in np.unique(L):
            s = L == l; a, b = box(p['P'][p['I'][s].ravel()]); e_, cc = b-a, (a+b)/2
            if m == 0 and abs(cc[0]-.83) < .05 and 1.3 < cc[1] < 1.5 and cc[2] > 7 and e_[0] < 1.05: own |= s; continue # carmaker's star on the grille
            for i, (x, z) in enumerate(spots):
                if abs(cc[0]-x) < 1 and np.hypot(cc[1]+1.1, cc[2]-z) < .25 and max(e_[1], e_[2]) < 3.7 and e_[0] < 1.6 and abs(e_[1]-e_[2]) < .4: 
                    own |= s
                    if s.sum() < 4000: wheels.setdefault(i, []).append((key, mesh(p, s, S, off, c)))
        if (~own).any(): body.append((key, mesh(p, ~own, S, off, c)))
    out = {'body': ((0, 0, 0), {k: simplify(m, .28 if k == 'livery' else .3) for k, m in group(body).items()})}
    full = max(wheels, key=lambda i: (any(k == 'plain' for k, _ in wheels[i]), sum(len(m['I']) for _, m in wheels[i])))
    for i, (x, z) in enumerate(spots):
        w = wheels[i] if any(k == 'plain' and len(m['I']) > 900 for k, m in wheels[i]) else None
        if w is None: # this tyre was stored four times over: borrow a good one
            j = next(j for j in (1, 3, 2, 0) if any(k == 'plain' and len(m['I']) > 900 for k, m in wheels[j]) and (j < 2) == (i < 2)); sh = np.array([0, 0, (z-spots[j][1])*S]); w = [(k, {**m, 'P': m['P']+sh}) for k, m in wheels[j]]
        w = {k: simplify(m, .28, .03) for k, m in group(w).items()}; P = np.concatenate([m['P'] for m in w.values()]); c = (P.min(0)+P.max(0))/2; out[f'w{i}'] = (c.tolist(), w); print('  wheel', np.round(c, 2), 'r', round((P[:, 1].max()-P[:, 1].min())/2, 3))
    write(str(OUT/'jeepney.glb'), out, dict(livery=dict(col=size(im, 1024), rough=.35, metal=.1, double=True), plain=dict(rough=.5, metal=.15, double=True)), 'Jeepney by Maclin Macalindong, CC BY 4.0, modified')

def tricycle():
    G = Glb(SRC/'lowpoly_traysikeltricycle.glb'); S = .037; off = np.array([12.5*S, 0, 19.7*S]); ps = G.parts(); lo = min(p['P'][:, 1].min() for p in ps); off[1] = -lo*S; body, wheels = [], {0: [], 1: [], 2: []}; spots = [(-.47, -.45), (-.47, -39.04), (-31.96, -36.97)]
    for p in ps: y = p['P'][:, 1]*S+off[1]; p['P'][:, 1] = (np.where(y > 1.2, 1.2+(y-1.2)*1.6, y)-off[1])/S # lift the roof so a driver fits under it
    for p in ps:
        m = G.g['materials'][p['mat']]; ext = m.get('pbrMetallicRoughness', {}).get('baseColorFactor', [1, 1, 1, 1])[:3]; key = 'paint' if ext[0] > .25 and ext[0] > ext[2]*1.6 and len(p['I']) > 1000 else 'plain'; c = (1, 1, 1) if key == 'paint' else ext; print('  ', p['name'], m['name'], np.round(ext, 2), key)
        L = islands(p['P'], p['I'], .01); own = np.zeros(len(L), bool)
        for l in np.unique(L):
            s = L == l; a, b = box(p['P'][p['I'][s].ravel()]); cc = (a+b)/2; e = b-a
            for i, (x, z) in enumerate(spots):
                r = np.hypot(p['P'][p['I'][s].ravel()][:, 1]-9.54, p['P'][p['I'][s].ravel()][:, 2]-z).max()
                if abs(cc[0]-x) < 2.5 and r < 10.9 and e[0] < 4.2: own |= s; wheels[i].append(('plain', mesh(p, s, S, off, ext))); break
        if (~own).any(): body.append((key, mesh(p, ~own, S, off, c)))
    out = {'body': ((0, 0, 0), group(body))}
    for i, w in wheels.items(): P = np.concatenate([m['P'] for _, m in w]); c = (P.min(0)+P.max(0))/2; out[f'w{i}'] = ([c[0], 9.54*S+off[1], c[2]], group(w)); print('  wheel', np.round(c, 2), 'r', round((P[:, 1].max()-P[:, 1].min())/2, 3), sum(len(m['I']) for _, m in w))
    q = np.concatenate([m['P'] for _, m in body]); print('  size', np.round(box(q), 2).tolist()); write(str(OUT/'tricycle.glb'), out, dict(plain=dict(rough=.5, metal=.1, double=True), paint=dict(rough=.35, metal=.1, double=True)), 'Lowpoly Traysikel by Joshua Rei, CC BY 4.0, modified')

def plants():
    nodes, mats = {}, {}
    for f, name, S, leaf in (('coconut_palm', 'palm', .016, (2,)), ('banana_plant', 'banana', .0115, (1, 2))):
        G = Glb(SRC/(f+'.glb')); by = []
        for p in G.parts():
            k = p['mat']; b = G.g['materials'][k]['pbrMetallicRoughness']; im = G.tex(b['baseColorTexture'])
            if k in leaf or k == 0 or (name, k) in (('palm', 1), ('banana', 3)): key = f'{name}{k}'; mats[key] = dict(col=size(im, 512 if k in leaf else 256), rough=1, alpha=im.mode == 'RGBA', double=k in leaf or im.mode == 'RGBA'); c = (1, 1, 1)
            else: key = 'stem'; mats['stem'] = dict(rough=1); c = ((np.asarray(im.convert('RGB').resize((1, 1), Image.BOX))[0, 0]/255.)**2.2)
            by.append((key, mesh(p, None, S if np.ptp(p['P'][:, 1]) > 20 else S*100, (0, 0, 0), c)))
        g = group(by); q = np.concatenate([m['P'] for m in g.values()]); print('  ', name, np.round(box(q), 2).tolist()); nodes[name] = ((0, 0, 0), g)
    write(str(OUT/'plants.glb'), nodes, mats, 'Coconut Palm and Banana Plant by evolveduk, CC BY 4.0, modified')
def weld(m): # join points at the same place, ignoring normals, so flat-coloured parts simplify well
    m = compact(m); _, i, inv = np.unique(np.round(m['P']*1e4).astype('i8'), axis=0, return_index=True, return_inverse=True); I = inv.ravel()[m['I']]; I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]; return dict(I=I, **{a: m[a][i] for a in 'PNUC'})
def crease(m, deg=38): # normals smooth across gentle edges only
    T = m['P'][m['I']]; f = np.cross(T[:, 1]-T[:, 0], T[:, 2]-T[:, 0]); u = unit(f); v = m['I'].ravel(); o = np.argsort(v, kind='stable'); tri = o//3; N = np.zeros((len(v), 3)); cut = np.flatnonzero(np.diff(v[o]))+1
    for g, t in zip(np.split(o, cut), np.split(tri, cut)): N[g] = ((u[t]@u[t].T > np.cos(np.radians(deg)))[..., None]*f[t][None]).sum(1)
    return dict(P=m['P'][v], N=unit(N), U=m['U'][v], C=m['C'][v], I=np.arange(len(v)).reshape(-1, 3))
def lean(m, ratio, err=.01): m = weld(m); return crease(simplify(m, ratio, err) if ratio < 1 else m)
def turn(ps, A, off):
    for p in ps: p['P'] = p['P']@np.array(A, float).T+np.array(off); p['N'] = unit(p['N']@np.array(A, float).T)
def spin(p, axles, r): # triangles that belong to a wheel: round pieces centred on an axle; returns -1 or the wheel number per triangle
    L = islands(p['P'], p['I'], .0008); out = np.full(len(L), -1)
    for l in np.unique(L):
        s = L == l; q = p['P'][p['I'][s].ravel()]; a, b = box(q); c = (a+b)/2; e = b-a
        for i, (y, z) in enumerate(axles):
            if np.hypot(c[1]-y, c[2]-z) < .05*r+.004 and np.hypot(q[:, 1]-y, q[:, 2]-z).max() < r*1.05 and abs(e[1]-e[2]) < .12*r+.004: out[s] = i
    return out
grey = lambda im, mask, q=80: (lambda a: (lambda v: Image.fromarray((np.clip(np.where(mask[..., None], (np.clip(v/np.percentile(v[mask], q), 0, 1.1)*.9)[..., None], a), 0, 1)*255).astype('u1')))(a.max(2)))(np.asarray(im.convert('RGB')).astype(float)/255)
def masked(im, mr, mask, n=512): # paint mask goes in the red channel, as for the cars
    r = np.asarray(mr.convert('RGB').resize(im.size)).copy(); r[..., 0] = mask*255; return dict(col=size(grey(im, mask), n), mr=size(Image.fromarray(r), n))
def report(name, nodes):
    q = np.concatenate([m['P'] for k, (_, g) in nodes.items() if k.startswith(name+':') for m in g.values()]); a, b = box(q); print(' ', name, 'size', np.round(b-a, 2), 'from', np.round(a, 2), 'tris', sum(len(m['I']) for k, (_, g) in nodes.items() if k.startswith(name+':') for m in g.values()), 'wheels', [np.round(p, 2).tolist() for k, (p, _) in nodes.items() if k.startswith(name+':w')])

def twowheel():
    from scipy import ndimage
    nodes, mats = {}, dict(plain=dict(rough=.42, metal=.15, double=True), paint_two=dict(rough=.28, metal=.1, double=True))
    # modern scooter
    G = Glb(SRC/'electric_scooter.glb'); ps = G.parts(); S = .86; turn(ps, np.eye(3)*S, (0, 0, .04)); key = ['maxi_tyre', 'paint_maxi', 'maxi_mech', 'maxi_disc']; body, wh = [], [[], []]
    t = ps[0]; f = t['P'][:, 2] > 0; ax = [((lambda a, b: ((a[1]+b[1])/2, (a[2]+b[2])/2))(*box(t['P'][s]))) for s in (f, ~f)]; r = np.ptp(t['P'][f][:, 1])/2
    for p in ps:
        w = spin(p, ax, r)
        for i in (0, 1):
            if (w == i).any(): wh[i].append((key[p['mat']], mesh(p, w == i)))
        if (w < 0).any(): body.append((key[p['mat']], mesh(p, w < 0)))
    for i, k in enumerate(key):
        b = G.g['materials'][i]['pbrMetallicRoughness']; im, mr = G.tex(b['baseColorTexture']).convert('RGB'), G.tex(b['metallicRoughnessTexture'])
        if k == 'paint_maxi':
            a = np.asarray(im).astype(int).copy(); hide = np.zeros(a.shape[:2], bool)
            for x0, y0, x1, y1 in ((330, 180, 450, 320), (60, 500, 180, 640)): # the author's name beside the stripe
                c = a[y0:y1, x0:x1]; L, n = ndimage.label(c[..., 0]-c[..., 2] > 22); big = np.argmax(np.bincount(L.ravel())[1:])+1; kill = ndimage.binary_dilation((L > 0) & (L != big), iterations=4) & (L != big); c[kill] = (85, 85, 85); hide[y0:y1, x0:x1] |= kill
            im = Image.fromarray(a.astype('u1')); q = np.asarray(mr.convert('RGB').resize(im.size)).copy(); q[hide] = np.median(q[ndimage.binary_dilation(hide, iterations=6) & ~hide], 0); mr = Image.fromarray(q); mats[k] = masked(im, mr, (a.min(2) > 135) & (np.ptp(a, axis=2) < 14))
        else: mats[k] = dict(col=size(im, 512 if k != 'maxi_disc' else 256), mr=size(mr, 256))
    nodes['maxi:body'] = ((0, 0, 0), {k: simplify(m, .5, .006) for k, m in group(body).items()})
    for i in (0, 1): nodes[f'maxi:w{i}'] = ((0, *ax[i]), {k: simplify(m, .5, .01) for k, m in group(wh[i]).items()})
    report('maxi', nodes)
    # retro scooter
    G = Glb(SRC/'2004_yamaha_vino_50_xc50rsa26j5st.glb'); ps = G.parts(); S = 1.08; lo = min(p['P'][:, 1].min() for p in ps); turn(ps, np.eye(3)*S, (0, -lo*S, -.01)); body, wh = [], [[], []]; tyre = [ps[49], ps[31]]
    ax = [((lambda a, b: ((a[1]+b[1])/2, (a[2]+b[2])/2))(*box(t['P'][t['I'].ravel()]))) for t in tyre]; r = np.ptp(tyre[0]['P'][:, 1])/2
    for p in ps:
        m = G.g['materials'][p['mat']]; c = np.array(m['pbrMetallicRoughness'].get('baseColorFactor', [1, 1, 1, 1])[:3])
        if m['name'] == 'Plate': c = np.array([.75, .75, .72])
        if m['name'] == 'wheeltxt': c = np.array([.018, .018, .02])
        if m['name'] == 'FhandleSilver.003': c = np.array([.33]*3)
        k, c = ('paint_two', (1, 1, 1)) if m['name'] == 'MainBrown' else ('plain', c); w = spin(p, ax, r)
        for i in (0, 1):
            if (w == i).any(): wh[i].append((k, tuple(c), mesh(p, w == i, c=c)))
        if (w < 0).any(): body.append((k, tuple(c), mesh(p, w < 0, c=c)))
    def packed(L, ratio, err):
        by = {}
        for k, c, m in L: by.setdefault((k, c), []).append(m)
        return group([(k, lean(join(v), ratio, err)) for (k, _), v in by.items()])
    nodes['retro:body'] = ((0, 0, 0), packed(body, .2, .006))
    for i in (0, 1): nodes[f'retro:w{i}'] = ((0, *ax[i]), packed(wh[i], .35, .012))
    report('retro', nodes)
    # underbone: comes as plain white clay, painted here part by part
    G = Glb(SRC/'motorbebek.glb'); ps = G.parts(); S = .82; lo = min(p['P'][:, 1].min() for p in ps); turn(ps, np.eye(3)*S, (0, -lo*S, .19)); K, D, CH, GR = (.016, .016, .018), (.05, .05, .055), (.55, .56, .57), (.2, .2, .21); PT = 'paint'
    col = {**{k: PT for k in (1, 5, 17, 18, 24, 7, 27)}, 4: (.72, .7, .64), 6: K, 14: K, 11: D, 10: D, 0: CH, 12: CH, 9: (.45, .03, .02), 13: (.45, .03, .02), 8: CH, 19: CH, 15: GR, 16: GR, 20: K, 30: K, 21: GR, 22: GR, 23: GR, 25: GR, 26: D, 28: (.75, .78, .8), 29: (.5, .01, .01), 31: CH, 32: D, 33: (.75, .2, .02), 34: (.75, .2, .02)}
    ax = [((lambda a, b: ((a[1]+b[1])/2, (a[2]+b[2])/2))(*box(ps[k]['P']))) for k in (3, 2)]; r = np.ptp(ps[3]['P'][:, 1])/2; body, wh = [], [[], []]
    for k, p in enumerate(ps):
        if k in (2, 3):
            i = int(k == 2); v = np.hypot(p['P'][:, 1]-ax[i][0], p['P'][:, 2]-ax[i][1])/r; ring = np.unique(np.round(v[(v > .7) & (v < .81)], 3)).max(); d = v[p['I']].max(1) > ring+.002; print('  rim edge', ring); wh[i] += [('plain', K, mesh(p, d, c=K)), ('plain', CH, mesh(p, ~d, c=CH))]; continue
        c = col[k]; body.append(('paint_two', (1, 1, 1), mesh(p)) if c == PT else ('plain', c, mesh(p, None, c=c)))
    big = [x for x in body if len(x[2]['I']) > 9000]; small = [x for x in body if len(x[2]['I']) <= 9000]
    nodes['bebek:body'] = ((0, 0, 0), group([*packed(small, .45, .006).items(), *packed(big, .03, .02).items()]))
    for i in (0, 1): nodes[f'bebek:w{i}'] = ((0, *ax[i]), packed(wh[i], .1, .02))
    report('bebek', nodes)
    write(str(OUT/'twowheel.glb'), nodes, mats, 'Electric Scooter by Rzyas; 2004 Yamaha Vino 50 by jmadden64; Motorbebek by alfinabil03; all CC BY 4.0, modified')

def trucks():
    nodes, mats = {}, dict(glass=dict(color=(.03, .045, .055), rough=.06, metal=.4)); T = lambda G, i, k: G.tex(G.g['materials'][i]['pbrMetallicRoughness'][k+'Texture'])
    def finish(name, body, wheels):
        nodes[name+':body'] = ((0, 0, 0), group(body))
        for i, w in enumerate(wheels): g = group(w); P = np.concatenate([m['P'] for m in g.values()]); c = (P.min(0)+P.max(0))/2; nodes[f'{name}:w{i}'] = (c.tolist(), g)
        report(name, nodes)
    # small box truck
    G = Glb(SRC/'lct_3000_07-_low_poly_model.glb'); ps = G.parts(); turn(ps, [[0, 0, -1], [0, 1, 0], [1, 0, 0]], (0, 0, 0)); body, wheels = [], []; key = ['lct', None, 'lct_in', 'paint_lct', 'lct_lights', 'lct_tyre', None, None]
    for p in ps:
        n = p['name']
        if 'WheelStock' in n: wheels.append([('lct_tyre', mesh(p))])
        elif p['mat'] == 1:
            if 'Glass_Driver' in n or 'Windshield' in n: body.append(('glass', mesh(p)))
        elif 'Badges' in n or 'Numberplate' in n: continue
        elif p['mat'] == 3: # tinted cab, plain cargo box
            L = islands(p['P'], p['I'], .001); cab = np.array([0]*len(L), bool)
            for l in np.unique(L): s = L == l; a, b = box(p['P'][p['I'][s].ravel()]); cab[s] = (a[2]+b[2])/2 > 1.15
            for s, k in ((cab, 'paint_lct'), (~cab, 'panel')):
                if s.any(): body.append((k, mesh(p, s)))
        else: body.append((key[p['mat']], mesh(p)))
    mats.update(lct=dict(col=size(T(G, 0, 'baseColor'), 1024), rough=.6, metal=.2), lct_in=dict(col=size(T(G, 2, 'baseColor'), 256), rough=.9), lct_lights=dict(col=size(T(G, 4, 'baseColor'), 512), rough=.2), lct_tyre=dict(col=size(T(G, 5, 'baseColor'), 512), rough=.6, metal=.1), paint_lct=dict(rough=.3, metal=.1), panel=dict(color=(.6, .61, .62), rough=.45, metal=.15))
    finish('box', body, wheels)
    # flatbed
    G = Glb(SRC/'flatbed_truck_-_free_low_poly.glb'); ps = G.parts(); turn(ps, np.eye(3)*.86, (0, 0, 2.38)); key = ['flat_chassis', 'paint_flat1', 'flat_in', 'paint_flat2', 'glass', 'flat_bed', 'flat_wheel']; finish('flatbed', [(key[p['mat']], mesh(p)) for p in ps if p['mat'] != 6], [[('flat_wheel', mesh(p))] for p in ps if p['mat'] == 6])
    for i, k in enumerate(key):
        if k == 'glass': continue
        im = T(G, i, 'baseColor').convert('RGB'); mr = T(G, i, 'metallicRoughness')
        if k.startswith('paint'): a = np.asarray(im).astype(int); mats[k] = masked(im, mr, a[..., 2]-a[..., 0] > 45)
        else: mats[k] = dict(col=size(im, 256 if k == 'flat_in' else 512), mr=size(mr, 256))
    # ten-wheel dump truck: its texture is a sheet of plain colours
    G = Glb(SRC/'japanese_dump_truck.glb'); ps = G.parts(); S = .92; turn(ps, np.eye(3)*S, (0, .52*S, -.72)); im = T(G, 0, 'baseColor').convert('RGB'); a = np.asarray(im).astype(float)/255; body, wheels = [], []
    for k, p in enumerate(ps):
        if p['mat'] == 1: body.append(('glass', mesh(p))); continue
        uv = p['U'][p['I']].mean(1) % 1; c = a[np.clip((uv[:, 1]*64).astype(int), 0, 63), np.clip((uv[:, 0]*64).astype(int), 0, 63)]; g = (c[:, 1] > c[:, 0]*1.8) & (c[:, 1] > c[:, 2]*1.8)
        for s, n in ((g, 'paint_dump'), (~g, 'dump_plain')):
            if not s.any(): continue
            m = mesh(p, s) if n == 'paint_dump' else None
            if m is None: I = p['I'][s]; v = I.ravel(); m = dict(P=p['P'][v], N=p['N'][v], U=p['U'][v], C=np.repeat(c[s]**2.2, 3, 0), I=np.arange(len(v)).reshape(-1, 3))
            (wheels.append([(n, m)]) if k > 10 else body.append((n, m)))
    mats.update(dump_plain=dict(rough=.5, metal=.15, double=True), paint_dump=dict(rough=.45, metal=.15, double=True)); finish('dump', body, wheels)
    write(str(OUT/'trucks.glb'), nodes, mats, "LCT 3000 '07 by Daniel Zhabotinsky; Flatbed Truck by xabokhlo; Japanese Dump Truck by Pavel Gorbachev; all CC BY 4.0, modified")
for job in (bike, cars, jeepney, tricycle, plants, twowheel, trucks):
    if len(sys.argv) < 2 or job.__name__ in sys.argv[1:]: print(job.__name__); job()
