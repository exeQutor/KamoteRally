// Vehicles from the converted models, plus riders and cargo built from shapes. Forward is +z, wheels rest on y = 0.
import * as THREE from 'three'
import { Mesh3, loft } from './geo.js'
import { rim, sit, SHIRTS, TROUSERS, DRESSES } from './body.js'
import { M, part, tint } from './models.js'
import { rng } from './ground.js'
const PI = Math.PI, K = '#15171a'
const mats = {}
const mat = (k, o) => mats[k] ??= new THREE.MeshStandardMaterial({ vertexColors: true, ...o })
const folk = (k, o) => mats[k] ??= rim(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, ...o })) // people
const trim = () => mat('trim', { roughness: .7, metalness: 0 })
const mesh = (b, m) => { const q = new THREE.Mesh(b.build(), m); q.castShadow = q.receiveShadow = true; return q }
function rider(m, o) { // person on a bike: hip, shoulder, hands, feet, all in vehicle space
  const { hip, sh, hand, foot, jacket, pants, helmet, bag } = o, A = o.accent ?? '#d9dcdd', mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), dz = sh[2] - hip[2], dy = sh[1] - hip[1]
  for (const s of [-1, 1]) { const H = [s * .1, hip[1] - .01, hip[2] + .03], F = [s * foot[0], foot[1], foot[2]], kn = [s * (foot[0] + .06), (hip[1] + foot[1]) / 2 + .16, Math.max(hip[2], foot[2]) + .33], S = [s * .185, sh[1] - .02, sh[2]], P = [s * hand[0], hand[1], hand[2]], el = [s * (hand[0] * .8 + .1), (sh[1] + hand[1]) / 2 - .06, (sh[2] + hand[2]) / 2 - .06], an = [F[0], F[1] + .1, F[2] - .02]
    loft(m, [[...H, .1, .105], [...mix(H, kn, .3), .098, .1], [...mix(H, kn, .7), .08, .082], [...mix(H, kn, .93), .07, .074], [...mix(kn, an, .06), .066, .07], [...mix(kn, an, .3), .064, .068], [...mix(kn, an, .62), .055, .058]], pants)
    loft(m, [[...mix(kn, an, .5), .064, .07], [...mix(kn, an, .8), .056, .062], [...an, .048, .058], [F[0], F[1] + .04, F[2], .047, .07], [F[0], F[1] + .02, F[2] + .02, .048, .05]], '#1b1c1e', 12).ball(.05, '#1b1c1e', [F[0], F[1] + .015, F[2] + .1], [.95, .75, 1.9]).box(.088, .022, .26, '#0f1011', [F[0], F[1] - .025, F[2] + .055])
    m.ball(.066, '#24272a', [kn[0], kn[1] + .005, kn[2] + .022], [.95, 1.15, .75])
    loft(m, [[...mix(S, [0, sh[1], sh[2]], .3), .07, .085], [...S, .073, .078], [...mix(S, el, .35), .064, .068], [...mix(S, el, .8), .056, .06], [...el, .055, .058], [...mix(el, P, .3), .053, .055], [...mix(el, P, .82), .04, .043]], [jacket, A, jacket, jacket, jacket, jacket])
    loft(m, [[...mix(el, P, .74), .047, .05], [...mix(el, P, .9), .04, .045], [...P, .045, .05]], '#17181a', 10).ball(.047, '#17181a', [P[0], P[1] + .004, P[2] + .012], [1.05, .85, 1.05]) }
  const at = (t, k = 0) => [0, hip[1] + dy * t, hip[2] + dz * t - Math.sin(t * PI) * .035 + k]
  loft(m, [[...at(-.14), .13, .11], [...at(.03), .172, .135], [...at(.25), .163, .125], [...at(.5), .178, .13], [...at(.75), .198, .135], [...at(.92), .19, .115], [...at(1.04), .115, .085], [...at(1.13, .015), .065, .068]], [pants, jacket, jacket, A, jacket, jacket, jacket], 20)
  if (bag) loft(m, [[...at(.12, -.19), .1, .06], [...at(.22, -.2), .135, .085], [...at(.7, -.2), .14, .09], [...at(.9, -.17), .1, .06]], '#23272b', 12)
  const h = [0, sh[1] + .212, sh[2] + .07]; m.tube([0, sh[1], sh[2]], h, .066, K).ball(.138, helmet, h, [.92, 1.04, 1.12], undefined, 26).ball(.125, '#10171c', [0, h[1] + .012, h[2] + .036], [.95, .6, 1.1], undefined, 24).box(.03, .012, .2, A, [0, h[1] + .146, h[2] - .02])
  if (o.adv) loft(m, [[0, h[1] + .118, h[2] + .02, .1, .02], [0, h[1] + .122, h[2] + .13, .09, .014], [0, h[1] + .1, h[2] + .225, .066, .009]], helmet, 12).ball(.085, helmet, [0, h[1] - .078, h[2] + .095], [1.02, .62, 1.05], undefined, 18).box(.075, .02, .01, K, [0, h[1] - .075, h[2] + .184])
}
export function advBike() {
  const B = M.bike, root = new THREE.Group(), body = new THREE.Group(), RAKE = .445, holder = new THREE.Group(), front = new THREE.Group(), level = new THREE.Group(); root.add(body)
  const lens = new THREE.MeshStandardMaterial({ color: '#dfe9ee', roughness: .08, emissive: '#fff2d2', emissiveIntensity: .55 }), sw = m => m.name === 'GLASS' ? lens : m
  body.add(part(B.body, sw), holder); holder.position.copy(B.front.at); holder.rotation.x = -RAKE; level.rotation.x = RAKE; holder.add(front); front.add(level); level.add(part(B.front, sw, false)) // turns around the tilted fork axis
  const wf = part(B.wf), wr = part(B.wr); wf.position.sub(B.front.at); level.add(wf); body.add(wr)
  const rm = new Mesh3(); rider(rm, { hip: [0, .91, -.2], sh: [0, 1.41, .0], hand: [.385, 1.215, .285], foot: [.19, .37, -.07], jacket: '#6d6f68', pants: '#2c2f33', helmet: '#e9e8e4', accent: '#c4502a', adv: 1 }); const man = mesh(rm, folk('cloth', { roughness: .8 })); body.add(man)
  // the same rider, stretched out, for when they come off; centred on the hips
  const dm = new Mesh3(); rider(dm, { hip: [0, -.05, 0], sh: [0, .45, .02], hand: [.55, .42, .22], foot: [.24, -.86, -.06], jacket: '#6d6f68', pants: '#2c2f33', helmet: '#e9e8e4', accent: '#c4502a', adv: 1 }); const doll = mesh(dm, folk('cloth')); doll.visible = false; doll.rotation.order = 'YXZ'
  return { root, body, front, wf, wr, man, doll, lamp: null, stop: null }
}
// size and speed per type; `kinds` are models in assets/models as [file, name, own values]
export const TYPES = {
  sedan: { wid: 1.75, vmax: 17, colors: ['#e9ebec', '#9a9fa3', '#1c1e21', '#a01d22', '#28497c', '#c9ccce'], kinds: [['cars', 'sedan'], ['cars', 'hatch'], ['cars', 'wagon'], ['cars', 'compact']] },
  suv: { wid: 1.86, vmax: 17, colors: ['#f0f0ee', '#1b1d1f', '#5c6166', '#6d1a1d', '#3d4a3c', '#b8b2a4'], kinds: [['cars', 'suv'], ['cars', 'minivan'], ['cars', 'offroad']] },
  pickup: { wid: 1.86, vmax: 17, colors: ['#eceded', '#8c1f1f', '#2a2d30', '#b35a1c', '#6f767b'], kinds: [['cars', 'pickup']] },
  jeepney: { wid: 1.95, vmax: 13, colors: ['#fff'], kinds: [0, 1, 2].map(crowd => ['jeepney', '', { crowd }]) },
  truck: { wid: 2.2, vmax: 11, colors: ['#e7e9ea', '#2d6da3', '#d1a42a', '#a5352c', '#2f7046'], kinds: [['trucks', 'box', { wid: 2.1 }], ['trucks', 'dump', { wid: 2.45, vmax: 10, load: 'gravel', colors: ['#2f7046', '#d19a1f', '#2b5d99'] }], ['trucks', 'flatbed', { load: 'sacks' }], ['trucks', 'flatbed', { load: 'crates' }]] },
  scooter: { two: 1, wid: .7, vmax: 15, colors: ['#c4262b', '#1f4f9e', '#2b2e33', '#e4e5e6', '#22824c', '#df7a1c'], kinds: [['twowheel', 'maxi', { ride: { hip: [0, .94, -.3], sh: [0, 1.43, -.17], hand: [.35, 1.16, .33], foot: [.17, .46, .14] } }], ['twowheel', 'retro', { colors: ['#8fc3c0', '#d9a441', '#e9e4d6', '#b8443c'], ride: { hip: [0, .84, -.38], sh: [0, 1.33, -.25], hand: [.33, 1.04, .3], foot: [.13, .38, .12] } }]] },
  underbone: { two: 1, wid: .7, vmax: 17, colors: ['#1d4fa8', '#b81f24', '#24272b', '#2c7a4e'], kinds: [0, 1].map(back => ['twowheel', 'bebek', { back, ride: { hip: [0, .84, -.2], sh: [0, 1.33, -.06], hand: [.29, 1.03, .24], foot: [.2, .35, -.05] } }]) },
  tricycle: { wid: 1.6, vmax: 9, colors: ['#e0b21c', '#c33327', '#2a7f4b', '#2a62ad'], kinds: [['tricycle', '', { x: .445, sidecar: 1, ride: { hip: [0, .88, -.4], sh: [0, 1.38, -.27], hand: [.3, 1.17, .22], foot: [.17, .36, -.02] } }]] },
}
const cache = {}, made = {}
const CLOTHES = [['#41618a', '#30353f', '#1c1e21'], ['#8a3a33', '#39424d', '#dfa01e'], ['#b8b4a6', '#2c3038', '#e4e5e6'], ['#26292d', '#4a5264', '#c4262b'], ['#5b7553', '#35322f', '#1c1e21']]
function people(ride, c, back) { // the rider, and on some bikes a passenger holding on behind
  const m = new Mesh3(), wear = i => { const [jacket, pants, helmet] = CLOTHES[i % CLOTHES.length]; return { jacket, accent: jacket, pants, helmet } }; rider(m, { ...ride, ...wear(c), bag: !back && c % 2 })
  if (back) rider(m, { hip: [0, .87, -.6], sh: [0, 1.36, -.5], hand: [.15, 1.0, -.2], foot: [.2, .4, -.36], ...wear(c + 2) }); return m.build()
}
const OFF = { hip: [0, -.05, 0], sh: [0, .45, .02], hand: [.55, .42, .22], foot: [.24, -.86, -.06] } // stretched out, centred on the hips: for riders who have come off
function loose(c) { const m = new Mesh3(), [jacket, pants, helmet] = CLOTHES[c % CLOTHES.length]; rider(m, { ...OFF, jacket, accent: jacket, pants, helmet }); return m.build() }
const who = (r, k) => ({ shirt: (k === 3 ? DRESSES : k > 4 ? ['#e8e8e2'] : SHIRTS)[r() * (k === 3 ? DRESSES.length : k > 4 ? 1 : SHIRTS.length) | 0], pants: k > 4 ? '#232f4d' : TROUSERS[r() * TROUSERS.length | 0], skin: .1 + r() * .75 })
const sidecar = () => sit(new Mesh3(), 6, { lean: .12 }, { ...who(rng(91), 6), x: -.22, y: .5, z: -.42, size: .7 }).build()
export const SEATS = 15
function crowd(n) { // a jeepney's driver, then passengers in the order they get on; `ends` says where each one stops, so any number can be shown
  const m = new Mesh3(), r = rng(91 + n * 17), ends = [], seats = [{ x: -.42, y: .95, z: .82 }]; for (const s of [1, -1]) for (let i = 0; i < 7; i++) seats.push({ x: s * .56, y: 1.08, z: -2.45 + i * .47 + r() * .06, yaw: -s * Math.PI / 2 + (r() - .5) * .3 }); for (let i = seats.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0;[seats[i], seats[j]] = [seats[j], seats[i]] }
  sit(m, 1, { legL: 1.25, legR: 1.2, kneeL: .95, kneeR: .9, armL: .95, armR: 1.0, elbL: .5, elbR: .45, lean: -.05 }, { ...who(r, 1), x: .42, y: .95, z: .82, size: .92 }); ends.push(m.p.length / 3)
  for (const at of seats) { const k = at.yaw === undefined ? 2 : [0, 1, 2, 3, 5, 6, 2][r() * 7 | 0]; sit(m, k, { lean: r() * .1, armR: .3 + r() * .2 }, { ...who(r, k), ...at, size: k > 4 ? .8 : .88 + r() * .06 }); ends.push(m.p.length / 3) }
  return { geo: m.build(), ends }
}
function cargo(kind) {
  const m = new Mesh3(), r = ((a = 7) => () => (a = a * 16807 % 2147483647) / 2147483647)()
  if (kind === 'gravel') { const g = new THREE.IcosahedronGeometry(1, 5), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + .05 * Math.sin(x * 9 + z * 7) + .035 * Math.sin(z * 23 + y * 17) * Math.cos(x * 19); P.setXYZ(i, x * k * 1.02, y * k * .62, z * k * 2.15) } g.computeVertexNormals(); m.add(g, '#8b8070', [0, 2.12, -1.45]) }
  else if (kind === 'sacks') for (let l = 0; l < 3; l++) for (let i = 0; i < 9 - l; i++) for (const x of [-.68, 0, .68]) m.ball(.5, ['#d8cfb4', '#cfc6ad', '#e2dbc6'][r() * 3 | 0], [x + (r() - .5) * .05, 1.12 + l * .23, -3.3 + l * .28 + i * .56 + (r() - .5) * .04], [.7, .28, .6], [0, (r() - .5) * .12, 0], 10)
  else for (let i = 0; i < 9; i++) for (const x of [-.78, -.26, .26, .78]) { const n = 2 + (r() * 2 | 0), c = ['#b3262a', '#d6a21d', '#2a6a3f'][(i / 3 | 0) % 3]; for (let l = 0; l < n; l++) m.box(.48, .29, .5, c, [x, 1.16 + l * .31, -3.25 + i * .54]).box(.4, .03, .42, '#26201c', [x, 1.31 + l * .31, -3.25 + i * .54]) }
  return m.build()
}
export function makeVehicle(type) { // each call takes the next model and colour of that type
  const n = made[type] = (made[type] ?? -1) + 1, base = TYPES[type], [file, name, own] = base.kinds[n % base.kinds.length], T = { ...base, ...own }, col = T.colors[Math.floor(n / base.kinds.length + n) % T.colors.length], set = M[file], pre = name ? name + ':' : ''
  const root = new THREE.Group(), body = new THREE.Group(), wheels = [], sw = m => m.name === name || m.name.startsWith('paint') ? tint(m, col) : m; root.add(body); body.add(part(set[pre + 'body'], sw))
  for (const k in set) if (k.startsWith(pre + 'w')) { const w = part(set[k], sw); body.add(w); wheels.push(w) }
  const who = () => folk('folk', { roughness: .7 }), add = (key, make, x = 0, m = trim()) => { const q = new THREE.Mesh(cache[key] ??= make(), m); q.position.x = x; q.castShadow = q.receiveShadow = true; body.add(q); return q }
  const d = cache['size' + file + name] ??= (() => { const s = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()); return { len: s.z, hgt: s.y, wid: Math.min(s.x, T.wid + .1), wr: wheels[0].position.y } })()
  let seat = null; const dolls = []; if (T.ride) { seat = add(`${file}${name}${T.back ?? ''}/${n % 5}`, () => people(T.ride, n % 5, T.back), T.x, who()); for (const k of T.back ? [n % 5, n % 5 + 2] : [n % 5]) { const q = new THREE.Mesh(cache['loose' + k % 5] ??= loose(k), who()); q.castShadow = q.receiveShadow = true; q.visible = false; q.rotation.order = 'YXZ'; dolls.push(q) } } if (T.sidecar) add('sidecar', sidecar); if (T.load) add(T.load, () => cargo(T.load))
  const out = { root, body, wheels, seat, dolls, T: { ...T, ...d }, type }
  if (T.crowd !== undefined) { const { geo, ends } = cache['crowd' + T.crowd] ??= crowd(T.crowd), g = new THREE.BufferGeometry(), q = new THREE.Mesh(g, who()); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); q.receiveShadow = true; q.frustumCulled = false; body.add(q); out.crowd = q; out.load = 0; out.fill = function (n) { this.load = Math.max(0, Math.min(SEATS, n)); g.setDrawRange(0, ends[this.load]) }; out.fill(6) }
  return out
}
