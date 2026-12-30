import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises'
import { loadGround } from '../src/ground.js'; import { Bike } from '../src/bike.js'; import { Traffic } from '../src/traffic.js'; import { Impacts } from '../src/impact.js'
const get = async (f, k) => { const b = await readFile(new URL('../' + f, import.meta.url)); return k === 'json' ? JSON.parse(b) : b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }
const g = await loadGround(get), flat = Object.create(g); flat.surface = () => ({ y: 0, kind: 'road', p: { ms: -1 } }); flat.at = q => ({ ...g.at(q), y: 0 }); const OFF = { throttle: 0, brake: 0, rear: 0, steer: 0 }
const fake = () => { const v = () => ({ set() {} }); return { position: v(), rotation: v(), visible: true } }
// The same loop as in main.js. what: a car, a person, a dog or a wall seen at an angle; a second car drives by, far enough away to have nothing to do with it
function ride(what, v, fps, stops = true) {
  const b = new Bike(flat), T = new Traffic(flat, type => ({ type, root: fake(), body: fake(), wheels: [], T: { len: 4.4, wid: 1.75, hgt: 1.5, wr: .3, vmax: 14 } }), 2), [c, far] = T.list, a = g.at(9000), dir = Math.atan2(a.tx, a.tz); T.list.forEach(o => { o.on = false; o.wait = 1e9 })
  Object.assign(b, { along: 9000, x: a.x, z: a.z, y: 0, th: dir, v, gear: 3 }); const ahead = d => [a.x + a.tx * d, a.z + a.tz * d], w = { solidsNear: () => [], bodies: [] }, [x, z] = ahead(5), p = { px: 0, pz: 0, seed: .3 }
  Object.assign(far, { on: true, s: 9100, x: a.x + 200, z: a.z, y: 0, v: 9, th: dir, knock: true, vx: 9, vz: 0, om: 0, down: 0, lean: 0, hit: 0 })
  if (what === 'car') Object.assign(c, { on: true, s: 9005, x: ahead(8)[0], z: ahead(8)[1], y: 0, v: 0, th: dir + 1.2, knock: true, vx: 0, vz: 0, om: 0, down: 0, lean: 0, hit: 0 })
  if (what === 'wall') { const n = [-Math.cos(dir), Math.sin(dir)], f = [Math.sin(dir + .2), Math.cos(dir + .2)], m = [a.x + a.tx * 4, a.z + a.tz * 4]; w.solidsNear = () => [{ x: m[0], z: m[1], r: 90, poly: [[m[0] - f[0] * 60, m[1] - f[1] * 60], [m[0] + f[0] * 60, m[1] + f[1] * 60], [m[0] + f[0] * 60 + n[0] * 5, m[1] + f[1] * 60 + n[1] * 5], [m[0] - f[0] * 60 + n[0] * 5, m[1] - f[1] * 60 + n[1] * 5]] }] }
  const I = new Impacts(flat, b, T, w), freezes = []; let left = 0, still = 0, moved = 0, others = 0
  for (let f = 0; f < fps * 1.6; f++) { const d = 1 / fps / Math.ceil(24 / fps), parts = Math.ceil(24 / fps)
    for (let k = 0; k < parts; k++) { I.gather(); if (what === 'person' || what === 'dog') w.bodies = p.fall ? [] : [{ p, x: x + p.px, y: 0, z: z + p.pz, yaw: 1, kind: what, name: what, size: 1, hip: .8, r: .2, m: what === 'dog' ? 17 : 64, fells: what === 'dog' ? 13 : 5.5 }]; I.gather()
      const n = Math.max(1, Math.ceil(d * 120), Math.ceil(Math.abs(b.v) * d / .12)), at = [far.x, c.x, c.z]; let all = true
      for (let i = 0; i < n; i++) { const q = [b.x, b.z, b.th, b.lean, p.fall?.x, p.fall?.y], was = I.stop, h = stops ? I.wait(d / n) : d / n; if (was) { left += d / n - h; if (!I.stop) { freezes.push(+(left * 1000).toFixed(2)); left = 0 } if (h < d / n) { still++; if (!h && [b.x, b.z, b.th, b.lean, p.fall?.x, p.fall?.y].some((e, j) => e !== q[j])) moved++ } } if (!h) continue; all = false; b.update(h, OFF); I.step(h) }
      T.update(d, b); I.settle(); if (all && I.held.has(c) && (c.x !== at[1] || c.z !== at[2])) moved++; if (all && far.x !== at[0]) others++ } }
  return { freezes, still, moved, others, crash: b.crash > 0, x: b.x, z: b.z, c: [c.x, c.z], p: p.fall && [p.fall.x, p.fall.z] }
}
test('hit stop: 40 ms for a light hit, 90 ms for a heavy one, at any frame rate', () => {
  for (const fps of [20, 60, 144]) for (const [what, v, ms, crash] of [['car', 14, 90, true], ['person', 12, 90, true], ['dog', 8, 40, false], ['wall', 9, 40, false]]) {
    const r = ride(what, v, fps); assert.deepEqual([r.freezes[0], r.crash], [ms, crash], `${what} at ${fps} fps: ${JSON.stringify(r)}`); assert.equal(r.moved, 0); assert.ok(r.freezes.length <= 2, `${what} stutters: ${r.freezes}`); if (fps > 60) assert.ok(r.others > 0) }
})
test('hit stop only delays a hit and does not change where it ends', () => {
  let worst = 0; for (const [what, v] of [['car', 14], ['person', 12], ['dog', 8], ['wall', 9]]) { const free = ride(what, v, 144, false), held = ride(what, v, 144), t = held.freezes.reduce((a, b) => a + b, 0) / 1000, gap = Math.hypot(free.x - held.x, free.z - held.z); worst = Math.max(worst, gap - v * t); assert.equal(free.crash, held.crash) }
  console.log('beyond the delay itself', worst.toFixed(2), 'm'); assert.ok(worst < .3)
})
