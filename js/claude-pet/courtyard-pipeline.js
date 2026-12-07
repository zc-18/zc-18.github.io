import * as THREE from '../lib/pet/three.module.js';
import { courtyardUniforms } from './courtyard-shaders.js';

const QUAD_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const NAN_GUARD = `
bool badF(float x){ return (floatBitsToUint(x) & 0x7F800000u) == 0x7F800000u; }
vec3 sane(vec3 c){ return (badF(c.r) || badF(c.g) || badF(c.b)) ? vec3(0.0) : clamp(c, vec3(0.0), vec3(1000.0)); }
`;

const BLOOM_PRE_FRAG = NAN_GUARD + `
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThr; uniform float uKnee; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb
         + texture2D(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  c *= 0.25;
  c = min(sane(c), vec3(12.0));
  float br = max(c.r, max(c.g, c.b));
  float soft = clamp(br - uThr + uKnee, 0.0, 2.0 * uKnee);
  soft = soft * soft / (4.0 * uKnee + 1e-4);
  c *= max(soft, br - uThr) / max(br, 1e-4);
  gl_FragColor = vec4(c, 1.0);
}`;

const BLOOM_DOWN_FRAG = `
uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
  c += texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb;
  c += texture2D(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  gl_FragColor = vec4(c / 8.0, 1.0);
}`;

const BLOOM_UP_FRAG = `
uniform sampler2D tSrc; uniform sampler2D tAdd; uniform vec2 uTexel; uniform float uSpread; varying vec2 vUv;
void main(){
  vec2 o = uTexel * uSpread;
  vec3 c = texture2D(tSrc, vUv + vec2(-o.x * 2.0, 0.0)).rgb + texture2D(tSrc, vUv + vec2(o.x * 2.0, 0.0)).rgb
         + texture2D(tSrc, vUv + vec2(0.0, -o.y * 2.0)).rgb + texture2D(tSrc, vUv + vec2(0.0, o.y * 2.0)).rgb;
  c += (texture2D(tSrc, vUv + vec2(-o.x, o.y)).rgb + texture2D(tSrc, vUv + vec2(o.x, o.y)).rgb
      + texture2D(tSrc, vUv + vec2(-o.x, -o.y)).rgb + texture2D(tSrc, vUv + vec2(o.x, -o.y)).rgb) * 2.0;
  gl_FragColor = vec4(c / 12.0 + texture2D(tAdd, vUv).rgb, 1.0);
}`;

const COMPOSITE_FRAG = NAN_GUARD + `
uniform sampler2D tColor, tNormal, tDepth, tBloom;
uniform vec2 uTexel; uniform float uNear, uFar, uThick, uInk, uBloom, uTime, uVig;
varying vec2 vUv;
float rawD(vec2 uv){ return texture2D(tDepth, uv).x; }
vec3 nrm(vec2 uv){ return texture2D(tNormal, uv).xyz * 2.0 - 1.0; }
vec3 softClip(vec3 c){ vec3 hi = 0.72 + 0.28 * (1.0 - exp(-(c - 0.72) / 0.28)); return mix(c, hi, step(0.72, c)); }
vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main(){
  vec2 o = uTexel * uThick;
  vec2 uv = vUv;
  float d0 = rawD(uv);
  float dl = rawD(uv - vec2(o.x, 0.0)), dr = rawD(uv + vec2(o.x, 0.0));
  float du = rawD(uv + vec2(0.0, o.y)), dd = rawD(uv - vec2(0.0, o.y));
  float z0 = uNear * uFar / (uFar - d0 * (uFar - uNear));
  float lap = abs(dl + dr - 2.0 * d0) + abs(du + dd - 2.0 * d0);
  float de = lap * z0 / uNear;
  vec3 n0 = nrm(uv);
  float ne = max(max(1.0 - dot(n0, nrm(uv - vec2(o.x, 0.0))), 1.0 - dot(n0, nrm(uv + vec2(o.x, 0.0)))),
                 max(1.0 - dot(n0, nrm(uv + vec2(0.0, o.y))), 1.0 - dot(n0, nrm(uv - vec2(0.0, o.y)))));
  float e = max(smoothstep(0.016, 0.045, de), smoothstep(0.24, 0.52, ne));
  e *= step(d0, 0.99995);

  vec3 col = sane(texture2D(tColor, uv).rgb);
  // Subtle Contrast-Adaptive Sharpening (CAS) for razor-crisp textures, text & architectural edges
  vec3 cL = sane(texture2D(tColor, uv - vec2(uTexel.x, 0.0)).rgb);
  vec3 cR = sane(texture2D(tColor, uv + vec2(uTexel.x, 0.0)).rgb);
  vec3 cU = sane(texture2D(tColor, uv + vec2(0.0, uTexel.y)).rgb);
  vec3 cD = sane(texture2D(tColor, uv - vec2(0.0, uTexel.y)).rgb);
  vec3 mn = min(col, min(min(cL, cR), min(cU, cD)));
  vec3 mx = max(col, max(max(cL, cR), max(cU, cD)));
  vec3 amp = clamp(min(mn, 2.0 - mx) / max(mx, vec3(1e-4)), 0.0, 1.0);
  float wSharp = -0.145 * sqrt(max(amp.r, max(amp.g, amp.b)));
  col = max((col + (cL + cR + cU + cD) * wSharp) / (1.0 + 4.0 * wSharp), vec3(0.0));

  vec3 bloom = sane(texture2D(tBloom, uv).rgb);
  col += bloom * uBloom;
  float fade = clamp(1.0 - (z0 - 60.0) / 90.0, 0.35, 1.0);
  vec3 ink = mix(vec3(0.014, 0.020, 0.056), col * 0.28, 0.40);
  col = mix(col, ink, e * uInk * fade);
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col * vec3(0.95, 0.99, 1.08), col * vec3(1.04, 1.0, 0.96), smoothstep(0.08, 0.6, l));
  float v = length((uv - 0.5) * vec2(1.15, 1.0));
  col *= 1.0 - uVig * smoothstep(0.46, 0.96, v);
  col = toSRGB(softClip(max(col, vec3(0.0))));
  gl_FragColor = vec4(col, 1.0);
}`;

function quadShader(fragmentShader, uniforms) {
  return new THREE.ShaderMaterial({
    vertexShader: QUAD_VERT,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false
  });
}

class FullscreenQuad {
  constructor() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.mesh = new THREE.Mesh(geo, null);
    this.mesh.frustumCulled = false;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scene = new THREE.Scene();
    this.scene.add(this.mesh);
  }

  render(renderer, material, target) {
    this.mesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.cam);
  }

  dispose() {
    this.mesh.geometry.dispose();
  }
}

export function bakeHeightMap(renderer, scene, hideList = []) {
  const rt = new THREE.WebGLRenderTarget(512, 512, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter
  });
  const cam = new THREE.OrthographicCamera(-17, 17, 17, -17, .1, 90);
  cam.position.set(0, 60, 0);
  cam.up.set(0, 0, -1);
  cam.lookAt(0, 0, 0);
  cam.layers.set(0);

  const heightMat = new THREE.ShaderMaterial({
    vertexShader: `
      varying float vY;
      void main(){
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
        p = instanceMatrix * p;
        #endif
        vec4 wp = modelMatrix * p; vY = wp.y;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: 'varying float vY; void main(){ gl_FragColor = vec4(clamp(vY / 32.0, 0.0, 1.0), 0.0, 0.0, 1.0); }',
    side: THREE.DoubleSide
  });

  let rootScene = scene;
  while (rootScene.parent) rootScene = rootScene.parent;
  const hidden = [];
  const hideObj = obj => {
    if (!obj || !obj.visible) return;
    hidden.push(obj);
    obj.visible = false;
  };
  for (const obj of hideList) hideObj(obj);
  if (rootScene !== scene) {
    for (const child of rootScene.children) {
      if (child !== scene) hideObj(child);
    }
  }

  const prevOverride = rootScene.overrideMaterial;
  rootScene.overrideMaterial = heightMat;

  const prevClear = renderer.getClearColor(new THREE.Color());
  const prevAlpha = renderer.getClearAlpha();
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 1);
  renderer.render(rootScene, cam);

  const data = new Uint8Array(512 * 512 * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, 512, 512, data);
  renderer.setRenderTarget(null);
  renderer.setClearColor(prevClear, prevAlpha);

  for (const obj of hidden) obj.visible = true;
  rootScene.overrideMaterial = prevOverride;
  heightMat.dispose();
  courtyardUniforms.heightTex.value = rt.texture;

  return {
    rt,
    data,
    size: 512,
    at(x, z) {
      const ix = Math.min(511, Math.max(0, Math.floor((x / 34 + .5) * 512)));
      const iz = Math.min(511, Math.max(0, Math.floor((.5 - z / 34) * 512)));
      return (data[(iz * 512 + ix) * 4] / 255) * 32;
    },
    dispose() {
      rt.dispose();
    }
  };
}

export class CourtyardPipeline {
  constructor(renderer, scene, camera, { hideInReflection = [], lowPower = false, mobile = false } = {}) {
    this.r = renderer;
    this.scene = scene;
    this.camera = camera;
    this.hideInReflection = hideInReflection;
    this.lowPower = lowPower;
    this.mobile = mobile;
    this.quad = new FullscreenQuad();
    this.mirror = new THREE.PerspectiveCamera();
    this.mirror.layers.enableAll();
    this.normalMat = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
    this.samples = lowPower || mobile ? 0 : 2;
    this._frameCount = 0;
    this.levels = 5;
    this.params = { thr: 1.15, knee: .18, bloom: .54, ink: .56, thick: .95, vig: .24 };
    this.bloomRT = [];
    this.upRT = [];
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._m = new THREE.Matrix4();
    this._clear = new THREE.Color();
    this.w = 2;
    this.h = 2;

    this.mPre = quadShader(BLOOM_PRE_FRAG, {
      tSrc: { value: null }, uTexel: { value: new THREE.Vector2() },
      uThr: { value: .9 }, uKnee: { value: .3 }
    });
    this.mDown = quadShader(BLOOM_DOWN_FRAG, {
      tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }
    });
    this.mUp = quadShader(BLOOM_UP_FRAG, {
      tSrc: { value: null }, tAdd: { value: null },
      uTexel: { value: new THREE.Vector2() }, uSpread: { value: 1 }
    });
    this.mComp = quadShader(COMPOSITE_FRAG, {
      tColor: { value: null }, tNormal: { value: null },
      tDepth: { value: null }, tBloom: { value: null },
      uTexel: { value: new THREE.Vector2() },
      uNear: { value: 1 }, uFar: { value: 300 },
      uThick: { value: 1.3 }, uInk: { value: .9 },
      uBloom: { value: .8 }, uTime: courtyardUniforms.time,
      uVig: { value: .4 }
    });
    courtyardUniforms.reflGain.value = lowPower ? 0 : 1;
  }

  _disposeTargets() {
    const free = rt => {
      if (!rt) return;
      if (rt.depthTexture) rt.depthTexture.dispose();
      rt.dispose();
    };
    free(this.colorRT);
    free(this.normalRT);
    free(this.reflRT);
    this.bloomRT.forEach(free);
    this.upRT.forEach(free);
    this.bloomRT = [];
    this.upRT = [];
  }

  setLowPower(lowPower) {
    if (this.lowPower === lowPower) return;
    this.lowPower = lowPower;
    this.samples = lowPower || this.mobile ? 0 : 2;
    courtyardUniforms.reflGain.value = lowPower ? 0 : 1;
    if (this.w > 2 && this.h > 2) this.setSize(this.w, this.h);
  }

  setSize(w, h) {
    w = Math.max(2, Math.floor(w));
    h = Math.max(2, Math.floor(h));
    this.w = w;
    this.h = h;
    this._disposeTargets();

    const bloomOpts = {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false
    };
    this.colorRT = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples: this.samples,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter
    });
    this.colorRT.depthTexture = new THREE.DepthTexture(w, h);
    this.normalRT = new THREE.WebGLRenderTarget(w, h, {
      samples: 0,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter
    });

    const rw = Math.max(2, w >> 1), rh = Math.max(2, h >> 1);
    this.reflRT = new THREE.WebGLRenderTarget(rw, rh, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter
    });
    courtyardUniforms.reflTex.value = this.reflRT.texture;

    let bw = rw, bh = rh;
    for (let i = 0; i < this.levels; i++) {
      this.bloomRT.push(new THREE.WebGLRenderTarget(bw, bh, bloomOpts));
      if (i < this.levels - 1) this.upRT.push(new THREE.WebGLRenderTarget(bw, bh, bloomOpts));
      bw = Math.max(2, bw >> 1);
      bh = Math.max(2, bh >> 1);
    }
  }

  _updateMirror() {
    const cam = this.camera, mirror = this.mirror;
    cam.updateMatrixWorld();
    const pos = this._v.setFromMatrixPosition(cam.matrixWorld);
    const rot = this._m.extractRotation(cam.matrixWorld);
    const look = this._v2.set(0, 0, -1).applyMatrix4(rot).add(pos);
    mirror.position.set(pos.x, -pos.y, pos.z);
    const up = this._up.set(0, 1, 0).applyMatrix4(rot);
    up.y *= -1;
    mirror.up.copy(up);
    mirror.lookAt(look.x, -look.y, look.z);
    mirror.near = cam.near;
    mirror.far = cam.far;
    mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(cam.projectionMatrix);
    mirror.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    courtyardUniforms.reflMat.value
      .set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1)
      .multiply(mirror.projectionMatrix)
      .multiply(mirror.matrixWorldInverse);
  }

  render() {
    const r = this.r, scene = this.scene, cam = this.camera, p = this.params;
    r.getClearColor(this._clear);
    const prevAlpha = r.getClearAlpha();
    this._frameCount++;
    if (this._frameCount <= 4 || (this._frameCount % 2 === 0)) {
      r.shadowMap.needsUpdate = true;
    }

    if (!this.lowPower) {
      this._updateMirror();
      const targets = (this.hideInReflection || []).filter(Boolean);
      const prevVis = targets.map(obj => obj.visible);
      for (const obj of targets) obj.visible = false;
      r.setRenderTarget(this.reflRT);
      r.setClearColor(0x05070f, 1);
      r.render(scene, this.mirror);
      targets.forEach((obj, idx) => { obj.visible = prevVis[idx]; });
    }

    cam.layers.enableAll();
    r.setRenderTarget(this.colorRT);
    r.setClearColor(0x05070f, 1);
    r.render(scene, cam);

    scene.overrideMaterial = this.normalMat;
    cam.layers.set(0);
    r.setRenderTarget(this.normalRT);
    r.setClearColor(0x8080ff, 1);
    r.render(scene, cam);
    scene.overrideMaterial = null;
    cam.layers.enableAll();
    r.setClearColor(this._clear, prevAlpha);

    const quad = this.quad;
    this.mPre.uniforms.tSrc.value = this.colorRT.texture;
    this.mPre.uniforms.uTexel.value.set(.5 / this.w, .5 / this.h);
    this.mPre.uniforms.uThr.value = p.thr;
    this.mPre.uniforms.uKnee.value = p.knee;
    quad.render(r, this.mPre, this.bloomRT[0]);

    for (let i = 1; i < this.levels; i++) {
      const src = this.bloomRT[i - 1];
      this.mDown.uniforms.tSrc.value = src.texture;
      this.mDown.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
      quad.render(r, this.mDown, this.bloomRT[i]);
    }

    let cur = this.bloomRT[this.levels - 1];
    for (let i = this.levels - 2; i >= 0; i--) {
      this.mUp.uniforms.tSrc.value = cur.texture;
      this.mUp.uniforms.tAdd.value = this.bloomRT[i].texture;
      this.mUp.uniforms.uTexel.value.set(1 / cur.width, 1 / cur.height);
      quad.render(r, this.mUp, this.upRT[i]);
      cur = this.upRT[i];
    }

    const u = this.mComp.uniforms;
    u.tColor.value = this.colorRT.texture;
    u.tNormal.value = this.normalRT.texture;
    u.tDepth.value = this.colorRT.depthTexture;
    u.tBloom.value = cur.texture;
    u.uTexel.value.set(1 / this.w, 1 / this.h);
    u.uNear.value = cam.near;
    u.uFar.value = cam.far;
    u.uThick.value = p.thick * Math.max(.75, this.h / 1080);
    u.uInk.value = p.ink;
    u.uBloom.value = p.bloom;
    u.uVig.value = p.vig;
    quad.render(r, this.mComp, null);
  }

  dispose() {
    this._disposeTargets();
    this.normalMat.dispose();
    this.mPre.dispose();
    this.mDown.dispose();
    this.mUp.dispose();
    this.mComp.dispose();
    this.quad.dispose();
  }
}
