// Sun rays: light that comes through the gaps between leaves and over the ridges, spreading away from the sun across the picture.
// Made from the picture's own depth at a quarter of its size: where the sky shows around the sun is light, everything in front of it is dark, and that is smeared outwards from the sun.
// Nothing at all is drawn while the sun is well out of view. Rays are weak over whatever is close, so traffic, people and animals stay easy to see.
import * as THREE from 'three'
export const rays = { amount: .5, reach: .92, near: .4, edge: .45 } // strength; how far they spread towards the edge of the picture (0..1); share that is left over things right in front; how far outside the picture the sun may be (in picture heights)
const VERT = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }'
const MASK = `varying vec2 vUv; uniform highp sampler2D tDepth; uniform vec2 uFull, uAt; uniform float uAspect;
  float sky(vec2 o) { return step(.99999, texelFetch(tDepth, clamp(ivec2(vUv * uFull + o), ivec2(0), ivec2(uFull) - 1), 0).x); }
  void main() { vec2 d = (vUv - uAt) * vec2(uAspect, 1.); float r = dot(d, d), glow = .92 * exp(-r * 90.) + .08 * exp(-r * 9.); if (glow < .005) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
    gl_FragColor = vec4(glow * .25 * (sky(vec2(-1.)) + sky(vec2(1.)) + sky(vec2(-1., 1.)) + sky(vec2(1., -1.))), glow, 0., 1.); }` // how much light really comes through, and how much would without anything in the way
// eight steps towards the sun; done twice, the second time in the gaps of the first, it equals sixty-four
const SMEAR = `varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uAt; uniform float uStep, uFade;
  void main() { vec2 s = (uAt - vUv) * uStep, p = vUv; vec2 a = vec2(0.); float w = 1., n = 0.; for (int i = 0; i < 8; i++) { vec2 e = smoothstep(vec2(-.02), vec2(.02), p) * smoothstep(vec2(1.02), vec2(.98), p); a += textureLod(tIn, p, 0.).rg * w * e.x * e.y; n += w; w *= uFade; p += s; } gl_FragColor = vec4(a / n, 0., 1.); }`
// a ray is a direction that lets through more light than the directions beside it; open sky only gives a faint glow
const PICK = `varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uAt; uniform float uAspect;
  float open(vec2 d, float c, float s) { vec2 t = textureLod(tIn, uAt + vec2(d.x * c - d.y * s, d.x * s + d.y * c) / vec2(uAspect, 1.), 0.).rg; return t.r / max(t.g, 1e-4); }
  void main() { vec2 d = (vUv - uAt) * vec2(uAspect, 1.); float r = length(d); d *= min(1., .36 / max(r, 1e-4)); float q = open(d, 1., 0.), beside = .25 * (open(d, .9950, .0998) + open(d, .9950, -.0998) + open(d, .9689, .2474) + open(d, .9689, -.2474));
    gl_FragColor = vec4(vec3((.07 * q + 1.9 * max(q - beside * .95, 0.)) * exp(-r * 1.1) * smoothstep(.0, .12, r)), 1.); }`
export const RAYS = 'uniform sampler2D tRays; uniform float uRays;'
export const RAYS_MIX = `
    if (uRays > 0.) { float far = step(uClip.y * .98, z), k = textureLod(tRays, vUv, 0.).r; k = k * uRays / (1. + k * uRays) * mix(mix(${rays.near.toFixed(2)}, 1., smoothstep(6., 40., z)), .35, far); c.rgb = 1. - (1. - c.rgb) * (1. - min(k, .27) * vec3(1., .84, .58)); }`
export class Rays {
  constructor(run, u, renderer) {
    const type = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType
    const t = () => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, generateMipmaps: false, type }); this.run = run; this.a = t(); this.b = t(); this.w = 0; this.at = new THREE.Vector2(); this.v = new THREE.Vector3()
    const m = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms: { uAt: { value: this.at }, ...uniforms }, depthTest: false, depthWrite: false, toneMapped: false })
    this.mask = m(MASK, { tDepth: u.tDepth, uFull: u.uFull, uAspect: { value: 1 } }); this.smear = m(SMEAR, { tIn: { value: null }, uStep: { value: 0 }, uFade: { value: 1 } }); this.pick = m(PICK, { tIn: { value: null }, uAspect: this.mask.uniforms.uAspect }); this.u = { tRays: { value: this.b.texture }, uRays: { value: 0 } }
  }
  // 1 with the sun in the picture, easing to 0 as it moves out of it
  seen(camera, dir) {
    const v = this.v.copy(dir).transformDirection(camera.matrixWorldInverse); if (v.z > -.2) return 0; const t = Math.tan(camera.fov * Math.PI / 360), x = v.x / -v.z / t / camera.aspect, y = v.y / -v.z / t; this.at.set(x * .5 + .5, y * .5 + .5)
    const out = Math.hypot(Math.max(0, Math.abs(x) - 1) * camera.aspect, Math.max(0, Math.abs(y) - 1)) / 2, k = Math.max(0, 1 - out / rays.edge); return k * k * (3 - 2 * k)
  }
  draw(camera, dir, w, h) {
    const k = rays.amount > 0 && dir ? this.seen(camera, dir) : 0; this.u.uRays.value = k * rays.amount * 6; if (k <= 0) return; if (this.w !== w * 1e5 + h) { this.w = w * 1e5 + h; for (const t of [this.a, this.b]) t.setSize(Math.ceil(w / 4), Math.ceil(h / 4)) }
    this.mask.uniforms.uAspect.value = camera.aspect; this.run(this.mask, this.a); const s = this.smear.uniforms
    s.tIn.value = this.a.texture; s.uStep.value = rays.reach / 64; s.uFade.value = .985; this.run(this.smear, this.b); s.tIn.value = this.b.texture; s.uStep.value = rays.reach / 8; s.uFade.value = .94; this.run(this.smear, this.a); this.pick.uniforms.tIn.value = this.a.texture; this.run(this.pick, this.b)
  }
}
