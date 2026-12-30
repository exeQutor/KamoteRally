// The pond beside the road at km 18.5 (outline from OpenStreetMap) and its mirror image.
// The scene is drawn a second time from under the water at half resolution, but only while the pond is in sight, and only the part of the screen that the water covers.
import * as THREE from 'three'
import { POND } from './ground.js'
const FAR = 320, V3 = () => new THREE.Vector3()
export class Pond {
  constructor(scene, ground) {
    const S = 44, N = 44, P = [], D = [], I = [], id = (i, j) => j * (N + 1) + i
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = (i / N * 2 - 1) * S, z = (j / N * 2 - 1) * S; P.push(x, 0, z); D.push(POND.shore(POND.x + x, POND.z + z) > 5 ? -1 : POND.y - ground.height(POND.x + x, POND.z + z)) }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = [id(i, j), id(i, j + 1), id(i + 1, j), id(i + 1, j + 1)]; if (q.some(k => D[k] > 0)) I.push(q[0], q[1], q[2], q[2], q[1], q[3]) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('depth', new THREE.Float32BufferAttribute(D, 1)); g.setIndex(I)
    this.corners = [...new Set(I)].map(k => new THREE.Vector3(P[k * 3] + POND.x, POND.y, P[k * 3 + 2] + POND.z)).filter((_, i) => i % 7 === 0)
    this.rt = new THREE.WebGLRenderTarget(4, 4, { generateMipmaps: false }); this.rt.isXRRenderTarget = true; this.rt.texture.colorSpace = THREE.SRGBColorSpace; this.rt.texture.internalFormat = 'RGBA8'; this.rt.scissorTest = true // as in ao.js: colours come out finished, with the shaders already in use
    this.u = { tRef: { value: this.rt.texture }, uVP: { value: new THREE.Matrix4() }, uRect: { value: new THREE.Vector4() }, uTime: { value: 0 }, uOn: { value: 0 } }
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, toneMapped: false,
      vertexShader: 'attribute float depth; varying float vD; varying vec3 vW; varying vec4 vR; uniform mat4 uVP; void main() { vec4 w = modelMatrix * vec4(position, 1.); vD = depth; vW = w.xyz; vR = uVP * w; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying float vD; varying vec3 vW; varying vec4 vR; uniform sampler2D tRef; uniform vec4 uRect; uniform float uTime, uOn;
        vec2 wave(vec2 p, float a, float k, float s) { vec2 d = vec2(cos(a), sin(a)); return d * cos(dot(p, d) * k + uTime * s); }
        void main() {
          vec3 e = cameraPosition - vW; float far = length(e), up = e.y / far; vec2 p = vW.xz - vec2(${POND.x}, ${POND.z}); p += .5 * sin(p.yx * .37 + uTime * .13);
          vec2 n = wave(p, .4, 1.3, 1.1) + .8 * wave(p, 1.9, 2.3, -1.6) + .6 * wave(p, 3.6, 3.7, 2.1) + (.45 * wave(p, 5.1, 6.1, 2.9) + .35 * wave(p, .9, 9.7, -3.8)) * smoothstep(60., 15., far);
          vec2 uv = vR.xy / vR.w * .5 + .5 + n * vec2(.0035, .008) * min(1., 30. / far + .25); vec3 sky = texture2D(tRef, clamp(uv, uRect.xy, uRect.zw)).rgb;
          float f = .92 * pow(1. - clamp(up + dot(n, e.xz) / far * .035, 0., 1.), 2.4) * uOn; // nothing when looking straight down, nearly a mirror at a low angle
          vec3 c = mix(vec3(.36, .35, .22), vec3(.17, .27, .21), smoothstep(.1, .9, vD));
          gl_FragColor = vec4(mix(c, sky, f), smoothstep(0., .3, vD) * mix(.72, 1., max(f, smoothstep(.2, 1., vD))));
        }` })); this.mesh.position.set(POND.x, POND.y, POND.z); this.mesh.updateMatrixWorld(); this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = 10; scene.add(this.mesh)
    this.cam = new THREE.PerspectiveCamera(); this.cam.matrixWorldAutoUpdate = true; this.size = new THREE.Vector2(); this.v = V3(); this.t = V3(); this.up = V3(); this.box = new THREE.Matrix4(); this.plane = new THREE.Plane(); this.clip = new THREE.Vector4(); this.q = new THREE.Vector4(); this.p4 = new THREE.Vector4()
  }
  // rest: keep the last mirror image for this frame. It stays in place, because it is laid on the water from where it was seen.
  draw(r, scene, camera, hide, rest) {
    const { u, cam, v, t, up, p4 } = this, e = v.setFromMatrixPosition(camera.matrixWorld), away = Math.hypot(e.x - POND.x, e.z - POND.z); this.mesh.visible = away < 1500; u.uTime.value = performance.now() / 1000 % 1000; u.uOn.value = 0; const had = this.drawn; this.drawn = false
    if (away > FAR || e.y < POND.y + .2) return; if (rest && had) { u.uOn.value = Math.min(1, (FAR - away) / 60); return }
    // the eye, mirrored in the water
    camera.getWorldDirection(t); up.set(0, 1, 0).transformDirection(camera.matrixWorld); cam.position.set(e.x, 2 * POND.y - e.y, e.z); cam.up.set(up.x, -up.y, up.z); cam.lookAt(cam.position.x + t.x, cam.position.y - t.y, cam.position.z + t.z); cam.updateMatrixWorld(); cam.near = camera.near; cam.far = camera.far
    const vp = u.uVP.value.multiplyMatrices(camera.projectionMatrix, cam.matrixWorldInverse)
    // the part of the screen the water covers
    r.getDrawingBufferSize(this.size); const W = Math.ceil(this.size.x / 2), H = Math.ceil(this.size.y / 2); let x0 = 1, y0 = 1, x1 = -1, y1 = -1, seen = 0, near = false
    for (const c of this.corners) { p4.set(c.x, c.y, c.z, 1).applyMatrix4(vp); if (p4.w < .5) { near = true; continue } const x = p4.x / p4.w, y = p4.y / p4.w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); seen++ }
    if (!seen) return; if (near) { x0 = y0 = -1; x1 = y1 = 1 }
    const X = Math.max(0, Math.floor((x0 * .5 + .47) * W)), Y = Math.max(0, Math.floor((y0 * .5 + .46) * H)), w = Math.min(W, Math.ceil((x1 * .5 + .53) * W)) - X, h = Math.min(H, Math.ceil((y1 * .5 + .54) * H)) - Y; if (w < 2 || h < 2) return
    if (this.rt.width !== W || this.rt.height !== H) this.rt.setSize(W, H); this.rt.viewport.set(X, Y, w, h); this.rt.scissor.set(X, Y, w, h); u.uRect.value.set((X + .5) / W, (Y + .5) / H, (X + w - .5) / W, (Y + h - .5) / H)
    const M = this.box.identity().elements; M[0] = W / w; M[12] = (W - 2 * X - w) / w; M[5] = H / h; M[13] = (H - 2 * Y - h) / h; cam.projectionMatrix.multiplyMatrices(this.box, camera.projectionMatrix)
    // leave out everything below the water, less a little so that ripples at the bank find ground and not sky (oblique near plane, as three.js's Reflector does)
    const P = cam.projectionMatrix.elements, { plane, clip, q } = this; plane.normal.set(0, 1, 0); plane.constant = .35 - POND.y; plane.applyMatrix4(cam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    q.set((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); clip.multiplyScalar(2 / clip.dot(q)); P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1; P[14] = clip.w; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    const was = hide.map(m => m.visible), auto = r.shadowMap.autoUpdate, old = r.getRenderTarget(); hide.forEach(m => m.visible = false); this.mesh.visible = false; r.shadowMap.autoUpdate = false
    r.setRenderTarget(this.rt); r.render(scene, cam); r.setRenderTarget(old)
    r.shadowMap.autoUpdate = auto; hide.forEach((m, i) => m.visible = was[i]); this.mesh.visible = true; this.drawn = true; u.uOn.value = Math.min(1, (FAR - away) / 60)
  }
}
