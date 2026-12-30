// Every solid thing uses the same physically based material: base colour (picture or painted corners), normal, roughness, metalness.
// Fine normal maps are for High graphics only, and are only worked out once High is switched on.
import * as THREE from 'three'
export const pbr = (roughness, o = {}) => new THREE.MeshStandardMaterial({ roughness, metalness: 0, ...o })
const fine = [], made = new Map()
// bumps read off a picture's own light and dark, for leaves and bark that came without a normal map
function fromPicture(t, k) {
  const im = t.image, w = Math.min(256, im.width), h = Math.min(256, im.height), c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h)
  return normals(g.getImageData(0, 0, w, h).data, w, h, k, t)
}
function normals(d, w, h, k, like) {
  const L = new Float32Array(w * h), out = new Uint8Array(w * h * 4), at = (x, y) => L[(y + h) % h * w + (x + w) % w]; for (let i = 0; i < w * h; i++) L[i] = (d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11) / 255 * (d[i * 4 + 3] / 255)
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const a = (at(x - 1, y) - at(x + 1, y)) * k, b = (at(x, y - 1) - at(x, y + 1)) * k * (like?.flipY === false ? 1 : -1), l = Math.hypot(a, b, 1); out[i] = (a / l * .5 + .5) * 255; out[i + 1] = (b / l * .5 + .5) * 255; out[i + 2] = (1 / l * .5 + .5) * 255; out[i + 3] = 255 }
  let px = out; if (like?.flipY !== false) { px = new Uint8Array(out.length); for (let y = 0; y < h; y++) px.set(out.subarray(y * w * 4, (y + 1) * w * 4), (h - 1 - y) * w * 4) }
  const t = new THREE.DataTexture(px, w, h); t.wrapS = like?.wrapS ?? THREE.RepeatWrapping; t.wrapT = like?.wrapT ?? THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t
}
// two small repeating patterns for things without a picture: woven cloth, and the grain of fur and paint
function pattern(kind) {
  const n = 64, d = new Uint8Array(n * n * 4); let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) { const v = kind === 'weave' ? .5 + .5 * Math.sin((x >> 3) + (y >> 3) & 1 ? x * Math.PI / 4 : y * Math.PI / 4) : rnd(); d[i] = d[i + 1] = d[i + 2] = v * 255; d[i + 3] = 255 }
  return normals(d, n, n, kind === 'weave' ? .7 : .35)
}
const once = (key, f) => made.get(key) ?? made.set(key, f()).get(key)
export function pictured(mat, k = 1.6) { const t = mat.map; if (t?.image) fine.push([mat, () => once(t.uuid, () => fromPicture(t, k))]); return mat }
// for shapes without picture coordinates: laid on along the wall, or across the body, in metres
export function grained(mat, kind, size, strength = .6) {
  const was = mat.onBeforeCompile, key = mat.customProgramCacheKey; mat.normalScale.set(strength, strength)
  mat.onBeforeCompile = (s, r) => { was.call(mat, s, r); s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      #ifdef USE_NORMALMAP
        vNormalMapUv = (abs(normal.y) > .6 ? position.xz : vec2(dot(position.xz, normalize(vec2(normal.z, -normal.x) + 1e-5)), position.y)) / ${size.toFixed(3)};
      #endif`) }
  const name = 'grained' + size + was.toString().length + key.call(mat); mat.customProgramCacheKey = () => name; fine.push([mat, () => once(kind, () => pattern(kind))]); return mat
}
// Matte things reflect only part of the sky: the rest is blocked by their own leaves, blades and grit. `sky` is the part that is left.
// Low graphics leaves that faint reflection out for them, which saves a texture read on nearly every pixel; sunlight still glints.
const matte = []
export function dull(mat, sky) {
  const was = mat.onBeforeCompile, key = mat.customProgramCacheKey; matte.push(mat)
  mat.onBeforeCompile = (s, r) => { was.call(mat, s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', '#ifdef NO_SKY_GLINT\n#undef RE_IndirectSpecular\n#endif\n#include <lights_fragment_maps>').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nreflectedLight.indirectSpecular *= ${sky.toFixed(2)}; reflectedLight.directSpecular *= ${Math.min(1, sky * 2).toFixed(2)};`) }
  const name = key.call(mat) + 'dull' + sky; mat.customProgramCacheKey = () => name; return mat
}
export function setFine(on) { for (const mat of matte) { if (on) delete mat.defines.NO_SKY_GLINT; else mat.defines.NO_SKY_GLINT = 1; mat.needsUpdate = true }
  for (const [mat, n] of fine) { mat.normalMap = on ? n() : null; mat.needsUpdate = true } }
