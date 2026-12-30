// Engine, wind and tyre sound, synthesised so there are no audio files.
import { clamp } from './ground.js'
import { Ambience } from './ambience.js'
export class Sound {
  start() {
    if (this.ctx) return this.ctx.resume(); const C = this.ctx = new AudioContext(), sr = C.sampleRate
    // two crank turns of a 270-degree parallel twin, 0.12 s = 1000 rpm at playbackRate 1
    const n = Math.round(sr * .12) * 8, b = C.createBuffer(1, n, sr), d = b.getChannelData(0), cyc = n / 8
    for (let c = 0; c < 8; c++) for (const f of [0, 270 / 720]) { const o = (c + f) * cyc | 0, amp = .85 + Math.random() * .3; for (let i = 0; i < cyc * .75; i++) { const t = i / sr; d[(o + i) % n] += amp * (Math.sin(6.283 * 62 * t) * Math.exp(-t * 34) + .55 * Math.sin(6.283 * 131 * t + 1) * Math.exp(-t * 60) + .22 * (Math.random() * 2 - 1) * Math.exp(-t * 95)) } }
    const src = (buf) => { const s = C.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s }, gain = v => { const g = C.createGain(); g.gain.value = v; return g }
    this.out = gain(.5); const limit = C.createDynamicsCompressor(); limit.threshold.value = -9; limit.knee.value = 6; limit.ratio.value = 14; limit.attack.value = .003; limit.release.value = .15; this.out.connect(limit).connect(C.destination); this.limit = limit; this.eng = src(b); this.lp = C.createBiquadFilter(); this.lp.type = 'lowpass'; this.eg = gain(0); this.eng.connect(this.lp).connect(this.eg).connect(this.out)
    const nb = C.createBuffer(1, sr * 2, sr), q = nb.getChannelData(0); for (let i = 0; i < q.length; i++) q[i] = Math.random() * 2 - 1; this.noise = nb
    const band = (type, f, Q) => { const s = src(nb), l = C.createBiquadFilter(), g = gain(0); l.type = type; l.frequency.value = f; l.Q.value = Q; s.connect(l).connect(g).connect(this.out); return { l, g } }
    this.wind = band('lowpass', 500, .4); this.skid = band('bandpass', 950, 3); this.dirt = band('bandpass', 260, .7); this.around = new Ambience(C, this.out); this.wait = 0
  }
  crash(k, soft) { // a thump, crunching metal, and a few loose bits; k is how hard, 0 to 1
    const C = this.ctx; if (!C || k < .02 || C.currentTime - (this.hitAt ?? -1) < .09) return; const t = this.hitAt = C.currentTime, v = .25 + k * .75
    const ring = (node, at, level, fade) => { const g = C.createGain(); g.gain.setValueAtTime(0, t); g.gain.setValueAtTime(level * v, t + at); g.gain.setTargetAtTime(0, t + at + .004, fade); node.connect(g).connect(this.out) }
    const o = C.createOscillator(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(38, t + .18); ring(o, 0, .9, .07); o.start(t); o.stop(t + .6)
    const noise = (type, f, Q, at, level, fade) => { const s = C.createBufferSource(), l = C.createBiquadFilter(); s.buffer = this.noise; l.type = type; l.frequency.value = f; l.Q.value = Q; s.connect(l); ring(l, at, level, fade); s.start(t + at, Math.random()); s.stop(t + at + fade * 7) }
    noise('lowpass', soft ? 420 : 900, .5, 0, .8, .05); if (soft) return; noise('bandpass', 2300, 1.2, .01, .55, .06); for (let i = 0; i < 3 + k * 4; i++) noise('bandpass', 1500 + Math.random() * 3800, 14, .05 + Math.random() * .45, .5, .02 + Math.random() * .03) }
  horn() { const C = this.ctx; if (!C) return; const g = C.createGain(); g.gain.setValueAtTime(.12, C.currentTime); g.gain.setTargetAtTime(0, C.currentTime + .28, .03); g.connect(this.out); for (const f of [415, 523]) { const o = C.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(g); o.start(); o.stop(C.currentTime + .5) } }
  update(b, muted, dt, world, traffic) { const C = this.ctx; if (!C) return; if (!muted && C.state === 'running' && (this.wait += dt) > .09) { this.around?.update(this.wait, b, world, traffic); this.wait = 0 } const t = C.currentTime, set = (p, v) => p.setTargetAtTime(v, t, .04); set(this.out.gain, muted ? 0 : .5); set(this.eng.playbackRate, Math.max(.1, b.rpm / 1000)); set(this.lp.frequency, 350 + b.throttle * 2600 + b.rpm * .16); set(this.eg.gain, b.crash ? .05 : .2 + b.throttle * .33); set(this.wind.g.gain, clamp((b.v / 45) ** 2, 0, 1) * .5); set(this.wind.l.frequency, 260 + b.v * 24); set(this.skid.g.gain, b.crash && b.v > 1 ? .3 : b.slip * .12 * (b.v > 4)); set(this.dirt.g.gain, b.kind === 'dirt' ? clamp(b.v / 14, 0, 1) * .45 : 0) }
}
