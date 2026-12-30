// Fog that lies on the ground and thins out higher up, lit by the sun. Worked out exactly along each line of sight from the picture's depth, inside the full-screen pass that ao.js already makes.
// High also walks the first metres in steps and asks the sun's shadow map how much of the fog there is lit, which gives shafts of light. Low (phones) leaves that out.
import * as THREE from 'three'
export const mist = { ground: .0030, height: 15, haze: .000085, top: 700 } // thickness per metre at the ground, and the height over which it thins to a third; the same for the wide haze over the hills
const v2 = () => ({ value: new THREE.Vector2() }), v3 = () => ({ value: new THREE.Vector3() })
export const fogUniforms = () => ({ uEye: v3(), uCam: { value: new THREE.Matrix3() }, uSun: v3(), uBase: { value: 0 }, uMist: { value: new THREE.Vector4() }, uMap: { value: new THREE.Vector4() }, tLit: { value: null }, uShafts: { value: 0 } })
export const FOG = `uniform vec3 uEye, uSun; uniform mat3 uCam; uniform float uBase; uniform vec4 uMist, uMap;
  float sumTo(float y, float H) { return y < 0. ? y : H * (1. - exp(-y / H)); }
  float layer(float a, float b, float H) { float d = b - a; return abs(d) < .05 ? exp(-max(a, 0.) / H) : (sumTo(b, H) - sumTo(a, H)) / d; } // average thickness between two heights
  float fogDepth(vec3 ray, float far) { float a = uEye.y - uBase, b = a + ray.y * far; float low = uMist.x * layer(a, b, uMist.y) * far; return .85 * (1. - exp(-low / .85)) + uMist.z * layer(a, b, uMist.w) * far; }`
export const FOG_MIX = `
    { vec3 ray = uCam * vec3((vUv * 2. - 1.) * uTan, -1.); float len = length(ray); ray /= len; float sky = step(uClip.y * .98, z), far = mix(z * len, 30000., sky), T = fogDepth(ray, far);
      vec2 p = uEye.xz + ray.xz * far; vec2 q = min(p - uMap.xy, uMap.zw - p); T += (1. - sky) * 6. * smoothstep(1800., 200., min(q.x, q.y)) * smoothstep(800., 3000., far); // the land's edge sinks into it
      T += sky * 5. * smoothstep(.05, -.005, ray.y); // and so does the horizon, softly
      float A = 1. - exp(-T), into = max(dot(ray, uSun), 0.), lit = .6 + 1. * into * into * into; vec3 sunny = vec3(1., .74, .44) * lit * .62, shade = vec3(.2, .29, .41);
      float near = 1. - exp(-fogDepth(ray, min(far, 55.)) * 2.5); vec3 fogged = A * (shade + sunny);
      #ifdef SHAFTS
        float air = mix(1., textureLod(tLit, vUv, 0.).r, uShafts); fogged += sunny * (near * 3. * air * (1. - air) - min(A, near) * (1. - air)); // beams between the shadows stand out; open air stays as it is
      #endif
      c.rgb = sqrt(c.rgb * c.rgb * (1. - A) + min(fogged, vec3(1.2))); }`
// how much of the first 55 m along each line of sight is in the sun
export const LIT = (HEAD, DEPTH) => `${HEAD} ${DEPTH} ${FOG} uniform highp sampler2DShadow tShadow; uniform mat4 uShadow;
  void main() { float z = dist(ivec2(floor(vUv * uFull + .25))); vec3 ray = uCam * vec3((vUv * 2. - 1.) * uTan, -1.); float len = length(ray); ray /= len; float far = min(z * len, 55.), s = 0.;
    ivec2 q = ivec2(gl_FragCoord.xy) & 3; float j = (float((q.x * 4 + q.y * 7 + (q.x ^ q.y) * 5) & 15) + .5) / 16.;
    for (int i = 0; i < 14; i++) { vec4 c = uShadow * vec4(uEye + ray * far * (float(i) + j) / 14., 1.); vec2 e = abs(c.xy - .5); s += max(e.x, e.y) > .49 || c.z > 1. ? 1. : texture(tShadow, c.xyz); }
    gl_FragColor = vec4(s / 14., pack(z), 1.); }`
let base = null
export function setFog(u, camera, sun, ground, map) {
  base = base === null || Math.abs(ground - base) > 25 ? ground : base + (ground - base) * .03 // follows the road up the mountain
  u.uBase.value = base; u.uEye.value.setFromMatrixPosition(camera.matrixWorld); u.uCam.value.setFromMatrix4(camera.matrixWorld); u.uSun.value.copy(sun); u.uMist.value.set(mist.ground, mist.height, mist.haze, mist.top); u.uMap.value.copy(map)
}
