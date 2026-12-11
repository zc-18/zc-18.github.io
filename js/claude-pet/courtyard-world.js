import * as THREE from '../lib/pet/three.module.js';
import {
  TAU, rand, randInt, pick, FONT_KAI, TEXTURES, resetSeed, disposeCourtyardTextures
} from './courtyard-tex.js';
import {
  courtyardUniforms, createCourtyardMaterials, createHoloMaterial,
  createWaterSurfaceMaterial, createSignMaterial, createConeBeamMaterial,
  addStyledMesh
} from './courtyard-shaders.js';
import {
  LAYOUT, PALETTE, GeometryBatcher, composeMatrix, frameAt, lerpVal,
  smoothstepVal, buildTaperTube, buildCurvedRoof, buildSubGroup,
  buildTable, buildStool, buildBench, buildTray, buildTeapot, buildTeacup,
  buildTeaJar, buildBowl, buildLabelBox, buildGrainBasket, buildOpenUmbrella,
  buildClosedUmbrella, buildBucket, buildWaterVat, buildPottedPlant,
  buildCourtyardTree, buildVendingMachine, buildStreetLamp, buildUtilityPole,
  buildSecurityCam
} from './courtyard-geom.js';
import { bakeHeightMap } from './courtyard-pipeline.js';
import { LanternSystem, PlantSystem, CourtyardFX } from './courtyard-fx.js';
import {
  buildOuterWallsAndGate, buildMainHall, buildEastTeaShop, buildWestTeaKitchen
} from './courtyard-zones.js';
import { buildCourtyardActivities } from './courtyard-activities.js';
import { buildSecretSanctuary } from './courtyard-secret.js';

const DOWN = new THREE.Vector3(0, -1, 0);

function addMoss(B, x, z, r = .16, y = 0) {
  const cols = [4619070, 5608780, 3894842, 6594128];
  const lobes = r > .12 ? 3 : 2;
  for (let i = 0; i < lobes; i++) {
    const a = rand(TAU), d = i === 0 ? 0 : rand(.25, .62) * r;
    const lr = r * (i === 0 ? 1 : rand(.52, .78));
    B.sph('paint', lr, x + Math.cos(a) * d, y + lr * .08, z + Math.sin(a) * d, {
      s: [rand(.9, 1.25), rand(.22, .34), rand(.85, 1.2)],
      ry: rand(TAU),
      color: pick(cols),
      seg: 8,
      rings: 5
    });
  }
  if (r > .13 && rand() > .58) {
    // Tiny lichen/moss sprout
    const a = rand(TAU);
    B.cone('paint', .022, .055, x + Math.cos(a) * r * .3, y + .02, z + Math.sin(a) * r * .3, {
      seg: 5, rx: rand(-.2, .2), rz: rand(-.2, .2), color: 8569182
    });
  }
}

function scatterMoss(B, x0, z0, x1, z1, count, jitter = .12, rMin = .08, rMax = .2) {
  for (let i = 0; i < count; i++) {
    const t = rand();
    addMoss(B, lerpVal(x0, x1, t) + rand(-jitter, jitter), lerpVal(z0, z1, t) + rand(-jitter, jitter), rand(rMin, rMax));
  }
}

function addGrassClump(B, x, z, scale = 1, y = 0) {
  const cols = [4289854, 5346638, 3568186, 6728280, 7649622];
  const count = 10;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + rand(-.28, .28);
    const ox = Math.cos(a) * rand(.01, .07) * scale;
    const oz = Math.sin(a) * rand(.01, .07) * scale;
    const len = rand(.22, .54) * scale;
    const lean = rand(.24, .58);
    B.add('paintDS', buildTaperTube([
      [x + ox, y, z + oz],
      [x + ox + Math.cos(a) * len * .32 * lean, y + len * .58, z + oz + Math.sin(a) * len * .32 * lean],
      [x + ox + Math.cos(a) * len * .78 * lean, y + len * .88, z + oz + Math.sin(a) * len * .78 * lean],
      [x + ox + Math.cos(a) * len * 1.12 * lean, y + len * .76, z + oz + Math.sin(a) * len * 1.12 * lean]
    ], t => lerpVal(.022 * scale, .003 * scale, t), 5), { color: pick(cols) });
  }
}

function addWaterDisc(ctx, x, y, z, r, opts) {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(r, 20), createWaterSurfaceMaterial(opts));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  addStyledMesh(ctx.scene, mesh);
  ctx.disposables.push(mesh.geometry, mesh.material);
  return mesh.material;
}

function buildSkyAndLights(ctx) {
  const { scene } = ctx;
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: new THREE.Color(0x060a18) },
      uMid: { value: new THREE.Color(0x151c3c) },
      uBot: { value: new THREE.Color(0x04050b) },
      uStarMix: { value: 0 },
      uTime: courtyardUniforms.time
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uTop, uMid, uBot; uniform float uStarMix, uTime; varying vec3 vDir;
      float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 c = mix(uMid, uTop, smoothstep(0.0, 0.65, h));
        c = mix(c, uBot, 1.0 - smoothstep(-0.55, 0.02, h));
        c += vec3(0.045, 0.03, 0.085) * exp(-abs(h - 0.03) * 10.0);
        if (uStarMix > 0.01 && h > 0.06) {
          vec2 sg = vec2(atan(d.z, d.x), asin(clamp(h, 0.0, 1.0))) * vec2(44.0, 32.0);
          vec2 cell = floor(sg), f = fract(sg) - 0.5;
          float r = hash21(cell);
          if (r > 0.945) {
            float tw = 0.65 + 0.35 * sin(uTime * (1.8 + r * 4.0) + r * 60.0);
            float star = smoothstep(0.22, 0.02, length(f)) * smoothstep(0.06, 0.28, h);
            vec3 scol = mix(vec3(0.82, 0.92, 1.0), vec3(1.0, 0.92, 0.72), fract(r * 17.3));
            c += scol * star * tw * 1.15 * uStarMix;
          }
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(95, 24, 16), skyMat);
  sky.layers.set(1);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);
  ctx.disposables.push(sky.geometry, skyMat);

  const fog = new THREE.FogExp2(0x10173a, .0036);
  scene.fog = fog;

  const hemi = new THREE.HemisphereLight(0x4c70b8, 0x221c30, 2.3);
  scene.add(hemi);

  const moon = new THREE.DirectionalLight(0x9fc0ff, 2.6);
  moon.position.set(-22, 36, 18);
  moon.target.position.set(0, 0, 0);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  const cam = moon.shadow.camera;
  cam.left = -25; cam.right = 25; cam.top = 25; cam.bottom = -25;
  cam.near = 4; cam.far = 95;
  moon.shadow.bias = -5e-4;
  moon.shadow.normalBias = .045;
  scene.add(moon, moon.target);

  const lights = [];
  const addPoint = (name, col, intensity, dist, x, y, z, flicker = 0) => {
    const l = new THREE.PointLight(col, intensity, dist, 2);
    l.position.set(x, y, z);
    scene.add(l);
    lights.push({ name, l, base: intensity, flicker, ph: rand(10) });
    return l;
  };
  const addSpot = (name, col, intensity, dist, pos, tgt, angle, penumbra) => {
    const l = new THREE.SpotLight(col, intensity, dist, angle, penumbra, 2);
    l.position.set(...pos);
    l.target.position.set(...tgt);
    l.castShadow = true;
    l.shadow.mapSize.set(1024, 1024);
    l.shadow.camera.near = .5;
    l.shadow.camera.far = dist;
    l.shadow.bias = -8e-4;
    l.shadow.normalBias = .03;
    scene.add(l, l.target);
    lights.push({ name, l, base: intensity, flicker: 0, ph: 0 });
    return l;
  };

  addPoint('hall', 0xffb668, 38, 15, -1.75, 3.4, -9.4, .04);
  addPoint('hallW', 0xffb668, 19, 9.5, -10.2, 3.2, -9.3, .04);
  addPoint('east', 0xffb868, 40, 12, 7, 2.85, -.2, .04);
  addPoint('eastS', 0x7ae8ff, 14, 7.5, 7.1, 2.2, 3.2, .03);
  addPoint('west', 0xffb262, 30, 11, -10.4, 2.75, -.4, .04);
  addPoint('westS', 0xffc478, 14, 7.5, -10.4, 2.2, 2.6, .04);
  addSpot('hallDoor', 0xffb260, 150, 20, [-1.75, 3.5, -8.6], [-1.75, 0, 1.5], .98, .75);
  addSpot('shopWin', 0xffb260, 70, 13, [8.3, 2.7, .3], [13.8, 0, .5], .95, .7);
  addPoint('gate', 0xff5c2e, 22, 10, -1.75, 3, 8.2, .08);
  addPoint('vend', 0x35e0ff, 12, 7, 7.6, 1.3, 5.4, .06);
  addPoint('lamp', 0xa8ebff, 34, 17, 12, 4.7, 9.3, .03);
  addPoint('alley', 0xff5240, 18, 9, 11.4, 2.4, -8.6, .08);
  addPoint('alleyTea', 0xffae58, 22, 10, 12.2, 2.6, 2.0, .05);
  addPoint('alleyKiosk', 0x35e0ff, 14, 7.5, 12.5, 1.7, -2.2, .04);
  addPoint('holoAlley', 0x7f9aff, 18, 9, 12.05, 2.2, 7.8, .08);
  addPoint('stall', 0xffa738, 13, 7, -7.4, 2.1, 9.7, .08);

  ctx.skyMat = skyMat;
  ctx.fog = fog;
  ctx.hemi = hemi;
  ctx.moon = moon;
  ctx.lights = lights;
  ctx.anim.push((t, _dt, sw) => {
    for (const h of lights) {
      if (h.flicker) {
        h.l.intensity = h.base * (1 + sw * h.flicker * (Math.sin(t * 6.1 + h.ph) * .6 + Math.sin(t * 14.3 + h.ph * 2.1) * .4));
      }
    }
  });
}

function buildGround(ctx) {
  const { M } = ctx;
  const B = LAYOUT.B;
  const c0 = LAYOUT.chan.x0;
  const c1 = LAYOUT.chan.x1;
  const grp = new THREE.Group();
  grp.name = 'ground';
  const batch = new GeometryBatcher();

  // Floating cyber diorama plinth base
  batch.box('paint', 2 * B + .8, .5, 2 * B + .8, 0, -3.2, 0, { color: 1184795 });
  batch.box('neonA', 2 * B + .24, .06, 2 * B + .24, 0, -2.76, 0, { color: 3533055, mul: 2 });
  batch.box('paint', 2 * B, 2.2, 2 * B, 0, -2.7, 0, { color: 2040621 });
  for (const ry of [-1, -1.85]) batch.box('paint', 2 * B + .05, .05, 2 * B + .05, 0, ry, 0, { color: 3423050 });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      batch.box('paint', .5, 2.24, .5, sx * (B - .2), -2.72, sz * (B - .2), { color: 2764860 });
    }
  }

  // Wet stone ground & perimeter canal channel
  const span = c0 + B;
  batch.add('ground', new THREE.PlaneGeometry(span, span), {
    m: composeMatrix(-B + span / 2, 0, -B + span / 2, { rx: -Math.PI / 2 }),
    uv: 4,
    color: 0xffffff
  });
  batch.box('paint', span, .49, span, -B + span / 2, -.5, -B + span / 2, { color: 2896188 });

  const cy = -.2;
  batch.add('channel', new THREE.PlaneGeometry(B + c1, c1 - c0), {
    m: composeMatrix((c1 - B) / 2, cy, (c0 + c1) / 2, { rx: -Math.PI / 2 }), color: 0xffffff
  });
  batch.add('channel', new THREE.PlaneGeometry(c1 - c0, c0 + B), {
    m: composeMatrix((c0 + c1) / 2, cy, (c0 - B) / 2, { rx: -Math.PI / 2 }), color: 0xffffff
  });
  batch.box('stone', c0 + B + .12, .55, .14, (-B + c0 + .12) / 2, -.5, c0 + .05, { color: 9147546, uv: 2 });
  batch.box('stone', .14, .55, c0 + B, c0 + .05, -.5, (c0 - B) / 2, { color: 9147546, uv: 2 });
  batch.box('stone', 2 * B, .6, B - c1, 0, -.5, (c1 + B) / 2, { color: 8160651, uv: 2 });
  batch.box('stone', B - c1, .6, c0 + B, (c1 + B) / 2, -.5, (c0 - B) / 2, { color: 8160651, uv: 2 });

  // Canal stone railings + little bridge crossing on south edge
  const addPost = (px, pz) => {
    batch.box('stone', .2, .7, .2, px, 0, pz, { color: 10134441, uv: 2 });
    batch.box('stone', .26, .05, .26, px, .7, pz, { color: 8686995, uv: 2 });
    batch.cone('stone', .14, .14, px, .75, pz, { seg: 4, ry: Math.PI / 4, color: 10134441 });
  };
  const addRail = (x0, z0, x1, z1) => {
    const horiz = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const len = Math.abs(horiz ? x1 - x0 : z1 - z0);
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    batch.box('stone', horiz ? len : .11, .1, horiz ? .11 : len, mx, .55, mz, { color: 10134441, uv: 2 });
    batch.box('stone', horiz ? len : .06, .3, horiz ? .06 : len, mx, .17, mz, { color: 9081753, uv: 2 });
  };

  const rz = c0 - .32, rx = c0 - .32, br0 = 4.3, br1 = 6.9;
  const inGap = x => x > br0 + .05 && x < br1 - .05;
  const xs = [];
  for (let x = -B + .5; x <= rx - .4; x += 2.08) xs.push(x);
  xs.push(rx);
  for (let i = 0; i < xs.length; i++) {
    if (!inGap(xs[i])) {
      addPost(xs[i], rz);
      if (i > 0 && !inGap(xs[i - 1])) addRail(xs[i - 1], rz, xs[i], rz);
    }
  }
  const prevX = xs.filter(x => x < br0).pop();
  const nextX = xs.find(x => x > br1);
  addPost(br0, rz); addPost(br1, rz);
  addRail(prevX, rz, br0, rz);
  addRail(br1, rz, nextX, rz);

  const ebr0 = 4.6, ebr1 = 6.6;
  const inEastGap = z => z > ebr0 + .05 && z < ebr1 - .05;
  const zs = [];
  for (let z = -B + .5; z < rz - .6; z += 2.08) zs.push(z);
  zs.push(rz);
  for (let i = 0; i < zs.length; i++) {
    if (!inEastGap(zs[i])) {
      addPost(rx, zs[i]);
      if (i > 0 && !inEastGap(zs[i - 1])) addRail(rx, zs[i - 1], rx, zs[i]);
    }
  }
  const prevZ = zs.filter(z => z < ebr0).pop();
  const nextZ = zs.find(z => z > ebr1);
  addPost(rx, ebr0); addPost(rx, ebr1);
  if (prevZ !== undefined) addRail(rx, prevZ, rx, ebr0);
  if (nextZ !== undefined) addRail(rx, ebr1, rx, nextZ);

  for (let k = 0; k < 3; k++) {
    batch.box('stone', br1 - br0 - .2, .5, .42, (br0 + br1) / 2, -.5, c0 + .2 + k * .4, { color: 9410718, uv: 2 });
    batch.box('stone', .42, .5, ebr1 - ebr0 - .2, c0 + .2 + k * .4, -.5, (ebr0 + ebr1) / 2, { color: 9410718, uv: 2 });
  }

  // Storm drain grates
  for (const [gx, gz, len, horiz] of [[-8.2, 6.95, 1.2, true], [3.2, 6.95, 1.2, true], [9.95, 1, 1, false], [9.95, -9, 1, false]]) {
    for (let k = 0; k < 5; k++) {
      const off = -len / 2 + .12 + k * ((len - .24) / 4);
      batch.box('paint', horiz ? .07 : .5, .03, horiz ? .5 : .07, gx + (horiz ? off : 0), .005, gz + (horiz ? 0 : off), { color: 2764600 });
    }
    batch.box('paint', horiz ? len : .56, .02, horiz ? .56 : len, gx, .002, gz, { color: 1382430 });
  }

  const meshes = batch.build(grp, M);
  ctx.scene.add(grp);
  ctx.groundGroup = grp;
  for (const m of Object.values(meshes)) ctx.disposables.push(m.geometry);
}

function buildCentralCourtyard(ctx) {
  const { B, B2, tex, sign, lanterns } = ctx;
  const root = frameAt(0, 0, 0, 0);

  // Courtyard stone water rills + crossing flagstones
  const addRill = (x0, z0, x1, z1) => {
    const w = x1 - x0, d = z1 - z0, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    B2.add('channel', new THREE.PlaneGeometry(w, d), { m: composeMatrix(mx, .012, mz, { rx: -Math.PI / 2 }), color: 0xffffff });
    if (w > d) {
      for (const ez of [z0 - .06, z1 + .06]) B.box('stone', w + .24, .07, .12, mx, 0, ez, { color: 9147546, uv: 2 });
    } else {
      for (const ex of [x0 - .06, x1 + .06]) B.box('stone', .12, .07, d + .24, ex, 0, mz, { color: 9147546, uv: 2 });
    }
  };
  addRill(-7.4, -4.5, -3.95, -4.2);
  addRill(.45, -4.5, 3.2, -4.2);
  addRill(3.2, -4.2, 3.5, 6);
  B.box('stone', .95, .09, 1.55, 3.35, 0, 1.95, { color: 10134441, uv: 2 });
  B.box('stone', .85, .09, 1.05, 3.35, 0, 4.6, { color: 10134441, uv: 2 });

  // Central decorative stone square border
  const cx = -1.75, cz = .6, r = 3.1;
  for (const s of [-1, 1]) {
    B.box('stone', r * 2 + .3, .02, .3, cx, 0, cz + s * r, { color: 11121078, uv: 2 });
    B.box('stone', .3, .02, r * 2 - .3, cx + s * r, 0, cz, { color: 11121078, uv: 2 });
  }

  // Celadon lotus rain vat & southwest rain vat
  const v1x = -5.5, v1z = -4.45;
  buildWaterVat(B, root, v1x, 0, v1z, 1);
  ctx.waters.push({ x: v1x, z: v1z, r: .5, y: 1.05, slot: 0, mat: addWaterDisc(ctx, v1x, 1.05, v1z, .47, { warm: 0xffaa60 }) });

  const v2x = -6.08, v2z = 5.55;
  buildWaterVat(B, root, v2x, 0, v2z, .85, 5982778);
  ctx.waters.push({ x: v2x, z: v2z, r: .42, y: .9, slot: 0, mat: addWaterDisc(ctx, v2x, .9, v2z, .4, { warm: 0xff7c5a }) });

  // Stone koi trough (east side of hall steps)
  const tx = 1.9, tz = -4.45, tw = 1.8, td = .7, th = .55;
  const troughOpt = {
    by: (_x, y) => {
      const a = .72 + .28 * smoothstepVal(0, .4, y);
      const damp = (1 - smoothstepVal(0, .32, y)) * .5;
      return [lerpVal(.36 * a, .09, damp), lerpVal(.39 * a, .2, damp), lerpVal(.41 * a, .09, damp)];
    },
    uv: 2
  };
  B.box('stone', tw, .1, td, tx, 0, tz, troughOpt);
  for (const s of [-1, 1]) B.box('stone', tw, th, .1, tx, 0, tz + s * (td / 2 - .05), troughOpt);
  for (const s of [-1, 1]) B.box('stone', .1, th, td - .2, tx + s * (tw / 2 - .05), 0, tz, troughOpt);
  const koiWater = new THREE.Mesh(new THREE.PlaneGeometry(tw - .2, td - .2), createWaterSurfaceMaterial({ warm: 0xffaa60 }));
  koiWater.rotation.x = -Math.PI / 2;
  koiWater.position.set(tx, .42, tz);
  addStyledMesh(ctx.scene, koiWater);
  ctx.disposables.push(koiWater.geometry, koiWater.material);
  ctx.waters.push({ x: tx, z: tz, r: .8, hw: tw / 2 - .1, hd: td / 2 - .1, y: .42, slot: 0, mat: koiWater.material });

  // Courtyard props: buckets, benches, red oil-paper umbrella, potted plants, lanterns, vending machine
  buildBucket(B, root, .55, 0, -4.3, .9);
  buildBowl(B, root, tx - .84, th, tz, .9, 15265520);
  // Placed cleanly west of open South Gate leaf (leaf sweeps x=-3.25..-0.25, z=5.00..6.38)
  buildBench(B, frameAt(-4.58, 0, 5.48, Math.PI), 1.65);
  buildBucket(B, root, 1.02, 0, 5.72, 1);
  buildBucket(B, root, 3.85, 0, -3.3, .85);
  B.cyl('stone', .17, .22, .26, 2.2, 0, 2.6, { seg: 8, color: 9410718 });
  buildOpenUmbrella(B, frameAt(2.2, .2, 2.6, .4), 1.2, 13120043, 1.95, 15786176);
  buildClosedUmbrella(B, frameAt(-4.25, 0, -4.95, 0).tilt(-.18), 1.15, 2572395);

  buildPottedPlant(B, root, -4.35, 0, -3.75, 1.05, 'bush');
  buildPottedPlant(B, root, .85, 0, -3.75, 1, 'flower', 14674158);
  buildPottedPlant(B, root, 2.56, 0, 5.80, .95, 'bonsai');
  buildPottedPlant(B, root, .25, 0, 5.85, .95, 'blade', 7311258);
  buildPottedPlant(B, root, 3, 0, -2.9, .9, 'bonsai', 14674158);
  buildPottedPlant(B, root, -7.3, 0, -4.9, .9, 'blade');
  // Specimen courtyard maple tree in SW garden corner (clear of SW banana palm & paths)
  buildCourtyardTree(B, root, -6.45, 0, 3.35, .92, 'maple');

  lanterns.add(-7.35, 3.18, -3.6, .8);
  lanterns.add(-7.35, 3.18, 2.4, .8);
  lanterns.add(3.55, 3.35, -3.6, .8);
  lanterns.add(3.55, 3.35, 2, .8);

  // Southeast courtyard vending machine & glowing 茶寮 directional sign (FrontSide front & back)
  buildVendingMachine(B, frameAt(7, 0, 5.2, 0), 0, 0, 0);
  sign(tex('vendingTex'), .96, 1.86, 7, .99, 5.56, { gain: 1.45, side: THREE.FrontSide });
  const sx = 5.55, sz = 5.75;
  B.cyl('paint', .04, .05, 1.5, sx, 0, sz, { seg: 6, color: 2765122 });
  B.box('paint', 1.2, .46, .07, sx, 1.45, sz, { color: 1317416 });
  sign(tex('neonTex', '茶寮 →', 3533055, { w: 512, h: 192, size: 118 }), 1.12, .42, sx, 1.68, sz + .04, { additive: true, gain: 2, side: THREE.FrontSide });
  sign(tex('neonTex', '← 茶寮', 3533055, { w: 512, h: 192, size: 118 }), 1.12, .42, sx, 1.68, sz - .04, { ry: Math.PI, additive: true, gain: 2, side: THREE.FrontSide });
  buildPottedPlant(B, root, 8.6, 0, 5.6, 1, 'bush', 7311258);

  // Courtyard moss & grass details
  scatterMoss(B, -7.9, 6.1, 9.3, 6.1, 46);
  scatterMoss(B, 4.2, -4.8, 4.2, 4.2, 20);
  scatterMoss(B, -7.8, -4.75, -7.8, 3.8, 18);
  scatterMoss(B, -7.4, -4.05, -3.95, -4.05, 12);
  scatterMoss(B, .45, -4.05, 3.2, -4.05, 12);
  scatterMoss(B, 3.05, -4, 3.05, 6, 22);
  scatterMoss(B, 3.65, -4, 3.65, 6, 22);
  for (let i = 0; i < 14; i++) {
    const a = rand(TAU);
    addMoss(B, v1x + Math.cos(a) * .75, v1z + Math.sin(a) * .75, rand(.08, .18));
  }
  for (let i = 0; i < 10; i++) {
    const a = rand(TAU);
    addMoss(B, v2x + Math.cos(a) * .65, v2z + Math.sin(a) * .65, rand(.08, .16));
  }
  for (const [gx, gz] of [[-6.9, 5], [-7.5, 5.6], [-6.3, 5.9], [-7.6, 4.4]]) addGrassClump(B, gx, gz, 1.2);
  for (const [gx, gz] of [[1.2, 5.9], [2.2, 5.9], [3.9, 5.9], [-7.6, -5.6], [4.1, -5.5]]) addGrassClump(B, gx, gz, 1);
}

function buildStreetAndAlley(ctx) {
  const { B, neon, tex, sign, holo, lanterns, scene } = ctx;
  const root = frameAt(0, 0, 0, 0);
  const W = LAYOUT.wall;
  const southOut = W.z1 + .25;
  const eastOut = W.x1 + .25;

  // Night-market tea stall on south street
  const sx = -8, sz = 8.3, sh = .8;
  buildTable(B, frameAt(sx, 0, sz, 0), 2.7, 1.15, sh, 7028524);
  buildGrainBasket(B, root, .32, .24, sx - .95, sh, sz - .1, 9067054);
  buildGrainBasket(B, root, .3, .22, sx - .25, sh, sz + .15, 12597547);
  buildGrainBasket(B, root, .32, .24, sx + .45, sh, sz - .1, 14266970);
  buildTeaJar(B, root, sx + 1.05, sh, sz - .2, .85, 7311258);
  buildTeaJar(B, root, sx + 1.1, sh, sz + .25, .7, 9067068);
  buildBowl(B, root, sx + .45, sh, sz + .4, 1);
  buildBowl(B, root, sx + .45, sh + .03, sz + .4, .95);
  buildLabelBox(B, root, .28, .24, .2, sx - .3, sh, sz - .38, 0xffffff);
  buildTray(B, root, .55, .34, sx - .95, sh, sz + .38, 5911844);
  // Umbrella placed cleanly behind the back edge of the tea stall on a stone stand (zero clipping through tabletop/baskets!)
  B.cyl('stone', .16, .20, .22, sx - .1, 0, sz - .78, { seg: 10, color: 9410718 });
  buildOpenUmbrella(B, frameAt(sx - .1, .16, sz - .78, .3), 1.85, 2572395, 2.62, 15786176);
  buildStool(B, frameAt(sx + .2, 0, sz + 1.15, .3), 0, 0, 0);
  B.box('wood', .72, .38, .05, sx + .95, sh, sz + .52, { color: 4861984 });
  sign(tex('plaqueTex', '茶'), .66, .23, sx + .95, sh + .19, sz + .55, { lit: true, emissive: .55, side: THREE.FrontSide });
  B.box('wood', 2.46, .48, .04, sx, .26, sz + .56, { color: 4861984 });
  sign(tex('neonTex', '¥8', 6094768, { w: 256, h: 128, size: 96 }), .42, .21, sx - .8, .5, sz + .59, { additive: true, gain: 2, side: THREE.FrontSide });
  sign(tex('neonTex', '¥15', 16757575, { w: 256, h: 128, size: 96 }), .42, .21, sx + .3, .5, sz + .59, { additive: true, gain: 2, side: THREE.FrontSide });
  B.box('paint', .26, .04, .12, sx - .3, sh, sz + .2, { ry: .15, color: 1843760 });
  neon('neonC', [sx - .41, sh + .045, sz + .22], [sx - .19, sh + .045, sz + .18], 'cyan', .018);
  holo(tex('holoScreenTex', 2), .55, .92, sx - .3, sh + .54, sz + .2, { ry: .15, gain: 1.3, glitch: .7 });
  lanterns.add(sx - 1.6, 2.62, sz + .9, .7);
  B.cyl('paint', .035, .045, 3.2, sx - 1.95, 0, sz - .9, { seg: 6, color: 9071176 });
  B.beam('paint', [sx - 1.95, 3.1, sz - .9], [sx - 1.95, 3.1, sz - .05], .04, { color: 9071176 });
  sign(tex('bannerTex', '杂货', '#27406b'), .5, 1.5, sx - 1.95 + .014, 2.32, sz - .5, { ry: Math.PI / 2, lit: true, emissive: .3, side: THREE.FrontSide });
  sign(tex('bannerTex', '杂货', '#27406b'), .5, 1.5, sx - 1.95 - .014, 2.32, sz - .5, { ry: -Math.PI / 2, lit: true, emissive: .3, side: THREE.FrontSide });

  // South wall exterior bench, rain vat (shifted clear of East Stone Lion pedestal!), plants, posters & runes
  buildBench(B, frameAt(3.5, 0, 7.2, 0), 1.8);
  buildBucket(B, root, 4.95, 0, 7.2, 1);
  buildWaterVat(B, root, 2.12, 0, 7.38, .8, 4863272);
  ctx.waters.push({ x: 2.12, z: 7.38, r: .4, y: .84, slot: 0, mat: addWaterDisc(ctx, 2.12, .84, 7.38, .38, { warm: 0xff6c3a }) });
  buildClosedUmbrella(B, frameAt(-4.75, 0, 6.98, 0).tilt(-.2), 1.15, 13120043);
  buildPottedPlant(B, root, -12.6, 0, 7.2, 1, 'bush');
  buildPottedPlant(B, root, -5.7, 0, 7.1, .9, 'blade');
  buildPottedPlant(B, root, 8.5, 0, 7.2, 1, 'flower', 14674158);
  buildPottedPlant(B, root, 9.15, 0, 7.25, .85, 'bush');

  const pz = southOut + .014;
  sign(tex('posterTex', 1), .5, .7, -12.65, 1.5, pz, { lit: true, emissive: .3, side: THREE.FrontSide });
  sign(tex('posterTex', 2), .5, .7, -12.05, 1.45, pz, { lit: true, emissive: .3, side: THREE.FrontSide });
  sign(tex('posterTex', 0), .52, .73, 4.45, 1.95, pz, { lit: true, emissive: .4, side: THREE.FrontSide });
  sign(tex('posterTex', 4), .34, .48, 3.75, 1.15, pz, { lit: true, emissive: .25, side: THREE.FrontSide });
  sign(tex('runeTex', 1), 1.6, .8, 8.8, 1.55, pz, { additive: true, gain: 1.1, side: THREE.FrontSide });
  sign(tex('runeTex', 4), 1.4, .7, -8.9, 1.65, pz, { additive: true, gain: 1.1, side: THREE.FrontSide });
  for (const az of [9.3, 11.2]) {
    sign(tex('neonTex', '↑', 3533055, { w: 128, h: 128, size: 100 }), .8, .8, -1.75, .016, az, { rx: -Math.PI / 2, additive: true, gain: 1.1, side: THREE.FrontSide });
  }

  // Street lamp, utility poles & overhead catenary wires
  buildStreetLamp(B, frameAt(13.75, 0, 9.3, Math.PI), 0, 0, 0, 1.5, 4.6);
  const p1 = [10.35, 0, 7.55], p2 = [-14.6, 0, 7.6], p3 = [10.4, 0, -14.4];
  buildUtilityPole(B, frameAt(p1[0], 0, p1[2], Math.PI / 2), 0, 0, 0, 7.2);
  buildUtilityPole(B, frameAt(p2[0], 0, p2[2], Math.PI / 2), 0, 0, 0, 7);
  buildUtilityPole(B, frameAt(p3[0], 0, p3[2], 0), 0, 0, 0, 6.8);
  const addWire = (a, b, sag, r = .02) => {
    B.tube('paint', [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag, (a[2] + b[2]) / 2], b], r, { color: 1843760, rseg: 4, tseg: 14 });
  };
  for (const dz of [-.75, 0, .75]) addWire([p1[0], 6.9, p1[2] + dz], [p2[0], 6.7, p2[2] + dz], 1);
  addWire([p1[0], 6.1, p1[2] + .55], [p2[0], 5.9, p2[2] + .55], 1.1, .028);
  for (const dx of [-.75, 0, .75]) addWire([p1[0], 6.9, p1[2] - .8 + dx * .9], [p3[0] + dx, 6.5, p3[2]], .9);
  addWire([p1[0], 6, p1[2]], [5, 5.3, -6.2], .5);
  addWire([p1[0], 6, p1[2]], [7, 5.45, 3.2], .3);
  addWire([p2[0], 5.9, p2[2]], [-13.3, 4.5, .6], .35);
  addWire([p3[0], 6.4, p3[2]], [3, 5.6, -12.6], .5);

  // Security cameras
  buildSecurityCam(B, frameAt(p1[0], 4.3, p1[2], .6), 0, 0, 0);
  buildSecurityCam(B, frameAt(.58, 2.85, 6.76, .25), 0, 0, 0);
  buildSecurityCam(B, frameAt(eastOut + .02, 2.9, 5.2, Math.PI / 2), 0, 0, 0);

  // Open East Street Corner Cyber Gateway -> East Deep Alley (2.15m clear passage!)
  B.box('paint', .08, 2.45, .08, 9.25, 0, 8.95, { color: 2765122 });
  B.box('paint', 1.24, .46, .07, 9.65, 1.92, 8.95, { color: 1317416 });
  sign(tex('neonTex', '深巷茶廊 ↑', 16757575, { w: 512, h: 192, size: 84 }), 1.16, .42, 9.65, 2.15, 8.995, { additive: true, gain: 1.9, side: THREE.FrontSide });
  sign(tex('neonTex', '← 听雨轩门', 3533055, { w: 512, h: 192, size: 84 }), 1.16, .42, 9.65, 2.15, 8.905, { ry: Math.PI, additive: true, gain: 1.9, side: THREE.FrontSide });

  // Twin steel pylons + overhead cyber arch beam framing the open alley entrance
  for (const [px, col] of [[10.42, 'cyan'], [13.72, 'mag']]) {
    B.box('paint', .18, 3.25, .18, px, 0, 8.10, { color: 2107446 });
    B.box('paint', .34, .12, .34, px, 0, 8.10, { color: 1514536 });
    neon(col === 'cyan' ? 'neonC' : 'neonB', [px, .22, 8.21], [px, 3.05, 8.21], col, .024);
  }
  B.box('paint', 3.55, .24, .24, 12.07, 3.06, 8.10, { color: 1843760 });
  neon('neonC', [10.42, 3.32, 8.10], [13.72, 3.32, 8.10], 'cyan', .028);
  B.box('paint', 1.82, .60, .09, 12.07, 2.46, 8.10, { color: 1317416 });
  sign(tex('neonTex', '深巷茶廊', 3533055, { w: 512, h: 192, size: 102, font: FONT_KAI }), 1.72, .54, 12.07, 2.76, 8.155, { additive: true, gain: 1.95, side: THREE.FrontSide });
  sign(tex('neonTex', '深巷茶廊', 16757575, { w: 512, h: 192, size: 102, font: FONT_KAI }), 1.72, .54, 12.07, 2.76, 8.045, { ry: Math.PI, additive: true, gain: 1.85, side: THREE.FrontSide });

  // Flanking angled holographic screens (leaving wide center x=11.0..13.15 completely open!)
  for (const [hx, hz, ry, kind] of [[10.68, 7.86, .68, 0], [13.46, 7.86, -.68, 2]]) {
    B.box('paint', 1.12, .1, .2, hx, 0, hz, { ry, color: 1843760 });
    neon('neonC', [hx - .48 * Math.cos(ry), .11, hz + .48 * Math.sin(ry)], [hx + .48 * Math.cos(ry), .11, hz - .48 * Math.sin(ry)], 'cyan', .026);
    holo(tex('holoScreenTex', kind), 1.08, 1.88, hx, 1.16, hz, { ry, gain: 1.25, glitch: .75, fill: .05 });
  }
  // Right-flank telemetry holo screen (weather & link status, clear of passage)
  B.box('paint', .20, .1, 1.18, 13.86, 0, 9.05, { color: 1843760 });
  neon('neonC', [13.86, .11, 8.52], [13.86, .11, 9.58], 'cyan', .024);
  holo(tex('holoScreenTex', 1), 1.12, 1.86, 13.84, 1.16, 9.05, { ry: -Math.PI / 2, gain: 1.25, glitch: .7, fill: .05 });
  // Ground guide chevron pointing into the open Deep Alley
  sign(tex('neonTex', '↑', 3533055, { w: 128, h: 128, size: 100 }), .76, .76, 12.07, .016, 8.65, { rx: -Math.PI / 2, additive: true, gain: 1.15, side: THREE.FrontSide });

  // --- Inside East Deep Alley: Cyber Tea Terminal Kiosk & Lantern Tea Nook ---
  // 1. Cyber Tea Terminal Kiosk at (13.52, -2.2), facing -X into the alley
  const kx = 13.52, kz = -2.2;
  B.box('paint', .44, 2.26, 1.28, kx, 0, kz, { color: 1712174 });
  B.box('paint', .68, .08, 1.38, kx - .12, 2.24, kz, { color: 2436410 });
  B.box('paint', .22, .06, .96, kx - .28, .78, kz, { color: 2633018 });
  neon('neonC', [kx - .24, .18, kz - .62], [kx - .24, 2.18, kz - .62], 'cyan', .022);
  neon('neonB', [kx - .24, .18, kz + .62], [kx - .24, 2.18, kz + .62], 'mag', .022);
  neon('neonD', [kx - .44, 2.22, kz - .64], [kx - .44, 2.22, kz + .64], 'warm', .020);
  sign(tex('alleyKioskTex'), 1.06, 1.46, kx - .232, 1.44, kz, { ry: -Math.PI / 2, gain: 1.35, side: THREE.FrontSide });
  buildTeacup(B, root, kx - .28, .84, kz - .18, 1.05, 14674158);
  buildTeacup(B, root, kx - .28, .84, kz + .12, 1.05, 7311258);

  // 2. Alley Warm Lantern Tea Nook at (13.38, 2.2)
  const nx = 13.38, nz = 2.2;
  buildTable(B, frameAt(nx, 0, nz, Math.PI / 2), 2.12, .72, .78, PALETTE.woodD);
  buildTeapot(B, root, nx - .02, .78, nz - .12, 1.0, 4863272);
  buildTeacup(B, root, nx - .14, .78, nz + .28, 1.0, 14674158);
  buildTeacup(B, root, nx - .12, .78, nz - .44, 1.0, 14674158);
  buildTray(B, root, .56, .34, nx - .04, .78, nz + .62, PALETTE.woodD);
  // Warm tabletop mini lantern
  B.cyl('wood', .075, .085, .03, nx + .12, .78, nz + .62, { seg: 8, color: PALETTE.woodD });
  B.cyl('paper', .065, .062, .16, nx + .12, .81, nz + .62, { seg: 10, color: 0xffd594 });
  B.cyl('wood', .078, .072, .025, nx + .12, .97, nz + .62, { seg: 8, color: PALETTE.woodD });
  buildStool(B, frameAt(nx - .64, 0, nz - .52, 0), 0, 0, 0);
  buildStool(B, frameAt(nx - .64, 0, nz + .52, 0), 0, 0, 0);
  buildPottedPlant(B, root, nx - .05, 0, nz + 1.38, .92, 'blade', 7311258);
  buildPottedPlant(B, root, nx - .05, 0, nz - 1.38, .92, 'flower', 14674158);

  // Overhead zig-zag alley lanterns & warm wires
  for (const [lx, lz] of [[11.95, 5.2], [12.10, .2], [11.95, -5.2]]) {
    addWire([eastOut, 3.72, lz - .3], [13.9, 3.72, lz + .3], .18, .016);
    lanterns.add(lx, 3.55, lz, .76);
  }

  // East alley neon bars, rune, OPEN sign & 深巷 archway
  const ax = eastOut + .035;
  neon('neonC', [ax, 1.2, -6.6], [ax, 2.6, -6.6], 'cyan', .06);
  neon('neonB', [ax, 1.2, -10.6], [ax, 2.6, -10.6], 'mag', .06);
  for (const bz of [-6.6, -10.6]) B.box('paint', .08, 1.5, .14, eastOut + .03, 1.15, bz, { color: 1843760 });
  B.cyl('paint', .06, .06, 3, eastOut + .07, 0, -5.55, { seg: 6, color: 3818064 });
  sign(tex('runeTex', 2), 2.6, 1.3, eastOut + .014, 1.5, -8.9, { ry: Math.PI / 2, additive: true, gain: 1.1, side: THREE.FrontSide });
  sign(tex('posterTex', 1), .5, .7, eastOut + .014, 1.65, 5.75, { ry: Math.PI / 2, lit: true, emissive: .3, side: THREE.FrontSide });
  B.box('paint', .5, .6, .25, eastOut + .12, 2.2, -12.2, { color: 4871524 });
  B.box('paint', .04, .38, 1.12, 9.71, 1.96, -2.45, { color: 1317414 });
  sign(tex('neonTex', 'OPEN', 16757575, { w: 512, h: 160, size: 110 }), 1.05, .33, 9.74, 2.15, -2.45, {
    ry: Math.PI / 2, additive: true, gain: 2, side: THREE.FrontSide
  });

  const archZ = -12.4;
  for (const px of [9.98, 14.02]) B.box('wood', .3, 3.3, .3, px, 0, archZ, { color: 5911335 });
  B.box('wood', 4.34, .3, .34, 12, 3.1, archZ, { color: 4858908 });
  buildCurvedRoof(B, {
    cx: 12, cz: archZ, len: 4.9, halfF: .75, halfB: .75,
    eaveF: 3.55, eaveB: 3.55, ridgeH: 4.05, pitch: .45, liftF: .42, liftB: .42,
    eaves: ctx.eaves
  });
  B.box('paint', 1.66, .62, .08, 12, 2.42, archZ, { color: 1317416 });
  sign(tex('neonTex', '深巷', 3533055, { w: 512, h: 192, size: 124, font: FONT_KAI }), 1.56, .58, 12, 2.73, archZ + .045, { additive: true, gain: 1.9, side: THREE.FrontSide });
  sign(tex('neonTex', '深巷', 3533055, { w: 512, h: 192, size: 124, font: FONT_KAI }), 1.56, .58, 12, 2.73, archZ - .045, { ry: Math.PI, additive: true, gain: 1.9, side: THREE.FrontSide });
  lanterns.add(13.3, 3.45, archZ + .45, .75);

  buildTeaJar(B, root, 10.25, 0, -11.3, 1.3, 5982778);
  buildTeaJar(B, root, 10.3, 0, -10.5, 1, 4863272);
  buildBucket(B, root, 13.6, 0, -6.2, 1);
  B.box('wood', .8, .5, .6, 13.5, 0, -9.3, { color: 7230528, ry: .2 });
  B.box('wood', .7, .45, .55, 13.55, .5, -9.3, { color: 8019012, ry: -.15 });
  buildClosedUmbrella(B, frameAt(10.05, 0, -9.8, 0).tilt(-.16), 1.1, 4160085);

  // Blinking red warning beacon & distant alley warm glow
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2f30, toneMapped: false });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(.11, 8, 6), beaconMat);
  beacon.position.set(p3[0], 6.95, p3[2]);
  addStyledMesh(scene, beacon);
  const beaconGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: ctx.T.glow, color: 0xff2f30, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true
  }));
  beaconGlow.position.copy(beacon.position);
  beaconGlow.scale.setScalar(1.6);
  beaconGlow.layers.set(1);
  scene.add(beaconGlow);
  const farGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: ctx.T.glow, color: 0xffb260, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true
  }));
  farGlow.position.set(13.4, 3.4, -15.4);
  farGlow.scale.setScalar(1.8);
  farGlow.layers.set(1);
  scene.add(farGlow);
  B.box('paint', .07, 3.4, .07, 13.4, 0, -15.4, { color: 2765122 });
  ctx.disposables.push(beacon.geometry, beaconMat, beaconGlow.material, farGlow.material);
  ctx.anim.push((t, _dt, sw) => {
    const pulse = (t % 2.4 < .35 || !sw) ? 1 : .12;
    beaconMat.color.setRGB(3.2 * pulse, .25 * pulse, .2 * pulse);
    beaconGlow.material.opacity = .75 * pulse;
    farGlow.material.opacity = .3 + sw * (.07 * Math.sin(t * .8) + .03 * Math.sin(t * 5.1));
  });

  // Back/west short corner fence (open west walkway x=-15.8..-14.1!), osmanthus tree, crates, moss & grass
  for (let x = -13.95; x <= -13.25; x += .35) B.box('wood', .08, 1.05, .08, x, 0, 6.75, { color: 5913130 });
  for (const ry of [.35, .8]) B.box('wood', .78, .07, .05, -13.6, ry, 6.75, { color: 5913130 });
  buildCourtyardTree(B, root, -14.3, 0, 2.8, .94, 'osmanthus');
  buildTeaJar(B, root, 5.5, 0, -13.85, 1.4, 5982778);
  buildTeaJar(B, root, 6.35, 0, -13.95, 1.1, 4863272);
  B.box('paint', 1.3, .5, .65, 8.3, 0, -13.8, { color: 5596783 });
  B.box('paint', 1.1, .3, .6, 8.35, .5, -13.8, { color: 5069925, ry: .1 });

  scatterMoss(B, -13.2, 6.86, -4.1, 6.86, 34, .08);
  scatterMoss(B, .6, 6.86, 5.1, 6.86, 18, .08);
  scatterMoss(B, 7.9, 6.86, 9.7, 6.86, 8, .08);
  scatterMoss(B, 9.86, -13, 9.86, -5.3, 30, .08);
  scatterMoss(B, 9.86, 4.6, 9.86, 6.4, 8, .08);
  scatterMoss(B, -15.6, 14, 13.9, 14, 46, .14, .08, .2);
  scatterMoss(B, 14, -15.6, 14, 13.9, 46, .14, .08, .2);
  scatterMoss(B, -15.7, -13.3, -15.7, 6.4, 26, .14, .08, .2);
  scatterMoss(B, -15.6, -15.7, 14, -15.7, 40, .14, .08, .2);
  for (const [gx, gz] of [[-9.4, 6.95], [-6.1, 6.95], [2.4, 6.95], [5, 6.95], [9, 6.95], [9.95, -7.4], [9.95, -11.6], [-14.9, 6.95]]) {
    addGrassClump(B, gx, gz, 1.1);
  }
  for (let i = 0; i < 18; i++) addMoss(B, -1.75 + rand(-2.6, 2.6), 7.5 + rand(-.5, .5), rand(.06, .14));

  const addPool = (px, pz, rad, col, mul) => {
    B.plane('pool', rad * 2, rad * 2, px, .02, pz, { rx: -Math.PI / 2, color: col, mul });
  };
  addPool(-1.75, 8.7, 3.4, 0xff6c3a, .34);
  addPool(12, 9.3, 4.6, 0x9fe7ff, .14);
  addPool(12.05, 8.1, 3.4, 0x4f8cff, .20);
  addPool(12.2, 2.2, 2.8, 0xffae58, .20);
  addPool(12.6, -2.2, 2.6, 0x35e0ff, .18);
  addPool(11.4, -8.6, 3.2, 0xff5240, .2);
  addPool(-7.4, 9.6, 3.0, 0xff9230, .2);
}

function buildConeBeam(ctx, color, len, halfAngle, power) {
  const geo = new THREE.ConeGeometry(Math.tan(halfAngle) * len, len, 22, 1, true);
  geo.translate(0, -len / 2, 0);
  const mat = createConeBeamMaterial(color, power, len);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.layers.set(1);
  mesh.frustumCulled = false;
  ctx.disposables.push(geo, mat);
  return mesh;
}

function buildGlowSprite(ctx, color, scale, opacity) {
  const mat = new THREE.SpriteMaterial({
    map: ctx.T.glow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.setScalar(scale);
  sp.layers.set(1);
  ctx.disposables.push(mat);
  return sp;
}

function buildDrone(ctx, scale, beamCol) {
  const grp = new THREE.Group();
  const body = buildSubGroup(ctx.M, (b, f) => {
    f.sph(b, 'paint', .17, 0, 0, 0, { s: [1.1, .55, 1.35], color: 2831432, seg: 10, rings: 6 });
    f.sph(b, 'paint', .11, 0, .055, -.02, { s: [1, .6, 1.2], color: 4871792, seg: 8, rings: 5 });
    f.box(b, 'paint', .2, .04, .12, 0, -.1, 0, { color: 1514536 });
    f.cyl(b, 'paint', .062, .062, .06, 0, -.105, .16, { rx: Math.PI / 2, seg: 8, color: 1382950 });
    f.sph(b, 'neonD', .04, 0, -.075, .195, { color: 16726843, mul: 2.8, seg: 8, rings: 5 });
    f.box(b, 'neonC', .16, .014, .02, 0, .01, -.215, { color: 3533055, mul: 2.6 });
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      f.beam(b, 'paint', [sx * .09, .01, sz * .11], [sx * .31, .035, sz * .31], .036, { color: 3752282 });
      f.cyl(b, 'paint', .036, .042, .075, sx * .31, 0, sz * .31, { seg: 8, color: 1843760 });
      f.sph(b, sz > 0 ? 'neonC' : 'neonB', .022, sx * .31, -.03, sz * .31, {
        color: sz > 0 ? 3533055 : 16732096, mul: 2.8, seg: 6, rings: 4
      });
    }
  });
  grp.add(body);

  const discMat = new THREE.MeshBasicMaterial({ color: 0xa8d4f0, transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide });
  const bladeMat = new THREE.MeshBasicMaterial({ color: 0x10141c, transparent: true, opacity: .7, side: THREE.DoubleSide });
  const discGeo = new THREE.CircleGeometry(.17, 18);
  discGeo.rotateX(-Math.PI / 2);
  const bladeGeo = new THREE.BoxGeometry(.33, .006, .034);
  ctx.disposables.push(discMat, bladeMat, discGeo, bladeGeo);

  const rotors = [];
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const d = new THREE.Mesh(discGeo, discMat);
    d.position.set(sx * .31, .085, sz * .31);
    d.layers.set(1);
    const bl = new THREE.Mesh(bladeGeo, bladeMat);
    bl.position.copy(d.position);
    bl.layers.set(1);
    grp.add(d, bl);
    rotors.push(bl);
  }
  const cone = buildConeBeam(ctx, beamCol, 2.4 * scale, .17, .3);
  cone.position.set(0, -.08, .2);
  cone.quaternion.setFromUnitVectors(DOWN, new THREE.Vector3(0, -.78, .62).normalize());
  grp.add(cone);
  const halo = buildGlowSprite(ctx, beamCol, .9, .5);
  halo.position.set(0, -.08, .22);
  grp.add(halo);
  grp.scale.setScalar(scale);
  return { g: grp, rotors, cone, halo };
}

function buildCyberLayer(ctx) {
  const { B, neon, tex, sign, scene, dyn } = ctx;
  const W = LAYOUT.wall;
  const z1 = W.z1, x1 = W.x1, x0 = W.x0, z0 = W.z0;
  const southOut = z1 + .25 + .014;
  const eastOut = x1 + .25;

  // Patrol drones
  const spawnDrone = (bx, by, bz, baseRy, scale, rx, rz, beamCol) => {
    const d = buildDrone(ctx, scale, beamCol);
    dyn.add(d.g);
    const ph = rand(TAU);
    ctx.anim.push((t, _dt, sw) => {
      const a = t * .12 * sw + ph;
      d.g.position.set(
        bx + Math.sin(a) * rx + Math.sin(a * 2.3 + 1) * .18,
        by + Math.sin(t * .8 * sw + ph) * .16,
        bz + Math.cos(a * .8) * rz
      );
      d.g.rotation.set(
        .05 * Math.sin(t * .9 * sw + ph),
        baseRy + .5 * Math.sin(a * .7),
        .07 * Math.sin(t * 1.3 * sw + ph * 2),
        'YXZ'
      );
      d.rotors.forEach((rot, idx) => { rot.rotation.y = t * 47 * sw * (idx % 2 ? 1 : -1); });
      d.cone.material.uniforms.uPow.value = .26 + .1 * Math.sin(t * 1.7 * sw + ph);
    });
  };
  spawnDrone(10.7, 4.75, 11.3, -1.95, 1, .9, .7, 0x7ff0ff);
  spawnDrone(-3.4, 4.2, 2.4, .4, .8, .8, .9, 0xb9a0ff);

  // Sweeping security camera beams
  const spawnCamBeam = (px, py, pz, ry, len) => {
    const pos = frameAt(px, py, pz, ry).P(0, -.085, .375);
    const dir = new THREE.Vector3(Math.cos(.45) * Math.sin(ry), -Math.sin(.45), Math.cos(.45) * Math.cos(ry));
    const piv = new THREE.Group();
    piv.position.set(pos[0], pos[1], pos[2]);
    const cone = buildConeBeam(ctx, 0xff4240, len, .12, .24);
    cone.quaternion.setFromUnitVectors(DOWN, dir);
    piv.add(cone);
    dyn.add(piv);
    const sp = buildGlowSprite(ctx, 0xff2f30, .55, .45);
    sp.position.set(pos[0], pos[1], pos[2]);
    scene.add(sp);
    const ph = rand(TAU);
    ctx.anim.push((t, _dt, sw) => {
      piv.rotation.y = .32 * Math.sin(t * .42 * sw + ph);
      sp.material.opacity = .4 + .12 * Math.sin(t * 3 * sw + ph);
    });
  };
  spawnCamBeam(10.35, 4.3, 7.55, .6, 4.8);
  spawnCamBeam(.58, 2.85, 6.76, .25, 4.2);
  spawnCamBeam(eastOut + .02, 2.9, 5.2, Math.PI / 2, 3.6);

  // Ambient neon halo sprites
  const addHalo = (x, y, z, s, col, op) => {
    const sp = buildGlowSprite(ctx, col, s, op);
    sp.position.set(x, y, z);
    scene.add(sp);
  };
  addHalo(LAYOUT.gate.cx - 4.3, 1.62, z1 + 1.15, 4.4, 0x6f7aff, .11);
  addHalo(10.68, 1.16, 7.86, 3.1, 0x4f8cff, .07);
  addHalo(13.46, 1.16, 7.86, 3.1, 0x4f8cff, .07);
  addHalo(13.84, 1.16, 9.05, 3.0, 0x35e0ff, .07);
  addHalo(13.28, 1.44, -2.2, 2.8, 0x35e0ff, .08);
  addHalo(-8.3, 1.72, 8.5, 2, 0x4f8cff, .07);
  sign(tex('cupTex', '#ffb347'), .9, .9, 5.65, 2.35, LAYOUT.east.z1 + .22, { additive: true, gain: 2, side: THREE.FrontSide });

  // Wall neon graffiti, posters & circuit traces
  const addWallKanji = (txt, col, x, y, sz, font) => {
    sign(tex('neonTex', txt, col, { w: 128, h: 128, size: 96, font }), sz, sz, x, y, southOut, { additive: true, gain: 1.7, side: THREE.FrontSide });
  };
  addWallKanji('福', 16732096, -4.55, 1, .3, FONT_KAI);
  addWallKanji('茶', 6094768, 1.15, 2.2, .34, FONT_KAI);
  addWallKanji('囍', 16757575, -5.9, 2.35, .26, FONT_KAI);
  addWallKanji('→', 3533055, 1.1, .75, .26);
  sign(tex('posterTex', 3), .42, .6, -5.2, 1.75, southOut, { lit: true, emissive: .3, side: THREE.FrontSide });
  sign(tex('posterTex', 4), .3, .42, 1.1, 1.45, southOut, { lit: true, emissive: .25, side: THREE.FrontSide });
  sign(tex('neonTex', '吉', 6094768, { w: 128, h: 128, size: 96, font: FONT_KAI }), .3, .3, eastOut + .014, 1.2, -7.6, {
    ry: Math.PI / 2, additive: true, gain: 1.6, side: THREE.FrontSide
  });

  const cz = z1 + .27;
  const traceSouth = (pts, col = 'cyan') => {
    for (let i = 0; i < pts.length - 1; i++) neon('neonC', [pts[i][0], pts[i][1], cz], [pts[i + 1][0], pts[i + 1][1], cz], col, .022);
    for (const p of [pts[0], pts[pts.length - 1]]) {
      B.sph('neonC', .034, p[0], p[1], cz, { color: col === 'green' ? 6094768 : 3533055, mul: 2.6, seg: 6, rings: 4 });
    }
  };
  traceSouth([[-6.15, .95], [-5.65, .95], [-5.65, 1.3], [-4.95, 1.3]]);
  traceSouth([[-4.3, 2.55], [-4.3, 2.1], [-4.8, 2.1]], 'green');
  traceSouth([[.72, 2.65], [.72, 2.5], [1.5, 2.5], [1.5, 1.8]]);
  traceSouth([[.8, 1.15], [1.55, 1.15], [1.55, .7]], 'green');

  const ex = eastOut + .02;
  const traceEast = (pts, col = 'mag') => {
    for (let i = 0; i < pts.length - 1; i++) neon('neonB', [ex, pts[i][1], pts[i][0]], [ex, pts[i + 1][1], pts[i + 1][0]], col, .022);
    for (const p of [pts[0], pts[pts.length - 1]]) {
      B.sph('neonB', .034, ex, p[1], p[0], { color: 16732096, mul: 2.6, seg: 6, rings: 4 });
    }
  };
  traceEast([[-5.9, 1], [-6.3, 1], [-6.3, 1.45], [-7.2, 1.45]]);
  traceEast([[-12.9, 1.3], [-12.3, 1.3], [-12.3, .9]], 'vio');

  // Subtle wall neon spill glow planes
  const addWallGlow = (x, y, z, w, h, ry, col, mul) => B.plane('pool', w, h, x, y, z, { ry, color: col, mul });
  const wz = z1 + .28;
  addWallGlow(-8.6, 2.25, wz, 10.6, 2, 0, 3533055, .3);
  addWallGlow(2.9, 2.25, wz, 5.4, 2, 0, 3533055, .3);
  addWallGlow(8.6, 2.25, wz, 2.8, 2, 0, 3533055, .3);
  addWallGlow(6.5, .6, wz, 3.4, 1.5, 0, 9067775, .3);
  addWallGlow(LAYOUT.gate.cx, 1.9, z1 + .03, 3.6, 4.2, 0, 16756832, .26);
  for (const s of [-1, 1]) addWallGlow(LAYOUT.gate.cx + s * 1.85, 2.5, z1 + .48, 2.4, 3.6, 0, 16734766, .22);
  addWallGlow(eastOut + .03, 2.25, -9.1, 8.6, 2, Math.PI / 2, 16732096, .28);
  addWallGlow(eastOut + .03, 2.25, 5.5, 2.6, 2, Math.PI / 2, 9067775, .28);
  addWallGlow(x0 - .28, 2.25, -4.2, 17, 2, -Math.PI / 2, 3533055, .22);
  addWallGlow(-5.6, 2.25, z0 - .28, 15, 2, Math.PI, 3533055, .2);

  // Occasional holographic blog-archive wall projections (softly breathe & appear on rainy brick walls!)
  const wallBlogSpots = [
    // 1. South courtyard inner brick wall (west of gate, facing north into courtyard)
    { v: 0, w: 2.05, h: 1.18, x: -5.25, y: 1.98, z: z1 - .28, ry: Math.PI, ph: .4 },
    // 2. East Tea Shop outer alley brick wall (clean brick right below OPEN sign, facing east into Deep Alley)
    { v: 1, w: 1.58, h: .92, x: 9.73, y: 1.28, z: -2.42, ry: Math.PI / 2, ph: 2.5 },
    // 3. South outer street brick wall (east of gate, facing south toward street)
    { v: 2, w: 1.95, h: 1.12, x: 1.55, y: 2.05, z: southOut + .02, ry: 0, ph: 4.6 },
    // 4. Main Hall north exterior wall (beside Back Door, facing north into bamboo garden)
    { v: 0, w: 1.92, h: 1.10, x: -6.25, y: 1.95, z: z0 - .26, ry: Math.PI, ph: 1.4 }
  ];
  for (const bs of wallBlogSpots) {
    const mat = createSignMaterial(tex('blogWallTex', bs.v), {
      gain: 1.25,
      additive: true,
      transparent: true,
      side: THREE.FrontSide
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(bs.w, bs.h), mat);
    mesh.position.set(bs.x, bs.y, bs.z);
    mesh.rotation.y = bs.ry;
    addStyledMesh(ctx.signsGrp, mesh);
    ctx.disposables.push(mesh.geometry, mat);
    ctx.anim.push((t, _dt, sw) => {
      // Gently cycles between luminous display and soft ambient ghost so blog hints appear organically!
      const wave = .5 + .5 * Math.sin(t * .38 + bs.ph);
      const pulse = sw ? THREE.MathUtils.smoothstep(wave, .18, .78) : .85;
      mat.color.setScalar(.20 + pulse * 1.08);
      mat.opacity = .24 + pulse * .76;
    });
  }
}

/**
 * Exact continuous walkable floor height at world (x, z).
 * Smooth ramps for ALL 7 doors (Main Hall front/back, East/West courtyard & outer side doors, South Gate).
 */
export function groundYAt(x, z) {
  // Main Hall woven bamboo cooling mat (y = 0.468) + 4 walkable brocade cushions (smooth stair-like rise to y = 0.613!)
  if (x >= -3.95 && x <= .45 && z >= -10.9 && z <= -7.7) {
    const cushions = [[-3.17, -9.3], [-.33, -9.3], [-1.75, -8.42], [-1.75, -10.18]];
    for (let i = 0; i < cushions.length; i++) {
      const d = Math.hypot(x - cushions[i][0], z - cushions[i][1]);
      if (d <= .28) return .613;
      if (d < .42) return lerpVal(.613, .468, (d - .28) / .14);
    }
    return .468;
  }
  // North Main Hall plinth + central front steps + north back door steps
  if (x >= -12.8 && x <= 4.7 && z >= -13.0 && z <= -4.8) return .44;
  if (x >= -3.8 && x <= .3 && z > -4.8 && z < -4.0) {
    return .44 * (1 - (z - (-4.8)) / .8);
  }
  if (x >= -10.72 && x <= -9.28 && z >= -13.95 && z < -13.0) {
    return .44 * ((z - (-13.95)) / .95);
  }
  // East Tea Shop interior floor (y = 0.34) + courtyard door steps + east alley side door steps
  if (x >= 4.35 && x <= 9.75 && z >= -5.25 && z <= 4.6) return .34;
  if (x > 3.58 && x < 4.35 && z >= .7 && z <= 3.45) {
    return .34 * ((x - 3.58) / .77);
  }
  if (x > 9.75 && x <= 10.65 && z >= -4.56 && z <= -3.44) {
    return .34 * (1 - (x - 9.75) / .90);
  }
  // West Tea Kitchen interior floor (y = 0.34) + courtyard door steps + west garden side door steps
  if (x >= -12.88 && x <= -7.85 && z >= -5.25 && z <= 4.1) return .34;
  if (x > -7.85 && x < -7.08 && z >= -1.95 && z <= .75) {
    return .34 * (1 - (x - (-7.85)) / .77);
  }
  if (x >= -13.72 && x < -12.88 && z >= -1.36 && z <= -.14) {
    return .34 * ((x - (-13.72)) / .84);
  }
  // South Gate stone threshold & interior/exterior steps
  if (x >= -3.4 && x <= -.1 && z > 5.75 && z < 7.85) {
    if (z >= 6.25 && z <= 6.85) return .12;
    if (z < 6.25) return .12 * ((z - 5.75) / .50);
    return .12 * (1 - (z - 6.85) / 1.0);
  }
  // Outer shallow canal & stone footbridges
  const inSouthBridge = x >= 4.25 && x <= 6.95 && z >= 14.3;
  const inEastBridge = z >= 4.55 && z <= 6.65 && x >= 14.3;
  if (!inSouthBridge && !inEastBridge && Math.abs(x) <= 16.05 && Math.abs(z) <= 16.05) {
    if ((x >= 14.6 && x <= 15.8) || (z >= 14.6 && z <= 15.8)) return -.18;
  }
  return 0;
}

/**
 * Returns the sheltered building zone key ('hall' | 'east' | 'west' | 'gate') or null outdoors.
 */
export function indoorZoneAt(x, z) {
  if (x >= -12.6 && x <= 4.6 && z >= -13.0 && z <= -5.0) return 'hall';
  if (x >= 4.3 && x <= 9.6 && z >= -5.2 && z <= 4.55) return 'east';
  if (x >= -13.05 && x <= -7.8 && z >= -5.2 && z <= 4.05) return 'west';
  if (x >= 4.6 && x <= 9.4 && z >= -12.9 && z <= -5.3) return 'sanctuary';
  if (x >= -4.1 && x <= .6 && z >= 5.75 && z <= 7.25) return 'gate';
  return null;
}

/**
 * Exact visual-matched circular solid obstacles { x, z, r } for round columns, poles, pots,
 * vats, buckets, jars, trees, umbrellas, shrines & pedestals (merged with PlantSystem bamboo & banana stalks!).
 * Zero oversized square corners or invisible air cushions!
 */
export function createCourtyardCircles() {
  return [
    // Main Hall front porch wooden columns + stone bases (column r=0.17, stone plinth r=0.22)
    { x: -8.0, z: -5.1, r: .21 },
    { x: -4.0, z: -5.1, r: .21 },
    { x: .5, z: -5.1, r: .21 },
    { x: 4.2, z: -5.1, r: .21 },
    // Main Hall interior round props (umbrella crock, holo pedestal, NE kettle & water vat)
    { x: -7.58, z: -6.42, r: .20 },   // Hall umbrella crock (cyl r=0.20)
    { x: .62, z: -6.95, r: .18 },     // Hall holo menu pedestal (base r=0.20, pole 0.03)
    { x: 3.45, z: -12.05, r: .28 },   // Hall NE kettle stove (s=1.35 -> r=0.28)
    { x: 3.55, z: -11.0, r: .36 },    // Hall NE water vat (s=0.55 -> belly r=0.36)
    // West Kitchen interior kettle & water vat
    { x: -9.15, z: 3.28, r: .22 },    // West kitchen kettle (s=1.0 -> r=0.21)
    { x: -11.88, z: 3.30, r: .34 },   // West kitchen water vat (s=0.52 -> belly r=0.34)
    // Secret Sanctuary round centerpieces & 5 hexagonal Friend Shrines (exact visual radii!)
    { x: 7.0, z: -9.1, r: .57 },      // Central Floating Armillary Lotus Fountain (base r=0.54..0.60)
    { x: 5.42, z: -5.92, r: .40 },    // SW Crystal Wishing Tree planter (r=0.36..0.42)
    { x: 8.58, z: -5.92, r: .39 },    // SE Neon Cyber Gachapon machine (0.66x0.56 rotated)
    { x: 5.32, z: -10.85, r: .30 },   // Friend Shrine 1 (xvsf, hex base r=0.28..0.32)
    { x: 5.32, z: -7.55, r: .30 },    // Friend Shrine 2 (zhz0177)
    { x: 7.0, z: -6.12, r: .30 },     // Friend Shrine 3 (bxhhf)
    { x: 8.68, z: -7.55, r: .30 },    // Friend Shrine 4 (huangdi)
    { x: 8.68, z: -10.85, r: .30 },   // Friend Shrine 5 (curlysean)
    // Courtyard specimen trees (exact octagonal stone planter curb radius)
    { x: -6.45, z: 3.35, r: .60 },    // SW Courtyard maple tree planter (curbR=0.62*0.92)
    { x: -14.3, z: 2.8, r: .61 },     // Outer west osmanthus tree planter (curbR=0.62*0.94)
    // Courtyard & street rain water vats (exact belly radius ~0.62*s)
    { x: -5.5, z: -4.45, r: .62 },    // West celadon lotus rain vat (s=1.0)
    { x: -6.08, z: 5.55, r: .53 },    // SW rain vat (s=0.85, clear of south bench & banana palm)
    { x: 2.12, z: 7.38, r: .50 },     // Street water vat (s=0.80)
    // All 5 wooden buckets (exact rim radius ~0.26*s)
    { x: 1.02, z: 5.72, r: .26 },     // Courtyard bucket (south-east of gate, clear of gate swing!)
    { x: .55, z: -4.3, r: .23 },      // Courtyard bucket (north, s=0.9)
    { x: 3.85, z: -3.3, r: .22 },     // Courtyard bucket (east, s=0.85)
    { x: 4.95, z: 7.2, r: .26 },      // South exterior bucket (s=1.0)
    { x: 13.6, z: -6.2, r: .26 },     // East Deep Alley bucket (s=1.0)
    // All 15 ceramic potted plants (exact pot lip radius ~0.29*s, ZERO square corner air!)
    { x: -4.35, z: -3.75, r: .30 },   // Courtyard potted bush (NW, s=1.05)
    { x: .85, z: -3.75, r: .29 },     // Courtyard potted flower (NE, s=1.0)
    { x: 2.56, z: 5.80, r: .28 },     // Courtyard potted bonsai (SE south wall, s=0.95)
    { x: .25, z: 5.85, r: .28 },      // Courtyard potted orchid (S, s=0.95)
    { x: 3.0, z: -2.9, r: .26 },      // Courtyard potted bonsai (E, s=0.9)
    { x: -7.3, z: -4.9, r: .26 },     // Courtyard potted orchid (WNW, s=0.9)
    { x: 8.6, z: 5.6, r: .29 },       // Courtyard potted bush (SE, s=1.0)
    { x: -7.34, z: -3.6, r: .28 },    // West porch potted bush (s=0.95)
    { x: -7.36, z: 1.05, r: .24 },    // West porch potted flower (s=0.82)
    { x: -12.6, z: 7.2, r: .29 },     // South street potted bush (W, s=1.0)
    { x: -5.7, z: 7.1, r: .26 },      // South street potted orchid (s=0.9)
    { x: 8.5, z: 7.2, r: .29 },       // South street potted flower (E, s=1.0)
    { x: 9.15, z: 7.25, r: .25 },     // South street potted bush (E, s=0.85)
    { x: 13.33, z: 3.58, r: .27 },    // East Deep Alley potted orchid (S, s=0.92)
    { x: 13.33, z: .82, r: .27 },     // East Deep Alley potted flower (N, s=0.92)
    // Open umbrella stone bases & closed umbrellas (exact pole/base radius)
    { x: 2.2, z: 2.6, r: .21 },       // Courtyard red umbrella stone base (r=0.22)
    { x: -8.1, z: 7.52, r: .20 },     // Night-market tea stall umbrella stone stand (r=0.20)
    { x: 10.05, z: -9.8, r: .085 },   // East alley closed umbrella (r=0.075)
    { x: -4.25, z: -4.95, r: .085 },  // Hall porch closed umbrella
    { x: -4.75, z: 6.98, r: .085 },   // South exterior closed umbrella
    // Exterior clay tea jars (exact belly radius 0.164*s)
    { x: 5.5, z: -13.85, r: .23 },    // North outer large tea jar 1 (s=1.4)
    { x: 6.35, z: -13.95, r: .18 },   // North outer tea jar 2 (s=1.1)
    { x: 10.25, z: -11.3, r: .21 },   // East alley tea jar 1 (s=1.3)
    { x: 10.3, z: -10.5, r: .16 },    // East alley tea jar 2 (s=1.0)
    // Utility poles, lamp post, banner pole & tall signposts (exact ground pole radius, signs overhead!)
    { x: -14.6, z: 7.6, r: .14 },     // Utility pole p2 (SW street, r=0.13)
    { x: 10.4, z: -14.4, r: .14 },    // Utility pole p3 (NE alley, r=0.13)
    { x: 13.4, z: -15.4, r: .06 },    // Far NE lamp pole (0.07x0.07)
    { x: -9.95, z: 7.4, r: .06 },     // Night-market tea stall banner pole (r=0.045)
    { x: 5.55, z: 5.75, r: .07 },     // Courtyard 茶寮 directional signpost pole (r=0.05, sign at y=1.45!)
    { x: 9.25, z: 8.95, r: .06 },     // East corner directional signpost pole (0.08x0.08, sign at y=1.92!)
    { x: 9.65, z: -14.15, r: .06 }    // NE Alley Vortex guide signpost pole (r=0.045, sign at y=1.65!)
  ];
}

/**
 * Tight axis-aligned obstacle boxes [minX, maxX, minZ, maxZ] matched 1:1 to real solid rectangular geometry.
 * Round props are handled cleanly by createCourtyardCircles() above so ZERO invisible air barriers exist!
 */
export function createCourtyardObstacles() {
  return [
    // --- Main Hall & West Study Perimeter + Interior (exact 3D mesh extents, split cleanly around Back Door!) ---
    [-12.72, -10.60, -13.20, -12.78],// Hall north back wall (west of Back Door)
    [-9.40, 4.72, -13.20, -12.78],   // Hall north back wall (east of Back Door)
    [-10.96, -10.72, -14.22, -13.14],// Back Door west stair cheek curb (垂带石)
    [-9.28, -9.04, -14.22, -13.14],  // Back Door east stair cheek curb (垂带石)
    [-12.72, -12.28, -13.0, -5.95],  // Hall west outer wall
    [-12.28, -11.82, -11.72, -7.48], // Study west bookshelf (x=-12.04, d=0.42, w=4.2)
    [-13.25, -12.48, -6.10, -5.18],  // West outer brick wall connecting Hall & West Kitchen (zero gap!)
    [-12.50, -11.26, -12.72, -12.16],// Study NW cabinet (w=1.24, d=0.54 at -11.88, -12.44)
    [-9.61, -8.23, -12.62, -12.12],  // Study north Rosewood Guqin stand (w=1.38, d=0.48 at -8.92, -12.36)
    [-11.22, -9.38, -8.38, -7.62],   // Study calligraphy desk (1.85x0.76 at -10.3, -8.0)
    [-10.52, -10.08, -7.63, -7.20],  // Study tucked calligraphy stool (0.43x0.43 at -10.3, -7.42)
    [-11.93, -11.57, -6.86, -6.50],  // Study SW pine bonsai stand (0.35x0.35 at -11.75, -6.68)
    [-8.08, -7.92, -12.72, -9.30],   // Study lattice divider (3.1m wide open entrance south of z=-9.3!)
    [4.28, 4.72, -13.0, -5.82],      // Hall east wall
    [3.78, 4.28, -9.80, -7.60],      // Hall east display case (2.2x0.46 at 4.02, -8.7)
    [-12.55, -3.76, -6.16, -5.84],   // Hall front south wall (left of doorway)
    [.26, 4.55, -6.16, -5.84],       // Hall front south wall (right of doorway)
    [-12.55, -3.92, -4.96, -4.74],   // Hall front porch drop-off guardrail (left of steps)
    [.42, 4.6, -4.96, -4.74],        // Hall front porch drop-off guardrail (right of steps)
    [-4.02, -3.70, -4.96, -3.96],    // Hall front stair west cheek curb (垂带石)
    [.20, .52, -4.96, -3.96],        // Hall front stair east cheek curb (垂带石)
    [-6.41, -4.79, -10.39, -9.21],   // Hall carved rosewood daybed (1.62x1.18 at -5.6, -9.8)
    [-6.30, -3.70, -12.74, -12.26],  // Hall north-west shelf (2.6x0.45 at -5.0, -12.5)
    [-3.35, -.15, -12.60, -12.02],   // Hall north altar table (3.2x0.55 at -1.75, -12.3)
    [.20, 2.80, -12.74, -12.26],     // Hall north-east shelf (2.6x0.45 at 1.5, -12.5)
    [-2.75, -.75, -9.80, -8.80],     // Hall central low tea table (2.0x1.0 at -1.75, -9.3)
    // Note: The 4 brocade cushions around the low tea table are walkable like stairs via groundYAt!
    [.90, 2.62, -11.02, -10.18],     // Hall 3-panel carved folding screen
    [2.11, 2.79, -8.31, -8.13],      // Charging dock wooden backrest (0.68x0.18 at 2.45, -8.22)

    // --- East Tea Shop (Both Courtyard Door & East Alley Side Door interactive + stair cheeks!) ---
    [4.35, 5.19, -5.22, .68],        // East shop west wall & tea counter bar (north of doorway)
    [3.84, 4.26, -5.15, .65],        // East shop courtyard counter stone step
    [4.34, 4.66, 3.42, 4.65],        // East shop west wall (south of doorway)
    [3.56, 4.28, .48, .72],          // East courtyard stair north cheek curb (垂带石)
    [3.56, 4.28, 3.38, 3.62],        // East courtyard stair south cheek curb (垂带石)
    [4.50, 9.65, -5.40, -4.98],      // East shop north wall
    [5.30, 8.50, -4.98, -4.46],      // East shop north apothecary chest + Duobaoge (clear of eastSide!)
    [4.50, 9.72, 4.28, 4.72],        // East shop south wall
    [4.72, 8.05, 3.54, 4.28],        // East shop south sideboard + 3 grain baskets
    [9.28, 9.74, -5.22, -4.52],      // East shop east wall (north of East Alley Side Door)
    [9.28, 9.74, -3.48, 4.65],       // East shop east wall (south of East Alley Side Door)
    [8.76, 9.28, -3.29, -1.81],      // East shop east art curio console (0.44x1.48 at 8.98, -2.55)
    [8.60, 9.28, -1.40, 2.00],       // East shop east tea tasting bench counter (0.55x3.4 at 8.88, 0.3)
    [8.82, 9.28, 2.41, 4.29],        // East shop east carved rosewood bookshelf (0.44x1.88 at 9.04, 3.35)
    [9.84, 10.58, -4.78, -4.58],     // East Alley Side Door stair north cheek curb (垂带石)
    [9.84, 10.58, -3.42, -3.22],     // East Alley Side Door stair south cheek curb (垂带石)
    [9.68, 10.58, -1.62, 2.22],      // East alley exterior tea shelf & stone counter step
    [6.65, 7.95, -1.90, .50],        // East shop center holographic teapot island (1.3x2.4 at 7.3, -0.7)
    [5.86, 6.30, -.84, -.40],        // East shop carved tea-tasting bar stool (0.43x0.43 at 6.08, -0.62)

    // --- West Tea Kitchen (Both Courtyard Door & West Bamboo Side Door interactive + stair cheeks!) ---
    [-8.16, -7.84, -5.22, -1.80],    // West kitchen east wall (north of doorway)
    [-8.16, -7.84, .60, 4.15],       // West kitchen east wall (south of doorway)
    [-7.67, -7.23, 1.50, 3.30],      // West kitchen exterior courtyard porch bench (0.43x1.8 at -7.45, 2.4)
    [-7.78, -7.06, -2.09, -1.87],    // West courtyard stair north cheek curb (垂带石)
    [-7.78, -7.06, .67, .89],        // West courtyard stair south cheek curb (垂带石)
    [-8.74, -8.38, 1.97, 2.33],      // West kitchen SE plum bonsai stand (0.36x0.36 at -8.56, 2.15)
    [-13.26, -12.74, -5.22, -1.32],  // West kitchen west outer wall (north of West Side Door)
    [-13.26, -12.74, -.18, 4.15],    // West kitchen west outer wall (south of West Side Door)
    [-12.74, -12.28, -4.46, -2.14],  // West kitchen scholar bookshelf (0.42x2.32 at -12.50, -3.3)
    [-12.74, -12.19, 1.40, 2.96],    // West kitchen apothecary chest (0.48x1.56 at -12.44, 2.18)
    [-13.72, -12.96, -1.55, -1.35],  // West Side Door stair north cheek curb (垂带石)
    [-13.72, -12.96, -.15, .05],     // West Side Door stair south cheek curb (垂带石)
    [-13.25, -7.85, -5.40, -4.98],   // West kitchen north wall
    [-11.40, -9.20, -4.95, -3.90],   // West kitchen warm tea-roasting stove (2.2x1.0 at -10.3, -4.4)
    [-13.25, -7.85, 3.78, 4.22],     // West kitchen south wall
    [-11.59, -9.45, 3.32, 3.78],     // West kitchen south rosewood bookshelf (2.14x0.40 at -10.52, 3.52)
    [-10.84, -9.60, -.32, .92],      // West kitchen central prep tea table (1.24x1.24 at -10.22, 0.3)
    [-10.44, -10.00, .82, 1.26],     // West kitchen central south stool (0.43x0.43 at -10.22, 1.04)
    [-11.18, -10.74, .08, .52],      // West kitchen central west stool (0.43x0.43 at -10.96, 0.3)

    // --- NE Secret Sanctuary (友链星渊) Perimeter & North Outer Crates ---
    [4.50, 6.05, -13.26, -12.74],    // Secret Sanctuary north wall (west of Cyber Vortex Portal x=6.05..7.95)
    [7.95, 9.76, -13.26, -12.74],    // Secret Sanctuary north wall (east of Cyber Vortex Portal)
    [7.65, 8.95, -14.13, -13.47],    // North outer crates (1.3x0.65 at 8.3, -13.8)

    // --- Courtyard Perimeter Walls & Gate Cheek Curbs ---
    [-13.25, -12.74, 4.10, 6.76],    // West outer wall south segment
    [-13.99, -13.21, 6.68, 6.82],    // West short corner wooden fence
    [9.24, 9.76, -13.0, -5.18],      // East outer wall north segment
    [9.24, 9.76, 4.65, 6.76],        // East outer wall south segment
    [-13.25, -3.18, 6.24, 6.76],     // South outer wall (west of gate)
    [-.32, 9.76, 6.24, 6.76],        // South outer wall (east of gate)
    [-3.77, -3.49, 6.84, 7.88],      // Gate step west cheek curb (垂带石)
    [-.01, .27, 6.84, 7.88],         // Gate step east cheek curb (垂带石)

    // --- Central Courtyard Rectangular Features (round vats/pots/buckets/trees are exact circles above!) ---
    [1.00, 2.80, -4.80, -4.10],      // East stone koi trough (1.8x0.7 at 1.9, -4.45)
    [-6.91, -5.99, -3.01, -2.29],    // West porch gramophone table (0.92x0.72 at -6.45, -2.65)
    [-5.41, -3.75, 5.26, 5.70],      // South courtyard bench (1.65x0.43 at -4.58, 5.48, clear of gate leaf!)
    [3.14, 3.56, -4.20, 1.12],       // Courtyard east rill north segment
    [3.14, 3.56, 2.78, 4.05],        // Courtyard east rill middle segment
    [3.14, 3.56, 5.15, 6.08],        // Courtyard east rill south segment
    [6.47, 7.53, 4.85, 5.55],        // Courtyard vending machine (1.05x0.70 at 7.0, 5.2)

    // --- South Street, Open East Deep Alley & Canal Railings ---
    [-9.35, -6.65, 7.72, 8.88],      // Night-market tea stall table (2.7x1.15 at -8.0, 8.3)
    [-8.02, -7.58, 9.23, 9.67],      // Night-market tea stall stool (0.43x0.43 at -7.8, 9.45)
    [-4.77, -3.93, 7.74, 8.76],      // West sculpted stone lion pedestal (0.85x1.03 at -4.35, 8.25)
    [.43, 1.27, 7.74, 8.76],         // East sculpted stone lion pedestal (0.85x1.03 at 0.85, 8.25)
    [-6.35, -5.75, 7.48, 7.82],      // Street holo sign base (0.6x0.34 at -6.05, 7.65)
    [2.60, 4.40, 6.98, 7.42],        // South wall exterior bench (1.8x0.43 at 3.5, 7.2)
    [10.22, 11.08, 7.42, 8.28],      // East alley portal LEFT holo pylon + utility pole
    [13.06, 13.90, 7.52, 8.28],      // East alley portal RIGHT holo pylon + angled screen
    [13.68, 14.00, 8.44, 9.64],      // East alley right telemetry screen + street lamp base
    [13.16, 13.76, -2.84, -1.56],    // East Deep Alley cyber tea kiosk (0.44x1.28 + shelf at 13.52, -2.2)
    [13.02, 13.74, 1.14, 3.26],      // East Deep Alley lantern tea nook table (0.72x2.12 at 13.38, 2.2)
    [12.52, 12.96, 1.46, 1.90],      // East Deep Alley tea nook north stool (0.43x0.43 at 12.74, 1.68)
    [12.52, 12.96, 2.50, 2.94],      // East Deep Alley tea nook south stool (0.43x0.43 at 12.74, 2.72)
    [9.83, 10.13, -12.55, -12.25],   // Alley arch west wooden pillar (0.30x0.30 at 9.98, -12.4)
    [13.87, 14.17, -12.55, -12.25],  // Alley arch east wooden pillar (0.30x0.30 at 14.02, -12.4)
    [13.08, 13.92, -9.66, -8.94],    // Alley wooden crates (0.8x0.6 at 13.5, -9.3)
    [-16.0, 4.22, 14.14, 14.42],     // South canal stone railing (west of bridge)
    [6.98, 14.42, 14.14, 14.42],     // South canal stone railing (east of bridge)
    [14.14, 14.42, -16.0, 4.52],     // East canal stone railing (north of bridge)
    [14.14, 14.42, 6.68, 14.42]      // East canal stone railing (south of bridge)
  ];
}

export function buildCourtyardWorld(renderer, scene, { lowPower = false, reducedMotion = false } = {}) {
  resetSeed(20261203);
  const { M, T } = createCourtyardMaterials(LAYOUT.puddles);
  const B = new GeometryBatcher();
  const B2 = new GeometryBatcher();
  const dyn = new THREE.Group();
  const signsGrp = new THREE.Group();
  scene.add(dyn, signsGrp);

  const disposables = [];
  const texCache = new Map();
  const tex = (name, ...args) => {
    const key = name + ':' + args.join('|');
    if (texCache.has(key)) return texCache.get(key);
    const t = TEXTURES[name](...args);
    texCache.set(key, t);
    return t;
  };

  const NEON_COLS = {
    cyan: 0x35e8ff,
    mag: 0xff52c0,
    vio: 0x8a5cff,
    warm: 0xffb260,
    green: 0x5cffb0
  };
  const neon = (matName, a, b, colName = 'cyan', r = .035) => {
    B.beam(matName, a, b, r, { color: NEON_COLS[colName] ?? 0x35e8ff, mul: 2.5 });
  };

  const sign = (map, w, h, x, y, z, opts = {}) => {
    const mat = opts.lit
      ? new THREE.MeshStandardMaterial({
        map,
        emissiveMap: map,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: opts.emissive ?? .4,
        roughness: .55,
        metalness: .05,
        transparent: true,
        side: opts.side ?? THREE.DoubleSide
      })
      : createSignMaterial(map, {
        gain: opts.gain ?? 1.5,
        additive: !!opts.additive,
        transparent: true,
        side: opts.side ?? THREE.DoubleSide
      });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(x, y, z);
    if (opts.rx) mesh.rotation.x = opts.rx;
    if (opts.ry) mesh.rotation.y = opts.ry;
    if (opts.rz) mesh.rotation.z = opts.rz;
    addStyledMesh(signsGrp, mesh);
    disposables.push(mesh.geometry, mat);
    return mesh;
  };

  const holo = (map, w, h, x, y, z, opts = {}) => {
    const mat = createHoloMaterial(map, opts);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(x, y, z);
    if (opts.rx) mesh.rotation.x = opts.rx;
    if (opts.ry) mesh.rotation.y = opts.ry;
    if (opts.rz) mesh.rotation.z = opts.rz;
    addStyledMesh(signsGrp, mesh);
    disposables.push(mesh.geometry, mat);
    return mesh;
  };

  const ctx = {
    scene, dyn, signsGrp, M, T, B, B2,
    tex, neon, sign, holo,
    eaves: [],
    steam: [],
    waters: [],
    anim: [],
    doors: {},
    doorHitMeshes: [],
    disposables
  };

  const lanterns = new LanternSystem(ctx);
  ctx.lanterns = lanterns;

  // Assemble all courtyard zones + 12 interactive spots
  buildSkyAndLights(ctx);
  buildGround(ctx);
  buildOuterWallsAndGate(ctx);
  buildMainHall(ctx);
  buildEastTeaShop(ctx);
  buildWestTeaKitchen(ctx);
  buildCentralCourtyard(ctx);
  buildStreetAndAlley(ctx);
  buildCyberLayer(ctx);
  ctx.secret = buildSecretSanctuary(ctx);
  const activities = buildCourtyardActivities(ctx);

  // Instantiate PlantSystem BEFORE flushing GeometryBatcher so banana palm stems
  // and ground bases are baked into static archGroup (never floating leaves!).
  const plants = new PlantSystem(ctx);

  // Finalize static batched meshes
  const archGroup = new THREE.Group();
  archGroup.name = 'courtyard-arch';
  const m1 = B.build(archGroup, M);
  const m2 = B2.build(archGroup, M);
  scene.add(archGroup);
  for (const m of [...Object.values(m1), ...Object.values(m2)]) disposables.push(m.geometry);

  // Invisible raycast-only occluder partitions (wooden walls, lattice divider, folding screen)
  // so interactive clicks NEVER pass through solid walls, roofs, partitions, or closed doors!
  const occMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
    side: THREE.DoubleSide
  });
  disposables.push(occMat);
  const occGroup = new THREE.Group();
  occGroup.name = 'wall-occluders';
  const addOccPlane = (w, h, x, y, z, ry = 0) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mesh = new THREE.Mesh(geo, occMat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    mesh.layers.set(1);
    occGroup.add(mesh);
    disposables.push(geo);
    return mesh;
  };
  addOccPlane(8.8, 3.8, -8.2, 2.34, -6.0, 0);          // Main Hall front wooden wall (west of door)
  addOccPlane(3.95, 3.8, 2.25, 2.34, -6.0, 0);         // Main Hall front wooden wall (east of door)
  addOccPlane(3.3, 3.5, -8.0, 2.19, -10.95, Math.PI / 2); // West Study lattice divider
  addOccPlane(2.1, 1.92, 1.75, 1.40, -10.6, -.42);     // Main Hall folding screen
  addOccPlane(5.9, 3.2, 4.5, 1.94, -2.25, Math.PI / 2);// East Tea Shop west wall (north of door)
  addOccPlane(1.2, 3.2, 4.5, 1.94, 4.02, Math.PI / 2); // East Tea Shop west wall (south of door)
  addOccPlane(3.4, 3.2, -8.0, 1.94, -3.52, Math.PI / 2);// West Tea Kitchen east wall (north of door)
  addOccPlane(3.5, 3.2, -8.0, 1.94, 2.38, Math.PI / 2);// West Tea Kitchen east wall (south of door)
  scene.add(occGroup);

  const staticOccluders = [m1.brick, m1.soft, m1.tile, ctx.groundGroup, occGroup].filter(Boolean);
  const getWallOccluders = () => {
    const list = staticOccluders.slice();
    for (const door of Object.values(ctx.doors)) {
      if (door && (!door.isOpen || door.mix < .65) && door.leafGroups) {
        for (const lg of door.leafGroups) {
          lg.traverse(child => {
            if (child.isMesh && !child.userData?.isDoorHitProxy) list.push(child);
          });
        }
      }
    }
    return list;
  };

  lanterns.build();
  plants.build();

  // Bake top-down heightmap so GPU rain streaks occlude cleanly under roofs & eaves!
  const heightMap = bakeHeightMap(renderer, scene, [dyn, signsGrp, occGroup]);
  const fx = new CourtyardFX(ctx, heightMap, { lowPower });

  let weatherMix = 1; // 1 = 雨夜听雨, 0 = 霁夜星灯
  let targetWeather = 1;
  const rainFogColor = new THREE.Color(0x10173a);
  const clearFogColor = new THREE.Color(0x09112b);
  const rainTopColor = new THREE.Color(0x060a18);
  const clearTopColor = new THREE.Color(0x030716);
  const rainMidColor = new THREE.Color(0x151c3c);
  const clearMidColor = new THREE.Color(0x0f1a3d);
  const tmpColor = new THREE.Color();

  return {
    T,
    M,
    archGroup,
    groundGroup: ctx.groundGroup,
    reflHide: [ctx.groundGroup, m2.channel, fx.group].filter(Boolean),
    dyn,
    signsGrp,
    activities,
    secret: ctx.secret,
    doors: ctx.doors,
    lanterns,
    plants,
    fx,
    waters: ctx.waters,
    obstacles: createCourtyardObstacles(),
    circles: [...createCourtyardCircles(), ...(plants.circles || [])],
    getWallOccluders,
    groundYAt,
    indoorZoneAt,
    getWeather() {
      return targetWeather > .5 ? 'rain' : 'clear';
    },
    setWeather(mode, immediate = false) {
      targetWeather = mode === 'clear' ? 0 : 1;
      if (immediate) weatherMix = targetWeather;
    },
    setLowPower(flag) {
      fx.setLowPower(flag);
    },
    update(time, dt, { reduced = reducedMotion, mouthPos = null } = {}) {
      const sw = reduced ? 0 : 1;
      const step = Math.min(.05, dt || .016);
      weatherMix += (targetWeather - weatherMix) * Math.min(1, step * 1.8);
      courtyardUniforms.time.value = time;
      courtyardUniforms.rainMix.value = weatherMix;

      // Smoothly shift sky, stars, fog & moonlight between Rainy Night and Clear Starlit Night
      ctx.skyMat.uniforms.uStarMix.value = 1 - weatherMix;
      ctx.skyMat.uniforms.uTop.value.copy(clearTopColor).lerp(rainTopColor, weatherMix);
      ctx.skyMat.uniforms.uMid.value.copy(clearMidColor).lerp(rainMidColor, weatherMix);
      ctx.fog.color.copy(clearFogColor).lerp(rainFogColor, weatherMix);
      ctx.fog.density = lerpVal(.0022, .0036, weatherMix);
      ctx.moon.intensity = lerpVal(3.25, 2.75, weatherMix);
      ctx.hemi.intensity = lerpVal(2.45, 2.3, weatherMix);

      for (const fn of ctx.anim) fn(time, step, sw);
      lanterns.update(time, sw);
      plants.update(time, sw);
      fx.update(time, step, sw, weatherMix);
      activities.update(time, reduced, mouthPos, fx);
    },
    spawnFootSplash(x, z, scale = .65, time = courtyardUniforms.time.value) {
      const zone = indoorZoneAt(x, z);
      if (zone && zone !== 'sanctuary') return; // Completely dry inside all 3 roofed buildings & gatehouse!
      if (weatherMix < .15) return;
      fx.spawnSplash(x, .01, z, scale, time);
    },
    dispose() {
      fx.dispose();
      lanterns.dispose();
      plants.dispose();
      activities.dispose();
      heightMap.rt.dispose();
      for (const d of disposables) {
        if (d && typeof d.dispose === 'function') d.dispose();
      }
      for (const entry of Object.values(M)) {
        if (entry.mat && typeof entry.mat.dispose === 'function') entry.mat.dispose();
      }
      disposeCourtyardTextures();
    }
  };
}
