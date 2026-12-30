import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises'
import { loadGround, rng } from '../src/ground.js'; import { Bike } from '../src/bike.js'; import { Traffic } from '../src/traffic.js'; import { Impacts, spots, away, boxAway, MASS } from '../src/impact.js'
const get = async (f, k) => { const b = await readFile(new URL('../' + f, import.meta.url)); return k === 'json' ? JSON.parse(b) : b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }
const g = await loadGround(get), O = {}, SIZE = { underbone: [1.9, .7], scooter: [1.9, .7], tricycle: [2.2, 1.6], sedan: [4.4, 1.75], suv: [4.6, 1.86], pickup: [5.2, 1.86], jeepney: [6.6, 1.95], truck: [7.5, 2.3] }
const fake = () => { const v = () => ({ set() {} }); return { position: v(), rotation: v(), visible: true } }
const cars = () => new Traffic(g, type => ({ type, root: fake(), body: fake(), wheels: [], T: { len: SIZE[type][0], wid: SIZE[type][1], hgt: 1.5, wr: .3, vmax: 14, two: type === 'underbone' || type === 'scooter' } }), 28)
const run = (I, b, c, dt = 1 / 40, moving = false) => { const n = Math.max(1, Math.ceil(dt * 120), Math.ceil(Math.abs(b.v) * dt / .12)); I.gather(); for (let i = 0; i < n; i++) { const was = b.crash; b.update(dt / n, c); if (was && !b.crash) return false; I.step(dt / n) } if (moving) I.traffic.update(dt, b); I.settle(); return true }
const GO = { throttle: .6, brake: 0, rear: 0, steer: 0 }
test('nothing gets through walls, fences, poles or trees', () => {
  const r = rng(5); let worst = 0, dollIn = 0, crashes = 0, light = 0, N = 700, through = 0
  const B = g.world.buildings.filter(b => b.a > 20)
  for (let k = 0; k < N; k++) { const b = new Bike(g), T = cars(); let o
    const h = B[r() * B.length | 0], i = r() * h.p.length | 0, A = h.p[i], C = h.p[(i + 1) % h.p.length], t = .2 + r() * .6, x = A[0] + (C[0] - A[0]) * t, z = A[1] + (C[1] - A[1]) * t; away(h.p, x + (C[1] - A[1]) * 1e-4, z - (C[0] - A[0]) * 1e-4, O); const nx = O.nx, nz = O.nz, kind = k % 4
    if (kind < 2) o = { x, z, r: 200, poly: h.p }; else if (kind === 2) { const l = 4; o = { x, z, r: 5, h: 1.2, fence: true, poly: [[x - nz * l + nx * .07, z + nx * l + nz * .07], [x + nz * l + nx * .07, z - nx * l + nz * .07], [x + nz * l - nx * .07, z - nx * l - nz * .07], [x - nz * l - nx * .07, z + nx * l - nz * .07]] } } else o = { x, z, r: .1 + r() * .4 }
    const w = { solidsNear: () => [o] }, I = new Impacts(g, b, T, w), a = Math.atan2(nx, nz) + (r() - .5) * (kind === 3 ? 0 : 2.6), v = 1 + r() * 39, d = 3 + v * .1; b.x = x + Math.sin(a) * d; b.z = z + Math.cos(a) * d; b.th = a + Math.PI; b.v = v; b.y = g.surface(b.x, b.z).y
    const flat = Object.create(g); flat.surface = () => ({ y: 0, kind: 'road', p: { ms: -1 } }); b.g = flat; I.g = flat; b.y = 0; const deep = () => { let m = 0; for (const s of spots(b)) { const q = o.poly ? away(o.poly, s[0], s[1], O) : Math.hypot(s[0] - o.x, s[1] - o.z) - o.r; m = Math.max(m, s[2] - q) } return m }
    if (deep() > 0) continue; let sum = false; for (let f = 0; f < 160; f++) { if (!run(I, b, b.touch ? { ...GO, throttle: 0 } : GO)) break; worst = Math.max(worst, deep()); if (b.crash) sum = true; const D = I.doll; if (D.on && o.poly && !o.fence && away(o.poly, D.x, D.z, O) < .3) dollIn++ }
    if (!o.poly && !b.touch && !sum) through++; sum ? crashes++ : light++ }
  console.log('hits', N, 'crashes', crashes, 'light', light, 'deepest overlap', worst.toFixed(3), 'm, rider in wall', dollIn, 'missed poles', through); assert.ok(worst < .06 && dollIn === 0 && through === 0 && crashes > 300)
})
test('vehicles are solid and get pushed by their weight', () => {
  const r = rng(9); let worst = 0, dollIn = 0, n = 0, bad = 0; const moved = {}
  for (let k = 0; k < 640; k++) { const T = cars(), b = new Bike(g), type = Object.keys(MASS)[k % 8], c = T.list.find(c => c.type === type), flat = Object.create(g); flat.surface = () => ({ y: 0, kind: 'road', p: { ms: -1 } }); b.g = flat; T.list.forEach(o => { o.on = false; o.wait = 1e9 })
    const I = new Impacts(flat, b, T, { solidsNear: () => [] }), s = 3000 + r() * 30000, a = g.at(s); Object.assign(c, { on: true, s, v: k % 3 ? r() * 12 : 0, x: a.x, z: a.z, y: 0, hit: 0, knock: false, down: 0, rock: 0, th: Math.atan2(a.tx, a.tz) }); const e = r() * 6.28, v = 6 + r() * 30, d = 9; b.x = a.x + Math.sin(e) * d; b.z = a.z + Math.cos(e) * d; b.th = e + Math.PI; b.v = v; b.y = 0; b.along = s; let fell = false; const x0 = c.x, z0 = c.z
    if (!c.knock) c.knock = true, c.vx = Math.sin(c.th) * c.v, c.vz = Math.cos(c.th) * c.v, c.om = 0; const still = c.v === 0; T.g = flat
    for (let f = 0; f < 150; f++) { if (!run(I, b, b.touch ? { ...GO, throttle: 0 } : GO, 1 / 40, true)) break; fell ||= b.crash > 0; let m = 0; for (const q of spots(b)) m = Math.max(m, q[2] - boxAway(c, q[0], q[1], O)); worst = Math.max(worst, m); const D = I.doll; if (D.on && D.y < 1) for (const k of [0, -.8, .66]) if (boxAway(c, D.x + Math.sin(D.yaw) * k * Math.sin(D.turn), D.z + Math.cos(D.yaw) * k * Math.sin(D.turn), O) < -.05 && D.y + k * Math.cos(D.turn) < (c.down ? .5 : 1.2)) dollIn++; if (![b.x, b.z, b.th, c.x, c.z, c.th, D.x ?? 0].every(Number.isFinite)) bad++ }
    if (fell) { n++; if (still) (moved[type] ??= []).push(Math.hypot(c.x - x0, c.z - z0)) } }
  const avg = Object.fromEntries(Object.entries(moved).map(([k, a]) => [k, +(a.reduce((x, y) => x + y) / a.length).toFixed(2)])); console.log('crashes', n, 'deepest overlap', worst.toFixed(3), 'm, rider in vehicle', dollIn, 'moved', JSON.stringify(avg)); assert.ok(bad === 0 && worst < .3 && dollIn < 20 && n > 300 && avg.underbone > avg.sedan && avg.sedan > avg.truck)
})
test('people, animals and other riders are knocked over and get up again', () => {
  const flat = Object.create(g); flat.surface = () => ({ y: 0, kind: 'road', p: { ms: -1 } }); const out = {}
  for (const [kind, m, r, hip, fells] of [['person', 64, .2, .86, 5.5], ['dog', 17, .24, .3, 13], ['bird', 2, .13, .2, 1e9]]) for (const child of kind === 'person' ? [false, true] : [false]) for (const v of [1.5, 8, 20]) {
    const T = cars(), b = new Bike(g); T.list.forEach(o => { o.on = false; o.wait = 1e9 }); b.g = flat; Object.assign(b, { x: 0, z: 0, y: 0, th: 0, v, gear: 3 }); const w = { solidsNear: () => [] }, I = new Impacts(flat, b, T, w), p = { px: 0, pz: 0, x: .1, z: 5, seed: .3 }; let hit = 0, fell = 0, up = 0, gone = false
    for (let f = 0; f < 400; f++) { w.bodies = p.fall ? [] : [{ p, x: .1 + (kind === 'bird' ? 0 : p.px), y: 0, z: 5 + (kind === 'bird' ? 0 : p.pz), yaw: 1, kind, name: kind, size: 1, hip, r, m, fells, child }]; const ok = run(I, b, { throttle: .3, brake: 0, rear: 0, steer: 0 }); if (p.fall) { hit = 1; if (p.fall.done) { up = 1; break } } if (b.crash) fell = 1; if (!ok) gone = true; if (gone) Object.assign(b, { x: 60, z: 0, v: 0 }) }
    out[kind + (child ? ' child' : '') + ' at ' + v] = [hit, fell, up].join('') }
  console.log('hit, bike falls, gets up:', JSON.stringify(out)); for (const k in out) { const v = +k.split(' at ')[1]; if (k.includes('child')) assert.equal(out[k], '000'); else if (v === 8) assert.ok(out[k][0] === '1' && out[k][2] === '1') }
  assert.equal(out['person at 8'], '111'); assert.equal(out['dog at 8'], '101'); assert.equal(out['bird at 20'], '101')
})
test('riders come off motorcycles that go down', () => {
  const flat = Object.create(g); flat.surface = () => ({ y: 0, kind: 'road', p: { ms: -1 } }); flat.at = q => ({ ...g.at(q), y: 0 }); const T = cars(), b = new Bike(g), c = T.list.find(c => c.type === 'underbone' && c.dir > 0); T.g = flat; T.list.forEach(o => { o.on = false; o.wait = 1e9 }); const a = g.at(9000)
  c.seat = { visible: true }; c.dolls = [{ visible: false }, { visible: false }]; c.T.ride = {}; Object.assign(c, { on: true, s: 9000, x: a.x, z: a.z, y: 0, v: 6, th: Math.atan2(a.tx, a.tz), hit: 0, knock: false, down: 0, rock: 0, lat: T.lane(c), dwell: 0, halt: null, pref: 1 }); Object.assign(b, { g: flat, along: 9000, x: a.x - a.tx * 5 - a.tz * T.lane(c), z: a.z - a.tz * 5 + a.tx * T.lane(c), y: 0, th: c.th, v: 18 })
  const I = new Impacts(flat, b, T, { solidsNear: () => [] }); for (let f = 0; f < 40; f++) run(I, b, GO, 1 / 40, true); assert.ok(I.dolls.length === 2 && !c.seat.visible && c.down); for (let f = 0; f < 60; f++) run(I, b, GO, 1 / 40, true); assert.ok(I.dolls.every(D => D.down && D.y < .4)); b.reset(9000); T.clearNear(b, 25); I.gather(); assert.ok(I.dolls.length === 0 && c.seat.visible)
})
