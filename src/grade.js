// Colour grading. Each look is a LUT: a 32 x 32 x 32 table that says which colour every finished colour turns into. The graphics chip reads it once per pixel, whatever the look does.
// The table is applied as the last step of the final picture, so it costs no extra pass. The original colours are look 0, which skips the table.
import * as THREE from 'three'
import { clamp, lerp } from './ground.js'
const N = 32, S = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x) }, lum = c => c[0] * .3 + c[1] * .59 + c[2] * .11
const sat = (c, k) => { const l = lum(c); return c.map(v => l + (v - l) * k) }, tint = (c, dark, light, k) => { const l = clamp(lum(c), 0, 1); return c.map((v, i) => v + (lerp(dark[i], light[i], l) - .5) * k) }
const curve = (c, k) => c.map(v => { v = clamp(v, 0, 1); return lerp(v, v * v * (3 - 2 * v), k) }) // more contrast, black and white stay put
// colours go in and come out as the screen shows them, 0..1
export const LOOKS = [
  { name: 'Original colours' },
  { name: 'Warm sunset', f: c => { c = sat(curve(c, .3), 1.08); const l = lum(c); return tint([c[0] * 1.07 + .015, c[1] * .95, c[2] * lerp(.86, .7, S(.35, 1, l))], [.52, .44, .55], [.56, .49, .4], .28) } },
  { name: 'Cold night', f: c => { const l = lum(c), warm = S(.18, .5, c[0] - c[2]) * S(.45, .8, c[0]); let n = sat(c, .38).map(v => Math.pow(clamp(v, 0, 1), 1.3) * .67); n = [n[0] * .66 + .012, n[1] * .86 + .022, n[2] * 1.22 + .05]; return n.map((v, i) => lerp(v, c[i] * [.95, .8, .62][i], warm * .42)) } }, // lamps and flames keep their own colour
  { name: 'Faded 90s film', f: c => { c = sat(curve(c, .2), .64).map(v => .115 + v * .79); return tint(c, [.43, .52, .55], [.57, .52, .4], .27) } }
]
function table(f) {
  const d = new Uint8Array(N * N * N * 4); let i = 0; for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) { for (const v of f([r / (N - 1), g / (N - 1), b / (N - 1)])) d[i++] = Math.round(clamp(v, 0, 1) * 255); d[i++] = 255 }
  const t = new THREE.Data3DTexture(d, N, N, N); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t
}
const none = table(c => c)
export const grade = { look: 0, u: { tLut: { value: none }, uLut: { value: 0 } },
  set(n) { const L = LOOKS[n]; this.look = n; this.u.uLut.value = L.f ? 1 : 0; this.u.tLut.value = L.f ? L.t ??= table(L.f) : none; return L.name },
  pick(n) { return this.set(this.look === n ? 0 : n) } } // the same key again brings the original colours back
export const GRADE = `uniform sampler3D tLut; uniform float uLut; vec3 grade(vec3 c) { return uLut > 0. ? textureLod(tLut, clamp(c, 0., 1.) * ${((N - 1) / N).toFixed(6)} + ${(.5 / N).toFixed(6)}, 0.).rgb : c; }`
