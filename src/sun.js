// The sun: one directional light whose shadow box fits closely around the rider and what lies ahead.
import * as THREE from 'three'
export const REACH = 32, AHEAD = 18, UP = 130, DOWN = 80 // half the box's width; how far its middle sits in front of the rider; how far it reaches towards the sun and away from it (all metres)
// three.js softens PCFShadowMap edges with a grain that is fixed to the screen, which crawls over the road while riding. This uses even, fixed weights instead: 4 smooth samples on Low, 9 on High.
// It also fades the shadows out before the edge of the box, so they do not end in a line.
const chunk = THREE.ShaderChunk.shadowmap_pars_fragment, from = chunk.indexOf('float getShadow( sampler2DShadow'), to = chunk.indexOf('#elif', from)
if (from < 0 || to < 0) console.warn('sun.js: three.js changed its shadow code, using its own softening')
else THREE.ShaderChunk.shadowmap_pars_fragment = chunk.slice(0, from) + `float getShadow( sampler2DShadow m, vec2 size, float intensity, float bias, float radius, vec4 c ) {
    c.xyz /= c.w; c.z += bias; vec2 q = abs(c.xy - .5); float edge = max(q.x, q.y); if (edge >= .495 || c.z > 1.) return 1.;
    vec2 t = 1. / size, p = c.xy * size + .5, b = floor(p), f = p - b; b = (b - .5) * t; float s;
    if (radius < 2.) {
      vec2 w0 = 3. - 2. * f, w1 = 1. + 2. * f, u = ((2. - f) / w0 - 1.) * t, v = (f / w1 + 1.) * t;
      s = (w0.x * w0.y * texture(m, vec3(b + u, c.z)) + w1.x * w0.y * texture(m, vec3(b + vec2(v.x, u.y), c.z)) + w0.x * w1.y * texture(m, vec3(b + vec2(u.x, v.y), c.z)) + w1.x * w1.y * texture(m, vec3(b + v, c.z))) / 16.;
    } else {
      vec2 w0 = 4. - 3. * f, w1 = vec2(7.), w2 = 1. + 3. * f, u = ((3. - 2. * f) / w0 - 2.) * t, v = (3. + f) / w1 * t, w = (f / w2 + 2.) * t;
      s = (w0.y * (w0.x * texture(m, vec3(b + u, c.z)) + w1.x * texture(m, vec3(b + vec2(v.x, u.y), c.z)) + w2.x * texture(m, vec3(b + vec2(w.x, u.y), c.z)))
         + w1.y * (w0.x * texture(m, vec3(b + vec2(u.x, v.y), c.z)) + w1.x * texture(m, vec3(b + v, c.z)) + w2.x * texture(m, vec3(b + vec2(w.x, v.y), c.z)))
         + w2.y * (w0.x * texture(m, vec3(b + vec2(u.x, w.y), c.z)) + w1.x * texture(m, vec3(b + vec2(v.x, w.y), c.z)) + w2.x * texture(m, vec3(b + w, c.z)))) / 144.;
    }
    return mix(1., s, intensity * (1. - smoothstep(.4, .49, edge)));
  }
  ` + chunk.slice(to)
export class Sun extends THREE.DirectionalLight {
  constructor(dir, light) { // light: what liftSun found in the photo
    super(light.color, light.power); this.dir = dir.clone().normalize(); this.castShadow = true; const s = this.shadow
    Object.assign(s.camera, { left: -REACH, right: REACH, top: REACH, bottom: -REACH, near: 1, far: 1 + UP + DOWN }); s.camera.updateProjectionMatrix()
    this.ax = new THREE.Vector3(0, 1, 0).cross(this.dir).normalize(); this.ay = this.dir.clone().cross(this.ax); this.look = new THREE.Vector3(); this.quality(true)
  }
  quality(high) {
    const s = this.shadow, m = high ? 1536 : 1024; s.radius = high ? 2 : 1; s.bias = -.03 / (UP + DOWN); s.normalBias = high ? .035 : .05 // 3 cm towards the sun, and about one shadow pixel off the surface
    if (s.mapSize.x !== m) { s.mapSize.set(m, m); s.map?.dispose(); s.map = null }
  }
  // Moves the box with the rider in whole shadow pixels, so the edges of still shadows never flicker
  fit(x, y, z, camera) {
    const l = camera.getWorldDirection(this.look), h = Math.hypot(l.x, l.z) || 1, t = this.target.position.set(x + l.x / h * AHEAD, y, z + l.z / h * AHEAD), px = 2 * REACH / this.shadow.mapSize.x
    const a = Math.round(t.dot(this.ax) / px) * px, b = Math.round(t.dot(this.ay) / px) * px, c = Math.round(t.dot(this.dir))
    t.set(0, 0, 0).addScaledVector(this.ax, a).addScaledVector(this.ay, b).addScaledVector(this.dir, c); this.position.copy(t).addScaledVector(this.dir, UP + 1)
  }
}
// The sky photo holds the sun too, and light from a photo casts no shadow. This takes the sun out of the photo, and returns the colour and strength of a light that gives the same back.
// The lower half of the photo is made into ground: it sends up a little warm light, as grass and road do.
export function liftSun(t, dir, cap = 6, soil = [.17, .145, .085]) {
  const { width: w, height: h, data: d } = t.image, { fromHalfFloat: f, toHalfFloat: g } = THREE.DataUtils; const e = [0, 0, 0]
  for (let y = 0; y < h / 2; y++) { const el = (.5 - (y + .5) / h) * Math.PI, c = Math.cos(el), s = Math.sin(el), area = c * Math.PI / h * 2 * Math.PI / w
    for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, r = f(d[i]), v = f(d[i + 1]), b = f(d[i + 2]), m = Math.max(r, v, b); if (m <= cap) continue
      const phi = ((x + .5) / w - .5) * 2 * Math.PI, k = c * Math.cos(phi) * dir.x + s * dir.y + c * Math.sin(phi) * dir.z; if (k < .9) continue
      for (let j = 0; j < 3; j++) e[j] += [r, v, b][j] * (1 - cap / m) * k * area; for (let j = 0; j < 3; j++) d[i + j] = g(f(d[i + j]) * cap / m) } }
  const one = g(1); for (let y = h >> 1; y < h; y++) { const f1 = Math.min(1, (y - h / 2) / h * 25); for (let i = y * w * 4, z = i + w * 4; i < z; i++) d[i] = i % 4 === 3 ? one : g(f(d[i]) * (1 - f1) + soil[i % 4] * f1) }
  t.needsUpdate = true; const power = Math.max(...e); /* a little deeper than measured, since bright light pales on screen */ return { power, color: new THREE.Color(...e.map(v => (v / power) ** 1.8)) }
}
