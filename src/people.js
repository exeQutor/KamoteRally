// People along the road: walkers on the shoulder, shoppers, stall keepers, farmers, tourists and passengers waiting for a ride.
// Everyone has a fixed place worked out at load. Only those near the rider are posed and drawn, all of one kind in one go.
import * as THREE from 'three'
import { bodyOf, bodyMaterials, KINDS, SITTING, SHIRTS, TROUSERS, DRESSES } from './body.js'
import { Mesh3 } from './geo.js'
import { rng, clamp, lerp, smooth } from './ground.js'
import { dodge, shift } from './impact.js'
const D = {}, EU = new THREE.Euler()
const PACE = 1.4, BIN = 100, CAP = 40, C = c => new THREE.Color(c), UP = new THREE.Vector3(0, 1, 0), STAND = { legL: .03, legR: -.03, kneeL: 0, kneeR: .06, armL: .02, armR: .05, elbL: .16, elbR: .2, lean: 0 }
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
export const aside = (cam, x, z) => { const a = x - cam[12], b = z - cam[14], l = Math.hypot(cam[8], cam[10]), f = -(a * cam[8] + b * cam[10]) / l; return l > .5 && (f < 0 || f * f < .2 * (a * a + b * b)) } // well outside the picture, seen from the camera
export class People {
  constructor(world) {
    this.w = world; this.g = world.g; this.bins = new Map(); this.time = 0; this.list = []; const [mat, depth] = bodyMaterials()
    this.kinds = KINDS.map((_, k) => { const g = bodyOf(k).clone(), at = {}; for (const [n, s] of [['aLegs', 4], ['aArms', 4], ['aShirt', 4], ['aPants', 4], ['aHead', 2]]) { at[n] = new THREE.InstancedBufferAttribute(new Float32Array(CAP * s), s); at[n].setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, at[n]) }
      const m = new THREE.InstancedMesh(g, mat, CAP); m.customDepthMaterial = depth; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; world.scene.add(m); return { m, at } })
    const b = new Mesh3().box(1.35, .05, .32, '#8a6a47', [0, .43, 0]).box(.06, .42, .28, '#6f5439', [-.55, .21, 0]).box(.06, .42, .28, '#6f5439', [.55, .21, 0]); this.bench = new THREE.InstancedMesh(b.build(), world.mat.plain, 60); this.bench.castShadow = this.bench.receiveShadow = true; this.bench.frustumCulled = false; this.bench.count = 0; world.scene.add(this.bench)
    this.r = rng(77); this.settle(); this.stops = []; this.shops(); this.stands(); this.walkers(); this.groups(); this.farmers(); this.tourists(); this.roadStops()
    for (const b of new Set(this.list.map(p => p.bench))) if (b) this.part({ x: b.x, z: b.z, in: b.th, y: 0 }, 0, .1, .68, .28, 'bench')
  }
  // ---- who and where
  person(s, o) {
    const r = this.r, k = o.kind ?? [0, 0, 1, 1, 2, 2, 3, 7, 5, 6, 4][r() * (this.town(s) > .5 ? 10 : 11) | 0], school = k === 5 || k === 6, shirt = C(school ? '#e8e8e2' : (KINDS[k].dress ? DRESSES : k === 4 ? ['#8d8f7c', '#5f6f86', '#a08d6c', '#7b4e42'] : SHIRTS)[r() * 40 % (KINDS[k].dress ? DRESSES.length : k === 4 ? 4 : SHIRTS.length) | 0]), pants = C(school ? '#232f4d' : TROUSERS[r() * TROUSERS.length | 0])
    const p = { s, kind: k, size: school ? .74 + r() * .14 : (k === 2 || k === 3 || k === 7 ? .94 : 1) * (.96 + r() * .08), skin: .1 + r() * .75, shirt, pants, seed: r() * 100, friendly: school || r() < .3, look: 0, wave: 0, px: 0, pz: 0, y: null, th: 0, ...o, kind: k }
    const b = Math.floor(s / BIN); (this.bins.get(b) ?? this.bins.set(b, []).get(b)).push(p); this.list.push(p); return p
  }
  settle() { const g = this.g; this.near = new Float32Array(Math.ceil(g.length / 50) + 1); for (const b of g.world.buildings) { const k = Math.round(b.s / 50); if (g.probe(b.p[0][0], b.p[0][1]).me < 30) for (let i = -2; i <= 2; i++) if (this.near[k + i] !== undefined) this.near[k + i]++ } }
  town(s) { return clamp((this.near[Math.round(s / 50)] ?? 0) / 14, 0, 1) }
  clear(x, z, gap = 1, pad = .35) { const p = this.g.probe(x, z); if (p.e < gap || this.w.inBuilding(x, z, pad)) return false; for (const o of this.w.solidsNear(x, z)) if (!o.poly && Math.hypot(x - o.x, z - o.z) < o.r + pad) return false; return true }
  shops() { // people buying, chatting on a bench or minding the store
    const r = this.r; for (const f of this.w.shops) {
      if (r() < .3) continue; const tx = (f.bx - f.ax) / f.L, tz = (f.bz - f.az) / f.L, at = (u, d) => [f.ax + tx * u + f.nx * d, f.az + tz * u + f.nz * d], out = Math.atan2(f.nx, f.nz), n = 1 + (r() * 2.4 | 0); let u = .6 + r() * .6; if (Math.abs(this.g.height(...at(f.L / 2, .8)) - f.y) > .6) continue // the shop floor is not at street level here
      for (let i = 0; i < n && u < f.L - .5; i++, u += .75 + r() * .8) { const [x, z] = at(u, .85 + r() * .25); if (this.clear(x, z, .7, .3)) this.person(f.s, { x, z, th: out + Math.PI + (r() - .5) * .7, act: 'shop' }) }
      if (r() < .5 && f.L - u > 1) { const c = u + .5, [x, z] = at(c, .62); if (this.clear(...at(c - .6, .7), .9, .3) && this.clear(...at(c + .6, .7), .9, .3)) { const b = { x, z, th: out }; for (const e of r() < .55 ? [-.33, .33] : [r() * .6 - .3]) { const [X, Z] = at(c + e, .64); this.person(f.s, { x: X, z: Z, th: out + e * -.6, act: 'sit', kind: [0, 1, 2, 3, 5][r() * 5 | 0], bench: b }); b.used = 1 } } }
    }
  }
  spot(s, o, depth, half) { // is there flat, empty room beside the road? depth away from it, half along it
    const g = this.g, w = this.w, a = w.side(s, o * (g.at(s).w + 1.7 + depth / 2)); let lo = 1e9, hi = -1e9
    if (w.rails[o > 0 ? 1 : 0][Math.round(s / g.ds)]) return null
    for (const u of [-half, -half / 2, 0, half / 2, half]) for (const v of [-depth / 2, 0, depth / 2]) { const x = a.x + a.tx * u - a.tz * v, z = a.z + a.tz * u + a.tx * v; if (!this.clear(x, z, 1.2, .8)) return null; const y = g.height(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y) }
    if (hi - lo > .55 || lo < 1) return null; return { ...a, y: hi, lo, in: Math.atan2(o * a.tz, -o * a.tx) } // `in` faces the road
  }
  part(a, u, v, U, V, name) { const c = Math.cos(a.in), n = Math.sin(a.in), at = (u, v) => [a.x + c * u + n * v, a.z - n * u + c * v], [x, z] = at(u, v); this.w.solid(x, z, { x, z, r: Math.hypot(U, V), poly: [[-U, -V], [U, -V], [U, V], [-U, V]].map(([i, j]) => at(u + i, v + j)), y: a.y, h: name === 'fruit stall' ? .85 : 1.1, name }) }
  build(a, m, depth, half) { const g = m.build(), q = this.w.mesh(g, this.w.mat.plain, true, a.x, a.y, a.z); q.rotation.y = a.in; q.updateMatrix(); this.w.cull(q, 420); const c = Math.cos(a.in), n = Math.sin(a.in), poly = [[-half, -depth / 2], [half, -depth / 2], [half, depth / 2], [-half, depth / 2]].map(([u, v]) => [a.x + c * u + n * v, a.z - n * u + c * v]); this.w.solid(a.x, a.z, { x: a.x, z: a.z, r: Math.hypot(half, depth / 2), poly, y: a.y, open: true }) } // `open`: keeps others from standing here; the parts below are what is solid
  stands() { // waiting sheds by the barangays, and fruit and vegetable stalls
    const r = this.r, g = this.g, at = (a, u, v) => { const c = Math.cos(a.in), n = Math.sin(a.in); return [a.x + c * u + n * v, a.z - n * u + c * v] }; let last = -999; this.sheds = 0; this.stalls = 0
    const find = (s0, depth, half) => { for (let d = 0; d < 260; d += 7) for (const o of [1, -1]) for (const s of [s0 + d, s0 - d]) { if (s < 60 || s > g.length - 60) continue; const a = this.spot(s, o, depth, half); if (a) return { ...a, s } } return null }
    for (const p of g.world.pois) if (p.t === 'place' && p.s - last > 500) { const a = find(p.s + 30, 1.9, 1.9); if (!a) continue; last = p.s; this.sheds++; const m = new Mesh3(), c = ['#3f8a5c', '#3a6ea5', '#c9a23a'][r() * 3 | 0], f = a.y - a.lo + .4
      m.box(3.6, f, 1.9, '#a5a197', [0, .06 - f / 2, 0]).box(3.6, 1.05, .12, '#d9d4c4', [0, .58, -.88]).box(3.6, .12, .14, c, [0, 1.12, -.88]).box(3.1, .06, .38, '#9a7a55', [0, .47, -.6]); for (const x of [-1.4, 0, 1.4]) m.box(.08, .4, .32, '#8f8b80', [x, .25, -.6]); for (const x of [-1.68, 1.68]) for (const z of [-.84, .84]) m.box(.12, 2.4, .12, '#d9d4c4', [x, 1.25, z])
      m.box(4.1, .07, 1.4, c, [0, 2.6, .58], [.2, 0, 0]).box(4.1, .07, 1.4, c, [0, 2.6, -.58], [-.2, 0, 0]); this.build(a, m, 1.9, 1.8); this.part(a, 0, -.88, 1.8, .06, 'waiting shed'); this.part(a, 0, -.44, 1.55, .35, 'waiting shed'); for (const x of [-1.68, 1.68]) for (const z of [-.84, .84]) this.part(a, x, z, .07, .07, 'waiting shed')
      const st = this.stop(a.s, a.tx * Math.cos(a.in) - a.tz * Math.sin(a.in) > 0 ? -1 : 1)
      for (const u of [-1.1, -.35, .5, 1.15]) if (r() < .75) { const [x, z] = at(a, u, -.56); this.person(a.s, { x, z, y: a.y + .5, th: a.in + (r() - .5) * .4, act: 'sit', stop: st, floor: a.y + .06 }) } const [x, z] = at(a, 2.3, .5); if (this.clear(x, z, .7)) this.person(a.s, { x, z, th: a.in + .5, act: 'wait', stop: st }); this.arrivals(st) }
    for (let s = 5600; s < g.length - 500; s += 1100 + r() * 1500) { const a = find(s, 1.8, 1.8); if (!a) continue; this.stalls++; const m = new Mesh3(), f = a.y - a.lo + .3, F = [['#e0a51f', .06], ['#5d8f35', .11], ['#c8442c', .05], ['#e7c93f', .055], ['#7a3f6d', .05], ['#8fae4a', .07]]
      m.box(2.7, .06, .95, '#8a6a47', [0, .78, .25]).box(2.7, .5, .04, '#a88b62', [0, .52, .7]); for (const x of [-1.28, 1.28]) for (const z of [-.75, .66]) m.box(.07, 2.3 + (z > 0 ? 0 : .25) + f, .07, '#6f5439', [x, 1.15 + (z > 0 ? 0 : .12) - f / 2, z]); m.box(3.2, .09, 2.2, '#9c8350', [0, 2.42, 0], [.13, 0, 0]).box(3.24, .05, .1, '#7c663c', [0, 2.24, 1.08])
      for (let i = 0; i < 6; i++) { const [c, q] = F[(i + this.stalls) % 6], x = -1.1 + i * .44; m.box(.4, .06, .72, '#5b4630', [x, .83, .25]); for (let j = 0; j < 9; j++) m.ball(q, c, [x + (j % 3 - 1) * .12, .88 + q * .6 + (j === 4 ? q : 0), .25 + ((j / 3 | 0) - 1) * .21], undefined, undefined, 7) }
      this.build(a, m, 1.8, 1.45); this.part(a, 0, .25, 1.35, .48, 'fruit stall'); for (const x of [-1.28, 1.28]) for (const z of [-.75, .66]) this.part(a, x, z, .05, .05, 'fruit stall'); let [x, z] = at(a, (r() - .5) * 1.4, -.55); this.person(a.s, { x, z, y: a.y - .02, th: a.in, kind: r() < .7 ? 3 : 1, act: 'wait' }); [x, z] = at(a, (r() - .5) * 1.6, 1.35); if (this.clear(x, z, .5, .1)) this.person(a.s, { x, z, th: a.in + Math.PI, act: 'shop' }) }
  }
  walkers() {
    const g = this.g, r = this.r; for (let s = 40; s < g.length - 60; s += 26) for (const o of [1, -1]) {
      if (r() > .05 + this.town(s) * .33) continue; const out = .55 + r() * .12, ok = q => { const a = this.w.side(q, o * (g.at(q).w + out)), p = g.probe(a.x, a.z); return p.me > .42 && !this.w.inBuilding(a.x, a.z, .4) }; if (!ok(s)) continue
      let a = s, b = s; const len = 35 + r() * 110; while (b - a < len && b < g.length - 30 && ok(b + 1.5)) b += 1.5; while (b - a < len && a > 30 && ok(a - 1.5)) a -= 1.5; if (b - a < 22) continue
      const two = r() < .35, base = { a, b, o, out, speed: 1.05 + r() * .3, at0: r() * 300, act: 'walk' }, k = this.person(s, base); if (two) this.person(s, { ...base, at0: base.at0 + 1.15, kind: k.kind > 4 && k.kind < 7 ? 5 + (r() * 2 | 0) : undefined, size: k.size, speed: base.speed })
    }
  }
  groups() { // neighbours talking, and people waiting for a jeepney
    const g = this.g, r = this.r; for (let s = 70; s < g.length - 60; s += 55) { if (r() > .1 + this.town(s) * .4) continue; const o = r() < .5 ? 1 : -1, a = this.w.side(s, o * (g.at(s).w + 2.4 + r() * 1.2)); if (this.w.rails[o > 0 ? 1 : 0][Math.round(s / g.ds)]) continue
      const n = 2 + (r() * 2.5 | 0), q0 = r() * 6, ok = []; for (let i = 0; i < n; i++) { const q = q0 + i / n * 6.283, d = .62, x = a.x + Math.sin(q) * d, z = a.z + Math.cos(q) * d; if (this.clear(x, z, 1.15) && Math.abs(g.height(x, z) - g.height(a.x, a.z)) < .35) ok.push({ x, z, th: q + Math.PI, act: 'talk' }) } if (ok.length > 1) ok.forEach(o => this.person(s, o)) }
  }
  farmers() { // bent over their crops on open ground
    const g = this.g, r = this.r; for (let s = 6200; s < g.length - 600; s += 160) { if (r() > .5) continue; const o = r() < .5 ? 1 : -1, c = this.w.side(s, o * (g.at(s).w + 11 + r() * 22)); if (this.w.forest(c.x, c.z) > .42) continue; const crew = []
      for (let i = 0; i < 1 + r() * 2.5; i++) { const x = c.x + (r() - .5) * 11, z = c.z + (r() - .5) * 11, h = g.height(x, z); if (h < 2 || crew.some(q => Math.hypot(q[0] - x, q[1] - z) < 2.2) || !this.clear(x, z, 4, .8) || Math.hypot(g.height(x + 1, z) - h, g.height(x, z + 1) - h) > .4) continue; crew.push([x, z]); this.person(s, { x, z, th: r() * 6.28, kind: r() < .8 ? 4 : 3, act: r() < .8 ? 'farm' : 'wait' }) } }
  }
  tourists() { // enjoying the view at the named viewpoints
    const g = this.g, r = this.r; for (const p of g.world.pois) if ((p.t === 'viewpoint' || p.t === 'attraction') && p.d < 60) { let done = 0; for (let d = 0; d < 80 && !done; d += 8) for (const o of [1, -1]) { if (done) break; const s = p.s + d; if (s > g.length - 40) continue; const a = this.w.side(s, o * (g.at(s).w + 2.6)), th = Math.atan2(-o * a.tz, o * a.tx); if (this.w.rails[o > 0 ? 1 : 0][Math.round(s / g.ds)]) continue
      for (let i = 0; i < 3; i++) { const x = a.x + a.tx * (i - 1) * 1.1, z = a.z + a.tz * (i - 1) * 1.1; if (this.clear(x, z, 1.3)) { this.person(s, { x, z, th: th + (r() - .5) * .5, kind: [2, 1, 0][i], act: i === 1 ? 'photo' : 'wait' }); done = 1 } } } }
  }
  // ---- jeepney stops: o is the side of the road, the same sign as the direction of the jeepneys that use it
  stop(s, o) { const st = { s, o, people: [], hail: false }; this.stops.push(st); return st }
  stopsNear(s) { return this.stops.filter(t => Math.abs(t.s - s) < 40) }
  arrivals(st) { // people who will get off here; unseen until a jeepney brings them
    const r = this.r, g = this.g; for (let i = 0; i < 2; i++) { const a = this.w.side(st.s - st.o * (7 + i * 1.3 + r()), st.o * (g.at(st.s).w + 1.7 + r() * .7)); if (this.clear(a.x, a.z, 1.2)) this.person(st.s, { x: a.x, z: a.z, th: a.th + r() * 3, kind: [0, 1, 2, 3, 5, 6][r() * 6 | 0], act: 'wait', stop: st, off: true }) }
    st.people = this.list.filter(p => p.stop === st)
  }
  roadStops() { // where people simply wait by the road
    const g = this.g, r = this.r; for (let s = 180; s < g.length - 200; s += 45) { if (this.stops.some(t => Math.abs(t.s - s) < 330) || r() > .3 + this.town(s) * .7) continue
      for (const o of r() < .5 ? [1, -1] : [-1, 1]) { let ok = true; for (let d = -12; d <= 12 && ok; d += 3) { const q = s + d, a = this.w.side(q, o * (g.at(q).w + 1.6)), i = Math.round(q / g.ds); if (Math.abs(g.at(q).k) > 1 / 45 || this.w.rails[o > 0 ? 1 : 0][i] || !this.clear(a.x, a.z, 1.1, .4) || Math.abs(g.height(a.x, a.z) - g.at(q).y) > .5) ok = false }
        if (!ok) continue; const st = this.stop(s, o), n = 1 + (r() * 2.6 | 0); for (let i = 0; i < n; i++) { const a = this.w.side(s + (i - n / 2) * .95 + r() * .3, o * (g.at(s).w + 1.55 + r() * .5)); if (this.clear(a.x, a.z, 1.2)) this.person(s, { x: a.x, z: a.z, th: Math.atan2(o * a.tz, -o * a.tx) - o * .5 + (r() - .5) * .5, act: 'wait', stop: st, kind: [0, 1, 2, 3, 5, 6][r() * 6 | 0] }) }
        this.arrivals(st); break } }
  }
  ready(st) { return st.people.filter(p => !p.off && !p.go && !p.away && !p.fall) }
  wanted(st, load) { const n = this.ready(st).length; return n > 0 && load < 15 || load > 3 && st.people.some(p => p.off && !p.here && !p.go) && Math.random() < .6 }
  arrive(st, c) { // the jeepney has stopped: first the ones getting off, then the ones getting on; returns how long that takes
    st.hail = false; const f = [Math.sin(c.th), Math.cos(c.th)], R = [-f[1], f[0]], at = (b, r) => [c.x + f[0] * b + R[0] * r, c.z + f[1] * b + R[1] * r], h = c.T.len / 2, inside = at(-h + .75, 0), rear = at(-h - .3, 0), corner = at(-h - .55, 1.55), riders = []; let t = .7, end = 2, load = c.load
    const go = (p, path) => { const d = [0]; for (let i = 1; i < path.length; i++) d.push(d[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])); p.go = { c, t0: this.time + t, path, d, len: d.at(-1), y: c.y }; const e = t + d.at(-1) / PACE; end = Math.max(end, p.off ? t + 2.5 : e + .5); return e }
    for (const p of st.people) if (p.off && !p.here && !p.go && load > 1 && Math.random() < .75) { go(p, [inside, rear, corner, [p.x, p.z]]); riders.push([t, -1]); load--; t += 1.3 }
    for (const p of this.ready(st).sort((a, b) => Math.hypot(a.x - rear[0], a.z - rear[1]) - Math.hypot(b.x - rear[0], b.z - rear[1]))) if (load < 15) { riders.push([go(p, [[p.x, p.z], corner, rear, inside]), 1]); load++; t += 1.1 }
    return { time: end, riders: riders.sort((a, b) => a[0] - b[0]) }
  }
  // Where someone getting on or off is now, or null when they stand still or cannot be seen
  moving(p, T) {
    const G = p.go, t = (T - G.t0) * PACE; if (!p.off && t < G.len && !(G.c.on && G.c.halt === p.stop)) { p.go = null; return null } // the jeepney is gone, for example after a crash: stay
    if (t < 0) return p.off ? false : null; if (t >= G.len) { p.go = null; if (p.off) { p.here = true; p.y = null; return null } p.away = true; return false }
    let i = 1; while (G.d[i] < t) i++; const a = G.path[i - 1], b = G.path[i], k = (t - G.d[i - 1]) / (G.d[i] - G.d[i - 1]), x = lerp(a[0], b[0], k), z = lerp(a[1], b[1], k), near = p.off ? t : G.len - t, up = smooth((1.05 - near) / .8), y = this.g.surface(x, z).y
    return { x, z, y: Math.max(lerp(y, G.y + .55, up), p.floor && t < 1.3 ? lerp(p.floor, y, smooth(t * 2 - 1.6)) : -99), th: Math.atan2(b[0] - a[0], b[1] - a[1]) , up, stride: t / (.62 * p.size) * Math.PI }
  }
  // ---- every frame
  update(dt, bike) {
    const g = this.g, T = this.time += dt, low = this.w.quality < 1, far = low ? 110 : 190, n = this.kinds.map(() => 0), P = this.pose ??= {}, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), at = {}, b0 = Math.floor((bike.along - far) / BIN), b1 = Math.floor((bike.along + far) / BIN); let nb = 0; this.shown = 0; const close = this.close ??= []; for (const k in n) close[k] = 1e9
    const cam = this.w.camera.matrixWorld.elements, jeeps = this.jeeps?.filter(c => c.on && c.halt) ?? []
    for (const st of this.stops) if (Math.abs(st.s - bike.along) > 270 && st.people.some(p => p.go || p.away || p.here)) for (const p of st.people) { p.go = null; p.away = p.here = false; p.y = null } // far away: ready for the next visit
    for (let b = b0; b <= b1; b++) for (const [i, p] of (this.bins.get(b) ?? []).entries()) {
      if (low && i % 3 === 2 && !p.bench) continue; let go = null; if (p.go) { go = this.moving(p, T); if (go === false) continue } if (p.away || p.off && !p.here && !p.go) continue; const fresh = p.seen !== this.tick; p.seen = this.tick + 1; let x = p.x, z = p.z, y, th = p.th; const act = go ? 'board' : p.act; Object.assign(P, act === 'sit' ? SITTING : STAND)
      const walk = act === 'walk'; let stride = 0, side = null
      if (walk) { const L = p.b - p.a, d = (T * p.speed + p.at0) % (2 * L), back = d > L, s = p.a + (back ? 2 * L - d : d); side = g.at(s); let room = 0; for (const c of jeeps) if (c.dir === p.o && Math.abs(c.s - s) < c.T.len / 2 + 3) room = 1; p.room = fresh ? room : lerp(p.room ?? 0, room, 1 - Math.exp(-2.5 * dt)); const o = p.o * (side.w + p.out + p.room); x = side.x - side.tz * o; z = side.z + side.tx * o; th = Math.atan2(side.tx, side.tz) + (back ? Math.PI : 0); y = side.y - .16 * p.out / 1.1; stride = d / (.72 * p.size) * Math.PI } else if (go) { x = go.x; z = go.z; th = go.th; stride = go.stride }
      if (p.fall?.done) { p.px = p.fall.x - x; p.pz = p.fall.z - z; p.yaw = p.fall.yaw; p.fall = null } // back on their feet, and off to where they were
      const F = p.fall, lost = Math.hypot(p.px, p.pz); if (walk && (F || lost > .8)) p.at0 -= p.speed * dt
      const bx = x, bz = z; if (F) { x = F.x; z = F.z } else { x += p.px; z += p.pz } const dx = x - bike.x, dz = z - bike.z, dist = Math.hypot(dx, dz); if (dist > far) continue
      if ((x - cam[12]) * -cam[8] + (z - cam[14]) * -cam[10] < -6) continue // behind the camera
      if (dist > 45 && aside(cam, x, z)) continue
      if (go) y = go.y; else if (!walk) { if (p.y === null) { if (!this.w.surface(x, z, at)) continue; p.y = at.y } y = p.y }
      // step aside for the bike, but only as fast as people can; schoolchildren always get clear
      const child = p.kind === 5 || p.kind === 6; if (!F) { let want = act !== 'sit' && lost < 1.6 && dist < 40 && Math.abs(y - bike.y) < 2 ? dodge(bike, bx, bz, D, child ? 1.1 : .28) : 0; if (want && walk && dist < 1.9 && bike.v < 2) { D.x = -side.tz * p.o; D.z = side.tx * p.o }
        const ox = p.px, oz = p.pz; shift(p, D.x * want || 0, D.z * want || 0, want ? child ? 9 : 1.7 : 1.3, dt); x += p.px - ox; z += p.pz - oz; if (lost > .3 && !go) { if (!this.w.surface(x, z, at)) continue; y = at.y } if (lost > .5 && !want) { th = Math.atan2(-p.px, -p.pz); stride = T * 1.3 / (.72 * p.size) * Math.PI } }
      const back = !F && lost > .5 && !go
      p.yaw = fresh || p.yaw === undefined ? th : p.yaw + wrap(th - p.yaw) * (1 - Math.exp(-5 * dt)); const w = Math.sin(T * .9 + p.seed), w2 = Math.sin(T * 2.3 + p.seed * 3)
      if (F) { // knocked over: arms fly up, then lie loose; getting up bends the knees
        const k = F.up ? smooth(F.up) : 0, u = Math.sin(Math.PI * k), e = F.down ? 0 : 1; Object.assign(P, STAND); const up = F.goal < 0 ? 1 : 0, q = Math.sin((T - (F.lag ?? 0)) * 11 + p.seed) * .5 * e // on their back, one knee up; or face down
        P.legL = lerp(.02, 0, k) + q + 1.1 * u; P.legR = lerp(.62 * up, 0, k) - q + .5 * u; P.kneeL = lerp(.04, .05, k) + 1.3 * u; P.kneeR = lerp(1.2 * up, .05, k) + 1.1 * u; P.armL = lerp(2.85 - e, .05, k); P.armR = lerp(.12 + 1.6 * e, .05, k); P.elbL = .35 * (up || e); P.elbR = .2 * up + .3 * e; P.lean = .55 * u
      } else if (walk || go || back) { const c = Math.sin(stride), u = .42; P.legL = c * u; P.legR = -c * u; P.kneeL = .08 + .75 * Math.max(0, Math.cos(stride)) ** 2; P.kneeR = .08 + .75 * Math.max(0, -Math.cos(stride)) ** 2; P.armL = -c * .38; P.armR = c * .38; P.elbL = P.elbR = .28; P.lean = .04; y -= .03 * c * c; if (go) { P.lean = .04 + .85 * go.up; P.armL += .9 * go.up; P.armR += .9 * go.up } }
      else if (act === 'talk') { P.elbL += .9 * smooth(w * 1.6); P.armL += .25 * smooth(w * 1.6) + .06 * w2; P.elbR += .7 * smooth(-w * 1.8); P.lean = .03 * w } else if (act === 'shop') { P.armR = .75; P.elbR = .75 + .15 * w2; P.lean = .07 } else if (act === 'photo') { P.armL = P.armR = 1.0; P.elbL = P.elbR = 1.05 } else if (act === 'farm') { P.lean = 1.05 + .12 * w; P.armL = 1.0 + .3 * w2; P.armR = 1.05 - .3 * w2; P.elbL = P.elbR = .25; P.legL = .3; P.legR = -.2; P.kneeL = .35; P.kneeR = .15 } else if (act === 'wait') { P.lean = .025 * w; if (p.stop?.hail && !p.off) { P.armR = 1.35 + .08 * w2; P.elbR = .1 } }
      else if (act === 'sit') P.lean = .04 + .04 * w
      // faces turn to the rider, and friendly ones wave
      const to = wrap(Math.atan2(-dx, -dz) - p.yaw), see = !F && dist < 26 && Math.abs(to) < 1.9 && !go && act !== 'farm' && act !== 'photo'; p.look = lerp(p.look, see ? clamp(to, -1.1, 1.1) : act === 'talk' ? .3 * w : .15 * w, 1 - Math.exp(-4 * dt)); p.wave = lerp(p.wave, see && p.friendly && dist < 20 && p.kind !== 7 ? 1 : 0, 1 - Math.exp(-5 * dt))
      if (p.wave > .02) { P.armR = lerp(P.armR, 2.5, p.wave); P.elbR = lerp(P.elbR, .45 + .4 * Math.sin(T * 9 + p.seed), p.wave) } if (p.kind === 7 && !F) { P.armR = .35; P.elbR = 2.4; P.lean = 0 }
      const K = this.kinds[p.kind], j = n[p.kind]; if (j >= CAP) continue; n[p.kind]++; this.shown++; if (dist < close[p.kind]) close[p.kind] = dist; if (act === 'sit' && !F) y += (p.bench ? .455 : 0) + (.09 - .86) * p.size
      if (F) { Q.setFromEuler(EU.set(F.turn - F.slope * (F.down ? 1 - F.up : 0), F.yaw, 0, 'YXZ')); pos.set(0, -F.hip, 0).applyQuaternion(Q); pos.x += F.x; pos.y += F.y; pos.z += F.z } else { pos.set(x, y, z); Q.setFromAxisAngle(UP, p.yaw); if (act !== 'sit' && dist < 45) this.w.bodies?.push({ p, x, y, z, yaw: p.yaw, kind: 'person', name: 'pedestrian', size: p.size, hip: .86 * p.size, r: .2, m: 64 * p.size, fells: 5.5, child }) }
      M.compose(pos, Q, sc.setScalar(p.size)); K.m.setMatrixAt(j, M); const A = K.at; A.aLegs.setXYZW(j, P.legL, P.legR, P.kneeL, P.kneeR); A.aArms.setXYZW(j, P.armL, P.armR, P.elbL, P.elbR); A.aShirt.setXYZW(j, p.shirt.r, p.shirt.g, p.shirt.b, p.skin); A.aPants.setXYZW(j, p.pants.r, p.pants.g, p.pants.b, P.lean); A.aHead.setXY(j, p.look, act === 'farm' ? .1 : .04 * w)
      if (p.bench && p.bench.drawn !== this.tick && nb < 60) { p.bench.drawn = this.tick; M.compose(pos.set(p.bench.x, p.y, p.bench.z), Q.setFromAxisAngle(UP, p.bench.th), sc.setScalar(1)); this.bench.setMatrixAt(nb++, M) }
    }
    this.tick = (this.tick ?? 0) + 1; this.bench.count = nb; this.bench.instanceMatrix.needsUpdate = true
    this.kinds.forEach(({ m, at }, k) => { m.count = n[k]; m.visible = n[k] > 0; m.castShadow = close[k] < (low ? 22 : 90); if (!n[k]) return; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n[k] * 16); m.instanceMatrix.needsUpdate = true; for (const q in at) { at[q].clearUpdateRanges(); at[q].addUpdateRange(0, n[k] * at[q].itemSize); at[q].needsUpdate = true } })
  }
}
