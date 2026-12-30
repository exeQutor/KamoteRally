// Pedestrian bodies: eight kinds of people built from smooth shapes in a standing pose, 1.65 m tall, facing +z.
// Every point knows which limb it belongs to, so one mesh can walk, sit, wave or bend with a few angles.
import * as THREE from 'three'
import { dull, grained, pbr } from './pbr.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { Mesh3, loft } from './geo.js'
import { clamp, lerp, smooth } from './ground.js'
const HIP = .86, KNEE = .45, SHO = 1.35, ELB = 1.07, SHIRT = 1, PANTS = 2, SKIN = 3, HAIR = '#14100e'
// limb: 0 trunk and head, 1/2 left/right leg, 3/4 left/right arm, 5 skirt; then how far the upper and lower joint move this point; then the colour zone
class Body extends Mesh3 {
  constructor() { super(); this.l = [] }
  paint(zone, f) { for (let i = this.l.length / 4; i < this.p.length / 3; i++) { const [id, a = 0, b = 0] = f ? f(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]) : [0]; this.l.push(id, a, b, zone) } return this }
}
const leg = id => (x, y) => [id, smooth((HIP + .07 - y) / .14), smooth((KNEE + .06 - y) / .12)], arm = id => (x, y) => [id, smooth((SHO + .05 - y) / .12), smooth((ELB + .05 - y) / .1)], head = () => [0, 1]
function make(o) {
  const m = new Body(), W = '#fff', w = o.w ?? 1, hs = o.head ?? 1, dress = o.skirt
  for (const s of [1, -1]) { const L = leg(s > 0 ? 1 : 2), A = arm(s > 0 ? 3 : 4), x = s * .088, ax = s * (.172 * w + .012), ring = (y, r, d = r * 1.06, z = 0) => [x, y, z, r, d]
    const shorts = o.shorts || dress; loft(m, shorts ? [ring(.52, .052), ring(.45, .05), ring(.4, .046), ring(.32, .052, .057, -.01), ring(.2, .041), ring(.1, .033), ring(.05, .035, .045)] : [ring(.12, .05), ring(.07, .038)], W, 9).paint(SKIN, L)
    if (!dress) loft(m, o.shorts ? [ring(.86, .06, .08), ring(.79, .092, .104), ring(.65, .088, .094), ring(.47, .08, .088)] : [ring(.86, .06, .08), ring(.79, .09, .102), ring(.65, .08, .087), ring(.5, .064, .07), ring(.43, .061, .067), ring(.3, .056, .064, -.006), ring(.1, .052, .062)], W, 10).paint(PANTS, L); else loft(m, [ring(.8, .05), ring(.7, .07), ring(.5, .053)], W, 8).paint(SKIN, L)
    if (o.slippers) { m.ball(.05, W, [x, .035, .05], [.8, .5, 1.9], undefined, 9).paint(SKIN, L); m.box(.088, .018, .245, o.slippers, [x, .01, .045]).box(.075, .012, .02, o.slippers, [x, .058, .075]).paint(0, L) } else m.ball(.056, o.shoes ?? '#1d1d20', [x, .042, .045], [.82, .72, 2.2], undefined, 10).paint(0, L)
    const long = o.long, S = (y, r, z = 0) => [ax + s * (SHO - y) * .09, y, z, r, r * 1.08]
    loft(m, long ? [[ax - s * .075, 1.402, -.004, .03, .05], [ax - s * .02, 1.385, -.002, .047, .056], S(1.34, .056), S(1.25, .052), S(1.1, .046), S(1, .043), S(.87, .037)] : [[ax - s * .075, 1.402, -.004, .03, .05], [ax - s * .02, 1.385, -.002, .047, .056], S(1.34, .056), S(1.26, .055), S(1.17, .057)], W, 9).paint(SHIRT, A)
    loft(m, long ? [S(.9, .03), S(.83, .026)] : [S(1.23, .045), S(1.14, .041), S(1.07, .038), S(.99, .038), S(.9, .029), S(.83, .025)], W, 8).paint(SKIN, A); m.ball(.043, W, [ax + s * .05, .775, .006], [.62, 1.35, .95], undefined, 8).paint(SKIN, A) }
  loft(m, [[0, dress ? .93 : .81, 0, (dress ? .15 : .186) * w, dress ? .112 : .133], [0, .95, 0, (dress ? .149 : .17) * w, dress ? .11 : .122], [0, 1.03, .004, (o.waist ?? .15) * w, .105], [0, 1.17, .008, .166 * w, .115 + (o.bust ?? 0)], [0, 1.29, 0, .172 * w, .108], [0, 1.36, -.004, .145 * w, .086], [0, 1.4, -.006, .095, .068], [0, 1.43, -.004, .056, .056]], W, 16).paint(SHIRT)
  if (dress) loft(m, [[0, .97, 0, .152 * w, .114], [0, .9, 0, .168 * w, .127], [0, .8, 0, .182 * w, .142], [0, .62, 0, .195 * w, .155], [0, dress, 0, .215 * w, .175]], W, 16).paint(o.dress ? SHIRT : PANTS, (x, y) => [5, .92 * smooth((.95 - y) / .16), .5 * smooth((.5 - y) / .15)]); else loft(m, [[0, .8, 0, .13, .1], [0, .87, 0, .156 * w, .114], [0, .93, 0, .155 * w, .108]], W, 14).paint(PANTS)
  // head, about the neck
  const H = (x, y, z) => [x * hs, 1.44 + (y - 1.44) * hs, z * hs]; m.tube([0, 1.36, -.005], [0, 1.47, .005], .05, W, .047, 9).paint(SKIN)
  m.ball(.1 * hs, W, H(0, 1.555, .008), [.84, 1.16, .98], undefined, 16).ball(.06 * hs, W, H(0, 1.49, .035), [.95, .8, 1], undefined, 10).ball(.017 * hs, W, H(0, 1.538, .104), [.95, 1.1, 1], undefined, 7); for (const s of [1, -1]) m.ball(.024 * hs, W, H(s * .083, 1.545, 0), [.4, 1.15, .8], undefined, 7); m.paint(SKIN, head)
  for (const s of [1, -1]) m.ball(.0125 * hs, '#120d0b', H(s * .034, 1.563, .092), [1.25, .75, .7], undefined, 7).box(.034 * hs, .007 * hs, .012, HAIR, H(s * .035, 1.587, .094), [0, s * .3, 0]); m.box(.036 * hs, .007 * hs, .012, o.bust ? '#84433b' : '#5d3428', H(0, 1.494, .091)).paint(0, head)
  if (!o.bald) m.add(new THREE.SphereGeometry(.108 * hs, 16, 9, 0, 6.2832, 0, 1.62), HAIR, H(0, 1.572, -.006), [-.5, 0, 0], [.9, 1.12, 1.02]).paint(0, head)
  if (o.hair === 'long') loft(m, [[...H(0, 1.6, -.075), .07, .04], [...H(0, 1.5, -.088), .088, .042], [...H(0, 1.4, -.1), .09, .034], [...H(0, 1.27, -.125), .06, .02]], HAIR, 10).paint(0, head); if (o.hair === 'tail') m.ball(.03, HAIR, H(0, 1.6, -.12)).tube(H(0, 1.6, -.13), H(0, 1.4, -.155), .03, HAIR, .012, 7).paint(0, head); if (o.hair === 'bun') m.ball(.046, HAIR, H(0, 1.62, -.115), undefined, undefined, 9).paint(0, head)
  if (o.cap) m.add(new THREE.SphereGeometry(.113, 14, 6, 0, 6.2832, 0, 1.5), o.cap, H(0, 1.585, .002), [-.08, 0, 0], [.94, .95, 1.04]).add(new THREE.CylinderGeometry(.075, .075, .012, 14), o.cap, H(0, 1.592, .115), [.14, 0, 0], [1, 1, 1.15]).paint(0, head)
  if (o.straw) m.add(new THREE.CylinderGeometry(.07, .1, .1, 14), '#c9a765', H(0, 1.665, -.005)).add(new THREE.CylinderGeometry(.1, .25, .035, 20), '#d8b978', H(0, 1.625, -.005)).add(new THREE.CylinderGeometry(.25, .1, .006, 20), '#8c6f3c', H(0, 1.605, -.005)).paint(0, head)
  if (o.pack) m.box(.25, .33, .12, o.pack, [0, 1.17, -.17]).box(.19, .15, .045, '#22252b', [0, 1.1, -.245]); if (o.pack) for (const s of [1, -1]) m.box(.03, .3, .012, '#22252b', [s * .1, 1.25, .118], [-.06, 0, 0]); if (o.pack) m.paint(0)
  if (o.bag) m.box(.07, .24, .28, o.bag, [.245, .86, 0]).box(.012, .3, .022, o.bag, [.215, 1.1, .05], [0, 0, .12]).box(.012, .3, .022, o.bag, [.215, 1.1, -.05], [0, 0, .12]).paint(0)
  if (o.umbrella) { const c = [-.2, 0, .21]; m.tube([c[0], 1.22, c[2]], [c[0], 2.06, c[2]], .009, '#33363a', .009, 6).add(new THREE.ConeGeometry(.56, .2, 8, 2, true), o.umbrella, [c[0], 2, c[2] - .05]).add(new THREE.CylinderGeometry(.55, .01, .19, 8, 1, true).scale(1, -1, 1), '#3a3f55', [c[0], 1.993, c[2] - .05]); m.paint(0) }
  const g = m.build(); g.setAttribute('limb', new THREE.Float32BufferAttribute(m.l, 4)); g.deleteAttribute('uv'); return mergeVertices(g, 1e-4)
}
export const KINDS = [
  { shorts: 1, slippers: '#2a56a8' }, // 0 man in shorts and slippers
  { cap: '#26313d', w: 1.04 }, // 1 man with a cap
  { hair: 'long', bust: .014, w: .9, waist: .135, shoes: '#d9d6cf', bag: '#8c5a3a' }, // 2 woman in jeans
  { hair: 'bun', bust: .02, w: 1.02, skirt: .4, dress: 1, slippers: '#a8324a' }, // 3 woman in a house dress
  { straw: 1, long: 1, shoes: '#2f2a24' }, // 4 farmer
  { shorts: 1, pack: '#b3282d', head: 1.14, w: .94, shoes: '#17181b' }, // 5 schoolboy
  { hair: 'tail', skirt: .44, pack: '#7a3f8c', head: 1.14, w: .9, waist: .14, shoes: '#17181b' }, // 6 schoolgirl
  { hair: 'long', bust: .014, w: .9, waist: .135, shoes: '#c9b8a0', umbrella: '#3f6fb0' }, // 7 woman under an umbrella
]
const made = []; export const bodyOf = k => made[k] ??= make(KINDS[k])
export const SITTING = { legL: 1.5, legR: 1.46, kneeL: 1.48, kneeR: 1.42, armL: .33, armR: .28, elbL: .78, elbR: .84, lean: 0 }
export const SHIRTS = ['#cfcdc4', '#9c3a36', '#36557f', '#c29d45', '#476e57', '#2a2d33', '#bd8490', '#7b9fae', '#b96d3c', '#85898c', '#5d4a70', '#a2a86c'], TROUSERS = ['#2b3447', '#3f5170', '#23252a', '#6b604e', '#4d5a4a', '#8a7a60']
export const DRESSES = ['#a95666', '#5f86a0', '#c0935a', '#7a8f61', '#8c6893', '#cbc3b1', '#4f757a']
const GL = `
attribute vec4 limb, aLegs, aArms, aShirt, aPants; attribute vec2 aHead;
vec2 turn(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(p.x * c + p.y * s, p.y * c - p.x * s); }
void bend(inout vec3 p, inout vec3 n) {
  int id = int(limb.x + .5);
  if (id == 0) { if (limb.y > .5) { float c = cos(aHead.x), s = sin(aHead.x); p.xz = vec2(p.x * c + p.z * s, p.z * c - p.x * s); n.xz = vec2(n.x * c + n.z * s, n.z * c - n.x * s); vec2 k = vec2(${1.44}, 0.); p.yz = turn(p.yz - k, -aHead.y) + k; } }
  else { float a, b; vec2 up = vec2(${HIP}, 0.), lo = vec2(${KNEE}, 0.);
    if (id == 1) { a = aLegs.x; b = -aLegs.z; } else if (id == 2) { a = aLegs.y; b = -aLegs.w; } else if (id == 5) { float q = clamp(p.x * 3. + .5, 0., 1.); a = mix(aLegs.y, aLegs.x, q); b = -mix(aLegs.w, aLegs.z, q); }
    else { up.x = ${SHO}; lo.x = ${ELB}; a = id == 3 ? aArms.x : aArms.y; b = id == 3 ? aArms.z : aArms.w; }
    a *= limb.y; b *= limb.z; p.yz = turn(turn(p.yz - lo, b) + lo - up, a) + up; n.yz = turn(n.yz, a + b); }
  if (id == 0 || id == 3 || id == 4) { vec2 h = vec2(${HIP}, 0.); p.yz = turn(p.yz - h, -aPants.w) + h; n.yz = turn(n.yz, -aPants.w); }
}`
// Sunlight catching the outline of a person: only where the surface turns away from the camera, so the front stays as it was. Strongest on the sun's side, faint in shade.
export const edge = { value: 1.3 }
export function rim(m, top = 9) { // top: nothing above this height, which leaves out umbrellas
  const was = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.uniforms.uEdge = edge; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHigh;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvHigh = position.y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uEdge; varying float vHigh;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0
      float turned = smoothstep(.55, 1., 1. - max(0., dot(normal, normalize(vViewPosition)))) * step(vHigh, ${top.toFixed(2)}); // 0 for everything within 63 degrees of facing the camera
      reflectedLight.directDiffuse += uEdge * turned * sqrt(turned) * (.3 + .7 * smoothstep(-.3, .7, dot(normal, directionalLights[0].direction))) * mix(directionalLights[0].color * .2, directLight.color, .8) * pow(directionalLights[0].color / directionalLights[0].color.r, vec3(2.)) * RECIPROCAL_PI; // a thin line of light burns out to white, so the sun's tint is deepened
    #endif`) }
  const name = 'rim' + m.type + (was.toString().length); m.customProgramCacheKey = () => name; return m
}
const L0 = [.48, .25, .13], L1 = [.19, .085, .043]
export function bodyMaterials() {
  const m = pbr(.85, { vertexColors: true, side: THREE.DoubleSide }), d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + GL).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, bent = position; bend(bent, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = bent;')
    .replace('#include <color_vertex>', `#include <color_vertex>\nvColor.rgb *= limb.w < .5 ? vec3(1.) : limb.w < 1.5 ? aShirt.rgb : limb.w < 2.5 ? aPants.rgb : mix(vec3(${L0}), vec3(${L1}), aShirt.w);`) }
  d.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + GL).replace('#include <begin_vertex>', 'vec3 transformed = position, nn = vec3(0., 1., 0.); bend(transformed, nn);') }
  return [dull(grained(rim(m, 1.86), 'weave', .05), .4), d]
}
// The same bending done once in code, for people who never move inside a vehicle: adds one to a Mesh3.
export function sit(m, kind, pose, { x = 0, y = 0, z = 0, yaw = 0, size = 1, shirt = '#ccc', pants = '#333', skin = .4 }) {
  const g = bodyOf(kind), P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, L = g.attributes.limb, q = { ...SITTING, ...pose }, cs = new THREE.Color(shirt), cp = new THREE.Color(pants), cy = Math.cos(yaw), sy = Math.sin(yaw)
  const turn = (a, b, t) => [a * Math.cos(t) + b * Math.sin(t), b * Math.cos(t) - a * Math.sin(t)]
  for (const i of g.index.array) {
    let px = P.getX(i), py = P.getY(i), pz = P.getZ(i), ny = N.getY(i), nz = N.getZ(i), nx = N.getX(i); const id = L.getX(i), zone = L.getW(i)
    if (id > 0) { const f = clamp(px * 3 + .5, 0, 1), leg = id === 1 || id === 2 || id === 5, up = leg ? HIP : SHO, lo = leg ? KNEE : ELB; let a = id === 1 ? q.legL : id === 2 ? q.legR : id === 5 ? lerp(q.legR, q.legL, f) : id === 3 ? q.armL : q.armR, b = id === 1 ? -q.kneeL : id === 2 ? -q.kneeR : id === 5 ? -lerp(q.kneeR, q.kneeL, f) : id === 3 ? q.elbL : q.elbR
      a *= L.getY(i); b *= L.getZ(i); let [u, v] = turn(py - lo, pz, b); [u, v] = turn(u + lo - up, v, a); py = u + up; pz = v; [ny, nz] = turn(ny, nz, a + b) }
    if (id === 0 || id === 3 || id === 4) { const [u, v] = turn(py - HIP, pz, -q.lean); py = u + HIP; pz = v; [ny, nz] = turn(ny, nz, -q.lean) }
    const t = zone === 1 ? [cs.r, cs.g, cs.b] : zone === 2 ? [cp.r, cp.g, cp.b] : zone === 3 ? L0.map((v, k) => lerp(v, L1[k], skin)) : [1, 1, 1]
    px *= size; pz *= size; m.p.push(px * cy + pz * sy + x, (py - HIP + .09) * size + y, pz * cy - px * sy + z); m.n.push(nx * cy + nz * sy, ny, nz * cy - nx * sy); m.u.push(0, 0); m.c.push(C.getX(i) * t[0], C.getY(i) * t[1], C.getZ(i) * t[2])
  }
  return m
}
