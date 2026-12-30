// Markings, facades, signs and leaf clumps drawn in code. Photo detail is layered on top in assets.js.
import * as THREE from 'three'
import { rng } from './ground.js'
export function canvasTex(w, h, draw, { repeat = true, srgb = true, aniso = 8 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t
}
const speck = (g, w, h, n, r, a, lo, hi, s = 1) => { for (let i = 0; i < n; i++) { const v = lo + r() * (hi - lo) | 0; g.fillStyle = `rgba(${v},${v},${v},${a * r()})`; const q = s * (.5 + r()); g.fillRect(r() * w, r() * h, q, q) } }
// road: u across pavement, v = 12 m along
export const roadTex = (concrete, lanes4) => canvasTex(512, 1024, (g, w, h) => {
  const r = rng(concrete ? 5 : 9)
  g.fillStyle = concrete ? '#85827a' : '#58595b'; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 70; i++) { const v = r() < .5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${.03 * r()})`; g.beginPath(); g.ellipse(r() * w, r() * h, 20 + r() * 70, 40 + r() * 160, 0, 0, 7); g.fill() }
  speck(g, w, h, 5000, r, .12, concrete ? 90 : 20, concrete ? 210 : 150, 2)
  for (const x of lanes4 ? [.08, .19, .3, .42, .58, .7, .81, .92] : [.17, .36, .64, .83]) { const q = g.createLinearGradient((x - .06) * w, 0, (x + .06) * w, 0); q.addColorStop(0, 'rgba(20,20,22,0)'); q.addColorStop(.5, 'rgba(20,20,22,.17)'); q.addColorStop(1, 'rgba(20,20,22,0)'); g.fillStyle = q; g.fillRect((x - .06) * w, 0, .12 * w, h) }
  if (concrete) { g.fillStyle = 'rgba(35,33,30,.75)'; for (const y of [0, .3333, .6667]) g.fillRect(0, y * h, w, 4); g.fillRect(w / 2 - 2, 0, 3, h) }
  const m = w / (lanes4 ? 13.2 : 6.8), line = (x, c, dash) => { g.fillStyle = c; dash ? (g.fillRect(x - m * .065, 0, m * .13, h * .25), g.fillRect(x - m * .065, h * .5, m * .13, h * .25)) : g.fillRect(x - m * .065, 0, m * .13, h) }
  line(m * .3, 'rgba(232,232,226,.82)'); line(w - m * .3, 'rgba(232,232,226,.82)')
  if (lanes4) { line(w / 2 - m * .13, 'rgba(232,180,40,.9)'); line(w / 2 + m * .13, 'rgba(232,180,40,.9)'); line(w / 4, 'rgba(232,232,226,.8)', 1); line(w * .75, 'rgba(232,232,226,.8)', 1) } else line(w / 2, 'rgba(236,190,60,.88)', 1)
}, { aniso: 16 })
export const groundTex = () => canvasTex(512, 512, (g, w, h) => {
  const r = rng(3); g.fillStyle = '#b9b9b4'; g.fillRect(0, 0, w, h); speck(g, w, h, 30000, r, .38, 40, 255, 3)
  for (let i = 0; i < 6500; i++) { const v = 90 + r() * 165 | 0; g.strokeStyle = `rgba(${v},${v},${v - 20},.35)`; const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 7, y - 4 - r() * 8); g.stroke() }
})
// facade atlas, 4 x 2 cells: window, wide window, door, shutter / sari-sari, plain, balcony, glass
export const facadeTex = () => canvasTex(1024, 512, (g) => {
  const r = rng(17), C = 256
  const cell = (i, f) => { g.save(); g.translate(i % 4 * C, (i >> 2) * C); g.beginPath(); g.rect(0, 0, C, C); g.clip(); g.fillStyle = '#e9e7e1'; g.fillRect(0, 0, C, C)
    for (let k = 0; k < 16; k++) { const x = r() * C, q = g.createLinearGradient(0, 0, 0, C * (.3 + r() * .7)); q.addColorStop(0, 'rgba(60,55,45,.13)'); q.addColorStop(1, 'rgba(60,55,45,0)'); g.fillStyle = q; g.fillRect(x, 0, 3 + r() * 16, C) }
    const q = g.createLinearGradient(0, C * .82, 0, C); q.addColorStop(0, 'rgba(70,55,40,0)'); q.addColorStop(1, 'rgba(70,55,40,.28)'); g.fillStyle = q; g.fillRect(0, 0, C, C); f(); g.restore() }
  const glass = (x, y, w, h, n) => { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x - 7, y - 4, w + 14, h + 14); g.fillStyle = '#d8d6d0'; g.fillRect(x - 6, y - 6, w + 12, h + 12); const q = g.createLinearGradient(x, y, x + w, y + h); q.addColorStop(0, '#5d7480'); q.addColorStop(.5, '#26333b'); q.addColorStop(1, '#3c4e58'); g.fillStyle = q; g.fillRect(x, y, w, h); g.fillStyle = '#c9c8c2'; for (let i = 1; i < n; i++) g.fillRect(x + w * i / n - 2, y, 4, h) }
  const bars = (x, y, w, h) => { g.fillStyle = 'rgba(30,30,30,.7)'; for (let i = 0; i <= 8; i++) g.fillRect(x + w * i / 8 - 1, y, 2, h); g.fillRect(x, y + h / 2, w, 2) }
  cell(0, () => { glass(70, 66, 116, 104, 2); bars(70, 66, 116, 104); g.fillStyle = '#b9b5aa'; g.fillRect(58, 180, 140, 9) })
  cell(1, () => { glass(28, 62, 200, 108, 4); g.fillStyle = '#b9b5aa'; g.fillRect(18, 180, 220, 9) })
  cell(2, () => { g.fillStyle = '#57402d'; g.fillRect(84, 62, 88, 194); g.fillStyle = '#6d5139'; g.fillRect(94, 74, 68, 72); g.fillRect(94, 160, 68, 80); g.fillStyle = '#d8c070'; g.fillRect(156, 152, 7, 12) })
  cell(3, () => { g.fillStyle = '#8d9295'; g.fillRect(14, 48, 228, 208); for (let y = 48; y < 256; y += 9) { g.fillStyle = 'rgba(0,0,0,.24)'; g.fillRect(14, y, 228, 2); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(14, y + 3, 228, 2) } })
  cell(4, () => { g.fillStyle = '#1d1a17'; g.fillRect(20, 62, 216, 110); for (let x = 0; x < 15; x++) { const hue = [8, 35, 48, 130, 205, 350][r() * 6 | 0], n = 2 + r() * 4 | 0; for (let y = 0; y < n; y++) { g.fillStyle = `hsl(${hue},${30 + r() * 25 | 0}%,${34 + r() * 26}%)`; g.fillRect(25 + x * 14, 64 + y * 15, 10, 12) } } g.fillStyle = '#4a3a2b'; g.fillRect(20, 142, 216, 4); for (let x = 0; x < 13; x++) { g.fillStyle = `hsl(${20 + r() * 40},${15 + r() * 35 | 0}%,${28 + r() * 35}%)`; const t = 10 + r() * 14; g.fillRect(26 + x * 16, 172 - t, 11, t) } bars(20, 62, 216, 110); g.fillStyle = '#7c5b3c'; g.fillRect(12, 172, 232, 12) })
  cell(5, () => {})
  cell(6, () => { glass(40, 40, 176, 200, 2); g.fillStyle = '#efede6'; g.fillRect(0, 150, 256, 10); for (let x = 6; x < 256; x += 20) g.fillRect(x, 150, 7, 100) })
  cell(7, () => { glass(4, 10, 248, 238, 3) })
}, { repeat: false })
export const roofTex = () => canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#d6d6d6'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 16) { const q = g.createLinearGradient(x, 0, x + 16, 0); q.addColorStop(0, 'rgba(0,0,0,.35)'); q.addColorStop(.5, 'rgba(255,255,255,.35)'); q.addColorStop(1, 'rgba(0,0,0,.35)'); g.fillStyle = q; g.fillRect(x, 0, 16, h) } const r = rng(8); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(110,55,25,${.2 * r()})`; g.fillRect(r() * w, r() * h, 6 + r() * 20, 20 + r() * 90) } })
// leafy twig built from the photographed leaves of weed_plant_02 (black background, tips to the left)
export const leafTex = img => canvasTex(512, 512, (g, w, h) => {
  const r = rng(21), cut = [[.24, .005, .44, .275], [.265, .31, .4, .145], [.15, .48, .52, .25], [.35, .76, .63, .235]].map(([x, y, a, b]) => { const W = img.width, c = document.createElement('canvas'); c.width = 128; c.height = 128 * b / a | 0; const q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(img, x * W, y * W, a * W, b * W, 0, 0, c.width, c.height)
    const d = q.getImageData(0, 0, c.width, c.height), p = d.data; for (let i = 0; i < p.length; i += 4) { const m = Math.max(p[i], p[i + 1], p[i + 2]), l = (p[i] * .3 + p[i + 1] * .6 + p[i + 2] * .1) * 1.5; if (m < 34) { p[i + 3] = 0; continue } for (const [k, f] of [[0, .74], [1, .92], [2, .42]]) p[i + k] = Math.min(255, l * f * .8 + p[i + k] * .3) } q.putImageData(d, 0, 0); return c })
  const leaf = (x, y, dir, len, lit) => { const c = cut[r() * 4 | 0], s = len / c.width; g.save(); g.translate(x, y); g.rotate(dir - Math.PI); g.filter = `brightness(${lit})`; g.drawImage(c, -c.width * s, -c.height * s * .36, c.width * s, c.height * s * .72); g.restore() }
  const twig = (x, y, dir, len, n) => { let px = x, py = y; g.strokeStyle = '#5b4a30'; for (let i = 0; i < n; i++) { dir += (r() - .5) * .16; const nx = px + Math.cos(dir) * len / n, ny = py + Math.sin(dir) * len / n; g.lineWidth = 4.5 * (1 - i / n) + 1; g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke(); px = nx; py = ny; for (const s of [-1, 1]) leaf(px, py, dir + s * (.65 + r() * .5), 62 + r() * 34, .62 + r() * .55) } leaf(px, py, dir, 88, 1.05) }
  for (const [a, y0, len, n] of [[-1.05, 430, 250, 6], [1.05, 420, 250, 6], [-.62, 330, 235, 6], [.62, 320, 235, 6], [0, 505, 415, 11]]) twig(w / 2, y0, -Math.PI / 2 + a, len, n)
}, { repeat: false })
export const frondTex = () => canvasTex(128, 512, (g, w, h) => { const r = rng(4); g.strokeStyle = '#c9c98a'; g.lineWidth = 6; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 6); g.stroke(); for (let y = 12; y < h - 40; y += 7) for (const s of [-1, 1]) { const l = 60 * Math.sin(Math.PI * Math.min(1, (h - y) / h * .8 + .16)) + 5, v = 130 + r() * 110 | 0; g.strokeStyle = `rgb(${v * .85 | 0},${v},${v * .6 | 0})`; g.lineWidth = 4.5; g.beginPath(); g.moveTo(w / 2, y + 26); g.lineTo(w / 2 + s * l, y); g.stroke() } }, { repeat: false })
export const bananaTex = () => canvasTex(128, 512, (g, w, h) => { g.fillStyle = '#dff0b0'; g.beginPath(); g.ellipse(w / 2, h / 2, 56, h / 2 - 4, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(90,120,50,.5)'; for (let y = 10; y < h; y += 11) { g.beginPath(); g.moveTo(w / 2, y + 16); g.lineTo(0, y); g.moveTo(w / 2, y + 16); g.lineTo(w, y); g.stroke() } g.fillStyle = '#f2f5c8'; g.fillRect(w / 2 - 4, 0, 8, h) }, { repeat: false })
export const grassTex = () => canvasTex(512, 256, (g, w, h) => { const r = rng(6); g.lineCap = 'round'; for (let i = 0; i < 260; i++) { const u = (r() + r()) / 2, x = w * (.12 + .76 * u), t = h * (.35 + r() * .6) * (1 - Math.abs(u - .5) * .9), v = 95 + i / 260 * 150 | 0, b = (u - .5) * 170 + (r() - .5) * 70, dry = r() < .14, k = 2.4 + r() * 2.4
  g.fillStyle = dry ? `rgb(${v},${v * .93 | 0},${v * .66 | 0})` : `rgb(${v * .9 | 0},${v},${v * .7 | 0})`; g.beginPath(); g.moveTo(x - k, h); g.quadraticCurveTo(x - k + b * .25, h - t * .6, x + b, h - t); g.quadraticCurveTo(x + k + b * .25, h - t * .6, x + k, h); g.fill() } }, { repeat: false })
// forest seen from the air, 160 m across; sx, sz points to the sun
export const forestTex = (sx, sz) => canvasTex(1024, 1024, (g, w) => { const r = rng(12); g.fillStyle = '#26331a'; g.fillRect(0, 0, w, w)
  for (let i = 0; i < 1500; i++) { const x = r() * w, y = r() * w, R = 15 + r() * 21 * (i < 900 ? 1 : .7), hue = 70 + r() * 26, l = 19 + r() * 11, seed = r() * 6
    for (const dx of [-w, 0, w]) for (const dy of [-w, 0, w]) { const X = x + dx, Y = y + dy; if (X < -R || X > w + R || Y < -R || Y > w + R) continue; const f = g.createRadialGradient(X + sx * R * .45, Y - sz * R * .45, R * .1, X, Y, R); f.addColorStop(0, `hsl(${hue},36%,${l + 9}%)`); f.addColorStop(.55, `hsl(${hue + 3},38%,${l}%)`); f.addColorStop(1, `hsl(${hue + 6},38%,${l * .6}%)`); g.fillStyle = f; g.beginPath(); for (let k = 0; k <= 14; k++) { const a = k / 14 * 6.2832, q = R * (1 + .13 * Math.sin(a * 3 + seed) + .08 * Math.sin(a * 5 + seed * 2)); g.lineTo(X + Math.cos(a) * q, Y + Math.sin(a) * q) } g.fill() } } })
// patchwork of small farm plots, 640 m across: corn, vegetables, fallow and freshly turned soil
export const fieldTex = () => canvasTex(1024, 1024, (g, w) => { const r = rng(31), tones = ['#7f9448', '#93a052', '#6c8a40', '#a59a5c', '#8c7a50', '#5f8038', '#9aa85e', '#7d6a48', '#88984c'], cut = (x, y, a, b, n) => { if (n && (a > 120 || b > 90 || r() < .35) && Math.max(a, b) > 56) { const t = .35 + r() * .3; if (a > b * (.8 + r() * .5)) { cut(x, y, a * t, b, n - 1); cut(x + a * t, y, a * (1 - t), b, n - 1) } else { cut(x, y, a, b * t, n - 1); cut(x, y + b * t, a, b * (1 - t), n - 1) } return }
    g.fillStyle = tones[r() * tones.length | 0]; g.fillRect(x, y, a + 1, b + 1); g.fillStyle = 'rgba(30,40,14,.17)'; const v = r() < .5, s = 5 + r() * 3; if (r() < .75) for (let q = 0; q < (v ? a : b); q += s) v ? g.fillRect(x + q, y, 2, b) : g.fillRect(x, y + q, a, 2); g.strokeStyle = r() < .6 ? '#46592a' : '#8a8156'; g.lineWidth = 1.5 + r() * 3; g.strokeRect(x, y, a, b) }
  cut(0, 0, w, w, 9) })
export const signTex = (text, bg = '#0b6b3a', fg = '#fff', w = 512, h = 128) => canvasTex(w, h, g => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16); let s = h * .5; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = fg; do g.font = `700 ${s}px Arial,sans-serif`; while (g.measureText(text).width > w - 50 && (s -= 2) > 10); g.fillText(text, w / 2, h / 2 + 3) }, { repeat: false })
export const chevronTex = () => canvasTex(128, 160, (g, w, h) => { g.fillStyle = '#f2b90c'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.beginPath(); g.moveTo(24, 16); g.lineTo(64, 16); g.lineTo(108, 80); g.lineTo(64, 144); g.lineTo(24, 144); g.lineTo(66, 80); g.fill() }, { repeat: false })
