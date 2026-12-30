// Loads the converted Sketchfab models (assets/models, CC BY 4.0, credited in the game) and hands out parts.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
export const M = {}
// Tries again when a download is cut off, as happens on slow phone connections.
export async function again(job, tries = 4) { for (let i = 1; ; i++) try { return await job() } catch (e) { if (i >= tries) throw e; await new Promise(r => setTimeout(r, 700 * i)) } }
// Fetches a file; the upload copy (build.mjs) holds some of them gzipped, because many web hosts send these types uncompressed.
export async function grab(f) {
  THREE.DefaultLoadingManager.itemStart(f)
  let b = await again(async () => { const r = await fetch(f); if (!r.ok) throw new Error('Missing ' + f); return r.arrayBuffer() }); const h = new Uint8Array(b, 0, Math.min(2, b.byteLength)); if (h[0] === 31 && h[1] === 139) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  THREE.DefaultLoadingManager.itemEnd(f); return b
}
// Rust and dirt are darker than the metal under them: without this they would turn white where the metal stops shining
const grimy = s => { s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.15, .062, .028), vec3(.17, .135, .1), smoothstep(.45, .95, texelMetalness.r)), (1. - metalnessFactor) * smoothstep(.1, .3, texelMetalness.r));`) }
export async function loadModels() {
  const L = new GLTFLoader()
  await Promise.all(['bike', 'cars', 'jeepney', 'tricycle', 'plants', 'twowheel', 'trucks'].map(async f => { const g = await L.parseAsync(await grab(`assets/models/${f}.glb`), 'assets/models/'), nodes = M[f] = {}
    for (const n of g.scene.children) { const parts = []; n.updateMatrix(); n.traverse(o => { if (o.isMesh) parts.push([o.geometry, o.material]) }); nodes[g.parser.json.nodes[g.parser.associations.get(n)?.nodes]?.name ?? n.name] = { at: n.position.clone(), parts } } }))
  // the bike's own shine: bare metal, paint, and dull rust and dirt (pipeline/6_bike_surface.py)
  const T = new THREE.TextureLoader(), worn = {}; await Promise.all(['plastic', 'plastic_0', 'material', 'caucho'].map(async k => { const t = worn[k] = await again(() => T.loadAsync(`assets/made/bike-${k}.jpg`)); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4 }))
  for (const n of Object.values(M.bike)) for (const [, m] of n.parts) { if (worn[m.name]) { m.roughnessMap = m.metalnessMap = worn[m.name]; m.roughness = m.metalness = 1; if (m.name === 'plastic') m.onBeforeCompile = grimy } else if (m.name === 'cobre') { m.roughness = .5; m.metalness = 0 } } // the last is the painted engine cover
  return M
}
export function part(node, swap = m => m, at = true) { // one node as a group of meshes
  const g = new THREE.Group(); for (const [geo, mat] of node.parts) { const q = new THREE.Mesh(geo, swap(mat)); q.castShadow = q.receiveShadow = true; g.add(q) } if (at) g.position.copy(node.at); return g
}
const tints = new Map()
export function tint(mat, color) { // colours only the painted areas, which the converter marked in the red channel of the roughness map
  const k = mat.name + color; if (tints.has(k)) return tints.get(k)
  const m = mat.clone(), u = { value: new THREE.Color(color) }; if (mat.roughnessMap) { m.onBeforeCompile = s => { s.uniforms.uPaint = u; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uPaint;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n{ float pm = smoothstep(.4, .8, texelRoughness.r); diffuseColor.rgb *= mix(vec3(1.), uPaint, pm); roughnessFactor = max(roughnessFactor, .16); }') }; m.customProgramCacheKey = () => 'paint' } else m.color.set(color)
  tints.set(k, m); return m
}
