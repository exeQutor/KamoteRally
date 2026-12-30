// Dust and sparks. One fixed pool of particles in one draw: the processor only writes down where and how a particle starts, and the graphics chip moves, turns, grows and fades it from there.
// A new particle always takes the oldest slot, so nothing is created or thrown away while riding. Looks only: it reads the ride and never changes it.
import * as THREE from 'three'
import { rng, noise, clamp, lerp } from './ground.js'
import { depth, lamps, HIDE } from './glow.js'
import { grade, GRADE } from './grade.js'
export const DUST = { high: 420, low: 200, amount: 1, spark: 11 } // particles in the pool on High and Low, how thick the dust is, brightness of the sparks (above 1, so they glow)
const SIZE = 20 // numbers per particle: place, birth | speed, life | size at the start, size at the end, spin, angle | colour, kind | ground height, drag, pull downwards, strength
const r = rng(11), any = (a, b) => a + (b - a) * r()
// four soft, uneven puffs in one small picture
function puffs(n = 64) {
  const d = new Uint8Array(n * n * 16), W = n * 2
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const u = (x % n + .5) / n * 2 - 1, v = (y % n + .5) / n * 2 - 1, k = (x / n | 0) + (y / n | 0) * 2, X = x / n * 3 + k * 37, Y = y / n * 3 + k * 91
    const f = noise(X, Y) * .5 + noise(X * 2.1, Y * 2.1) * .3 + noise(X * 4.3, Y * 4.3) * .2, a = clamp((1 - Math.hypot(u, v)) * 1.5 - (1 - f) * .75, 0, 1), i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 255 * a * a * (3 - 2 * a) }
  const t = new THREE.DataTexture(d, W, W); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t
}
const VERT = `attribute vec4 pA, pB, pC, pD, pE; uniform float uTime, uGlow, uPixel; uniform vec3 uEye, uSunDir, uSunlight, uSkylight; uniform mat4 uShadow; uniform highp sampler2DShadow tShadow;
  varying vec2 vQ, vT; varying vec4 vC; varying float vKind;
  void main() {
    float age = uTime - pA.w, t = age / max(pB.w, 1e-3), spark = pD.w; vKind = spark; vQ = position.xy * 2.; vT = vec2(0.); vC = vec4(0.); gl_Position = vec4(2., 2., 2., 1.);
    if (pB.w <= 0. || t >= 1. || uGlow > spark) return; // resting particles, and dust in the bloom's picture
    float drag = max(pE.y, .01), fade = exp(-drag * age), run = (1. - fade) / drag; vec3 fall = vec3(0., -pE.z, 0.), p = pA.xyz + pB.xyz * run + fall * (age - run) / drag, v = pB.xyz * fade + fall * run;
    float low = pE.x + .02; if (p.y < low && spark > .5) { p.y = low + (low - p.y) * .3; v.y *= -.3; } // sparks bounce
    vec3 e = mat3(viewMatrix) * (p - uEye); float in_ = smoothstep(0., spark > .5 ? .04 : .07, t), out_ = 1. - smoothstep(spark > .5 ? .45 : .3, 1., t), a = in_ * out_ * pE.w;
    if (spark > .5) { // a short streak along the way it flies
      vec3 w = mat3(viewMatrix) * v * .022; vec2 dir = w.xy - e.xy * (w.z / min(e.z, -.1)); float l = length(dir); dir = l > 1e-4 ? dir / l : vec2(1., 0.); float wide = max(pC.x, -e.z * uPixel * 1.3);
      e.xy += dir * position.x * (l + wide) * 1. + vec2(-dir.y, dir.x) * position.y * wide; vC = vec4(mix(mix(vec3(1., .78, .42), vec3(1., .42, .1), smoothstep(.05, .5, t)), vec3(.8, .12, .02), smoothstep(.5, 1., t)) * a, 0.);
    } else {
      float s = mix(pC.x, pC.y, 1. - (1. - t) * (1. - t)), g = pC.w + pC.z * age, c = cos(g), n = sin(g); vec2 q = position.xy; e.xy += vec2(q.x * c - q.y * n, q.x * n + q.y * c) * s; a *= smoothstep(.5, 1.8, -e.z); // never a wall of dust right in front of the eyes
      vec4 m = uShadow * vec4(p, 1.); float lit = 1.; vec2 o = abs(m.xy - .5); if (max(o.x, o.y) < .49 && m.z < 1.) lit = textureLod(tShadow, vec3(m.xy, m.z - .002), 0.);
      float into = max(dot(normalize(p - uEye), uSunDir), 0.); vC = vec4(pD.rgb * (uSkylight + uSunlight * lit * (.55 + 1.6 * into * into * into)), a); // dust with the sun behind it lights up
      float k = floor(fract(pC.w * 7.3) * 4.); vT = (vec2(mod(k, 2.), floor(k * .5)) + position.xy + .5) * .5;
    }
    gl_Position = projectionMatrix * vec4(e, 1.);
  }`
const FRAG = glow => `${glow ? HIDE : `uniform highp sampler2D tDepth; uniform vec2 uClip; ${GRADE}`} uniform sampler2D tPuff; uniform float uSpark; varying vec2 vQ, vT; varying vec4 vC; varying float vKind;
  void main() {
    float z = 1. / gl_FragCoord.w, a; if (vKind > .5) { float d = 1. - dot(vQ, vQ); if (d <= 0.) discard; a = d * d; } else { a = texture2D(tPuff, vT).r * vC.a; if (a < .004) discard; }
    ${glow ? 'gl_FragColor = vec4(vC.rgb * a * uSpark * seen(), 1.);' : `float d = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).x, gap = uClip.x * uClip.y / (uClip.y - d * (uClip.y - uClip.x)) - z; if (gap <= 0.) discard;
    a *= vKind > .5 ? 1. : smoothstep(0., .45, gap); gl_FragColor = vec4(vKind > .5 ? vC.rgb * uSpark * a : vC.rgb, 1.); // dust thins out where it touches something, so there is no hard line
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor = vKind > .5 ? vec4(gl_FragColor.rgb, 0.) : vec4(grade(gl_FragColor.rgb) * a, a);`}
  }`
export class Dust {
  constructor(sun, fill) { // sun: the sun light; fill: light from the open sky
    this.sun = sun; this.time = 0; this.next = 0; this.until = 0; this.hot = 0; this.owed = {}; this.from = 0; this.count = 0; this.made = 0; this.n = DUST.high; this.max = DUST.high; this.rate = 1
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3])
    this.data = new Float32Array(this.max * SIZE); this.buf = new THREE.InstancedInterleavedBuffer(this.data, SIZE, 1); this.buf.setUsage(THREE.DynamicDrawUsage); 'ABCDE'.split('').forEach((k, i) => g.setAttribute('p' + k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)))
    const light = sun.color.clone().multiplyScalar(sun.intensity / Math.PI), v = x => ({ value: x }); this.u = { uTime: v(0), uPixel: v(.002), uEye: v(new THREE.Vector3()), uSunDir: v(sun.dir), uSunlight: v(light), uSkylight: v(fill.clone().multiplyScalar(1 / Math.PI)), uShadow: v(new THREE.Matrix4()), tShadow: v(null), tPuff: v(puffs()), uSpark: v(DUST.spark) }
    const mat = glow => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG(glow), uniforms: { ...this.u, ...depth, ...grade.u, uGlow: v(glow ? .5 : -1) }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: !glow, ...glow ? { blending: THREE.AdditiveBlending } : { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } })
    const mesh = glow => { const m = new THREE.Mesh(g, mat(glow)); m.frustumCulled = false; m.matrixAutoUpdate = false; return m }
    this.scene = new THREE.Scene(); this.scene.add(mesh(false)); this.twin = mesh(true); this.twin.matrixWorldAutoUpdate = false; this.twin.userData.of = { matrixWorld: this.twin.matrixWorld.clone(), visible: false, parent: null }; lamps.add(this.twin)
  }
  quality(high) { this.rate = high ? 1 : .55; const n = high ? DUST.high : DUST.low; if (n !== this.n) { this.n = n; this.clear() } this.geo.instanceCount = n }
  clear() { this.data.fill(0); this.time = this.until = this.hot = this.next = this.from = 0; this.count = this.n }
  put() { const v = arguments, d = this.data; for (let i = 0, o = this.next * SIZE; i < SIZE; i++) d[o + i] = v[i]; if (!this.count) this.from = this.next; this.count++; this.next = (this.next + 1) % this.n; this.made++; const end = this.time + v[7]; this.until = Math.max(this.until, end); if (v[15]) this.hot = Math.max(this.hot, end) }
  puff(x, y, z, vx, vy, vz, size, life, c, strength, floor = y) { const s = size * any(.7, 1.3), k = any(.8, 1.2); this.put(x, y, z, this.time, vx + any(-.5, .5), vy * any(.5, 1.4), vz + any(-.5, .5), life * any(.7, 1.3), s * .45, s, any(-1.6, 1.6), any(0, 6.28), c[0] * k, c[1] * k, c[2] * k, 0, floor, 2.4, .12, strength * any(.6, 1)) }
  spark(x, y, z, vx, vy, vz, floor) { this.put(x, y, z, this.time, vx, vy, vz, any(.25, .8), any(.012, .03), 0, 0, 0, 1, 1, 1, 1, floor, 1.1, 9.8, any(.5, 1)) }
  often(key, perSecond, dt) { const v = (this.owed[key] ?? r()) + perSecond * this.rate * DUST.amount * dt, n = Math.min(Math.floor(v), 8); this.owed[key] = v % 1; return n } // how many are due this frame
  // Reads what the ride is doing and lets go of dust and sparks where they belong
  update(dt, b, impacts, traffic, world) {
    this.time += dt; if (this.time > (this.until > this.time ? 900 : 60)) this.clear() // the clock starts over while nothing is in the air, so it stays exact
    const s = Math.sin(b.th), c = Math.cos(b.th), v = Math.abs(b.v), loose = b.kind === 'dirt' || b.kind === 'shoulder', earth = b.kind === 'shoulder' ? GRAVEL : EARTH
    if (!b.crash && !b.air) {
      if (loose && v > 1.5) for (const [w, at, k] of [['rear', -.8, 1], ['front', .72, .35]]) for (let i = this.often(w, k * clamp(v * 3.6, 8, 54) * (1 + b.slip), dt); i > 0; i--) { const back = r() * v * dt, f = at - back; this.puff(b.x + s * f, b.y + .1, b.z + c * f, s * v * .3, .75 + v * .035, c * v * .3, clamp(1 + v * .08, 1.1, 2.6), 1.5, earth, .62) }
      else if (!loose && v > 5 && b.slip > .45) for (let i = this.often('tyre', 26 * b.slip, dt); i > 0; i--) { const f = -.8 - r() * v * dt; this.puff(b.x + s * f, b.y + .08, b.z + c * f, s * v * .25, .5, c * v * .25, .8, .8, ROAD, .2) }
    }
    if (b.crash) { const sp = Math.hypot(b.vx, b.vz), o = Math.sin(b.lean) * .5, x = b.x - c * o, z = b.z + s * o
      if (sp > 1 && Math.abs(b.lean) > .8) { for (let i = this.often('slide', (loose ? 34 : 14) * clamp(sp / 8, .3, 1.3), dt); i > 0; i--) { const f = any(-.7, .7); this.puff(x + s * f, b.y + .12, z + c * f, b.vx * .4, .8, b.vz * .4, loose ? 1.7 : 1.1, 1.5, loose ? earth : ROAD, loose ? .62 : .36) }
        if (!loose) for (let i = this.often('scrape', 150 * clamp(sp / 10, .2, 1.4), dt); i > 0; i--) { const f = [-.55, .1, .7][r() * 3 | 0]; this.fly(x + s * f, b.y + .06, z + c * f, b.vx, b.vz, b.y) } } }
    for (const D of [impacts.doll, ...impacts.dolls]) if (D.on && D.down && D.speed > 1.2) { const p = world.g.surface(D.x, D.z); for (let i = this.often('body', 16, dt); i > 0; i--) this.puff(D.x, D.y, D.z, D.vx * .3, .6, D.vz * .3, 1.1, 1.2, p.kind === 'road' || p.kind === 'side' ? ROAD : EARTH, .28, p.y) }
    for (const t of traffic.list) if (t.on && t.knock && Math.abs(t.x - b.x) + Math.abs(t.z - b.z) < 60) { const sp = Math.hypot(t.vx, t.vz); if (sp < 1.5) continue; const L = t.T.len * .4, a = Math.sin(t.th), e = Math.cos(t.th)
      for (let i = this.often('skid', 18, dt); i > 0; i--) { const f = any(-L, L); this.puff(t.x + a * f, t.y + .1, t.z + e * f, t.vx * .3, .5, t.vz * .3, 1.2, 1.1, ROAD, .22) } if (t.T.two && t.down) for (let i = this.often('drag', 60, dt); i > 0; i--) this.fly(t.x + a * any(-L, L), t.y + .06, t.z + e * any(-L, L), t.vx, t.vz, t.y) }
    for (const m of impacts.marks) { const y = m.y + any(.35, .75), hard = clamp(m.hard / 12, 0, 1), metal = METAL.test(m.name)
      if (metal) for (let i = Math.round((m.hard > 3 ? 12 + 60 * hard : m.slide > 3 ? 2 : 0) * lerp(this.rate, 1, .3)); i > 0; i--) { const out = any(.5, 1 + hard * 5), side = any(-1, 1) * (1 + hard * 3); this.spark(m.x, y + any(-.2, .2), m.z, m.nx * out - m.nz * side + m.vx * any(.1, .45), any(.3, 1.5 + hard * 3.5), m.nz * out + m.nx * side + m.vz * any(.1, .45), m.y) }
      if (m.hard > 3) for (let i = Math.round((metal ? 7 : 16) * (.4 + hard) * this.rate); i > 0; i--) this.puff(m.x + any(-.4, .4), m.y + any(.1, 1), m.z + any(-.4, .4), m.nx * any(0, 2.4) + m.vx * .1, .7, m.nz * any(0, 2.4) + m.vz * .1, 1.5, 1.6, metal ? ROAD : EARTH, .5, m.y) }
    impacts.marks.length = 0
  }
  fly(x, y, z, vx, vz, floor) { const k = any(.25, .85); this.spark(x + any(-.1, .1), y, z + any(-.1, .1), vx * k + any(-1.4, 1.4), any(.4, 2.6), vz * k + any(-1.4, 1.4), floor) }
  // Before the picture is made: hand over the new particles only. After it: draw them all at once
  ready() {
    this.twin.userData.of.visible = this.hot > this.time; if (!this.count) return; const { buf, n } = this; buf.clearUpdateRanges(); if (this.count >= n) buf.addUpdateRange(0, n * SIZE); else { const a = Math.min(this.count, n - this.from); buf.addUpdateRange(this.from * SIZE, a * SIZE); if (a < this.count) buf.addUpdateRange(0, (this.count - a) * SIZE) } buf.needsUpdate = true; this.count = 0
  }
  aim(camera, h) { const u = this.u, S = this.sun.shadow; u.uTime.value = this.time; u.uEye.value.setFromMatrixPosition(camera.matrixWorld); u.uPixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / h; u.tShadow.value = S.map?.depthTexture ?? null; u.uShadow.value.copy(S.matrix); u.uSpark.value = DUST.spark }
  draw(renderer, camera, shade) {
    if (this.until <= this.time || !this.u.tShadow.value) return; depth.tDepth.value = shade.full.depthTexture; depth.uClip.value.set(camera.near, camera.far); depth.uFull.value.set(shade.w, shade.h)
    const auto = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(null); renderer.render(this.scene, camera); renderer.autoClear = auto
  }
}
const lin = h => new THREE.Color(h).toArray(), EARTH = lin('#b3a289'), GRAVEL = lin('#b5a68c'), ROAD = lin('#a39d92'), METAL = /guardrail|SUV|motorcycle|sedan|pickup|jeepney|truck|tricycle|scooter|post|pole/
