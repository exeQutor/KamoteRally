// Traffic on the main road: keeps right, follows the car ahead, slows for bends, reacts to the rider.
import { clamp, lerp } from './ground.js'
const MIX = [['underbone', 21], ['scooter', 18], ['sedan', 11], ['suv', 10], ['pickup', 6], ['truck', 12], ['jeepney', 16], ['tricycle', 6]]
export class Traffic {
  constructor(ground, make, count = 26) { this.g = ground; this.list = []; const bag = MIX.flatMap(([k, n]) => Array(n).fill(k)); for (let i = 0; i < count; i++) { const v = make(bag[(i * 37 + 11) % bag.length], i); this.list.push({ ...v, id: i, dir: i % 2 ? 1 : -1, s: 0, v: 0, on: false, lean: 0, wait: i * .12, spin: 0, off: 0 }); v.root.visible = false } }
  // Leave out the parts of distant vehicles that would cover only a pixel or two
  trim(eye, least, low) {
    for (const c of this.list) if (c.on) { c.bits ??= (() => { const l = []; c.root.updateWorldMatrix(true, true); c.root.traverse(m => { if (m.isMesh) { m.geometry.boundingSphere ?? m.geometry.computeBoundingSphere(); l.push([m, m.geometry.boundingSphere.radius * m.matrixWorld.getMaxScaleOnAxis(), m.castShadow]) } }); return l })()
      const d = Math.hypot(c.root.position.x - eye.x, c.root.position.z - eye.z); for (const [m, r, dark] of c.bits) { m.layers.mask = r > d * least ? 1 : 0; m.castShadow = dark && (!low || r > .4) } } }
  clear() { this.list.forEach((c, i) => { c.on = false; c.root.visible = false; c.wait = i * .03; c.fresh = true }) }
  clearNear(b, r) { for (const c of this.list) if (c.on && (c.knock || Math.hypot(c.x - b.x, c.z - b.z) < r)) { c.on = false; c.root.visible = false; c.wait = 1 } }
  lane(c) { const w = this.g.at(c.s).w, two = c.T.two; return w > 5 ? w * (c.id % 4 < 2 ? .26 : .7) : two ? w * .68 : w * .5 }
  spawn(c, ps) {
    const near = c.fresh ? 45 : 330, d = near + Math.random() * (c.fresh ? 380 : 170), s = ps + (Math.random() < (c.dir > 0 ? .55 : .85) ? d : -d); c.fresh = false
    if (s < 15 || s > this.g.length - 15) return false; for (const o of this.list) if (o.on && o.dir === c.dir && Math.abs(o.s - s) < 22) return false
    c.s = s; c.v = c.T.vmax * .6; c.on = true; c.root.visible = true; c.pref = .8 + Math.random() * .35; c.lat = this.lane(c); c.hit = 0; c.knock = false; c.down = c.rock = 0; c.halt = c.last = null; c.dwell = 0; c.fill?.(2 + Math.random() * 10 | 0); return true
  }
  // Jeepneys pull over at stops. Gives the speed allowed by the next stop; `stops` is the People object, if there is one.
  halt(c, dt) {
    if (c.dwell > 0) { c.dwell -= dt; c.clock += dt; while (c.riders.length && c.riders[0][0] <= c.clock) c.fill(c.load + c.riders.shift()[1]); if (c.dwell <= 0) c.halt = null; return 0 }
    const ahead = st => (st.s + c.dir * 2.4 - c.s) * c.dir
    if (!c.halt) for (const st of this.stops.stopsNear(c.s + c.dir * 45)) { const d = ahead(st); if (st.o !== c.dir || st === c.last || d < 32 || d > 60 || this.list.some(o => o.on && o.halt === st)) continue; c.last = st; if (this.stops.wanted(st, c.load)) { c.halt = st; st.hail = true } }
    if (!c.halt) return 99; const d = ahead(c.halt); if (d < .5) { const r = this.stops.arrive(c.halt, c); c.dwell = r.time; c.riders = r.riders; c.clock = 0; return 0 } return Math.sqrt(2 * 1.3 * d)
  }
  update(whole, bike) {
    const g = this.g, ps = bike.along, pf = g.at(ps), plat = (bike.x - pf.x) * -pf.tz + (bike.z - pf.z) * pf.tx, pv = bike.v * (Math.sin(bike.th) * pf.tx + Math.cos(bike.th) * pf.tz)
    const lying = []; for (const D of [this.doll, ...this.dolls ?? []]) if (D?.on && D.size > .5 && D.kind !== 'bird') { const p = g.probe(D.x, D.z); if (p.ms < 0 || p.me > .5) continue; const s = p.ms * g.ds, a = g.at(s); lying.push([s, (D.x - a.x) * -a.tz + (D.z - a.z) * a.tx]) } // people on the road: stop for them
    let active = 0; const cap = ps < 6000 ? 1 : ps > g.length - 5000 ? .8 : .6
    for (const c of this.list) {
      const dt = whole - Math.min(whole, this.held?.(c) ?? 0); if (c.on && !dt) { active++; continue } // hit stop: stands still for a moment
      if (!c.on) { if ((c.wait -= dt) < 0 && c.id < this.list.length * cap && !this.spawn(c, ps)) c.wait = .4; if (!c.on) continue }
      if (Math.abs(c.s - ps) > 560 || c.s < 8 || c.s > g.length - 8) { c.on = false; c.root.visible = false; c.wait = Math.random() * 2; continue }
      active++; if (c.knock) { // hit by the bike: slides with its brakes on, and stays where it stops
        const f = [Math.sin(c.th), Math.cos(c.th)], v = Math.hypot(c.vx, c.vz), k = v ? Math.max(0, v - (c.down ? 5.5 : 7) * dt) / v : 0; c.vx *= k; c.vz *= k; c.om *= Math.exp(-(c.down ? 2 : 4) * dt); if (Math.abs(c.om) < .02) c.om = 0
        c.x += c.vx * dt; c.z += c.vz * dt; c.th += c.om * dt; c.v = Math.max(0, c.vx * f[0] + c.vz * f[1]); const p = g.probe(c.x, c.z); if (p.ms >= 0) { c.s = p.ms * g.ds; const a = g.at(c.s); c.lat = c.dir * ((c.x - a.x) * -a.tz + (c.z - a.z) * a.tx) } c.y = g.surface(c.x, c.z).y
        c.rockT = (c.rockT ?? 0) + dt; c.lean = lerp(c.lean, c.down * 1.38, 1 - Math.exp(-6 * dt)); c.root.position.set(c.x, c.y, c.z); c.root.rotation.set(-Math.atan(g.at(c.s).grade * c.dir), c.th, 0, 'YXZ'); c.body.rotation.z = c.lean + (c.rock ?? 0) * Math.cos(c.rockT * 11) * Math.exp(-c.rockT * 3); c.spin += c.v * dt / c.T.wr; for (const w of c.wheels) w.rotation.x = c.spin; continue }
      if (c.crowd) c.crowd.visible = Math.abs(c.s - ps) < 170; const slow = c.fill && this.stops ? this.halt(c, dt) : 99, lane = c.halt && (c.dwell > 0 || Math.abs(c.halt.s - c.s) < 30) ? g.at(c.s).w - .3 : this.lane(c)
      let vt = c.T.vmax * c.pref * (c.s < 2200 ? .75 : 1); for (const q of [2, 12, 26, 44]) { const k = Math.abs(g.at(c.s + c.dir * q).k) / g.stretch(c.s + c.dir * q, c.dir * c.lat); vt = Math.min(vt, Math.sqrt((c.T.two ? 3.2 : 2.3) / Math.max(k, .001) + 2 * 1.8 * q)) }
      const gr = g.at(c.s).grade * c.dir; if (c.type === 'truck' || c.type === 'jeepney') vt *= clamp(1 - Math.max(0, gr) * 3.2, .4, 1)
      vt = Math.min(vt, slow); let gap = 1e9, lv = 0; const look = (s, lat, v, len, wid) => { const d = g.gap(c.s, s, c.dir * c.lat) - (len + c.T.len) / 2; if (d > -c.T.len && d < gap && Math.abs(lat - c.dir * c.lat) < (wid + c.T.wid) / 2 + .25) { gap = d; lv = v } }
      for (const o of this.list) if (o !== c && o.on && (o.s - c.s) * c.dir > 0 && Math.abs(o.s - c.s) < 70) look(o.s, o.dir * o.lat, o.v * o.dir * c.dir, o.T.len + (o.dwell > 0 ? 3 : 0), o.T.wid) // leave room behind an open jeepney
      if ((ps - c.s) * c.dir > 0 && Math.abs(ps - c.s) < 70) look(ps, plat, pv * c.dir, 2.2, .9); for (const [s, l] of lying) if ((s - c.s) * c.dir > 0 && Math.abs(s - c.s) < 70) look(s, l, 0, 2, 1.6)
      const want = 2.5 + c.v * 1.2 + c.v * (c.v - lv) / (2 * Math.sqrt(1.6 * 2.6)), a = 1.6 * (1 - (c.v / Math.max(vt, .5)) ** 4 - (gap < 1e8 ? (Math.max(want, 1) / Math.max(gap, .4)) ** 2 : 0))
      if (c.hit > 0) { c.hit -= dt; c.v = Math.max(0, c.v - 7 * dt) } else c.v = Math.max(0, c.v + (c.dwell > 0 ? -4 : clamp(a, -7, 1.8)) * dt)
      c.s += c.dir * c.v * dt / g.stretch(c.s, c.dir * c.lat); c.lat = lerp(c.lat, lane, 1 - Math.exp(-dt * .8))
      const p = g.at(c.s), o = c.dir * c.lat; c.x = p.x - p.tz * o; c.z = p.z + p.tx * o; c.y = p.y; const th = Math.atan2(p.tx * c.dir, p.tz * c.dir); c.th = th
      c.root.position.set(c.x, c.y, c.z); c.root.rotation.set(-Math.atan(p.grade * c.dir), th, 0, 'YXZ')
      const bend = c.v * c.v * p.k * c.dir / 9.81; c.lean = lerp(c.lean, c.T.two ? Math.atan(bend) : -bend * .06, 1 - Math.exp(-5 * dt)); c.body.rotation.z = c.lean
      c.spin += c.v * dt / c.T.wr; for (const w of c.wheels) w.rotation.x = c.spin
    }
    this.active = active
  }
}
