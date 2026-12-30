// Soft shade where things meet: under vehicles, at the foot of walls. Ground truth ambient occlusion (GTAO) at half resolution.
// The scene is drawn once, into a texture; everything here works from that picture's own depth, so nothing has to be drawn twice.
import * as THREE from 'three'
import { FOG, FOG_MIX, LIT, fogUniforms } from './mist.js'
import { BLOOM, Bloom } from './glow.js'
import { Rays, RAYS, RAYS_MIX } from './rays.js'
import { grade, GRADE } from './grade.js'
const VERT = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }'
const HEAD = `varying vec2 vUv; uniform vec2 uTan, uClip; uniform vec4 uSize; const float NEAR = .3;
  vec2 pack(float z) { float v = clamp(log2(max(z, NEAR) / NEAR) / 10., 0., 1.) * 255.; return vec2(floor(v) / 255., fract(v)); }
  float unpack(vec2 p) { return NEAR * exp2((p.x * 255. + p.y) / 255. * 10.); }`
const DEPTH = 'uniform highp sampler2D tDepth; uniform vec2 uFull; float dist(ivec2 p) { float d = texelFetch(tDepth, clamp(p, ivec2(0), ivec2(uFull) - 1), 0).x; return uClip.x * uClip.y / (uClip.y - d * (uClip.y - uClip.x)); }'
const AO = `${HEAD} ${DEPTH} uniform float uRadius;
  const float PI = 3.14159265; vec3 at(vec2 uv) { ivec2 p = ivec2(floor(uv * uFull + .25)); float z = dist(p); uv = (vec2(p) + .5) / uFull; // a half-size sample falls between two pixels: always take the same one
    return vec3((uv * 2. - 1.) * uTan * z, -z); }
  float ang(float c) { return acos(clamp(c, -1., 1.)); }
  void main() {
    vec3 P = at(vUv); float z = -P.z, fade = 1. - smoothstep(FAR * .5, FAR, z); gl_FragColor = vec4(.5, pack(z), 1.); if (fade <= 0.) return;
    vec2 h = uSize.zw; vec3 l = P - at(vUv - vec2(h.x, 0.)), r = at(vUv + vec2(h.x, 0.)) - P, d = P - at(vUv - vec2(0., h.y)), u = at(vUv + vec2(0., h.y)) - P; // the direction the surface faces, from the nearer neighbour each way
    vec3 N = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u)), V = normalize(-P);
    float px = min(uRadius / (z * uTan.y) * .5 * uSize.y, 44.); if (px < 1.5) return; // radius in half-size pixels
    ivec2 q = ivec2(gl_FragCoord.xy) & 3; float n1 = (float((q.x * 4 + q.y * 7 + (q.x ^ q.y) * 5) & 15) + .5) / 16., n2 = (float((q.x * 9 + q.y * 2 + (q.x & q.y) * 3) & 15) + .5) / 16., vis = 0.;
    for (int i = 0; i < SLICES; i++) {
      float phi = (float(i) + n1) * PI / float(SLICES); vec2 o = vec2(cos(phi), sin(phi)); vec3 D = vec3(o, 0.), T = D - dot(D, V) * V, A = normalize(cross(T, V)), pN = N - A * dot(N, A); float len = max(length(pN), 1e-4);
      float cN = clamp(dot(pN, V) / len, 0., 1.), n = sign(dot(T, pN)) * acos(cN), b0 = cos(n + PI * .5), b1 = cos(n - PI * .5), h0 = b0, h1 = b1;
      for (int j = 0; j < STEPS; j++) {
        float s = (float(j) + n2) / float(STEPS); vec2 e = o * (s * s * px + 1.) * uSize.zw; vec3 a = at(vUv + e) - P, b = at(vUv - e) - P; float la = length(a), lb = length(b);
        h0 = max(h0, mix(b0, dot(a, V) / la, clamp((uRadius - la) / (uRadius * .7), 0., 1.))); h1 = max(h1, mix(b1, dot(b, V) / lb, clamp((uRadius - lb) / (uRadius * .7), 0., 1.))); // whatever is further off than the radius does not count, which is what keeps people free of halos
      }
      float a0 = -ang(h1), a1 = ang(h0); vis += len * .25 * ((cN + 2. * a0 * sin(n) - cos(2. * a0 - n)) + (cN + 2. * a1 * sin(n) - cos(2. * a1 - n)));
    }
    // single pixels can come out above 1: stored halved and only capped after the blur, or open ground turns grey
    gl_FragColor.r = mix(1., vis / float(SLICES), fade * smoothstep(1.5, 4., px)) * .5;
  }`
// evens out the grain along one axis, following slopes and stopping at edges
const BLUR = `${HEAD} uniform sampler2D tAO; uniform vec2 uAxis;
  void main() {
    vec4 c = textureLod(tAO, vUv, 0.); float z = unpack(c.yz), z1[5], a1[5], s = 0., w = 0.; if (z > FAR) { gl_FragColor = c; return; }
    for (int i = 0; i < 5; i++) { vec4 t = textureLod(tAO, vUv + uAxis * float(i - 2), 0.); a1[i] = t.r; z1[i] = unpack(t.yz); }
    float l = z - z1[1], r = z1[3] - z, g = abs(l) < abs(r) ? l : r;
    for (int i = 0; i < 5; i++) { float k = float(i - 2), e = abs(z1[i] - z - g * k), v = (i == 0 || i == 4 ? .5 : 1.) * exp(-e * 14. / (1. + z * .12)); s += a1[i] * v; w += v; }
    gl_FragColor = vec4(s / w, c.yz, 1.);
  }`
const MIX = `${HEAD} ${DEPTH} ${FOG} ${BLOOM} ${RAYS} ${GRADE} uniform sampler2D tColor, tAO, tLit; uniform float uShafts; uniform float uAmount;
  void main() {
    vec4 c = textureLod(tColor, vUv, 0.); float z = dist(ivec2(gl_FragCoord.xy));
    if (z < FAR && uAmount > 0.) {
      vec2 p = vUv * uSize.xy - .5, f = fract(p), b = (floor(p) + .5) * uSize.zw; float s = 0., w = 0.;
      for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1); vec4 t = textureLod(tAO, b + o * uSize.zw, 0.); vec2 m = mix(1. - f, f, o); float v = (m.x * m.y + .01) / (.02 + abs(unpack(t.yz) - z) / z); s += t.r * v; w += v; }
      float a = min(1., 2. * s / w), lum = dot(c.rgb, vec3(.3, .59, .11)); c.rgb *= 1. - (1. - a) * uAmount * (1. - .5 * smoothstep(.45, .95, lum)); // less of it where the sun shines straight on
    }${FOG_MIX}${RAYS_MIX}
    if (uBloom > 0.) c.rgb = sqrt(bloom(c.rgb * c.rgb, vUv));
    gl_FragColor = vec4(grade(c.rgb), 1.);
  }`
export class Shade {
  constructor(renderer, samples = 4) {
    this.r = renderer; this.amount = 1; this.radius = .9; this.w = this.h = 0; const T = THREE
    this.full = new T.WebGLRenderTarget(4, 4, { samples, depthTexture: new T.DepthTexture(4, 4, T.UnsignedIntType), generateMipmaps: false }); this.full.isXRRenderTarget = true; this.full.texture.colorSpace = T.SRGBColorSpace; this.full.texture.internalFormat = 'RGBA8' // three.js then finishes the colours exactly as it does for the screen
    const half = () => new T.WebGLRenderTarget(4, 4, { depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter }); this.a = half(); this.b = half()
    this.u = { uTan: { value: new T.Vector2() }, uClip: { value: new T.Vector2() }, uSize: { value: new T.Vector4() }, uFull: { value: new T.Vector2() }, tDepth: { value: this.full.depthTexture } }; this.fog = fogUniforms(); this.c = half(); this.d = half(); this.fog.tLit.value = this.c.texture; this.sun = null
    const pass = (fragmentShader, u = {}, defines = {}) => new T.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms: { ...this.u, ...u }, defines: { FAR: '70.', ...defines }, depthTest: false, depthWrite: false, toneMapped: false })
    this.bloom = new Bloom(renderer, (m, to) => this.run(m, to)); this.rays = new Rays((m, to) => this.run(m, to), this.u, renderer)
    this.ao = pass(AO, { uRadius: { value: this.radius } }, { SLICES: 2, STEPS: 3 }); this.bx = pass(BLUR, { tAO: { value: this.a.texture }, uAxis: { value: new T.Vector2() } }); this.by = pass(BLUR, { tAO: { value: this.b.texture }, uAxis: { value: new T.Vector2() } }); this.mix = pass(MIX, { tColor: { value: this.full.texture }, tAO: { value: this.a.texture }, uAmount: { value: this.amount }, ...this.fog, ...this.bloom.u, ...this.rays.u, ...grade.u })
    this.lit = pass(LIT(HEAD, DEPTH), { ...this.fog, tShadow: { value: null }, uShadow: { value: new T.Matrix4() } }); this.lx = pass(BLUR, { tAO: { value: this.c.texture }, uAxis: this.bx.uniforms.uAxis }, { FAR: '1e9' }); this.ly = pass(BLUR, { tAO: { value: this.d.texture }, uAxis: this.by.uniforms.uAxis }, { FAR: '1e9' })
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.tri = new T.Mesh(g, this.mix); this.tri.frustumCulled = false; this.scene = new T.Scene(); this.scene.add(this.tri); this.cam = new T.Camera(); this.size = new T.Vector2(); this.quality(1)
  }
  quality(high) { const d = this.ao.defines; d.SLICES = high ? 3 : 2; d.STEPS = high ? 4 : 3; this.ao.needsUpdate = true; this.high = high; if (high) this.mix.defines.SHAFTS = 1; else delete this.mix.defines.SHAFTS; this.mix.needsUpdate = true }
  run(mat, to) { this.tri.material = mat; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam) }
  draw(scene, camera) {
    const { r, u } = this; r.getDrawingBufferSize(this.size); const { x: w, y: h } = this.size, hw = Math.ceil(w / 2), hh = Math.ceil(h / 2)
    if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.full.setSize(w, h); this.a.setSize(hw, hh); this.b.setSize(hw, hh); this.c.setSize(hw, hh); this.d.setSize(hw, hh); u.uFull.value.set(w, h); u.uSize.value.set(hw, hh, 1 / hw, 1 / hh); this.bx.uniforms.uAxis.value.set(1 / hw, 0); this.by.uniforms.uAxis.value.set(0, 1 / hh) }
    const t = Math.tan(camera.fov * Math.PI / 360); u.uTan.value.set(t * camera.aspect, t); u.uClip.value.set(camera.near, camera.far); this.ao.uniforms.uRadius.value = this.radius; this.mix.uniforms.uAmount.value = this.amount
    r.setRenderTarget(this.full); r.render(scene, camera); if (this.amount > 0) { this.run(this.ao, this.a); this.run(this.bx, this.b); this.run(this.by, this.a) } const S = this.high && this.sun?.shadow.map?.depthTexture; this.fog.uShafts.value = S ? 1 : 0; if (S) { this.lit.uniforms.tShadow.value = S; this.lit.uniforms.uShadow.value.copy(this.sun.shadow.matrix); this.run(this.lit, this.c); this.run(this.lx, this.d); this.run(this.ly, this.c) }
    this.rays.draw(camera, this.sun?.dir, w, h); this.bloom.draw(camera, this.full, this.high, w, h); this.run(this.mix, null)
  }
}
