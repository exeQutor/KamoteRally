// Animal, bird, insect and engine sounds, worked out as plain sample arrays so they can also be measured outside a browser.
import { rng, clamp, lerp, smooth } from './ground.js'
const TAU = Math.PI * 2
const peak = (d, top = .9) => { let m = 1e-9; for (const v of d) m = Math.max(m, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] *= top / m; return d }
const curve = pts => t => { let i = 1; while (i < pts.length - 1 && pts[i][0] < t) i++; const [a, u] = pts[i - 1], [b, v] = pts[i]; return lerp(u, v, smooth((t - a) / (b - a))) }
// A throat: harmonics of a gliding pitch, each as loud as the mouth shape (formants: [frequency, width, strength]) lets through, plus breath
function call(d, sr, at, len, pitch, loud, { formants, breath = 0, rough = 0, r }) {
  const n = len * sr | 0, o = at * sr | 0, amps = []; let ph = r() * TAU, lp = 0, bp = 0, jit = 0; const F = formants[0][0]
  for (let i = 0; i < n && o + i < d.length; i++) { const t = i / n; if (i % 32 === 0) { jit = lerp(jit, r() * 2 - 1, .3); amps.f = pitch(t) * (1 + jit * rough); amps.length = 0; for (let k = 1; k * amps.f < Math.min(9000, sr * .45) && k < 24; k++) { let a = .12 / k; for (const [f, w, g] of formants) a += g / (1 + ((k * amps.f - f) / w) ** 2); amps.push(a) } }
    ph += TAU * amps.f / sr; let v = 0; for (let k = 0; k < amps.length; k++) v += amps[k] * Math.sin(ph * (k + 1)); if (breath) { const c = 2 * Math.sin(Math.PI * F / sr); lp += c * bp; bp += c * ((r() * 2 - 1) - lp - bp * .7); v += bp * breath } d[o + i] += v * loud(t) }
}
const hit = (a, b) => t => Math.min(1, t / a) * Math.max(0, 1 - Math.max(0, t - b) / (1 - b)) ** 2
export const VOICES = {
  bark(sr, r) { const n = 1 + (r() * 3 | 0), d = new Float32Array(sr * (.24 * n + .1) | 0), f = 330 + r() * 170; for (let i = 0; i < n; i++) call(d, sr, i * (.22 + r() * .03), .17 + r() * .03, curve([[0, f * .8], [.22, f * 1.45], [1, f * .75]]), hit(.07, .3), { formants: [[850, 260, 1], [1650, 380, .6], [2900, 600, .25]], breath: .55, rough: .06, r }); return peak(d) },
  crow(sr, r) { const d = new Float32Array(sr * 2.05 | 0), k = .92 + r() * .16, o = { formants: [[1250, 420, 1], [2350, 600, .8], [3600, 800, .3]], breath: .1, rough: .025, r }; for (const [at, len, pts] of [[0, .17, [[0, 520], [.5, 700], [1, 620]]], [.21, .15, [[0, 660], [.5, 800], [1, 740]]], [.4, .36, [[0, 740], [.35, 960], [1, 900]]], [.79, 1.15, [[0, 880], [.12, 1020], [.55, 930], [1, 480]]]]) call(d, sr, at, len, curve(pts.map(([t, f]) => [t, f * k])), hit(.12, .6), o); return peak(d) },
  cluck(sr, r) { const n = 2 + (r() * 4 | 0), d = new Float32Array(sr * (n * .24 + .15) | 0); let t = 0; for (let i = 0; i < n; i++) { const f = 430 + r() * 130, long = i === n - 1 && r() < .4; call(d, sr, t, long ? .2 : .065, curve([[0, f], [.3, f * 1.25], [1, f * .7]]), hit(.1, .25), { formants: [[1050, 300, 1], [2100, 450, .4]], breath: .2, rough: .04, r }); t += .13 + r() * .1 } return peak(d) },
  squawk(sr, r) { const d = new Float32Array(sr * .85 | 0); for (let i = 0, t = 0; i < 4; i++) { const f = 720 + r() * 260; call(d, sr, t, .13 + r() * .06, curve([[0, f * .8], [.3, f * 1.3], [1, f * .85]]), hit(.08, .5), { formants: [[1500, 420, 1], [2800, 650, .7]], breath: .5, rough: .09, r }); t += .17 + r() * .04 } return peak(d) },
  peep(sr, r) { const n = 2 + (r() * 3 | 0), d = new Float32Array(sr * (n * .19 + .05) | 0); for (let i = 0; i < n; i++) { const f = 3300 + r() * 500; call(d, sr, i * .19, .1, curve([[0, f], [.25, f * 1.18], [1, f * .8]]), hit(.15, .4), { formants: [[3500, 900, 1]], r }) } return peak(d) },
  sparrow(sr, r) { const n = 3 + (r() * 5 | 0), d = new Float32Array(sr * (n * .16 + .1) | 0); for (let i = 0; i < n; i++) { const f = 3900 + r() * 900; call(d, sr, i * .16 + r() * .02, .055, curve([[0, f * 1.15], [.4, f * .9], [1, f * 1.1]]), hit(.2, .4), { formants: [[4300, 1200, 1]], r }) } return peak(d) },
  bulbul(sr, r) { const n = 4 + (r() * 3 | 0), d = new Float32Array(sr * (n * .2 + .2) | 0), base = 1900 + r() * 500; let t = 0; for (let i = 0; i < n; i++) { const f = base * [1, 1.19, 1.34, 1.12, .89][r() * 5 | 0], len = .1 + r() * .09; call(d, sr, t, len, curve([[0, f * .93], [.5, f * 1.06], [1, f * (.85 + r() * .3)]]), hit(.2, .55), { formants: [[2200, 900, 1]], r }); t += len + .03 } return peak(d) },
  dove(sr, r) { const d = new Float32Array(sr * 1.5 | 0), f = 470 + r() * 70; for (const [at, len, k] of [[0, .22, 1], [.32, .5, 1.12], [.95, .3, .97]]) call(d, sr, at, len, curve([[0, f * k * .93], [.4, f * k], [1, f * k * .94]]), hit(.25, .5), { formants: [[500, 160, 1]], r }); return peak(d) },
}
// Seamless loops. Engines are a row of explosions that wrap round; `shots` is how many fit in the loop.
const engine = (sr, r, { rate, shots, tones, knock, uneven, hiss = 0 }) => { const step = Math.round(sr / rate), n = step * shots, d = new Float32Array(n), amp = [0, 1, 2, 3].map(() => 1 - r() * uneven); for (let s = 0; s < shots; s++) { const A = amp[s % 4] * (.94 + r() * .12); let lp = 0; for (let i = 0; i < step * 3; i++) { const t = i / sr; lp += .45 * ((r() * 2 - 1) - lp); let v = knock * lp * Math.exp(-t * 170); for (const [f, g, k] of tones) v += g * Math.sin(TAU * f * t) * Math.exp(-t * k); d[(s * step + i) % n] += v * A } }
  if (hiss) { let lp = 0; for (let i = -400; i < n; i++) { lp += .16 * ((r() * 2 - 1) - lp); if (i >= 0) d[i] += lp * hiss * 6 } } const mean = d.reduce((a, b) => a + b, 0) / n; for (let i = 0; i < n; i++) d[i] -= mean; return peak(d, .8) }
export const LOOPS = {
  single: (sr, r) => engine(sr, r, { rate: 27, shots: 24, tones: [[88, 1, 38], [205, .7, 60], [430, .4, 95]], knock: .8, uneven: .05 }),
  diesel: (sr, r) => engine(sr, r, { rate: 50, shots: 48, tones: [[62, 1, 30], [148, .6, 50], [320, .3, 90]], knock: 1.5, uneven: .3 }),
  car: (sr, r) => engine(sr, r, { rate: 84, shots: 84, tones: [[84, 1, 90], [190, .7, 90], [370, .35, 120]], knock: 2.2, hiss: .22, uneven: .12 }),
  cicada(sr, r) { const n = sr * 4, d = new Float32Array(n), m = sr * .1 | 0, raw = new Float32Array(n + m), F = [[4700, 1], [6300, .6]]; for (const [f, g] of F) { let lp = 0, bp = 0; const c = 2 * Math.sin(Math.PI * f / sr); for (let i = 0; i < n + m; i++) { lp += c * bp; bp += c * ((r() * 2 - 1) - lp - bp * .12); raw[i] += bp * g } } for (let i = 0; i < n; i++) { const t = i / sr, k = i < m ? i / m : 1, v = k < 1 ? raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k) : raw[i]; d[i] = v * (.35 + .65 * Math.max(0, Math.sin(TAU * 110 * t)) ** 2) * (.6 + .4 * Math.sin(TAU * t / 2)) } return peak(d, .8) },
}
export function* makeAll(sr) { // one sound per step, so a game can spread the work over many frames
  const r = rng(2026); for (const k in LOOPS) yield [k, LOOPS[k](sr, r), true]; for (let i = 0; i < 3; i++) for (const k in VOICES) yield [k, VOICES[k](sr, r), false]
}
