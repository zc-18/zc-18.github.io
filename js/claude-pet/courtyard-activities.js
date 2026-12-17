import * as THREE from '../lib/pet/three.module.js';
import { RoundedBoxGeometry } from '../lib/pet/RoundedBoxGeometry.js';
import { buildGuardians } from './courtyard-guardians.js';
import {
  TAU, PALETTE, frameAt, lerpVal, buildSubGroup, buildTable
} from './courtyard-geom.js';

export function buildCourtyardActivities(ctx) {
  const { B, M, T, scene, neon } = ctx;
  const root = frameAt(0, 0, 0, 0);
  const hallY = .44;
  const hitProxies = [];
  const disposables = [];

  const proxyMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false
  });
  disposables.push(proxyMat);

  const addHitProxy = (x, y, z, rx, ry, rz, userData) => {
    const geo = new THREE.BoxGeometry(rx, ry, rz);
    const mesh = new THREE.Mesh(geo, proxyMat);
    mesh.position.set(x, y + ry / 2, z);
    mesh.userData = userData;
    mesh.layers.set(1);
    scene.add(mesh);
    hitProxies.push(mesh);
    disposables.push(geo);
    return mesh;
  };

  // 1. Sheltered Jade-Cyan Qi Charging Dock inside Main Hall East Bay [2.45, 0.44, -7.6]
  const dockPos = new THREE.Vector3(2.45, hallY, -7.6);
  B.cyl('stone', .68, .76, .045, dockPos.x, dockPos.y, dockPos.z, { seg: 24, color: 8686995, uv: 2 });
  B.cyl('paint', .54, .58, .025, dockPos.x, dockPos.y + .042, dockPos.z, { seg: 24, color: 1843760 });
  B.add('wood', new RoundedBoxGeometry(.68, .54, .18, 2, .045), {
    m: root.m(dockPos.x, dockPos.y + .31, dockPos.z - .62), color: PALETTE.woodD
  });
  B.torus('paint', .637, .013, dockPos.x, dockPos.y + .045, dockPos.z, { rx: Math.PI / 2, seg: 48, color: PALETTE.gold });
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12;
    B.box('paint', .044, .008, .06, dockPos.x + .499 * Math.sin(a), dockPos.y + .066, dockPos.z + .499 * Math.cos(a), { ry: a, color: PALETTE.gold });
  }
  B.box('neonC', .46, .05, .03, dockPos.x, dockPos.y + .42, dockPos.z - .52, { color: 3533055, mul: 2.5 });
  const dockRingGeo = new THREE.TorusGeometry(.44, .022, 10, 32);
  dockRingGeo.rotateX(Math.PI / 2);
  const dockRingMat = new THREE.MeshStandardMaterial({
    color: 0x35e8ff,
    emissive: 0x22d6ff,
    emissiveIntensity: 1.4,
    roughness: .25
  });
  const dockRing = new THREE.Mesh(dockRingGeo, dockRingMat);
  dockRing.position.set(dockPos.x, dockPos.y + .072, dockPos.z);
  dockRing.layers.set(1);
  scene.add(dockRing);
  disposables.push(dockRingGeo, dockRingMat);
  addHitProxy(dockPos.x, dockPos.y, dockPos.z, .92, .48, .92, {
    activityCommand: 'charge',
    activityTitle: '灵枢充能座'
  });

  // 2. Indoor Carved Rosewood Daybed + Custom AI Embroidered Cushion [-5.6, 0.44, -9.8]
  const bedX = -5.6, bedZ = -9.8, bedW = 1.62, bedD = 1.18;
  const bedF = frameAt(bedX, hallY, bedZ, 0);
  // Rosewood frame & low carved rails on back/left/right (front +Z kept completely open for jump!)
  bedF.box(B, 'wood', bedW, .14, bedD, 0, .06, 0, { color: PALETTE.woodD });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      bedF.box(B, 'wood', .11, .16, .11, sx * (bedW / 2 - .08), 0, sz * (bedD / 2 - .08), { color: PALETTE.woodD, mul: .82 });
    }
    bedF.box(B, 'wood', .07, .24, bedD - .1, sx * (bedW / 2 - .045), .20, 0, { color: PALETTE.woodD });
  }
  bedF.box(B, 'wood', bedW, .32, .07, 0, .20, -bedD / 2 + .045, { color: PALETTE.woodD });
  const gilt = { color: 0xc99457 };
  bedF.box(B, 'wood', 1.59, .044, .09, 0, .50, -.545, { color: PALETTE.woodM });
  bedF.box(B, 'paint', 1.55, .012, .016, 0, .44, -.505, gilt);
  bedF.box(B, 'paint', 1.54, .012, .016, 0, .14, .588, gilt);
  for (const s of [-1, 1]) {
    bedF.box(B, 'wood', .085, .035, 1.13, s * .765, .44, 0, { color: PALETTE.woodM });
    bedF.box(B, 'paint', .089, .008, 1.10, s * .765, .432, 0, gilt);
    for (const z of [-.535, .535]) {
      const x = s * .762, h = z > 0 ? .49 : .56;
      bedF.box(B, 'wood', .09, h, .09, x, 0, z, { color: PALETTE.woodM });
      bedF.cyl(B, 'paint', .041, .054, .022, x, h, z, gilt);
      bedF.sph(B, 'wood', .038, x, h + .038, z, { color: PALETTE.woodD, seg: 16 });
    }
    bedF.cyl(B, 'paint', .087, .087, .014, s * .438, .327, -.399, { ...gilt, rz: Math.PI / 2, seg: 32 });
    bedF.torus(B, 'paint', .089, .006, s * .393, .327, -.399, { ...gilt, ry: Math.PI / 2, seg: 32 });
  }
  // Leave a flat support plane at hallY + .24 under the puppy.
  B.add('cushion', new RoundedBoxGeometry(1.44, .112, 1.032, 3, .045), {
    m: bedF.m(0, .184, .018), color: 0xffffff
  });
  bedF.cyl(B, 'cushion', .089, .089, .87, 0, .327, -.399, { rz: Math.PI / 2, seg: 32, color: 0xf4e8d2 });
  bedF.cyl(B, 'paint', .006, .006, 1.36, 0, .20, .533, { ...gilt, rz: Math.PI / 2 });

  // 3. West Porch / Courtyard Antique-Cyber Guqin Gramophone Table [-6.45, 0, -2.65] (clear of West Kitchen steps!)
  const musX = -6.45, musZ = -2.65;
  buildTable(B, root, .92, .72, .56, PALETTE.woodD, musX, 0, musZ);
  B.box('wood', .65, .12, .48, musX, .56, musZ, { color: 4858908 });
  B.box('neonC', .34, .013, .012, musX, .62, musZ + .24, { color: 3533055, mul: 1.7 });
  for (const s of [-1, 1]) {
    B.cyl('paint', .034, .034, .035, musX + s * .24, .618, musZ + .246, { ...gilt, rx: Math.PI / 2, seg: 18 });
  }
  // Brass acoustic horn
  root.lathe(B, 'paint', [[.038, 0], [.027, .09], [.053, .18], [.10, .235], [.17, .28], [.23, .305], [.24, .318], [.235, .326], [.161, .293], [.088, .24], [.039, .18], [0,.10]], musX - .221, .68, musZ - .12, {
    seg: 32, rx: .68, color: PALETTE.gold
  });
  const vinylGroup = buildSubGroup(M, (b, f) => {
    f.cyl(b, 'paint', .17, .17, .016, 0, 0, 0, { seg: 40, color: 1514536 });
    for (const r of [.088,.107,.126,.145,.164]) {
      f.torus(b, 'paint', r, .0017, 0, .016, 0, { seg: 40, rseg: 4, rx: Math.PI / 2, color: 0x425163 });
    }
    f.cyl(b, 'neonB', .065, .065, .02, 0, .002, 0, { seg: 14, color: 16732096, mul: 2.2 });
    f.cyl(b, 'paint', .013, .013, .018, 0, .019, 0, gilt);
    f.box(b, 'paint', .012, .004, .032, 0, .022, .042, gilt);
  });
  vinylGroup.position.set(musX + .075, .68, musZ + .02);
  scene.add(vinylGroup);

  // 4. Animated Glowing Cyber-Koi inside Courtyard Stone Trough [1.9, 0.36, -4.45]
  const koiGroup = buildSubGroup(M, (b, f) => {
    f.sph(b, 'paint', .085, 0, 0, 0, { s: [.62, .52, 1.85], color: 0xff6438, seg: 10, rings: 7 });
    f.sph(b, 'paint', .048, 0, .012, .05, { s: [.7, .45, 1.1], color: 0xfff2dc, seg: 8, rings: 5 });
    for (const side of [-1, 1]) {
      f.sph(b, 'paint', .012, side * .035, .019, .092, { color: 0x112638 });
      f.sph(b, 'paint', .04, side * .062, 0, .015, { s: [.52, .16, 1.3], ry: -side * .7, color: 0xffb45d });
    }
  });
  const fin = buildSubGroup(M, (b, f) => {
    for (const side of [-1, 1]) {
      f.sph(b, 'paint', .044, side * .025, 0, -.044, { s: [.56, .18, 1.45], ry: -side * .52, color: 0xff9d4d });
    }
  });
  fin.position.z = -.12;
  koiGroup.add(fin);
  koiGroup.position.set(1.9, .36, -4.45);
  scene.add(koiGroup);

  // 5. Glowing Lotus Blossom in Celadon Rain Vat [-5.5, 1.05, -4.45]
  const lotusGroup = buildSubGroup(M, (b, f) => {
    f.cyl(b, 'paint', .16, .14, .018, 0, 0, 0, { seg: 12, color: 4160069 });
    for (let i = 0; i < 16; i++) {
      const inner = i >= 9;
      const a = inner ? (i - 8.5) * TAU / 7 : i * TAU / 9;
      const r = inner ? .044 : .079;
      f.sph(b, 'paint', .056, Math.sin(a) * r, inner ? .08 : .053, Math.cos(a) * r, {
        s: [.55, .29, 1.2], ry: a, rx: inner ? -.96 : -.42, color: inner ? 0xffa7c6 : 0xffdaed, seg: 12, rings: 8
      });
    }
    f.sph(b, 'neonD', .032, 0, .09, 0, { color: 0xffe082, mul: 1.6, seg: 12, rings: 8 });
  });
  lotusGroup.position.set(-5.5, 1.055, -4.45);
  scene.add(lotusGroup);

  // 6. Floating Rill Wish-Lanterns [3.35, 0.03, 2.7..3.5]
  const rillLanterns = [-.38, 0, .38].map((dz, idx) => {
    const g = buildSubGroup(M, (b, f) => {
      f.cyl(b, 'wood', .11, .09, .022, 0, 0, 0, { seg: 8, color: PALETTE.woodD });
      f.cyl(b, 'paper', .075, .068, .12, 0, .022, 0, { seg: 8, color: 0xffd79a });
      f.cyl(b, 'wood', .083, .078, .012, 0, .142, 0, { seg: 8, color: PALETTE.woodM });
      for (let i = 0; i < 8; i++) {
        const a = TAU * i / 8;
        f.cyl(b, 'wood', .004, .004, .12, .072 * Math.sin(a), .022, .072 * Math.cos(a), { seg: 5, color: PALETTE.woodM });
      }
      f.torus(b, 'neonD', .072, .01, 0, .08, 0, { rx: Math.PI / 2, seg: 10, rseg: 4, color: 0xffa84c, mul: 2.2 });
    });
    g.position.set(3.35, .012, 3.05 + dz);
    scene.add(g);
    return { g, baseZ: 3.05 + dz, ph: idx * 2.1 };
  });

  // 7. Interactive Floating Wish-Light Orbs (clickable like bubbles in old room, hidden until 'lanterns' or wish!)
  const orbGeo = new THREE.SphereGeometry(.13, 14, 10);
  const orbMat = new THREE.MeshBasicMaterial({
    color: 0xffdf8e,
    transparent: true,
    opacity: .88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false
  });
  disposables.push(orbGeo, orbMat);
  const orbBases = [
    [1.45, .85, 2.55], [1.85, 1.15, 3.25], [1.15, 1.02, 3.55],
    [2.15, .95, 2.85], [1.55, 1.32, 2.95]
  ];
  const orbs = orbBases.map((bp, idx) => {
    const mesh = new THREE.Mesh(orbGeo, orbMat);
    mesh.position.set(bp[0], bp[1], bp[2]);
    mesh.visible = false;
    mesh.layers.set(1);
    mesh.userData = { bubbleIndex: idx, activityTitle: '点亮祈愿流萤' };
    const haloMat = new THREE.SpriteMaterial({
      map: T.glow,
      color: idx % 2 ? 0x6ceeff : 0xffbe64,
      transparent: true,
      opacity: .65,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.setScalar(.62);
    halo.layers.set(1);
    mesh.add(halo);
    disposables.push(haloMat);
    scene.add(mesh);
    hitProxies.push(mesh);
    return { mesh, base: new THREE.Vector3(...bp), ph: idx * 1.37 };
  });

  // 8. Three Collectible Star-Lantern Treasure Tokens for '庭院寻星'
  const tokenGeo = new THREE.OctahedronGeometry(.17, 0);
  const tokenMat = new THREE.MeshStandardMaterial({
    color: 0xffe484,
    emissive: 0xffae38,
    emissiveIntensity: 1.8,
    roughness: .2,
    metalness: .3
  });
  disposables.push(tokenGeo, tokenMat);
  const tokens = [0, 1, 2].map(idx => {
    const mesh = new THREE.Mesh(tokenGeo, tokenMat);
    mesh.visible = false;
    mesh.layers.set(1);
    const haloMat = new THREE.SpriteMaterial({
      map: T.glow,
      color: 0xffcb5c,
      transparent: true,
      opacity: .75,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.setScalar(.85);
    halo.layers.set(1);
    mesh.add(halo);
    disposables.push(haloMat);
    scene.add(mesh);
    return { mesh, baseY: .32, ph: idx * 2.09 };
  });

  const guardians = buildGuardians(ctx);
  const items = [
    {
      id: 'tea',
      title: '正厅品茗',
      zone: '听雨正厅蒲团',
      action: 'sitSip',
      duration: 5.6,
      energy: 15,
      indoor: 'hall',
      target: new THREE.Vector3(-1.75, hallY + .52, -9.3),
      preferred: new THREE.Vector3(-1.75, .613, -8.42),
      cameraOffset: new THREE.Vector3(1.85, 1.25, 2.55),
      proxy: [-1.75, hallY, -9.3, 1.65, .58, .95]
    },
    {
      id: 'scroll',
      title: '夜雨画轴',
      zone: '听雨正厅',
      action: 'admire',
      duration: 5.0,
      indoor: 'hall',
      target: new THREE.Vector3(-1.75, hallY + 1.85, -12.7),
      preferred: new THREE.Vector3(-3.2, hallY, -11.15),
      cameraOffset: new THREE.Vector3(-1.55, 1.2, 2.55),
      proxy: [-1.75, hallY + 1.32, -12.66, 1.25, 1.95, .24]
    },
    {
      id: 'bed',
      title: '刺绣软榻',
      zone: '正厅暖阁',
      action: 'sleep',
      duration: 8.0,
      indoor: 'hall',
      landing: new THREE.Vector3(bedX, .68, bedZ + .085),
      target: new THREE.Vector3(bedX, .68, bedZ - .4),
      preferred: new THREE.Vector3(bedX, hallY, -8.52),
      cameraOffset: new THREE.Vector3(1.42, 1.11, 2.42),
      proxy: [bedX, hallY, bedZ, 1.48, .56, 1.05]
    },
    {
      id: 'study',
      title: '墨香书斋',
      zone: '正厅西斋',
      action: 'studyRead',
      duration: 5.4,
      indoor: 'hall',
      target: new THREE.Vector3(-10.3, hallY + .8, -8.32),
      preferred: new THREE.Vector3(-10.3, hallY, -6.78),
      perch: {
        landing: new THREE.Vector3(-10.3, .89, -7.42),
        face: new THREE.Vector3(-10.3, 1.22, -8.32),
        toast: '小狗跳上雕花书凳，认真端详案头墨卷'
      },
      cameraOffset: new THREE.Vector3(2.65, 1.22, .70),
      proxy: [-10.3, hallY, -8.32, 1.85, .95, .76]
    },
    {
      id: 'vat',
      title: '荷缸听雨',
      zone: '中庭西隅',
      action: 'peekRim',
      duration: 4.8,
      target: new THREE.Vector3(-5.5, .95, -4.45),
      preferred: new THREE.Vector3(-5.5, 0, -2.95),
      cameraOffset: new THREE.Vector3(2.4, 1.85, 3.1),
      proxy: [-5.5, 0, -4.45, .95, 1.12, .95]
    },
    {
      id: 'koi',
      title: '石槽逗鲤',
      zone: '中庭东隅',
      action: 'pawSplash',
      duration: 5.2,
      target: new THREE.Vector3(1.9, .45, -4.45),
      preferred: new THREE.Vector3(1.9, 0, -3.58),
      cameraOffset: new THREE.Vector3(-1.86, 3.45, 1.92),
      proxy: [1.9, 0, -4.45, 1.55, .56, .65]
    },
    {
      id: 'music',
      title: '琴匣听曲',
      zone: '西厢廊下',
      action: 'grooveDance',
      duration: 6.0,
      unlockAudio: true,
      target: new THREE.Vector3(musX, .72, musZ),
      preferred: new THREE.Vector3(-5.1, 0, -2.65),
      cameraOffset: new THREE.Vector3(2.6, 1.85, 2.8),
      proxy: [musX, 0, musZ, .82, .92, .62]
    },
    {
      id: 'bar',
      title: '赛博茶寮',
      zone: '东厢茶寮内',
      action: 'pawSwipe',
      duration: 5.4,
      energy: 18,
      indoor: 'east',
      target: new THREE.Vector3(7.3, 1.32, -.62),
      preferred: new THREE.Vector3(5.48, .34, -.62),
      perch: {
        landing: new THREE.Vector3(6.08, .79, -.62),
        face: new THREE.Vector3(7.3, 1.32, -.62),
        toast: '小狗跃上茶吧木凳，伸爪逗弄悬浮全息茶壶'
      },
      cameraOffset: new THREE.Vector3(-.35, 1.02, 2.15),
      proxy: [7.3, .34 + .25, -.68, 1.15, 1.15, 1.65]
    },
    {
      id: 'kitchen',
      title: '暖炉焙茶',
      zone: '西厢茶厨内',
      action: 'warmCozy',
      duration: 5.2,
      energy: 16,
      indoor: 'west',
      target: new THREE.Vector3(-10.3, 1.15, -4.3),
      preferred: new THREE.Vector3(-9.25, .34, -2.35),
      cameraOffset: new THREE.Vector3(.48, .98, 1.85),
      proxy: [-10.3, .34, -4.3, 1.65, 1.25, .85]
    },
    {
      id: 'puddle',
      title: '青石踩水',
      zone: '庭中水洼',
      action: 'splashJump',
      duration: 4.8,
      target: new THREE.Vector3(-1.75, .02, -2.55),
      preferred: new THREE.Vector3(-1.75, 0, -1.95),
      cameraOffset: new THREE.Vector3(2.15, 1.65, 3.05),
      proxy: [-1.75, 0, -2.55, 1.05, .12, .95]
    },
    {
      id: 'umbrella',
      title: '红伞避雨',
      zone: '庭中青石',
      action: 'shakeOff',
      duration: 4.6,
      target: new THREE.Vector3(2.2, .95, 2.6),
      preferred: new THREE.Vector3(.92, 0, 2.35),
      cameraOffset: new THREE.Vector3(-2.7, 1.9, 2.9),
      proxy: [2.2, 0, 2.6, .95, 1.85, .95]
    },
    {
      id: 'lanterns',
      title: '曲水河灯',
      zone: '东侧曲水',
      action: 'wish',
      duration: 5.6,
      spawnOrbs: true,
      target: new THREE.Vector3(3.35, .25, 3.05),
      preferred: new THREE.Vector3(1.85, 0, 3.35),
      cameraOffset: new THREE.Vector3(-2.8, 1.85, 2.8),
      proxy: [3.35, 0, 3.05, .58, .35, 1.05]
    },
    {
      id: 'gate',
      title: '轩门迎客',
      zone: '听雨轩门',
      action: 'bowGreet',
      duration: 5.0,
      target: new THREE.Vector3(-1.75, 1.35, 6.5),
      preferred: new THREE.Vector3(-1.75, 0, 8.55),
      cameraOffset: new THREE.Vector3(2.9, 2.2, 4.1),
      proxy: [-1.75, 3.15, 6.75, 2.15, .95, .45]
    },
    {
      id: 'stall',
      title: '夜市茶摊',
      zone: '南街灯市',
      action: 'sitSniff',
      duration: 5.2,
      energy: 14,
      target: new THREE.Vector3(-8.0, .95, 8.3),
      preferred: new THREE.Vector3(-7.8, 0, 10.15),
      perch: {
        landing: new THREE.Vector3(-7.8, .45, 9.45),
        face: new THREE.Vector3(-8.0, .95, 8.3),
        toast: '小狗跳上茶摊木凳，探头闻着桂花茶香'
      },
      cameraOffset: new THREE.Vector3(2.8, 2.0, 3.5),
      proxy: [-8.0, 0, 8.3, 1.95, 1.35, .95]
    },
    {
      id: 'holo',
      title: '全息门廊',
      zone: '东巷街角',
      action: 'scanHolo',
      duration: 5.2,
      target: new THREE.Vector3(10.68, 1.25, 7.86),
      preferred: new THREE.Vector3(11.95, 0, 9.65),
      cameraOffset: new THREE.Vector3(-2.6, 1.9, 3.4),
      proxy: [10.68, 0, 7.86, 1.12, 2.0, .55]
    },
    {
      id: 'alley',
      title: '深巷茶廊',
      zone: '东巷深处',
      action: 'typeCode',
      duration: 5.4,
      energy: 14,
      target: new THREE.Vector3(13.35, 1.28, -2.2),
      preferred: new THREE.Vector3(12.25, 0, -2.2),
      cameraOffset: new THREE.Vector3(-2.2, 1.6, 2.8),
      proxy: [13.45, 0, -2.2, .65, 2.25, 1.28]
    },
    {
      id: 'sanctuary',
      title: '友链星渊',
      zone: '虫洞秘境内',
      action: 'admire',
      duration: 5.2,
      target: new THREE.Vector3(7.0, 1.38, -9.1),
      preferred: new THREE.Vector3(7.0, 0, -10.85),
      cameraOffset: new THREE.Vector3(2.2, 2.1, -3.4),
      proxy: [7.0, 0, -10.85, .2, .2, .2]
    }
  ];

  for (const item of items) {
    if (item.id === 'sanctuary') continue; // Secret Sanctuary has bespoke proxies on armillary/friends/tree/gachapon!
    const [px, py, pz, rx, ry, rz] = item.proxy;
    item.mesh = addHitProxy(px, py, pz, rx, ry, rz, {
      activityId: item.id,
      activityTitle: item.title
    });
  }
  for (const guardian of guardians) {
    items.push(guardian);
    hitProxies.push(...guardian.meshes);
  }
  if (ctx.doorHitMeshes?.length) hitProxies.push(...ctx.doorHitMeshes);
  if (ctx.secret?.hitProxies?.length) hitProxies.push(...ctx.secret.hitProxies);

  let activeId = null, startedAt = 0, lastTime = 0;
  let swim = 0, nextWake = 0;
  let orbsUntil = 0;
  let musicPlaying = false;

  const activities = {
    items,
    tokens: tokens.map(t => t.mesh),
    orbs: orbs.map(o => o.mesh),
    hitProxies,
    dockPos,
    dockApproach: new THREE.Vector3(1.52, hallY, -7.6),
    dockTarget: new THREE.Vector3(dockPos.x, hallY, dockPos.z),
    dockRing,
    koi: koiGroup,

    start(id, time) {
      activeId = id;
      startedAt = time;
      if (id === 'lanterns') {
        orbsUntil = time + 18;
        for (const o of orbs) o.mesh.visible = true;
      }
    },

    stop() {
      guardians.find(g => g.id === activeId)?.respond(0, true);
      activeId = null;
    },

    spawnOrbs(time) {
      orbsUntil = time + 18;
      for (const o of orbs) o.mesh.visible = true;
    },

    popOrb(idx, time, fx) {
      const o = orbs[idx];
      if (!o || !o.mesh.visible) return false;
      o.mesh.visible = false;
      if (fx) fx.spawnSplash(o.mesh.position.x, 0, o.mesh.position.z, 1.25, time);
      return true;
    },

    placeTokens(nodes) {
      const picks = [
        nodes.find(n => Math.hypot(n.point.x - (-2.2), n.point.z - (.8)) < 1.2) || nodes[0],
        nodes.find(n => Math.hypot(n.point.x - (-4.2), n.point.z - 9.8) < 1.5) || nodes[Math.floor(nodes.length / 2)],
        nodes.find(n => Math.hypot(n.point.x - 11.8, n.point.z - (-2.5)) < 1.8) || nodes[nodes.length - 1]
      ];
      tokens.forEach((tk, i) => {
        const pt = picks[i]?.point || new THREE.Vector3(0, 0, 0);
        tk.mesh.position.set(pt.x, pt.y + .34, pt.z);
        tk.baseY = pt.y + .34;
        tk.mesh.visible = true;
      });
    },

    setMusic(playing) {
      musicPlaying = playing;
    },

    clear() {
      this.stop();
      orbsUntil = 0;
      for (const o of orbs) o.mesh.visible = false;
      for (const tk of tokens) tk.mesh.visible = false;
    },

    update(time, reduced, _mouthPos, fx) {
      const sw = reduced ? 0 : 1;
      const dt = Math.min(.1, Math.max(0, time - lastTime)) * sw;
      lastTime = time;
      const age = time - startedAt;
      if (musicPlaying) vinylGroup.rotation.y += dt * 2.7;

      // Cyber-koi figure-8 swim inside stone trough [1.9, 0.36, -4.45]
      // Integrate the phase to avoid teleporting when a paw startles the fish.
      const watching = activeId === 'koi';
      const dart = watching && age >= 2 ? Math.exp(-(age - 2) * 1.7) : 0;
      swim += dt * ((watching && age < 2 ? .68 : 1.05) + dart * 4.2);
      const kt = swim;
      const kx = 1.9 + Math.sin(kt) * .52;
      const kz = -4.45 + Math.sin(kt * 2) * .092;
      const dx = Math.cos(kt) * .52;
      const dz = Math.cos(kt * 2) * .184;
      fin.rotation.y = sw * Math.sin(kt * 9) * .36;
      koiGroup.position.set(kx, .355 + Math.sin(time * 3.2) * .01 * sw, kz);
      koiGroup.rotation.z = sw * dart * Math.sin(kt * 4) * .28;
      if (!reduced) koiGroup.rotation.y = Math.atan2(dx, dz);
      if (watching && age >= 2 && fx && !reduced && time >= nextWake) {
        nextWake = time + .48 - dart * .36;
        const w = ctx.waters?.find(it => it.hw);
        if (w) {
          const drips = w.mat.uniforms.uDrips.value;
          drips[w.slot].set(kx, kz, time, 1.2);
          w.slot = (w.slot + 1) % drips.length;
        }
      }

      // Lotus gentle bob
      const dip = activeId === 'vat' && age > 2.55 ? age - 2.55 : 0;
      lotusGroup.rotation.z = sw * Math.sin(dip * 11) * Math.exp(-dip * 2) * .31;
      lotusGroup.position.y = 1.055 + sw * Math.sin(time * 1.8) * .008;
      lotusGroup.rotation.y = sw * Math.sin(time * .5) * .12;

      // Floating rill wish-lanterns
      for (const rl of rillLanterns) {
        rl.g.position.z = rl.baseZ + sw * Math.sin(time * .8 + rl.ph) * .08;
        rl.g.rotation.y = sw * Math.sin(time * .6 + rl.ph) * .22;
      }

      // Floating wish orbs
      if (orbsUntil && time > orbsUntil) {
        orbsUntil = 0;
        for (const o of orbs) o.mesh.visible = false;
      } else if (orbsUntil) {
        for (const o of orbs) {
          if (!o.mesh.visible) continue;
          o.mesh.position.set(
            o.base.x + sw * Math.sin(time * 1.1 + o.ph) * .26,
            o.base.y + sw * Math.sin(time * 1.7 + o.ph) * .16,
            o.base.z + sw * Math.cos(time * .95 + o.ph) * .26
          );
        }
      }

      // Spinning star tokens
      for (const tk of tokens) {
        if (!tk.mesh.visible) continue;
        tk.mesh.rotation.y = sw * time * 2.2 + tk.ph;
        tk.mesh.position.y = tk.baseY + sw * Math.sin(time * 2.8 + tk.ph) * .06;
      }
    },

    dispose() {
      for (const d of disposables) d.dispose();
      for (const grp of [vinylGroup, koiGroup, lotusGroup, ...rillLanterns.map(r => r.g)]) {
        grp.traverse(c => { if (c.isMesh) c.geometry.dispose(); });
      }
    }
  };

  return activities;
}
