// Real grass blades around the rider: a carpet of tufts that wraps round as you move, so only new edges are worked out.
import * as THREE from 'three'
import { dull, pbr } from './pbr.js'
import { rng, hash2, noise, smooth, lerp, POND } from './ground.js'
function tuft(seed) { // eight curved blades, height 1, growing out of a small patch
  const r = rng(seed), P = [], T = []
  for (let b = 0; b < 8; b++) { const a = r() * 6.28, q = .36 * Math.sqrt(r()), x = Math.cos(a) * q, z = Math.sin(a) * q, d = r() * 6.28, lean = .15 + r() * .5, h = .6 + r() * .4, f = r() * 3.14, wx = Math.cos(f) * .017, wz = Math.sin(f) * .017
    const at = (t, s) => { P.push(x, h * t * (1 - lean * .25 * t), z); T.push(wx * s * (1 - t * .55), wz * s * (1 - t * .55), Math.cos(d) * lean * t * t, Math.sin(d) * lean * t * t) }
    at(0, -1); at(0, 1); at(.55, 1); at(0, -1); at(.55, 1); at(.55, -1); at(.55, -1); at(.55, 1); at(1, 0) }
  return [P, T]
}
const at = { y: 0, e: 0, town: false, up: 1 }
export class Grass {
  constructor(world, high) {
    this.w = world; this.step = high ? .56 : .72; const N = this.n = high ? 112 : 64; this.R = N * this.step / 2 - 1
    const g = this.geo = new THREE.InstancedBufferGeometry(), [P, T] = tuft(5); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('blade', new THREE.Float32BufferAttribute(T, 4))
    this.A = new Float32Array(N * N * 4); this.B = new Float32Array(N * N * 4) // every tuft; the two attributes hold only those in view
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(N * N * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(N * N * 4), 4); for (const q of [this.a, this.b]) q.setUsage(THREE.DynamicDrawUsage); g.setAttribute('spot', this.a); g.setAttribute('tone', this.b); g.instanceCount = 0
    this.cell = new Int32Array(N * N * 2).fill(1e9); this.time = { value: 0 }; this.eye = { value: new THREE.Vector2() }
    const m = pbr(.9, { side: THREE.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, { uTime: this.time, uEye: this.eye, uR: { value: this.R } })
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 spot, tone, blade; varying vec3 vTone; uniform float uTime, uR; uniform vec2 uEye;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);').replace('#include <begin_vertex>', `
        float away = distance(spot.xz, uEye), tall = spot.w * (1. - smoothstep(uR * .62, uR, away)), cs = cos(tone.w), sn = sin(tone.w); mat2 yaw = mat2(cs, sn, -sn, cs);
        float gust = sin(uTime * 1.6 + spot.x * .31 + spot.z * .23) * .6 + sin(uTime * 3.7 + spot.x * 1.3) * .25; vec2 bent = position.xz + blade.xy * (1. + away * .075) * step(.0001, tall) + blade.zw * tall;
        vec3 transformed = vec3(spot.x, spot.y - .03, spot.z); transformed.xz += yaw * bent + vec2(.8, .5) * gust * .16 * tall * position.y * position.y; transformed.y += position.y * tall; vTone = tone.rgb * mix(.5, 1.6, position.y);`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTone;').replace('#include <color_fragment>', 'diffuseColor.rgb *= vTone;').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;') }
    dull(m, .15); this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.onBeforeRender = () => { this.time.value = performance.now() / 1000 % 3600 }; world.scene.add(this.mesh)
  }
  update(x, z) {
    this.eye.value.set(x, z); const { n, step } = this, ci = Math.floor(x / step) - n / 2, cj = Math.floor(z / step) - n / 2; if (ci !== this.ci || cj !== this.cj || this.wait) this.fill(ci, cj); this.show(x, z)
  }
  show(x, z) { // hand the graphics card the tufts in front of the camera
    const { A, B, R, a, b } = this, e = this.w.camera.matrixWorld.elements, ex = e[12], ez = e[14], l = Math.hypot(e[8], e[10]), fx = -e[8] / l, fz = -e[10] / l, all = l < .5; let k = 0
    for (let i = 0; i < A.length; i += 4) { if (!A[i + 3]) continue; const dx = A[i] - ex, dz = A[i + 2] - ez, qx = A[i] - x, qz = A[i + 2] - z; if (qx * qx + qz * qz > R * R) continue; if (!all) { const f = dx * fx + dz * fz + 4; if (f < 0 || f * f < .2 * (dx * dx + dz * dz)) continue }
      for (let q = 0; q < 4; q++) { a.array[k + q] = A[i + q]; b.array[k + q] = B[i + q] } k += 4 }
    this.geo.instanceCount = k / 4; for (const q of [a, b]) { q.clearUpdateRanges(); q.addUpdateRange(0, k); q.needsUpdate = true }
  }
  fill(ci, cj) {
    const { n, step, w, A, B } = this
    this.ci = ci; this.cj = cj; this.wait = 0; const mod = v => ((v % n) + n) % n
    for (let j = cj; j < cj + n; j++) for (let i = ci; i < ci + n; i++) { const k = mod(j) * n + mod(i); if (this.cell[k * 2] === i && this.cell[k * 2 + 1] === j) continue
      const q = hash2(i + 31, j + 17), px = (i + hash2(i, j)) * step, pz = (j + hash2(j + 77, i)) * step; A[k * 4 + 3] = 0; if (!w.surface(px, pz, at)) { this.wait = 1; this.cell[k * 2] = 1e9; continue }
      this.cell[k * 2] = i; this.cell[k * 2 + 1] = j; const { e, y } = at; if (e < 1.3 || y < .8 || q > smooth((e - 1) / 2.4) * (.5 + noise(px / 7, pz / 7) * 1.1) * (at.town ? .55 : 1) || w.inBuilding(px, pz, .35) || POND.shore(px, pz) < .4 || at.up < .84 && hash2(i + 3, j + 5) > smooth((at.up - .74) * 10)) continue // hardly any on bare rock
      const wild = smooth((noise(px / 19 + 50, pz / 19) - .42) * 4) * smooth((e - 3) / 5), c = w.tint(px, pz, y, null, 1), soil = e < 9 ? .17 * (1 - smooth((e - 1) / 6)) : 0, v = .85 + hash2(i, j + 9) * .35, dry = hash2(i + 5, j) < .16 ? .3 : 0
      A[k * 4] = px; A[k * 4 + 1] = y; A[k * 4 + 2] = pz; A[k * 4 + 3] = (.2 + .22 * hash2(j, i) + .55 * wild) * (.5 + .4 * smooth((e - 1) / 3))
      B[k * 4] = lerp(c.r, .22, soil) * v * (1 + dry); B[k * 4 + 1] = lerp(c.g, .18, soil) * v; B[k * 4 + 2] = lerp(c.b, .11, soil) * v * (1 - dry * .4); B[k * 4 + 3] = q * 40 }
  }
  dispose() { this.w.scene.remove(this.mesh); this.geo.dispose(); this.mesh.material.dispose() }
}
