// Modelled parts for buildings near the rider: frames, glass, grilles, balconies, shopfronts, signs, fences.
import * as THREE from 'three'
import { grained, pbr } from './pbr.js'
import { hash2, rng } from './ground.js'
import { Mesh3 } from './geo.js'
import { canvasTex } from './textures.js'
import { NEON, lamps, neonSigns } from './glow.js'
const V = (x, y, z) => new THREE.Vector3(x, y, z), C = c => new THREE.Color(c), Z8 = [0, 0, 0, 0, 0, 0, 0, 0], CELL = 60, W = 1 / 256
const TRIM = ['#e9e6dd', '#d8d2c4', '#b9b5aa', '#8c9a94', '#a8776a'].map(C), IRON = ['#25282a', '#e8e8e4', '#3b4f46', '#5a3a2c'].map(C), GLASS = ['#1d2a31', '#26363d', '#182226', '#3d4a4c', '#5b5f57'].map(C), GATE = ['#8f2f27', '#2d5a45', '#2f4b70', '#3a3d40', '#c9c9c4', '#a87a2c'].map(C)
// Invented, brand-free shop names. Named places on the map get their own name.
const SHOPS = [['SARI-SARI STORE', '#c8202c', '#fff'], ['CARINDERIA', '#e0a21b', '#3b1a08'], ['VULCANIZING', '#f1efe6', '#b01f1f'], ['LECHON MANOK', '#d9471f', '#fff3c4'], ['BAKERY', '#7a4a24', '#ffe9b8'], ['HARDWARE', '#1c4f8a', '#fff'], ['WATER REFILLING', '#1e88b5', '#fff'], ['BARBERSHOP', '#22252b', '#fff'], ['UKAY-UKAY', '#d94f8a', '#fff'], ['AGRIVET SUPPLY', '#2f7a3a', '#fff'], ['LAUNDRY', '#eaf3f6', '#1a6690'], ['EATERY', '#a32a1f', '#ffd977'], ['AUTO PARTS', '#f2c200', '#1a1a1a'], ['BUKO JUICE', '#3f8f4a', '#f6ffd8'], ['LOAD & SNACKS', '#5a3d92', '#fff'], ['ROOM FOR RENT', '#f4f1e6', '#222']]
// box in wall coordinates: u along the wall, v up, d outwards (metres); the hidden back face is left out
function boxer(m, f, ox, oz) {
  const tx = (f.bx - f.ax) / f.L, tz = (f.bz - f.az) / f.L, P = (u, v, d) => V(f.ax + tx * u + f.nx * d - ox, f.y + v, f.az + tz * u + f.nz * d - oz)
  const box = (u0, u1, v0, v1, d0, d1, c, caps = true) => { const q = (a, b, e, g) => m.quad(a, b, e, g, Z8, c), a = P(u0, v0, d1), b = P(u1, v0, d1), e = P(u1, v1, d1), g = P(u0, v1, d1), a0 = P(u0, v0, d0), b0 = P(u1, v0, d0), e0 = P(u1, v1, d0), g0 = P(u0, v1, d0); q(a, b, e, g); q(a0, a, g, g0); q(b, b0, e0, e); if (caps) { q(g, e, e0, g0); q(a0, b0, b, a) } }
  return { P, box }
}
function part(f, M, ox, oz, clear) {
  const { c, w } = f, h = 3.05, { P, box } = boxer(M.solid, f, ox, oz), r = rng(f.r * 1e6 | 0), trim = TRIM[f.b * 5 | 0], iron = IRON[f.b * 37 % 4 | 0], X = k => k * W * w, Y = k => (256 - k) * W * h
  const glass = (u0, u1, v0, v1) => M.glass.quad(P(u0, v0, .015), P(u1, v0, .015), P(u1, v1, .015), P(u0, v1, .015), Z8, GLASS[r() * 5 | 0])
  const window_ = (k0, k1, k2, k3, panes) => { const u0 = X(k0), u1 = X(k1), v0 = Y(k3), v1 = Y(k2), t = .07; glass(u0, u1, v0, v1); box(u0 - t, u0, v0, v1, 0, .11, trim, false); box(u1, u1 + t, v0, v1, 0, .11, trim, false); box(u0 - t, u1 + t, v1, v1 + t, 0, .11, trim); box(u0 - .12, u1 + .12, v0 - .09, v0, 0, .17, trim)
    for (let i = 1; i < panes; i++) { const u = u0 + (u1 - u0) * i / panes; box(u - .025, u + .025, v0, v1, .01, .05, trim, false) }
    if (f.b * 11 % 1 < .5) box(u0 - .22, u1 + .22, v1 + .14, v1 + .21, 0, .5, trim) // concrete sunshade
    if (f.l === 0 && f.b * 23 % 1 < .7) { const n = Math.round((u1 - u0) / .2); for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n; box(u - .009, u + .009, v0, v1, .17, .19, iron, false) } for (const v of [v0 + .06, (v0 + v1) / 2, v1 - .06]) box(u0, u1, v - .012, v + .012, .11, .185, iron) }
    else if (r() < .13) { const u = (u0 + u1) / 2, y = v0 - .55; box(u - .38, u + .38, y - .02, y + .46, 0, .5, C('#d5d5cf')); box(u - .32, u + .1, y + .04, y + .4, .5, .52, C('#6e7274')) } }
  if (c === 0) window_(70, 186, 66, 170, 2); else if (c === 1) window_(28, 228, 62, 170, 4)
  else if (c === 2) { const u0 = X(84), u1 = X(172), v = Y(62); box(u0 - .1, u0, 0, v, 0, .12, trim, false); box(u1, u1 + .1, 0, v, 0, .12, trim, false); box(u0 - .1, u1 + .1, v, v + .1, 0, .12, trim); box(u0 - .35, u1 + .35, v + .2, v + .28, 0, .8, trim); box(u0 - .25, u1 + .25, -.5, .02, 0, .55, C('#9a968c')); box(u0 + .08, u1 - .08, .12, .95, 0, .035, C('#5f4632')); box(u0 + .08, u1 - .08, 1.15, v - .12, 0, .035, C('#5f4632')) }
  else if (c === 3) { const u0 = X(14), u1 = X(242), v = Y(48); box(u0 - .02, u1 + .02, v - .06, v + .26, 0, .28, C('#8b9092')); box(u0 - .1, u0, 0, v, 0, .14, trim, false); box(u1, u1 + .1, 0, v, 0, .14, trim, false); for (let y = .25; y < v - .1; y += .33) box(u0, u1, y, y + .05, 0, .03, C('#9ba0a2')) }
  else if (c === 4) { const u0 = X(20), u1 = X(236), v0 = Y(172), v1 = Y(62); box(u0 - .1, u1 + .1, v0 - .14, v0 - .04, 0, .42, C('#7c5b3c')); box(u0 - .08, u0, v0, v1, 0, .12, trim, false); box(u1, u1 + .08, v0, v1, 0, .12, trim, false); box(u0 - .08, u1 + .08, v1, v1 + .08, 0, .12, trim); for (let i = 0; i <= 11; i++) { const u = u0 + (u1 - u0) * i / 11; box(u - .009, u + .009, v0, v1, .1, .12, iron, false) } box(u0, u1, (v0 + v1) / 2 - .012, (v0 + v1) / 2 + .012, .09, .115, iron) }
  else if (c === 6) { const u0 = X(40), u1 = X(216), v0 = .12, v1 = Y(40); glass(u0, u1, v0, v1); box(u0 - .08, u0, 0, v1, 0, .11, trim, false); box(u1, u1 + .08, 0, v1, 0, .11, trim, false); box(u0 - .08, u1 + .08, v1, v1 + .08, 0, .11, trim); box((u0 + u1) / 2 - .03, (u0 + u1) / 2 + .03, v0, v1, .01, .05, trim, false)
    const D = .95, a = P(.1, 0, D), b = P(w - .1, 0, D); if (clear(a.x + ox, a.z + oz, f) && clear(b.x + ox, b.z + oz, f)) { box(.05, w - .05, -.14, .02, 0, D, trim); const n = Math.round(w / .24); for (let i = 0; i <= n; i++) { const u = .09 + (w - .18) * i / n; box(u - .012, u + .012, .02, .95, D - .06, D - .035, iron, false) } for (const u of [.08, w - .11]) for (let d = .15; d < D - .1; d += .2) box(u, u + .024, .02, .95, d, d + .024, iron, false)
      box(.05, w - .05, .95, 1, D - .08, D - .02, iron); box(.06, .12, .95, 1, 0, D - .05, iron); box(w - .12, w - .06, .95, 1, 0, D - .05, iron) } }
  else if (c === 7) { const u0 = X(4), u1 = X(252), v0 = Y(248), v1 = Y(10); glass(u0, u1, v0, v1); for (const u of [u0, (u0 + u1) / 2, u1]) box(u - .035, u + .035, 0, h, 0, .1, TRIM[2], false); box(0, w, -.12, .1, 0, .12, TRIM[2]) }
  if (f.l > 0 && f.f && c !== 7 && c !== 6) box(0, w, -.1, .06, 0, .07, trim) // floor band
}
export class Details {
  constructor(world) {
    this.w = world; this.cells = new Map(); this.fences = 0; const names = this.names = world.g.world.buildings.filter(b => b.n && !b.f && b.k !== 'roof').map(b => b.n), all = SHOPS.concat(names.map((n, i) => [n, ['#22313c', '#f3efe2', '#5a2a22', '#1f4d3a'][i % 4], i % 4 === 1 ? '#2b2b2b' : '#fff'])), rows = this.rows = Math.ceil(all.length / 2)
    const sign = canvasTex(1024, rows * 128, g => all.forEach(([t, bg, fg], i) => { const x = i % 2 * 512, y = (i >> 1) * 128; g.fillStyle = bg; g.fillRect(x, y, 512, 128); g.strokeStyle = fg; g.globalAlpha = .55; g.lineWidth = 5; g.strokeRect(x + 7, y + 7, 498, 114); g.globalAlpha = 1; let s = 74; g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; do g.font = `800 ${s}px Arial,sans-serif`; while (g.measureText(t).width > 460 && (s -= 2) > 12); g.fillText(t, x + 256, y + 68) }), { repeat: false })
    const env = { envMapIntensity: 1.3 }; this.mat = { solid: grained(pbr(.8, { vertexColors: true }), 'grain', .6), glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .08, metalness: .35, ...env }), sign: pbr(.5, { map: sign, vertexColors: true }) }; this.neon = neonSigns(SHOPS); this.mat.neon = this.neon.board
  }
  cell(x, z) { const i = Math.floor(x / CELL), j = Math.floor(z / CELL), k = i + ',' + j; return this.cells.get(k) ?? this.cells.set(k, { x: (i + .5) * CELL, z: (j + .5) * CELL, parts: [], signs: [], mesh: null }).get(k) }
  add(f) { this.cell((f.ax + f.bx) / 2, (f.az + f.bz) / 2).parts.push(f) }
  addSign(f, name) { const i = name ? SHOPS.length + this.names.indexOf(name) : f.b * 997 % SHOPS.length | 0; this.cell(f.ax, f.az).signs.push({ ...f, i }) }
  build(c) {
    const M = { solid: new Mesh3(), glass: new Mesh3(), sign: new Mesh3(), neon: new Mesh3() }, white = C('#fff'), clear = (x, z, f) => { const p = this.w.g.probe(x, z); if (p.e < 1) return false; for (const o of this.w.solidsNear(x, z)) if (o.poly && !o.fence && !(o.x === f.cx && o.z === f.cz) && Math.hypot(x - o.x, z - o.z) < o.r + .5) return false; return true }
    for (const f of c.parts) part(f, M, c.x, c.z, clear)
    for (const f of c.signs) { const { P, box } = boxer(M.solid, f, c.x, c.z), n = Math.min(f.L - .3, f.big ? 5 : 3.2), h = n / 4, u = (f.L - n) / 2, d = f.d, v = f.v, row = f.i >> 1, x0 = f.i % 2 / 2, y1 = 1 - row / this.rows, y0 = 1 - (row + 1) / this.rows; box(u - .04, u + n + .04, v - .04, v + h + .04, d - .1, d, C('#55585a')); const lit = NEON.has(f.i); (lit ? M.neon : M.sign).quad(P(u, v, d + .01), P(u + n, v, d + .01), P(u + n, v + h, d + .01), P(u, v + h, d + .01), lit ? this.neon.uv(f.i) : [x0, y0, x0 + .5, y0, x0 + .5, y1, x0, y1], white) }
    c.mesh = []; for (const k in M) if (!M[k].empty) { const m = this.w.mesh(M[k].build(), this.mat[k], k === 'solid', c.x, 0, c.z); m.geometry.computeBoundingSphere(); c.mesh.push(m); if (k === 'neon') { c.lamp = new THREE.Mesh(m.geometry, this.neon.light); c.lamp.position.copy(m.position); lamps.add(c.lamp) } }
  }
  update(x, z, budget) {
    const far = this.w.quality < 1 ? 75 : 130; let todo = []
    for (const c of this.cells.values()) { const d = Math.hypot(c.x - x, c.z - z); if (c.mesh) { if (d > far + 90) { for (const m of c.mesh) { this.w.scene.remove(m); m.geometry.dispose() } c.mesh = null; if (c.lamp) { lamps.remove(c.lamp); c.lamp = null } } else for (const m of c.mesh) { m.visible = d < far + 45; if (m.material === this.mat.solid) m.castShadow = d < 80; if (c.lamp) c.lamp.visible = d < far + 45 } } else if (d < far + 40) todo.push([d, c]) }
    todo.sort((a, b) => a[0] - b[0]); const t = performance.now(); for (const [, c] of todo) { this.build(c); if (performance.now() - t > budget) break }
  }
  // Front yards: hollow-block or painted walls with a steel gate, only where they clear every road and building.
  buildFences(yards) {
    const g = this.w.g, groups = new Map(), P = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    const ok = (a, b, own) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / .5); for (let i = 0; i <= n; i++) { const [x, z] = P(a, b, i / n), p = g.probe(x, z); if (p.e < 1.7) return false; for (const o of this.w.solidsNear(x, z)) if (o.poly ? !(o.x === own.cx && o.z === own.cz) && this.w.polyDist(o.poly, x, z) < .4 : Math.hypot(x - o.x, z - o.z) < o.r + .4) return false } return true }
    for (const y of yards) {
      const r = rng(y.b * 1e6 | 0); const mid = g.probe((y.ax + y.bx) / 2, (y.az + y.bz) / 2), L = y.L, gap = mid.e, front = mid.me < 19; if (r() > (front ? .92 : .4)) continue; const d = Math.min(front ? 15 : 4.5, gap - 2); if (d < 1.7 || L < 4) continue
      const A = [y.ax, y.az], B = [y.bx, y.bz], F0 = [A[0] + y.nx * d, A[1] + y.nz * d], F1 = [B[0] + y.nx * d, B[1] + y.nz * d], own = y; if (!ok(F0, F1, own) || !ok(P(A, F0, .3), F0, own) || !ok(P(B, F1, .3), F1, own)) continue
      const k = Math.floor(y.ax / 150) + ',' + Math.floor(y.az / 150), G = groups.get(k) ?? groups.set(k, { x: y.ax, z: y.az, chb: new Mesh3(), solid: new Mesh3() }).get(k), raw = r() < .5, H = 1 + r() * .7, col = raw ? C('#aaa79e') : y.paint, m = raw ? G.chb : G.solid, iron = IRON[r() * 4 | 0], bars = r() < .45, gw = Math.min(3, L * .45), g0 = (.15 + r() * .3) * (L - gw) / L, g1 = g0 + gw / L
      const wall = (a, b) => { const LL = Math.hypot(b[0] - a[0], b[1] - a[1]); if (LL < .3) return; const n = Math.ceil(LL / 2.6), nx = -(b[1] - a[1]) / LL * .07, nz = (b[0] - a[0]) / LL * .07
        for (let i = 0; i < n; i++) { const p = P(a, b, i / n), q = P(a, b, (i + 1) / n), h0 = g.height(p[0], p[1]), h1 = g.height(q[0], q[1]), lo = Math.min(h0, h1) - .5, top = Math.max(h0, h1) + H, s = LL / n, at = (e, yy, o) => V(e[0] + nx * o - G.x, yy, e[1] + nz * o - G.z), uv = [0, 0, s / .8, 0, s / .8, (top - lo) / .8, 0, (top - lo) / .8]
          m.quad(at(p, lo, 1), at(q, lo, 1), at(q, top, 1), at(p, top, 1), uv, col); m.quad(at(q, lo, -1), at(p, lo, -1), at(p, top, -1), at(q, top, -1), uv, col); G.solid.quad(at(p, top, 1.3), at(q, top, 1.3), at(q, top, -1.3), at(p, top, -1.3), Z8, C('#b5b1a6')); post(p, lo, top + .1)
          if (bars) { const f = { ax: p[0], az: p[1], bx: q[0], bz: q[1], L: s, nx: nx / .07, nz: nz / .07, y: top }, { box } = boxer(G.solid, f, G.x, G.z); for (let u = .1; u < s; u += .17) box(u - .009, u + .009, 0, .55, -.01, .01, iron, false); box(0, s, .48, .51, -.015, .015, iron) } }
        const e = P(a, b, 0), f = P(a, b, 1), q = [[e[0] + nx, e[1] + nz], [f[0] + nx, f[1] + nz], [f[0] - nx, f[1] - nz], [e[0] - nx, e[1] - nz]], cx = (e[0] + f[0]) / 2, cz = (e[1] + f[1]) / 2; this.w.solid(cx, cz, { x: cx, z: cz, r: LL / 2 + .1, poly: q, y: g.height(cx, cz), h: H, fence: true }) }
      const post = (p, lo, top) => G.solid.box(.24, top - lo, .24, raw ? '#9d998f' : '#d9d5ca', [p[0] - G.x, (lo + top) / 2, p[1] - G.z], [0, Math.atan2(y.nx, y.nz), 0])
      const a = P(F0, F1, g0), b = P(F0, F1, g1); wall(P(A, F0, .02), F0); wall(F0, a); wall(b, F1); wall(F1, P(B, F1, .02)); for (const p of [b, F1]) { const h = g.height(p[0], p[1]); post(p, h - .5, h + H + .25) }
      { const y0 = Math.max(g.height(a[0], a[1]), g.height(b[0], b[1])), f = { ax: a[0], az: a[1], bx: b[0], bz: b[1], L: gw, nx: y.nx, nz: y.nz, y: y0 }, { box } = boxer(G.solid, f, G.x, G.z), c = GATE[r() * 6 | 0], T = H + .15, sheet = r() < .5; for (const [u, v] of [[.14, gw / 2 - .02], [gw / 2 + .02, gw - .14]]) { box(u, v, .06, .12, -.03, .03, c); box(u, v, T - .06, T, -.03, .03, c); box(u, u + .05, .06, T, -.03, .03, c, false); box(v - .05, v, .06, T, -.03, .03, c, false); if (sheet) { box(u, v, .1, T * .72, -.02, .015, c); box(u, v, T * .72, T * .72 + .04, -.03, .03, c) } for (let q = u + .13; q < v; q += .13) box(q - .01, q + .01, sheet ? T * .72 : .1, T, -.012, .012, c, false) }
        const cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2; this.w.solid(cx, cz, { x: cx, z: cz, r: gw / 2 + .1, poly: [[a[0] + y.nx * .05, a[1] + y.nz * .05], [b[0] + y.nx * .05, b[1] + y.nz * .05], [b[0] - y.nx * .05, b[1] - y.nz * .05], [a[0] - y.nx * .05, a[1] - y.nz * .05]], y: y0, h: H, fence: true }) }
      this.fences++
    }
    this.fenceMeshes = []; for (const G of groups.values()) for (const k of ['chb', 'solid']) if (!G[k].empty) this.w.cull(this.w.mesh(G[k].build(), k === 'chb' ? this.w.mat.chb : this.w.mat.fence, true, G.x, 0, G.z), 200)
  }
}
export const chbTex = () => canvasTex(256, 256, (g, w, h) => { const r = rng(12); g.fillStyle = '#8b8880'; g.fillRect(0, 0, w, h); for (let y = 0; y < 4; y++) for (let x = -1; x < 3; x++) { const v = 176 + r() * 40 | 0; g.fillStyle = `rgb(${v},${v - 2},${v - 8})`; g.fillRect(x * 128 + (y % 2) * 64 + 3, y * 64 + 3, 122, 58) } })
