// On-screen controls for phones and tablets: slide the left thumb to lean, brake and gas under the right thumb.
import { clamp } from './ground.js'
const REACH = 72 // pixels of thumb travel for full lean
const ICON = {
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', c: '<path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.2"/>',
  r: '<path d="M5 12a7 7 0 1 0 2.2-5.1"/><path d="M7.5 3v4.2h4.2"/>', j: '<path d="M4 10v4h3l5 4V6L7 10z"/><path d="M15.5 9.5a4 4 0 0 1 0 5M18 7a7.5 7.5 0 0 1 0 10"/>' }
const el = (tag, o = {}, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids); return e }
export class Touch {
  // act: the game's actions by key; items(): [label, key] for the menu; onMenu(open) pauses the ride
  constructor({ act, items, onMenu }) {
    this.steer = this.throttle = this.brake = 0; this.open = false; Object.assign(this, { act, items, onMenu })
    const icon = (k, label) => { const b = el('button', { type: 'button', className: 'tb', innerHTML: `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>` }); b.setAttribute('aria-label', label); b.dataset.k = k; this.tap(b, () => k === 'menu' ? this.menu(!this.open) : act[k]()); return b }
    this.knob = el('i'); this.track = el('div', { className: 'track' }, this.knob); this.lean = el('div', { id: 'tlean' }, this.track)
    const pedal = (id, name) => { const fill = el('i'); return Object.assign(el('div', { id, className: 'pedal' }, fill, el('span', { textContent: name })), { fill }) }
    this.gas = pedal('tgas', 'Gas'); this.stop = pedal('tbrake', 'Brake'); this.pedals = el('div', { id: 'tpedals' }, this.stop, this.gas)
    const gear = (k, t, label) => { const b = el('button', { type: 'button', className: 'tb', textContent: t }); b.setAttribute('aria-label', label); this.tap(b, act[k]); return b }
    this.gears = el('div', { id: 'tgears' }, gear('e', '+', 'Gear up'), gear('q', '−', 'Gear down'))
    this.sheet = el('div', { id: 'tmenu' }); this.root = el('div', { id: 'touch' }, this.lean, this.pedals, this.gears, el('div', { id: 'tbar' }, icon('j', 'Horn'), icon('r', 'Back to the road'), icon('c', 'Camera'), icon('menu', 'Menu')), this.sheet)
    document.body.append(this.root); document.body.classList.add('touch')
    this.root.addEventListener('contextmenu', e => e.preventDefault())
    // ---- lean: wherever the thumb lands is the middle
    let id = null, x0 = 0; const slide = x => { const d = clamp((x - x0) / REACH, -1, 1), a = Math.abs(d); this.steer = a < .06 ? 0 : Math.sign(d) * ((a - .06) / .94) ** 1.35; this.knob.style.transform = `translateX(${d * (this.track.clientWidth - this.knob.clientWidth) / 2}px)` }
    this.free = () => { id = null; this.steer = 0; this.knob.style.transform = this.track.style.transform = ''; this.lean.classList.remove('on') }
    this.lean.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; this.lean.setPointerCapture(id); x0 = e.clientX; const r = this.lean.getBoundingClientRect(); this.track.style.transform = `translate(${e.clientX - r.left - r.width / 2}px, ${clamp(e.clientY - r.top - r.height / 2, -r.height / 2 + 30, r.height / 2 - 30)}px)`; this.lean.classList.add('on'); slide(x0) })
    this.lean.addEventListener('pointermove', e => { if (e.pointerId === id) slide(e.clientX) }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) this.lean.addEventListener(k, e => { if (e.pointerId === id) this.free() })
    // ---- pedals: higher up is harder, and a thumb can slide from one to the other
    this.on = new Map(); const press = e => { const b = this.stop.getBoundingClientRect(), g = this.gas.getBoundingClientRect(), brake = e.clientX < (b.right + g.left) / 2, r = brake ? b : g; this.on.set(e.pointerId, [brake, clamp(.3 + (r.bottom - e.clientY) / r.height, .3, 1)]); this.feet() }, off = e => { if (this.on.delete(e.pointerId)) this.feet() }
    this.pedals.addEventListener('pointerdown', e => { this.pedals.setPointerCapture(e.pointerId); press(e) }); this.pedals.addEventListener('pointermove', e => { if (this.on.has(e.pointerId)) press(e) }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) this.pedals.addEventListener(k, off)
    addEventListener('orientationchange', () => this.release()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.release() })
  }
  tap(b, f) { b.addEventListener('click', e => { e.preventDefault(); f() }) }
  feet() { let t = 0, s = 0; for (const [brake, v] of this.on.values()) brake ? s = Math.max(s, v) : t = Math.max(t, v); this.throttle = t; this.brake = s; for (const [p, v] of [[this.gas, t], [this.stop, s]]) { p.fill.style.transform = `scaleY(${v})`; p.classList.toggle('on', v > 0) } }
  release() { this.free(); this.on.clear(); this.feet() }
  menu(open) { this.open = open; this.release(); document.body.classList.toggle('tmenu', open); if (open) this.list(); this.onMenu(open) }
  list() { this.sheet.replaceChildren(el('div', { className: 'grid' }, ...this.items().map(([label, f, stay]) => { const b = el('button', { type: 'button', textContent: label }); this.tap(b, () => { if (stay) { f(); this.list() } else { this.menu(false); f() } }); return b })), el('p', { textContent: 'Tap the elevation strip to jump along the route.' })) }
}
