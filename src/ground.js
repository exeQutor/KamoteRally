// Terrain and road geometry queries. No rendering code, so it also runs in Node tests.
// x = east, y = up, z = south. Heading th: forward = (sin th, cos th); right = (-fz, fx).
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v
export const lerp = (a, b, t) => a + (b - a) * t
export const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) }
// Where a rider sits in the right-hand lane, metres right of the centre line.
export const ridingLine = w => w > 5 ? w * .7 : w * .5
export function hash2(x, z) { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296 }
export function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = smooth(x - i), v = smooth(z - j)
  return lerp(lerp(hash2(i, j), hash2(i + 1, j), u), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), u), v)
}
export function rng(seed) { let a = seed | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }

const CELL = 40, REACH = 40, MARGIN = 4.3
const key = (i, j) => (i + 4096) * 8192 + (j + 4096)

// A real pond, 55 m from the road at km 18.5. r: its outline from OpenStreetMap, as distances from the middle in 16 directions.
export const POND = { x: 2419.2, z: -147.4, y: 794.4, r: [24.1, 14.9, 12.8, 16.9, 23.6, 29.2, 31.4, 30.2, 27.7, 30.7, 32.1, 28.4, 24.9, 24.5, 26.3, 28.9],
  shore(x, z) { const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz); if (d > 80) return 99; const a = (Math.atan2(dz, dx) / Math.PI * 8 + 16) % 16, i = Math.floor(a); return d - lerp(this.r[i], this.r[(i + 1) % 16], smooth(a - i)) }, // metres outside the water's edge, negative in the water
  open(x, z) { return z < this.z - 8 && x > this.x - 62 && x < this.x + 24 && this.shore(x, z) < 34 }, // kept clear of trees, so the water can be seen from the road
  dig(x, z, h) { const e = this.shore(x, z); if (e > 34) return h; return e < 0 ? this.y - 1.2 * smooth(-e / 7) : lerp(this.y + Math.min(.5, e * .22), h, smooth(e / 34)) } }
export class Ground {
  constructor(world, routeBuf, demBuf) {
    this.world = world; this.dem = world.dem; this.H = new Int16Array(demBuf)
    const f = new Float32Array(routeBuf), n = this.n = world.stations
    this.ds = world.length / (n - 1); this.length = world.length
    const take = k => Float32Array.from({ length: n }, (_, i) => f[i * 6 + k])
    this.X = take(0); this.Y = take(1); this.Z = take(2); this.W = take(3); this.S = take(4); this.K = take(5)
    // side roads: flat arrays, seg[i] = 1 when point i connects to i+1
    const sx = [], sy = [], sz = [], sw = [], sg = [], sd = []
    for (const r of world.side) r.p.forEach((p, i) => { sx.push(p[0]); sy.push(p[1]); sz.push(p[2]); sw.push(r.w); sd.push(r.d); sg.push(i < r.p.length - 1 ? 1 : 0) })
    Object.assign(this, { sx, sy, sz, sw, sg, sd })
    this.mainCells = new Map(); this.sideCells = new Map()
    const put = (m, x, z, i) => { const k = key(Math.floor(x / CELL), Math.floor(z / CELL)); const a = m.get(k); a ? a.push(i) : m.set(k, [i]) }
    for (let i = 0; i < n; i++) put(this.mainCells, this.X[i], this.Z[i], i)
    for (let i = 0; i < sx.length; i++) put(this.sideCells, sx[i], sz[i], i)
  }
  demAt(x, z) { // bicubic B-spline: smooth slopes from the 24 m grid
    const d = this.dem, gx = clamp((x - d.x0) / 24, 1, d.nx - 3), gz = clamp((z - d.z0) / 24, 1, d.nz - 3)
    const i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j
    const b = t => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6]
    const bu = b(u), bv = b(v); let s = 0
    for (let q = 0; q < 4; q++) { const o = (j + q - 1) * d.nx + i - 1; s += bv[q] * (bu[0] * this.H[o] + bu[1] * this.H[o + 1] + bu[2] * this.H[o + 2] + bu[3] * this.H[o + 3]) }
    return s / 10
  }
  natural(x, z) { const h = this.demAt(x, z); return h < 0.5 ? h - 1.5 : POND.dig(x, z, h + (noise(x / 9, z / 9) - .5) * .7 + (noise(x / 31, z / 31) - .5) * 1.6) }
  // Nearest road. e = distance outside the pavement edge (negative = on it).
  probe(x, z) {
    const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL)
    let e = 1e9, y = 0, main = false, s = -1, dirt = 0, me = 1e9, ms = -1, my = 0, sumW = 0, sumY = 0
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const k = key(ci + a, cj + b), M = this.mainCells.get(k), D = this.sideCells.get(k)
      if (M) for (const i of M) {
        const dx = x - this.X[i], dz = z - this.Z[i], q = dx * dx + dz * dz; if (q > REACH * REACH) continue
        const w = 1 / (q + 1) ** 2; sumW += w; sumY += w * this.Y[i]
        const d = Math.sqrt(q) - this.W[i]; if (d < me) { me = d; ms = i }
      }
      if (D) for (const i of D) {
        const dx = x - this.sx[i], dz = z - this.sz[i], q = dx * dx + dz * dz; if (q > REACH * REACH) continue
        const w = 1 / (q + 1) ** 2; sumW += w; sumY += w * this.sy[i]
        if (Math.sqrt(q) - this.sw[i] > e + 3) continue
        for (const j of [i - 1, i]) if (j >= 0 && this.sg[j]) {
          const ax = this.sx[j], az = this.sz[j], ux = this.sx[j + 1] - ax, uz = this.sz[j + 1] - az
          const t = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz + 1e-9), 0, 1)
          const d = Math.hypot(x - ax - ux * t, z - az - uz * t) - this.sw[j]
          if (d < e) { e = d; y = lerp(this.sy[j], this.sy[j + 1], t); dirt = this.sd[j] }
        }
      }
    }
    if (ms >= 0) { // exact projection on the main road
      let bd = 1e9, bs = ms
      for (const j of [ms - 1, ms]) if (j >= 0 && j < this.n - 1) {
        const ux = this.X[j + 1] - this.X[j], uz = this.Z[j + 1] - this.Z[j]
        const t = clamp(((x - this.X[j]) * ux + (z - this.Z[j]) * uz) / (ux * ux + uz * uz), 0, 1)
        const d = Math.hypot(x - this.X[j] - ux * t, z - this.Z[j] - uz * t); if (d < bd) { bd = d; bs = j + t }
      }
      me = bd - this.W[ms]; ms = bs; const j = Math.min(Math.floor(bs), this.n - 2); my = lerp(this.Y[j], this.Y[j + 1], bs - j)
      if (e < 1e8) y = lerp(my, y, smooth((me - 1.5) / 9)) // side roads meet the main road level
      if (me <= Math.max(e, 0) || me < 0) { e = me; y = my; main = true; s = ms; dirt = 0 }
    }
    return { e, y, main, s, dirt, me, ms, blend: sumW ? sumY / sumW : 0 }
  }
  height(x, z, p = this.probe(x, z), drop = .1) { // terrain, carved to meet the roads
    if (p.e < MARGIN) return p.y - drop
    const h = this.natural(x, z); if (p.e > REACH - 7) return h
    const yr = lerp(p.y, p.blend, smooth((p.e - MARGIN) / 6)) - drop
    return lerp(yr, h, smooth((p.e - MARGIN) / clamp(Math.abs(h - yr) * 1.3 + 6, 8, REACH - 7 - MARGIN)))
  }
  surface(x, z) { // what tyres touch
    const p = this.probe(x, z)
    if (p.e <= 0) return { y: p.main ? p.y : p.y - .03, kind: p.main ? 'road' : p.dirt ? 'dirt' : 'side', p }
    const h = this.height(x, z, p)
    return { y: p.e < 1 ? lerp(p.y, h, p.e) : h, kind: p.e < 1.2 ? 'shoulder' : 'dirt', p }
  }
  // How long a metre of centre line really is at offset o (right positive): shorter inside a bend, longer outside
  stretch(s, o) { const q = clamp(Math.round(s / this.ds), 0, this.n - 1); return clamp(1 - this.K[q] * o, .35, 2) }
  gap(a, b, o) { const n = Math.max(1, Math.ceil(Math.abs(b - a) / 2)); let d = 0; for (let i = 0; i < n; i++) d += this.stretch(a + (b - a) * (i + .5) / n, o); return d / n * Math.abs(b - a) }
  at(s) { // s in metres along the route
    const q = clamp(s / this.ds, 0, this.n - 1.001), i = Math.floor(q), t = q - i, a = Math.max(i - 1, 0), b = Math.min(i + 2, this.n - 1)
    let tx = lerp(this.X[i + 1] - this.X[a], this.X[b] - this.X[i], t), tz = lerp(this.Z[i + 1] - this.Z[a], this.Z[b] - this.Z[i], t)
    const l = Math.hypot(tx, tz) || 1
    return { x: lerp(this.X[i], this.X[i + 1], t), y: lerp(this.Y[i], this.Y[i + 1], t), z: lerp(this.Z[i], this.Z[i + 1], t), tx: tx / l, tz: tz / l, w: this.W[i], k: lerp(this.K[i], this.K[i + 1], t), grade: (this.Y[i + 1] - this.Y[i]) / this.ds }
  }
}
export async function loadGround(get) {
  const [w, r, d] = await Promise.all([get('data/world.json', 'json'), get('data/route.bin', 'bin'), get('data/dem.bin', 'bin')])
  return new Ground(w, r, d)
}
