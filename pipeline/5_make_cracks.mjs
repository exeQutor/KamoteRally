// Makes assets/made/cracks.png: relief for painted and concrete walls (cracks, chipped plaster, faint trowel waves) as a normal map that repeats without a seam.
// node pipeline/5_make_cracks.mjs
import { writeFileSync, mkdirSync } from 'node:fs'; import path from 'node:path'; import { deflateSync, crc32 } from 'node:zlib'
const N = 512, mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1442695041); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296 }
const noise = (u, v, n, s) => { const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), a = step(0, 1, x - i), b = step(0, 1, y - j), h = (p, q) => hash((p % n + n) % n, (q % n + n) % n, s); return mix(mix(h(i, j), h(i + 1, j), a), mix(h(i, j + 1), h(i + 1, j + 1), a), b) }
// nearest cell of an uneven grid: its middle, and the distance to its border in pixels
function cell(X, Y, n, s) {
  const I = Math.floor(X), J = Math.floor(Y), P = []; let d1 = 99, ax = 0, ay = 0, edge = 99
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = ((I + i) % n + n) % n, b = ((J + j) % n + n) % n, x = I + i + hash(a, b, s) - X, y = J + j + hash(a, b, s + 1) - Y, d = x * x + y * y; P.push(x, y); if (d < d1) { d1 = d; ax = x; ay = y } }
  for (let k = 0; k < 18; k += 2) { const dx = P[k] - ax, dy = P[k + 1] - ay, l = Math.hypot(dx, dy); if (l > 1e-4) edge = Math.min(edge, ((ax + P[k]) * dx + (ay + P[k + 1]) * dy) / 2 / l) }
  return [(X + ax) / n, (Y + ay) / n, edge * N / n]
}
const H = new Float32Array(N * N)
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const u = x / N, v = y / N, wx = (noise(u, v, 9, 1) - .5) * .07 + (noise(u, v, 44, 2) - .5) * .02, wy = (noise(u, v, 9, 3) - .5) * .07 + (noise(u, v, 44, 4) - .5) * .02
  const edge = cell((u + wx) * 4, (v + wy) * 4, 4, 5)[2], on = step(.5, .66, noise(u, v, 5, 7)), crack = on * Math.max(0, 1 - edge / (1.1 + 1.3 * on))
  // plaster breaks off in shards: whole small cells go, so the edges are angular
  const [cu, cv] = cell((u + wx * .22) * 34, (v + wy * .22) * 34, 34, 20), gone = noise(cu, cv, 6, 8) * .7 + noise(cu, cv, 17, 9) * .3 + .1 * on * Math.exp(-edge / 9), chip = gone > .725 ? 1 : 0
  H[y * N + x] = noise(u, v, 6, 11) * 2.4 + noise(u, v, 19, 12) * .7 + noise(u, v, 90, 13) * .14 - crack * 2.6 * (1 - chip * .6) - chip * (2 - noise(u, v, 60, 14) * .9 - noise(u, v, 128, 15) * .5)
}
const at = (x, y) => H[(y + N) % N * N + (x + N) % N], soft = (x, y) => at(x, y) * .5 + (at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1)) * .125, raw = Buffer.alloc(N * (N * 3 + 1))
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = (soft(x - 1, y) - soft(x + 1, y)) / 2, b = (soft(x, y - 1) - soft(x, y + 1)) / 2, l = Math.hypot(a, b, 1) / 127.5, k = (N - 1 - y) * (N * 3 + 1) + 1 + x * 3; raw[k] = Math.round(a / l + 127.5); raw[k + 1] = Math.round(b / l + 127.5); raw[k + 2] = Math.round(1 / l + 127.5) }
const part = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc32(b), b.length + 4); return o }, head = Buffer.alloc(13); head.writeUInt32BE(N); head.writeUInt32BE(N, 4); head[8] = 8; head[9] = 2
const out = path.join(import.meta.dirname, '../assets/made'); mkdirSync(out, { recursive: true }); writeFileSync(path.join(out, 'cracks.png'), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(raw, { level: 9 })), part('IEND', Buffer.alloc(0))]))
