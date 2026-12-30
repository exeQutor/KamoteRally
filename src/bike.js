// Adventure bike dynamics: engine, gearbox, brakes with load transfer, lean-to-turn, tyre grip.
import { clamp, lerp, ridingLine } from './ground.js'
const G = 9.81, M = 305, L = 1.56, CGH = .66, CGB = .76, R = .335
const RATIO = [0, 13.2, 9.0, 6.9, 5.6, 4.75, 4.15], IDLE = 1300, RED = 9000
const MU = { road: 1.0, side: .9, shoulder: .75, dirt: .6 }
const torque = rpm => { const x = rpm / 1000; return rpm > RED ? 0 : clamp(42 + 17 * x - 1.35 * x * x, 0, 96) }
export class Bike {
  constructor(ground) { this.g = ground; this.assists = true; this.auto = true; this.reset(6) }
  reset(s) {
    const a = this.g.at(s), off = ridingLine(a.w)
    Object.assign(this, { x: a.x - a.tz * off, z: a.z + a.tx * off, th: Math.atan2(a.tx, a.tz), v: 0, lean: 0, leanV: 0, steer: 0, input: 0, gear: 1, rpm: IDLE, pitch: 0, dive: 0, vy: 0, crash: 0, crashSide: 1, over: 0, shift: 0, wheel: 0, air: false, along: s, acc: 0, slip: 0, throttle: 0, kind: 'road', vx: 0, vz: 0, om: 0, flip: 0, flipV: 0, touch: 0 })
    this.y = this.g.surface(this.x, this.z).y
  }
  fall(side) { if (!this.crash) { this.crash = 1e-3; this.crashSide = side || 1; this.vx = Math.sin(this.th) * this.v; this.vz = Math.cos(this.th) * this.v; this.om = 0; this.flipV = 0 } }
  gearUp() { if (this.gear < 6) { this.gear++; this.shift = .16 } }
  gearDown() { if (this.gear > 1 && this.v / R * RATIO[this.gear - 1] * 9.55 < RED + 300) { this.gear--; this.shift = .14 } }
  update(dt, c) { // c: throttle 0..1, brake 0..1, rear 0..1, steer -1..1 (right +)
    const fx = Math.sin(this.th), fz = Math.cos(this.th)
    const sf = this.g.surface(this.x + fx * .8, this.z + fz * .8), sr = this.g.surface(this.x - fx * .76, this.z - fz * .76)
    const kind = this.kind = this.air ? 'air' : sr.kind, mu = MU[kind] ?? 0
    if (sr.p.main || sr.p.ms >= 0) this.along = sr.p.ms * this.g.ds
    if (this.crash) {
      this.crash += dt; const sp = Math.hypot(this.vx, this.vz), left = Math.max(0, sp - (this.air ? 0 : 6.5) * dt), q = sp ? left / sp : 0; this.vx *= q; this.vz *= q; this.v = left
      this.om *= Math.exp(-2.2 * dt); this.th += this.om * dt; this.flipV -= 15 * dt; this.flip += this.flipV * dt; if (this.flip < 0) this.flip = this.flipV = 0 // the back wheel lifts, then drops
      this.lean = lerp(this.lean, 1.45 * this.crashSide, 1 - Math.exp(-(this.flip > .05 ? 2.5 : 7) * dt)); this.rpm = lerp(this.rpm, 0, dt * 3); this.throttle = 0; this.acc = -6
      if (this.crash > 3.2 && this.v < .1 || this.crash > 7) return this.reset(this.along)
    } else {
      this.throttle = lerp(this.throttle, c.throttle, 1 - Math.exp(-9 * dt)); this.shift = Math.max(0, this.shift - dt)
      const wheelRpm = this.v / R * RATIO[this.gear] * 9.55
      this.rpm = lerp(this.rpm, Math.max(wheelRpm, IDLE + this.throttle * (this.gear === 1 && this.v < 6 ? 2600 : 0)), 1 - Math.exp(-14 * dt))
      if (this.auto && !this.shift) {
        const up = lerp(3900, 8300, this.throttle ** 1.5), dn = lerp(2100, 4700, this.throttle ** 1.5)
        if (wheelRpm > up) this.gearUp(); else if (this.gear > 1 && wheelRpm < dn) this.gearDown()
      }
      // longitudinal
      const grade = (sf.y - sr.y) / L, tl = Math.tan(this.lean), lat = Math.min(1, Math.abs(tl) / Math.max(mu, .01))
      const room = Math.sqrt(Math.max(.02, 1 - Math.min(lat, .99) ** 2))
      let drive = this.shift || this.air ? 0 : this.throttle * torque(this.rpm) * RATIO[this.gear] / R * .93 / M
      if (this.throttle < .05 && !this.air) drive -= clamp((this.rpm - IDLE) / RED, 0, 1) * 9 * RATIO[this.gear] / 13 * (this.v > .5 ? 1 : 0)
      const rearLoad = (L - CGB) / L * G, pull = this.assists ? mu * room * (rearLoad + 1.5) : 1e3
      const wheelie = G * CGB / CGH * .92; drive = Math.min(drive, pull, wheelie)
      let front = c.brake * 8.6, rear = Math.max(c.rear, c.brake * .7) * 3.6
      if (this.assists) { front = Math.min(front, mu * room * 8.8); rear = Math.min(rear, mu * room * 3.4) }
      const brake = this.air ? 0 : Math.min(front + rear * .45, G * (L - CGB) / CGH * .97)
      const drag = .5 * 1.2 * .5 * this.v * this.v / M, roll = kind === 'dirt' ? .7 : .14
      const a = drive - drag - G * grade / Math.hypot(1, grade)
      let nv = this.v + a * dt; const stop = (brake + roll) * dt
      nv = Math.abs(nv) <= stop ? 0 : nv - Math.sign(nv) * stop
      if (c.back && this.touch > 0 && this.v < .3 && !this.air) nv = Math.max(-1.1, Math.min(this.v, 0) - 2 * dt) // walk it backwards, away from what it touched
      this.acc = lerp(this.acc, (nv - this.v) / dt, 1 - Math.exp(-10 * dt)); this.v = clamp(nv, -1.5, 70)
      // lateral
      const k = Math.abs(c.steer) > Math.abs(this.input) ? 2.6 : 4.2
      this.input += clamp(c.steer - this.input, -k * dt, k * dt)
      const fast = clamp((this.v - 2.5) / 4, 0, 1), maxLean = Math.atan(mu * (this.assists ? .94 : 1.06))
      const want = this.input * maxLean * fast, w = 7.5 / (1 + this.v / 40)
      if (!this.air) { this.leanV += ((want - this.lean) * w * w - 1.7 * w * this.leanV) * dt; this.lean += this.leanV * dt }
      const slow = this.v * Math.tan(this.input * .55) / L, quick = G * Math.tan(this.lean) / Math.max(this.v, 2.5)
      const yaw = this.air ? 0 : lerp(slow, quick, fast)
      this.th -= yaw * dt
      this.steer = lerp(this.steer, clamp(lerp(this.input * .55, Math.atan(L * yaw / Math.max(this.v, 1)) - this.leanV * .05, fast), -.6, .6), 1 - Math.exp(-12 * dt))
      // grip used by braking/driving + cornering
      const longi = (front + rear * .45 + Math.max(0, drive)) / G / Math.max(mu, .01)
      const use = this.air ? 0 : Math.hypot(longi * .9, Math.tan(this.lean) / Math.max(mu, .01)); this.slip = clamp((use - .85) * 3, 0, 1)
      this.over = use > 1.06 && Math.abs(this.lean) > .2 && this.v > 4 ? this.over + dt : 0
      if (this.over > .28) this.fall(Math.sign(this.lean))
    }
    if (this.crash) { this.x += this.vx * dt; this.z += this.vz * dt } else { this.x += Math.sin(this.th) * this.v * dt; this.z += Math.cos(this.th) * this.v * dt } this.wheel += this.v * dt / R
    const f2 = this.g.surface(this.x + fx * .8, this.z + fz * .8).y, r2 = this.g.surface(this.x - fx * .76, this.z - fz * .76).y, gy = (f2 + r2) / 2
    this.vy -= G * dt; let y = this.y + this.vy * dt
    if (y <= gy) { if (this.vy < -9) this.fall(1); this.vy = clamp((gy - this.y) / dt, -12, 9); y = gy; this.air = false }
    else if (y - gy < .06) { this.vy = Math.max((gy - this.y) / dt, -12); y = gy; this.air = false } else this.air = y - gy > .12
    this.y = y
    if (!this.air) this.pitch = lerp(this.pitch, Math.atan2(f2 - r2, L), 1 - Math.exp(-14 * dt))
    this.dive = lerp(this.dive, clamp(-this.acc * .007, -.05, .075), 1 - Math.exp(-7 * dt))
  }
}
