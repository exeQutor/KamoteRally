// Loads the photo materials (Poly Haven, CC0) and layers them over the game's own colours and markings.
import * as THREE from 'three'
import { dull, setFine } from './pbr.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { fbmPixels, FBM_HEAD, fbmRead, fbmTint, FBM_BUMP } from './fbm.js'
import { rockUniforms, ROCK_VARY, ROCK_VERTEX, ROCK_HEAD, ROCK_BUMP_HEAD, ROCK_BUMP, rockTint } from './rock.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { again } from './models.js'
const DIR = 'assets/polyhaven/', TEX = { asphalt: 'asphalt_02', concrete: 'dirty_concrete', pavement: 'concrete_pavement', grass: 'leafy_grass', dirt: 'brown_mud_dry', roof: 'corrugated_iron', plaster: 'painted_plaster_wall', stone: 'rough_block_wall', bark: 'bark_brown_02', rock: 'rock_face_03' }
const lin = v => (v /= 255) < .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4
function mean(img) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 64, 64); const d = g.getImageData(0, 0, 64, 64).data, m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) m[k] += lin(d[i + k]) / 4096; return new THREE.Vector3(...m) }
export async function loadAssets() {
  const L = new THREE.TextureLoader(), out = { tex: {}, plants: [] }, jobs = []
  const load = async (f, srgb) => { const t = await again(() => L.loadAsync(DIR + f)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t }
  for (const k in TEX) jobs.push((async () => { const [d, n] = await Promise.all([load(TEX[k] + '/diff.jpg', true), k === 'plaster' ? null : load(TEX[k] + '/nor.jpg')]); out.tex[k] = { d, n, mean: mean(d.image) } })())
  jobs.push(load('../made/cracks.png').then(t => { out.cracks = t }))
  jobs.push(again(() => new HDRLoader().loadAsync(DIR + 'late_afternoon.hdr')).then(t => { turnSky(t, SUN_AT); t.mapping = THREE.EquirectangularReflectionMapping; out.sky = t }))
  for (const m of ['fern_02', 'shrub_03', 'weed_plant_02']) jobs.push(again(() => new GLTFLoader().loadAsync(`${DIR}${m}/${m}.gltf`)).then(g => { out[m] = []; g.scene.traverse(o => { if (o.isMesh) out[m].push(o) }) }))
  await Promise.all(jobs); return out
}
// Late afternoon over Cebu: the sun stands in the west-southwest. Turns the photo so that its sun is there (degrees from east, by way of south).
const SUN_AT = 150
export function turnSky(t, deg) {
  const { width: w, height: h, data } = t.image, at = readSky(t).sun, by = Math.round((deg / 360 - Math.atan2(at.z, at.x) / Math.PI / 2 + 1) * w) % w * 4, row = new Uint16Array(w * 4); if (by) for (let y = 0; y < h; y++) { const o = y * w * 4; row.set(data.subarray(o, o + w * 4)); data.set(row.subarray(0, w * 4 - by), o + by); data.set(row.subarray(w * 4 - by), o) }
}
// Where the sun is in the sky photo, and the colour of its horizon for the haze.
export function readSky(t) {
  const { width: w, height: h, data } = t.image, f = THREE.DataUtils.fromHalfFloat, px = (x, y, k) => f(data[(y * w + x) * 4 + k]); let best = -1, bx = 0, by = 0, haze = [0, 0, 0], n = 0
  for (let y = 0; y < h / 2; y += 2) for (let x = 0; x < w; x += 2) { const v = px(x, y, 0) + px(x, y, 1) + px(x, y, 2); if (v > best) { best = v; bx = x; by = y } }
  for (let y = h * .47 | 0; y < h * .495; y++) for (let x = 0; x < w; x += 8) { for (let k = 0; k < 3; k++) haze[k] += px(x, y, k); n++ }
  const phi = ((bx + .5) / w - .5) * 2 * Math.PI, el = (.5 - (by + .5) / h) * Math.PI
  return { sun: new THREE.Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el)), elevation: THREE.MathUtils.radToDeg(el), haze: new THREE.Color(...haze.map(v => v / n)) }
}
const all = []
let fbm = null
const fbmTex = () => { if (!fbm) { fbm = new THREE.DataTexture(fbmPixels(), 256, 256); fbm.wrapS = fbm.wrapT = THREE.RepeatWrapping; fbm.magFilter = THREE.LinearFilter; fbm.minFilter = THREE.LinearMipmapLinearFilter; fbm.generateMipmaps = true; fbm.anisotropy = 2; fbm.needsUpdate = true } return fbm }
// Hillsides from afar: tree crowns where the land is wooded (vertex alpha), farm plots on part of the open land
const LAND = `
      { float far = length(vViewPosition), near = smoothstep(90., 380., far); if (near > 0.) {
        vec3 f1 = texture2D(tForest, vW / 160.).rgb, f2 = texture2D(tForest, vec2(vW.y * .8 - vW.x * .6, vW.x * .8 + vW.y * .6) / 430.).rgb; float n = f2.g * 3. + f1.g * 1.3;
        vec2 p = vec2(vW.x * .87 + vW.y * .49, vW.y * .87 - vW.x * .49) + (f2.rg - .15) * 14.;
        float plots = smoothstep(.3, .6, -vColor.a); diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(tField, p / 640.).rgb * .95, plots * .8 * near);
        float wood = smoothstep(.42, .6, vColor.a + (n - .55) * .55); diffuseColor.rgb = mix(diffuseColor.rgb, f1 * (.65 + f2.g * 3.), wood * near); } }`
// a: photo set; uv: GLSL for its coordinates; n, nuv: other bumps than the photo's own, and GLSL for their coordinates; relief: keep the bumps on Low; b: second set blended in where the vertex colour is earthy
export function photo(mat, a, uv, { b = null, normal = .8, mask = false, amount = 1, land = null, n = a.n, nuv = 'vD', relief = false, sky = land ? .2 : .45 } = {}) {
  const at = land ? 'gUv' : 'vD' // on the ground the noise also shifts the photo about, so its repeats do not form rows
  mat.normalMap = n; mat.normalScale.set(normal, normal); all.push({ mat, n, relief })
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { dA: { value: a.d }, mA: { value: a.mean } }); if (b) Object.assign(s.uniforms, { dB: { value: b.d }, mB: { value: b.mean } }); if (land) Object.assign(s.uniforms, { tFbm: { value: fbmTex() }, tForest: { value: land.forest }, tField: { value: land.field } }, rockUniforms(land.rock))
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec2 vD;${land ? 'varying vec2 vW;' + ROCK_VARY : ''}`).replace('#include <uv_vertex>', `#include <uv_vertex>
      vec2 planar = abs(normal.y) > .6 ? position.xz : vec2(dot(position.xz, normalize(vec2(normal.z, -normal.x) + 1e-5)), position.y);
      vD = ${uv};${land ? 'vW = (modelMatrix * vec4(position, 1.)).xz;' + ROCK_VERTEX : ''}
      #ifdef USE_NORMALMAP
        vNormalMapUv = ${nuv};
      #endif`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vD; uniform sampler2D dA; uniform vec3 mA;${b ? 'uniform sampler2D dB; uniform vec3 mB;' : ''}${land ? 'varying vec2 vW; uniform sampler2D tForest, tField; vec2 gUv;' + FBM_HEAD + ROCK_HEAD + ROCK_BUMP_HEAD : ''}`).replace('#include <color_fragment>', `#include <color_fragment>
      ${land ? fbmRead(true) + ' gUv = vD + fL.zw * .5 + fM.zw * .16;' : ''}
      float grit; { vec3 k = texture2D(dA, ${at}).rgb / mA; ${land ? '' : 'k *= mix(vec3(1.), texture2D(dA, vD.yx * .173).rgb / mA, .45);'}
      ${b ? 'float e = smoothstep(.88, 1.12, vColor.r / max(vColor.g, .01)); k = mix(k, texture2D(dB, ' + at + ' * 1.27).rgb / mB, e);' : ''}
      grit = dot(k, vec3(.33)); float q = ${amount.toFixed(2)}${mask ? ' * smoothstep(.12, .45, dot(sampledDiffuseColor.rgb, vec3(.33)))' : ''}; diffuseColor.rgb *= mix(vec3(1.), k, q); }${land ? fbmTint(true) + LAND + rockTint(true) : ''}`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (1. - grit) * .3, .3, 1.);') // hollows are duller, raised worn parts smoother
    if (mask) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * smoothstep(.12, .45, dot(sampledDiffuseColor.rgb, vec3(.33)));')) // painted doors and windows stay smooth
    if (land) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replaceAll('vNormalMapUv', 'gUv') + '\n#ifdef USE_NORMALMAP\n' + ROCK_BUMP + '\n#endif\n' + FBM_BUMP)
  }
  mat.customProgramCacheKey = () => uv + !!b + mask + amount + !!land + nuv; return sky < 1 ? dull(mat, sky) : mat
}
// Only bumps, for walls in a plain colour
export function bumpy(mat, n, nuv) {
  mat.normalMap = n; mat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      #ifdef USE_NORMALMAP
        vec2 planar = abs(normal.y) > .6 ? position.xz : vec2(dot(position.xz, normalize(vec2(normal.z, -normal.x) + 1e-5)), position.y); vNormalMapUv = ${nuv};
      #endif`) }
  mat.customProgramCacheKey = () => 'bumpy' + nuv; return dull(mat, .45)
}
// The same ground from a few hundred metres on: no close-up photo or bumps, which nobody can see from there
export function hills(mat, land) {
  mat.onBeforeCompile = s => { Object.assign(s.uniforms, { tFbm: { value: fbmTex() }, tForest: { value: land.forest }, tField: { value: land.field } }, rockUniforms(land.rock))
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;' + ROCK_VARY).replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xz;' + ROCK_VERTEX)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vW; uniform sampler2D tForest, tField;' + FBM_HEAD + ROCK_HEAD).replace('#include <color_fragment>', `#include <color_fragment>
      ${fbmRead(false)} ${fbmTint(false)} ${LAND} ${rockTint(false)}`).replace('#include <normal_fragment_maps>', FBM_BUMP) }
  mat.customProgramCacheKey = () => 'hills'; return dull(mat, .2)
}
// Thin things such as leaves (or cloth): both sides are lit the same, and sunlight bleeds through when the sun is behind them.
// The bleed is a cheap stand-in for real scattering: how nearly the eye looks into the sun, bent a little by the surface, tinted warm.
export const glow = { value: 2.6 }
export function foliage(mat) {
  mat.onBeforeCompile = s => { s.uniforms.uGlow = glow; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;').replace('#include <normal_fragment_begin>', `float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;
    #ifdef USE_NORMALMAP_TANGENTSPACE
      mat3 tbn = getTangentFrame(-vViewPosition, normal, vNormalMapUv);
    #endif`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0
      reflectedLight.directDiffuse += .16 * directionalLights[0].color * BRDF_Lambert(diffuseColor.rgb);
      vec3 toSun = directionalLights[0].direction; float into = max(0., -dot(normalize(vViewPosition), normalize(toSun + normal * .3))), far = clamp(.55 - .45 * dot(normal, toSun), 0., 1.); // far: the side turned away from the sun
      reflectedLight.directDiffuse += uGlow * into * into * into * far * mix(directionalLights[0].color, directLight.color, .6) * BRDF_Lambert(diffuseColor.rgb * vec3(1.75, 1.35, .3)) * smoothstep(.015, .16, diffuseColor.g); // the dark veins and the inside of a crown are thick, so little passes; a leaf in shade keeps a little, since its own neighbours shade it
    #endif`) }
  mat.customProgramCacheKey = () => 'foliage'; return dull(mat, .1)
}
// Low graphics leaves the bumps off, except on walls and stone, which cover little of the screen and look flat without them
export function setRelief(on) { setFine(on); for (const { mat, n, relief } of all) if (!relief) { mat.normalMap = on ? n : null; mat.needsUpdate = true } }
