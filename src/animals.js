// Dogs and chickens by the houses. Modelled in code; legs, head, tail and wings bend on the graphics card, as in body.js.
// Dogs rest, watch, trot along the shoulder, and some run beside the bike for a while. Chickens peck about and scatter.
import * as THREE from 'three'
import { dull, pbr } from './pbr.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { Mesh3, loft } from './geo.js'
import { rng, clamp, lerp, smooth } from './ground.js'
import { dodge, shift } from './impact.js'
const D = {}, EU = new THREE.Euler()
const BIN = 100, CAP = 60, UP = new THREE.Vector3(0, 1, 0), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), FIX = 0, COAT = 1, PALE = 2, DARK = 3
// limb: 0 trunk, 1-4 legs (front left, front right, back left, back right), 5 head, 6 tail, 7/8 wings; then how far it bends; then colour zone
class Shape extends Mesh3 {
  constructor() { super(); this.l = [] }
  paint(zone, id = 0, w = () => 1) { for (let i = this.l.length / 3; i < this.p.length / 3; i++) this.l.push(id, w(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]), zone); return this }
  done() { const g = this.build(); g.setAttribute('limb', new THREE.Float32BufferAttribute(this.l, 3)); g.deleteAttribute('uv'); return mergeVertices(g, 1e-4) }
}
const W = '#fff', K = '#14110f'
function dog(floppy) { // a short-haired native dog, 0.5 m at the shoulder
  const m = new Shape(), neck = (x, y, z) => smooth((z * .6 + y - .56) / .12)
  loft(m, [[0, .44, -.31, .05, .06], [0, .44, -.27, .082, .09], [0, .435, -.16, .088, .1], [0, .435, -.02, .088, .098], [0, .42, .1, .1, .125], [0, .42, .2, .102, .135], [0, .44, .27, .08, .11], [0, .47, .31, .045, .065]], W, 14).paint(COAT)
  loft(m, [[0, .355, -.1, .05, .025], [0, .33, .06, .062, .03], [0, .315, .18, .06, .03]], W, 8).paint(PALE)
  loft(m, [[0, .45, .22, .07, .085], [0, .53, .3, .06, .07], [0, .6, .355, .056, .062]], W, 11).paint(COAT, 5, neck)
  m.ball(.078, W, [0, .645, .385], [.94, .92, 1.08], undefined, 14).paint(COAT, 5); loft(m, [[0, .635, .43, .05, .046], [0, .622, .49, .034, .034], [0, .615, .545, .025, .025]], W, 10).paint(PALE, 5); m.ball(.0165, K, [0, .628, .556], [1.1, .85, .8], undefined, 8)
  for (const s of [1, -1]) { m.ball(.0115, K, [s * .036, .664, .449], undefined, undefined, 7); m.box(.002, .008, .07, '#3a211c', [s * .027, .606, .51]) } m.paint(FIX, 5)
  for (const s of [1, -1]) floppy ? m.ball(.045, W, [s * .075, .665, .365], [.35, 1.15, .75], [0, 0, s * .35], 8) : m.add(new THREE.ConeGeometry(.033, .095, 6), W, [s * .047, .745, .362], [.1, 0, -s * .22], [1, 1, .55]); m.paint(DARK, 5)
  loft(m, floppy ? [[0, .475, -.29, .026, .03], [0, .44, -.38, .022, .024], [0, .34, -.45, .017, .018], [0, .27, -.47, .008, .008]] : [[0, .475, -.29, .026, .03], [0, .55, -.36, .025, .026], [0, .64, -.385, .022, .022], [0, .7, -.35, .016, .016], [0, .71, -.31, .007, .007]], W, 8).paint(COAT, 6, (x, y, z) => smooth((-.27 - z) / .08))
  for (const [id, s, z] of [[1, 1, .19], [2, -1, .19], [3, 1, -.22], [4, -1, -.22]]) { const back = id > 2, x = s * .062, w = (a, y) => smooth((.5 - y) / .12)
    loft(m, back ? [[x, .46, z, .034, .07], [x, .36, z + .025, .036, .06], [x, .25, z - .005, .024, .032], [x, .18, z - .045, .018, .022], [x, .08, z - .02, .017, .019], [x, .035, z, .02, .024]] : [[x, .44, z, .032, .05], [x, .34, z - .01, .029, .036], [x, .22, z, .021, .024], [x, .1, z, .018, .02], [x, .035, z + .005, .02, .023]], W, 8).paint(COAT, id, w); m.ball(.027, W, [x, .02, z + .025], [.9, .72, 1.4], undefined, 8).paint(PALE, id) }
  return m.done()
}
function bird(cock) { // hen or rooster, about 0.4 m tall; chicks are small hens
  const m = new Shape(), neck = (x, y, z) => smooth((y - .225) / .08)
  loft(m, cock ? [[0, .27, -.13, .025, .03], [0, .245, -.09, .055, .065], [0, .225, 0, .075, .085], [0, .235, .07, .062, .075], [0, .265, .115, .035, .045]] : [[0, .255, -.13, .022, .03], [0, .225, -.09, .058, .065], [0, .2, 0, .08, .085], [0, .205, .07, .066, .074], [0, .235, .115, .036, .046]], W, 12).paint(COAT)
  const y = cock ? .06 : 0; loft(m, [[0, .225 + y * .6, .075, .048, .055], [0, .29 + y, .11, .033, .036], [0, .345 + y, .122, .024, .026]], W, 10).paint(cock ? PALE : COAT, 5, neck); m.ball(.0285, W, [0, .362 + y, .13], [.88, 1, 1.12], undefined, 10).paint(cock ? PALE : COAT, 5)
  m.add(new THREE.ConeGeometry(.0105, .036, 6), '#c9963a', [0, .358 + y, .172], [1.65, 0, 0]); for (const s of [1, -1]) m.ball(.0055, K, [s * .0235, .369 + y, .14], undefined, undefined, 6).ball(cock ? .012 : .007, '#b3201c', [s * .008, .334 + y, .148], [.6, 1.5, .8], undefined, 6)
  for (let i = 0; i < 4; i++) m.ball(cock ? .0145 : .008, '#c0241f', [0, .392 + y - Math.abs(i - 1.3) * .004, .152 - i * .015], [.35, 1.35, .75], undefined, 6); m.paint(FIX, 5)
  for (const s of [1, -1]) m.ball(.075, W, [s * .066, (cock ? .24 : .213), -.012], [.24, .62, 1.12], [.12, 0, 0], 9).paint(DARK, s > 0 ? 7 : 8)
  if (cock) for (const s of [-1, 0, 1]) loft(m, [[s * .008, .27, -.11, .014, .035], [s * .018, .37, -.17, .012, .036], [s * .026, .41, -.25, .01, .03], [s * .032, .35, -.32, .006, .016]], s ? '#16302b' : '#1d2236', 6).paint(FIX, 6); else m.add(new THREE.ConeGeometry(.05, .13, 7), W, [0, .275, -.15], [-.75, 0, 0], [.4, 1, 1]).paint(DARK, 6)
  for (const [id, s] of [[1, 1], [2, -1]]) { const x = s * .032; m.tube([x, .16, 0], [x, .012, .004], .0085, '#c9a23c', .0065, 6); for (const a of [-.5, 0, .5]) m.box(.007, .007, .045, '#c9a23c', [x + Math.sin(a) * .022, .005, .022 * Math.cos(a) + .004], [0, a, 0]); m.paint(FIX, id) }
  return m.done()
}
const KINDS = [{ make: () => dog(0), hip: .42, front: .19, back: -.22, neck: [.5, .26], tail: [.475, -.29] }, { make: () => dog(1), hip: .42, front: .19, back: -.22, neck: [.5, .26], tail: [.475, -.29] }, { make: () => bird(0), hip: .17, front: 0, back: 0, neck: [.225, .085], tail: [.25, -.12] }, { make: () => bird(1), hip: .17, front: 0, back: 0, neck: [.25, .085], tail: [.27, -.12] }]
const f = v => v.toFixed(3), GL = k => `
attribute vec3 limb; attribute vec4 aLegs, aMove; attribute vec4 aCoat;
vec2 turn(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(p.x * c + p.y * s, p.y * c - p.x * s); }
void bend(inout vec3 p, inout vec3 n) { int id = int(limb.x + .5); float w = limb.y;
  if (id >= 1 && id <= 4) { vec2 o = vec2(${f(k.hip)}, id < 3 ? ${f(k.front)} : ${f(k.back)}); float a = (id == 1 ? aLegs.x : id == 2 ? aLegs.y : id == 3 ? aLegs.z : aLegs.w) * w; p.yz = turn(p.yz - o, a) + o; n.yz = turn(n.yz, a); }
  else if (id == 5) { vec2 o = vec2(${f(k.neck[0])}, ${f(k.neck[1])}); float c = cos(aMove.y * w), s = sin(aMove.y * w); vec2 h = vec2(p.x, p.z - o.y); p.xz = vec2(h.x * c + h.y * s, h.y * c - h.x * s + o.y); n.xz = vec2(n.x * c + n.z * s, n.z * c - n.x * s); p.yz = turn(p.yz - o, -aMove.x * w) + o; n.yz = turn(n.yz, -aMove.x * w); }
  else if (id == 6) { float c = cos(aMove.z * w), s = sin(aMove.z * w); vec2 h = vec2(p.x, p.z - ${f(k.tail[1])}); p.xz = vec2(h.x * c + h.y * s, h.y * c - h.x * s + ${f(k.tail[1])}); }
  else if (id >= 7) { float a = aCoat.w * (id == 7 ? 1. : -1.), c = cos(a), s = sin(a); vec2 o = vec2(id == 7 ? .05 : -.05, .25), h = p.xy - o; p.xy = vec2(h.x * c - h.y * s, h.y * c + h.x * s) + o; }
  vec2 o = vec2(${f(k.hip)}, ${f(k.back)}); p.yz = turn(p.yz - o, aMove.w) + o; n.yz = turn(n.yz, aMove.w); }`
const COATS = ['#a9713c', '#7a4a28', '#c79c62', '#2b2522', '#d8cfbd', '#8f6a45', '#5a4a3e'], HENS = ['#8a4a26', '#b5794a', '#2a2724', '#d9d3c6', '#6e3b22', '#a08562'], COCKS = ['#8c3318', '#a4481c', '#3a2a22', '#c9c2b4']
export class Animals {
  constructor(world) {
    this.w = world; this.g = world.g; this.people = world.people; this.bins = new Map(); this.list = []; this.time = 0; this.r = rng(404)
    this.kinds = KINDS.map(k => { const g = k.make(), at = {}; for (const n of ['aLegs', 'aMove', 'aCoat']) { at[n] = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); at[n].setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, at[n]) }
      const mat = pbr(.9, { vertexColors: true }), dep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), key = () => 'animal' + JSON.stringify([k.hip, k.neck, k.tail]); mat.customProgramCacheKey = dep.customProgramCacheKey = key
      mat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + GL(k)).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, bent = position; bend(bent, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = bent;').replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= limb.z < .5 ? vec3(1.) : limb.z < 1.5 ? aCoat.rgb : limb.z < 2.5 ? mix(aCoat.rgb, vec3(.62, .5, .36), .5) : aCoat.rgb * .62;') }; dull(mat, .35)
      dep.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + GL(k)).replace('#include <begin_vertex>', 'vec3 transformed = position, nn = vec3(0., 1., 0.); bend(transformed, nn);') }
      const m = new THREE.InstancedMesh(g, mat, CAP); m.customDepthMaterial = dep; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; world.scene.add(m); return { m, at } })
    this.homes(); this.strays()
  }
  put(s, o) { const p = { s, seed: this.r() * 100, y: null, look: 0, px: 0, pz: 0, ...o }, b = Math.floor(s / BIN); (this.bins.get(b) ?? this.bins.set(b, []).get(b)).push(p); this.list.push(p); return p }
  coat(set) { return new THREE.Color(set[this.r() * set.length | 0]).multiplyScalar(.85 + this.r() * .3) }
  free(x, z, gap, pad) { if (!this.people.clear(x, z, gap, pad)) return false; for (const p of this.list.slice(-14)) if (Math.hypot(p.x - x, p.z - z) < .7) return false; const b = Math.floor(this.at / BIN); for (let i = b - 1; i <= b + 1; i++) for (const p of this.people.bins.get(i) ?? []) if (p.x !== undefined && Math.hypot(p.x - x, p.z - z) < .9) return false; return true }
  homes() { // near houses that can be seen from the road
    const g = this.g, r = this.r; for (const b of g.world.buildings) { if (b.f || b.s < 60 || b.s > g.length - 60) continue; let cx = 0, cz = 0; for (const p of b.p) { cx += p[0] / b.p.length; cz += p[1] / b.p.length } const near = g.probe(cx, cz); if (near.me > 24 || near.ms < 0) continue; this.at = near.ms * g.ds; const road = g.at(this.at), rad = Math.max(...b.p.map(p => Math.hypot(p[0] - cx, p[1] - cz))), L = Math.hypot(road.x - cx, road.z - cz) || 1, city = this.at < 2600
      const find = (gap, pad) => { for (let i = 0; i < 9; i++) { const q = Math.atan2(road.x - cx, road.z - cz) + (r() - .5) * 2.6, d = rad * (.6 + r() * .5) + 1 + r() * 2.5, x = cx + Math.sin(q) * d, z = cz + Math.cos(q) * d; if (g.probe(x, z).me < 17 && this.free(x, z, gap, pad) && Math.abs(g.height(x + .6, z) - g.height(x - .6, z)) + Math.abs(g.height(x, z + .6) - g.height(x, z - .6)) < .45) return [x, z] } return null }
      if (r() < .22) { const a = find(1.5, .5); if (a) this.put(this.at, { x: a[0], z: a[1], kind: r() < .65 ? 0 : 1, act: ['lie', 'lie', 'sit', 'stand'][r() * 4 | 0], th: r() * 6.28, size: .82 + r() * .22, coat: this.coat(COATS) }) }
      if (r() < (city ? .05 : .24)) { const a = find(2.2, .9); if (!a) continue; const n = 2 + (r() * 4 | 0), chicks = r() < .3 ? 3 + (r() * 4 | 0) : 0, s = this.at; for (let i = 0; i < n + chicks; i++) { const x = a[0] + (r() - .5) * 3, z = a[1] + (r() - .5) * 3; if (!this.people.clear(x, z, 1.8, .3)) continue; const chick = i >= n, cock = i === 0 && r() < .75; this.put(s, { x, z, hx: a[0], hz: a[1], tx: x, tz: z, kind: cock ? 3 : 2, act: 'peck', th: r() * 6.28, size: chick ? .38 : cock ? 1.12 : .92 + r() * .15, coat: chick ? new THREE.Color('#d9b24a') : this.coat(cock ? COCKS : HENS), until: r() * 4, v: 0, flap: 0 }) } } }
  }
  strays() { // dogs that own a stretch of shoulder: some trot up and down it, some wait there and run beside passing bikes
    const g = this.g, r = this.r; for (let s = 300; s < g.length - 200; s += 85) { if (r() > .1 + this.people.town(s) * .3) continue; const o = r() < .5 ? 1 : -1, ok = q => { const a = this.w.side(q, o * (g.at(q).w + OUT)); return !this.w.rails[o > 0 ? 1 : 0][Math.round(q / g.ds)] && this.people.clear(a.x, a.z, .7, .3) }; if (!ok(s)) continue
      let a = s, b = s; while (b < s + 45 && ok(b + 1.5)) b += 1.5; while (a > s - 45 && ok(a - 1.5)) a -= 1.5; if (b - a < 26) continue; this.put(s, { a: a + 1, b: b - 1, o, q: s, dir: 1, act: r() < .55 ? 'chase' : 'trot', kind: r() < .75 ? 0 : 1, size: .86 + r() * .18, coat: this.coat(COATS), v: 0, run: 0, rest: r() * 5, x: 0, z: 0, th: 0 }) }
  }
  road(p, dt, bike, dist) { // one of the shoulder dogs: moves it along its stretch
    const chase = p.act === 'chase'; if (chase && p.run <= 0 && p.rest <= 0 && dist < 13 && bike.v > 2 && bike.v < 25) { p.run = 3 + p.seed % 3; p.dir = Math.cos(bike.th - p.heading) > 0 ? 1 : -1 } // same way as the bike
    let want = 0; if (p.run > 0) { p.run -= dt; want = 7.2; if (p.run <= 0) p.rest = 9 } else { p.rest -= dt; if (chase) { const d = p.s - p.q; if (Math.abs(d) > 1 && p.rest < 6) { p.dir = Math.sign(d); want = 1.7 } } else if (p.rest <= 0) want = 1.5 }
    p.v = lerp(p.v, want, 1 - Math.exp(-3.5 * dt)); if (p.v < .05) p.v = 0; p.q += p.dir * p.v * dt; if (p.q > p.b || p.q < p.a) { p.q = clamp(p.q, p.a, p.b); if (p.run > 0) { p.run = 0; p.rest = 9 } else { p.dir = p.q >= p.b ? -1 : 1; p.rest = 2 + p.seed % 6 } p.v = 0 }
  }
  *around(s, d) { for (let b = Math.floor((s - d) / BIN); b <= Math.floor((s + d) / BIN); b++) for (const p of this.bins.get(b) ?? []) if (p.a === undefined || p.heading !== undefined) yield p }
  update(dt, bike) {
    const T = this.time += dt, low = this.w.quality < 1, far = low ? 75 : 125, n = [0, 0, 0, 0], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), at = {}, cam = this.w.camera.matrixWorld.elements; this.shown = 0
    for (let b = Math.floor((bike.along - far) / BIN); b <= Math.floor((bike.along + far) / BIN); b++) for (const p of this.bins.get(b) ?? []) {
      const bird = p.kind > 1; let x = p.x, z = p.z, y = p.y, th = p.th, tilt = 0
      if (p.a !== undefined) { const c = this.g.at(p.q), o = p.o * (c.w + OUT); x = p.x = c.x - c.tz * o; z = p.z = c.z + c.tx * o; y = c.y - .16; p.heading = Math.atan2(c.tx, c.tz); th = p.heading + (p.dir < 0 ? Math.PI : 0); tilt = Math.atan(c.grade) * p.dir }
      if (p.fall?.done) { const F = p.fall; p.fall = null; if (p.a !== undefined) { p.px = F.x - x; p.pz = F.z - z } else { p.px = p.pz = 0; p.x = x = F.x; p.z = z = F.z; p.y = y = null; p.th = th = F.yaw; if (bird) { p.tx = x; p.tz = z; p.flee = 0 } else p.act = 'stand' } }
      const F = p.fall; if (F) { x = F.x; z = F.z } const dx = x - bike.x, dz = z - bike.z, dist = Math.hypot(dx, dz); if (dist > (bird ? far * .65 : far)) continue; const w = Math.sin(T * 1.1 + p.seed), q = Math.sin(T * 13 + p.seed); let l = [0, 0, 0, 0], head = 0, tail = 0, pitch = tilt, flap = 0, drop = 0, v = 0
      if (F) { const T1 = T - (F.lag ?? 0), k = T1 * 17 + p.seed, e = F.down ? .25 * (1 - F.up) : .8; l = bird ? [e * Math.sin(k), -e * Math.sin(k), 0, 0] : [e * Math.sin(k), e * Math.sin(k + 2), e * Math.sin(k + 4), e * Math.sin(k + 1)]; pitch = 0; flap = bird ? (F.down ? .3 : 1) * (.9 + .7 * Math.sin(T1 * 38)) : 0; p.look = 0; y = F.y }
      else if (bird) { // peck, stroll, or run from the bike
        const scare = dist < 5.5 && bike.v > .5; if (scare && !p.flee) { p.flee = 1.6; const L = dist || 1; let ok = false; for (const a of [0, .7, -.7, 1.4, -1.4]) { const ux = (dx * Math.cos(a) + dz * Math.sin(a)) / L, uz = (dz * Math.cos(a) - dx * Math.sin(a)) / L; if ([1, 2, 3].every(k => this.people.clear(x + ux * k, z + uz * k, 1.6, .3))) { p.tx = x + ux * 3; p.tz = z + uz * 3; ok = true; break } } if (!ok) { p.tx = x; p.tz = z } }
        if (p.flee) p.flee = Math.max(0, p.flee - dt); else if ((p.until -= dt) < 0) { p.until = 2 + (T * 7.3 + p.seed) % 6; const a = (T * 3.1 + p.seed * 7) % 6.28, R = (p.seed * 13 + T) % 1.9, X = p.hx + Math.sin(a) * R, Z = p.hz + Math.cos(a) * R; if (this.people.clear(X, Z, 1.6, .3) && this.people.clear((X + x) / 2, (Z + z) / 2, 1.6, .3)) { p.tx = X; p.tz = Z } }
        const ex = p.tx - x, ez = p.tz - z, d = Math.hypot(ex, ez); v = d > .08 ? (p.flee ? 2.7 : .38) : 0; if (v) { const k = Math.min(1, v * dt / d); p.x = x += ex * k; p.z = z += ez * k; p.y = null; p.th = p.th + wrap(Math.atan2(ex, ez) - p.th) * (1 - Math.exp(-9 * dt)); th = p.th } p.flap = lerp(p.flap, p.flee && v ? 1 : 0, 1 - Math.exp(-8 * dt)); flap = p.flap * (.9 + .7 * Math.sin(T * 38 + p.seed))
        p.step = (p.step ?? 0) + v * dt * 26 / p.size; if (v) { l[0] = Math.sin(p.step) * .6; l[1] = -l[0]; head = .12 * Math.sin(p.step * 2) } else if (T - p.crow < 1.9) { head = -.45 * smooth((T - p.crow) * 5) * smooth((1.9 - T + p.crow) * 4); pitch += .3 * smooth((T - p.crow) * 5) * smooth((1.9 - T + p.crow) * 4) } else { const c = (T * .55 + p.seed) % 1; if (c < .62) { const k = smooth(c * 9) * smooth((.62 - c) * 9); head = k * (1.75 + .22 * Math.sin(T * 17 + p.seed)); pitch -= .42 * k } else p.look = w }
        tail = .08 * w; p.look = v || head > .5 ? 0 : p.look
      } else {
        if (p.a !== undefined) { this.road(p, dt, bike, dist); v = p.v; p.step = (p.step ?? 0) + v * dt * (v > 4 ? 4.6 : 7) / p.size }
        const to = wrap(Math.atan2(-dx, -dz) - th), see = dist < 24 && Math.abs(to) < 2; p.look = lerp(p.look, see && v < 3 ? clamp(to, -1.1, 1.1) : .35 * w, 1 - Math.exp(-4 * dt)); tail = (see ? .5 * q : .15 * w)
        if (v > 4) { const c = Math.sin(p.step), e = Math.sin(p.step - .5); l = [c * .85, e * .85, -c * .85, -e * .85]; pitch += .07 * Math.cos(p.step); head = .18; y += Math.abs(Math.cos(p.step)) * .05; } // galloping, some barking
        else if (v > .1) { const c = Math.sin(p.step) * .42; l = [c, -c, -c, c] } else if (p.act === 'lie') { l = [1.33, 1.27, 1.2, 1.28]; drop = .325; head = see ? -.05 : .35 + .05 * w } else if (p.act === 'sit') { pitch += .62; l = [-.6, -.64, .72, .78]; drop = .27; head = .5 } else head = .06 * w
        if (T - p.bark < .55) head += .3 * Math.max(0, Math.sin((T - p.bark) * 28)) // in time with the sound
      }
      if ((x - cam[12]) * -cam[8] + (z - cam[14]) * -cam[10] < -3) continue
      if (y === null) { if (!this.w.surface(x, z, at)) continue; y = p.y = at.y } if (!bird && !F) { const want = p.a === undefined ? dodge(bike, x, z, D, .25) : 0; shift(p, D.x * want || 0, D.z * want || 0, want ? 2.2 : 1.6, dt); x += p.px; z += p.pz; if (Math.hypot(p.px, p.pz) > .4) { if (!this.w.surface(x, z, at)) continue; y = at.y } }
      const S = this.kinds[p.kind], j = n[p.kind]; if (j >= CAP) continue; n[p.kind]++; this.shown++; 
      if (F) { Q.setFromEuler(EU.set(0, F.yaw, F.turn, 'YXZ')); pos.set(0, -F.hip, 0).applyQuaternion(Q); pos.x += F.x; pos.y += F.y; pos.z += F.z } else { pos.set(x, y - drop * p.size, z); Q.setFromAxisAngle(UP, th); if (dist < 45) this.w.bodies?.push(bird ? { p, x, y, z, yaw: th, kind: 'bird', name: 'chicken', size: p.size, hip: .2 * p.size, r: .13, m: 2, fells: 1e9 } : { p, x, y, z, yaw: th, kind: 'dog', name: 'dog', size: p.size, hip: .32 * p.size, r: .24, m: 17, fells: 13 }) }
      M.compose(pos, Q, sc.setScalar(p.size)); S.m.setMatrixAt(j, M); S.at.aLegs.setXYZW(j, ...l); S.at.aMove.setXYZW(j, head, p.look, tail, pitch); S.at.aCoat.setXYZW(j, p.coat.r, p.coat.g, p.coat.b, flap)
    }
    this.kinds.forEach(({ m, at }, k) => { m.count = n[k]; m.visible = n[k] > 0; if (!n[k]) return; for (const q of [m.instanceMatrix, at.aLegs, at.aMove, at.aCoat]) { q.clearUpdateRanges(); q.addUpdateRange(0, n[k] * q.itemSize); q.needsUpdate = true } })
  }
}
const OUT = 1.08
