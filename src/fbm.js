// Layered procedural noise (fBm) for the ground, worked out once at load and kept in one small seamless texture.
// Reading it is far cheaper for a phone than working out noise for every pixel. No rendering code, so it also runs in Node.
import { rng } from './ground.js'
// size x size x 4 bytes, each -1..1 stored as 0..255: slope along u, slope along v, brightness, colour
export function fbmPixels(size = 256, { cells = 8, octaves = 4, seed = 7 } = {}) {
  const r = rng(seed), N = size * size
  const field = () => { // gradient noise that wraps round; every octave twice as fine and half as strong
    const h = new Float32Array(N); let n = cells, amp = 1
    for (let o = 0; o < octaves; o++, n *= 2, amp /= 2) {
      const gx = new Float32Array(n * n), gy = new Float32Array(n * n); for (let i = 0; i < n * n; i++) { const a = r() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a) }
      for (let y = 0; y < size; y++) { const v = y / size * n, j = v | 0, b = v - j, j1 = (j + 1) % n, sb = b * b * b * (b * (b * 6 - 15) + 10)
        for (let x = 0; x < size; x++) { const u = x / size * n, i = u | 0, a = u - i, i1 = (i + 1) % n, sa = a * a * a * (a * (a * 6 - 15) + 10), k = (i, j, a, b) => gx[j * n + i] * a + gy[j * n + i] * b
          const p = k(i, j, a, b), q = k(i1, j, a - 1, b), s = k(i, j1, a, b - 1), t = k(i1, j1, a - 1, b - 1); h[y * size + x] += amp * (p + (q - p) * sa + (s + (t - s) * sa - p - (q - p) * sa) * sb) } } }
    return h
  }
  const even = f => { let m = 0, d = 0; for (const v of f) m += v / N; for (const v of f) d += (v - m) ** 2 / N; const k = 1 / (2.5 * Math.sqrt(d)); return f.map(v => Math.max(-1, Math.min(1, (v - m) * k))) } // average 0, so the ground keeps its overall colour
  const H = field(), su = new Float32Array(N), sv = new Float32Array(N); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { su[y * size + x] = H[y * size + (x + 1) % size] - H[y * size + (x + size - 1) % size]; sv[y * size + x] = H[(y + 1) % size * size + x] - H[(y + size - 1) % size * size + x] }
  const out = new Uint8Array(N * 4); [su, sv, field(), field()].map(even).forEach((f, c) => { for (let i = 0; i < N; i++) out[i * 4 + c] = Math.round(127.5 + 127.5 * f[i]) }); return out
}
// The same texture read at three sizes, each turned to its own angle, so the repeats never line up: patches of about 1.4, 9 and 60 m.
// The larger two also push the smallest one about by a few metres, or its own repeat (every 11 m) would show from above
export const FBM = { sizes: [11.4, 74.6, 482], turns: [.5, 1.7, 2.6] }
export const FBM_HEAD = `uniform sampler2D tFbm; vec2 fSlope;
vec4 fbmAt(vec2 p, float size, float c, float s) { mat2 m = mat2(c, s, -s, c); vec4 t = texture2D(tFbm, m * p / size) * 2. - 1.; t.xy = t.xy * m; return t; }`
const read = (i, p = 'vW') => `fbmAt(${p}, ${FBM.sizes[i].toFixed(1)}, ${Math.cos(FBM.turns[i]).toFixed(5)}, ${Math.sin(FBM.turns[i]).toFixed(5)})`
// near: all three sizes. Far away the smallest one would average out to nothing, so it is left out
export const fbmRead = near => `vec4 fL = ${read(2)}, fM = ${read(1)}${near ? `, fS = ${read(0, 'vW + fL.zw * 4. + fM.zw * .7')}` : ''}; fSlope = fL.xy * .10 + fM.xy * .16${near ? ' + fS.xy * .30' : ''};`
export const fbmTint = near => `{ float bright = 1. + fL.z * .24 + fM.z * .22${near ? ' + fS.z * .20' : ''}, dry = fL.w * .55 + fM.w * .45${near ? ' + fS.w * .30' : ''}; diffuseColor.rgb *= bright * (1. + dry * vec3(.22, .03, .0) - abs(dry) * vec3(.0, .0, .14)); }`
export const FBM_BUMP = 'normal = normalize(normal - (viewMatrix * vec4(fSlope.x, 0., fSlope.y, 0.)).xyz);'
