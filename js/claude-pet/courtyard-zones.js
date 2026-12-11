import * as THREE from '../lib/pet/three.module.js';
import {
  TAU, rand, randInt, pick, FONT_KAI
} from './courtyard-tex.js';
import {
  LAYOUT, PALETTE, frameAt, lerpVal, wallGradient,
  buildWallRun, buildWallCap, buildCurvedRoof, buildGableWall,
  buildLatticeWindow, buildDoorLeaf, buildSubGroup, buildSteps,
  buildTable, buildStool, buildCushion, buildBench, buildCabinet,
  buildShelf, buildTeapot, buildTeacup, buildTray, buildTeaJar,
  buildVase, buildBowl, buildCanister, buildBooks, buildLabelBox,
  buildGrainBasket, buildPaperRoll, buildStove, buildKettle,
  buildHangingScrollLamp, buildFoldingScreen, buildWaterVat,
  buildStoneLion, buildPottedPlant, buildSpeaker, buildDisplayCase,
  buildPedestal, buildFlowerWindow, tiledPlane,
  buildPalaceLantern, buildCenser, buildScholarSet, buildGuqinStand,
  buildDuobaoge, buildApothecaryCabinet, buildBonsaiStand, buildTieredBox,
  buildLacquerBox, buildScrollJar, buildPorcelainGourd
} from './courtyard-geom.js';

function addDoubleSign(ctx, texFront, texBack, w, h, x, y, z, ry = 0, opts = {}) {
  const { sign } = ctx;
  const off = opts.offset ?? .008;
  const nx = Math.sin(ry), nz = Math.cos(ry);
  sign(texFront, w, h, x + nx * off, y, z + nz * off, { ...opts, ry, side: THREE.FrontSide });
  sign(texBack || texFront, w, h, x - nx * off, y, z - nz * off, { ...opts, ry: ry + Math.PI, side: THREE.FrontSide });
}

function addFramedArt(ctx, texMap, w, h, x, y, z, ry = 0, emissive = .42) {
  const { B, sign } = ctx;
  const f = frameAt(x, y, z, ry);
  // Carved dark rosewood outer frame + thin gold inner fillet + painting canvas
  f.box(B, 'wood', w + .14, h + .14, .055, 0, -h / 2 - .07, -.032, { color: PALETTE.woodD });
  f.box(B, 'paint', w + .05, h + .05, .025, 0, -h / 2 - .025, -.008, { color: PALETTE.gold });
  const p = f.P(0, 0, .012);
  sign(texMap, w, h, p[0], p[1], p[2], { ry, lit: true, emissive, side: THREE.FrontSide });
}

function buildInteractiveDoor(ctx, cfg) {
  const { M, scene, anim, disposables } = ctx;
  const {
    id, label, shortLabel, axis = 'x',
    leaves, center, approachOut, approachIn, blockBox,
    defaultOpen = true
  } = cfg;

  const leafGroups = [];
  const leafSpecs = [];

  for (let idx = 0; idx < leaves.length; idx++) {
    const lf = leaves[idx];
    const grp = buildSubGroup(M, (b, f) => {
      buildDoorLeaf(b, f, lf.leafW, lf.leafH, lf.doorOpt);
      // Carved brass door-ring knockers (铺首衔环) on both faces near meeting stile
      const kx = lf.leafW - .20, ky = Math.min(1.18, lf.leafH * .52);
      for (const kz of [-.048, .048]) {
        f.sph(b, 'paint', .034, kx, ky, kz, { s: [1, 1, .45], seg: 10, rings: 6, color: PALETTE.gold });
        f.torus(b, 'paint', .055, .012, kx, ky - .052, kz + (kz > 0 ? .012 : -.012), { seg: 14, rseg: 5, color: PALETTE.gold });
      }
    });
    grp.position.set(lf.x, lf.y, lf.z);
    if (lf.extra) lf.extra(grp);

    // Tight raycast hit proxy attached directly to each moving door leaf!
    const hitGeo = new THREE.BoxGeometry(lf.leafW, lf.leafH, .20);
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true, opacity: 0, depthWrite: false, colorWrite: false
    });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.set(lf.leafW / 2, lf.leafH / 2, 0);
    hitMesh.layers.set(1);
    hitMesh.userData = { doorId: id, doorLeaf: idx, isDoorHitProxy: true };
    grp.add(hitMesh);
    scene.add(grp);
    disposables.push(hitGeo, hitMat);
    ctx.doorHitMeshes.push(hitMesh);
    leafGroups.push(grp);
    leafSpecs.push({
      grp,
      x: lf.x,
      z: lf.z,
      leafW: lf.leafW,
      halfThick: .040,
      openRy: lf.openRy,
      closedRy: lf.closedRy,
      sign: idx === 0 ? -1 : 1
    });
  }

  const ctrl = {
    id,
    label,
    shortLabel: shortLabel || label,
    axis,
    isOpen: Boolean(defaultOpen),
    mix: defaultOpen ? 1 : 0,
    ignoreAutoUntil: 0,
    center: new THREE.Vector3(...center),
    approachOut: new THREE.Vector3(...approachOut),
    approachIn: new THREE.Vector3(...approachIn),
    blockBox: blockBox || null,
    leafGroups,
    leafSpecs,
    // Always returns live solid collision shapes:
    // - Closed/swinging threshold box when not fully open (zero pass-through!)
    // - Individual rotating wooden door-leaf capsules at ALL times (even when open!)
    getDynamicShapes(out = []) {
      if ((!this.isOpen || this.mix < .88) && this.blockBox) {
        out.push({
          type: 'box',
          minX: this.blockBox[0],
          maxX: this.blockBox[1],
          minZ: this.blockBox[2],
          maxZ: this.blockBox[3]
        });
      }
      for (let i = 0; i < this.leafSpecs.length; i++) {
        const sp = this.leafSpecs[i];
        const ry = sp.grp.rotation.y;
        const x1 = sp.x + sp.leafW * Math.cos(ry);
        const z1 = sp.z - sp.leafW * Math.sin(ry);
        out.push({
          type: 'segment',
          x0: sp.x,
          z0: sp.z,
          x1,
          z1,
          r: sp.halfThick
        });
      }
      return out;
    },
    // Returns true if a circle of radius `pad` at (px, pz) intersects any leaf's full open<->closed sweep arc.
    isInSweepZone(px, pz, pad = .24) {
      for (let i = 0; i < this.leafSpecs.length; i++) {
        const sp = this.leafSpecs[i];
        const sum = pad + sp.halfThick;
        const sum2 = sum * sum;
        for (let k = 0; k <= 8; k++) {
          const ry = lerpVal(sp.closedRy, sp.openRy, k / 8);
          const x1 = sp.x + sp.leafW * Math.cos(ry);
          const z1 = sp.z - sp.leafW * Math.sin(ry);
          const dx = x1 - sp.x;
          const dz = z1 - sp.z;
          const l2 = dx * dx + dz * dz;
          const t = l2 > 1e-8 ? Math.max(0, Math.min(1, ((px - sp.x) * dx + (pz - sp.z) * dz) / l2)) : 0;
          const ex = px - (sp.x + t * dx);
          const ez = pz - (sp.z + t * dz);
          if (ex * ex + ez * ez < sum2) return true;
        }
      }
      return false;
    },
    setOpen(flag) {
      this.isOpen = Boolean(flag);
      return this.isOpen;
    },
    toggle() {
      this.isOpen = !this.isOpen;
      return this.isOpen;
    }
  };
  ctx.doors[id] = ctrl;

  // Set exact initial leaf angles immediately so frame-0 collision matches visuals!
  for (const sp of leafSpecs) {
    sp.grp.rotation.y = defaultOpen ? sp.openRy : sp.closedRy;
  }

  const phaseOffset = id.length * .73 + (id.charCodeAt(0) % 5) * .61;
  anim.push((t, dt, sw) => {
    const target = ctrl.isOpen ? 1 : 0;
    ctrl.mix += (target - ctrl.mix) * Math.min(1, (dt || .016) * 6.5);
    const s = ctrl.mix * ctrl.mix * (3 - 2 * ctrl.mix);
    const breeze = ctrl.mix > .85 ? Math.sin(t * .48 + phaseOffset) * .028 * sw : 0;
    for (const sp of leafSpecs) {
      sp.grp.rotation.y = lerpVal(sp.closedRy, sp.openRy, s) + breeze * sp.sign;
    }
  });

  return ctrl;
}

function fillInteractiveBookSlot(B, F, x, y, z, w, h) {
  // Leave a crisp centered alcove (0.14m wide) for the pull-out interactive 3D hero book,
  // flanked neatly by upright companion classics seated forward on the same shelf plank.
  const gapHalf = .072;
  const sideW = Math.max(.14, (w - .10) / 2 - gapHalf);
  const bh = Math.min(.28, h - .09);
  const bz = z + .045;
  buildBooks(B, F, 3, x - gapHalf - sideW / 2, y, bz, { h: bh, d: .20, maxW: sideW });
  buildBooks(B, F, 3, x + gapHalf + sideW / 2, y, bz, { h: bh, d: .20, maxW: sideW });
}

function withInteractiveSlots(baseFn, reserved) {
  return (B, F, x, y, z, w, h, r, c) => {
    for (let i = 0; i < reserved.length; i++) {
      if (reserved[i][0] === r && reserved[i][1] === c) {
        fillInteractiveBookSlot(B, F, x, y, z, w, h);
        return;
      }
    }
    baseFn(B, F, x, y, z, w, h, r, c);
  };
}

function fillShelfSlot(B, F, x, y, z, w, h) {
  const r = rand();
  if (r < .24) {
    buildBooks(B, F, randInt(5, 8), x, y, z, { h: Math.min(.34, h - .09), maxW: w - .10 });
  } else if (r < .40) {
    buildScrollJar(B, F, x - .14, y, z, rand(.85, 1.05), pick([PALETTE.celadon, 15265520, 7311258]));
    buildBooks(B, F, 3, x + .14, y, z, { h: Math.min(.28, h - .12), maxW: Math.max(.22, w * .4) });
  } else if (r < .56) {
    buildPorcelainGourd(B, F, x - .12, y, z, rand(.82, 1.05), pick([10470345, 15265520, 8366281]));
    buildCenser(B, F, x + .15, y, z, .78, PALETTE.celadon);
  } else if (r < .72) {
    buildTeaJar(B, F, x - .13, y, z, rand(.68, .86), pick([7311258, 9067068, 5205882, 14674158]));
    buildBowl(B, F, x + .15, y, z + .02, .95);
    buildBowl(B, F, x + .15, y + .032, z + .02, .88);
  } else if (r < .86) {
    for (let i = -1; i <= 1; i++) {
      buildCanister(B, F, x + i * .16, y, z, pick([4160085, 9056036, 2572395, 13214270]));
    }
  } else {
    buildLacquerBox(B, F, Math.min(.42, w - .2), Math.min(.22, h * .46), .24, x, y, z, pick([7875622, 5911335, 3104623]));
  }
}

function addHoloTeapot(ctx, x, y, z, scale = 1) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x55e8ff,
    wireframe: true,
    transparent: true,
    opacity: .75,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(.22 * scale, 12, 8), mat);
  body.scale.set(1.08, .78, 1.08);
  const lid = new THREE.Mesh(new THREE.ConeGeometry(.1 * scale, .07 * scale, 10), mat);
  lid.position.y = .19 * scale;
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(.024 * scale, .045 * scale, .22 * scale, 8), mat);
  spout.position.set(.24 * scale, .04 * scale, 0);
  spout.rotation.z = -.85;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(.11 * scale, .016 * scale, 6, 12, Math.PI * 1.15), mat);
  handle.position.set(-.21 * scale, .02 * scale, 0);
  handle.rotation.z = Math.PI / 2;
  group.add(body, lid, spout, handle);
  group.position.set(x, y, z);
  group.traverse(o => o.layers.set(1));
  ctx.scene.add(group);

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x35e8ff,
    transparent: true,
    opacity: .7,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(.17 * scale, .21 * scale, 24), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, y - .12 * scale, z);
  ring.layers.set(1);
  ctx.scene.add(ring);
  ctx.disposables.push(
    mat, ringMat, body.geometry, lid.geometry, spout.geometry, handle.geometry, ring.geometry
  );
  ctx.anim.push((t, _dt, sw) => {
    group.rotation.y = t * .6 * sw;
    group.position.y = y + Math.sin(t * 1.2) * .04 * sw;
    mat.opacity = .72 + .12 * Math.sin(t * 9) * (Math.sin(t * .7) > .9 ? 1 : .15) * sw;
    ring.scale.setScalar(1 + .08 * Math.sin(t * 2) * sw);
  });
}

function buildCurtainRibbon(B, w, h, x, y, z, ry, color, sag = .03) {
  const seg = 6;
  const geo = new THREE.PlaneGeometry(w, h, seg, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const wave = Math.sin((px / w + .5) * Math.PI * 4) * sag * (.5 - py / h);
    pos.setZ(i, wave);
  }
  geo.computeVertexNormals();
  B.add('paintDS', geo, { m: frameAt(x, y, z, ry).m(), color });
}

export function buildOuterWallsAndGate(ctx) {
  const { B, neon, tex, sign, holo, lanterns } = ctx;
  const W = LAYOUT.wall;
  const G = LAYOUT.gate;
  const H = W.h;
  const T = W.t;
  const wallOpt = { by: wallGradient(0xffffff, 6265438, 1), uv: 2.4 };
  const z1 = W.z1, x0 = W.x0, x1 = W.x1, z0 = W.z0;
  const westX = x0 - .25;

  // South wall segments + flower windows + low wooden fence bay
  buildWallRun(B, 'brick', westX, z1, G.x0, z1, 0, H, T, {
    ...wallOpt,
    open: [{ a: 1.95, b: 3.35, y0: 1.35, y1: 2.45 }, { a: 5.35, b: 6.75, y0: 1.35, y1: 2.45 }]
  });
  const f0 = 5.2, f1 = 7.8;
  buildWallRun(B, 'brick', G.x1, z1, f0, z1, 0, H, T, {
    ...wallOpt,
    open: [{ a: 1.45, b: 2.85, y0: 1.35, y1: 2.45 }]
  });
  buildWallRun(B, 'brick', f0, z1, f1, z1, 0, 1, T, wallOpt);
  buildWallRun(B, 'brick', f1, z1, x1 + .25, z1, 0, H, T, wallOpt);

  buildWallCap(B, westX, z1, G.x0, z1, H, T);
  buildWallCap(B, G.x1, z1, f0, z1, H, T);
  buildWallCap(B, f0, z1, f1, z1, 1, T);
  buildWallCap(B, f1, z1, x1 + .25, z1, H, T);

  for (const fx of [-10.6, -7.2, 2.6]) {
    buildFlowerWindow(B, frameAt(fx, 1.9, z1, 0), 1.4, 1.1);
  }
  for (let x = f0 + .2; x < f1 - .1; x += .42) {
    B.box('wood', .08, .95, .08, x, 1, z1, { color: 5913130 });
  }
  for (const ry of [1.35, 1.75]) {
    B.box('wood', f1 - f0 - .2, .07, .05, (f0 + f1) / 2, ry, z1, { color: 5913130 });
  }

  // East, West, North perimeter walls
  buildWallRun(B, 'brick', x1, z0 - .25, x1, LAYOUT.east.z0, 0, H, T, wallOpt);
  buildWallRun(B, 'brick', x1, LAYOUT.east.z1, x1, z1, 0, H, T, wallOpt);
  buildWallCap(B, x1, z0 - .25, x1, LAYOUT.east.z0, H, T);
  buildWallCap(B, x1, LAYOUT.east.z1, x1, z1, H, T);
  for (const fz of [-8.4, -11]) {
    buildFlowerWindow(B, frameAt(x1, 1.9, fz, Math.PI / 2), 1.4, 1.1);
  }

  buildWallRun(B, 'brick', x0, z0 - .25, x0, LAYOUT.west.z0, 0, H, T, wallOpt);
  buildWallRun(B, 'brick', x0, LAYOUT.west.z1, x0, z1, 0, H, T, wallOpt);
  buildWallCap(B, x0, z0 - .25, x0, LAYOUT.west.z0, H, T);
  buildWallCap(B, x0, LAYOUT.west.z1, x0, z1, H, T);

  buildWallRun(B, 'brick', westX, z0, LAYOUT.hall.x0, z0, 0, H, T, wallOpt);
  // North back wall behind the hidden NE sanctuary: cut a clean Cyber Vortex Portal opening at x = 6.05..7.95 (center 7.0)!
  buildWallRun(B, 'brick', LAYOUT.hall.x1, z0, x1 + .25, z0, 0, H, T, {
    ...wallOpt,
    open: [{ a: 1.55, b: 3.45, y0: 0, y1: 2.38 }]
  });
  buildWallCap(B, westX, z0, LAYOUT.hall.x0, z0, H, T);
  buildWallCap(B, LAYOUT.hall.x1, z0, x1 + .25, z0, H, T);

  // Perimeter neon trims
  const southN = z1 + T / 2 + .035;
  const topY = H - .13;
  neon('neonA', [westX + .1, topY, southN], [G.x0 - .05, topY, southN], 'cyan');
  neon('neonA', [G.x1 + .05, topY, southN], [f0 - .05, topY, southN], 'cyan');
  neon('neonA', [f1 + .05, topY, southN], [x1 + .2, topY, southN], 'cyan');
  neon('neonC', [f0 + .05, .93, southN], [f1 - .05, .93, southN], 'vio');

  for (const fx of [-10.6, -7.2, 2.6]) {
    const wz = z1 + .31, hw = .83, hy0 = 1.24, hy1 = 2.56;
    neon('neonB', [fx - hw, hy1, wz], [fx + hw, hy1, wz], 'mag', .035);
    neon('neonB', [fx - hw, hy0, wz], [fx + hw, hy0, wz], 'mag', .035);
    neon('neonB', [fx - hw, hy0, wz], [fx - hw, hy1, wz], 'mag', .035);
    neon('neonB', [fx + hw, hy0, wz], [fx + hw, hy1, wz], 'mag', .035);
  }
  const eastN = x1 + T / 2 + .035;
  neon('neonB', [eastN, topY, z0], [eastN, topY, LAYOUT.east.z0 - .05], 'mag');
  neon('neonC', [eastN, topY, LAYOUT.east.z1 + .05], [eastN, topY, z1 + .2], 'vio');
  const westN = x0 - T / 2 - .035;
  neon('neonA', [westN, topY, z0], [westN, topY, LAYOUT.west.z0 - .05], 'cyan');
  neon('neonC', [westN, topY, LAYOUT.west.z1 + .05], [westN, topY, z1 + .2], 'vio');
  neon('neonA', [westX, topY, z0 - T / 2 - .035], [LAYOUT.hall.x0, topY, z0 - T / 2 - .035], 'cyan');
  neon('neonB', [LAYOUT.hall.x1, topY, z0 - T / 2 - .035], [x1 + .2, topY, z0 - T / 2 - .035], 'mag');

  // South Courtyard Gate ("听雨轩")
  const gx = G.cx, gz = z1, pierW = .7;
  for (const s of [-1, 1]) {
    const px = gx + s * (1.5 + pierW / 2);
    B.box('brick', pierW, 4, .9, px, 0, gz, { ...wallOpt, sy: 6 });
    B.box('stone', pierW + .12, .5, 1.02, px, 0, gz, { color: 9410718, uv: 2 });
  }
  B.box('wood', 3, .34, .5, gx, 3.3, gz, { color: 5909024 });
  B.box('wood', 3, .2, .42, gx, 3.64, gz, { color: 4858908 });
  B.box('brick', 4.4, .62, .62, gx, 3.98, gz, wallOpt);
  for (const s of [-1, 1]) {
    B.box('wood', .16, 3.3, .5, gx + s * 1.42, 0, gz, { color: 5909024 });
  }
  B.box('stone', 3.1, .12, .72, gx, 0, gz, { color: 9410461, uv: 2 });
  // Carved exterior & interior stone entrance steps with side cheek blocks (垂带石)
  B.box('stone', 3.4, .08, .58, gx, 0, gz + .64, { color: 10134441, uv: 2 });
  B.box('stone', 3.8, .04, .46, gx, 0, gz + 1.14, { color: 9410718, uv: 2 });
  B.box('stone', 3.2, .06, .52, gx, 0, gz - .56, { color: 10134441, uv: 2 });
  for (const s of [-1, 1]) {
    B.box('stone', .28, .22, 1.05, gx + s * 1.88, 0, gz + .86, { color: 8686995, uv: 2 });
  }

  // Interactive vermilion gate double doors with Fu medallions mounted right on the swinging leaves!
  const leafW = 1.38, leafH = 3.1;
  const doorOpt = { color: 9056036, panel: 1.5, solid: true, stud2: true };
  const attachFu = (grp, flipZ) => {
    const fuMat = new THREE.MeshStandardMaterial({
      map: tex('fuTex'),
      emissiveMap: tex('fuTex'),
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: .32,
      roughness: .55,
      transparent: true,
      side: THREE.FrontSide
    });
    const fuGeo = new THREE.PlaneGeometry(.92, .92);
    const fuMesh = new THREE.Mesh(fuGeo, fuMat);
    fuMesh.position.set(leafW / 2, 1.98, flipZ ? -.052 : .052);
    if (flipZ) fuMesh.rotation.y = Math.PI;
    grp.add(fuMesh);
    ctx.disposables.push(fuGeo, fuMat);
  };
  buildInteractiveDoor(ctx, {
    id: 'gate',
    label: '听雨轩朱漆正门',
    shortLabel: '正门',
    axis: 'z',
    center: [gx, .12, gz],
    approachOut: [gx, 0, gz + 1.62],
    approachIn: [gx, 0, gz - 1.78],
    blockBox: [gx - 1.50, gx + 1.50, gz - .20, gz - .02],
    leaves: [
      { x: gx - 1.38, y: .12, z: gz - .12, leafW, leafH, openRy: 1.66, closedRy: 0, doorOpt, extra: g => attachFu(g, false) },
      { x: gx + 1.38, y: .12, z: gz - .12, leafW, leafH, openRy: Math.PI - 1.66, closedRy: Math.PI, doorOpt, extra: g => attachFu(g, true) }
    ]
  });

  // Plaque & Poetry Couplets (FrontSide so no reverse bleed!)
  sign(tex('plaqueTex', '听雨轩'), 2.2, .76, gx, 3.63, gz + .29, { rx: .14, lit: true, emissive: .6, side: THREE.FrontSide });
  sign(tex('coupletTex', '小楼一夜听春雨'), .44, 2.3, gx + 1.85, 2.1, gz + .47, { lit: true, emissive: .35, side: THREE.FrontSide });
  sign(tex('coupletTex', '深巷明朝卖杏花'), .44, 2.3, gx - 1.85, 2.1, gz + .47, { lit: true, emissive: .35, side: THREE.FrontSide });

  // Gate curved roof + neon eave trims + stone lions + street holo sign
  const roof = buildCurvedRoof(B, {
    cx: gx, cz: gz, len: 5.6, halfF: 1.5, halfB: 1.5,
    eaveF: 4.2, eaveB: 4.2, ridgeH: 5.2, pitch: .45, liftF: .75, liftB: .75,
    eaves: ctx.eaves
  });
  B.box('wood', 5, .2, 1.2, gx, 4.02, gz, { color: 4858908 });
  for (let k = 0; k < 6; k++) {
    B.box('wood', .22, .22, 1.6, gx - 2.25 + k * .9, 4.2, gz, { color: 7025445 });
  }
  const eF = [], eB = [];
  for (let k = 0; k <= 20; k++) {
    const u = -1 + k / 10;
    const pf = roof.eave(u, 1), pb = roof.eave(u, -1);
    eF.push([pf[0], pf[1] - .05, pf[2] + .05]);
    eB.push([pb[0], pb[1] - .05, pb[2] - .05]);
  }
  B.tube('neonB', eF, .04, { color: 16732096, mul: 2.6 });
  B.tube('neonC', eB, .035, { color: 3533055, mul: 2.4 });
  for (const s of [-1, 1]) {
    neon('neonA', [gx + s * 2.21, .55, gz + .47], [gx + s * 2.21, 3.95, gz + .47], 'cyan', .045);
    neon('neonD', [gx + s * 1.33, .2, gz + .27], [gx + s * 1.33, 3.26, gz + .27], 'warm', .04);
  }
  neon('neonD', [gx - 1.33, 3.26, gz + .27], [gx + 1.33, 3.26, gz + .27], 'warm', .04);
  neon('neonC', [gx - 2.1, .085, gz + 1.41], [gx + 2.1, .085, gz + 1.41], 'cyan', .04);
  lanterns.add(gx - 1.9, 4.28, gz + 1.42, 1.35);
  lanterns.add(gx + 1.9, 4.28, gz + 1.42, 1.35);

  buildStoneLion(B, frameAt(gx - 2.6, 0, gz + 1.75, 0), 0, 0, 0, .92, 1);
  buildStoneLion(B, frameAt(gx + 2.6, 0, gz + 1.75, 0), 0, 0, 0, .92, -1);

  const hx = gx - 4.3, hz = gz + 1.15;
  B.box('paint', .6, .14, .34, hx, 0, hz, { color: 1843760 });
  neon('neonC', [hx - .26, .15, hz + .12], [hx + .26, .15, hz + .12], 'vio', .03);
  holo(tex('holoSignTex'), 1.35, 2.7, hx, 1.62, hz, { ry: .18, gain: 1.7, glitch: 1, fill: .07 });
}

export function buildMainHall(ctx) {
  const { B, M, neon, tex, sign, holo, lanterns } = ctx;
  const H = LAYOUT.hall;
  const fl = H.floor;
  const { x0, x1, z0, z1 } = H;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const root = frameAt(0, 0, 0, 0);
  const wallOpt = { by: wallGradient(0xffffff, 6265438, .6), uv: 2.4 };
  const plaster = 15918280;

  // Raised stone plinth + central stone steps (x = -3.7..+0.2, z = -4.8..-4.0)
  B.box('stone', x1 - x0 + .5, fl, z1 - z0 + 1.3, cx, 0, cz + .55, { color: 9410718, uv: 2 });
  buildSteps(B, frameAt(-1.75, 0, z1 + 1.2, 0), 3.9, 2, fl / 3, .4);
  for (const s of [-1, 1]) {
    B.box('stone', .32, .34, .95, -1.75 + s * 2.11, 0, z1 + 1.65, { color: 8686995, uv: 2 });
  }
  neon('neonC', [-3.7, fl / 3 + .01, z1 + 2.02], [.2, fl / 3 + .01, z1 + 2.02], 'cyan', .035);
  neon('neonC', [-3.7, fl * 2 / 3 + .01, z1 + 1.62], [.2, fl * 2 / 3 + .01, z1 + 1.62], 'cyan', .035);

  // Curved main hall roof + front/back neon eaves
  const roof = buildCurvedRoof(B, {
    cx, cz: -9.6, len: x1 - x0 + 1, halfF: 5.1, halfB: 4.1,
    eaveF: 4, eaveB: 4.3, ridgeH: H.ridge, pitch: .5, liftF: .6, liftB: .4,
    eaves: ctx.eaves
  });
  const eF = [], eB = [];
  for (let k = 0; k <= 30; k++) {
    const u = -1 + k / 15;
    const pf = roof.eave(u, 1), pb = roof.eave(u, -1);
    eF.push([pf[0], pf[1] - .05, pf[2] + .06]);
    eB.push([pb[0], pb[1] - .05, pb[2] - .06]);
  }
  B.tube('neonA', eF, .04, { color: 3533055, mul: 2.5 });
  B.tube('neonB', eB, .035, { color: 16732096, mul: 2.3 });

  // South front wall with 3 windows + wide 4m doorway (x = -3.75..0.25)
  const frontOpen = [
    { a: 1.5, b: 4.3, y0: fl + .9, y1: 3.5 },
    { a: 5.0, b: 8.0, y0: fl + .9, y1: 3.5 },
    { a: 8.75, b: 12.75, y0: fl, y1: 4.12 },
    { a: 13.5, b: 16.5, y0: fl + .9, y1: 3.5 }
  ];
  buildWallRun(B, 'brick', x0, z1, x1, z1, fl, H.top, .3, { ...wallOpt, open: frontOpen });
  buildWallRun(B, 'soft', x0 + .2, z1 - .18, x1 - .2, z1 - .18, fl, 3.95, .03, {
    color: plaster,
    open: frontOpen.map(o => ({ ...o, a: o.a - .2, b: o.b - .2 }))
  });

  const winY = (fl + .9 + 3.5) / 2;
  const winH = 3.5 - fl - .9;
  for (const [wx, ww] of [[x0 + 2.9, 2.8], [x0 + 6.5, 3.0], [x0 + 15.0, 3.0]]) {
    buildLatticeWindow(B, frameAt(wx, winY, z1, 0), ww, winH, { cols: 6, rows: 5, inner: true, color: 6173990 });
    B.box('wood', ww + .3, .09, .5, wx, fl + .81, z1 + .06, { color: 5911335 });
    const wz = z1 + .19, hw = ww / 2 + .06, hh = winH / 2 + .06;
    neon('neonB', [wx - hw, winY + hh, wz], [wx + hw, winY + hh, wz], 'mag', .03);
    neon('neonB', [wx - hw, winY - hh, wz], [wx + hw, winY - hh, wz], 'mag', .03);
    neon('neonB', [wx - hw, winY - hh, wz], [wx - hw, winY + hh, wz], 'mag', .03);
    neon('neonB', [wx + hw, winY - hh, wz], [wx + hw, winY + hh, wz], 'mag', .03);
  }
  buildLatticeWindow(B, frameAt(-1.75, 3.87, z1, 0), 4, .5, { cols: 12, rows: 1, paper: true, color: 6173990 });
  B.box('wood', 4, .1, .24, -1.75, 3.56, z1, { color: 5911335 });

  // Interactive Main Hall front carved lattice double doors (swing smoothly inward/closed!)
  const dW = 1.94, dH = 3.12;
  const dOpt = { color: 7025445, panel: .85, cols: 4, rows: 5, glass: true, stud: false };
  const hingeL = x0 + 8.75 + .04;
  const hingeR = x0 + 12.75 - .04;
  buildInteractiveDoor(ctx, {
    id: 'hallFront',
    label: '正厅雕花大门',
    shortLabel: '正厅',
    axis: 'z',
    center: [-1.75, fl, z1 - .10],
    approachOut: [-1.75, fl, z1 + .75],
    approachIn: [-1.75, fl, z1 - 1.82],
    blockBox: [-3.78, .28, z1 - .20, z1 - .02],
    leaves: [
      { x: hingeL, y: fl, z: z1 - .12, leafW: dW, leafH: dH, openRy: 1.58, closedRy: 0, doorOpt: dOpt },
      { x: hingeR, y: fl, z: z1 - .12, leafW: dW, leafH: dH, openRy: Math.PI - 1.58, closedRy: Math.PI, doorOpt: dOpt }
    ]
  });

  // Porch pillars, rafters, lanterns
  for (const px of [-8, -4, .5, 4.2]) {
    B.cyl('wood', .15, .17, 3.62, px, fl, z1 + .9, { color: 6171168, seg: 10 });
    B.cyl('stone', .22, .27, .16, px, fl, z1 + .9, { color: 9410718, seg: 10 });
  }
  B.box('wood', x1 - x0 + .4, .22, .28, cx, 3.9, z1 + .9, { color: 5909024 });
  for (const px of [-8, -4, .5, 4.2]) {
    B.box('wood', .22, .2, 1.0, px, 3.92, z1 + .42, { color: 4858908 });
  }
  lanterns.add(-4.0, 3.92, z1 + 1.05, 1.05);
  lanterns.add(.5, 3.92, z1 + 1.05, 1.05);

  // Side & back walls with gables
  for (const sx of [x0, x1]) {
    const prof = [];
    for (let k = 0; k <= 12; k++) {
      const sz = lerpVal(z0 - .1, z1 + .1, k / 12);
      prof.push([sz, fl, roof.yAt(sx, sz) - .15]);
    }
    buildGableWall(B, 'brick', frameAt(sx, 0, 0, Math.PI / 2), prof.map(p => [-p[0], p[1], p[2]]), .4, wallOpt);
    B.plane('soft', z1 - z0 - .4, 3.95 - fl, sx + (sx === x0 ? .23 : -.23), (fl + 3.95) / 2, cz, {
      ry: sx === x0 ? Math.PI / 2 : -Math.PI / 2,
      color: plaster
    });
  }
  buildWallRun(B, 'brick', x0, z0, x1, z0, fl, 3.3, .4, {
    ...wallOpt,
    open: [{ a: 1.9, b: 3.1, y0: fl, y1: fl + 2.2 }]
  });
  const backRidge = roof.yAt(cx, z0) - .15;
  buildGableWall(B, 'brick', frameAt(0, 0, z0, 0), [[x0, 3.3, backRidge], [x1, 3.3, backRidge]], .4, wallOpt);
  buildWallRun(B, 'soft', x0 + .2, z0 + .235, x1 - .2, z0 + .235, fl, 3.95, .03, {
    color: plaster,
    open: [{ a: 1.7, b: 2.9, y0: fl, y1: fl + 2.2 }]
  });
  // Interactive Main Hall North Back Door (正厅北后门) + 2-tier exterior stone steps & cheek curbs!
  const backDoorX = x0 + 1.92;
  const backDoorCx = backDoorX + .58;
  B.box('stone', 1.44, fl, .36, backDoorCx, 0, z0 - .32, { color: 9410718, uv: 2 });
  B.box('stone', 1.44, fl * .64, .36, backDoorCx, 0, z0 - .68, { color: 10134441, uv: 2 });
  B.box('stone', 1.44, fl * .30, .36, backDoorCx, 0, z0 - 1.04, { color: 9410718, uv: 2 });
  for (const s of [-1, 1]) {
    B.box('stone', .24, .34, 1.08, backDoorCx + s * .84, 0, z0 - .68, { color: 8686995, uv: 2 });
  }
  neon('neonC', [backDoorCx - .72, fl * .30 + .01, z0 - 1.22], [backDoorCx + .72, fl * .30 + .01, z0 - 1.22], 'cyan', .025);
  neon('neonC', [backDoorCx - .72, fl * .64 + .01, z0 - .86], [backDoorCx + .72, fl * .64 + .01, z0 - .86], 'cyan', .025);
  // Carved timber doorway jambs & lintel around North Back Door
  B.box('wood', .10, 2.24, .44, backDoorX - .03, fl, z0, { color: PALETTE.woodD });
  B.box('wood', .10, 2.24, .44, backDoorX + 1.21, fl, z0, { color: PALETTE.woodD });
  B.box('wood', 1.36, .12, .46, backDoorCx, fl + 2.18, z0, { color: PALETTE.woodD });
  buildInteractiveDoor(ctx, {
    id: 'hallBack',
    label: '正厅北后门',
    shortLabel: '北后门',
    axis: 'z',
    defaultOpen: false,
    center: [backDoorCx, fl, z0],
    approachOut: [backDoorCx, 0, z0 - 1.88],
    approachIn: [backDoorCx, fl, z0 + 1.05],
    blockBox: [backDoorX - .10, backDoorX + 1.28, z0 - .26, z0 - .08],
    leaves: [{
      x: backDoorX, y: fl, z: z0 - .18, leafW: 1.18, leafH: 2.18,
      openRy: Math.PI / 2 + .14, closedRy: 0,
      doorOpt: { color: 7028524, panel: 1, cols: 2, rows: 3, paper: true, stud: false }
    }]
  });

  // Timber floor & ceiling beams
  B.box('plank', x1 - x0 - .5, .04, z1 - z0 - .3, cx, fl, cz, { uv: 2 });
  for (const bx of [-8, -4, .5]) {
    B.box('wood', .26, .32, z1 - z0 - .4, bx, 4, cz, { color: 4858908 });
  }
  B.box('wood', x1 - x0 - .6, .24, .24, cx, 4.02, -9.3, { color: 4858908 });

  const inY = fl + .04;
  // Back wall scroll (upgraded automatically to AI courtyard-scroll.webp!), altar & shelves
  sign(tex('scrollTex'), 1.4, 2.15, -1.75, inY + 2.38, z0 + .27, { lit: true, emissive: .25, side: THREE.FrontSide });
  B.cyl('wood', .022, .022, 1.52, -1.75, inY + 3.46, z0 + .28, { rz: Math.PI / 2, seg: 8, color: PALETTE.woodD });
  B.cyl('wood', .022, .022, 1.52, -1.75, inY + 1.30, z0 + .28, { rz: Math.PI / 2, seg: 8, color: PALETTE.woodD });
  buildTable(B, root, 3.2, .55, .95, 5911335, -1.75, inY, z0 + .7);
  buildPorcelainGourd(B, root, -2.8, inY + .95, z0 + .7, 1.22, 10470345);
  buildTeaJar(B, root, -1.75, inY + .95, z0 + .7, .6, 9071176);
  buildPottedPlant(B, root, -.7, inY + .95, z0 + .7, .7, 'bonsai', 14674158);
  buildSpeaker(B, root, -3.15, inY + .95, z0 + .72);
  buildShelf(B, root, 2.6, 2.7, .45, 4, 3, 5911335, withInteractiveSlots(fillShelfSlot, [[1, 1]]), -5, inY, z0 + .5);
  buildShelf(B, root, 2.6, 2.7, .45, 4, 3, 5911335, withInteractiveSlots(fillShelfSlot, [[1, 0]]), 1.5, inY, z0 + .5);

  // Exquisite woven Qingzhu bamboo cooling mat (细编青竹凉席 — puppy can freely walk, sit & lounge on it!)
  const tx = -1.75, tz = -9.3, matH = .028;
  B.box('wood', 4.46, .016, 3.26, tx, inY, tz, { color: PALETTE.woodD });
  B.box('mat', 4.4, matH, 3.2, tx, inY, tz, { color: 0xffffff });
  const matTop = inY + matH;
  buildTable(B, root, 2.0, 1.0, .42, 8014384, tx, matTop, tz);
  buildCushion(B, root, tx - 1.42, matTop, tz, .34);
  buildCushion(B, root, tx + 1.42, matTop, tz, .34, 11033146);
  buildCushion(B, root, tx, matTop, tz + .88, .34, 9071176);
  buildCushion(B, root, tx, matTop, tz - .88, .34);
  const topT = matTop + .42;
  buildTray(B, root, .98, .52, tx - .16, topT, tz);
  buildTeapot(B, root, tx - .42, topT + .03, tz, 1.18);
  for (const [dx, dz] of [[-.04, -.10], [.14, .07], [-.08, .12], [.22, -.09]]) {
    buildTeacup(B, root, tx + dx, topT + .03, tz + dz, 1.05);
  }
  buildCanister(B, root, tx + .62, topT, tz - .18, 4160085, 1.1);
  buildCanister(B, root, tx + .78, topT, tz + .04, 9056036, .95);
  buildVase(B, root, tx + .68, topT, tz + .28, .72, 15265520);
  buildCenser(B, root, tx + .38, topT, tz - .28, .9, PALETTE.celadon);
  ctx.steam.push([tx + .38, topT + .22, tz - .28, .35]);
  buildTieredBox(B, root, tx + .40, topT, tz + .26, .88);
  B.box('paint', .26, .04, .11, tx - .78, topT, tz - .32, { color: 1843760 });
  neon('neonC', [tx - .88, topT + .045, tz - .32], [tx - .68, topT + .045, tz - .32], 'cyan', .018);
  holo(tex('holoMenuTex'), .78, 1.04, tx - .78, topT + .64, tz - .32, { ry: .35, gain: 1.5, glitch: .6 });
  buildPalaceLantern(B, root, tx, 4, tz, 1.18);

  // West study alcove (wide open 3.1m archway south of z = -9.3 so puppy walks freely into West Study!)
  buildLatticeWindow(B, frameAt(-8, inY + 1.75, (z0 + .3 - 9.3) / 2, Math.PI / 2), 3.4, 3.5, { cols: 6, rows: 6, color: 5911335 });
  buildShelf(B, frameAt(x0 + .46, inY, -9.6, Math.PI / 2), 4.2, 2.8, .42, 5, 4, 5911335, withInteractiveSlots((b, f, x, y, z, w, h) => {
    const pickR = rand();
    if (pickR < .48) buildBooks(b, f, randInt(5, 8), x, y, z, { h: Math.min(.32, h - .08), maxW: w - .10 });
    else if (pickR < .68) buildScrollJar(b, f, x - .14, y, z, .92, pick([PALETTE.celadon, 15265520]));
    else if (pickR < .84) {
      buildPaperRoll(b, f, w - .26, .04, x, y, z);
      buildPaperRoll(b, f, w - .30, .036, x, y + .078, z + .02, 14865352);
    } else buildLacquerBox(b, f, Math.min(.42, w - .18), .20, .24, x, y, z, pick([7875622, 3104623]));
  }, [[1, 1], [2, 2]]));
  buildCabinet(B, frameAt(-11.88, inY, z0 + .56, 0), 1.24, 1.9, .54, 0, 0, 0);
  // North Study AI Song-Dynasty misty landscape hanging scroll + carved Rosewood Guqin stand shifted cleanly east of Back Door!
  addFramedArt(ctx, tex('roomArtTex', 'study'), 1.10, 1.44, -8.92, inY + 2.08, z0 + .28, 0, .42);
  buildGuqinStand(B, root, -8.92, inY, z0 + .64);
  buildTable(B, frameAt(-10.3, inY, -8, 0), 1.85, .76, .78, 7028524);
  for (let i = 0; i < 2; i++) {
    buildPaperRoll(B, frameAt(-10.90 + i * .06, inY + .78, -7.85 + i * .12, .24), .58, .038, 0, 0, 0);
  }
  buildScholarSet(B, root, -10.32, inY + .78, -8.02);
  sign(tex('scrollTex'), .46, .66, -9.84, inY + .784, -8.0, { rx: -Math.PI / 2, ry: .06, lit: true, emissive: .2, side: THREE.FrontSide });
  buildStool(B, frameAt(-10.3, inY, -7.42, 0), 0, 0, 0);
  buildBonsaiStand(B, root, -11.75, inY, -6.68, .92, false);
  buildPalaceLantern(B, root, -10.3, 4, -9.3, 1.0);

  // Umbrella crock tucked neatly against front south wall corner (leaves 3.1m wide open entry into West Study!)
  B.cyl('paint', .2, .17, .62, -7.58, inY, -6.42, { seg: 14, color: 7311258 });
  for (let i = 0; i < 3; i++) {
    frameAt(-7.58 + (i - 1) * .06, inY + .05, -6.42, 0).taper(
      B, 'paint',
      [[0, 0, 0], [.02, .5, .01], [.03, 1.05, .02]],
      t => lerpVal(.02, .075, Math.sin(t * Math.PI * .9)),
      { color: [13120043, 2572395, 15260080][i], radial: 6 }
    );
  }

  // East corner: Museum-grade 3-panel Rosewood Silk Folding Screen with continuous AI Qinglv Shanshui triptych!
  const screenSlots = buildFoldingScreen(B, frameAt(.98, inY, -10.82, -.20), 3, .60, 2.02);
  for (const sl of screenSlots) {
    const panelTex = tex('screenPanelTex', sl.panelIndex, sl.totalPanels);
    addDoubleSign(ctx, panelTex, panelTex, sl.w, sl.h, sl.x, sl.y, sl.z, sl.ry, {
      lit: true, emissive: .36, offset: .016
    });
  }
  buildKettle(B, root, 3.45, inY, z0 + .95, 1.35);
  ctx.steam.push([3.45, inY + .9, z0 + .95, 1]);
  buildWaterVat(B, root, 3.55, inY, z0 + 2, .55, 5992314);
  buildDisplayCase(B, frameAt(x1 - .48, inY, -8.7, -Math.PI / 2), 2.2, 2.2, .46, 0, 0, 0, (b, f, x, y, z, w) => {
    for (let k = 0; k < 6; k++) {
      const r = rand();
      const px = x - w / 2 + .2 + k * ((w - .4) / 5);
      if (r < .45) buildCanister(b, f, px, y, z, pick([4160085, 9056036, 2572395, 13214270, 14674158]), 1.15);
      else if (r < .72) buildPorcelainGourd(b, f, px, y, z, .58, pick([10470345, 15265520, 9067068]));
      else buildBowl(b, f, px, y, z, .9);
    }
  });
  buildPedestal(B, frameAt(.62, inY, -6.95, -.55), 0, 0, 0);
  holo(tex('holoMenuTex'), .62, .83, .62, inY + 1.32, -6.95, { rx: -.5, ry: -.55, gain: 1.3, glitch: .4, fill: .1 });
  sign(tex('teaPlaqueTex'), .66, .33, .62, inY + 2.35, z1 - .23, { ry: Math.PI, gain: 1.5, side: THREE.FrontSide });

  // Interior cyan neon cornice strips
  neon('neonC', [x0 + .5, 3.97, z0 + .3], [x1 - .5, 3.97, z0 + .3], 'cyan', .04);
  neon('neonC', [-8, 3.55, z0 + .3], [-8, 3.55, -9.3], 'cyan', .035);
  neon('neonA', [x1 - .25, 3.3, -9.9], [x1 - .25, 3.3, -7.5], 'cyan', .035);
}

export function buildEastTeaShop(ctx) {
  const { B, M, neon, tex, sign, holo, lanterns } = ctx;
  const E = LAYOUT.east;
  const fl = E.floor;
  const { x0, x1, z0, z1 } = E;
  const cz = (z0 + z1) / 2;
  const cx = (x0 + x1) / 2;
  const root = frameAt(0, 0, 0, 0);
  const wallOpt = { by: wallGradient(0xffffff, 6265438, .6), uv: 2.4 };
  const plaster = 15918280;
  const inY = fl + .04;

  // Plinth + courtyard counter step + 2-tier carved stone entrance steps into East Tea Shop
  B.box('stone', x1 - x0 + .5, fl, z1 - z0 + .4, cx, 0, cz, { color: 9410718, uv: 2 });
  B.box('stone', .42, .15, 5.8, x0 - .45, 0, z0 + 2.95, { color: 10134441, uv: 2 });
  neon('neonC', [x0 - .67, .155, z0 + .1], [x0 - .67, .155, z0 + 5.8], 'cyan', .035);
  // 2-tier stone steps matching groundYAt (x: 3.72 -> 4.35, z: 0.72 -> 3.38) + solid stone cheek curbs (垂带石)
  B.box('stone', .36, .17, 2.66, x0 - .43, 0, z0 + 7.25, { color: 10134441, uv: 2 });
  B.box('stone', .32, .09, 2.66, x0 - .75, 0, z0 + 7.25, { color: 9410718, uv: 2 });
  for (const dz of [5.80, 8.70]) {
    B.box('stone', .72, .26, .24, x0 - .58, 0, z0 + dz, { color: 8686995, uv: 2 });
  }
  neon('neonC', [x0 - .92, .095, z0 + 5.95], [x0 - .92, .095, z0 + 8.55], 'cyan', .032);
  neon('neonC', [x0 - .62, .175, z0 + 5.95], [x0 - .62, .175, z0 + 8.55], 'cyan', .032);

  // Curved roof + neon eave trims
  const roof = buildCurvedRoof(B, {
    cx, cz, len: z1 - z0 + 1, halfF: 3.45, halfB: 3.35,
    eaveF: 3.45, eaveB: 3.5, ridgeH: E.ridge, ry: -Math.PI / 2,
    pitch: .5, liftF: .5, liftB: .45, eaves: ctx.eaves
  });
  const eW = [], eE = [];
  for (let k = 0; k <= 20; k++) {
    const u = -1 + k / 10;
    const pw = roof.eave(u, 1), pe = roof.eave(u, -1);
    eW.push([pw[0] - .06, pw[1] - .05, pw[2]]);
    eE.push([pe[0] + .06, pe[1] - .05, pe[2]]);
  }
  B.tube('neonA', eW, .035, { color: 3533055, mul: 2.5 });
  B.tube('neonB', eE, .035, { color: 16732096, mul: 2.5 });

  // Courtyard-facing west facade: counter window + door
  const wOpen = [{ a: .12, b: 5.72, y0: fl, y1: 3.05 }, { a: 5.88, b: 8.62, y0: fl, y1: 3.05 }];
  buildWallRun(B, 'brick', x0, z0, x0, z1, fl, E.top, .3, { ...wallOpt, open: wOpen });
  for (const dz of [.06, 2.9, 5.8, 8.7, z1 - z0 - .06]) {
    B.cyl('wood', .13, .15, 3.1, x0 - .02, fl, z0 + dz, { color: 6171168, seg: 10 });
  }
  B.box('wood', .34, .2, z1 - z0, x0, 3.05, cz, { color: 5909024 });

  // Tea counter facing the courtyard
  const barZ = z0 + 2.925;
  B.box('wood', .6, .95, 5.55, x0 + .3, fl, barZ, { color: 7028524 });
  B.box('wood', .78, .07, 5.65, x0 + .3, fl + .95, barZ, { color: 8014384 });
  const barY = fl + 1.02, barX = x0 + .3;
  buildKettle(B, root, barX, barY, z0 + .9, .9);
  ctx.steam.push([barX, barY + .72, z0 + .9, .8]);
  buildTray(B, root, .5, .9, barX, barY, z0 + 2.6);
  buildTeapot(B, root, barX, barY + .03, z0 + 2.4, 1.05);
  for (const dz of [2.75, 2.92, 3.08]) {
    buildTeacup(B, root, barX + rand(-.12, .12), barY + .03, z0 + dz, 1);
  }
  buildTeaJar(B, root, barX, barY, z0 + 3.9, .8, 7311258);
  buildTeaJar(B, root, barX + .05, barY, z0 + 4.3, .7, 9067068);
  B.box('paint', .34, .22, .3, barX, barY, z0 + 5.25, { color: 1843760 });
  B.plane('neonD', .24, .14, barX - .175, barY + .12, z0 + 5.25, { ry: -Math.PI / 2, color: 3533055, mul: 1.7 });
  holo(tex('blogHoloTex'), .54, .76, x0 + .06, barY + .86, z0 + 4.7, {
    ry: -Math.PI / 2 - .18, gain: 1.15, glitch: .4, back: .62
  });
  // Hanging carved wooden blog plaques along East Tea Shop interior bar cornice
  const eastPlaques = [
    [z0 + 1.45, 'FastJson绕过', 'SEC', '#ff7ec4'],
    [z0 + 2.95, 'CC1利用链', 'SEC', '#5ceeff'],
    [z0 + 4.45, 'PentAGI智能体', 'AI', '#ffd07a']
  ];
  for (const [pz, title, tag, acc] of eastPlaques) {
    B.box('wood', .04, .32, 1.02, x0 + .52, 2.52, pz, { color: PALETTE.woodD });
    sign(tex('blogPlaqueTex', title, tag, acc), .96, .28, x0 + .548, 2.68, pz, { ry: Math.PI / 2, lit: true, emissive: .62, side: THREE.FrontSide });
    sign(tex('blogPlaqueTex', title, tag, acc), .96, .28, x0 + .492, 2.68, pz, { ry: -Math.PI / 2, lit: true, emissive: .52, side: THREE.FrontSide });
  }
  B.add('curtain', tiledPlane(5.5, .75, 1, .45), { m: frameAt(x0 - .18, 2.7, barZ, -Math.PI / 2).m(), color: 0xffffff });
  B.cyl('paint', .08, .08, 5.6, x0 - .18, 3, barZ, { rx: Math.PI / 2, seg: 8, color: 12096602 });
  B.beam('wood', [x0, 2.99, z0 + 2.9], [x0 - .36, 2.99, z0 + 2.9], .04, { color: 5911335 });
  B.box('wood', .04, .04, .62, x0 - .36, 2.97, z0 + 2.9, { color: 5911335 });
  addDoubleSign(ctx, tex('bannerTex', '茶', '#b8322a'), null, .5, 1.5, x0 - .36, 2.2, z0 + 2.9, -Math.PI / 2, { lit: true, emissive: .25 });

  // Courtyard custom AI robot-puppy poster mounted on the East Tea Shop southern courtyard pier!
  sign(tex('posterTex', 5), .64, .88, x0 - .18, 1.85, z1 - .52, { ry: -Math.PI / 2, lit: true, emissive: .45, side: THREE.FrontSide });

  // Interactive carved lattice double doors for East Tea Shop (click door leaves to smoothly open/close!)
  const doorOpt = { color: 7025445, panel: .9, cols: 3, rows: 4, glass: true, stud: false };
  buildInteractiveDoor(ctx, {
    id: 'east',
    label: '东厢雕花木门',
    shortLabel: '东厢门',
    axis: 'x',
    center: [x0 + .12, fl, z0 + 7.25],
    approachOut: [x0 - .82, .12, z0 + 7.25],
    approachIn: [x0 + 1.68, .34, z0 + 7.25],
    blockBox: [x0 + .03, x0 + .21, z0 + 5.84, z0 + 8.66],
    leaves: [
      { x: x0 + .12, y: fl, z: z0 + 5.92, leafW: 1.32, leafH: 2.70, openRy: -.04, closedRy: -Math.PI / 2, doorOpt },
      { x: x0 + .12, y: fl, z: z0 + 8.58, leafW: 1.32, leafH: 2.70, openRy: .06, closedRy: Math.PI / 2, doorOpt }
    ]
  });

  // Alley-facing east wall + interactive East Alley Side Door (东厢深巷侧门) + 2-tier stone steps & cheek curbs!
  const eOpen = [{ a: .7, b: 1.7, y0: fl, y1: fl + 2.1 }, { a: 3.6, b: 7.4, y0: 1.2, y1: 2.95 }];
  buildWallRun(B, 'brick', x1, z0, x1, z1, fl, E.top, .4, { ...wallOpt, open: eOpen });
  const eastSideCz = z0 + 1.2;
  B.box('stone', .34, .22, 1.18, x1 + .36, 0, eastSideCz, { color: 10134441, uv: 2 });
  B.box('stone', .34, .11, 1.18, x1 + .70, 0, eastSideCz, { color: 9410718, uv: 2 });
  for (const s of [-1, 1]) {
    B.box('stone', .72, .26, .20, x1 + .53, 0, eastSideCz + s * .68, { color: 8686995, uv: 2 });
  }
  neon('neonC', [x1 + .88, .115, eastSideCz - .56], [x1 + .88, .115, eastSideCz + .56], 'cyan', .024);
  neon('neonC', [x1 + .54, .225, eastSideCz - .56], [x1 + .54, .225, eastSideCz + .56], 'cyan', .024);
  // Carved timber doorway jambs & lintel + outward-swinging East Alley Side Door (zero wall clipping!)
  B.box('wood', .44, 2.14, .09, x1, fl, z0 + .69, { color: PALETTE.woodD });
  B.box('wood', .44, 2.14, .09, x1, fl, z0 + 1.71, { color: PALETTE.woodD });
  B.box('wood', .46, .11, 1.12, x1, fl + 2.09, eastSideCz, { color: PALETTE.woodD });
  buildInteractiveDoor(ctx, {
    id: 'eastSide',
    label: '东厢深巷侧门',
    shortLabel: '东侧门',
    axis: 'x',
    defaultOpen: false,
    center: [x1, fl, eastSideCz],
    approachOut: [x1 + 1.72, 0, eastSideCz],
    approachIn: [x1 - .92, .34, eastSideCz],
    blockBox: [x1 + .09, x1 + .27, z0 + .64, z0 + 1.76],
    leaves: [{
      x: x1 + .18, y: fl, z: z0 + .72, leafW: .98, leafH: 2.08,
      openRy: .24, closedRy: -Math.PI / 2,
      doorOpt: { color: 7028524, panel: 1, cols: 2, rows: 3, paper: true, stud: false }
    }]
  });

  const winZ = z0 + 5.5;
  buildLatticeWindow(B, frameAt(x1, 2.5, winZ, Math.PI / 2), 3.8, .9, { cols: 9, rows: 2, color: 6173990 });
  B.box('wood', .3, .09, 3.8, x1, 2, winZ, { color: 5911335 });
  const propWin = frameAt(x1 + .24, 2.95, winZ, Math.PI / 2).tilt(-1).shift(0, -.44, 0);
  buildLatticeWindow(B, propWin, 3.8, .86, { cols: 9, rows: 2, color: 6173990, glass: false });
  for (const s of [-1.72, 1.72]) {
    B.beam('wood', [x1 + .2, 1.35, winZ + s], propWin.P(s > 0 ? -1.72 : 1.72, -.4, 0), .04, { color: 5911335 });
  }
  B.box('wood', .5, .08, 4, x1 + .42, 1.14, winZ, { color: 8014384 });
  for (const s of [-1.6, 1.6]) {
    B.beam('wood', [x1 + .2, .75, winZ + s], [x1 + .62, 1.12, winZ + s], .07, { color: 5911335 });
  }
  const alleyY = 1.22;
  buildBowl(B, root, x1 + .42, alleyY, winZ - 1.4, 1.1);
  buildBowl(B, root, x1 + .45, alleyY, winZ - 1.1, 1.0);
  buildTeapot(B, root, x1 + .4, alleyY, winZ - .4, 1.1, 5992314);
  for (const dz of [.1, .3, .5]) buildTeacup(B, root, x1 + .45, alleyY, winZ + dz, 1);
  buildTeaJar(B, root, x1 + .42, alleyY, winZ + 1.3, .7, 9067068);
  B.box('paint', .03, .17, .03, x1 + .50, alleyY, winZ + .9, { color: 1317414 });
  B.box('paint', .035, .24, .46, x1 + .50, alleyY + .16, winZ + .9, { color: 1317414 });
  sign(tex('neonTex', '¥12', 6094768, { w: 256, h: 128, size: 96 }), .44, .22, x1 + .522, alleyY + .28, winZ + .9, {
    ry: Math.PI / 2, additive: true, gain: 2, side: THREE.FrontSide
  });
  for (let k = 0; k < 9; k++) {
    B.box('wood', 1.3, .05, .5, x1 + .82, 3.22, winZ - 2 + k * .5, { rz: -.28, color: k % 2 ? 7230528 : 8019012 });
  }
  for (const s of [-2.1, 2.1]) {
    B.beam('wood', [x1 + .2, 3.34, winZ + s], [x1 + 1.42, 2.98, winZ + s], .08, { color: 5911335 });
    B.beam('wood', [x1 + .2, 2.35, winZ + s], [x1 + 1.3, 3, winZ + s], .07, { color: 5911335 });
  }
  neon('neonB', [x1 + 1.47, 3, winZ - 2.25], [x1 + 1.47, 3, winZ + 2.25], 'mag', .04);
  lanterns.add(x1 + 1.38, 2.96, winZ - 2.05, .8);
  lanterns.add(x1 + 1.38, 2.96, winZ + 2.05, .8);
  sign(tex('posterTex', 3), .52, .73, x1 + .215, 1.9, 3.6, { ry: Math.PI / 2, lit: true, emissive: .55, side: THREE.FrontSide });
  sign(tex('posterTex', 4), .36, .5, x1 + .215, 1.2, 3.2, { ry: Math.PI / 2, lit: true, emissive: .25, side: THREE.FrontSide });
  B.box('stone', .75, .14, 3.8, x1 + .72, 0, winZ, { color: 10134441, uv: 2 });
  neon('neonC', [x1 + 1.1, .145, winZ - 1.9], [x1 + 1.1, .145, winZ + 1.9], 'cyan', .035);

  // North/South gables & neon "茶"
  for (const gz of [z0, z1]) {
    const prof = [];
    for (let k = 0; k <= 12; k++) {
      const gx = lerpVal(x0 - .1, x1 + .1, k / 12);
      prof.push([gx, fl, roof.yAt(gx, gz) - .15]);
    }
    buildGableWall(B, 'brick', frameAt(0, 0, gz, 0), prof, .4, wallOpt);
  }
  sign(tex('neonTex', '茶', 3533055, { w: 256, h: 256, size: 170, font: FONT_KAI }), 1, 1, 7.3, 2.35, z1 + .22, { additive: true, gain: 2, side: THREE.FrontSide });

  // Shop interior: floor, wainscot trim, woven floor rug, shelves, center island with holo teapot, display case, & Blog Archive Board
  B.box('plank', x1 - x0 - .5, .04, z1 - z0 - .4, cx, fl, cz, { uv: 2 });
  // Indigo-gold woven carpet beneath center tea island
  B.box('paint', 2.4, .016, 3.2, 7.3, inY, -.7, { color: 2241628 });
  B.box('paint', 2.24, .018, 3.04, 7.3, inY, -.7, { color: 11306332 });
  B.box('paint', 2.12, .02, 2.92, 7.3, inY, -.7, { color: 2637412 });
  buildWallRun(B, 'soft', x1 - .235, z0 + .2, x1 - .235, z1 - .2, fl, 3.3, .03, {
    color: plaster,
    open: eOpen.map(o => ({ ...o, a: o.a - .2, b: o.b - .2 }))
  });
  B.plane('soft', x1 - x0 - .5, 3.3 - fl, cx, (fl + 3.3) / 2, z1 - .235, { ry: Math.PI, color: plaster });
  B.plane('soft', x1 - x0 - .5, 3.3 - fl, cx, (fl + 3.3) / 2, z0 + .235, { ry: 0, color: plaster });
  // Carved rosewood wainscot dado along south & north interior walls
  B.box('wood', x1 - x0 - .55, .82, .04, cx, inY, z1 - .255, { color: PALETTE.woodD });
  B.box('wood', x1 - x0 - .55, .05, .07, cx, inY + .82, z1 - .265, { color: PALETTE.woodM });
  B.box('wood', .22, .22, z1 - z0 - .4, cx, 3.3, cz, { color: 4858908 });
  buildPalaceLantern(B, root, cx, 3.3, -2.7, 1.06);
  buildPalaceLantern(B, root, cx, 3.3, 1.9, 1.06);
  // North gallery wall: Traditional Apothecary Tea Chest + Asymmetric Rosewood Duobaoge (leaving clean walkway to eastSide door!)
  buildApothecaryCabinet(B, frameAt(6.05, inY, z0 + .50, 0), 1.48, 1.32, .46);
  buildDuobaoge(B, frameAt(7.72, inY, z0 + .50, 0), 1.56, 2.26, .42);
  // Carved tea-tasting bar stool beside the center holo teapot island (puppy hops onto it during 'bar'!)
  buildStool(B, root, 6.08, inY, -.62, PALETTE.woodD);
  // East solid wall bay (z = -3.5..-1.6): Museum-framed AI Cyberpunk Jiangnan Tea Pavilion painting + curio console!
  addFramedArt(ctx, tex('roomArtTex', 'east'), 1.56, 1.16, x1 - .28, inY + 1.92, -2.55, -Math.PI / 2, .48);
  const eastArtConsole = frameAt(x1 - .52, inY, -2.55, -Math.PI / 2);
  buildTable(B, eastArtConsole, 1.48, .44, .76, PALETTE.woodD);
  buildCenser(B, eastArtConsole, -.38, .76, 0, .95, PALETTE.celadon);
  ctx.steam.push([x1 - .52, inY + 1.0, -2.17, .35]);
  buildTieredBox(B, eastArtConsole, .04, .76, 0, .92);
  buildPottedPlant(B, eastArtConsole, .44, .76, 0, .58, 'bonsai', 14674158);

  const island = frameAt(7.3, inY, -.7, Math.PI / 2);
  buildTable(B, island, 2.4, 1.3, .75, 7028524);
  const topY = .75;
  const worldTopY = inY + topY;
  buildGrainBasket(B, island, .3, .22, -.85, topY, .15, 9067054);
  buildGrainBasket(B, island, .3, .22, .85, topY, .15, 14266970);
  buildGrainBasket(B, island, .27, .2, 0, topY, .42, 12597547);
  buildTeaJar(B, island, -.5, topY, -.38, .75, 7311258);
  buildBowl(B, island, .5, topY, -.38, 1.1);
  buildBowl(B, island, .5, topY + .03, -.38, 1.0);
  buildLabelBox(B, island, .3, .22, .22, .95, topY, -.36, 0xffffff);
  buildTray(B, island, .6, .36, -.95, topY, -.36, 5911844);
  buildTeapot(B, island, -.95, topY + .03, -.36, .9, 9063226);
  island.cyl(B, 'paint', .2, .24, .05, 0, topY, -.08, { seg: 12, color: 1843760 });
  island.torus(B, 'neonC', .2, .015, 0, topY + .055, -.08, { rx: Math.PI / 2, seg: 16, rseg: 4, color: 3533055, mul: 2.6 });
  addHoloTeapot(ctx, 7.3, worldTopY + .38, -.62, 1);

  for (const [bx, txt, col] of [[-.85, '¥38', 6094768], [0, '¥25', 16757575], [.85, '¥12', 3533055]]) {
    const pt = island.P(bx, topY, .6);
    const txImg = tex('neonTex', txt, col, { w: 256, h: 128, size: 96 });
    B.box('paint', .03, .18, .03, pt[0], worldTopY, pt[2], { color: 1317414 });
    B.box('paint', .035, .25, .47, pt[0], worldTopY + .16, pt[2], { color: 1317414 });
    sign(txImg, .42, .21, pt[0] - .022, worldTopY + .285, pt[2], { ry: -Math.PI / 2, additive: true, gain: 2, side: THREE.FrontSide });
    sign(txImg, .42, .21, pt[0] + .022, worldTopY + .285, pt[2], { ry: Math.PI / 2, additive: true, gain: 2, side: THREE.FrontSide });
  }

  const eastBench = frameAt(x1 - .62, inY, winZ, -Math.PI / 2);
  buildTable(B, eastBench, 3.4, .55, .85, 7028524);
  buildBowl(B, eastBench, -1.2, .85, 0, 1.1);
  buildBowl(B, eastBench, -.9, .85, .05, 1.0);
  buildTeapot(B, eastBench, -.3, .85, 0, 1.0);
  for (let k = 0; k < 4; k++) {
    buildCanister(B, eastBench, .4 + k * .2, .85, 0, pick([4160085, 9056036, 2572395, 13214270]), 1.1);
  }
  buildTeaJar(B, eastBench, 1.4, .85, 0, .7, 9067068);
  // Upgraded East Tea Shop multi-tier carved rosewood bookshelf & curio cabinet (fine books, scrolls, gourds, lacquer boxes)
  buildShelf(B, frameAt(x1 - .46, inY, 3.35, -Math.PI / 2), 1.88, 2.38, .44, 4, 3, PALETTE.woodD, withInteractiveSlots(fillShelfSlot, [[2, 1]]));
  // Illuminated East Tea Shop Blog Archive Board (real blog post titles, cleanly centered & zero overlap with cabinet!)
  B.box('wood', 2.18, 1.62, .07, 7.12, inY + 1.06, z1 - .265, { color: 2436420 });
  neon('neonC', [6.05, inY + 2.68, z1 - .305], [8.19, inY + 2.68, z1 - .305], 'cyan', .022);
  neon('neonB', [6.05, inY + 1.06, z1 - .305], [8.19, inY + 1.06, z1 - .305], 'mag', .018);
  sign(tex('blogBoardTex', 'east'), 2.06, 1.52, 7.12, inY + 1.87, z1 - .306, { ry: Math.PI, lit: true, emissive: .68, side: THREE.FrontSide });

  // Low rosewood sideboard cleanly west of the Blog Board (x = 4.72..5.72) with celadon vase & bonsai
  buildCabinet(B, frameAt(5.22, inY, z1 - .52, Math.PI), 1.0, 1.15, .48, 0, 0, 0);
  buildVase(B, root, 4.98, inY + 1.215, z1 - .52, .95, PALETTE.celadon);
  buildPottedPlant(B, root, 5.44, inY + 1.215, z1 - .52, .62, 'bonsai', 14674158);
  buildGrainBasket(B, root, .31, .28, 6.42, inY, 3.82, 7049034);
  buildGrainBasket(B, root, .30, .26, 7.08, inY, 3.86, 12597547);
  buildGrainBasket(B, root, .30, .26, 7.72, inY, 3.82, 15260080);
  neon('neonC', [x0 + .4, 3.32, z0 + .3], [x1 - .4, 3.32, z0 + .3], 'cyan', .035);
  neon('neonA', [x1 - .3, 2.35, winZ - 1.8], [x1 - .3, 2.35, winZ + 1.8], 'cyan', .035);
}

export function buildWestTeaKitchen(ctx) {
  const { B, neon, tex, sign, holo } = ctx;
  const W = LAYOUT.west;
  const fl = W.floor;
  const { x0, x1, z0, z1 } = W;
  const cz = (z0 + z1) / 2;
  const cx = (x0 + x1) / 2;
  const root = frameAt(0, 0, 0, 0);
  const wallOpt = { by: wallGradient(0xffffff, 6265438, .6), uv: 2.4 };
  const plaster = 15918280;
  const inY = fl + .04;

  // Plinth + 2-tier carved stone courtyard entrance steps + solid cheek curbs (垂带石)
  B.box('stone', x1 - x0 + .5, fl, z1 - z0 + .4, cx, 0, cz, { color: 9410718, uv: 2 });
  B.box('stone', .36, .17, 2.54, x1 + .43, 0, -.6, { color: 10134441, uv: 2 });
  B.box('stone', .32, .09, 2.54, x1 + .75, 0, -.6, { color: 9410718, uv: 2 });
  for (const cz2 of [-1.98, .78]) {
    B.box('stone', .72, .26, .22, x1 + .58, 0, cz2, { color: 8686995, uv: 2 });
  }
  neon('neonC', [x1 + .92, .095, -1.86], [x1 + .92, .095, .66], 'cyan', .032);
  neon('neonC', [x1 + .62, .175, -1.86], [x1 + .62, .175, .66], 'cyan', .032);

  // Roof + violet eave neon
  const roof = buildCurvedRoof(B, {
    cx, cz, len: z1 - z0 + 1, halfF: 3.45, halfB: 3,
    eaveF: 3.25, eaveB: 3.3, ridgeH: W.ridge, ry: Math.PI / 2,
    pitch: .5, liftF: .5, liftB: .3, eaves: ctx.eaves
  });
  const eavePts = [];
  for (let k = 0; k <= 18; k++) {
    const u = -1 + k / 9;
    const p = roof.eave(u, 1);
    eavePts.push([p[0] + .06, p[1] - .05, p[2]]);
  }
  B.tube('neonC', eavePts, .035, { color: 9067775, mul: 2.6 });

  // Courtyard-facing east wall with 2 lattice windows & curtained doorway
  const eOpen = [
    { a: .5, b: 2.6, y0: fl + .9, y1: 2.8 },
    { a: 3.4, b: 5.8, y0: fl, y1: 2.9 },
    { a: 6.5, b: 8.7, y0: fl + .9, y1: 2.8 }
  ];
  buildWallRun(B, 'brick', x1, z0, x1, z1, fl, W.top, .3, { ...wallOpt, open: eOpen });
  for (const [a, b] of [[.5, 2.6], [6.5, 8.7]]) {
    const wz = z0 + (a + b) / 2;
    const wy = (fl + .9 + 2.8) / 2;
    const wh = 2.8 - fl - .9;
    buildLatticeWindow(B, frameAt(x1, wy, wz, Math.PI / 2), b - a, wh, { cols: 5, rows: 4, inner: true, color: 6173990 });
    B.box('wood', .5, .09, b - a + .3, x1 + .06, fl + .81, wz, { color: 5911335 });
    const nx = x1 + .19, hl = (b - a) / 2 + .06, hh = wh / 2 + .06;
    neon('neonB', [nx, wy + hh, wz - hl], [nx, wy + hh, wz + hl], 'mag', .03);
    neon('neonB', [nx, wy - hh, wz - hl], [nx, wy - hh, wz + hl], 'mag', .03);
    neon('neonB', [nx, wy - hh, wz - hl], [nx, wy + hh, wz - hl], 'mag', .03);
    neon('neonB', [nx, wy - hh, wz + hl], [nx, wy + hh, wz + hl], 'mag', .03);
  }
  for (const dz of [.06, 3.1, 6.2, z1 - z0 - .06]) {
    B.cyl('wood', .13, .15, 3, x1 + .02, fl, z0 + dz, { color: 6171168, seg: 10 });
  }
  B.box('wood', .34, .18, z1 - z0, x1, 3, cz, { color: 5909024 });
  // Carved timber doorway arch, high-hung indigo-gold Noren curtains ('茗' / '研') & interactive carved double doors!
  B.box('wood', .12, 2.58, .12, x1, fl, -1.78, { color: PALETTE.woodD });
  B.box('wood', .12, 2.58, .12, x1, fl, .58, { color: PALETTE.woodD });
  B.cyl('wood', .035, .035, 2.44, x1 + .07, 2.86, -.6, { rx: Math.PI / 2, seg: 10, color: PALETTE.woodD });
  addDoubleSign(ctx, tex('norenTex', '茗'), null, .68, .66, x1 + .07, 2.50, -1.24, Math.PI / 2, { lit: true, emissive: .28 });
  addDoubleSign(ctx, tex('norenTex', '研'), null, .68, .66, x1 + .07, 2.50, .04, Math.PI / 2, { lit: true, emissive: .28 });
  // Carved rosewood backing board for '暖炉茗斋' plaque (eliminates Z-fighting against lintel beam at x1 + 0.17!)
  B.box('wood', .045, .48, 1.34, x1 + .192, 2.80, -.6, { color: PALETTE.woodD });
  sign(tex('plaqueTex', '暖炉茗斋'), 1.28, .44, x1 + .226, 3.04, -.6, { ry: Math.PI / 2, lit: true, emissive: .48, side: THREE.FrontSide });
  buildInteractiveDoor(ctx, {
    id: 'west',
    label: '西厢雕花木门',
    shortLabel: '西厢门',
    axis: 'x',
    center: [x1 - .12, fl, -.60],
    approachOut: [x1 + .82, .12, -.60],
    approachIn: [x1 - 1.48, .34, -.80],
    blockBox: [x1 - .21, x1 - .03, -1.84, .64],
    leaves: [
      { x: x1 - .12, y: fl, z: -1.76, leafW: 1.15, leafH: 2.54, openRy: -Math.PI + .05, closedRy: -Math.PI / 2, doorOpt: { color: 7025445, panel: .85, cols: 3, rows: 4, paper: true, stud: false } },
      { x: x1 - .12, y: fl, z: .56, leafW: 1.15, leafH: 2.54, openRy: Math.PI - .05, closedRy: Math.PI / 2, doorOpt: { color: 7025445, panel: .85, cols: 3, rows: 4, paper: true, stud: false } }
    ]
  });

  // Outer west wall + interactive West Bamboo Garden Side Door (西厢竹径侧门) + 2-tier stone steps & cheek curbs!
  buildWallRun(B, 'brick', x0, z0, x0, z1, fl, W.top, .5, {
    ...wallOpt,
    open: [{ a: 3.9, b: 5, y0: fl, y1: fl + 2.1 }]
  });
  const westSideCz = z0 + 4.45;
  B.box('stone', .36, .22, 1.22, x0 - .42, 0, westSideCz, { color: 10134441, uv: 2 });
  B.box('stone', .34, .11, 1.22, x0 - .76, 0, westSideCz, { color: 9410718, uv: 2 });
  for (const s of [-1, 1]) {
    B.box('stone', .74, .26, .20, x0 - .58, 0, westSideCz + s * .70, { color: 8686995, uv: 2 });
  }
  neon('neonC', [x0 - .94, .115, westSideCz - .58], [x0 - .94, .115, westSideCz + .58], 'cyan', .024);
  neon('neonC', [x0 - .60, .225, westSideCz - .58], [x0 - .60, .225, westSideCz + .58], 'cyan', .024);
  // Carved timber doorway jambs & lintel + outward-swinging West Bamboo Side Door (zero wall clipping!)
  B.box('wood', .54, 2.14, .09, x0, fl, z0 + 3.89, { color: PALETTE.woodD });
  B.box('wood', .54, 2.14, .09, x0, fl, z0 + 5.01, { color: PALETTE.woodD });
  B.box('wood', .56, .11, 1.22, x0, fl + 2.09, westSideCz, { color: PALETTE.woodD });
  buildInteractiveDoor(ctx, {
    id: 'westSide',
    label: '西厢竹径侧门',
    shortLabel: '西侧门',
    axis: 'x',
    defaultOpen: false,
    center: [x0, fl, westSideCz],
    approachOut: [x0 - 1.84, 0, westSideCz],
    approachIn: [x0 + .96, .34, westSideCz],
    blockBox: [x0 - .31, x0 - .13, z0 + 3.84, z0 + 5.06],
    leaves: [{
      x: x0 - .22, y: fl, z: z0 + 3.92, leafW: 1.08, leafH: 2.08,
      openRy: -Math.PI - .20, closedRy: -Math.PI / 2,
      doorOpt: { color: 7028524, panel: 1, cols: 2, rows: 3, paper: true, stud: false }
    }]
  });
  for (const gz of [z0, z1]) {
    const prof = [];
    for (let k = 0; k <= 12; k++) {
      const gx = lerpVal(x0 - .2, x1 + .1, k / 12);
      prof.push([gx, fl, roof.yAt(gx, gz) - .15]);
    }
    buildGableWall(B, 'brick', frameAt(0, 0, gz, 0), prof, .4, wallOpt);
  }
  B.box('plank', x1 - x0 - .5, .04, z1 - z0 - .4, cx, fl, cz, { uv: 2 });
  // Warm woven study rug centered under the tea-study prep table
  B.box('paint', 2.25, .016, 2.25, -10.22, inY, .3, { color: 6044714 });
  B.box('paint', 2.10, .018, 2.10, -10.22, inY, .3, { color: 12162160 });
  B.box('paint', 1.98, .020, 1.98, -10.22, inY, .3, { color: 4467502 });
  buildWallRun(B, 'soft', x0 + .285, z0 + .2, x0 + .285, z1 - .2, fl, 3.2, .03, {
    color: plaster,
    open: [{ a: 3.7, b: 4.8, y0: fl, y1: fl + 2.1 }]
  });
  B.plane('soft', x1 - x0 - .5, 3.2 - fl, cx, (fl + 3.2) / 2, z1 - .235, { ry: Math.PI, color: plaster });
  B.plane('soft', x1 - x0 - .5, 3.2 - fl, cx, (fl + 3.2) / 2, z0 + .235, { ry: 0, color: plaster });
  // Carved walnut wainscot paneling on south & north interior walls
  B.box('wood', x1 - x0 - .55, .82, .04, cx, inY, z1 - .255, { color: PALETTE.woodD });
  B.box('wood', x1 - x0 - .55, .05, .07, cx, inY + .82, z1 - .265, { color: PALETTE.woodM });
  B.box('wood', .2, .2, z1 - z0 - .4, cx, 3.1, cz, { color: 4858908 });
  buildPalaceLantern(B, root, cx, 3.1, -1.8, .98);
  buildPalaceLantern(B, root, cx, 3.1, 1.4, .98);

  buildStove(B, frameAt(cx + .2, inY, z0 + .8, 0), 2.2);
  ctx.steam.push([cx + .75, inY + 1.4, z0 + .8, 1.3]);
  // Hanging carved blog plaques above the brick hearth
  B.box('wood', 1.02, .32, .04, cx - .55, inY + 2.02, z0 + .26, { color: PALETTE.woodD });
  sign(tex('blogPlaqueTex', 'MCP进阶', 'AI', '#ffd07a'), .96, .28, cx - .55, inY + 2.18, z0 + .294, { lit: true, emissive: .55, side: THREE.FrontSide });
  B.box('wood', 1.02, .32, .04, cx + .72, inY + 2.02, z0 + .26, { color: PALETTE.woodD });
  sign(tex('blogPlaqueTex', 'SpringBoot原理', 'WEB', '#6be8ff'), .96, .28, cx + .72, inY + 2.18, z0 + .294, { lit: true, emissive: .55, side: THREE.FrontSide });

  // Illuminated West Study Blog Notes Board mounted cleanly on south interior wall + fine 2-tier rosewood bookshelf directly beneath!
  B.box('wood', 2.26, 1.62, .07, -10.52, inY + 1.05, z1 - .265, { color: 3678498 });
  neon('neonD', [-11.62, inY + 2.67, z1 - .305], [-9.42, inY + 2.67, z1 - .305], 'warm', .022);
  neon('neonC', [-11.62, inY + 1.05, z1 - .305], [-9.42, inY + 1.05, z1 - .305], 'cyan', .016);
  sign(tex('blogBoardTex', 'west'), 2.14, 1.52, -10.52, inY + 1.86, z1 - .306, { ry: Math.PI, lit: true, emissive: .62, side: THREE.FrontSide });
  buildShelf(B, frameAt(-10.52, inY, z1 - .48, Math.PI), 2.14, .96, .40, 2, 3, PALETTE.woodD, fillShelfSlot);

  // West wall curated gallery: Fine Rosewood Scholar Bookshelf + Apothecary Tea Chest topped with AI Winter Plum Painting!
  buildShelf(B, frameAt(x0 + .50, inY, -3.3, Math.PI / 2), 2.32, 2.34, .42, 4, 3, PALETTE.woodD, withInteractiveSlots(fillShelfSlot, [[2, 1]]));
  buildApothecaryCabinet(B, frameAt(x0 + .56, inY, 2.18, Math.PI / 2), 1.56, 1.04, .48);
  addFramedArt(ctx, tex('roomArtTex', 'west'), 1.04, 1.38, x0 + .32, inY + 1.98, 2.18, Math.PI / 2, .45);

  // Refined tea-tasting & dev-study center table (tucked stools so puppy can walk 360° freely!)
  const prep = frameAt(-10.22, inY, .3, 0);
  buildTable(B, prep, 1.24, 1.24, .8, 7028524);
  buildStool(B, prep, 0, 0, .74);
  buildStool(B, prep, -.74, 0, 0);
  buildTray(B, prep, .62, .44, .18, .8, -.16, 5911844);
  buildTeapot(B, prep, .05, .83, -.16, 1);
  buildTeacup(B, prep, .32, .83, -.06, 1);
  buildTeacup(B, prep, .36, .83, -.26, 1);
  buildVase(B, prep, -.45, .8, -.42, .72, PALETTE.celadon);
  buildTieredBox(B, prep, -.42, .8, -.05, .85);
  buildCenser(B, prep, .38, .8, .28, .82, PALETTE.celadon);
  for (let i = 0; i < 2; i++) buildPaperRoll(B, prep, .62, .038, .12, .8, .46 - i * .1);
  // Tabletop holo blog reader emitter pad
  prep.box(B, 'paint', .26, .035, .14, -.32, .8, .24, { ry: .45, color: 1843760 });
  holo(tex('blogHoloTex'), .54, .72, -10.54, inY + 1.24, .54, { ry: .45, gain: 1.25, glitch: .35, fill: .06 });

  // Crimson winter plum bonsai stand tucked neatly beside the south-east interior window
  buildBonsaiStand(B, root, -8.56, inY, 2.15, .94, true);

  buildKettle(B, root, -9.15, inY, 3.28, 1);
  ctx.steam.push([-9.15, inY + .72, 3.28, .7]);
  buildWaterVat(B, root, -11.88, inY, 3.3, .52, 5992314);
  neon('neonC', [x0 + .35, 3.22, z0 + .3], [x1 - .35, 3.22, z0 + .3], 'cyan', .035);

  // Exterior courtyard porch bench & potted plants (shifted cleanly clear of stone plinth!)
  buildBench(B, frameAt(x1 + .55, 0, 2.4, Math.PI / 2), 1.8);
  buildPottedPlant(B, root, x1 + .66, 0, -3.6, .95, 'bush');
  buildPottedPlant(B, root, x1 + .64, 0, 1.05, .82, 'flower', 14674158);
}
