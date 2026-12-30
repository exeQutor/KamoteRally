// Bare rock on the steep parts of the land; grass and earth stay on the flatter parts.
// The rock is triplanar: its picture is laid on from the east, from above and from the south, and the three are mixed by which way the ground faces, so it never stretches on a cliff.
// Grass needs only the picture from above: where the ground is flat enough for grass, the other two would count for nothing.
import * as THREE from 'three'
export const ROCK = { from: .805, soft: .055, rough: .17, tile: 5.2, big: 37 } // from: how level the ground is where rock takes over (1 flat, 0 upright; .805 is 36 degrees); soft, rough: width of the blend and how far the noise moves it; tile, big: metres per picture, close up and for the large shapes
const colour = new THREE.Color('#7c7060'), f = v => v.toFixed(4)
export const rockUniforms = r => ({ dR: { value: r.d }, nR: { value: r.n }, mR: { value: r.mean }, cR: { value: colour } })
export const ROCK_VARY = 'varying vec3 vP, vUp;', ROCK_VERTEX = 'vP = (modelMatrix * vec4(position, 1.)).xyz; vUp = normal;'
// Read only where there is rock. The step between pixels is worked out beforehand, as it must not be inside a branch
export const ROCK_HEAD = `${ROCK_VARY} uniform sampler2D dR, nR; uniform vec3 mR, cR; float rock; vec3 rW, rDx, rDy, rN;
vec3 rockAt(sampler2D t, float k) { vec3 p = vP * k, a = rDx * k, b = rDy * k, c = vec3(0.);
  if (rW.x > .01) c += rW.x * textureGrad(t, p.zy, a.zy, b.zy).rgb; if (rW.y > .01) c += rW.y * textureGrad(t, p.xz, a.xz, b.xz).rgb; if (rW.z > .01) c += rW.z * textureGrad(t, p.xy, a.xy, b.xy).rgb; return c; }`
// near: also the close-up picture. Uses the ground's own noise (fL, fM, fS) to break up the edge. Woods seen from afar keep all but the steepest rock covered
export const rockTint = near => `{ rN = normalize(vUp); rDx = dFdx(vP); rDy = dFdy(vP); float wild = fL.z * .25 + fM.z * .5${near ? ' + fS.z * .45' : ''}, woods = smoothstep(.35, .7, vColor.a) * smoothstep(90., 380., length(vViewPosition));
  rock = smoothstep(-${f(ROCK.soft)}, ${f(ROCK.soft)}, ${f(ROCK.from)} - rN.y - woods * .05 + wild * ${f(ROCK.rough)});
  if (rock > .004) { rW = max(abs(rN) - .15, 0.); rW *= rW * rW; rW.y *= .5; rW /= rW.x + rW.y + rW.z;
    #ifdef NO_SKY_GLINT
      rW = max(rW - .14, 0.); rW /= rW.x + rW.y + rW.z; // Low graphics: leave out a side that hardly counts
    #endif
    vec3 big = rockAt(dR, ${f(1 / ROCK.big)}) / mR, k = ${near ? `rockAt(dR, ${f(1 / ROCK.tile)}) / mR * mix(vec3(1.), big, .55)` : 'mix(vec3(1.), big, .8)'}; k *= mix(vec3(1.), k, .45); float g = dot(k, vec3(.33));
    rock = smoothstep(.2, .8, rock + (g - 1.) * .45 * (1. - rock) * step(.02, rock)); // raised stone shows through the grass first
    ${near ? 'grit = mix(grit, g, rock);' : ''} diffuseColor.rgb = mix(diffuseColor.rgb, cR * mix(vec3(g), k, .6) * (1. + fL.z * .15 + fM.z * .16), rock); } }`
export const ROCK_BUMP = `if (rock > .004) { vec3 k = rockAt2(${f(1 / ROCK.tile)}); normal = normalize(mix(normal, normalize((viewMatrix * vec4(rN + k, 0.)).xyz), rock)); }`
export const ROCK_BUMP_HEAD = `vec3 rockAt2(float s) { vec3 p = vP * s, a = rDx * s, b = rDy * s, c = vec3(0.); vec2 t;
  if (rW.x > .01) { t = textureGrad(nR, p.zy, a.zy, b.zy).xy * 2. - 1.; c += rW.x * vec3(0., t.y, t.x); } if (rW.y > .01) { t = textureGrad(nR, p.xz, a.xz, b.xz).xy * 2. - 1.; c += rW.y * vec3(t.x, 0., t.y); } if (rW.z > .01) { t = textureGrad(nR, p.xy, a.xy, b.xy).xy * 2. - 1.; c += rW.z * vec3(t, 0.); } return c * 1.3; }`
