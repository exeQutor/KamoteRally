// What the rider hears around them: each sound comes from its own place, louder when near, to the left or right as it really is.
import { clamp, lerp, smooth } from './ground.js'
const ENGINE = { underbone: 'single', scooter: 'single', tricycle: 'single', truck: 'diesel', jeepney: 'diesel', sedan: 'car', suv: 'car', pickup: 'diesel' }, FULL = { single: .8, diesel: .7, car: .5 }, VOICES = 5, HEAR = 95
export class Ambience {
  constructor(ctx, out) {
    this.C = ctx; this.out = out; this.buf = {}; this.loop = {}; this.ready = false
    this.cars = new Map(); this.time = 0; this.next = { bird: 2, crow: 4 }; this.playing = 0; this.log = {};
    const keep = ([k, d, loop]) => { const b = ctx.createBuffer(1, d.length, ctx.sampleRate); b.copyToChannel(d, 0); loop ? this.loop[k] = b : (this.buf[k] ??= []).push(b) }
    const w = new Worker(new URL('./voices-worker.js', import.meta.url), { type: 'module' }) // on its own thread, so the ride does not stutter
    w.onmessage = ({ data }) => { if (data) return keep(data); w.terminate(); this.bugs = this.source(this.loop.cicada, true); this.bugs.g.gain.value = 0; this.bugs.s.start(); this.ready = true }; w.onerror = e => { console.warn('No roadside sounds:', e.message); w.terminate() }; w.postMessage(ctx.sampleRate)
  }
  source(buffer, loop) { const C = this.C, s = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain(), p = C.createStereoPanner(); s.buffer = buffer; s.loop = loop; f.type = 'lowpass'; f.frequency.value = 16000; s.connect(f).connect(g).connect(p).connect(this.out); return { s, f, g, p } }
  place(b, x, z, near) { const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz) - b.th; return { d, pan: -Math.sin(a) * .85 * smooth(d / 4), gain: near / (near + d) * clamp((HEAR + 25 - d) / 30, 0, 1), cut: 14000 * Math.exp(-d / 55) + 900 } }
  say(kind, at, level, rate = 1) { // one short sound; at most ten at a time
    if (this.playing >= 10 || at.gain * level < .004) return false; const q = this.source(this.buf[kind][Math.random() * 3 | 0], false); q.s.playbackRate.value = rate * (.94 + Math.random() * .12); q.f.frequency.value = at.cut; q.g.gain.value = at.gain * level; q.p.pan.value = clamp(at.pan, -1, 1); this.playing++; q.s.onended = () => { this.playing--; q.p.disconnect() }; q.s.start(); this.log[kind] = (this.log[kind] ?? 0) + 1; return true
  }
  toot(at) { const C = this.C, t = C.currentTime, g = C.createGain(), p = C.createStereoPanner(), f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.min(3200, at.cut); p.pan.value = clamp(at.pan, -1, 1); const v = .2 * at.gain; g.gain.setValueAtTime(0, t); for (const [a, b] of [[0, .13], [.2, .5]]) { g.gain.setTargetAtTime(v, t + a, .008); g.gain.setTargetAtTime(0, t + b, .02) } const os = [370, 466].map(h => { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = h; o.connect(f); o.start(t); o.stop(t + .8); return o }); f.connect(g).connect(p).connect(this.out); os[1].onended = () => p.disconnect(); this.log.horn = (this.log.horn ?? 0) + 1 }
  traffic(b, list) {
    const C = this.C, t = C.currentTime, near = list.filter(c => c.on && Math.hypot(c.x - b.x, c.z - b.z) < HEAR).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z)).slice(0, VOICES)
    for (const [c, q] of this.cars) if (!near.includes(c)) { q.g.gain.setTargetAtTime(0, t, .12); q.s.stop(t + .7); q.s.onended = () => q.p.disconnect(); this.cars.delete(c) }
    for (const c of near) { const kind = ENGINE[c.type]; let q = this.cars.get(c); const at = this.place(b, c.x, c.z, 5); if (!q) { q = this.source(this.loop[kind], true); q.g.gain.value = 0; q.p.pan.value = clamp(at.pan, -1, 1); q.s.start(t, Math.random()); this.cars.set(c, q) }
      const dx = c.x - b.x, dz = c.z - b.z, d = at.d || 1, away = ((Math.sin(c.th) * c.v - Math.sin(b.th) * b.v) * dx + (Math.cos(c.th) * c.v - Math.cos(b.th) * b.v) * dz) / d, k = clamp(c.v / c.T.vmax, 0, 1.2)
      q.s.playbackRate.setTargetAtTime((lerp(.45, 1.35, k) + (c.id % 5) * .03) * (1 - clamp(away, -60, 60) / 343), t, .08); q.g.gain.setTargetAtTime(FULL[kind] * at.gain * (.55 + .45 * k), t, .08); q.f.frequency.setTargetAtTime(at.cut, t, .1); q.p.pan.setTargetAtTime(clamp(at.pan, -1, 1), t, .08)
      if (c.fill) { if (c.halt && !c.tooted) { c.tooted = true; this.toot(at) } else if (!c.halt) c.tooted = false } }
  }
  update(dt, b, world, list) { // called about ten times a second
    if (!this.ready) return
    const T = this.time += dt, t = this.C.currentTime, A = world.animals, wood = world.forest(b.x, b.z), town = world.people.town(b.along), chance = perSecond => Math.random() < perSecond * dt; this.traffic(b, list)
    this.bugs.g.gain.setTargetAtTime(.22 * smooth((wood - .15) * 2) * (1 - town * .7) * (.55 + .45 * Math.sin(T * .13)), t, .8); this.bugs.p.pan.setTargetAtTime(.5 * Math.sin(T * .07), t, 1)
    if (T > this.next.bird) { const kind = Math.random() < .3 + town * .5 ? 'sparrow' : Math.random() < .7 ? 'bulbul' : 'dove', q = Math.random() * 6.28, d = 12 + Math.random() * 35; this.next.bird = T + 1.2 + Math.random() * (town > .5 ? 7 : 4); this.say(kind, this.place(b, b.x + Math.sin(q) * d, b.z + Math.cos(q) * d, 9), kind === 'dove' ? .22 : .12) }
    for (const p of A.around(b.along, 90)) { const at = this.place(b, p.x, p.z, 6), T2 = A.time
      if (p.kind < 2) { if (p.fall && !p.yelped) { p.yelped = true; p.hush = T2 + 4; this.say('bark', at, .6, 2.1) } else if (!p.fall) p.yelped = false; if (at.d > 60 || T2 < (p.hush ?? 0)) continue; const running = p.run > 0 && p.v > 3; if (running || at.d < 16 && p.act !== 'lie' && chance(.2)) { p.hush = T2 + (running ? .55 + Math.random() * .8 : 3 + Math.random() * 6); if (this.say('bark', at, .6, 1.75 - p.size * .8)) p.bark = T2 } }
      else if (p.size < .5) { if (at.d < 14 && chance(.3)) this.say('peep', at, .1) }
      else if (p.flee > 1.3 && !p.cried) { p.cried = true; this.say('squawk', at, .36) } else { if (!p.flee) p.cried = false; if (p.kind === 3) { if (T > this.next.crow && chance(.07)) { this.next.crow = T + 7 + Math.random() * 9; if (this.say('crow', { ...at, gain: Math.max(at.gain, .06) }, .45)) p.crow = T2 } } else if (at.d < 22 && chance(.16)) this.say('cluck', at, .22) } }
  }
}
