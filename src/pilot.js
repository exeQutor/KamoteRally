// Rides the route by itself: right-hand lane, slows for bends and for traffic ahead.
import { clamp, ridingLine } from './ground.js'
export function pilot(g, b, traffic = [], top = 22) {
  let R = 1e9; for (let d = 0; d < 16; d += 2) { const q = g.at(b.along + d), k = Math.abs(q.k); if (k > .02) R = Math.min(R, 1 / k * g.stretch(b.along + d, ridingLine(q.w))) }
  const m = g.stretch(b.along + 3, ridingLine(g.at(b.along).w)), a = g.at(b.along + Math.min(5 + b.v * .75, Math.max(3.2, R * .8)) / m), /* look less far ahead in tight bends, so it does not cut them */  o = ridingLine(a.w), tx = a.x - a.tz * o - b.x, tz = a.z + a.tx * o - b.z
  let e = Math.atan2(tx, tz) - b.th; e = Math.atan2(Math.sin(e), Math.cos(e))
  let vt = top; for (let d = 0; d < 90; d += 4) { const q = g.at(b.along + d), k = Math.abs(q.k) / Math.max(.3, 1 - q.k * ridingLine(q.w)); vt = Math.min(vt, Math.sqrt(4 / Math.max(k, .001) + 5 * d)) }
  for (const c of traffic) if (c.on && c.dir > 0 && c.s > b.along - c.T.len / 2 && c.s - b.along < 80) { const room = g.gap(b.along, Math.max(c.s, b.along), ridingLine(g.at(b.along).w)) - c.T.len / 2 - 5; vt = Math.min(vt, Math.max(0, c.v + room * .4), Math.sqrt(c.v * c.v + 7 * Math.max(0, room))) }
  if (b.along > g.length - 40) vt = 0
  const yaw = 2 * b.v * Math.sin(-e) / Math.hypot(tx, tz), steer = b.v < 4 ? -e * 2 : Math.atan(yaw * b.v / 9.81) / .72
  return { throttle: clamp((vt - b.v) * .5, 0, 1), brake: vt < .2 ? clamp(.35 + b.v * .3, 0, 1) : clamp((b.v - vt - .5) * .3, 0, 1) /* hold still behind a stopped jeepney */, rear: 0, steer: clamp(steer, -1, 1) }
}
