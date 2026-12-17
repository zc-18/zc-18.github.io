import * as THREE from '../lib/pet/three.module.js';
import {
  brickTex, stoneTex, woodTex, tileTex, plankTex, matTex,
  glowTex, puddleTex, lanternTex, curtainTex, labelTex,
  cushionTex, rand
} from './courtyard-tex.js';

export const courtyardUniforms = {
  time: { value: 0 },
  rainMix: { value: 1 },
  reflGain: { value: 1 },
  reflTex: { value: null },
  reflMat: { value: new THREE.Matrix4() },
  puddleTex: { value: null },
  heightTex: { value: null }
};

export const GLSL_COMMON = `
bool badF(float x){ return (floatBitsToUint(x) & 0x7F800000u) == 0x7F800000u; }
vec3 sane(vec3 c){ return (badF(c.r) || badF(c.g) || badF(c.b)) ? vec3(0.0) : clamp(c, vec3(0.0), vec3(1000.0)); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 wetRipple(vec2 p, float t){
  vec2 cell = floor(p), f = fract(p);
  vec2 acc = vec2(0.0); float hl = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 o = vec2(float(i), float(j));
    vec2 h = hash22(cell + o);
    float cyc = t * (0.55 + 0.5 * h.x) + h.y * 9.0;
    float ph = fract(cyc);
    vec2 c = o + 0.15 + 0.7 * hash22(cell + o + floor(cyc) * 1.37);
    vec2 d = f - c; float r = length(d);
    float rad = ph * 0.55;
    float ring = sin((r - rad) * 34.0) * (1.0 - smoothstep(0.0, 0.07, abs(r - rad))) * (1.0 - ph) * (1.0 - ph);
    vec2 dn = d + 1e-4; acc += dn / max(length(dn), 1e-6) * ring; hl += abs(ring);
  }
  return vec3(acc, hl);
}
`;

const WET_COMMON = `
uniform sampler2D tRefl; uniform mat4 uReflM; uniform sampler2D tPuddle;
uniform float uTime; uniform float uRainMix; uniform float uReflGain;
uniform float uWet; uniform float uPuddle; uniform float uRipple; uniform float uStreak; uniform float uDark;
varying vec3 vWPos;
${GLSL_COMMON}
`;

const WET_FRAGMENT = `
{
  vec2 gp = vWPos.xz;
  float pm = texture2D(tPuddle, gp / 32.0 + 0.5).r;
  float nz = vnoise(gp * 0.8) * 0.6 + vnoise(gp * 2.6 + 11.0) * 0.4;
  float pud = smoothstep(0.36, 0.6, pm + (nz - 0.5) * 0.5) * uPuddle * mix(0.82, 1.0, uRainMix);
  vec3 Vw = normalize(cameraPosition - vWPos);
  vec3 rp = (wetRipple(gp * 1.5, uTime) + wetRipple(gp * 2.7 + 7.3, uTime * 1.17 + 2.0) * 0.7) * uRainMix;
  vec2 nrm = rp.xy * uRipple * (0.10 + 0.90 * pud);
  vec4 rc = uReflM * vec4(vWPos.x, 0.0, vWPos.z, 1.0);
  vec2 ruv = rc.xy / rc.w;
  vec2 rough = (vec2(vnoise(gp * 8.0), vnoise(gp * 8.0 + 31.7)) - 0.5) * 0.035 * (1.0 - pud);
  float streak = uStreak * mix(0.05, 0.006, pud);
  vec3 refl = vec3(0.0); float ws = 0.0;
  if (uReflGain > 0.01) {
    for (int i = 0; i < 9; i++) {
      float o = (float(i) - 4.0) / 4.0;
      float w = 1.0 - abs(o) * 0.75;
      vec2 uv2 = ruv + nrm * 0.03 + rough + vec2(0.0, o * streak);
      refl += texture2D(tRefl, clamp(uv2, vec2(0.002), vec2(0.998))).rgb * w; ws += w;
    }
    refl = sane(refl / ws);
  }
  float fres = pow(1.0 - clamp(Vw.y, 0.0, 1.0), 2.0);
  float kWet = mix(uWet * mix(0.65, 1.0, uRainMix) * (0.55 + 0.45 * nz), 0.95, pud);
  float k = kWet * mix(0.5, 1.0, fres) * uReflGain;
  outgoingLight = outgoingLight * (1.0 - uDark * (0.3 + 0.7 * pud)) * (1.0 - 0.25 * k)
    + refl * k
    + vec3(0.55, 0.72, 1.0) * rp.z * 0.045 * (0.25 + 0.75 * pud);
}
`;

export function createToonGradient(stops) {
  const tex = new THREE.DataTexture(new Uint8Array(stops), stops.length, 1, THREE.RedFormat);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function createWetToonMaterial(opts = {}) {
  const mat = new THREE.MeshToonMaterial({
    map: opts.map || null,
    color: opts.color ?? 0xffffff,
    vertexColors: true,
    gradientMap: opts.gradientMap
  });
  const u = {
    tRefl: courtyardUniforms.reflTex,
    uReflM: courtyardUniforms.reflMat,
    tPuddle: courtyardUniforms.puddleTex,
    uTime: courtyardUniforms.time,
    uRainMix: courtyardUniforms.rainMix,
    uReflGain: courtyardUniforms.reflGain,
    uWet: { value: opts.wet ?? .45 },
    uPuddle: { value: opts.puddle ?? 1 },
    uRipple: { value: opts.ripple ?? 1 },
    uStreak: { value: opts.streak ?? 1 },
    uDark: { value: opts.dark ?? .35 }
  };
  mat.userData.u = u;
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + WET_COMMON)
      .replace('#include <opaque_fragment>', WET_FRAGMENT + '\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'courtyard-wet-v1';
  return mat;
}

export function createHoloMaterial(map, { tint = 0xffffff, gain = 1.6, glitch = 1, fill = .06 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: map },
      uTime: courtyardUniforms.time,
      uTint: { value: new THREE.Color(tint) },
      uGain: { value: gain },
      uGlitch: { value: glitch },
      uFill: { value: fill },
      uPower: { value: 1 }
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D map; uniform float uTime, uGain, uGlitch, uFill, uPower; uniform vec3 uTint;
      varying vec2 vUv;
      float h11(float n){ return fract(sin(n * 127.1) * 43758.5453); }
      void main(){
        vec2 uv = gl_FrontFacing ? vUv : vec2(1.0 - vUv.x, vUv.y);
        float t = uTime;
        float gt = floor(t * 7.0);
        float g = step(0.90, h11(gt)) * uGlitch;
        float band = floor(uv.y * 16.0 + h11(gt + 3.0) * 16.0);
        uv.x += (h11(band + gt * 1.7) - 0.5) * 0.16 * g;
        float fl = 0.93 + 0.07 * sin(t * 41.0) * step(0.4, h11(floor(t * 6.0)));
        fl *= 1.0 - 0.6 * g * h11(gt + 9.0);
        vec4 tex = texture2D(map, uv);
        float scan = 0.72 + 0.28 * sin(uv.y * 240.0 - t * 5.0);
        float sweep = (1.0 - smoothstep(0.0, 0.10, abs(fract(uv.y + t * 0.22) - 0.5))) * 0.22;
        float edge = smoothstep(0.0, 0.035, uv.x) * (1.0 - smoothstep(0.965, 1.0, uv.x))
                   * smoothstep(0.0, 0.02, uv.y) * (1.0 - smoothstep(0.98, 1.0, uv.y));
        vec3 col = tex.rgb * tex.a * uGain * fl * scan + uTint * (sweep + uFill) * edge;
        gl_FragColor = vec4(col * edge * uPower, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
}

export function createRainGlassMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: courtyardUniforms.time,
      uRainMix: courtyardUniforms.rainMix,
      uAlpha: { value: .13 }
    },
    vertexShader: `
      varying vec3 vWPos; varying vec3 vWN;
      void main(){
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz; vWN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform float uTime, uRainMix, uAlpha; varying vec3 vWPos; varying vec3 vWN;
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float dropCell(vec2 uv, float t, vec2 grid){
        vec2 g = uv * grid; vec2 id = floor(g), f = fract(g);
        float h = h21(id), h2 = h21(id + 7.7);
        float ph = fract(t * (0.10 + 0.22 * h2) + h);
        float x = 0.25 + 0.5 * h21(id + 3.1);
        float y = 1.05 - ph * 1.25;
        vec2 d = (f - vec2(x, y)) * vec2(1.0, grid.y / grid.x);
        float head = 1.0 - smoothstep(0.10, 0.17, length(d));
        float trail = (1.0 - smoothstep(0.02, 0.075, abs(f.x - x))) * smoothstep(y, y + 0.7, f.y) * 0.55;
        return max(head, trail) * step(0.35, h2);
      }
      void main(){
        vec2 uv = vec2(abs(vWN.x) > 0.5 ? vWPos.z : vWPos.x, vWPos.y);
        float d = (dropCell(uv, uTime, vec2(3.2, 1.3)) + dropCell(uv + 3.7, uTime * 1.3, vec2(5.5, 2.3)) * 0.8) * uRainMix;
        vec2 sg = uv * 9.0; vec2 sid = floor(sg); vec2 sf = fract(sg) - 0.5;
        float sh = h21(sid);
        float stat = (1.0 - smoothstep(0.08, 0.16, length(sf))) * step(0.72, sh) * (0.5 + 0.5 * sin(uTime * 0.7 + sh * 40.0));
        float drop = clamp(d + stat * mix(0.28, 0.7, uRainMix), 0.0, 1.0);
        float band = smoothstep(0.985, 1.0, sin((uv.x * 0.9 + uv.y * 1.6) * 2.6))
                   + smoothstep(0.992, 1.0, sin((uv.x * 0.9 + uv.y * 1.6) * 2.6 + 0.5)) * 0.6;
        vec3 col = mix(vec3(0.45, 0.62, 0.85), vec3(0.92, 0.97, 1.0), drop);
        float a = uAlpha + drop * 0.42 + band * 0.16;
        gl_FragColor = vec4(col, a);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  });
}

export function createWaterSurfaceMaterial({ col = 0x0d2640, sky = 0x35507a, warm = 0xff9a50, opacity = 1 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: opacity < 1,
    depthWrite: opacity === 1,
    uniforms: {
      uOpacity: { value: opacity },
      uTime: courtyardUniforms.time,
      uRainMix: courtyardUniforms.rainMix,
      uCol: { value: new THREE.Color(col) },
      uSky: { value: new THREE.Color(sky) },
      uWarm: { value: new THREE.Color(warm) },
      uDrips: {
        value: [
          new THREE.Vector4(0, 0, -100, 0),
          new THREE.Vector4(0, 0, -100, 0),
          new THREE.Vector4(0, 0, -100, 0),
          new THREE.Vector4(0, 0, -100, 0)
        ]
      }
    },
    vertexShader: `
      varying vec3 vWPos;
      void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vWPos = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `
      uniform float uTime, uRainMix, uOpacity; uniform vec3 uCol, uSky, uWarm; uniform vec4 uDrips[4];
      varying vec3 vWPos;
      ${GLSL_COMMON}
      void main(){
        vec2 p = vWPos.xz;
        vec3 rp = (wetRipple(p * 2.6, uTime) + wetRipple(p * 4.3 + 3.7, uTime * 1.2 + 1.3) * 0.7) * uRainMix;
        float ring = 0.0;
        for (int i = 0; i < 4; i++) {
          float age = uTime - uDrips[i].z;
          if (age > 0.0 && age < 3.0) {
            float rr = length(p - uDrips[i].xy); float rad = age * 0.5;
            ring += sin((rr - rad) * 36.0) * (1.0 - smoothstep(0.0, 0.07, abs(rr - rad))) * exp(-age * 1.4) * uDrips[i].w;
          }
        }
        vec3 V = normalize(cameraPosition - vWPos);
        float fres = pow(1.0 - clamp(V.y, 0.0, 1.0), 2.0);
        vec3 col = mix(uCol, uSky, 0.2 + 0.55 * fres);
        col += uWarm * (0.06 + 0.22 * fres);
        col += vec3(0.75, 0.88, 1.0) * (rp.z * 0.05 + abs(ring) * 0.32);
        gl_FragColor = vec4(col, mix(uOpacity, 1.0, fres));
      }`
  });
}

export function createSignMaterial(map, { gain = 1, additive = false, transparent = true, side = THREE.DoubleSide } = {}) {
  const mat = new THREE.MeshBasicMaterial({
    map,
    transparent,
    side,
    depthWrite: !transparent,
    toneMapped: false
  });
  mat.color.setScalar(gain);
  if (additive) {
    mat.blending = THREE.AdditiveBlending;
    mat.depthWrite = false;
  }
  return mat;
}

export function createVortexPortalMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: courtyardUniforms.time,
      uBoost: { value: 0 }
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uTime, uBoost;
      varying vec2 vUv;
      ${GLSL_COMMON}
      void main(){
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float a = atan(p.y, p.x);
        float t = uTime * (1.35 + uBoost * 1.4);

        // Swirling logarithmic cyber vortex arms
        float swirl1 = sin(a * 5.0 - log(r + 0.065) * 9.5 + t * 3.2);
        float swirl2 = sin(a * 8.0 + log(r + 0.09) * 13.0 - t * 2.4);
        float spiral = smoothstep(-0.25, 0.95, swirl1 * 0.65 + swirl2 * 0.35);

        // Concentric pulsing dimensional rings + digital scanlines
        float ring = pow(0.5 + 0.5 * sin(r * 24.0 - t * 5.2), 4.0) * smoothstep(0.12, 0.85, r);
        float rim = smoothstep(0.62, 0.96, r) * (1.0 - smoothstep(0.95, 1.0, r));
        float core = exp(-r * r * 11.5);

        // Subtle animated cyber plasma & starlight dust
        float angN = vnoise(vec2(a * 2.5 + t * 0.7, r * 7.0 - t * 1.6));
        float sparks = pow(vnoise(vec2(a * 9.0 - t * 1.8, r * 16.0 - t * 2.6)), 6.0) * 2.4;

        vec3 deepVoid = vec3(0.04, 0.06, 0.22);
        vec3 cyan = vec3(0.18, 0.92, 1.0);
        vec3 violet = vec3(0.58, 0.30, 1.0);
        vec3 magenta = vec3(1.0, 0.28, 0.76);
        vec3 gold = vec3(1.0, 0.84, 0.45);

        vec3 col = mix(deepVoid, violet, smoothstep(0.08, 0.82, r) * (0.45 + 0.55 * angN));
        col += cyan * spiral * (0.65 + 0.35 * (1.0 - r)) * 1.25;
        col += magenta * ring * (0.55 + 0.45 * sin(a * 3.0 + t * 2.0));
        col += mix(cyan, gold, 0.45 + 0.45 * sin(a * 4.0 - t * 2.5)) * rim * 2.4;
        col += mix(vec3(0.85, 0.98, 1.0), gold, 0.38) * core * (1.65 + uBoost * 1.1);
        col += vec3(0.85, 0.96, 1.0) * sparks * smoothstep(0.08, 0.92, r);
        col *= 1.0 + uBoost * 0.55;

        float edgeFade = 1.0 - smoothstep(0.88, 1.0, r);
        float alpha = clamp((0.52 + spiral * 0.32 + rim * 0.45 + core * 0.55) * edgeFade, 0.0, 1.0);
        gl_FragColor = vec4(col * edgeFade, alpha);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
}

export function createConeBeamMaterial(color, power, height) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uTime: courtyardUniforms.time,
      uPow: { value: power },
      uH: { value: height },
      uPh: { value: rand(10) }
    },
    vertexShader: `
      uniform float uH; varying float vT; varying vec3 vN; varying vec3 vV;
      void main(){
        vT = clamp(-position.y / uH, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uTime, uPow, uPh; varying float vT; varying vec3 vN; varying vec3 vV;
      void main(){
        float edge = pow(clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 1.5);
        float a = edge * pow(clamp(1.0 - vT, 0.0, 1.0), 1.25) * uPow * (0.82 + 0.18 * sin(uTime * 2.1 + uPh));
        gl_FragColor = vec4(uColor * a, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
}

export function addStyledMesh(parent, mesh, opts = {}) {
  mesh.castShadow = !!opts.cast;
  mesh.receiveShadow = !!opts.receive;
  if (opts.outline !== true) mesh.layers.set(1);
  if (opts.order !== undefined) mesh.renderOrder = opts.order;
  parent.add(mesh);
  return mesh;
}

export function createCourtyardMaterials(puddleSpots) {
  const T = {
    brick: brickTex(),
    stone: stoneTex(),
    wood: woodTex(),
    tile: tileTex(),
    plank: plankTex(),
    mat: matTex(),
    glow: glowTex(),
    lantern: lanternTex(),
    curtain: curtainTex(),
    label: labelTex(),
    cushion: cushionTex()
  };
  T.puddle = puddleTex(puddleSpots);
  courtyardUniforms.puddleTex.value = T.puddle;

  const gradHard = createToonGradient([0, 0, 0, 26, 150, 222, 255, 255]);
  const gradSoft = createToonGradient([20, 20, 20, 60, 170, 230, 255, 255]);
  const toon = opts => new THREE.MeshToonMaterial({ gradientMap: gradHard, vertexColors: true, ...opts });
  const M = {};
  const reg = (name, mat, flags = {}) => {
    M[name] = { mat, ...flags };
  };

  reg('brick', toon({ map: T.brick }));
  reg('stone', toon({ map: T.stone }));
  reg('tile', toon({ map: T.tile }));
  reg('wood', toon({ map: T.wood }));
  reg('plank', toon({ map: T.plank }));
  reg('mat', toon({ map: T.mat, gradientMap: gradSoft }));
  reg('cushion', toon({ map: T.cushion, gradientMap: gradSoft }));
  reg('paint', toon({}));
  reg('paintDS', toon({ side: THREE.DoubleSide }));
  reg('soft', toon({ gradientMap: gradSoft }));
  reg('paper', toon({ emissive: 0xffb35e, emissiveIntensity: .9 }), { cast: false });
  reg('curtain', toon({ map: T.curtain, side: THREE.DoubleSide, alphaTest: .5 }), { cast: false });
  reg('label', toon({ map: T.label }));
  reg('ground', createWetToonMaterial({
    map: T.stone, gradientMap: gradHard, wet: .5, puddle: 1, ripple: 1, streak: 1, dark: .4
  }), { cast: false });
  reg('channel', createWetToonMaterial({
    color: 0x16304a, gradientMap: gradHard, wet: .95, puddle: 1, ripple: 1.3, streak: .4, dark: 0
  }), { cast: false });
  reg('glass', createRainGlassMaterial(), { noOutline: true, cast: false, receive: false });
  reg('neonA', new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), { noOutline: true, cast: false, receive: false });
  reg('neonB', new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), { noOutline: true, cast: false, receive: false });
  reg('neonC', new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), { noOutline: true, cast: false, receive: false });
  reg('neonD', new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), { noOutline: true, cast: false, receive: false });
  reg('pool', new THREE.MeshBasicMaterial({
    map: T.glow,
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  }), { noOutline: true, cast: false, receive: false });

  return {
    M,
    T,
    G: gradHard,
    GSoft: gradSoft
  };
}
