import * as THREE from 'three'
import { loadAssets, readSky, setRelief } from './assets.js'
import { loadGround, clamp, lerp } from './ground.js'
import { World } from './world.js'
import { Impacts } from './impact.js'
import { Bike } from './bike.js'
import { Traffic } from './traffic.js'
import { advBike, makeVehicle } from './vehicles.js'
import { loadModels, grab } from './models.js'
import { pilot } from './pilot.js'
import { Sound } from './audio.js'
import { Touch } from './touch.js'
import { Shade } from './ao.js'
import { Sun, liftSun } from './sun.js'
import { Pond } from './pond.js'
import { mist, setFog } from './mist.js'
import { Flame, glare } from './glow.js'
import { Dust, DUST } from './dust.js'
import { Marks, MARKS } from './marks.js'
import { rays } from './rays.js'
import { grade, LOOKS } from './grade.js'
const $ = id => document.getElementById(id), q = new URLSearchParams(location.search)
// progress on the start button; the number of files only becomes known along the way, so it never counts back
let got = 0; const failed = e => { got = 1; $('go').textContent = 'Could not load. Check the connection and reload.'; throw e }
THREE.DefaultLoadingManager.onProgress = (f, n, all) => { if (got < 1 && $('go')?.disabled) $('go').textContent = `Loading the road… ${Math.round((got = Math.max(got, Math.min(.99, n / Math.max(all, 45)))) * 100)}%` }
const ground = await loadGround(async (f, k) => { const b = await grab(f); return k === 'json' ? JSON.parse(new TextDecoder().decode(b)) : b }).catch(failed)
let renderer; try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' }) } catch (e) { $('go').textContent = '3D graphics unavailable'; $('start').querySelector('p').textContent = 'This browser could not start WebGL. Turn on hardware acceleration in the browser settings, then reload.'; throw e }
const shade = new Shade(renderer, q.get('aa') !== '0' ? 4 : 0) // smooths the edges too, in place of the canvas
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .65 // for the softer AgX look: THREE.AgXToneMapping with .75
const phone = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches
let scale = Math.min(devicePixelRatio, phone ? 1.25 : 1.5)
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, .3, 15000)
const [assets, models] = await Promise.all([loadAssets(), loadModels()]).catch(failed); assets.models = models; assets.renderer = renderer; const air = readSky(assets.sky), sunDir = air.sun; assets.sun = sunDir
const SKY = { dome: 2.6, fill: 3.7, sun: 2.1 } // how bright the photo shows, how much it lights and is reflected, and how strong its sun is
{ // the sky is drawn last, so only where nothing covers it (three.js's own background paints the whole screen first)
  const cube = new THREE.WebGLCubeRenderTarget(assets.sky.image.height / 2, { type: THREE.HalfFloatType }); cube.fromEquirectangularTexture(renderer, assets.sky)
  const sky = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sky: { value: cube.texture } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww; }',
    fragmentShader: `uniform samplerCube sky; varying vec3 vDir; void main() { gl_FragColor = vec4(textureCube(sky, vDir).rgb * ${SKY.dome.toFixed(2)}, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); sky.frustumCulled = false; sky.renderOrder = 9; scene.add(sky) }
 scene.fog = new THREE.FogExp2(air.haze.clone().multiply(new THREE.Color(1.08, 1.2, 1.38)), .00019)
const light = liftSun(assets.sky, sunDir) // the sky dome above is already made, so the sun stays visible in the sky
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(assets.sky).texture; scene.environmentIntensity = SKY.fill; pm.dispose() }
const sun = new Sun(sunDir, light); sun.intensity *= SKY.sun
scene.add(sun, sun.target)
assets.camera = camera; const world = new World(scene, ground, assets), bike = new Bike(ground), rig = advBike(), sound = new Sound(); scene.add(rig.root, rig.doll); rig.root.rotation.order = 'YXZ'
const flame = new Flame([-.2, .82, -.93]); rig.body.add(flame.mesh)
const dust = new Dust(sun, new THREE.Color(.47, .53, .71).multiplyScalar(SKY.fill)); shade.sun = sun; const mapEdge = new THREE.Vector4(ground.dem.x0, ground.dem.z0, ground.dem.x0 + 24 * ground.dem.nx, ground.dem.z0 + 24 * ground.dem.nz)
const pond = new Pond(scene, ground), small = () => [...world.people.kinds, ...world.animals.kinds].map(k => k.m) // too small to miss in the water on Low
const traffic = new Traffic(ground, (t, i) => { const v = makeVehicle(t, i); scene.add(v.root, ...v.dolls); return v }, 28); traffic.stops = world.people; world.people.jeeps = traffic.list.filter(c => c.fill)

// ---- graphics setting: G switches, and the choice is remembered
let high = 1
const rigBits = []; rig.root.updateWorldMatrix(true, true); rig.root.traverse(m => { if (m.isMesh && m.castShadow) { m.geometry.computeBoundingSphere(); rigBits.push([m, m.geometry.boundingSphere.radius * m.matrixWorld.getMaxScaleOnAxis()]) } })
function setQuality(v) { high = v; for (const [m, r] of rigBits) m.castShadow = !!v || r > .3; try { localStorage.setItem('graphics', v ? 'high' : 'low') } catch {} setRelief(!!v); shade.quality(v); world.quality = v ? 1 : .55; world.freshSmall = true; sun.quality(v); dust.quality(v) }
{ let v = q.get('graphics'); try { v ??= localStorage.getItem('graphics') } catch {} if (v === 'low' || phone && v !== 'high') setQuality(0); else setRelief(true) }
// ---- input
const keys = new Set(); let cam = 0, lookX = 0, lookY = 0, idle = 9, muted = false, running = false, auto = false, pads = {}, paused = false, touch = null
const say = (t, ms = 1600) => { $('msg').textContent = t; $('msg').style.opacity = 1; clearTimeout(say.t); say.t = setTimeout(() => $('msg').style.opacity = 0, ms) }
const back = () => { impacts.release(); bike.reset(bike.along); traffic.clearNear(bike, 12); snap = true }
const act = { 1: () => say(grade.pick(1)), 2: () => say(grade.pick(2)), 3: () => say(grade.pick(3)), c: () => { cam = (cam + 1) % 4; lookX = lookY = 0; snap = true; say(['Chase camera', 'Rider view', 'Side camera', 'High camera'][cam]) }, r: back, m: () => { bike.auto = !bike.auto; say(bike.auto ? 'Automatic gears' : 'Manual gears') }, t: () => { bike.assists = !bike.assists; say(bike.assists ? 'Traction control and ABS on' : 'Assists off: you can lose the front now') }, e: () => bike.gearUp(), q: () => bike.gearDown(), g: () => { setQuality(high ? 0 : 1); say(high ? 'High graphics' : 'Low graphics') }, h: () => { $('keys').hidden = !$('keys').hidden; $('keys').style.display = $('keys').hidden ? 'none' : '' }, p: () => { auto = !auto; say(auto ? 'Autopilot on: steer to take over' : 'You have control') }, j: () => sound.horn(), n: () => { muted = !muted; say(muted ? 'Sound off' : 'Sound on') }, f: () => { if (bike.v < 3) { bike.th += Math.PI; bike.lean = 0; snap = true } else say('Stop first to turn around') } }
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(); if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k) && running) e.preventDefault(); if (!running) return; if (!e.repeat) act[k]?.(); keys.add(k) })
addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear())
let drag = null; $('view').addEventListener('pointerdown', e => { if (drag) return; drag = [e.clientX, e.clientY, e.pointerId]; $('view').setPointerCapture(e.pointerId) }); $('view').addEventListener('pointermove', e => { if (drag?.[2] !== e.pointerId) return; lookX -= (e.clientX - drag[0]) * .006; lookY = clamp(lookY + (e.clientY - drag[1]) * .004, -.5, 1.1); drag = [e.clientX, e.clientY, e.pointerId]; idle = 0 }); for (const k of ['pointerup', 'pointercancel']) $('view').addEventListener(k, e => { if (drag?.[2] === e.pointerId) drag = null })
// ---- touch controls: from the start on phones, and as soon as a finger is used anywhere else
const whole = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {}) // not every phone allows this
function useTouch() {
  if (touch) return; touch = new Touch({ act, onMenu: open => { paused = open; if (open) drawProfile() }, items: () => [['Back to riding', () => {}], [auto ? 'Autopilot: on' : 'Autopilot: off', act.p], ['Turn around', act.f], [bike.auto ? 'Gears: automatic' : 'Gears: manual', () => { act.m(); gearButtons() }, true], [bike.assists ? 'Traction and ABS: on' : 'Traction and ABS: off', act.t, true], [muted ? 'Sound: off' : 'Sound: on', act.n, true], [high ? 'Graphics: high' : 'Graphics: low', act.g, true], ...document.documentElement.requestFullscreen ? [[document.fullscreenElement ? 'Leave full screen' : 'Full screen', whole]] : []] })
  const gearButtons = () => document.body.classList.toggle('manual', !bike.auto); gearButtons(); if ($('start')) $('start').querySelector('p').textContent = '42.5 km of the Cebu Transcentral Highway, built from real map and elevation data. Slide your left thumb to lean. Brake and gas are under your right thumb. Best with the phone held sideways.'
}
if (phone) useTouch(); else addEventListener('pointerdown', e => { if (e.pointerType === 'touch') useTouch() }, true)
function controls() {
  const on = (...k) => k.some(x => keys.has(x)) ? 1 : 0, c = { throttle: on('w', 'arrowup'), brake: on('s', 'arrowdown'), rear: on(' '), steer: on('d', 'arrowright') - on('a', 'arrowleft') }
  for (const g of navigator.getGamepads?.() ?? []) if (g?.connected) { const x = g.axes[0] ?? 0, b = i => g.buttons[i]?.value ?? 0; if (Math.abs(x) > .09) c.steer = Math.sign(x) * ((Math.abs(x) - .09) / .91) ** 1.4; c.throttle = Math.max(c.throttle, b(7)); c.brake = Math.max(c.brake, b(6)); c.rear = Math.max(c.rear, b(0)); for (const [i, k] of [[5, 'e'], [4, 'q'], [3, 'c'], [1, 'r'], [2, 'j']]) { if (b(i) > .5 && !pads[i]) act[k](); pads[i] = b(i) > .5 } break }
  if (touch) { if (Math.abs(touch.steer) > Math.abs(c.steer)) c.steer = touch.steer; c.throttle = Math.max(c.throttle, touch.throttle); c.brake = Math.max(c.brake, touch.brake) }
  c.back = c.brake > .5 || touch?.brake > 0; return c
}
// ---- collisions
const impacts = new Impacts(ground, bike, traffic, world, name => { if (name) say(name === 'SUV' ? 'You hit an SUV' : 'You hit a ' + name); else if (!auto && performance.now() - (say.hint ?? -1e5) > 15000) { say.hint = performance.now(); say(touch ? 'Hold the brake to back up' : 'Hold S to back up', 2200) } })
const marks = new Marks(ground, (x, z) => impacts.floor(x, z))
// ---- cameras
const cp = new THREE.Vector3(), ct = new THREE.Vector3(), v1 = new THREE.Vector3(); let snap = true, cth = 0
function moveCam(dt) {
  idle += dt; if (idle > 2.5 && !drag && bike.v > 3) { lookX *= Math.exp(-3 * dt); lookY *= Math.exp(-3 * dt) }
  let dth = Math.atan2(Math.sin(bike.th - cth), Math.cos(bike.th - cth)); cth = snap ? bike.th : bike.crash ? cth : cth + dth * (1 - Math.exp(-5.5 * dt)); const pos = rig.root.position; rig.man.visible = cam !== 1 && !impacts.doll.on
  if (cam === 1) { rig.body.updateWorldMatrix(true, false); v1.set(0, 1.58, -.27).applyMatrix4(rig.body.matrixWorld); camera.position.copy(v1); camera.rotation.set(-bike.pitch * -1 - .17 - lookY, bike.th + Math.PI + lookX - bike.steer * .6, -bike.lean * .55, 'YXZ'); camera.near = .12 }
  else { const [D, H, A, T] = [[4.3, 2.05, 0, 1.25], 0, [4.4, 1.25, 1.5, .85], [15, 8.5, 0, 1]][cam], a = cth + A + lookX, h = H + lookY * D; let d = D + (cam ? 0 : bike.v * .022); if (cam < 3) for (let k = 0; k < 6 && world.inBuilding(pos.x - Math.sin(a) * d, pos.z - Math.cos(a) * d, .35); k++) d *= .78 // not inside a house
    cp.set(pos.x - Math.sin(a) * d, pos.y + h - (cam ? 0 : bike.pitch * d * .55), pos.z - Math.cos(a) * d); const gy = ground.surface(cp.x, cp.z).y + .55; cp.y = Math.max(cp.y, gy); snap ? camera.position.copy(cp) : camera.position.lerp(cp, 1 - Math.exp(-26 * dt)); ct.set(pos.x + Math.sin(cth) * (cam ? 0 : 1.6), pos.y + T + (cam ? 0 : bike.pitch * 1.6), pos.z + Math.cos(cth) * (cam ? 0 : 1.6)); camera.lookAt(ct); if (!cam) camera.rotateZ(-bike.lean * .1); camera.near = .3 }
  camera.fov = 60 + clamp(bike.v / 45, 0, 1) * 14; camera.updateProjectionMatrix(); snap = false
}
// ---- HUD
const places = ground.world.pois.filter(p => p.t === 'place' || p.d < 30 && ['attraction', 'viewpoint'].includes(p.t)); let hud = 0
const mc = $('map').getContext('2d'), pc = $('pc'); let profile
function drawProfile() { const w = pc.width = pc.clientWidth * 2, h = pc.height = pc.clientHeight * 2, g = (profile = Object.assign(document.createElement('canvas'), { width: w, height: h })).getContext('2d'); g.beginPath(); g.moveTo(0, h); const top = Math.max(...ground.Y) * 1.25, y = i => h - 8 - ground.Y[i] / top * (h - 14); for (let x = 0; x <= w; x += 2) g.lineTo(x, y(Math.min(ground.n - 1, x / w * ground.n | 0))); g.lineTo(w, h); g.fillStyle = 'rgba(255,255,255,.3)'; g.fill(); g.font = '600 21px system-ui'; g.fillStyle = '#fff'; let lx = -200; for (const p of ground.world.pois) if (p.t === 'place') { const x = p.s / ground.length * w; if (x - lx < 175 || x > w - 130) continue; g.fillText(p.n, x + 5, 24); g.fillRect(x, 6, 2, h - 12); lx = x } }
$('prof').addEventListener('click', e => { const r = pc.getBoundingClientRect(); jump((e.clientX - r.left) / r.width * ground.length); if (touch?.open) touch.menu(false) })
function jump(s) { impacts.release(); bike.reset(clamp(s, 6, ground.length - 25)); traffic.clear(); snap = true; world.update(bike.x, bike.z, 900) }
function drawHud() {
  $('kmh').textContent = Math.round(Math.abs(bike.v) * 3.6); $('gear').textContent = bike.v < .3 && !bike.throttle ? 'N' : bike.gear; $('rpm').firstChild.style.width = clamp(bike.rpm / 90, 0, 100) + '%'; $('aid').textContent = (bike.auto ? 'Auto' : 'Manual') + (bike.assists ? '' : ', no assists')
  let pn = 'Lahug'; for (const p of places) if (p.s <= bike.along + 120) pn = p.n; $('pn').textContent = pn; $('ps').textContent = `km ${(bike.along / 1000).toFixed(1)} of ${(ground.length / 1000).toFixed(1)}, ${Math.round(bike.y)} m above sea level`
  const c = mc, S = .62; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 380, 380); c.translate(190, 235); c.rotate(bike.th - Math.PI); c.scale(S, S); c.lineJoin = 'round'; const i0 = Math.round(bike.along / ground.ds); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 7; for (const r of ground.world.side) { if (Math.abs(r.p[0][0] - bike.x) + Math.abs(r.p[0][2] - bike.z) > 700) continue; c.beginPath(); for (const p of r.p) c.lineTo(p[0] - bike.x, p[2] - bike.z); c.stroke() } c.strokeStyle = '#ff7a2f'; c.lineWidth = 13; c.beginPath(); for (let i = Math.max(0, i0 - 700); i < Math.min(ground.n, i0 + 700); i += 3) c.lineTo(ground.X[i] - bike.x, ground.Z[i] - bike.z); c.stroke(); c.fillStyle = '#ffe27a'; for (const t of traffic.list) if (t.on) { c.beginPath(); c.arc(t.x - bike.x, t.z - bike.z, 7, 0, 7); c.fill() }
  c.setTransform(1, 0, 0, 1, 190, 235); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -17); c.lineTo(11, 12); c.lineTo(0, 5); c.lineTo(-11, 12); c.fill()
  const g = pc.getContext('2d'); if (profile?.width) { g.clearRect(0, 0, pc.width, pc.height); g.drawImage(profile, 0, 0); const x = bike.along / ground.length * pc.width; g.fillStyle = '#ff7a2f'; g.fillRect(x - 2, 0, 5, pc.height) }
}
// ---- main loop
function lay(m, D) { if (m.visible = D.on) { m.position.set(D.x, D.y, D.z); m.rotation.set(D.turn - (D.down ? D.slope : 0), D.yaw, 0) } }
function pose(dt) { const r = rig; r.root.position.set(bike.x, bike.y + Math.sin(bike.flip) * .78, bike.z); r.root.rotation.set(-bike.pitch, bike.th, 0); r.body.rotation.set(bike.dive + bike.flip, 0, bike.lean); lay(r.doll, impacts.doll); if (impacts.doll.on) r.man.visible = false; for (const D of impacts.dolls) if (D.mesh) lay(D.mesh, D); r.front.rotation.set(0, -bike.steer, 0); r.wf.rotation.x = r.wr.rotation.x = bike.wheel; if (!impacts.stop) r.man.rotation.z = lerp(r.man.rotation.z, bike.lean * .1, .1) }
function draw() { sun.fit(bike.x, bike.y, bike.z, camera); pond.draw(renderer, scene, camera, [world.grass?.mesh, ...high ? [] : small()].filter(Boolean), !high && !snap && sun.shadow.needsUpdate); setFog(shade.fog, camera, sunDir, bike.y, mapEdge); dust.ready(); dust.aim(camera, renderer.domElement.height); shade.draw(scene, camera); marks.draw(renderer, camera, shade); dust.draw(renderer, camera, shade) }
function step(dt) { const m = controls(); if (auto && (m.throttle || m.brake || m.steer)) { auto = false; say('You have control') } const c = auto ? pilot(ground, bike, traffic.list) : m; // small steps, so that nothing can be jumped over: at most 12 cm at a time
  const parts = Math.ceil(dt * 24); for (let k = 0; k < parts; k++) { const d = dt / parts, n = Math.max(1, Math.ceil(d * 120), Math.ceil(Math.abs(bike.v) * d / .12)); impacts.gather()
    for (let i = 0; i < n; i++) { const h = impacts.wait(d / n); if (!h) continue; const was = bike.crash; bike.update(h, c); if (was && !bike.crash) { snap = true; traffic.clearNear(bike, 25); impacts.gather() } impacts.step(h) }
    traffic.update(d, bike); impacts.settle() } if (impacts.bang) { sound.crash(impacts.bang); impacts.bang = 0 } if (impacts.thud) { sound.crash(impacts.thud, true); impacts.thud = 0 } }
function resize() { renderer.setPixelRatio(scale); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); drawProfile() } addEventListener('resize', resize)
let tick = 0, last = performance.now(), sum = 0, cnt = -90, tuned = false, before = 0, frames = [], t0 = 0
// Lower the resolution a step at a time while that really makes frames faster.
// It looks again every few seconds, because a phone slows down as it warms up and some places are heavier; after three steps that did not help it stops, since then the processor is the limit and a blurrier picture gains nothing.
let tries = 0, slow = 0
function tune(avg) { if (before && avg > before * .92) { scale += .12; before = 0; tuned = ++tries >= 3; cnt = -600; return resize() } if (avg < .0195 || scale < (phone ? .85 : .72)) { if (avg >= .0195) shade.amount = 0 // still slow at the lowest resolution: do without the soft shade
    before = 0; slow = 0; cnt = -150; return } if (!before && ++slow < 2) return; before = avg; scale -= .12; resize() }
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000, dt = Math.min(raw, .12); last = now; frames.push(raw); if (frames.length > 120) frames.shift()
  if (running && !paused) { step(dt); flame.update(dt, bike); marks.update(dt, bike, impacts, traffic); dust.update(dt, bike, impacts, traffic, world) } pose(dt); moveCam(dt); world.bodies = []; world.people.update(dt, bike); world.animals.update(dt, bike); if (tick++ % 3 === 0) world.update(bike.x, bike.z, 3); if ((hud += dt) > .1) { hud = 0; drawHud() } sound.update(bike, muted || !running || paused || document.hidden, dt, world, traffic.list)
  if (running && !paused && !document.hidden && !tuned) { sum += raw; if (++cnt === 75) { const avg = sum / cnt; sum = cnt = 0; tune(avg) } }
  if (tick % 3 === 1) traffic.trim(camera.position, high ? .0015 : .006, !high)
  sun.shadow.autoUpdate = !!high; if (tick & 1 || snap) sun.shadow.needsUpdate = true // on Low, shadows are redrawn every other frame
  draw()
}
resize(); bike.reset(q.has('km') ? +q.get('km') * 1000 : 6); traffic.clear(); world.update(bike.x, bike.z, 2500)
$('go').disabled = false; $('go').textContent = 'Start riding'; $('go').focus(); $('go').onclick = () => { $('start').remove(); running = true; if (phone) whole(); try { sound.start() } catch (e) { console.warn(e) } }
requestAnimationFrame(frame)
window.game = { grade, LOOKS, rays, dust, DUST, marks, MARKS, flame, glare, mist, pond, shade, draw, get touch() { return touch }, get paused() { return paused }, impacts, rig, sound, air, sun, setQuality, bike, traffic, world, ground, renderer, scene, camera, THREE, jump, step, autopilot: v => auto = v, setCam: i => { cam = i; snap = true }, look: (x, y) => { lookX = x; lookY = y; idle = -1e9 }, fps: () => Math.round(frames.length / frames.reduce((a, b) => a + b, 0)) }
