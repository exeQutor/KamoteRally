// Things that give off light: neon shop signs and the flame from the exhaust. Their colours go well above 1, and a bloom spreads that light around them.
// A white wall in the sun is brighter than 1 as well, so a threshold on the whole picture could not tell the two apart. Only what is in `lamps` is drawn into the bloom's own picture, so nothing else can ever glow.
import * as THREE from 'three'
import { pbr } from './pbr.js'
import { canvasTex } from './textures.js'
export const lamps = new THREE.Scene(); lamps.matrixWorldAutoUpdate = true
export const glare = { neon: 5, flame: 4.5, threshold: 1, amount: .5, reach: 170 }
export const depth = { tDepth: { value: null }, uFull: { value: new THREE.Vector2() }, uClip: { value: new THREE.Vector2() }, uStep: { value: 2 } }
// in the bloom's picture there is no scene to hide behind, so each pixel looks up how far the real picture is there
export const HIDE = `uniform highp sampler2D tDepth; uniform vec2 uFull, uClip; uniform float uStep;
  float seen() { float d = texelFetch(tDepth, clamp(ivec2(gl_FragCoord.xy * uStep), ivec2(0), ivec2(uFull) - 1), 0).x, z = 1. / gl_FragCoord.w; if (z > uClip.x * uClip.y / (uClip.y - d * (uClip.y - uClip.x)) * 1.01 + .15) discard; return exp(-z * .004) * smoothstep(${glare.reach.toFixed(1)}, ${(glare.reach * .7).toFixed(1)}, z); }`

// ---- neon signs: number in the list of shops -> colour of the letters, colour of the frame
export const NEON = new Map([[1, ['#ffb01c', '#ff2a3c']], [3, ['#ff3320', '#ffc21c']], [7, ['#28a0ff', '#ff2a4a']], [11, ['#ff2a6a', '#28e0ff']], [13, ['#38ff6a', '#ffe02a']], [14, ['#c03cff', '#28d0ff']]])
export function neonSigns(shops) {
  const keys = [...NEON.keys()], n = keys.length
  const tube = (g, c, w, f) => { g.lineJoin = g.lineCap = 'round'; g.strokeStyle = c; g.lineWidth = w; f() }
  const map = canvasTex(1024, n * 256, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 1024, n * 256); keys.forEach((k, i) => { const [a, b] = NEON.get(k), y = i * 256, t = shops[k][0]; let s = 150; g.textAlign = 'center'; g.textBaseline = 'middle'; do g.font = `700 ${s}px Arial,sans-serif`; while (g.measureText(t).width > 850 && (s -= 4) > 20)
    tube(g, b, 11, () => { g.beginPath(); g.roundRect(30, y + 26, 964, 204, 42); g.stroke() }); tube(g, a, 11, () => g.strokeText(t, 512, y + 136)) }) }, { repeat: false })
  const board = pbr(.35, { color: '#16181d', emissive: '#fff', emissiveMap: map, emissiveIntensity: glare.neon })
  const light = new THREE.ShaderMaterial({ uniforms: { ...depth, map: { value: map }, uPower: { value: glare.neon } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `${HIDE} uniform sampler2D map; uniform float uPower; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(map, vUv).rgb * uPower * seen(), 1.); }`, polygonOffset: true, polygonOffsetFactor: -1 })
  return { board, light, uv: k => { const i = keys.indexOf(k), y1 = 1 - i / n, y0 = 1 - (i + 1) / n; return [0, y0, 1, y0, 1, y1, 0, y1] } }
}

// ---- the exhaust: a few quick pops after letting go of the throttle at high revs. Looks only.
export class Flame {
  constructor(at) { // at: the end of the silencer, in the bike's own space
    const g = new THREE.LatheGeometry([[.012, 0], [.034, .05], [.042, .12], [.03, .24], [.012, .36], [0, .44]].map(p => new THREE.Vector2(...p)), 10); g.rotateX(-Math.PI / 2) // points backwards
    this.u = { uPower: { value: 0 }, uTime: { value: 0 } }; this.t = 9; this.rest = 0; this.hot = 0
    const make = low => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...this.u, ...low ? depth : {} }, vertexShader: 'uniform float uTime; varying float vZ; varying vec3 vN, vP; void main() { vZ = -position.z / .44; vec3 p = position; p.xy += vZ * .02 * vec2(sin(uTime * 90. + vZ * 9.), cos(uTime * 71. + vZ * 7.)); vec4 m = modelViewMatrix * vec4(p, 1.); vP = -m.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * m; }',
      fragmentShader: `${low ? HIDE : ''} uniform float uPower; varying float vZ; varying vec3 vN, vP; void main() { float mid = abs(dot(normalize(vN), normalize(vP))); vec3 c = mix(vec3(.25, .45, 1.), vec3(1., .42, .08), smoothstep(.02, .3, vZ)); c = mix(c, vec3(1., .16, .03), smoothstep(.5, 1., vZ)); gl_FragColor = vec4(c * uPower * mid * (1. - vZ * vZ)${low ? ' * seen()' : ''}, 1.);\n${low ? '' : '#include <tonemapping_fragment>\n#include <colorspace_fragment>'} }` })
    this.mesh = new THREE.Mesh(g, make(false)); this.mesh.position.set(...at); this.mesh.visible = false; this.mesh.frustumCulled = false
    this.twin = new THREE.Mesh(g, make(true)); this.twin.matrixAutoUpdate = this.twin.matrixWorldAutoUpdate = false; this.twin.frustumCulled = false; this.twin.userData.of = this.mesh; lamps.add(this.twin)
  }
  pop() { this.t = 0; this.rest = 1.2 }
  update(dt, bike) {
    this.rest -= dt; this.t += dt; if (bike.throttle > .5 && bike.rpm > 4300) this.hot = .45; else this.hot -= dt
    if (this.hot > 0 && bike.throttle < .12 && this.rest <= 0 && !bike.crash) { this.hot = 0; this.pop() }
    const t = this.t, on = t < .42 ? Math.max(...[0, .13, .27].map((s, i) => t < s ? 0 : Math.exp(-(t - s) * 26) * [1, .75, .9][i])) : 0; this.mesh.visible = on > .06; this.u.uTime.value = t; this.u.uPower.value = glare.flame * on; this.mesh.scale.set(.8 + on * .4, .8 + on * .4, .5 + on * .8)
  }
}

// ---- bloom: the lamps' picture, what is above the threshold, blurred at two sizes
const VERT = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }'
const DOWN = `uniform sampler2D tIn; uniform vec2 uTexel; uniform float uOver; varying vec2 vUv; vec3 g(vec2 o) { vec3 c = textureLod(tIn, vUv + o * uTexel, 0.).rgb; float m = max(c.r, max(c.g, c.b)); return c * max(m - uOver, 0.) / max(m, 1e-3); }
  void main() { gl_FragColor = vec4((g(vec2(-1.)) + g(vec2(1.)) + g(vec2(-1., 1.)) + g(vec2(1., -1.))) * .25, 1.); }`
const BLUR = `uniform sampler2D tIn; uniform vec2 uTexel; varying vec2 vUv; vec3 g(float o) { return textureLod(tIn, vUv + o * uTexel, 0.).rgb; }
  void main() { gl_FragColor = vec4(g(0.) * .227 + (g(1.385) + g(-1.385)) * .3162 + (g(3.231) + g(-3.231)) * .0703, 1.); }`
export const BLOOM = 'uniform sampler2D tNear, tWide; uniform float uBloom; vec3 bloom(vec3 c, vec2 uv) { return 1. - (1. - min(c, 1.)) * exp(-(textureLod(tNear, uv, 0.).rgb + textureLod(tWide, uv, 0.).rgb * 1.6) * uBloom); }'
export class Bloom {
  constructor(renderer, run) {
    this.r = renderer; this.run = run; this.w = 0; this.ok = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'); const t = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false })
    this.raw = t(); this.n = [t(), t()]; this.f = [t(), t()]; const m = s => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: s, uniforms: { tIn: { value: null }, uTexel: { value: new THREE.Vector2() }, uOver: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false }); this.down = m(DOWN); this.blur = m(BLUR)
    this.u = { tNear: { value: this.n[0].texture }, tWide: { value: this.f[0].texture }, uBloom: { value: 0 } }; this.black = new THREE.Color(0); this.was = new THREE.Color(); this.frustum = new THREE.Frustum(); this.m = new THREE.Matrix4()
  }
  any(camera) { // most of the road has nothing that glows: then all of this is skipped
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); let hit = false
    for (const o of lamps.children) { const of = o.userData.of; if (of) { o.matrixWorld.copy(of.matrixWorld); let v = of; o.visible = true; for (; v; v = v.parent) if (!v.visible) o.visible = false; hit ||= o.visible } else if (o.visible) { o.updateMatrixWorld(); hit ||= this.frustum.intersectsObject(o) } } return hit
  }
  pass(mat, from, to, x, y, over = 0) { const u = mat.uniforms; u.tIn.value = from.texture; u.uTexel.value.set(x / from.width, y / from.height); u.uOver.value = over; this.run(mat, to) }
  draw(camera, full, high, w, h) {
    this.u.uBloom.value = 0; if (!this.ok || !this.any(camera)) return; const k = high ? 2 : 4, key = w * 1e5 + h * 10 + k
    if (key !== this.w) { this.w = key; const size = (t, q) => t.setSize(Math.ceil(w / q), Math.ceil(h / q)); size(this.raw, k); this.n.forEach(t => size(t, k * 2)); this.f.forEach(t => size(t, k * 4)) }
    depth.tDepth.value = full.depthTexture; depth.uFull.value.set(w, h); depth.uClip.value.set(camera.near, camera.far); depth.uStep.value = k; this.u.uBloom.value = glare.amount
    const r = this.r, a = r.getClearAlpha(), au = r.shadowMap.autoUpdate; r.getClearColor(this.was); r.setClearColor(this.black, 1); r.shadowMap.autoUpdate = false; r.setRenderTarget(this.raw); r.render(lamps, camera); r.setClearColor(this.was, a); r.shadowMap.autoUpdate = au
    const { n, f, down, blur } = this; this.pass(down, this.raw, n[0], 1, 1, glare.threshold); this.pass(blur, n[0], n[1], 1, 0); this.pass(blur, n[1], n[0], 0, 1); this.pass(down, n[0], f[0], 1, 1); this.pass(blur, f[0], f[1], 1, 0); this.pass(blur, f[1], f[0], 0, 1)
  }
}
