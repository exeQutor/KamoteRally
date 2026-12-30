// Leafy trees: a branching model for the ones near the rider, and pictures of that same model for the rest.
import * as THREE from 'three'
import { pbr, pictured } from './pbr.js'
import { rng, clamp } from './ground.js'
import { Mesh3 } from './geo.js'
import { foliage } from './assets.js'
const V = (x, y, z) => new THREE.Vector3(x, y, z), VIEWS = 8, CELL = 320
// h height, r crown radius, base where the crown starts, tips leaf clusters, limbs, tw trunk radius, card twig size, per twigs in a cluster, flat 0..1 umbrella shape
export const SPECIES = {
  mango: { h: 9.6, r: 4.7, base: 2.5, tips: 52, limbs: 7, tw: .33, card: 1.75, per: 6, flat: .1, seed: 3 },
  raintree: { h: 9.8, r: 7.2, base: 5.2, tips: 58, limbs: 8, tw: .38, card: 1.85, per: 6, flat: .75, seed: 5 },
  tree: { h: 8.2, r: 2.9, base: 2.7, tips: 34, limbs: 6, tw: .18, card: 1.4, per: 6, flat: 0, seed: 11 },
  airy: { h: 9.4, r: 2.7, base: 3.6, tips: 26, limbs: 6, tw: .14, card: 1.35, per: 5, flat: 0, seed: 17 },
  small: { h: 4.9, r: 2.1, base: 1.3, tips: 24, limbs: 5, tw: .11, card: 1.15, per: 6, flat: .1, seed: 23 },
}
function grow(sp) {
  const r = rng(sp.seed), wood = new Mesh3(), leaf = new Mesh3(), mid = (sp.h + sp.base) / 2, hh = (sp.h - sp.base) / 2, C = V((r() - .5) * .5, mid, (r() - .5) * .5), bark = '#6b5a45'
  const tips = []; for (let i = 0; i < sp.tips; i++) { const u = 1 - 2 * (i + .5) / sp.tips, a = i * 2.39996 + r() * .5, q = Math.sqrt(1 - u * u), k = .62 + .34 * r() ** .6, lump = 1 + .16 * Math.sin(a * 2 + sp.seed) + .1 * Math.sin(a * 5 + u * 4); let y = u * hh * k; if (sp.flat) y = THREE.MathUtils.lerp(y, hh * (.55 - .75 * (q * k) ** 2 + (r() - .5) * .35), sp.flat); tips.push(V(C.x + Math.cos(a) * q * sp.r * k * lump, C.y + y, C.z + Math.sin(a) * q * sp.r * k * lump)) }
  const seg = (a, b, r0, r1, n = 5) => wood.tube(a.toArray(), b.toArray(), r0, bark, r1, n), curve = (a, b, r0, r1, lift, steps, n) => { const c = a.clone().lerp(b, .5); c.y += lift; let p = a, pts = [a]; for (let i = 1; i <= steps; i++) { const t = i / steps, q = a.clone().multiplyScalar((1 - t) ** 2).addScaledVector(c, 2 * t * (1 - t)).addScaledVector(b, t * t); seg(p, q, r0 + (r1 - r0) * (i - 1) / steps, r0 + (r1 - r0) * t, n); p = q; pts.push(q) } return pts }
  const fork = V(C.x * .4, sp.base + (sp.flat > .5 ? -1.4 : .3), C.z * .4), top = V(C.x, sp.flat > .5 ? fork.y + .6 : mid + hh * .35, C.z); seg(V(0, -.7, 0), V(0, .25, 0), sp.tw * 1.55, sp.tw * 1.15, 8); const stem = curve(V(0, .25, 0), fork, sp.tw * 1.15, sp.tw * .85, 0, 3, 8).concat(curve(fork, top, sp.tw * .8, sp.tw * .3, 0, 3, 6))
  const limbs = Array.from({ length: sp.limbs }, () => []); for (const t of tips) limbs[Math.floor(((Math.atan2(t.z - C.z, t.x - C.x) / Math.PI / 2 + 1) % 1) * sp.limbs)].push(t)
  for (const L of limbs) { if (!L.length) continue; const c = L.reduce((a, b) => a.add(b), V(0, 0, 0)).multiplyScalar(1 / L.length), from = stem[Math.min(stem.length - 2, 3 + Math.floor(r() * 2))], pts = curve(from, c, sp.tw * .55, sp.tw * .2, sp.flat > .5 ? .2 : -.35, 3, 5); for (const t of L) { const s = pts.reduce((a, b) => a.distanceTo(t) < b.distanceTo(t) ? a : b); curve(s, t, sp.tw * .2, .018, .12, 2, 3) } }
  for (const t of tips) { const out = t.clone().sub(C).setY((t.y - C.y) * (sp.r / hh) * .6).normalize()
    for (let i = 0; i < sp.per; i++) { const d = out.clone().multiplyScalar(.75).add(V(r() - .5, r() * .9 - .35, r() - .5).multiplyScalar(1.9)).normalize(), side = d.clone().cross(V(r() - .5, 1, r() - .5)).normalize().applyAxisAngle(d, r() * 6.28), s = sp.card * (.75 + r() * .45), b = t.clone().addScaledVector(d, -s * .22), e = b.clone().addScaledVector(d, s), bend = V(0, -s * .1, 0), w = s * .5, at = leaf.n.length
      const A = b.clone().addScaledVector(side, -w), B = b.clone().addScaledVector(side, w), D = e.clone().addScaledVector(side, w).add(bend), E = e.clone().addScaledVector(side, -w).add(bend); leaf.quad(A, B, D, E, [0, 0, 1, 0, 1, 1, 0, 1], new THREE.Color('#fff'))
      for (let k = at; k < leaf.n.length; k += 3) { const p = V(leaf.p[k], leaf.p[k + 1], leaf.p[k + 2]), n = p.clone().sub(C); n.y = n.y * (sp.r / hh) * .8 + sp.r * .3; const deep = clamp(n.length() / sp.r, 0, 1.15), low = clamp((p.y - sp.base) / (sp.h - sp.base), 0, 1), v = (.58 + .5 * deep ** 1.6) * (.84 + .26 * low); n.y += sp.r * .55; n.normalize(); leaf.n[k] = n.x; leaf.n[k + 1] = n.y; leaf.n[k + 2] = n.z; leaf.c[k] = leaf.c[k + 1] = leaf.c[k + 2] = v } } }
  return { wood: wood.build(), leaf: leaf.build() }
}
// Placed at uv_vertex, which both the lit and the shadow shader have. Turns the quad to the viewer and picks the matching picture.
// One material serves every species: the instance matrix holds the size, and the red of the instance colour also carries the picture's row (+2 per row).
const FACE = `#include <uv_vertex>
  float row = floor(instanceColor.r * .5);
  mat4 iM = modelMatrix * instanceMatrix; vec3 eye = -(transpose(mat3(viewMatrix)) * viewMatrix[3].xyz); vec2 toEye = normalize(eye.xz - iM[3].xz + 1e-4);
  float az = atan(toEye.x, toEye.y) - atan(-iM[0].z, iM[0].x); vec2 dL = vec2(sin(az), cos(az)), rL = vec2(dL.y, -dL.x);
  float view = mod(floor(az / 6.2831853 * ${VIEWS}. + .5), ${VIEWS}.); vMapUv = vec2((view + uv.x) / ${VIEWS}., (row + uv.y) / uRows);`
const BEGIN = 'vec3 transformed = vec3(rL.x * position.x, position.y, rL.y * position.x);'
export function buildTrees(renderer, sprig, barkMat) {
  const keys = Object.keys(SPECIES), rows = keys.length, rt = new THREE.WebGLRenderTarget(VIEWS * CELL, rows * CELL, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }), scene = new THREE.Scene(), out = {}, leafMat = pictured(foliage(pbr(.7, { map: sprig, vertexColors: true, alphaTest: .42, side: THREE.DoubleSide })))
  const enc = m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <colorspace_fragment>', 'gl_FragColor = vec4(sqrt(gl_FragColor.rgb), 1.);') }; return m }, bLeaf = enc(new THREE.MeshBasicMaterial({ map: sprig, vertexColors: true, alphaTest: .42, side: THREE.DoubleSide })), bWood = enc(new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(.95, 1, 1.25) }))
  const old = { t: renderer.getRenderTarget(), c: renderer.getClearColor(new THREE.Color()), a: renderer.getClearAlpha(), auto: renderer.autoClear, sh: renderer.shadowMap.autoUpdate }
  renderer.setRenderTarget(rt); renderer.setClearColor(new THREE.Color(0, 0, 0), 0); renderer.clear(); renderer.autoClear = false; renderer.shadowMap.autoUpdate = false
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute([-.8, -.1, .6, .8, -.1, .6, .6, 1, .5, -.6, 1, .5], 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); q.setIndex([0, 1, 2, 0, 2, 3]); q.boundingSphere = new THREE.Sphere(V(0, .5, 0), 1.13); q.boundingBox = new THREE.Box3(V(-1, 0, -1), V(1, 1, 1))
  keys.forEach((k, row) => { const sp = SPECIES[k], g = grow(sp); g.leaf.computeBoundingBox(); const b = g.leaf.boundingBox, H = b.max.y + .15, half = Math.max(Math.hypot(Math.max(-b.min.x, b.max.x), 0), Math.max(-b.min.z, b.max.z)) * 1.08, lm = new THREE.Mesh(g.leaf, bLeaf), wm = new THREE.Mesh(g.wood, bWood), cam = new THREE.OrthographicCamera(-half, half, H, 0, .1, 80); scene.add(lm, wm)
    for (let v = 0; v < VIEWS; v++) { const a = v / VIEWS * Math.PI * 2; cam.position.set(Math.sin(a) * 40, 0, Math.cos(a) * 40); cam.lookAt(0, 0, 0); rt.viewport.set(v * CELL, row * CELL, CELL, CELL); rt.scissor.set(v * CELL, row * CELL, CELL, CELL); rt.scissorTest = true; renderer.setRenderTarget(rt); renderer.render(scene, cam) }
    scene.remove(lm, wm)
    out[k] = { near: [[g.wood, barkMat], [g.leaf, leafMat]], size: [half, H], row, tris: (g.wood.attributes.position.count + g.leaf.attributes.position.count) / 3 } })
    const m = pbr(.9, { map: rt.texture, alphaTest: .4, side: THREE.DoubleSide }); foliage(m); const leafy = m.onBeforeCompile
    m.onBeforeCompile = s => { leafy(s); s.uniforms.uRows = { value: rows }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uRows;').replace('#include <uv_vertex>', FACE).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(rL.x * normal.x + dL.x * normal.z, normal.y, rL.y * normal.x + dL.y * normal.z) * vec3(length(iM[0].xyz), length(iM[1].xyz), length(iM[2].xyz));').replace('#include <begin_vertex>', BEGIN).replace('#include <color_vertex>', '#include <color_vertex>\nvColor.r -= row * 2.;')
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `vec4 pic = texture2D(map, vMapUv); vec2 px = vMapUv * vec2(${VIEWS * CELL}., ${rows * CELL}.); float lod = max(0., log2(max(length(dFdx(px)), length(dFdy(px))))); pic.rgb /= max(pic.a, .05); diffuseColor *= vec4(pic.rgb * pic.rgb, pic.a * (1. + lod * .3));`) } // keep crowns full when they get small
    m.customProgramCacheKey = () => 'pic'
    const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: rt.texture, alphaTest: .4, side: THREE.DoubleSide }); dm.onBeforeCompile = s => { s.uniforms.uRows = { value: rows }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uRows;').replace('#include <uv_vertex>', FACE).replace('#include <begin_vertex>', BEGIN) }; dm.customProgramCacheKey = () => 'picd'
  rt.scissorTest = false; renderer.setRenderTarget(old.t); renderer.setClearColor(old.c, old.a); renderer.autoClear = old.auto; renderer.shadowMap.autoUpdate = old.sh
  out.pic = [q, m, dm]; out.atlas = rt; return out
}
