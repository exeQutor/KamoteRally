// Skid marks, scrapes and impact marks. At most 100 at a time in one draw; a new one takes the place of the oldest.
// Each mark is a thin box that is projected onto the finished picture: every pixel inside it looks up what surface is really there (from the picture's own depth) and is darkened or lightened.
// So a mark always lies flat on the road, a wall, the ribs of a guardrail or a car's door, and keeps that surface's own light and shadow. Looks only.
import * as THREE from 'three'
import { clamp } from './ground.js'
export const MARKS = { max: 100, stay: 20, fade: 3 } // stay: seconds at full strength; fade: seconds to vanish after that
const SIZE = 20 // numbers per mark: middle, time | along, half length | outwards, half width | kind, seed, strength, reach into the surface | soft start, soft end, distance along the track
const SKID = 0, SCRAPE = 1, DENT = 2, SCUFF = 3, RUT = 4 // rubber on pavement, scratches on pavement, a broken patch on walls and trees, scratches on metal, a furrow in loose ground
const VERT = `attribute vec4 mA, mB, mC, mD, mE; uniform float uTime; uniform vec3 uEye; flat varying vec3 vP, vT, vN; flat varying vec4 vD, vE; flat varying vec2 vS;
  void main() {
    float left = 1. - smoothstep(${MARKS.stay.toFixed(1)}, ${(MARKS.stay + MARKS.fade).toFixed(1)}, uTime - mA.w); gl_Position = vec4(2., 2., 2., 1.); vP = vT = vN = vec3(0.); vD = vE = vec4(0.); vS = vec2(1.); if (mD.z <= 0. || left <= 0.) return;
    vec3 b = cross(mC.xyz, mB.xyz), p = mA.xyz - uEye + mB.xyz * position.x * 2. * mB.w + b * position.y * 2. * mC.w + mC.xyz * mix(-mD.w, .06, position.z + .5);
    mat3 v = mat3(viewMatrix); vP = v * (mA.xyz - uEye); vT = v * mB.xyz; vN = v * mC.xyz; vD = vec4(mD.xy, mD.z * left, mD.w); vE = mE; vS = vec2(mB.w, mC.w); gl_Position = projectionMatrix * vec4(v * p, 1.);
  }`
const FRAG = `uniform highp sampler2D tDepth; uniform vec2 uFull, uClip, uTan; flat varying vec3 vP, vT, vN; flat varying vec4 vD, vE; flat varying vec2 vS;
  float h(vec2 p) { p = fract(p * vec2(.1031, .1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.); }
  float ns(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
  void main() {
    float d = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).x, z = uClip.x * uClip.y / (uClip.y - d * (uClip.y - uClip.x)); vec3 P = vec3((gl_FragCoord.xy / uFull * 2. - 1.) * uTan * z, -z), n = cross(dFdx(P), dFdy(P)), q = P - vP;
    float up = dot(q, vN), x = dot(q, vT), y = dot(q, cross(vN, vT)), face = dot(normalize(n), vN), a = vD.z * smoothstep(.3, .6, face) * smoothstep(80., 45., z); // only surfaces that face the same way as the mark
    if (up > .06 || up < -vD.w || abs(x) > vS.x || abs(y) > vS.y || a <= 0.) discard;
    float k = vD.x, s = vD.y * 61., u = y / vS.y, m = x + vS.x + vE.z; vec3 f = vec3(1.); float px = z * uTan.y / uFull.y * 2.; // px: metres per pixel, so fine lines melt together far away
    if (k < 1.5 || k > 3.5) { a *= mix(1., smoothstep(0., .5, x + vS.x), vE.x) * mix(1., smoothstep(0., .35, vS.x - x), vE.y); }
    if (k < .5) { float rib = mix(.5 + .5 * cos(u * 15.7), .5, clamp(px * 60., 0., 1.)), body = 1. - smoothstep(.72, 1., abs(u)); a *= body * (.62 + .22 * rib + .16 * u * u) * (.68 + .5 * ns(vec2(m * 5., u * 2. + s))); f = vec3(.2, .2, .22); }
    else if (k < 1.5) { float g = ns(vec2(m * .9 + s, u * 13.)), l = ns(vec2(m * 2.3, u * 31. + s)); float on = smoothstep(.52, .7, g) * (1. - smoothstep(.75, 1., abs(u))); a *= on; f = mix(vec3(.45), vec3(1.6, 1.58, 1.5), step(.42, l)); }
    else if (k < 2.5) { vec2 e = vec2(x / vS.x, u); float r = length(e), w = atan(e.y, e.x), edge = r + (ns(vec2(w * 2.2 + s, 1.)) - .5) * .5 + (ns(e * 7. + s) - .5) * .3, core = 1. - smoothstep(.3, .42, edge), ring = 1. - smoothstep(.4, .85, edge), crack = (1. - smoothstep(.0, .09, abs(ns(vec2(w * 3.2 + s, r * 1.7)) - .5))) * smoothstep(1., .5, r);
      a *= max(ring * .75, crack); f = mix(vec3(.5, .48, .46), vec3(1.06, 1.0, .92) * (.72 + .5 * ns(e * 11. + s)), core * (1. - crack)); f = mix(f, vec3(.28), crack * .8); }
    else if (k < 3.5) { vec2 e = vec2(x / vS.x, u); float fall = (1. - smoothstep(.45, 1., abs(e.x))) * (1. - smoothstep(.5, 1., abs(e.y))), far = clamp(px * 45., 0., 1.), g = mix(ns(vec2(x * 2.2 + s, y * 42.)), .5, far * .7), l = mix(ns(vec2(x * 3., y * 60. + s)), .4, far); a *= fall * smoothstep(.36, .66, g * .7 + fall * .34); f = mix(vec3(.32, .3, .29), vec3(1.4), smoothstep(.5, .75, l)); }
    else { float rim = smoothstep(.45, .8, abs(u)) * (1. - smoothstep(.8, 1., abs(u))), bed = 1. - smoothstep(.35, .75, abs(u) + (ns(vec2(m * 7., s)) - .5) * .4); a *= max(bed, rim * .5) * (.7 + .4 * ns(vec2(m * 9., u * 3.))); f = mix(vec3(1.25, 1.2, 1.1), vec3(.5, .45, .4), bed); }
    gl_FragColor = vec4(mix(vec3(1.), f, clamp(a, 0., 1.)) * .5, 1.); // half means unchanged: the picture is multiplied by twice this
  }`
export class Marks {
  constructor(ground, floor) {
    this.g = ground; this.floor = floor; this.time = 0; this.next = 0; this.until = 0; this.made = 0; this.dirty = false; this.tracks = new Map(); this.stuck = []; this.last = []; this.seed = 0
    const g = this.geo = new THREE.InstancedBufferGeometry(), box = new THREE.BoxGeometry(1, 1, 1); g.setAttribute('position', box.attributes.position); g.setIndex(box.index); g.instanceCount = MARKS.max
    this.data = new Float32Array(MARKS.max * SIZE); this.id = new Int32Array(MARKS.max); this.buf = new THREE.InstancedInterleavedBuffer(this.data, SIZE, 1); this.buf.setUsage(THREE.DynamicDrawUsage); 'ABCDE'.split('').forEach((k, i) => g.setAttribute('m' + k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)))
    this.u = { uTime: { value: 0 }, uEye: { value: new THREE.Vector3() }, tDepth: { value: null }, uFull: { value: new THREE.Vector2() }, uClip: { value: new THREE.Vector2() }, uTan: { value: new THREE.Vector2() } }
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor })); m.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(m)
  }
  get count() { let n = 0; for (let i = 0; i < MARKS.max; i++) if (this.data[i * SIZE + 14] > 0 && this.time - this.data[i * SIZE + 3] < MARKS.stay + MARKS.fade) n++; return n }
  clear() { this.data.fill(0); this.time = this.until = this.next = 0; this.tracks.clear(); this.stuck.length = this.last.length = 0; this.dirty = true }
  take() { const i = this.next; this.next = (i + 1) % MARKS.max; this.id[i] = ++this.made; return i }
  write(i, x, y, z, tx, ty, tz, half, nx, ny, nz, wide, kind, strength, deep, a = 0, b = 0, from = 0) {
    const d = this.data, o = i * SIZE; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = this.time; d[o + 4] = tx; d[o + 5] = ty; d[o + 6] = tz; d[o + 7] = half; d[o + 8] = nx; d[o + 9] = ny; d[o + 10] = nz; d[o + 11] = wide; d[o + 12] = kind; d[o + 13] = this.id[i] % 97 / 97; d[o + 14] = strength; d[o + 15] = deep; d[o + 16] = a; d[o + 17] = b; d[o + 18] = from
    this.dirty = true; this.until = Math.max(this.until, this.time + MARKS.stay + MARKS.fade)
  }
  // A mark drawn along the ground. The newest piece grows with the wheel; a bend, or 3 m, starts the next piece
  track(key, x, z, kind, strength, wide) {
    let t = this.tracks.get(key); if (t && (t.kind !== kind || t.i >= 0 && this.id[t.i] !== t.id || Math.hypot(x - t.x, z - t.z) > 6)) { this.tracks.delete(key); t = null }
    if (!t) { this.tracks.set(key, { i: -1, id: 0, kind, ax: x, az: z, x, z, dx: 0, dz: 0, from: 0, first: 1, wide, power: strength, seen: this.time }); return }
    const gone = Math.hypot(x - t.ax, z - t.az); t.seen = this.time; if (gone < .12 || Math.hypot(x - t.x, z - t.z) < .03) return
    const lx = x - t.x, lz = z - t.z, l = Math.hypot(lx, lz); if (t.i >= 0 && (gone > 3 || (lx * t.dx + lz * t.dz) / l < .9975 && Math.hypot(t.x - t.ax, t.z - t.az) > .35)) { this.piece(t, t.x, t.z, 0); t.from += Math.hypot(t.x - t.ax, t.z - t.az); t.ax = t.x; t.az = t.z; t.first = 0; t.i = -1 }
    if (t.i < 0) { t.i = this.take(); t.id = this.id[t.i]; t.power = strength } t.power += (strength - t.power) * .1; t.x = x; t.z = z; const q = Math.hypot(x - t.ax, z - t.az) || 1; t.dx = (x - t.ax) / q; t.dz = (z - t.az) / q; this.piece(t, x, z, 1)
  }
  piece(t, x, z, end) {
    const y0 = this.floor(t.ax, t.az), y1 = this.floor(x, z), l = Math.hypot(x - t.ax, y1 - y0, z - t.az) || 1, tx = (x - t.ax) / l, ty = (y1 - y0) / l, tz = (z - t.az) / l, f = Math.hypot(tx, tz) || 1, sx = tz / f, sz = -tx / f, mx = (t.ax + x) / 2, mz = (t.az + z) / 2, s = (this.floor(mx + sx * .3, mz + sz * .3) - this.floor(mx - sx * .3, mz - sz * .3)) / .6
    let nx = ty * sz - tz * s, ny = tz * sx - tx * sz, nz = tx * s - ty * sx; const n = Math.hypot(nx, ny, nz) * Math.sign(ny) || 1; nx /= n; ny /= n; nz /= n
    this.write(t.i, mx, (y0 + y1) / 2, mz, tx, ty, tz, l / 2, nx, ny, nz, t.wide, t.kind, t.power, .14, t.first, end, t.from)
  }
  // Where something hit a wall, a rail, a post or a vehicle
  dent(m) {
    if (m.hard < 1.5 && m.slide < 3 || m.car?.T.two) return; const near = this.last.find(q => this.time - q.t < 2 && q.car === m.car && Math.hypot(q.x - m.x, q.z - m.z) < .55); if (near) return
    const metal = !!m.car || m.name === 'guardrail', thin = /post|pole|tree|palm|trunk/i.test(m.name), hard = clamp(m.hard / 12, 0, 1), tx = -m.nz, tz = m.nx, half = metal ? .22 + .2 * hard + Math.min(m.slide, 12) * .035 : (.24 + .3 * hard) * (thin ? .8 : 1), wide = metal ? .13 + .1 * hard : half * .85, i = this.take()
    this.last.push({ t: this.time, x: m.x, z: m.z, car: m.car }); if (this.last.length > 8) this.last.shift()
    const y = m.y + (m.name === 'guardrail' ? .58 : m.car ? .62 : .55); this.write(i, m.x, y, m.z, tx, 0, tz, half, m.nx, 0, m.nz, wide, metal ? SCUFF : DENT, .65 + .35 * hard, m.car ? .4 : .3)
    if (m.car) { const c = m.car, s = Math.sin(c.th), k = Math.cos(c.th), dx = m.x - c.x, dz = m.z - c.z; this.stuck.push({ i, id: this.id[i], c, f: dx * s + dz * k, r: -dx * k + dz * s, y: y - c.y, th: Math.atan2(m.nx, m.nz) - c.th, x: c.x, z: c.z }) }
  }
  update(dt, b, impacts, traffic) {
    this.time += dt; if (this.until && this.time > this.until) this.clear() // nothing left: the clock starts over, so it stays exact
    for (const m of impacts.marks) this.dent(m)
    const loose = b.kind === 'dirt' || b.kind === 'shoulder', s = Math.sin(b.th), c = Math.cos(b.th)
    if (b.crash) { const o = Math.sin(b.lean) * .5; if (Math.hypot(b.vx, b.vz) > .8 && Math.abs(b.lean) > .8 && !b.air) this.track('fall', b.x - c * o, b.z + s * o, loose ? RUT : SCRAPE, loose ? .8 : .9, loose ? .26 : .3) }
    else if (!b.air && b.v > 2) { const grip = Math.max((-b.acc - 6.5) / 2.5, (b.slip - .2) * 2.2); if (grip > .08) this.track('tyre', b.x - s * .78, b.z - c * .78, loose ? RUT : SKID, clamp(.45 + grip, 0, .95), loose ? .13 : .075) }
    for (const t of traffic.list) if (t.on && t.knock && !(t.T.two && t.down) && Math.hypot(t.vx, t.vz) > 1.5 && Math.abs(t.x - b.x) + Math.abs(t.z - b.z) < 70) { const a = Math.sin(t.th), e = Math.cos(t.th), back = -t.T.len * .3; for (const w of t.T.two ? [0] : [-.4, .4]) { const r = w * t.T.wid; this.track(t.root.id * 2 + (w > 0 ? 1 : 0), t.x + a * back - e * r, t.z + e * back + a * r, SKID, .8, t.T.two ? .06 : .095) } }
    for (const [k, t] of this.tracks) if (this.time - t.seen > .12) this.tracks.delete(k)
    for (let j = this.stuck.length - 1; j >= 0; j--) { // marks on vehicles go along with them
      const q = this.stuck[j], c = q.c, o = q.i * SIZE, d = this.data; if (this.id[q.i] !== q.id || this.time - d[o + 3] > MARKS.stay + MARKS.fade) { this.stuck.splice(j, 1); continue } if (!c.on || Math.hypot(c.x - q.x, c.z - q.z) > 6) { d[o + 14] = 0; this.dirty = true; this.stuck.splice(j, 1); continue }
      const s = Math.sin(c.th), k = Math.cos(c.th), w = c.th + q.th, nx = Math.sin(w), nz = Math.cos(w); q.x = c.x; q.z = c.z; d[o] = c.x + s * q.f - k * q.r; d[o + 1] = c.y + q.y; d[o + 2] = c.z + k * q.f + s * q.r; d[o + 4] = -nz; d[o + 6] = nx; d[o + 8] = nx; d[o + 10] = nz; this.dirty = true }
  }
  draw(renderer, camera, shade) { // on top of the finished picture, before the dust
    if (!this.until) return; if (this.dirty) { this.buf.needsUpdate = true; this.dirty = false } const u = this.u, t = Math.tan(camera.fov * Math.PI / 360); u.uTime.value = this.time; u.uEye.value.setFromMatrixPosition(camera.matrixWorld); u.tDepth.value = shade.full.depthTexture; u.uFull.value.set(shade.w, shade.h); u.uClip.value.set(camera.near, camera.far); u.uTan.value.set(t * camera.aspect, t)
    const auto = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(null); renderer.render(this.scene, camera); renderer.autoClear = auto
  }
}
