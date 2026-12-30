import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises'
import { loadGround } from '../src/ground.js'; import { pilot } from '../src/pilot.js'; import { Bike } from '../src/bike.js'
const get = async (f, k) => { const b = await readFile(new URL('../' + f, import.meta.url)); return k === 'json' ? JSON.parse(b) : b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }
const g = await loadGround(get)
test('terrain never pokes through the road on the 3 m mesh', () => {
  let worst = -9
  for (let s = 0; s < g.length; s += 7) { const a = g.at(s)
    for (const f of [-1, 0, 1]) { const x = a.x - a.tz * a.w * f * .98, z = a.z + a.tx * a.w * f * .98, i = Math.floor(x / 3) * 3, j = Math.floor(z / 3) * 3
      for (const [u, v] of [[0, 0], [3, 0], [0, 3], [3, 3]]) worst = Math.max(worst, g.height(i + u, j + v) - g.surface(x, z).y) } }
  console.log('highest terrain corner over road', worst.toFixed(2)); assert.ok(worst < 1.2)
})
test('bike performance is believable', () => {
  const flat = Object.create(g); flat.surface = () => ({ y: 0, kind: 'road', p: { ms: -1 } })
  const b = new Bike(flat); let t = 0; while (b.v < 27.78 && t < 20) { b.update(1 / 120, { throttle: 1, brake: 0, rear: 0, steer: 0 }); t += 1 / 120 }
  let d = 0, t100 = t; while (b.v > 0) { d += b.v / 120; b.update(1 / 120, { throttle: 0, brake: 1, rear: 0, steer: 0 }) }
  console.log('0-100', t100.toFixed(1), 's; 100-0', d.toFixed(0), 'm'); assert.ok(t100 > 3 && t100 < 6 && d > 34 && d < 55)
})
for (let q = 0; q < 4; q++) test(`autopilot rides quarter ${q + 1} without falling`, () => {
  const b = new Bike(g), A = 10 + q * g.length / 4, Bz = Math.min((q + 1) * g.length / 4 + 10, g.length - 60); b.reset(A); let t = 0, off = 0, jump = 0, crashes = 0, was = 0, where = []
  while (b.along < Bz && t < 1500) { const y = b.y, dt = 1 / 60; b.update(dt, pilot(g, b, [], 25)); t += dt; jump = Math.max(jump, Math.abs(b.y - y))
    if (b.crash && !was) crashes++; was = b.crash; const p = g.probe(b.x, b.z); if (p.me > 0) { off += dt; if (where.at(-1) !== Math.round(b.along / 50) * 50) where.push(Math.round(b.along / 50) * 50) } }
  console.log(`q${q + 1}: ${(t / 60).toFixed(1)} min, off-road ${off.toFixed(1)} s at ${where.slice(0, 12)}, biggest step ${jump.toFixed(2)} m, crashes ${crashes}`)
  assert.ok(b.along >= Bz && crashes === 0 && jump < .5)
})
test('road surface has no steps, lengthwise or sideways', () => {
  const bad = new Map(); let worst = 0
  for (const f of [-1.15, -.9, -.5, 0, .5, .9, 1.15]) { let q = null
    for (let s = 2; s < g.length - 2; s += .5) { const a = g.at(s), o = a.w * f, x = a.x - a.tz * o, z = a.z + a.tx * o, y = g.surface(x, z).y
      if (q) { const d = Math.hypot(x - q.x, z - q.z), step = Math.abs(y - q.y) - d * .3; if (d < 1 && step > .06) { const k = (s / 1000).toFixed(2); bad.set(k, Math.max(bad.get(k) ?? 0, +step.toFixed(2))) } worst = Math.max(worst, d < 1 ? step : 0) } q = { x, z, y } } }
  console.log('surface steps', bad.size, [...bad].sort((a, b) => b[1] - a[1]).slice(0, 14).join(' | ')); assert.ok(worst < .15)
})
test('no building stands on the main road', () => {
  let bad = 0; for (const b of g.world.buildings) for (let i = 0; i < b.p.length; i++) { const [ax, az] = b.p[i], [bx, bz] = b.p[(i + 1) % b.p.length]; for (let t = 0; t < 1; t += .1) if (g.probe(ax + (bx - ax) * t, az + (bz - az) * t).me < .4) { bad++; i = 99; break } }
  console.log('buildings', g.world.buildings.length, 'on road', bad); assert.equal(bad, 0)
})
