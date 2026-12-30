// Builds everything you see around the road, streaming detail near the rider.
import * as THREE from 'three'
import { grained, pbr, pictured } from './pbr.js'
import { clamp, lerp, smooth, noise, rng, hash2, POND } from './ground.js'
import * as T from './textures.js'
import { Mesh3 } from './geo.js'
import { photo, bumpy, hills, foliage } from './assets.js'
import { buildTrees, SPECIES } from './trees.js'
import { Grass } from './grass.js'
import { People } from './people.js'
import { Animals } from './animals.js'
import { Details, chbTex } from './details.js'
const CH = 192, WB = 576, V = (x, y, z) => new THREE.Vector3(x, y, z), col = c => new THREE.Color(c)
const PAINT = ['#e8dcc0', '#f1efe8', '#cfd8cf', '#e6c9a0', '#c7d6de', '#e3b9a3', '#d9d2a8', '#b9c9b0', '#e9e2d0', '#d2c6b8', '#a9c4c9', '#dba98c']
const ROOFS = ['#8f3b2e', '#7d8a8f', '#a9adac', '#3f6b58', '#99603f', '#5b6f8c', '#b0aca0']

export class World {
  constructor(scene, ground, assets) {
    this.scene = scene; this.camera = assets.camera; this.g = ground; this.chunks = new Map(); this.queue = []; this.solids = new Map(); this.quality = 1
    const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), lam = o => pbr(.92, { vertexColors: true, ...o }); this.culled = []
    const X = assets.tex, gloss = o => pbr(.8, { vertexColors: true, ...o }), road = (c, w4) => photo(gloss({ map: T.roadTex(c, w4) }), c ? X.concrete : X.asphalt, `vec2(uv.x * ${w4 ? '13.2' : '6.8'}, uv.y * 12.) / 3.`, { normal: .8, amount: c ? .75 : .6 })
    this.assets = assets; const PL = assets.models.plants, leafMap = (k, n) => PL[k].parts.find(([, m]) => m.name === n)[1].map
    const land = { forest: T.forestTex(assets.sun.x, assets.sun.z), field: T.fieldTex(), rock: X.rock }
    const worn = { n: assets.cracks, nuv: 'planar / 4.8', normal: 1, relief: true } // cracks and chips, repeating every 4.8 m
    this.mat = {
      ground: photo(lam({}), X.grass, 'uv * 2.', { b: X.dirt, normal: .7, land }), hills: hills(lam({}), land),
      asphalt: road(0, 0), concrete: road(1, 0), wide: road(0, 1),
      tar: photo(gloss({}), X.asphalt, 'planar / 3.', { amount: .6 }), slab: photo(lam({}), X.concrete, 'planar / 3.'), dirt: photo(lam({}), X.dirt, 'planar / 2.2'), walk: photo(lam({}), X.pavement, 'uv'),
      stone: photo(lam({}), X.stone, 'planar / 2.6', { normal: 1, relief: true }), bark: photo(lam({}), X.bark, 'vec2(uv.x * 1., uv.y * 1.)', { normal: 1 }),
      wall: photo(lam({ map: T.facadeTex() }), X.plaster, 'planar / 2.8', { mask: true, ...worn }), chb: photo(lam({ map: chbTex() }), X.concrete, 'uv * .3', { amount: .7, ...worn }), built: photo(lam({}), X.plaster, 'planar / 2.8', { ...worn }),
      fence: bumpy(lam({}), assets.cracks, worn.nuv),
      roof: photo(std({ map: T.roofTex(), roughness: .6, metalness: .2, side: THREE.DoubleSide }), X.roof, 'uv * vec2(1., 2.)', { normal: 1, sky: 1 }), plain: grained(lam({ roughness: .75 }), 'grain', .6),
      metal: std({ roughness: .45, metalness: .6, side: THREE.DoubleSide }), wire: new THREE.LineBasicMaterial({ color: '#17181a' }),
      leaf: pictured(foliage(lam({ roughness: .7, map: T.leafTex(assets.weed_plant_02[0].material.map.image), alphaTest: .45, side: THREE.DoubleSide }))),
      frond: pictured(foliage(lam({ roughness: .7, map: leafMap('palm', 'palm2'), color: '#e8ffd0', alphaTest: .3, side: THREE.DoubleSide }))),
      banana: pictured(foliage(lam({ roughness: .7, map: leafMap('banana', 'banana1'), color: '#f0ffd8', alphaTest: .4, side: THREE.DoubleSide }))),
      grass: pictured(foliage(lam({ roughness: .7, map: T.grassTex(), alphaTest: .35, side: THREE.DoubleSide }))),
    }
    this.markCorridor(); this.buildRoad(); this.buildSideRoads(); this.details = new Details(this); this.polyDist = polyDist; this.yards = []; this.shops = []; this.buildBuildings(); this.buildRoadside(); this.details.buildFences(this.yards); this.buildFar(); this.people = new People(this); this.animals = new Animals(this); this.plantModels()
  }
  mesh(geo, mat, shadow = false, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); m.renderOrder = mat === this.mat.hills ? 2 : mat === this.mat.ground ? 1 : 0; this.scene.add(m); return m } // what is usually in front goes first, so that hidden ground costs nothing
  cull(m, far) { m.geometry.computeBoundingSphere(); const s = m.geometry.boundingSphere; this.culled.push({ m, x: m.position.x + s.center.x, z: m.position.z + s.center.z, r: far + s.radius, far }); return m }
  show(m, on) { if (m.visible !== on || on !== !!m.parent) { m.visible = on; on ? this.scene.add(m) : this.scene.remove(m) } } // hidden things leave the scene: thousands of them would still cost time every frame
  solid(x, z, o) { const k = Math.floor(x / 24) + ',' + Math.floor(z / 24); (this.solids.get(k) ?? this.solids.set(k, []).get(k)).push(o) }
  solidsNear(x, z) { const r = [], a = Math.floor(x / 24), b = Math.floor(z / 24); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) r.push(...this.solids.get((a + i) + ',' + (b + j)) ?? []); return r }
  inBuilding(x, z, pad) { for (const o of this.solidsNear(x, z)) if (o.poly && Math.hypot(x - o.x, z - o.z) < o.r + pad && polyDist(o.poly, x, z) < pad) return true; return false }
  markCorridor() { // chunks close enough to the road to deserve full detail
    const g = this.g; this.corridor = new Set()
    for (let i = 0; i < g.n; i += 8) for (const dx of [-130, 0, 130]) for (const dz of [-130, 0, 130]) this.corridor.add(Math.floor((g.X[i] + dx) / CH) + ',' + Math.floor((g.Z[i] + dz) / CH))
  }
  buildRoad() {
    const g = this.g, N = 100
    for (let a = 0; a < g.n - 1; a += N) {
      const b = Math.min(a + N, g.n - 1), ox = g.X[a], oy = g.Y[a], oz = g.Z[a], groups = {}
      const row = i => { const p = Math.max(i - 1, 0), q = Math.min(i + 1, g.n - 1); let tx = g.X[q] - g.X[p], tz = g.Z[q] - g.Z[p]; const l = Math.hypot(tx, tz); tx /= l; tz /= l; const w = g.W[i]
        return [-w - 1.1, -w, w, w + 1.1].map((o, k) => V(g.X[i] - tz * o - ox, g.Y[i] - (k % 3 ? 0 : .16) - oy, g.Z[i] + tx * o - oz)) }
      let r0 = row(a)
      for (let i = a; i < b; i++) {
        const r1 = row(i + 1), k = g.W[i] > 5 ? 'wide' : g.S[i] > .5 ? 'concrete' : 'asphalt', m = groups[k] ??= new Mesh3(), v0 = i * g.ds / 12, v1 = v0 + g.ds / 12, tint = .9 + .16 * noise(i / 25, 3), c = col('#fff').multiplyScalar(tint)
        for (let h = 0, N = Math.abs(g.W[i + 1] - g.W[i]) > .01 ? 8 : 1; h < N; h++) { const f = h / N, e = (h + 1) / N, P = (r, t) => V().lerpVectors(r[1], r[2], t); m.quad(P(r0, f), P(r0, e), P(r1, e), P(r1, f), [f, v0, e, v0, e, v1, f, v1], c) }
        const town = i * g.ds < 4500, d = groups[town ? 'walk' : 'dirt'] ??= new Mesh3(), y0 = i * g.ds / 2, y1 = y0 + g.ds / 2, U = [0, y0, .55, y0, .55, y1, 0, y1], sh = col(town ? '#a09a8e' : '#857b69').multiplyScalar(.8 + .35 * noise(i / 6, 9))
        d.quad(r0[0], r0[1], r1[1], r1[0], U, sh); d.quad(r0[2], r0[3], r1[3], r1[2], U, sh); r0 = r1
      }
      for (const k in groups) this.cull(this.mesh(smoothUp(groups[k].build()), this.mat[k], false, ox, oy, oz), k === 'walk' || k === 'dirt' ? 500 : 3000)
    }
  }
  buildSideRoads() {
    const cells = new Map()
    for (const r of this.g.world.side) {
      const o = r.p[0], mk = r.d ? 'dirt' : r.w > 2.5 ? 'tar' : 'slab', k = mk + Math.floor(o[0] / 400) + ',' + Math.floor(o[2] / 400), m = cells.get(k) ?? cells.set(k, { mk, x: o[0], y: o[1], z: o[2], m: new Mesh3() }).get(k), c = col(r.d ? '#8a7358' : r.w > 2.5 ? '#77787a' : '#96938a')
      const row = i => { const p = r.p[Math.max(i - 1, 0)], q = r.p[Math.min(i + 1, r.p.length - 1)], l = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1, tx = (q[0] - p[0]) / l, tz = (q[2] - p[2]) / l; return [-r.w, r.w].map(w => { const x = r.p[i][0] - tz * w, z = r.p[i][2] + tx * w, h = this.g.probe(x, z); return V(x - m.x, (h.me < 11 ? h.y : r.p[i][1]) - .035 - m.y, z - m.z) }) }
      for (let i = 0; i < r.p.length - 1; i++) { const a = row(i), b = row(i + 1); m.m.quad(a[0], a[1], b[1], b[0], [0, 0, 0, 0, 0, 0, 0, 0], c) }
    }
    for (const m of cells.values()) this.cull(this.mesh(smoothUp(m.m.build()), this.mat[m.mk], false, m.x, m.y, m.z), 1200)
  }
  buildBuildings() {
    const g = this.g, groups = new Map()
    for (const b of g.world.buildings) {
      const k = Math.floor(b.s / 250), o = b.p[0], G = groups.get(k) ?? groups.set(k, { x: o[0], y: 0, z: o[1], wall: new Mesh3(), roof: new Mesh3(), plain: new Mesh3(), stone: new Mesh3() }).get(k), r = rng(b.r * 1e6)
      let cx = 0, cz = 0; for (const p of b.p) { cx += p[0] / b.p.length; cz += p[1] / b.p.length }
      const hs = b.p.map(p => g.height(p[0], p[1])), near = g.probe(cx, cz), lo = Math.min(...hs), road = g.at(near.ms * g.ds)
      const base = Math.max(lerp(lo, Math.max(...hs), .7), near.me < 14 ? Math.min(near.y + .12, Math.max(...hs) + 1.6) : -99), P = b.p.map(p => V(p[0] - G.x, base, p[1] - G.z))
      const rad = Math.max(...b.p.map(p => Math.hypot(p[0] - cx, p[1] - cz))); const wall = { x: cx, z: cz, r: rad, poly: b.p, y: base, open: !!b.f || b.k === 'roof' || b.k === 'carport' }; this.solid(cx, cz, wall)
      if (rad > 20) b.p.forEach((p, i) => { const q = b.p[(i + 1) % b.p.length], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 20); for (let k = 0; k < n; k++) this.solid(lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n), wall) })
      if (wall.open) for (const p of b.p) this.solid(p[0], p[1], { x: p[0], z: p[1], r: b.f ? .18 : .12, y: base })
      if (b.f) { canopy(G.plain, P, base); continue }
      const open = b.k === 'roof' || b.k === 'carport', H = 3.05, top = base + b.l * H, native = !open && b.s > 6000 && b.a < 45 && b.r < .22
      const paint = col(native ? '#a98a5e' : b.s > 6000 && b.r > .8 ? '#aaa69c' : PAINT[r() * PAINT.length | 0]), n = P.length, shop = near.me < 16 && r() < .55
      if (open) for (const p of P) G.plain.box(.18, H, .18, '#8b8f90', [p.x, base + H / 2, p.z])
      else for (let i = 0; i < n; i++) {
        const A = P[i], B = P[(i + 1) % n], L = A.distanceTo(B); if (L < .2) continue
        const nx = -(B.z - A.z) / L, nz = (B.x - A.x) / L, wx = (A.x + B.x) / 2 + G.x, wz = (A.z + B.z) / 2 + G.z // outward for this winding
        const facing = (nx * (road.x - wx) + nz * (road.z - wz)) / (Math.hypot(road.x - wx, road.z - wz) || 1) > .5
        const F = { nx, nz, b: b.r, cx, cz, f: facing, paint, L }, t = Math.max(1, Math.round(L / 3.3)), pt = (f, y) => V(lerp(A.x, B.x, f), y, lerp(A.z, B.z, f))
        for (let l = -Math.min(3, Math.floor((base - lo) / H)); l < b.l; l++) for (let q = 0; q < t; q++) {
          let c = L < 1.8 ? 5 : l === 0 ? (facing && shop ? (r() < .5 ? 3 : 4) : q === (t >> 1) && facing ? 2 : r() < .45 ? 5 : 0) : b.l > 5 ? (r() < .8 ? 7 : 1) : facing && r() < .25 ? 6 : r() < .35 ? 1 : r() < .75 ? 0 : 5
          const u = c % 4 / 4 + .002, u1 = u + .246, v = 1 - (c >> 2) / 2 - .004, v0 = v - .492, y0 = base + l * H, y1 = y0 + H
          if (c !== 5 || l > 0 && facing) { const e0 = pt(q / t, 0), e1 = pt((q + 1) / t, 0); this.details.add({ ...F, c, l, w: L / t, L: L / t, r: hash2(b.s + q * 7.3 + i, l * 3.1 + b.r * 50), ax: e0.x + G.x, az: e0.z + G.z, bx: e1.x + G.x, bz: e1.z + G.z, y: y0 }) }
          G.wall.quad(pt(q / t, y0), pt((q + 1) / t, y0), pt((q + 1) / t, y1), pt(q / t, y1), [u, v0, u1, v0, u1, v, u, v], paint)
        }
        const f0 = Math.min(lo - 1.2, base - .3), f1 = base - Math.min(3, Math.floor((base - lo) / H)) * H; G[f1 - lo > 1.3 ? 'stone' : 'plain'].quad(pt(0, f0), pt(1, f0), pt(1, f1), pt(0, f1), [0, 0, 0, 0, 0, 0, 0, 0], col('#8f8b82'))
        const E = { ...F, ax: A.x + G.x, az: A.z + G.z, bx: B.x + G.x, bz: B.z + G.z }, front = L === Math.max(...P.map((p, j) => p.distanceTo(P[(j + 1) % n])).filter((_, j) => { const p = P[j], q = P[(j + 1) % n], l = p.distanceTo(q) || 1; return (-(q.z - p.z) * (road.x - G.x - (p.x + q.x) / 2) + (q.x - p.x) * (road.z - G.z - (p.z + q.z) / 2)) / l / (Math.hypot(road.x - G.x - (p.x + q.x) / 2, road.z - G.z - (p.z + q.z) / 2) || 1) > .5 }))
        if (facing && front && b.n) this.details.addSign({ ...E, y: base, v: shop ? 2.36 : b.l > 1 ? H + .1 : 2.35, d: shop ? 1.36 : .16, big: b.l > 1 }, b.n); else if (facing && front && shop && L > 2.8) this.details.addSign({ ...E, y: base, v: 2.36, d: 1.36 })
        if (facing && front && !shop && !native && b.s > 150 && b.s < g.length - 100) this.yards.push(E)
        if (facing && shop && front && L > 2.5) this.shops.push({ ...E, s: b.s, y: base })
        if (facing && shop && L > 2.5) { const y = base + 2.75, a = pt(0, y), d = pt(1, y), e = V(d.x + nx * 1.3, y - .45, d.z + nz * 1.3), h = V(a.x + nx * 1.3, y - .45, a.z + nz * 1.3); G.roof.quad(h, e, d, a, [0, 0, L, 0, L, 1, 0, 1], col(ROOFS[r() * ROOFS.length | 0])) }
      }
      const rc = native ? col('#8a744c') : col(ROOFS[r() * ROOFS.length | 0])
      if (b.l <= 2 && n === 4) { // gable roof along the longer side
        let Q = P; if (P[0].distanceTo(P[1]) < P[1].distanceTo(P[2])) Q = [P[1], P[2], P[3], P[0]]
        const ov = .5, c0 = V(0, 0, 0); Q.forEach(p => c0.add(p)); c0.multiplyScalar(.25); const E = Q.map(p => { const d = p.clone().sub(c0); d.y = 0; const l = d.length(); return p.clone().addScaledVector(d, ov * 1.4 / l).setY(top - .12) })
        const span = Q[1].distanceTo(Q[2]), rise = clamp(span * .24, .7, 2.6), r1 = E[3].clone().add(E[0]).multiplyScalar(.5).setY(top + rise), r2 = E[1].clone().add(E[2]).multiplyScalar(.5).setY(top + rise), LL = E[0].distanceTo(E[1])
        G.roof.quad(E[1], E[0], r1, r2, [LL / 2, 0, 0, 0, 0, span / 4, LL / 2, span / 4], rc); G.roof.quad(E[3], E[2], r2, r1, [LL / 2, 0, 0, 0, 0, span / 4, LL / 2, span / 4], rc)
        const g1 = Q[3].clone().add(Q[0]).multiplyScalar(.5).setY(top + rise - .15), g2 = Q[1].clone().add(Q[2]).multiplyScalar(.5).setY(top + rise - .15), up = p => p.clone().setY(top)
        G.plain.tri(up(Q[3]), up(Q[0]), g1, [0, 0, 0, 0, 0, 0], paint); G.plain.tri(up(Q[1]), up(Q[2]), g2, [0, 0, 0, 0, 0, 0], paint)
      } else {
        const flat = b.l > 2 || b.a > 500, m = flat ? G.plain : G.roof, c = flat ? col('#a5a29a') : rc, rise = p => flat ? top + .02 : top + .12 + (p.x + p.z - P[0].x - P[0].z) * 0
        for (const t of THREE.ShapeUtils.triangulateShape(P.map(p => new THREE.Vector2(p.x, p.z)), [])) { const q = t.map(i => P[i].clone().setY(rise(P[i]))); if (new THREE.Vector3().subVectors(q[1], q[0]).cross(new THREE.Vector3().subVectors(q[2], q[0])).y < 0) q.reverse(); m.tri(...q, q.flatMap(p => [p.x / 2, p.z / 4]), c) }
        for (let i = 0; i < n; i++) { const A = P[i], B = P[(i + 1) % n], L = A.distanceTo(B), a = Math.atan2(B.x - A.x, B.z - A.z); m === G.plain ? m.box(.16, .8, L, paint, [(A.x + B.x) / 2, top + .4, (A.z + B.z) / 2], [0, a, 0]) : G.plain.box(.5, .12, L + .4, '#777', [(A.x + B.x) / 2, top + .06, (A.z + B.z) / 2], [0, a, 0]) }
        if (flat && b.a > 80) { G.plain.cyl(.7, .7, 1.5, '#38618a', [cx - G.x, top + 1.5, cz - G.z]); G.plain.box(1.7, .75, 1.7, '#888', [cx - G.x, top + .37, cz - G.z]) }
      }
    }
    for (const G of groups.values()) for (const k of ['wall', 'roof', 'plain', 'stone']) if (!G[k].empty) this.cull(this.mesh(G[k].build(), this.mat[k === 'plain' ? 'built' : k], true, G.x, 0, G.z), k === 'plain' || k === 'stone' ? 700 : 1800)
  }
  side(s, o) { const a = this.g.at(s); return { ...a, x: a.x - a.tz * o, z: a.z + a.tx * o, th: Math.atan2(a.tx, a.tz), cy: a.y } }
  buildRoadside() {
    const g = this.g, groups = new Map(), G = s => { const k = Math.floor(s / 250); if (!groups.has(k)) { const a = g.at(k * 250); groups.set(k, { x: a.x, y: a.y, z: a.z, plain: new Mesh3(), metal: new Mesh3(), wire: [] }) } return groups.get(k) }
    const free = (x, z, pad = .5) => !this.inBuilding(x, z, pad), offSide = (x, z) => { const p = g.probe(x, z); return p.main || p.e > .4 }
    // power poles and cables on one side
    let prev = null, sd = 1
    for (let s = 20; s < g.length - 10; s += 42) {
      if (hash2(s, 5) < .04) { sd = -sd; prev = null }
      const w = g.at(s).w, p = this.side(s, sd * (w + 2)), ok = free(p.x, p.z) && offSide(p.x, p.z) && g.probe(p.x, p.z).me > 1; if (!ok) { continue }
      const m = G(s), y = g.height(p.x, p.z), h = 9.2, l = V(p.x - m.x, y - m.y, p.z - m.z); m.plain.cyl(.12, .19, h + .5, s < 9000 ? '#8b8984' : '#6d5a47', [l.x, l.y + h / 2 - .25, l.z], undefined, 8)
      m.plain.box(1.9, .12, .12, '#5d5a55', [l.x, l.y + h - .5, l.z], [0, p.th, 0]); if (hash2(s, 8) < .16) m.plain.cyl(.3, .3, .95, '#7f8a8c', [l.x + p.tz * .45, l.y + h - 1.9, l.z - p.tx * .45])
      this.solid(p.x, p.z, { x: p.x, z: p.z, r: .2, y })
      const tops = [-.85, 0, .85].map(o => V(p.x - p.tz * o, y + h - .38, p.z + p.tx * o)).concat([V(p.x, y + h - 2.6, p.z), V(p.x + .1, y + h - 2.9, p.z)])
      if (prev && s - prev.s < 100) tops.forEach((b, i) => { const a = prev.tops[i], sag = i > 2 ? 1.1 : .75; let q = a; for (let k = 1; k <= 7; k++) { const t = k / 7, c = V().lerpVectors(a, b, t); c.y -= sag * 4 * t * (1 - t); m.wire.push(q.x - m.x, q.y - m.y, q.z - m.z, c.x - m.x, c.y - m.y, c.z - m.z); q = c } })
      prev = { s, tops }
    }
    // guardrails where the hillside drops away
    this.rails = [new Uint8Array(g.n), new Uint8Array(g.n)]
    for (const q of [0, 1]) { const o = q ? 1 : -1, R = this.rails[q], raw = new Uint8Array(g.n)
      for (let i = 0; i < g.n; i += 2) { const s = i * g.ds, w = g.W[i], a = this.side(s, o * (w + .95)), b = this.side(s, o * (w + 17)); if (s < 5200 || s > g.length - 60) continue; if (g.Y[i] - g.demAt(b.x, b.z) > 4.5 && free(a.x, a.z, 1.2)) { const p = g.probe(a.x, a.z); let side = false; for (const j of [-1, 1]) { const c = g.probe(a.x + j * 1.5, a.z); if (!c.main && c.e < 1.5) side = true } if (!side && p.main !== false || p.me > .5 && !side && p.e > .5) raw[i] = raw[i + 1] = 1 } }
      for (let i = 0; i < g.n;) { if (!raw[i]) { i++; continue } let j = i; while (j < g.n && (raw[j] || raw[j + 4] || raw[j + 8])) j++; if (j - i > 14) R.fill(1, i, j); i = j + 1 }
      for (let i = 0; i < g.n - 2; i += 2) if (R[i] && R[i + 2]) { const m = G(i * g.ds), pt = (j, y, e = 0) => { const a = this.side(j * g.ds, o * (g.W[j] + .95 + e)); return V(a.x - m.x, g.Y[j] + y - m.y, a.z - m.z) }, c = col('#c3c8ca')
        for (const [y0, y1, e0, e1] of [[.42, .5, 0, -.07], [.5, .57, -.07, 0], [.57, .64, 0, -.07], [.64, .73, -.07, 0]]) m.metal.quad(pt(i, y0, e0), pt(i + 2, y0, e0), pt(i + 2, y1, e1), pt(i, y1, e1), [0, 0, 0, 0, 0, 0, 0, 0], c)
        const p = pt(i, .3, .08); m.plain.box(.1, .95, .1, '#8f9496', [p.x, p.y, p.z]) }
    }
    // chevrons on tight bends
    const chev = [], signs = []
    for (let i = 20; i < g.n - 20; i += 6) if (Math.abs(g.K[i]) > 1 / 48) { const o = -Math.sign(g.K[i]), a = this.side(i * g.ds, o * (g.W[i] + 1.7)); if (!free(a.x, a.z, .7) || !offSide(a.x, a.z)) continue; chev.push({ ...a, o, s: i * g.ds }); this.solid(a.x, a.z, { x: a.x, z: a.z, r: .05, y: a.cy, name: 'road sign' }) }
    const cg = new THREE.PlaneGeometry(.6, .75), post = new THREE.CylinderGeometry(.035, .035, 1.7, 6), cm = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ map: T.chevronTex(), side: THREE.DoubleSide, roughness: .5 }), chev.length), pm = new THREE.InstancedMesh(post, new THREE.MeshStandardMaterial({ color: '#8a8f92' }), chev.length), d = new THREE.Object3D()
    chev.forEach((c, i) => { d.position.set(c.x, c.cy + 1.35, c.z); d.rotation.set(0, c.th + Math.PI - c.o * .45, 0); d.scale.set(c.o, 1, 1); d.scale.x = c.o < 0 ? 1 : -1; d.updateMatrix(); cm.setMatrixAt(i, d.matrix); d.scale.set(1, 1, 1); d.position.y -= .65; d.position.x += c.tx * .04; d.position.z += c.tz * .04; d.updateMatrix(); pm.setMatrixAt(i, d.matrix) })
    cm.frustumCulled = pm.frustumCulled = false; this.scene.add(cm, pm)
    // place names and kilometre posts, all from the map data
    const board = (s, text, bg, w, h, y) => { for (const o of [2.6, 3.6, 4.8]) { const a = this.side(s, g.at(s).w + o); if (!free(a.x, a.z, 1.2) || !offSide(a.x, a.z)) continue; const gy = g.height(a.x, a.z), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: T.signTex(text, bg), roughness: .5 })); m.position.set(a.x, gy + y, a.z); m.rotation.y = a.th + Math.PI; m.castShadow = true; this.scene.add(m); this.cull(m, 450)
      const q = G(s); for (const e of [-w * .36, w * .36]) this.solid(a.x - a.tz * e, a.z + a.tx * e, { x: a.x - a.tz * e, z: a.z + a.tx * e, r: .05, y: gy, name: 'road sign' }); for (const e of [-w * .36, w * .36]) q.plain.cyl(.045, .045, y + h / 2, '#8a8f92', [a.x - a.tz * e + a.tx * .05 - q.x, gy + (y + h / 2) / 2 - q.y, a.z + a.tx * e + a.tz * .05 - q.z], undefined, 7); return } }
    let last = -999; for (const p of g.world.pois) if (p.t === 'place' && p.s - last > 250) { board(Math.max(p.s - 40, 30), p.n, '#0b6b3a', 2.8, .7, 2.5); last = p.s }
    for (let k = 1; k < g.length / 1000; k++) board(k * 1000, `KM ${k}`, '#f2c200', .95, .34, 1.1)
    // the two fuel stops that anchor the route
    this.station(8, 'SHELL LAHUG', '#f3c613', '#c8202c'); this.station(g.length - 12, 'JBY FUEL', '#1f5fae', '#ffffff')
    for (const m of groups.values()) { for (const k of ['plain', 'metal']) if (!m[k].empty) this.cull(this.mesh(m[k].build(), this.mat[k], true, m.x, m.y, m.z), 650); if (m.wire.length) { const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(m.wire, 3)); const l = new THREE.LineSegments(w, this.mat.wire); l.position.set(m.x, m.y, m.z); this.scene.add(l); this.cull(l, 380) } }
  }
  station(s, name, c1, c2) {
    const g = this.g; for (const o of [1, -1]) { const w = g.at(s).w, a = this.side(s, o * (w + 8)); if (this.inBuilding(a.x, a.z, 3) && o > 0) continue
      const m = new Mesh3(), y = g.height(a.x, a.z) + .06
      m.box(9, .3, 13, '#a9a69d', [0, -.12, 0]).box(9.4, .75, 13.4, c1, [0, 4.9, 0]).box(9.5, .16, 13.5, c2, [0, 4.62, 0]); for (const x of [-3, 3]) for (const z of [-4.5, 4.5]) m.box(.32, 4.6, .32, '#e6e6e6', [x, 2.3, z]); for (const z of [-2.4, 2.4]) m.box(.75, 1.75, .55, c1, [0, .95, z]).box(.6, .4, .57, '#1b1f22', [0, 1.45, z]).box(1.3, .18, 2, '#bbb', [0, .1, z])
      const q = this.mesh(m.build(), this.mat.plain, true, a.x, y, a.z); q.rotation.y = a.th; q.updateMatrix()
      for (const f of [-1, 1]) { const t = new THREE.Mesh(new THREE.PlaneGeometry(5, .62), new THREE.MeshStandardMaterial({ map: T.signTex(name, c1, c2, 1024, 128) })); t.position.set(a.x + a.tx * 6.76 * f, y + 4.95, a.z + a.tz * 6.76 * f); t.rotation.y = a.th + (f < 0 ? Math.PI : 0); this.scene.add(t); this.cull(t, 600) }
      for (const z of [-4.5, 4.5, -2.4, 2.4]) this.solid(a.x + a.tx * z, a.z + a.tz * z, { x: a.x + a.tx * z, z: a.z + a.tz * z, r: Math.abs(z) < 3 ? .5 : .22, y, name: Math.abs(z) < 3 ? 'fuel pump' : 'post' }); return }
  }
  forest(x, z) { // 0 open land .. 1 woods, from a 48 m grid worked out in buildFar
    const d = this.g.dem, w = this.farW, a = clamp((x - d.x0) / 48, 0, w - 1.01), b = clamp((z - d.z0) / 48, 0, this.farF.length / w - 1.01), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, F = this.farF, k = j * w + i
    return lerp(lerp(F[k], F[k + 1], u), lerp(F[k + w], F[k + w + 1], u), v)
  }
  cover(x, z, f = this.forest(x, z)) { return f > .34 ? f : -smooth((noise(x / 700 + 9, z / 700) - .42) * 6) * smooth((.34 - f) * 12) } // for the ground shader: above 0 woods, below 0 farm plots
  farAt(x, z) { const d = this.g.dem, a = (x - d.x0) / 48, b = (z - d.z0) / 48, i = Math.floor(a), j = Math.floor(b), H = this.farH, w = this.farW, k = j * w + i; return flat(H[k], H[k + 1], H[k + w], H[k + w + 1], a - i, b - j) }
  surface(x, z, out) { // height of the drawn ground close to the rider and distance from the nearest road; false while still loading
    const c = this.chunks.get(Math.floor(x / CH) + ',' + Math.floor(z / CH)); if (!c) { out.y = this.farAt(x, z); out.e = 99; out.town = false; out.up = 1; return true } if (!c.hi) return false
    const { H, S, res, E, town } = c.hi.userData, a = (x - c.i * CH) / res, b = (z - c.j * CH) / res, i = Math.floor(a), j = Math.floor(b), k = (j + 1) * S + i + 1; out.y = flat(H[k], H[k + 1], H[k + S], H[k + S + 1], a - i, b - j); out.e = flat(E[k], E[k + 1], E[k + S], E[k + S + 1], a - i, b - j); out.town = town; out.up = res / Math.hypot(H[k + 1] - H[k], res, H[k + S] - H[k]); return true
  }
  tint(x, z, h, p, ny) { // ground colour from height, slope and closeness to the road
    const n = noise(x / 60, z / 60), m = noise(x / 11 + 90, z / 11), c = col('#56703a').lerp(col('#7d8748'), n * .75).lerp(col('#3d5a2e'), this.forest(x, z) * .6).lerp(col('#8f8455'), smooth(m * 2 - 1.15) * .5)
    c.lerp(col('#8d6f50'), smooth((.8 - ny) * 4.5) * .75); if (h < .6) return col('#9d9272'); const wet = POND.shore(x, z); if (wet < 3) c.lerp(col('#6b5f45'), 1 - smooth(wet / 3))
    if (p) { if (p.e < 9) c.lerp(col('#82755e'), (1 - smooth((p.e - 1) / 6)) * (.55 + m * .4)); if (p.ms >= 0 && p.ms * this.g.ds < 5000) c.lerp(col('#857a62'), .4 * (1 - smooth((p.ms * this.g.ds - 3500) / 1500))) }
    return c
  }
  buildFar() { // whole landscape at 48 m, minus the corridor chunks
    const d = this.g.dem, nx = (d.nx - 1) / 2, nz = (d.nz - 1) / 2, B = 64, H = new Float32Array((nx + 1) * (nz + 1)), at = (i, j) => H[clamp(j, 0, nz) * (nx + 1) + clamp(i, 0, nx)]
    const hole = (i, j) => this.corridor.has(Math.floor((d.x0 + i * 48 + 1) / CH) + ',' + Math.floor((d.z0 + j * 48 + 1) / CH)), rim = new Set(); this.farH = H
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = d.x0 + i * 48, z = d.z0 + j * 48; H[j * (nx + 1) + i] = this.g.natural(x, z) }
    const F = this.farF = new Float32Array(H.length); this.farW = nx + 1 // woods fill the gullies and steep slopes; ridges and gentle ground stay open
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = d.x0 + i * 48, z = d.z0 + j * 48, y = at(i, j); if (y < 1) continue; const dip = (at(i - 2, j) + at(i + 2, j) + at(i, j - 2) + at(i, j + 2)) / 4 - y, steep = Math.hypot(at(i + 1, j) - at(i - 1, j), at(i, j + 1) - at(i, j - 1)) / 96
      F[j * (nx + 1) + i] = clamp(.3 + dip * .035 + (steep - .3) * .9 + (noise(x / 520, z / 520) - .5) * 1.5 + (noise(x / 130, z / 130) - .5) * .7 + clamp((y - 250) / 1400, -.15, .15), 0, 1) }
    for (let bj = 0; bj < nz; bj += B) for (let bi = 0; bi < nx; bi += B) {
      const w = Math.min(B, nx - bi), h = Math.min(B, nz - bj), P = [], N = [], U = [], C = [], I = [], x0 = d.x0 + bi * 48, z0 = d.z0 + bj * 48; let sea = true
      for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const a = bi + i, b = bj + j, y = at(a, b), n = V(at(a - 1, b) - at(a + 1, b), 96, at(a, b - 1) - at(a, b + 1)).normalize(), c = this.tint(x0 + i * 48, z0 + j * 48, y, null, n.y); if (y > -1) sea = false; P.push(i * 48, y, j * 48); N.push(n.x, n.y, n.z); U.push(i * 9.6, j * 9.6); C.push(c.r, c.g, c.b, this.cover(x0 + i * 48, z0 + j * 48, F[clamp(b, 0, nz) * (nx + 1) + clamp(a, 0, nx)])) }
      if (sea) continue; const id = (i, j) => j * (w + 1) + i
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { if (hole(bi + i, bj + j)) continue; I.push(id(i, j), id(i, j + 1), id(i + 1, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1))
        for (const [di, dj, a, b] of [[-1, 0, [0, 0], [0, 1]], [1, 0, [1, 1], [1, 0]], [0, -1, [1, 0], [0, 0]], [0, 1, [0, 1], [1, 1]]]) if (hole(bi + i + di, bj + j + dj)) { const k = P.length / 3; for (const [e, y] of [[a, 0], [b, 0], [a, -14], [b, -14]]) { const v = id(i + e[0], j + e[1]) * 3; P.push(P[v], P[v + 1] + y, P[v + 2]); N.push(N[v], N[v + 1], N[v + 2]); U.push(0, 0); const q = v / 3 * 4; C.push(C[q], C[q + 1], C[q + 2], C[q + 3]) } I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3, k, k + 1, k + 2, k + 1, k + 3, k + 2) } }
      if (!I.length) continue; const fine = I.length; for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) { if (i + 1 < w && j + 1 < h && ![0, 1].some(a => [0, 1].some(b => hole(bi + i + a, bj + j + b)))) I.push(id(i, j), id(i, j + 2), id(i + 2, j), id(i + 2, j), id(i, j + 2), id(i + 2, j + 2)); else for (const a of [0, 1]) for (const b of [0, 1]) if (i + a < w && j + b < h && !hole(bi + i + a, bj + j + b)) I.push(id(i + a, j + b), id(i + a, j + b + 1), id(i + a + 1, j + b), id(i + a + 1, j + b), id(i + a, j + b + 1), id(i + a + 1, j + b + 1)) }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I); g.setDrawRange(0, fine); (this.lands ??= []).push({ g, fine, all: I.length, x: x0 + w * 24, z: z0 + h * 24 }); this.mesh(g, this.mat.hills, false, x0, 0, z0)
    }
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000), new THREE.MeshStandardMaterial({ color: '#2f6f88', roughness: .22, metalness: .1 })); sea.rotation.x = -Math.PI / 2; sea.position.y = .2; sea.renderOrder = 3; this.scene.add(sea)
  }
  * makeTerrain(cx, cz, res) {
    const g = this.g, n = CH / res, x0 = cx * CH, z0 = cz * CH, S = n + 3, H = new Float32Array(S * S), Pr = []
    for (let j = -1; j <= n + 1; j++) for (let i = -1; i <= n + 1; i++) { const x = x0 + i * res, z = z0 + j * res, p = g.probe(x, z); let h = g.height(x, z, p); if (res > 3 && p.e < res * 1.5) h -= 1; H[(j + 1) * S + i + 1] = h; Pr.push(p); if (i === n + 1 && j % 4 === 3) yield }
    const P = [], N = [], U = [], C = [], I = [], hh = (i, j) => H[(j + 1) * S + i + 1], id = (i, j) => j * (n + 1) + i
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const y = hh(i, j), q = V(hh(i - 1, j) - hh(i + 1, j), 2 * res, hh(i, j - 1) - hh(i, j + 1)).normalize(), c = this.tint(x0 + i * res, z0 + j * res, y, Pr[(j + 1) * S + i + 1], q.y); P.push(i * res, y, j * res); N.push(q.x, q.y, q.z); U.push(i * res / 5, j * res / 5); C.push(c.r, c.g, c.b, this.cover(x0 + i * res, z0 + j * res)); if (i === n && j % 4 === 3) yield }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) I.push(id(i, j), id(i, j + 1), id(i + 1, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1))
    const skirt = (a, b) => { const k = P.length / 3; for (const v of [a, b]) for (const d of [0, -14]) { P.push(P[v * 3], P[v * 3 + 1] + d, P[v * 3 + 2]); N.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]); U.push(0, 0); C.push(C[v * 4], C[v * 4 + 1], C[v * 4 + 2], C[v * 4 + 3]) } I.push(k, k + 1, k + 2, k + 2, k + 1, k + 3, k, k + 2, k + 1, k + 2, k + 3, k + 1) }
    for (let i = 0; i < n; i++) { skirt(id(i, 0), id(i + 1, 0)); skirt(id(i, n), id(i + 1, n)); skirt(id(0, i), id(0, i + 1)); skirt(id(n, i), id(n, i + 1)) }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); q.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); q.setIndex(I); const m = this.mesh(q, res > 3 ? this.mat.hills : this.mat.ground, false, x0, 0, z0); m.userData = { H, S, res, E: Float32Array.from(Pr, p => p.e), town: Pr.some(p => p.ms >= 0 && p.ms * g.ds < 4500) }; return m
  }
  plantModels() {
    const bark = '#6b5a45', crown = (n, R, sq, y, size, seed) => { const m = new Mesh3(), r = rng(seed); for (let i = 0; i < n; i++) { const a = i * 2.4, h = 1 - 2 * (i + .5) / n, q = Math.sqrt(1 - h * h), p = V(Math.cos(a) * q * R, h * R * sq, Math.sin(a) * q * R).multiplyScalar(.62 + r() * .3), s = size * (.8 + r() * .5); m.add(new THREE.PlaneGeometry(s, s), '#fff', [p.x, y + p.y, p.z], [r() * 3, r() * 6, r() * 3]); const e = m.n.length - 18, l = p.clone().add(V(0, R * .5, 0)).normalize(), dk = .55 + .45 * smooth((h + 1) / 1.5); for (let k = 0; k < 18; k += 3) { m.n[e + k] = l.x; m.n[e + k + 1] = l.y; m.n[e + k + 2] = l.z; m.c[e + k] = m.c[e + k + 1] = m.c[e + k + 2] = dk } } return m.build() }
    const fan = (n, len, w0, y, droop, up, taper) => { const m = new Mesh3(); for (let i = 0; i < n; i++) { const a = i * 2.4, u0 = up * (.35 + .65 * ((i * 7) % n) / n), S = 5, p = t => [len * t * Math.cos(u0 * .8), y + len * (Math.sin(u0) * t - droop * t * t)]
      for (let k = 0; k < S; k++) { const [d0, y0] = p(k / S), [d1, y1] = p((k + 1) / S), w1 = t => w0 * (taper ? .3 + .95 * Math.sin(Math.PI * Math.min(1, t * .8 + .12)) : 1), q = (d, yy, s) => { const w = w1(d === d1 ? (k + 1) / S : k / S); return V(Math.cos(a) * d - Math.sin(a) * w * s, yy - Math.abs(s) * .12, Math.sin(a) * d + Math.cos(a) * w * s) }; m.quad(q(d0, y0, -.5), q(d0, y0, .5), q(d1, y1, .5), q(d1, y1, -.5), [0, k / S, 1, k / S, 1, (k + 1) / S, 0, (k + 1) / S], col('#fff')) } } for (let k = 0; k < m.n.length; k += 3) { m.n[k] *= .3; m.n[k + 2] *= .3; m.n[k + 1] = 1 } return m.build() }
    const trunk = (h, r, bend = 0) => { const m = new Mesh3(); let a = [0, -.6, 0]; for (let i = 1; i <= 4; i++) { const t = i / 4, b = [bend * t * t, h * t, 0]; m.tube(a, b, r * (1.15 - t * .5), bark, r * (1 - t * .5), 6); a = b } return m.build() }
    const cross = () => { const m = new Mesh3(); for (let i = 0; i < 3; i++) m.add(new THREE.PlaneGeometry(1.5, .75), '#fff', [0, .33, 0], [0, i * 1.05, 0]); for (let k = 0; k < m.n.length; k += 3) { m.n[k] = 0; m.n[k + 1] = 1; m.n[k + 2] = 0 } return m.build() }
    const palm = fan(16, 4.3, 1.5, 9.4, .62, 1, 1); palm.translate(1.1, 0, 0)
    this.plants = {
      palm: { parts: [[trunk(9.5, .17, 1.1), 'bark'], [palm, 'frond']], far: 720, hue: ['#ffffff', '#e6f2d2', '#fff6d8'], solid: .25 },
      banana: { parts: [[trunk(2, .13), 'bark'], [fan(8, 2.3, .75, 1.9, .5, 1.25), 'banana']], far: 300, hue: ['#ffffff', '#e8f4d4'], solid: .13 },
      bush: { parts: [[crown(15, 1.05, .72, .62, 1.25, 3), 'leaf']], far: 300, hue: ['#ffffff', '#e2efc4', '#f4ecc2', '#cfe0bc'], solid: 0 },
      grass: { parts: [[cross(), 'grass']], far: 110, hue: ['#7f9a4a', '#93a357', '#6c8a3f'], solid: 0 },
    }
    this.leafy = buildTrees(this.assets.renderer, this.mat.leaf.map, this.mat.bark)
    const solid = { mango: .42, raintree: .48, tree: .25, airy: .2, small: .16 }; for (const k in SPECIES) this.plants[k] = { pic: this.leafy[k], far: 1000, hue: ['#ffffff', '#e2efc4', '#f6ecbe', '#cbdcb8', '#eef7dc'], solid: solid[k] }
  }
  buildPools() { // full models for the plants nearest the rider; everything farther uses the light version
    const lit = (g, m, n) => { const q = new THREE.InstancedMesh(g, m, n); q.count = 0; q.frustumCulled = false; q.castShadow = q.receiveShadow = true; this.scene.add(q); return q }
    this.pools = [['palm', 12], ['banana', 12]].map(([k, n]) => ({ n, on: new Set(), kinds: { [k]: this.assets.models.plants[k].parts.map(([g, m]) => { const lm = pbr(m.alphaTest ? .65 : .9, { map: m.map, vertexColors: true, alphaTest: m.alphaTest, side: m.side, color: m.alphaTest ? '#f2ffe0' : '#fff' }); return lit(g, pictured(m.alphaTest ? foliage(lm) : lm), n) }) } }))
    this.pools.push({ n: 54, on: new Set(), kinds: Object.fromEntries(Object.keys(SPECIES).map(k => [k, this.leafy[k].near.map(([g, m], j) => { const q = lit(g, m, 54); q.receiveShadow = !j; return q })])) })
  }
  placeTrees(x, z) {
    this.pools ?? this.buildPools(); const d = new THREE.Object3D(), tone = new THREE.Color()
    for (const t of this.pools) { const near = []; for (const c of this.list) if (c.d < 260 && c.plants) for (const k in t.kinds) for (const a of c.plants.trees[k]) { const e = Math.hypot(a.x - x, a.z - z); if (e < 85) near.push([e, a]) }
      const pick = new Set(near.sort((a, b) => a[0] - b[0]).slice(0, Math.round(t.n * (this.quality < 1 ? .4 : 1))).map(e => e[1])), put = (a, s) => { d.position.set(a.lx, a.y, a.lz); d.rotation.set(0, a.r, 0); const pic = this.plants[a.k].pic; pic ? d.scale.set(s * pic.size[0], s * pic.size[1], s * pic.size[0]) : d.scale.setScalar(s); d.updateMatrix(); for (const [m, i] of a.low) { m.setMatrixAt(i, d.matrix); m.instanceMatrix.needsUpdate = true } }
      for (const a of t.on) if (!pick.has(a)) put(a, a.s); for (const a of pick) if (!t.on.has(a)) put(a, 0); t.on = pick; for (const k in t.kinds) for (const m of t.kinds[k]) m.count = 0
      for (const a of pick) { d.position.set(a.x, a.y - (a.low.length > 1 ? .1 : 0), a.z); d.rotation.set(0, a.r, 0); d.scale.setScalar(a.s); d.updateMatrix(); t.kinds[a.k].forEach((m, j) => { m.setMatrixAt(m.count, d.matrix); if (this.leafy[a.k]) m.setColorAt(m.count, tone.set(j ? a.c : '#fff')); m.count++ }) }
      for (const k in t.kinds) for (const m of t.kinds[k]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true } }
  }
  buildSmall() {
    const A = this.assets, one = (o, s, cap) => { const g = o.geometry.clone(); g.scale(s, s, s); const m = new THREE.InstancedMesh(g, pictured(foliage(pbr(.7, { map: o.material.map, color: '#fff', side: THREE.DoubleSide }))), cap); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; this.scene.add(m); return m }
    this.small = [one(A.fern_02[2], 1.9, 70), one(A.fern_02[3], 2.1, 70), one(A.shrub_03[2], 3, 34), one(A.weed_plant_02[3], 3.2, 40)]
  }
  placeSmall(x, z) {
    this.small ?? this.buildSmall(); if (this.sx !== undefined && Math.hypot(x - this.sx, z - this.sz) < 5 && !this.freshSmall) return
    this.sx = x; this.sz = z; this.freshSmall = false; this.placeTrees(x, z); const near = this.small.map(() => []), R = 60 * Math.sqrt(this.quality), d = new THREE.Object3D()
    for (const c of this.list) if (c.d < 260 && c.plants) for (const a of c.plants.small) { const e = Math.hypot(a[0] - x, a[2] - z); if (e < R) near[a[5]].push([e, a]) }
    this.small.forEach((m, k) => { const l = near[k].sort((a, b) => a[0] - b[0]), n = m.count = Math.min(l.length, Math.round(m.instanceMatrix.count * this.quality)); for (let i = 0; i < n; i++) { const [e, a] = l[i]; d.position.set(a[0], a[1], a[2]); d.rotation.set(0, a[4], 0); d.scale.setScalar(a[3] * clamp((R - e) / 12, .05, 1)); d.updateMatrix(); m.setMatrixAt(i, d.matrix) } m.instanceMatrix.needsUpdate = true })
  }
  pictures(items, x0, z0) { // distant trees of any species as one mesh. items: [species, [x, y, z, scale, turn, hue]]
    const [geo, mat, depth] = this.leafy.pic, m = new THREE.InstancedMesh(geo, mat, items.length), d = new THREE.Object3D(), c = new THREE.Color()
    items.forEach(([k, a], i) => { const { pic, hue } = this.plants[k]; d.position.set(a[0], a[1], a[2]); d.rotation.set(0, a[4], 0); d.scale.set(a[3] * pic.size[0], a[3] * pic.size[1], a[3] * pic.size[0]); d.updateMatrix(); m.setMatrixAt(i, d.matrix); c.set(hue[a[5] % hue.length]); c.r += pic.row * 2; m.setColorAt(i, c) })
    m.customDepthMaterial = depth; this.still(m, x0, z0); m.userData.n = items.length; return m
  }
  still(m, x, z) { m.position.set(x, 0, z); m.matrixAutoUpdate = false; m.updateMatrix(); m.computeBoundingSphere(); this.scene.add(m) }
  * makePlants(cx, cz) {
    const g = this.g, r = rng(cx * 7919 + cz * 104729), L = {}, small = [], x0 = cx * CH, z0 = cz * CH; let city = 0
    const put = (k, x, z, y, s) => (L[k] ??= []).push([x - x0, y, z - z0, s, r() * 6.28, r() * 9 | 0])
    const many = Math.round(1500 * this.quality)
    for (let i = 0; i < many; i++) {
      if (i % 48 === 47) yield
      const x = x0 + r() * CH, z = z0 + r() * CH, p = g.probe(x, z), pick = r(), wood = noise(x / 85, z / 85) * .7 + noise(x / 23 + 40, z / 23) * .3; if (p.e < 1.3) continue
      city = p.ms >= 0 && p.ms * g.ds < 4500 ? .3 : 1
      if (i % 4 === 0) { if (p.e < 3.4 || r() > city * (.25 + wood * 1.15) * (p.e < 60 ? 1 : .8)) continue; const h = g.height(x, z, p); if (h < 1 || this.inBuilding(x, z, 1.6) || POND.shore(x, z) < 6 || POND.open(x, z)) continue
        const palms = h < 350 ? .34 : .13, k = pick < palms ? 'palm' : pick < palms + .1 ? 'banana' : pick < palms + .16 + wood * .3 ? (pick * 997 % 1 < .62 ? 'mango' : 'raintree') : ['tree', 'airy', 'small', 'tree'][pick * 991 % 1 * 4 | 0]; if ((k === 'mango' && p.e < 6) || (k === 'raintree' && p.e < 7.5)) continue; const s = .72 + r() * .6; put(k, x, z, h, s); if (p.e < 40 && this.plants[k].solid && !this.planted?.has(cx + ',' + cz)) this.solid(x, z, { x, z, r: this.plants[k].solid * s, y: h, name: 'tree' })
      } else if (p.e < 34 || i % 4 === 1) { const h = g.height(x, z, p); if (h < 1 || this.inBuilding(x, z, .6) || POND.shore(x, z) < 1.2) continue; if (i % 4 === 1 && r() < .55 * city && !POND.open(x, z)) put('bush', x, z, h, .6 + r() * .9); else if (p.e < 34) put('grass', x, z, h, .7 + r() * .8); if (p.e < 22) { const q = rng(i * 31 + cx * 17 + cz), t = q(); if (t < .5) small.push([x + q() * 1.5 - .75, h - .03, z + q() * 1.5 - .75, .75 + q() * .6, q() * 6.28, t < .17 ? 0 : t < .33 ? 1 : t < .4 ? 2 : 3]) } }
    }
    ;(this.planted ??= new Set()).add(cx + ',' + cz)
    const out = [], d = new THREE.Object3D(); out.small = small; out.trees = {}; for (const k of ['palm', 'banana', ...Object.keys(SPECIES)]) out.trees[k] = (L[k] ?? []).map(a => ({ k, c: this.plants[k].hue[a[5] % this.plants[k].hue.length], x: a[0] + x0, z: a[2] + z0, lx: a[0], lz: a[2], y: a[1], s: a[3], r: a[4], low: [] })); this.freshSmall = true
    const far = Object.keys(L).filter(k => this.plants[k].pic).flatMap(k => L[k].map((a, i) => [k, a, out.trees[k][i]])).map((e, i) => [hash2(i, 77), e]).sort((a, b) => a[0] - b[0]).map(e => e[1]) // shuffled, so thinning them out takes some of every kind
    if (far.length) { const m = this.pictures(far, x0, z0); far.forEach(([, , t], i) => t.low.push([m, i])); m.castShadow = true; m.receiveShadow = false; m.userData.far = 1000; out.push(m) }
    for (const k in L) for (const [geo, mat] of this.plants[k].parts ?? []) { yield; const m = new THREE.InstancedMesh(geo, this.mat[mat], L[k].length), hue = this.plants[k].hue; L[k].forEach((a, i) => { d.position.set(a[0], a[1], a[2]); d.rotation.set(0, a[4], 0); d.scale.setScalar(a[3]); d.updateMatrix(); m.setMatrixAt(i, d.matrix); m.setColorAt(i, k === 'grass' ? this.tint(a[0] + x0, a[2] + z0, a[1], null, 1).multiplyScalar(1.5 + a[5] * .06) : col(mat === 'bark' ? '#fff' : hue[a[5] % hue.length])) }); out.trees[k]?.forEach((a, i) => a.low.push([m, i])); m.castShadow = k !== 'grass'; m.receiveShadow = true; m.userData.far = this.plants[k].far; m.userData.n = L[k].length; this.still(m, x0, z0); out.push(m) }
    return out
  }
  * makeWoods(bi, bj) { // picture trees on the hills outside the detailed strip, denser where it is wooded
    const r = rng(bi * 9176 + bj * 31337), x0 = bi * WB, z0 = bj * WB, L = []
    for (let i = 0; i < 2600; i++) { if (i % 200 === 199) yield; const x = x0 + r() * WB, z = z0 + r() * WB, k = r() < .6 ? 'mango' : 'tree', t = r(), s = 1 + r() * .7, a = r() * 6.28, hue = r() * 5 | 0; if (this.corridor.has(Math.floor(x / CH) + ',' + Math.floor(z / CH))) continue; const f = this.forest(x, z); if (t > smooth((f - .32) * 3.2) + .035) continue; const y = this.farAt(x, z); if (y > 1.5) L.push([k, [x - x0, y - .5, z - z0, s, a, hue]]) }
    return L.length ? [this.pictures(L, x0, z0)] : []
  }
  streamWoods(x, z, budget) {
    const far = this.quality < 1 ? 1300 : 2300, W = this.woods ??= new Map(), n = Math.ceil(far / WB) + 1, ci = Math.floor(x / WB), cj = Math.floor(z / WB), t = performance.now(), want = []
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) { const e = Math.hypot((i + .5) * WB - x, (j + .5) * WB - z); if (e < far && !W.has(i + ',' + j)) want.push([e, i, j]) }
    want.sort((a, b) => a[0] - b[0]); for (const [, i, j] of want) { const job = this.woodsJob ??= { i, j, it: this.makeWoods(i, j) }; this.woodsJob = null; let r; while (!(r = job.it.next()).done) if (performance.now() - t > budget) { this.woodsJob = job; break } if (this.woodsJob) break; W.set(job.i + ',' + job.j, { i: job.i, j: job.j, m: r.value }); if (performance.now() - t > budget) break }
    for (const [k, b] of W) { const e = Math.hypot((b.i + .5) * WB - x, (b.j + .5) * WB - z); if (e > far + 700) { b.m.forEach(m => { this.scene.remove(m); m.dispose() }); W.delete(k) } else for (const m of b.m) { this.show(m, e < far + 200); m.count = Math.ceil(m.userData.n * (this.quality < 1 ? .6 : 1) * clamp(1.5 - e / 1500, .4, 1)) } }
  }
  // Beyond about 750 m, the ground of 4 x 4 squares is drawn as one coarser mesh instead of sixteen
  mergeFar(x, z, late) {
    if (!this.blocks) { this.blocks = new Map(); for (const c of this.list) { const i = Math.floor(c.i / 4), j = Math.floor(c.j / 4), k = i + ',' + j; c.block = this.blocks.get(k) ?? this.blocks.set(k, { i, j, list: [] }).get(k); c.block.list.push(c) }
    this.supers = new Map(); for (const b of this.blocks.values()) { const i = Math.floor(b.i / 4), j = Math.floor(b.j / 4), k = i + ',' + j; b.up = this.supers.get(k) ?? this.supers.set(k, { i, j, big: true, list: [] }).get(k); b.up.list.push(...b.list) } }
    for (const b of [...this.blocks.values(), ...this.supers.values()]) if (!b.m && b.list.every(c => c.lo)) { b.m = this.makeBlock(b, b.big ? 16 : 4, b.big ? 4 : 2); if (late()) break }
    this.showFar(x, z)
  }
  showFar(x, z) { for (const b of this.supers?.values() ?? []) { b.on = !!b.m && Math.hypot((b.i + .5) * 16 * CH - x, (b.j + .5) * 16 * CH - z) > 5000 && b.list.every(c => !c.hi); if (b.m) this.show(b.m, b.on) }
    for (const b of this.blocks?.values() ?? []) { const near = !!b.m && Math.hypot((b.i + .5) * 4 * CH - x, (b.j + .5) * 4 * CH - z) > (this.quality < 1 ? 1000 : 1300) && b.list.every(c => !c.hi); b.on = near || b.up.on; if (b.m) this.show(b.m, near && !b.up.on) } }
  makeBlock(b, size, step) {
    const P = [], N = [], C = [], I = [], x0 = b.i * size * CH, z0 = b.j * size * CH, n = CH / 12, h = n / step
    for (const c of b.list) { const a = c.lo.geometry.attributes, k = P.length / 3, ox = c.i * CH - x0, oz = c.j * CH - z0, vert = (v, dy) => { P.push(a.position.array[v * 3] + ox, a.position.array[v * 3 + 1] + dy, a.position.array[v * 3 + 2] + oz); N.push(a.normal.array[v * 3], a.normal.array[v * 3 + 1], a.normal.array[v * 3 + 2]); for (let q = 0; q < 4; q++) C.push(a.color.array[v * 4 + q]) }
      const at = (i, j) => j * step * (n + 1) + i * step, id = (i, j) => k + j * (h + 1) + i; for (let j = 0; j <= h; j++) for (let i = 0; i <= h; i++) vert(at(i, j), 0)
      for (let j = 0; j < h; j++) for (let i = 0; i < h; i++) I.push(id(i, j), id(i, j + 1), id(i + 1, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1))
      for (const [e, inner] of [[t => [t, 0], [0, -1]], [t => [t, h], [0, 1]], [t => [0, t], [-1, 0]], [t => [h, t], [1, 0]]]) { if (b.list.some(o => o.i === c.i + inner[0] && o.j === c.j + inner[1])) continue; const s = P.length / 3; for (let t = 0; t <= h; t++) { const v = at(...e(t)); vert(v, 0); vert(v, -14) } for (let t = 0; t < h; t++) { const v = s + t * 2; I.push(v, v + 1, v + 2, v + 2, v + 1, v + 3, v, v + 2, v + 1, v + 2, v + 3, v + 1) } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I); const m = this.mesh(g, this.mat.hills, false, x0, 0, z0); this.show(m, false); return m
  }
  update(x, z, budget = 1) { // stream terrain and plants around (x, z)
    this.list ??= [...this.corridor].map(k => { const [i, j] = k.split(',').map(Number), c = { i, j }; this.chunks.set(k, c); return c })
    const want = []
    for (const c of this.list) {
      const d = c.d = Math.hypot((c.i + .5) * CH - x, (c.j + .5) * CH - z)
      if (!c.lo) want.push([d + 2000, c, 'lo']); if (d < (this.quality < 1 ? 380 : 440) && !c.hi) want.push([d, c, 'hi']); if (d < 800 && !c.plants) want.push([d + 120, c, 'plants'])
      if (d > (this.quality < 1 ? 480 : 600) && c.hi) { drop(this.scene, c.hi); c.hi = null } if (d > 1000 && c.plants) { c.plants.forEach(m => { this.scene.remove(m); m.dispose() }); c.plants = null }
    }
    want.sort((a, b) => a[0] - b[0]); const t = performance.now(); let made = 0
    const late = () => performance.now() - t > budget, work = () => { const { c, k, it } = this.job; let r; while (!(r = it.next()).done) if (late()) return false; c[k] = r.value; this.job = null; made++; return true } // squares are built a little at a time, so that none of them holds up a frame
    let busy = !!this.job; if (!this.job || work()) for (const [, c, k] of want) { if (c[k]) continue; if (busy && late()) break; busy = true; this.job = { c, k, it: k === 'plants' ? this.makePlants(c.i, c.j) : this.makeTerrain(c.i, c.j, k === 'hi' ? 3 : 12) }; if (!work()) break }
    const low = this.quality < 1; if (!busy || budget > 100) this.mergeFar(x, z, late); else this.showFar(x, z)
    for (const c of this.list) {
      if (c.lo) this.show(c.lo, !c.hi && !c.block?.on)
      if (c.plants) for (const m of c.plants) { this.show(m, c.d < m.userData.far * (low && m.userData.far < 1000 ? .7 : 1) + 90); m.count = m.userData.far < 1000 ? Math.ceil(m.userData.n * this.quality * (c.d > 330 ? .5 : 1)) : m.userData.n; m.castShadow = c.d < 190 && m.userData.far > 200 }
    }
    for (const l of this.lands) Math.hypot(l.x - x, l.z - z) > 6500 ? l.g.setDrawRange(l.fine, l.all - l.fine) : l.g.setDrawRange(0, l.fine)
    for (const c of this.culled) this.show(c.m, Math.hypot(c.x - x, c.z - z) < (low ? c.r - c.far * .4 : c.r))
    this.details.update(x, z, budget); this.placeSmall(x, z); if (!busy || budget > 100) this.streamWoods(x, z, budget) // never both in one frame
    if (this.grass?.high !== this.quality) { this.grass?.dispose(); this.grass = new Grass(this, this.quality === 1); this.grass.high = this.quality } this.grass.update(x, z); return want.length - made
  }
}
const flat = (a, b, c, d, u, v) => u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v) // height on the two triangles of a grid square
const drop = (s, m) => { s.remove(m); m.geometry.dispose() }
function smoothUp(g) { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); return g }
function canopy(m, P, base) { const c = V(0, 0, 0); P.forEach(p => c.add(p)); c.multiplyScalar(1 / P.length); const y = base + 4.6
  for (const p of P) { const q = p.clone().lerp(c, .15); m.box(.3, 4.7, .3, '#ddd', [q.x, base + 2.3, q.z]) }
  for (let i = 0; i < P.length; i++) { const A = P[i], B = P[(i + 1) % P.length]; m.box(.2, .8, A.distanceTo(B), '#d9b52a', [(A.x + B.x) / 2, y + .3, (A.z + B.z) / 2], [0, Math.atan2(B.x - A.x, B.z - A.z), 0]) }
  for (const t of THREE.ShapeUtils.triangulateShape(P.map(p => new THREE.Vector2(p.x, p.z)), [])) for (const f of [t, [...t].reverse()]) m.tri(...f.map(i => P[i].clone().setY(y + .1)), [0, 0, 0, 0, 0, 0], col('#d8d8d4')) }
export function polyDist(p, x, z) { let ins = false, best = 1e9; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [ax, az] = p[i], [bx, bz] = p[j]; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) ins = !ins; const ux = bx - ax, uz = bz - az, t = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz + 1e-9), 0, 1); best = Math.min(best, Math.hypot(x - ax - ux * t, z - az - uz * t)) } return ins ? -best : best }
