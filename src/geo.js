// Small mesh builder: merges coloured parts into one geometry.
import * as THREE from 'three'
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _w = new THREE.Vector3()
export class Mesh3 {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = [] }
  add(g, color = '#fff', pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
    _m.compose(_v.set(...pos), _q.setFromEuler(_e.set(...rot)), _w.set(...scale)); g = g.index ? g.toNonIndexed() : g.clone(); g.applyMatrix4(_m)
    const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv?.array; _c.set(color)
    for (let i = 0; i < P.length; i += 3) { this.p.push(P[i], P[i + 1], P[i + 2]); this.n.push(N[i], N[i + 1], N[i + 2]); this.u.push(U ? U[i / 3 * 2] : 0, U ? U[i / 3 * 2 + 1] : 0); this.c.push(_c.r, _c.g, _c.b) }
    return this
  }
  box(w, h, d, color, pos, rot) { return this.add(new THREE.BoxGeometry(w, h, d), color, pos, rot) }
  cyl(r1, r2, h, color, pos, rot, seg = 14) { return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), color, pos, rot) }
  ball(r, color, pos, scale = [1, 1, 1], rot, seg = 14) { return this.add(new THREE.SphereGeometry(r, seg, Math.ceil(seg * .7)), color, pos, rot, scale) }
  tube(a, b, r, color, r2 = r, seg = 10) { // capsule-like rod between two points
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r2, r, d.length(), seg)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return this.add(g, color, A.add(B).multiplyScalar(.5).toArray())
  }
  limb(a, b, r, color, r2 = r) { this.tube(a, b, r, color, r2, 12); this.ball(r, color, a, undefined, undefined, 10); return this.ball(r2, color, b, undefined, undefined, 10) }
  // side profile [[z,y],...] extruded across x, tapered above `belt`
  side(pts, width, color, { bevel = .05, belt = 99, taper = 0, x = 0, noseTaper = 0 } = {}) {
    const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])))
    let g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 8 })
    g.translate(0, 0, -(width - bevel * 2) / 2); g.rotateY(-Math.PI / 2) // shape x -> z
    const P = g.attributes.position, zs = pts.map(p => p[0]), zm = (Math.max(...zs) + Math.min(...zs)) / 2, zh = (Math.max(...zs) - Math.min(...zs)) / 2
    for (let i = 0; i < P.count; i++) { const y = P.getY(i), z = P.getZ(i), k = Math.abs((z - zm) / zh); P.setX(i, P.getX(i) * (1 - Math.max(0, y - belt) * taper) * (1 - noseTaper * k ** 5) + x) }
    g.computeVertexNormals(); return this.add(g, color)
  }
  tri(a, b, c, uv, col) { // raw triangle with flat normal
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize(); let k = 0
    for (const v of [a, b, c]) { this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); this.u.push(uv[k++], uv[k++]); this.c.push(col.r, col.g, col.b) }
  }
  quad(a, b, c, d, uv, col) { this.tri(a, b, c, [uv[0], uv[1], uv[2], uv[3], uv[4], uv[5]], col); this.tri(a, c, d, [uv[0], uv[1], uv[4], uv[5], uv[6], uv[7]], col) }
  get empty() { return !this.p.length }
  build() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n)
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.u, 2)); g.setAttribute('color', f(this.c, 3)); return g
  }
}
const PI = Math.PI
// smooth tube through rings [x, y, z, half-width, half-depth]; colour may change per ring
export function loft(m, rings, color, seg = 14) {
  const P = [], I = [], cols = [], n = rings.length, v = r => new THREE.Vector3(r[0], r[1], r[2]), X = new THREE.Vector3(1, 0, 0)
  rings.forEach((r, i) => { const t = v(rings[Math.min(i + 1, n - 1)]).sub(v(rings[Math.max(i - 1, 0)])).normalize(), a = X.clone().addScaledVector(t, -t.x).normalize(), b = t.clone().cross(a); for (let k = 0; k < seg; k++) { const q = k / seg * 2 * PI, w = v(r).addScaledVector(a, Math.cos(q) * r[3]).addScaledVector(b, Math.sin(q) * r[4]); P.push(w.x, w.y, w.z) } })
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const a = i * seg + k, b = i * seg + (k + 1) % seg; I.push(a, b, a + seg, b, b + seg, a + seg) }
  for (const [i, f] of [[0, 1], [n - 1, 0]]) { const c = P.length / 3; P.push(...rings[i].slice(0, 3)); for (let k = 0; k < seg; k++) { const a = i * seg + k, b = i * seg + (k + 1) % seg; f ? I.push(c, b, a) : I.push(c, a, b) } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const at = m.c.length; m.add(g, Array.isArray(color) ? color[0] : color)
  if (Array.isArray(color)) { const q = new THREE.Color(); let j = at; for (let i = 0; i < I.length; i += 6) { q.set(color[Math.min(Math.floor(i / 6 / seg), color.length - 1)]); for (let e = 0; e < 6 && j < m.c.length; e++) { m.c[j++] = q.r; m.c[j++] = q.g; m.c[j++] = q.b } } }
  return m
}
