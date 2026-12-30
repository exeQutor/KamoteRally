// Solid objects: keeps the bike, a thrown rider and knocked vehicles out of walls, poles, trees, guardrails and each other, and works out the push of each hit.
// Seen from above, everything is a set of circles (bike, rider), boxes (vehicles) or outlines (walls). No rendering code, so it also runs in Node tests.
import { clamp, lerp, smooth } from './ground.js'
export const MASS = { underbone: 190, scooter: 200, tricycle: 380, sedan: 1250, suv: 1800, pickup: 1850, jeepney: 2900, truck: 6500 }
const M = 305, I = 115, RAIL = .88 // bike with rider: mass, resistance to spinning; guardrail face, metres outside the road edge
const NAMES = { suv: 'SUV', underbone: 'motorcycle' }
// How far point (x, z) is from an outline (negative inside), with the direction straight out of it
export function away(p, x, z, out) {
  let ins = false, best = 1e9, nx = 1, nz = 0
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const ax = p[i][0], az = p[i][1], bx = p[j][0], bz = p[j][1]; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) ins = !ins
    const ux = bx - ax, uz = bz - az, t = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz + 1e-9), 0, 1), dx = x - ax - ux * t, dz = z - az - uz * t, d = Math.hypot(dx, dz); if (d < best) { best = d; if (d > 1e-6) { nx = dx / d; nz = dz / d } else { const l = Math.hypot(ux, uz) || 1; nx = uz / l; nz = -ux / l } }
  }
  out.nx = ins ? -nx : nx; out.nz = ins ? -nz : nz; return out.d = ins ? -best : best
}
export function boxAway(c, x, z, out) { // the same for a vehicle
  const s = Math.sin(c.th), k = Math.cos(c.th), dx = x - c.x, dz = z - c.z, f = dx * s + dz * k, r = -dx * k + dz * s, L = c.T.len / 2, W = c.T.wid / 2, qf = Math.abs(f) - L, qr = Math.abs(r) - W; let a, b, d
  if (qf < 0 && qr < 0) { if (qf > qr) { a = Math.sign(f) || 1; b = 0; d = qf } else { a = 0; b = Math.sign(r) || 1; d = qr } } else { const u = Math.max(qf, 0), v = Math.max(qr, 0); d = Math.hypot(u, v) || 1e-9; a = u / d * Math.sign(f); b = v / d * Math.sign(r) }
  out.nx = a * s - b * k; out.nz = a * k + b * s; return out.d = d
}
const PTS = [[-.8, .16], [.66, .18], [0, .32]], BODY = { size: 1, hip: .95, low: .17, pts: PTS, turn: 0, spin: 0, slope: 0, down: false, speed: 9, age: 0, rest: 0, up: 0, done: false }
// Hit stop: how long the bike and whatever it hit stand still, in seconds. A heavy hit is one that throws the rider, or a hard knock after that; the rest of the world, the particles, the sound and the camera go on.
export const STOP = { light: .04, heavy: .09, least: 1.2, hard: 4.5, again: .3 } // least and hard: speed of the knock in m/s that counts as light and heavy; again: seconds without contact before the next one counts, so scraping along a wall never stutters
const O = {}, AT = {}, SPOTS = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]
// The three circles that stand for the bike; they move to the side it lies on after a fall
export function spots(b) {
  const f = [Math.sin(b.th), Math.cos(b.th)], lie = b.crash ? Math.sin(b.lean) : 0, o = lie * .45, x = b.x - f[1] * o, z = b.z + f[0] * o, k = Math.abs(lie)
  ;[[.84, .27, .42], [0, .42, .52], [-.86, .3, .45]].forEach(([a, r, R], i) => { const q = SPOTS[i]; q[0] = x + f[0] * a; q[1] = z + f[1] * a; q[2] = lerp(r, R, k) }); return SPOTS
}
export class Impacts {
  constructor(ground, bike, traffic, world, tell = () => {}) { Object.assign(this, { g: ground, b: bike, traffic, world, tell, near: [], marks: [], doll: { on: false }, dolls: [], bang: 0, thud: 0, stop: 0, spent: 0, calm: 9, since: 9, held: new Set() }); traffic.held = c => this.held.has(c) ? this.spent : 0; traffic.doll = this.doll; traffic.dolls = this.dolls }
  // Things close enough to matter in the next moment; call once a frame
  gather() {
    this.spent = 0; if (!this.stop) this.held.clear()
    const drop = D => { if (D.car && (!D.car.on || !D.car.knock)) { if (D.mesh) D.mesh.visible = false; if (D.car.seat) D.car.seat.visible = true; D.car.thrown = false; return true } if (D.p && Math.hypot(D.x - this.b.x, D.z - this.b.z) > 220) { D.p.fall = null; D.p.px = D.p.pz = 0; return true } }
    if (this.dolls.some(drop)) this.dolls = this.traffic.dolls = this.dolls.filter(D => !drop(D)); for (const D of this.dolls) if (D.speed > .02 || !D.down) D.near = this.world.solidsNear(D.x, D.z).filter(o => !o.open && Math.hypot(D.x - o.x, D.z - o.z) < o.r + 4)
    const b = this.b, seen = new Set(), pick = (x, z, m) => { for (const o of this.world.solidsNear(x, z)) if (!o.open && Math.hypot(x - o.x, z - o.z) < o.r + m) seen.add(o) }; pick(b.x, b.z, 3 + Math.abs(b.v) * .15); if (this.doll.on) pick(this.doll.x, this.doll.z, 5); this.near = [...seen]; this.doll.near = this.near; this.folk = (this.world.bodies ?? []).filter(e => !e.gone && Math.hypot(e.x - b.x, e.z - b.z) < 9); this.cars = this.traffic.list.filter(c => c.on && Math.hypot(c.x - b.x, c.z - b.z) < 30) }
  rail(x, z, r, out) { // the guardrail, where there is one: pushes back to the side you are on
    const g = this.g, i0 = Math.round(this.b.along / g.ds), R = this.world.rails; if (!R) return 1e9; let any = false; for (let i = i0 - 16; i <= i0 + 16 && !any; i += 4) any = R[0][i] || R[1][i]; if (!any) return 1
    const p = g.probe(x, z), i = Math.round(p.ms); if (i < 0 || Math.abs(p.me - RAIL) > r + .02) return 1e9; const a = g.at(p.ms * g.ds), s = (x - a.x) * -a.tz + (z - a.z) * a.tx > 0 ? 1 : -1; if (!R[s > 0 ? 1 : 0][i]) return 1
    const q = p.me < RAIL ? -s : s; out.nx = -a.tz * q; out.nz = a.tx * q; return out.d = Math.abs(p.me - RAIL)
  }
  // ---- hit stop
  pause(heavy, target) { if (heavy ? this.since < STOP.again : this.calm < STOP.again) return; if (heavy) this.since = 0; this.stop = Math.max(this.stop, heavy ? STOP.heavy : STOP.light); this.held.add(target); this.spent = 1e9 } // the target sits out the rest of this step as well
  wait(dt) { // takes the time that is left standing still out of dt, and returns what remains to move in
    if (!this.stop) return dt; const u = Math.min(this.stop, dt); this.stop = this.stop - u < 1e-6 ? 0 : this.stop - u; this.spent += u; this.fly(u, true); return dt - u < 1e-6 ? 0 : dt - u }
  release() { this.stop = 0; this.held.clear() }
  step(dt) {
    this.calm += dt; this.since += dt; const b = this.b; b.touch = Math.max(0, (b.touch ?? 0) - dt)
    for (let pass = 0; pass < 2; pass++) for (const q of spots(b)) {
      for (const c of this.cars) if (Math.abs(c.x - b.x) + Math.abs(c.z - b.z) < 14 && boxAway(c, q[0], q[1], O) < q[2]) this.hit(q, O, c, NAMES[c.type] ?? c.type)
      for (const o of this.near) { if (o.poly) away(o.poly, q[0], q[1], O); else { const dx = q[0] - o.x, dz = q[1] - o.z, l = Math.hypot(dx, dz) || 1e-6; O.nx = dx / l; O.nz = dz / l; O.d = l - o.r } if (O.d < q[2]) this.hit(q, O, null, o.name ?? (o.fence ? 'fence' : o.poly ? 'building' : 'post')) }
      if (this.rail(q[0], q[1], q[2], O) < q[2]) this.hit(q, O, null, 'guardrail')
      for (const e of this.folk) this.strike(q, e)
    }
    this.fly(dt)
  }
  hit(q, { nx, nz, d }, c, name) {
    const b = this.b, deep = q[2] - d, fx = Math.sin(b.th), fz = Math.cos(b.th), px = q[0] - nx * d - b.x, pz = q[1] - nz * d - b.z
    b.x += nx * deep; b.z += nz * deep; for (const s of SPOTS) { s[0] += nx * deep; s[1] += nz * deep } b.touch = 6
    const vx = b.crash ? b.vx : fx * b.v, vz = b.crash ? b.vz : fz * b.v, om = b.crash ? b.om : 0, free = c?.knock
    const cx = c ? b.x + px - c.x : 0, cz = c ? b.z + pz - c.z : 0, ovx = c ? free ? c.vx + c.om * cz : Math.sin(c.th) * c.v : 0, ovz = c ? free ? c.vz - c.om * cx : Math.cos(c.th) * c.v : 0
    const rx = vx + om * pz - ovx, rz = vz - om * px - ovz, vn = rx * nx + rz * nz; if (vn >= 0) return
    const fell = b.crash
    const tx = -nz, tz = nx, vt = rx * tx + rz * tz, hard = -vn + Math.abs(vt) * .1, side = nx * -fz + nz * fx
    if (this.marks.length < 6) this.marks.push({ x: b.x + px, y: b.y, z: b.z + pz, nx, nz, vx, vz, hard: -vn, slide: Math.abs(vt), name, car: c }) // for the dust, sparks and marks
    if (!b.crash && hard < (name === 'guardrail' ? 4.5 : 3.5)) { if (-vn > STOP.least) this.pause(false, c); this.calm = 0 // a light touch: slide along it, or stop against it
      const k = c ? 1.05 : 1.1, wx = vx - vn * nx * k, wz = vz - vn * nz * k, nv = wx * fx + wz * fz; if (Math.abs(nv) > 1) { const a = Math.atan2(wx * Math.sign(nv), wz * Math.sign(nv)) - b.th; b.th += Math.atan2(Math.sin(a), Math.cos(a)) * .5 }
      b.v = nv; if (c) { c.hit = Math.max(c.hit, .8); if (free) this.push(c, cx, cz, vn * nx * 90, vn * nz * 90) } if (b.v < .5) this.tell(null); return }
    if (!b.crash) { // the crash itself; the top of the bike falls away from what it hit
      const v = Math.hypot(vx, vz), front = Math.abs(nx * fx + nz * fz); b.fall(Math.abs(side) > .12 ? Math.sign(side) : b.lean < 0 ? -1 : 1); b.flipV = q === SPOTS[0] ? clamp(-vn * front * .3, 0, 4.6) : 0; this.throw(vx, vz, v, -vn); this.tell(name) }
    if (!fell || -vn > STOP.least) this.pause(!fell || -vn > STOP.hard, c); this.calm = 0
    // equal and opposite push at the point of contact, with some scraping friction
    if (c && !free && (-vn > .8)) { c.knock = true; c.vx = Math.sin(c.th) * c.v; c.vz = Math.cos(c.th) * c.v; c.om = 0 }
    const m = c ? MASS[c.type] : Infinity, J = c ? m * (c.T.len ** 2 + c.T.wid ** 2) / 12 : Infinity, soft = (x, z) => { const u = pz * x - px * z, w = cz * x - cx * z; return 1 / M + u * u / I + 1 / m + w * w / J }
    const jn = -vn * 1.18 / soft(nx, nz), jt = clamp(-vt / soft(tx, tz), -.35 * jn, .35 * jn), jx = nx * jn + tx * jt, jz = nz * jn + tz * jt
    b.vx += jx / M; b.vz += jz / M; b.om = clamp(b.om + (pz * jx - px * jz) / I, -7, 7); if (c?.knock) this.push(c, cx, cz, -jx, -jz); this.bang = Math.max(this.bang, clamp((-vn - 1) / 14, 0, 1))
  }
  push(c, cx, cz, jx, jz) { const m = MASS[c.type], ox = c.vx, oz = c.vz; c.vx += jx / m; c.vz += jz / m; c.om = clamp(c.om + (cz * jx - cx * jz) / (m * (c.T.len ** 2 + c.T.wid ** 2) / 12), -5, 5); const a = (jx * -Math.cos(c.th) + jz * Math.sin(c.th)) / m; c.rock = clamp((c.rock ?? 0) + a * .07, -.12, .12); c.rockT = 0; if (c.T.two && !c.down && Math.hypot(jx, jz) / m > 1.2) c.down = Math.sign(a) || 1; if (!c.thrown && (c.down || c.T.ride && Math.hypot(jx, jz) / m > 4)) this.eject(c, ox, oz) }
  // The rider comes off: keeps most of the speed, goes over the bars in a frontal hit
  throw(vx, vz, v, vn) {
    const b = this.b; Object.assign(this.doll, { ...BODY, on: true, x: b.x, y: b.y + 1.05, z: b.z, vx: vx * .82, vz: vz * .82, vy: clamp(vn * .24, .6, 3.6), yaw: v > 1 ? Math.atan2(vx, vz) : b.th, goal: vn > 8 ? Math.PI * 1.5 : -Math.PI / 2, near: this.near, s: b.along }) }
  // Another rider (and passenger) leaves their bike, somewhere between its old speed and its new one
  eject(c, ovx, ovz) {
    c.thrown = true; if (c.seat) c.seat.visible = false; const fx = Math.sin(c.th), fz = Math.cos(c.th), vx = lerp(ovx, c.vx, .6), vz = lerp(ovz, c.vz, .6), v = Math.hypot(vx, vz), on = vx * fx + vz * fz >= 0
    ;(c.dolls ?? [null]).forEach((mesh, k) => this.dolls.push({ ...BODY, on: true, car: c, mesh, x: c.x - fx * (.15 + k * .5), z: c.z - fz * (.15 + k * .5), y: c.y + 1 + k * .05, vx: vx * (1 - k * .15) - fz * k * .8, vz: vz * (1 - k * .15) + fx * k * .8, vy: clamp(v * .2, .8, 3), yaw: c.th + k * .3, spin: k ? -1.2 : 1, goal: on ? v > 7 ? Math.PI * 1.5 : -Math.PI / 2 : Math.PI / 2, near: this.near }))
  }
  // Someone on foot, or an animal, is knocked over. `e` is an entry of world.bodies: where they stood in the last frame
  knock(e, vx, vz, vy) {
    const p = e.p, person = e.kind === 'person', v = Math.hypot(vx, vz), on = vx * Math.sin(e.yaw) + vz * Math.cos(e.yaw) >= 0, side = -vx * Math.cos(e.yaw) + vz * Math.sin(e.yaw) > 0 ? 1 : -1
    const D = p.fall = { ...BODY, on: true, p, kind: e.kind, size: e.size, hip: e.hip, low: person ? .125 * e.size : e.kind === 'dog' ? .13 * e.size : .1 * e.size, pts: person ? PTS : [[0, e.r]], x: e.x, y: e.y + e.hip, z: e.z, vx, vz, vy, yaw: e.yaw, spin: ((p.seed ?? 0) % 1 - .5) * Math.min(v, 6) * .8, goal: person ? on ? -Math.PI / 2 : Math.PI / 2 : side * Math.PI / 2, wait: person ? 3 + (p.seed ?? 0) % 2.5 : e.kind === 'dog' ? 1.6 : .7, near: this.near }
    p.go = null; p.wave = 0; p.run = 0; p.v = 0; if (e.kind === 'bird') p.flee = 1.6; e.gone = true; this.dolls.push(D); this.thud = Math.max(this.thud, clamp(v / 12, .1, 1) * (person ? 1 : e.kind === 'dog' ? .6 : .25))
  }
  // The bike against everyone standing about
  strike(q, e) {
    const b = this.b, dx = e.x - q[0], dz = e.z - q[1], l = Math.hypot(dx, dz) || 1e-6, R = q[2] + e.r; if (l >= R || e.gone || Math.abs(e.y - b.y) > 1.2) return
    const nx = dx / l, nz = dz / l, fx = Math.sin(b.th), fz = Math.cos(b.th), vx = b.crash ? b.vx : fx * b.v, vz = b.crash ? b.vz : fz * b.v, vn = vx * nx + vz * nz, v = Math.hypot(vx, vz)
    if (vn < 2.2 || e.child) { this.nudge(e, nx * (R - l), nz * (R - l)); return } // a slow bike only pushes them aside
    const falls = !b.crash && (vn + v) / 2 > e.fells; this.pause(falls, e.p); this.calm = 0; const m = e.m, j = vn * 1.1 / (1 / M + 1 / m), k = j / m * .85, ux = nx * .45 + vx / v * .55, uz = nz * .45 + vz / v * .55, u = Math.hypot(ux, uz) || 1, side = Math.sign(nx * fz - nz * fx) || 1
    this.knock(e, ux / u * k, uz / u * k, clamp(vn * .17, .5, 3) * (e.kind === 'bird' ? 1.3 : 1)); if (falls) { b.fall(side); this.throw(vx, vz, v, vn * .6) } this.tell(e.name)
    if (b.crash) { b.vx -= nx * j / M; b.vz -= nz * j / M; b.om = clamp(b.om + side * j / M * .5, -7, 7) } else { b.v -= j / M * Math.max(0, nx * fx + nz * fz); b.leanV += side * Math.min(j / M, 2) * .5 }
  }
  nudge(e, x, z) { e.x += x; e.z += z; if (e.kind === 'bird') { e.p.x += x; e.p.z += z; e.p.y = null } else { e.p.px += x; e.p.pz += z } }
  floor(x, z) { const q = this.g.surface(x, z); return q.p.e > 1 && this.world.surface?.(x, z, AT) ? AT.y : q.y } // off the road: the ground as it is drawn
  fly(dt, still = false) { // still: only those who have nothing to do with the hit
    const D = this.doll, b = this.b; if (still) for (const D of this.dolls) { if (this.held.has(D.car ?? D.p)) D.lag = (D.lag ?? 0) + dt } else if (!b.crash) D.on = false; else if (!D.on) { if (b.crash < .1) this.throw(b.vx, b.vz, Math.hypot(b.vx, b.vz), 0) } else this.tumble(D, dt)
    for (const D of this.dolls) { if (still && this.held.has(D.car ?? D.p)) continue; if (!D.up) this.tumble(D, dt); if (D.p && D.down && D.speed < .1) { D.rest += dt; if (D.rest > D.wait && (D.up || Math.hypot(b.x - D.x, b.z - D.z) > 1.3)) { D.up = Math.min(1, D.up + dt / (D.kind === 'person' ? 1.7 : .6)); const k = smooth(D.up); D.turn = D.goal * (1 - k); D.y = this.floor(D.x, D.z) + lerp(D.low, D.hip, k); if (D.up === 1) D.done = true } } }
    if (this.dolls.some(D => D.done)) this.dolls = this.traffic.dolls = this.dolls.filter(D => !D.done)
  }
  tumble(D, dt) { // one loose body: falls, turns over, slides, and is stopped by whatever it meets
    const b = this.b; D.age += dt; if (D.down && D.speed < .02 && D.age > 1.5 && Math.abs(D.goal - D.turn) < .01 && Math.hypot(b.x - D.x, b.z - D.z) > 2.5) return
    D.vy -= 9.81 * dt; D.x += D.vx * dt; D.z += D.vz * dt; D.y += D.vy * dt; D.yaw += D.spin * dt; if (D.down) D.spin *= Math.exp(-5 * dt); let y = this.floor(D.x, D.z) + D.low; const sx = Math.sin(D.yaw), sz = Math.cos(D.yaw), lay = D.kind === 'person' || !D.kind
    for (const [k0, R] of D.pts) { // along the body from the hips, and radius
      const k = k0 * D.size, f = lay ? k * Math.sin(D.turn) : 0, h = lay ? k * Math.cos(D.turn) : 0; let X, Z; const at = () => { X = D.x + sx * f; Z = D.z + sz * f }; at()
      const meet = (top, vx, vz) => { if (O.d >= R) return; if (D.y + h > top - .15) { if (O.d < 0) y = Math.max(y, top + D.low - h); return } // over it, or on top of it
        D.x += O.nx * (R - O.d); D.z += O.nz * (R - O.d); at(); const n = (D.vx - vx) * O.nx + (D.vz - vz) * O.nz; if (n < 0) { D.vx -= n * 1.12 * O.nx; D.vz -= n * 1.12 * O.nz; if (n < -1) { D.vx *= .8; D.vz *= .8 } if (n < -2 && D.goal > 4 && D.turn < 2) D.goal = -Math.PI / 2 } }
      const round = (x, z, r) => { const dx = X - x, dz = Z - z, l = Math.hypot(dx, dz) || 1e-6; O.nx = dx / l; O.nz = dz / l; O.d = l - r }
      if (b.crash > .5 || !b.crash && D.age > .5) for (const q of spots(b)) { round(q[0], q[1], q[2] - .12); if (O.d >= R) continue; if (b.crash) { O.d = Math.max(O.d, R - 1.5 * dt); meet(b.y + .75, b.vx, b.vz) } else { meet(b.y + 1, Math.sin(b.th) * b.v, Math.cos(b.th) * b.v); b.v -= clamp(b.v, -9 * dt, 9 * dt) } } // eased apart from a fallen bike, shoved along by a moving one
      for (const c of this.cars) if (c !== D.car && Math.abs(c.x - X) + Math.abs(c.z - Z) < 14) { boxAway(c, X, Z, O); meet(c.down ? c.y + .7 : c.y + (c.T.hgt ?? 1.5), c.knock ? c.vx : Math.sin(c.th) * c.v, c.knock ? c.vz : Math.cos(c.th) * c.v) }
      for (const o of D.near) { if (o.poly) away(o.poly, X, Z, O); else round(o.x, o.z, o.r); meet(o.h ? o.y + o.h : 1e9, 0, 0) }
      if (D.y + h < this.floor(X, Z) + 1 && this.rail(X, Z, R, O) < R) meet(1e9, 0, 0)
    }
    if (D.y <= y) { D.y = y; D.vy = D.vy < -3 ? -D.vy * .18 : 0; D.down = true; const v = Math.hypot(D.vx, D.vz), k = v ? Math.max(0, v - 6 * dt) / v : 0; D.vx *= k; D.vz *= k; if (lay) D.slope = Math.atan2(this.floor(D.x + sx * .7, D.z + sz * .7) - this.floor(D.x - sx * .5, D.z - sz * .5), 1.2) }
    D.turn += (D.goal - D.turn) * (1 - Math.exp(-(D.down ? 9 : 2.6) * dt)); D.speed = Math.hypot(D.vx, D.vz)
  }
  // Vehicles that were hit slide freely with their brakes on; call after they have moved
  settle() { for (const c of this.traffic.list) if (c.on && c.knock) { if (Math.hypot(c.vx, c.vz) > 2) for (const e of this.world.bodies ?? []) if (!e.gone && Math.abs(e.x - c.x) + Math.abs(e.z - c.z) < 9 && boxAway(c, e.x, e.z, O) < e.r) e.child ? this.nudge(e, O.nx * (e.r - O.d), O.nz * (e.r - O.d)) : this.knock(e, c.vx * .8, c.vz * .8, 1.2)
    const r = c.T.wid / 2, solid = (o) => { if (O.d >= r) return; c.x += O.nx * (r - O.d); c.z += O.nz * (r - O.d); const n = c.vx * O.nx + c.vz * O.nz; if (n < 0) { c.vx -= n * O.nx; c.vz -= n * O.nz } }
    for (const e of c.T.two ? [0] : [c.T.len / 2 - r, r - c.T.len / 2]) { const at = () => [c.x + Math.sin(c.th) * e, c.z + Math.cos(c.th) * e]; for (const o of this.world.solidsNear(c.x, c.z)) { if (o.open) continue; const [x, z] = at(); if (Math.hypot(x - o.x, z - o.z) > o.r + r) continue; if (o.poly) away(o.poly, x, z, O); else { const dx = x - o.x, dz = z - o.z, l = Math.hypot(dx, dz) || 1e-6; O.nx = dx / l; O.nz = dz / l; O.d = l - o.r } solid() } const [x, z] = at(); if (this.rail(x, z, r, O) < r) solid(); for (const o of this.traffic.list) if (o !== c && o.on && Math.hypot(o.x - c.x, o.z - c.z) < 9) { const [x, z] = at(); boxAway(o, x, z, O); solid() } } } }
}
// Moves an offset [px, pz] of p towards (x, z), no faster than `pace`
export function shift(p, x, z, pace, dt) { const ex = x - p.px, ez = z - p.pz, d = Math.hypot(ex, ez), k = d > pace * dt ? pace * dt / d : 1; p.px += ex * k; p.pz += ez * k }
// Where someone on foot (or a dog) should move to be clear of the bike: how far, and which way
export function dodge(b, x, z, out, notice = .9) { // notice: seconds of warning
  const dx = x - b.x, dz = z - b.z, vx = b.crash ? b.vx : Math.sin(b.th) * b.v, vz = b.crash ? b.vz : Math.cos(b.th) * b.v, v = Math.hypot(vx, vz), d = Math.hypot(dx, dz) || 1
  out.want = d < 1.9 ? 1.9 - d : 0; out.x = dx / d; out.z = dz / d; if (v > 1.5) { const f = (dx * vx + dz * vz) / v, s = (dx * vz - dz * vx) / v; if (f > -.5 && f < v * notice + .6 && Math.abs(s) < 1.35) { const k = s < 0 ? -1 : 1; out.want = Math.max(out.want, 1.35 - Math.abs(s)); out.x = vz / v * k; out.z = -vx / v * k } } return out.want
}
