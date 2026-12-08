import * as THREE from '../lib/pet/three.module.js';
import { mergeGeometries } from '../lib/pet/BufferGeometryUtils.js';
import { TAU, rand, randInt, pick } from './courtyard-tex.js';
import { courtyardUniforms, GLSL_COMMON } from './courtyard-shaders.js';
import { lerpVal, rgbArr, buildLanternMeshes } from './courtyard-geom.js';

const PLANT_TINTS = [5214026, 6266962, 4160069, 7844698];
const RAIN_H = 17;
const RAIN_R = 19;
const GRAVITY = 9.8;
const MAX_RINGS = 80;
const fmt = v => v.toFixed(2);

function buildBananaLeafGeo(len, wid, a0, droop, fold, tint) {
  const pos = [], col = [], idx = [];
  const baseC = rgbArr(tint);
  const veinC = rgbArr(12899978);
  const edgeC = rgbArr(3103284);
  const spine = [];
  let sy = 0, sz = 0;
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const ang = a0 - droop * Math.pow(t, 1.5);
    if (i > 0) {
      const step = len / 12;
      sy += Math.sin(ang) * step;
      sz += Math.cos(ang) * step;
    }
    spine.push([sy, sz, ang, t]);
  }
  for (let i = 0; i <= 12; i++) {
    const [py, pz, ang, t] = spine[i];
    const w = t < .1 ? .024 : .024 + (wid - .024) * Math.pow(Math.sin(Math.PI * Math.pow((t - .1) / .9, .8)), .62);
    for (let j = 0; j <= 4; j++) {
      const u = -1 + (2 * j) / 4;
      const curl = -Math.abs(u) * w * fold - u * u * w * .12;
      pos.push(u * w, py + Math.cos(ang) * curl, pz - Math.sin(ang) * curl);
      const au = Math.abs(u);
      const c = au < .01
        ? veinC
        : [lerpVal(baseC[0], edgeC[0], au * .45), lerpVal(baseC[1], edgeC[1], au * .45), lerpVal(baseC[2], edgeC[2], au * .45)];
      col.push(c[0], c[1], c[2]);
    }
  }
  const row = 5;
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 4; j++) {
      const a = i * row + j, b = a + 1, c = a + row, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const leaf = new THREE.BufferGeometry();
  leaf.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  leaf.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  leaf.setIndex(idx);
  leaf.computeVertexNormals();

  const parts = [leaf];
  const drops = randInt(3, 5);
  for (let i = 0; i < drops; i++) {
    const ri = randInt(3, 10), rj = randInt(1, 3);
    const pIdx = (ri * row + rj) * 3;
    const dr = rand(.02, .034);
    const bead = new THREE.SphereGeometry(dr, 5, 3);
    bead.deleteAttribute('uv');
    bead.translate(pos[pIdx], pos[pIdx + 1] + dr * .7, pos[pIdx + 2]);
    const cnt = bead.attributes.position.count;
    const bc = new Float32Array(cnt * 3);
    for (let k = 0; k < cnt; k++) {
      bc[k * 3] = 1.05;
      bc[k * 3 + 1] = 1.2;
      bc[k * 3 + 2] = 1.35;
    }
    bead.setAttribute('color', new THREE.BufferAttribute(bc, 3));
    parts.push(bead);
  }
  if (parts.length > 1) {
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    return merged;
  }
  return leaf;
}

function buildBambooCulmGeo() {
  const geo = new THREE.CylinderGeometry(.021, .044, 1, 10, 20, true);
  geo.translate(0, .5, 0);
  const pos = geo.attributes.position;
  const cnt = pos.count;
  const col = new Float32Array(cnt * 3);
  const cA = rgbArr(7315538), cB = rgbArr(5209919), cNode = rgbArr(10599562);
  for (let i = 0; i < cnt; i++) {
    const py = pos.getY(i);
    const segF = (py * 10) % 1;
    const isNode = segF < .10 || segF > .90;
    if (isNode) {
      pos.setX(i, pos.getX(i) * 1.18);
      pos.setZ(i, pos.getZ(i) * 1.18);
    }
    const c = isNode ? cNode : (Math.floor(py * 10 + 1e-4) % 2 ? cB : cA);
    col[i * 3] = c[0];
    col[i * 3 + 1] = c[1];
    col[i * 3 + 2] = c[2];
  }
  geo.computeVertexNormals();
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

function buildBambooClusterGeo() {
  const pos = [], nrm = [], col = [], idx = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 14; i++) {
    const az = (i / 14) * TAU + rand(-.22, .22);
    const el = -rand(.08, .72);
    const dir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    const len = rand(.34, .62), wid = rand(.055, .088);
    const side = new THREE.Vector3().crossVectors(dir, up).normalize();
    const normal = new THREE.Vector3().crossVectors(side, dir).normalize();
    const p0 = dir.clone().multiplyScalar(.04);
    const pm = dir.clone().multiplyScalar(len * .42);
    const p1 = dir.clone().multiplyScalar(len);
    p1.y -= len * .16;
    const pL = pm.clone().addScaledVector(side, wid / 2);
    const pR = pm.clone().addScaledVector(side, -wid / 2);
    const base = pos.length / 3;
    for (const v of [p0, pL, pR, p1]) {
      pos.push(v.x, v.y, v.z);
      nrm.push(normal.x, normal.y, normal.z);
    }
    const cBase = rgbArr(10538356), cMid = rgbArr(pick(PLANT_TINTS));
    col.push(...cBase, ...cMid, ...cMid, ...cBase);
    idx.push(base, base + 1, base + 3, base, base + 3, base + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  return geo;
}

export class LanternSystem {
  constructor(ctx) {
    this.ctx = ctx;
    this.items = [];
    this.disposables = [];
  }

  add(x, y, z, s = 1, halo = 1) {
    this.items.push({ x, y, z, s, ph: rand(TAU), sp: rand(.7, 1.3), halo });
  }

  build() {
    const { M, T, scene } = this.ctx;
    const { body, trim } = buildLanternMeshes();
    const count = this.items.length;
    const bodyMat = new THREE.MeshBasicMaterial({ map: T.lantern, toneMapped: false });
    this.body = new THREE.InstancedMesh(body, bodyMat, count);
    this.trim = new THREE.InstancedMesh(trim, M.paint.mat, count);
    this.body.frustumCulled = false;
    this.trim.frustumCulled = false;
    this.body.castShadow = false;
    scene.add(this.body, this.trim);
    this.disposables.push(body, trim, bodyMat);

    this.sprites = this.items.map(it => {
      const sm = new THREE.SpriteMaterial({
        map: T.glow,
        color: 16734762,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        opacity: .5
      });
      this.disposables.push(sm);
      const sp = new THREE.Sprite(sm);
      sp.scale.setScalar(2.7 * it.s * it.halo);
      sp.layers.set(1);
      scene.add(sp);
      return sp;
    });

    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._p = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this._c = new THREE.Color();
    this.update(0);
  }

  update(t) {
    if (!this.body) return;
    const { _m, _q, _e, _p, _s, _c } = this;
    this.items.forEach((it, idx) => {
      const rx = .06 * Math.sin(t * .9 * it.sp + it.ph);
      const rz = .045 * Math.sin(t * .7 * it.sp + it.ph * 1.7);
      _e.set(rx, it.ph, rz, 'YXZ');
      _q.setFromEuler(_e);
      _m.compose(_p.set(it.x, it.y, it.z), _q, _s.setScalar(it.s));
      this.body.setMatrixAt(idx, _m);
      this.trim.setMatrixAt(idx, _m);
      const flk = 1.85 + .13 * Math.sin(t * 5.3 * it.sp + it.ph * 3) + .06 * Math.sin(t * 13.1 + it.ph);
      this.body.setColorAt(idx, _c.setRGB(flk, flk * .93, flk * .9));
      this.sprites[idx].position.set(0, -.78, 0).applyMatrix4(_m);
      this.sprites[idx].material.opacity = .4 + .05 * Math.sin(t * 5.3 * it.sp + it.ph * 3);
    });
    this.body.instanceMatrix.needsUpdate = true;
    this.trim.instanceMatrix.needsUpdate = true;
    if (this.body.instanceColor) this.body.instanceColor.needsUpdate = true;
  }

  dispose() {
    for (const d of this.disposables) d.dispose?.();
  }
}

export class PlantSystem {
  constructor(ctx) {
    this.ctx = ctx;
    this.leaves = [];
    this.culms = [];
    this.circles = [];
    this.disposables = [];
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._p = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this._lm = new THREE.Matrix4();
    this._lq = new THREE.Quaternion();
    this._lp = new THREE.Vector3();
    this._ls = new THREE.Vector3();
    this.layout();
  }

  addBanana(x, z, scale = 1, count = 6, clip = null) {
    const { B } = this.ctx;
    const stemH = rand(.95, 1.35) * scale;
    // Exact circular collision matching grounded root collar & pseudostem trunk (zero air gap, zero clipping!)
    this.circles.push({ x, z, r: .20 * scale });
    // Layered pseudostem with grounded root mound and upper leaf-sheath crown
    B.cyl('stone', .24 * scale, .28 * scale, .08 * scale, x, 0, z, { seg: 8, color: 5659488 });
    B.cyl('paint', .19 * scale, .23 * scale, .10 * scale, x, .02 * scale, z, { seg: 8, color: 4537142 });
    B.cyl('paint', .085 * scale, .155 * scale, stemH, x, .04 * scale, z, { seg: 8, color: 6456642 });
    B.cyl('paint', .11 * scale, .08 * scale, .16 * scale, x, stemH - .12 * scale, z, { seg: 8, color: 7509322 });
    const az0 = rand(TAU);
    for (let i = 0; i < count; i++) {
      const f = i / (count - 1);
      const az = az0 + (i / count) * TAU + rand(-.25, .25);
      let len = lerpVal(1.9, 1.25, f) * scale * rand(.9, 1.1);
      if (clip) {
        const dx = Math.sin(az), dz = Math.cos(az);
        let lim = 99;
        if (dx > .05) lim = Math.min(lim, (clip.x1 - x) / dx);
        else if (dx < -.05) lim = Math.min(lim, (clip.x0 - x) / dx);
        if (dz > .05) lim = Math.min(lim, (clip.z1 - z) / dz);
        else if (dz < -.05) lim = Math.min(lim, (clip.z0 - z) / dz);
        len = Math.min(len, Math.max(.55 * scale, lim / .8));
      }
      this.leaves.push({
        x, y: stemH - .04, z, az, len,
        wid: len * rand(.2, .25),
        a0: lerpVal(.55, 1.25, f) + rand(-.1, .1),
        droop: lerpVal(1.25, .5, f) + rand(-.1, .1),
        fold: rand(.12, .3),
        tint: pick(PLANT_TINTS),
        ph: rand(TAU),
        amp: rand(.7, 1.3)
      });
    }
  }

  addBamboo(x, z, count = 7, scale = 1, radius = .5) {
    // Collide strictly on EACH real bamboo stalk at its exact visual ground/node radius (0.044..0.052 * th).
    // No invisible grove-wide air bubble: puppy can walk right up next to every stalk without clipping through any culm!
    for (let i = 0; i < count; i++) {
      const az = rand(TAU);
      const r = radius * Math.sqrt(rand());
      const cx = x + Math.cos(az) * r;
      const cz = z + Math.sin(az) * r;
      const th = rand(.7, 1.15);
      const clusters = [];
      const nc = randInt(5, 7);
      for (let j = 0; j < nc; j++) {
        clusters.push({
          f: lerpVal(.42, 1, j / (nc - 1)),
          az: rand(TAU),
          pitch: rand(.2, .75),
          sc: rand(.8, 1.25) * scale,
          ph: rand(TAU)
        });
      }
      this.circles.push({ x: cx, z: cz, r: .052 * th });
      this.culms.push({
        x: cx,
        z: cz,
        h: rand(3.4, 5.4) * scale,
        lean: rand(.02, .09),
        la: rand(TAU),
        th,
        ph: rand(TAU),
        yaw: rand(TAU),
        clusters
      });
    }
  }

  layout() {
    this.addBanana(-7.18, 5.78, .76, 5, { x0: -7.65, x1: -5.55, z0: 4.95, z1: 6.2 });
    this.addBanana(4.15, 5.55, .85, 5, { x0: -2, x1: 5.2, z0: 4.75, z1: 6.2 });
    this.addBanana(-14.5, 4.4, 1.05, 7, { x0: -15.8, x1: -13.4, z0: -1.5, z1: 6.6 });
    this.addBanana(-14.6, -12.6, .9, 6, { x0: -15.8, x1: -13.4, z0: -15.7, z1: -10.5 });
    this.addBanana(13.1, -13.9, .9, 6, { x0: 10.3, x1: 15.7, z0: -15.7, z1: -12.75 });
    this.addBanana(-5.6, -14.6, 1, 6, { x0: -15.7, x1: 9, z0: -15.7, z1: -13.45 });

    this.addBamboo(-14.9, 1.35, 7, 1, .45);
    this.addBamboo(-14.6, -4.6, 7, 1.05, .5);
    this.addBamboo(-14.7, -9.4, 8, .95, .55);
    this.addBamboo(1.75, 5.72, 6, .72, .34);
    this.addBamboo(-7.8, -14.8, 7, .9, .45);
    this.addBamboo(-2.6, -14.75, 6, .85, .45);
    this.addBamboo(13.9, -14.5, 5, .8, .35);
  }

  build() {
    const { M, scene } = this.ctx;
    this.leafMeshes = this.leaves.map(lf => {
      const geo = buildBananaLeafGeo(lf.len, lf.wid, lf.a0, lf.droop, lf.fold, lf.tint);
      this.disposables.push(geo);
      const m = new THREE.Mesh(geo, M.paintDS.mat);
      m.castShadow = true;
      m.receiveShadow = true;
      const g = new THREE.Group();
      g.position.set(lf.x, lf.y, lf.z);
      g.rotation.y = lf.az;
      g.add(m);
      scene.add(g);
      return { m, lf };
    });

    let totalClusters = 0;
    for (const c of this.culms) totalClusters += c.clusters.length;
    const culmGeo = buildBambooCulmGeo();
    const leafGeo = buildBambooClusterGeo();
    this.disposables.push(culmGeo, leafGeo);

    this.culmMesh = new THREE.InstancedMesh(culmGeo, M.paint.mat, this.culms.length);
    this.leafMesh = new THREE.InstancedMesh(leafGeo, M.paintDS.mat, totalClusters);
    for (const im of [this.culmMesh, this.leafMesh]) {
      im.castShadow = true;
      im.receiveShadow = true;
      im.frustumCulled = false;
      scene.add(im);
    }

    const col = new THREE.Color();
    this.culms.forEach(( _, idx) => {
      const l = rand(.82, 1.12);
      this.culmMesh.setColorAt(idx, col.setRGB(l, l, l));
    });
    let ci = 0;
    for (const c of this.culms) {
      for (let j = 0; j < c.clusters.length; j++) {
        const l = rand(.8, 1.15);
        this.leafMesh.setColorAt(ci++, col.setRGB(l, l, l));
      }
    }
    this.update(0);
  }

  update(t) {
    if (!this.culmMesh) return;
    for (const { m, lf } of this.leafMeshes) {
      const gust = .6 + .4 * Math.sin(t * .31 + lf.x * .3 + lf.z * .2);
      m.rotation.x = .05 * lf.amp * gust * Math.sin(t * 1.25 + lf.ph) + .02 * Math.sin(t * 2.9 + lf.ph * 2.1);
      m.rotation.z = .04 * lf.amp * gust * Math.sin(t * .95 + lf.ph * 1.7);
    }
    const { _m, _q, _e, _p, _s, _lm, _lq, _lp, _ls } = this;
    let ci = 0;
    this.culms.forEach((c, idx) => {
      const gust = .55 + .45 * Math.sin(t * .27 + c.x * .25 + c.z * .31);
      const rx = c.lean * Math.cos(c.la) + .035 * c.th * gust * Math.sin(t * 1.15 + c.ph) + .012 * Math.sin(t * 2.7 + c.ph * 1.9);
      const rz = c.lean * Math.sin(c.la) + .035 * c.th * gust * Math.sin(t * .9 + c.ph * 1.4);
      _e.set(rx, c.yaw, rz, 'YXZ');
      _q.setFromEuler(_e);
      _m.compose(_p.set(c.x, 0, c.z), _q, _s.set(c.th, c.h, c.th));
      this.culmMesh.setMatrixAt(idx, _m);
      for (const cl of c.clusters) {
        _lp.set(0, cl.f * c.h, 0).applyQuaternion(_q);
        _lp.x += c.x;
        _lp.z += c.z;
        _e.set(cl.pitch + .12 * Math.sin(t * 1.9 + cl.ph), cl.az + .2 * Math.sin(t * 1.3 + cl.ph * 1.3), 0, 'YXZ');
        _lq.setFromEuler(_e).premultiply(_q);
        _lm.compose(_lp, _lq, _ls.setScalar(cl.sc));
        this.leafMesh.setMatrixAt(ci++, _lm);
      }
    });
    this.culmMesh.instanceMatrix.needsUpdate = true;
    this.leafMesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const d of this.disposables) d.dispose?.();
  }
}

function quadInstancedGeo(centered) {
  const geo = new THREE.InstancedBufferGeometry();
  const pos = centered
    ? [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]
    : [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0];
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  return geo;
}

function seedAttr(count, wFn) {
  const arr = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    arr[i * 4] = rand();
    arr[i * 4 + 1] = rand();
    arr[i * 4 + 2] = rand();
    arr[i * 4 + 3] = wFn();
  }
  return new THREE.InstancedBufferAttribute(arr, 4);
}

function fxMesh(geo, mat, order) {
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.layers.set(1);
  m.renderOrder = order;
  return m;
}

function createRainMaterial(lights) {
  const count = Math.max(1, lights.length);
  const lPos = count === lights.length ? lights.map(l => l.position.clone()) : [new THREE.Vector3(0, 6, 0)];
  const lCol = count === lights.length ? lights.map(l => l.color.clone()) : [new THREE.Color(.5, .7, 1)];
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: courtyardUniforms.time,
      uRainMix: courtyardUniforms.rainMix,
      tHeight: courtyardUniforms.heightTex,
      uPix: { value: .001 },
      uWind: { value: new THREE.Vector3(.13, 0, .05) },
      uLPos: { value: lPos },
      uLCol: { value: lCol }
    },
    vertexShader: `
      attribute vec4 aSeed;
      uniform float uTime, uRainMix, uPix;
      uniform vec3 uWind;
      uniform sampler2D tHeight;
      uniform vec3 uLPos[${count}];
      uniform vec3 uLCol[${count}];
      varying vec2 vUv;
      varying vec3 vCol;
      ${GLSL_COMMON}
      void main(){
        float sp = aSeed.w;
        float cyc = aSeed.z + uTime * sp / ${fmt(RAIN_H)};
        float k = floor(cyc), ph = fract(cyc);
        vec2 h = hash22(vec2(aSeed.x * 91.7 + k * 3.1, aSeed.y * 57.3 + k * 1.37));
        float y = ${fmt(RAIN_H)} * (1.0 - ph);
        vec2 xz = vec2(mix(-${fmt(RAIN_R)}, ${fmt(RAIN_R)}, h.x), mix(-${fmt(RAIN_R)}, ${fmt(RAIN_R)}, h.y)) + uWind.xz * (${fmt(RAIN_H)} - y);
        float hgt = texture2D(tHeight, vec2(xz.x / 34.0 + 0.5, 0.5 - xz.y / 34.0)).r * 32.0;
        float yc = max(y, hgt + 0.03);
        vec3 dir = normalize(vec3(uWind.x, -1.0, uWind.z));
        vec3 wp = vec3(xz.x, yc, xz.y) - dir * (position.y * (0.4 + 0.03 * sp));
        vec3 toCam = cameraPosition - wp;
        vec3 cx = cross(dir, toCam);
        vec3 side = cx / max(length(cx), 1e-6);
        wp += side * position.x * max(0.008, length(toCam) * uPix * 0.55);
        vec3 col = vec3(0.50, 0.62, 0.92) * 0.2;
        for (int i = 0; i < ${count}; i++) {
          vec3 d = uLPos[i] - wp;
          col += uLCol[i] * (1.1 / (1.0 + dot(d, d) * 0.35));
        }
        float edge = 1.0 - smoothstep(${fmt(RAIN_R - 4)}, ${fmt(RAIN_R)}, max(abs(xz.x), abs(xz.y)));
        float top = 1.0 - smoothstep(${fmt(RAIN_H - 3)}, ${fmt(RAIN_H)}, y);
        float aboveRoof = step(hgt + 0.05, y);
        vCol = col * edge * top * aboveRoof * uRainMix * (0.7 + 0.5 * aSeed.w / 19.0);
        vUv = position.xy;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vCol;
      void main(){
        vec2 uv = clamp(vUv, vec2(-1.0, 0.0), vec2(1.0, 1.0));
        float a = max(1.0 - abs(uv.x), 0.0) * pow(max(1.0 - uv.y, 0.0), 1.4);
        gl_FragColor = vec4(vCol * a, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
}

function createSplashMaterial(waters) {
  const count = Math.max(1, waters.length);
  const wArr = waters.length
    ? waters.map(w => new THREE.Vector4(w.x, w.z, w.hw ?? w.r, w.hd ?? w.r))
    : [new THREE.Vector4(0, 0, 0, 0)];
  const wyArr = waters.length ? waters.map(w => w.y) : [0];
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: courtyardUniforms.time,
      uRainMix: courtyardUniforms.rainMix,
      tHeight: courtyardUniforms.heightTex,
      uW: { value: wArr },
      uWY: { value: wyArr }
    },
    vertexShader: `
      attribute vec4 aSeed;
      uniform float uTime, uRainMix;
      uniform sampler2D tHeight;
      uniform vec4 uW[${count}];
      uniform float uWY[${count}];
      varying vec2 vUv;
      varying float vA;
      ${GLSL_COMMON}
      float H(vec2 p){ return texture2D(tHeight, vec2(p.x / 34.0 + 0.5, 0.5 - p.y / 34.0)).r * 32.0; }
      void main(){
        float cyc = aSeed.z + uTime * aSeed.w;
        float k = floor(cyc), ph = fract(cyc);
        vec2 h = hash22(vec2(aSeed.x * 71.3 + k * 2.7, aSeed.y * 43.9 + k * 1.9));
        vec2 xz = vec2(mix(-16.2, 16.2, h.x), mix(-16.2, 16.2, h.y));
        float e = 0.09;
        float hC = H(xz), hL = H(xz - vec2(e, 0.0)), hR = H(xz + vec2(e, 0.0)), hD = H(xz - vec2(0.0, e)), hU = H(xz + vec2(0.0, e));
        vec3 n = normalize(vec3(hL - hR, 2.0 * e, hD - hU));
        float fl = smoothstep(0.72, 0.93, n.y);
        for (int i = 0; i < ${count}; i++) {
          vec2 d = abs(xz - uW[i].xy);
          if (d.x < uW[i].z && d.y < uW[i].w) { hC = uWY[i]; n = vec3(0.0, 1.0, 0.0); fl = 1.0; }
        }
        float rad = 0.035 + 0.13 * ph;
        vec3 tx = normalize(cross(n, vec3(0.0, 0.0, 1.0)));
        vec3 ty = cross(n, tx);
        vec3 wp = vec3(xz.x, hC, xz.y) + n * 0.035 + (tx * position.x + ty * position.y) * rad;
        vUv = position.xy;
        vA = uRainMix * fl * pow(max(1.0 - ph, 0.0), 1.6) * (1.0 - smoothstep(15.4, 16.3, max(abs(xz.x), abs(xz.y))));
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      varying float vA;
      void main(){
        float r = length(vUv);
        float ring = smoothstep(0.55, 0.8, r) * (1.0 - smoothstep(0.86, 1.0, r));
        gl_FragColor = vec4(vec3(0.62, 0.78, 1.0) * ring * vA * 0.55, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -30
  });
}

function createRingMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: `
      attribute vec4 aRing;
      attribute float aRingR;
      varying vec2 vUv;
      varying float vA;
      void main(){
        float age = aRing.w;
        float rad = (0.05 + 0.32 * clamp(age, 0.0, 1.4)) * aRingR;
        vUv = position.xy;
        vA = age < 0.0 ? 0.0 : pow(max(1.0 - clamp(age / 1.4, 0.0, 1.0), 0.0), 1.5);
        gl_Position = projectionMatrix * viewMatrix * vec4(aRing.xyz + vec3(position.x, 0.025, position.y) * rad, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      varying float vA;
      void main(){
        float r = length(vUv);
        float ring = smoothstep(0.6, 0.82, r) * (1.0 - smoothstep(0.88, 1.0, r)) + (1.0 - smoothstep(0.0, 0.3, r)) * 0.5 * step(r, 0.3);
        gl_FragColor = vec4(vec3(0.72, 0.88, 1.0) * ring * vA * 0.78, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -30
  });
}

function buildSteamMesh(ctx, group, disposables) {
  const steam = ctx.steam || [];
  if (!steam.length) return null;
  const per = 9, total = steam.length * per;
  const geo = quadInstancedGeo(true);
  const posArr = new Float32Array(total * 3);
  const seedArr = new Float32Array(total * 4);
  steam.forEach((s, i) => {
    for (let j = 0; j < per; j++) {
      const idx = i * per + j;
      posArr.set([s[0], s[1], s[2]], idx * 3);
      seedArr.set([rand(), rand(.22, .4), rand(TAU), s[3] * rand(.8, 1.25)], idx * 4);
    }
  });
  geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(posArr, 3));
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seedArr, 4));
  geo.instanceCount = total;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: courtyardUniforms.time,
      map: { value: ctx.T.glow },
      uColor: { value: new THREE.Color(1, .8, .58) }
    },
    vertexShader: `
      attribute vec3 aPos;
      attribute vec4 aSeed;
      uniform float uTime;
      varying vec2 vUv;
      varying float vA;
      ${GLSL_COMMON}
      void main(){
        float cyc = aSeed.x + uTime * aSeed.y;
        float k = floor(cyc), ph = fract(cyc);
        vec2 h = hash22(vec2(aSeed.x * 37.0 + k, aSeed.z * 91.0));
        vec3 c = aPos + vec3((h.x - 0.5) * 0.14 + sin(ph * 3.0 + aSeed.z) * 0.1 * ph, ph * (0.85 + 0.5 * h.y), (h.y - 0.5) * 0.14 + cos(ph * 2.6 + aSeed.x) * 0.1 * ph);
        vec4 mv = viewMatrix * vec4(c, 1.0);
        mv.xy += position.xy * aSeed.w * (0.14 + 0.4 * ph);
        gl_Position = projectionMatrix * mv;
        vUv = position.xy;
        vA = smoothstep(0.0, 0.12, ph) * pow(max(1.0 - ph, 0.0), 1.4);
      }`,
    fragmentShader: `
      uniform sampler2D map;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying float vA;
      void main(){
        gl_FragColor = vec4(uColor * texture2D(map, vUv * 0.5 + 0.5).a * vA * 0.2, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  disposables.push(geo, mat);
  const mesh = fxMesh(geo, mat, 7);
  group.add(mesh);
  return mesh;
}

function buildFireflyMesh(ctx, group, disposables) {
  const count = 42;
  const geo = quadInstancedGeo(true);
  const orig = new Float32Array(count * 4);
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    // Cluster gently around courtyard greenery, rills, and lantern eaves
    const zone = i % 3;
    const x = zone === 0 ? rand(-7.2, 4.2) : zone === 1 ? rand(-12.5, 9.0) : rand(-10, 12.5);
    const z = zone === 0 ? rand(-4.8, 5.8) : zone === 1 ? rand(-5.0, 6.2) : rand(6.8, 12.8);
    const y = rand(.45, 2.85);
    orig.set([x, y, z, i % 4 === 0 ? 1 : 0], i * 4);
    seed.set([rand(TAU), rand(.35, .78), rand(.05, .11), rand(TAU)], i * 4);
  }
  geo.setAttribute('aOrig', new THREE.InstancedBufferAttribute(orig, 4));
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  geo.instanceCount = count;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: courtyardUniforms.time,
      uRainMix: courtyardUniforms.rainMix,
      map: { value: ctx.T.glow }
    },
    vertexShader: `
      attribute vec4 aOrig;
      attribute vec4 aSeed;
      uniform float uTime, uRainMix;
      varying vec2 vUv;
      varying vec3 vCol;
      void main(){
        float t = uTime * aSeed.y + aSeed.x;
        vec3 p = aOrig.xyz + vec3(
          sin(t) * 0.65 + cos(t * 0.47 + aSeed.w) * 0.25,
          sin(t * 1.3 + aSeed.w) * 0.32,
          cos(t * 0.83) * 0.65
        );
        float pulse = 0.45 + 0.55 * sin(uTime * 2.6 + aSeed.w * 2.0);
        float gain = mix(1.25, 0.26, uRainMix) * pulse;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        mv.xy += position.xy * aSeed.z * mix(1.25, 0.85, uRainMix);
        gl_Position = projectionMatrix * mv;
        vUv = position.xy;
        vec3 jade = vec3(0.32, 0.95, 0.88);
        vec3 gold = vec3(1.0, 0.78, 0.38);
        vCol = mix(jade, gold, aOrig.w) * gain;
      }`,
    fragmentShader: `
      uniform sampler2D map;
      varying vec2 vUv;
      varying vec3 vCol;
      void main(){
        float a = texture2D(map, vUv * 0.5 + 0.5).a;
        gl_FragColor = vec4(vCol * a, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  disposables.push(geo, mat);
  const mesh = fxMesh(geo, mat, 7);
  group.add(mesh);
  return mesh;
}

class EaveDripSystem {
  constructor(ctx, heightMap, group, disposables) {
    const eaves = ctx.eaves || [];
    const waters = ctx.waters || [];
    const slots = [];
    const mkSlot = (e, fast) => ({ e, fast, x: e.x + rand(-.04, .04), z: e.z + rand(-.04, .04) });
    eaves.forEach((e, idx) => {
      if (idx % 2 === 0) slots.push(mkSlot(e, false));
    });
    for (const w of waters) {
      const hw = w.hw ?? w.r, hd = w.hd ?? w.r;
      for (const e of eaves) {
        if (Math.abs(e.x - w.x) < hw * .85 && Math.abs(e.z - w.z) < hd * .85) {
          for (let k = 0; k < 2; k++) slots.push(mkSlot(e, true));
        }
      }
    }
    for (const w of waters) w.slot = 0;
    for (const s of slots) {
      const w = waters.find(f => Math.abs(s.x - f.x) < (f.hw ?? f.r) * .9 && Math.abs(s.z - f.z) < (f.hd ?? f.r) * .9);
      s.water = w || null;
      s.target = w ? w.y : Math.max(0, heightMap.at(s.x, s.z));
      s.ring = w ? (w.hw ? 0 : Math.min(1, (w.r * .8) / .47)) : 1;
      s.state = 0;
      s.t0 = rand(-3, 0);
      s.delay = rand(0, 2.5);
      s.hang = .6;
      s.y = s.e.y;
      s.vy = 0;
      if (!w && s.target > .6) s.state = 3;
    }
    this.slots = slots;
    this.waters = waters;
    const dropGeo = new THREE.SphereGeometry(1, 6, 5);
    const dropMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(.62, .78, 1).multiplyScalar(1.15),
      toneMapped: false,
      transparent: true,
      opacity: .72,
      depthWrite: false
    });
    disposables.push(dropGeo, dropMat);
    this.mesh = new THREE.InstancedMesh(dropGeo, dropMat, Math.max(1, slots.length));
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(1);
    group.add(this.mesh);

    this.ringData = new Float32Array(MAX_RINGS * 4).fill(-1);
    this.ringR = new Float32Array(MAX_RINGS).fill(1);
    this.ringT0 = new Float32Array(MAX_RINGS).fill(-100);
    this.ringIdx = 0;

    const ringGeo = quadInstancedGeo(true);
    this.ringAttr = new THREE.InstancedBufferAttribute(this.ringData, 4);
    this.ringAttr.setUsage(THREE.DynamicDrawUsage);
    this.ringRAttr = new THREE.InstancedBufferAttribute(this.ringR, 1);
    this.ringRAttr.setUsage(THREE.DynamicDrawUsage);
    ringGeo.setAttribute('aRing', this.ringAttr);
    ringGeo.setAttribute('aRingR', this.ringRAttr);
    ringGeo.instanceCount = MAX_RINGS;
    const ringMat = createRingMaterial();
    disposables.push(ringGeo, ringMat);
    group.add(fxMesh(ringGeo, ringMat, 5));
    this._m = new THREE.Matrix4();
  }

  spawnRing(x, y, z, scale = 1, now = courtyardUniforms.time.value) {
    const idx = this.ringIdx;
    this.ringIdx = (idx + 1) % MAX_RINGS;
    this.ringData.set([x, y, z, 0], idx * 4);
    this.ringR[idx] = scale;
    this.ringRAttr.needsUpdate = true;
    this.ringT0[idx] = now;
    const w = this.waters.find(f => Math.abs(x - f.x) < (f.hw ?? f.r) * .92 && Math.abs(z - f.z) < (f.hd ?? f.r) * .92);
    if (w && w.mat?.uniforms?.uDrips) {
      const drips = w.mat.uniforms.uDrips.value;
      drips[w.slot].set(x, z, now, Math.min(2, scale));
      w.slot = (w.slot + 1) % drips.length;
    }
  }

  step(dt, t, allowNew) {
    for (const s of this.slots) {
      if (s.state === 3) continue;
      if (s.state === 0) {
        if (allowNew && t >= s.t0 + s.delay) {
          s.state = 1;
          s.t0 = t;
          s.hang = s.fast ? rand(.3, .7) : rand(.6, 1.6);
        }
        continue;
      }
      if (s.state === 1) {
        if (t >= s.t0 + s.hang) {
          s.state = 2;
          s.y = s.e.y;
          s.vy = 0;
        }
        continue;
      }
      s.vy -= GRAVITY * dt;
      s.y += s.vy * dt;
      if (s.y <= s.target) this.land(s, t);
    }
  }

  land(s, t) {
    s.state = 0;
    s.t0 = t;
    s.delay = s.fast ? rand(.35, 1) : rand(.9, 3.4);
    const w = s.water;
    if (w) {
      const drips = w.mat.uniforms.uDrips.value;
      drips[w.slot].set(s.x, s.z, t, 1);
      w.slot = (w.slot + 1) % drips.length;
    }
    this.spawnRing(s.x, w ? w.y : s.target, s.z, s.ring || .85, t);
  }

  sync(t) {
    const m = this._m;
    this.slots.forEach((s, idx) => {
      if (s.state === 0 || s.state === 3) {
        m.makeScale(0, 0, 0);
      } else if (s.state === 1) {
        const r = Math.min(1, (t - s.t0) / s.hang);
        m.makeScale(.018 + .016 * r, .022 + .03 * r, .018 + .016 * r).setPosition(s.x, s.e.y - .012 - .03 * r, s.z);
      } else {
        m.makeScale(.02, .04 + .009 * Math.abs(s.vy), .02).setPosition(s.x, s.y, s.z);
      }
      this.mesh.setMatrixAt(idx, m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < MAX_RINGS; i++) {
      const age = t - this.ringT0[i];
      this.ringData[i * 4 + 3] = age > 1.4 ? -1 : age;
    }
    this.ringAttr.needsUpdate = true;
  }
}

export class CourtyardFX {
  constructor(ctx, heightMap, { lowPower = false, mobile = false } = {}) {
    this.ctx = ctx;
    this.last = 0;
    this.disposables = [];
    this.group = new THREE.Group();
    this.group.name = 'courtyard-fx';
    ctx.scene.add(this.group);

    const lightNames = ['gate', 'hall', 'lamp', 'holoAlley', 'alley', 'shopWin'];
    const lights = lightNames
      .map(name => ctx.lights.find(l => l.name === name))
      .filter(Boolean)
      .map(l => l.l);

    this.maxRain = mobile ? 1400 : 2600;
    this.maxSplash = mobile ? 420 : 760;

    this.rainGeo = quadInstancedGeo(false);
    this.rainGeo.setAttribute('aSeed', seedAttr(this.maxRain, () => rand(13, 19)));
    this.rainGeo.instanceCount = lowPower ? Math.round(this.maxRain * .45) : this.maxRain;
    this.rainMat = createRainMaterial(lights);
    this.disposables.push(this.rainGeo, this.rainMat);
    this.group.add(fxMesh(this.rainGeo, this.rainMat, 6));

    this.splashGeo = quadInstancedGeo(true);
    this.splashGeo.setAttribute('aSeed', seedAttr(this.maxSplash, () => rand(1.1, 2)));
    this.splashGeo.instanceCount = lowPower ? Math.round(this.maxSplash * .45) : this.maxSplash;
    this.splashMat = createSplashMaterial(ctx.waters || []);
    this.disposables.push(this.splashGeo, this.splashMat);
    this.group.add(fxMesh(this.splashGeo, this.splashMat, 5));

    this.drips = new EaveDripSystem(ctx, heightMap, this.group, this.disposables);
    this.steam = buildSteamMesh(ctx, this.group, this.disposables);
    this.fireflies = buildFireflyMesh(ctx, this.group, this.disposables);
  }

  setLowPower(lowPower) {
    this.rainGeo.instanceCount = lowPower ? Math.round(this.maxRain * .45) : this.maxRain;
    this.splashGeo.instanceCount = lowPower ? Math.round(this.maxSplash * .45) : this.maxSplash;
  }

  setSize(pixelHeight, fovDeg) {
    this.rainMat.uniforms.uPix.value = (2 * Math.tan((fovDeg * Math.PI) / 360)) / Math.max(1, pixelHeight);
  }

  spawnSplash(x, y, z, scale = 1.15) {
    this.drips.spawnRing(x, y, z, scale, courtyardUniforms.time.value);
  }

  update(t) {
    let dt = t - this.last;
    if (dt < 0) dt = 0;
    this.last = t;
    dt = Math.min(dt, .25);
    const allowNew = courtyardUniforms.rainMix.value > .25;
    const steps = Math.ceil(dt / .04);
    const sub = steps ? dt / steps : 0;
    for (let i = 0; i < steps; i++) {
      this.drips.step(sub, t - dt + (i + 1) * sub, allowNew);
    }
    this.drips.sync(t);
  }

  dispose() {
    for (const d of this.disposables) d.dispose?.();
  }
}
