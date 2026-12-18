/**
 * claude-pages-categories.js — 分类页「浮光书阁 · Series Pavilion」
 * 天空浮岛琉璃建筑群：水镜光池 + 悬浮倒锥水晶岛 + 放射光脉 + 内部书页光塔 + 选中极光束 + 飘浮书笺。
 */
import * as THREE from '/js/lib/pet/three.module.js';
import { RoundedBoxGeometry } from '/js/lib/pet/RoundedBoxGeometry.js';
import {
  PALETTE, hexToCss,
  createPlatinumMaterial, createCrystalShellMaterial, createGlowSprite,
  createMobileRail, createStardust,
  layoutProjectedLabels, pulseElement, createStageRuntime, attachPicker,
} from './claude-pages-runtime.js';

const TAU = Math.PI * 2;

/** 自定义 GLSL 水镜光池：柔边羽化、清透同心水纹与天蓝焦散光晕 */
function createWaterMirrorHalo(clock) {
  const geo = new THREE.CircleGeometry(6.0, 72);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: clock },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        float r = length(vUv);
        if (r > 1.0) discard;
        float a = atan(vUv.y, vUv.x);
        float fade = smoothstep(1.0, 0.22, r);
        float core = exp(-r * r * 2.6);
        float ring1 = exp(-pow((r - 0.72) * 26.0, 2.0)) * 0.56;
        float ring2 = exp(-pow((r - 0.44) * 32.0, 2.0)) * 0.36;
        float ring3 = exp(-pow((r - 0.88) * 30.0, 2.0)) * 0.30;
        // 细腻的水镜花瓣焦散光纹
        float caustic = (0.5 + 0.5 * sin(a * 8.0 + uTime * 0.35 + r * 8.0)) * smoothstep(0.9, 0.25, r) * 0.14;
        float ripple = (0.5 + 0.5 * sin(r * 24.0 - uTime * 1.2)) * smoothstep(0.92, 0.3, r) * 0.10;
        vec3 base = mix(vec3(0.16, 0.58, 0.94), vec3(0.56, 0.85, 1.0), core);
        vec3 col = base + vec3(0.24, 0.38, 0.52) * (ring1 + ring2 + ring3);
        float alpha = (core * 0.36 + ring1 * 0.48 + ring2 * 0.32 + ring3 * 0.28 + caustic + ripple) * fade;
        gl_FragColor = vec4(col, alpha);
      }`,
  });
  return new THREE.Mesh(geo, mat);
}

/** 选中书塔向上升起的柔和晴空极光束（Cylinder 羽化着色器） */
function createSkyBeam(clock) {
  const geo = new THREE.CylinderGeometry(0.46, 0.34, 3.6, 32, 1, true);
  geo.translate(0, 1.8, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(0x359ff5) },
      uTime: clock,
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      uniform vec3 uColor;
      uniform float uTime;
      void main() {
        float h = vUv.y;
        float fadeY = smoothstep(0.0, 0.14, h) * pow(1.0 - h, 1.8);
        float ndv = abs(dot(normalize(vN), normalize(vV)));
        float edge = pow(ndv, 1.35);
        float streak = 0.72 + 0.28 * sin(vUv.x * 18.8495 - uTime * 1.4 + h * 4.0);
        vec3 col = mix(uColor, vec3(0.88, 0.97, 1.0), 0.45 + 0.3 * h);
        gl_FragColor = vec4(col, fadeY * edge * streak * 0.34);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 5;
  return { mesh, mat };
}

/** 建筑琉璃柱外壳着色器 */
function createTowerGlassMaterial(hex) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: new THREE.Color(hex) },
      uActive: { value: 0 },
    },
    vertexShader: `
      varying vec3 vN;
      varying vec3 vV;
      varying float vH;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        vH = uv.y;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vN;
      varying vec3 vV;
      varying float vH;
      uniform vec3 uColor;
      uniform float uActive;
      void main() {
        vec3 n = normalize(vN);
        vec3 v = normalize(vV);
        float ndv = abs(dot(n, v));
        float fresnel = pow(1.0 - ndv, 2.0);
        float topLight = max(0.0, dot(n, normalize(vec3(-0.42, 0.85, 0.32))));
        float spec = pow(max(0.0, dot(reflect(-normalize(vec3(-0.5, 0.8, 0.4)), n), v)), 22.0);

        vec3 deep = uColor * vec3(0.42, 0.54, 0.84);
        vec3 top  = mix(uColor, vec3(0.86, 0.97, 1.0), 0.52);
        vec3 col  = mix(deep, top, smoothstep(0.0, 1.0, vH));

        col = mix(col, uColor * 0.42, fresnel * 0.40);
        col += vec3(0.84, 0.96, 1.0) * (topLight * 0.24 + spec * 0.68);
        col += mix(uColor, vec3(0.92, 0.98, 1.0), 0.45) * fresnel * (0.50 + 0.40 * uActive);
        col += uColor * 0.22 * uActive;

        float alpha = clamp(0.30 + fresnel * 0.52 + spec * 0.36 + 0.16 * uActive, 0.0, 0.92);
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }`,
  });
}

/** 单座塔底的柔光着地晕与激活扩散环 */
function createBaseHaloMaterial(hex) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: new THREE.Color(hex) },
      uActive: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform vec3 uColor;
      uniform float uActive;
      uniform float uTime;
      void main() {
        float r = length(vUv);
        if (r > 1.0) discard;
        float shadow = exp(-r * r * 4.6) * (0.34 + 0.34 * uActive);
        float pulse = fract(uTime * 0.55);
        float wave = exp(-pow((r - (0.34 + pulse * 0.58)) * 18.0, 2.0)) * (1.0 - pulse) * uActive * 0.78;
        float rim = exp(-pow((r - 0.66) * 18.0, 2.0)) * (0.26 + 0.68 * uActive);
        vec3 col = mix(uColor, vec3(0.84, 0.96, 1.0), 0.28 * rim + 0.35 * wave);
        gl_FragColor = vec4(col, min(1.0, shadow + rim + wave));
      }`,
  });
}

function buildCategoriesScene(stage) {
  const folds = Array.from(document.querySelectorAll('.claude-cat-accordion .claude-fold'));
  if (!folds.length) return null;

  const items = folds.map((fold, i) => {
    const name = fold.querySelector('.claude-fold-name')?.textContent?.trim() || `系列 ${i + 1}`;
    const countText = fold.querySelector('.claude-fold-count')?.textContent?.trim() || '';
    const count = parseInt(countText, 10) || fold.querySelectorAll('.claude-fold-item').length || 1;
    const firstPost = fold.querySelector('.claude-fold-link')?.textContent?.trim() || '';
    return {
      index: i,
      name,
      count,
      firstPost,
      fold,
      color: PALETTE[i % PALETTE.length],
    };
  });

  const runtime = createStageRuntime(stage, {
    cameraPos: [0.35, 3.85, 9.2],
    target: [0, 0.88, 0],
    fov: 35,
    minPolarAngle: 0.36,
    maxPolarAngle: Math.PI * 0.47,
    autoRotateSpeed: 0.36,
    autoRotateArc: 0.42,
  });
  if (!runtime) return null;

  const { scene, camera, labelsWrap } = runtime;
  const clock = { value: 0 };
  const root = new THREE.Group();
  root.position.y = -0.10;
  scene.add(root);

  // 1) 水镜光池 + 天空浮岛倒锥底座 + 双层冰蓝玉石浮台
  const waterHalo = createWaterMirrorHalo(clock);
  waterHalo.position.y = -0.22;
  root.add(waterHalo);

  const platinumMat = createPlatinumMaterial(0x9ecbf0);
  const platinumAccentMat = createPlatinumMaterial(0x69b6f0, { roughness: 0.14, metalness: 0.88 });

  // 倒锥水晶浮岛底锥（赋予天空之城悬浮建筑感）
  const islandCone = new THREE.Mesh(
    new THREE.ConeGeometry(3.45, 0.72, 24),
    new THREE.MeshPhysicalMaterial({
      color: 0xaad6fb,
      roughness: 0.25,
      metalness: 0.14,
      transparent: true,
      opacity: 0.46,
      envMapIntensity: 1.4,
    }),
  );
  islandCone.rotation.x = Math.PI;
  islandCone.position.y = -0.56;
  root.add(islandCone);

  const plinthLower = new THREE.Mesh(
    new THREE.CylinderGeometry(3.75, 3.92, 0.14, 80),
    new THREE.MeshPhysicalMaterial({
      color: 0xd0e9fc,
      roughness: 0.20,
      metalness: 0.10,
      clearcoat: 0.9,
      clearcoatRoughness: 0.10,
      envMapIntensity: 1.4,
    }),
  );
  plinthLower.position.y = -0.12;
  root.add(plinthLower);

  const plinthUpper = new THREE.Mesh(
    new THREE.CylinderGeometry(3.34, 3.44, 0.08, 80),
    new THREE.MeshPhysicalMaterial({
      color: 0xe6f4ff,
      roughness: 0.14,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.45,
    }),
  );
  plinthUpper.position.y = -0.01;
  root.add(plinthUpper);

  const outerRim = new THREE.Mesh(new THREE.TorusGeometry(3.78, 0.022, 12, 112), platinumMat);
  outerRim.rotation.x = Math.PI / 2;
  outerRim.position.y = -0.05;
  root.add(outerRim);

  const innerRim = new THREE.Mesh(new THREE.TorusGeometry(3.36, 0.015, 12, 96), platinumAccentMat);
  innerRim.rotation.x = Math.PI / 2;
  innerRim.position.y = 0.032;
  root.add(innerRim);

  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(1.16, 1.22, 72),
    new THREE.MeshBasicMaterial({
      color: 0x3ea3f0,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = 0.035;
  root.add(glowRing);

  // 外围倾斜晴空天际细光环，丰满两侧构图空间
  const skyArcGroup = new THREE.Group();
  skyArcGroup.position.y = 1.1;
  skyArcGroup.rotation.set(0.18, 0.25, -0.08);
  const skyArc = new THREE.Mesh(
    new THREE.TorusGeometry(4.45, 0.012, 10, 128),
    new THREE.MeshBasicMaterial({ color: 0x7bc8fa, transparent: true, opacity: 0.36 }),
  );
  skyArc.rotation.x = Math.PI / 2;
  skyArcGroup.add(skyArc);
  root.add(skyArcGroup);

  // 6 枚绕浮岛外缘缓缓漂浮的微缩琉璃碎晶石
  const shardGeo = new THREE.OctahedronGeometry(0.16, 0);
  const shardMat = createCrystalShellMaterial(0x4cb5f7, { opacity: 0.62, iridescence: 0.85, emissiveIntensity: 0.16 });
  const shards = [];
  for (let s = 0; s < 6; s++) {
    const m = new THREE.Mesh(shardGeo, shardMat);
    const a = (s / 6) * TAU + 0.4;
    const rad = 4.2 + (s % 2) * 0.48;
    const baseY = 0.25 + (s % 3) * 0.55;
    m.scale.set(0.85, 1.35 + (s % 2) * 0.35, 0.85);
    m.position.set(Math.cos(a) * rad, baseY, Math.sin(a) * rad * 0.82);
    root.add(m);
    shards.push({ mesh: m, a, rad, baseY, speed: 0.12 + (s % 3) * 0.04 });
  }

  // 2) 中央低悬浮湛蓝双晶核 + 柔光精灵
  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(0, 0.80, 0.42);
  root.add(beaconGroup);

  const beaconGlow = createGlowSprite(runtime, 0x4db5fa, 1.85, 0.48);
  beaconGroup.add(beaconGlow);

  const beaconInner = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.30, 0),
    new THREE.MeshPhysicalMaterial({
      color: 0x1e8ae8,
      emissive: 0x1c7ed6,
      emissiveIntensity: 0.45,
      roughness: 0.10,
      metalness: 0.18,
      clearcoat: 1.0,
      envMapIntensity: 1.6,
    }),
  );
  beaconGroup.add(beaconInner);

  const beaconShell = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.45, 0),
    createCrystalShellMaterial(0x3ba8f5, { opacity: 0.42, iridescence: 0.92, emissiveIntensity: 0.12 }),
  );
  beaconGroup.add(beaconShell);

  const beaconRingA = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.016, 10, 84), platinumAccentMat);
  beaconRingA.rotation.set(1.12, 0.35, 0);
  beaconGroup.add(beaconRingA);

  const beaconRingB = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.011, 10, 72), platinumMat);
  beaconRingB.rotation.set(-0.85, 0.7, 0.3);
  beaconGroup.add(beaconRingB);

  // 选中书塔专属极光束
  const skyBeam = createSkyBeam(clock);
  root.add(skyBeam.mesh);

  // 3) 现代琉璃书塔建筑群 + 放射状台面光脉
  const maxCount = Math.max(...items.map((it) => it.count), 1);
  const total = items.length;
  const pickables = [];
  const towers = [];

  const basePlateGeo = new RoundedBoxGeometry(0.66, 0.06, 0.66, 3, 0.02);
  const crownGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.50, 0.045, 0.50));
  const gemTipGeo = new THREE.OctahedronGeometry(0.085, 0);
  const haloPlaneGeo = new THREE.PlaneGeometry(1.42, 1.42);
  haloPlaneGeo.rotateX(-Math.PI / 2);

  const pageGeo = new RoundedBoxGeometry(0.36, 0.050, 0.36, 2, 0.016);
  const totalPages = items.reduce((sum, it) => {
    const ratio = Math.sqrt(it.count / maxCount);
    return sum + Math.max(2, Math.min(11, Math.round(2 + ratio * 9)));
  }, 0);

  const pageMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.14,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.5,
  });
  const pagesInst = new THREE.InstancedMesh(pageGeo, pageMat, totalPages);
  pagesInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(pagesInst);

  let pageCursor = 0;
  const dummy = new THREE.Object3D();
  const lightSky = new THREE.Color(0xdcf2ff);
  const tmpCol = new THREE.Color();

  items.forEach((item, i) => {
    const ratio = Math.sqrt(item.count / maxCount);
    const height = 0.92 + ratio * 1.98;
    const width = 0.48 + ratio * 0.12;

    let x = 0;
    let z = -1.65;
    if (i > 0) {
      const rank = Math.ceil(i / 2);
      const side = i % 2 === 1 ? -1 : 1;
      const halfPairs = Math.max(1, Math.ceil((total - 1) / 2));
      const frac = rank / halfPairs;
      const angle = side * (0.28 + frac * 1.24);
      const radius = 1.95 + frac * 0.72 + (rank % 2 === 0 ? 0.18 : -0.14);
      x = Math.sin(angle) * radius;
      z = -Math.cos(angle) * radius * 0.84 + 0.18;
    }

    // 中央晶核连向书塔的台面光脉廊线
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 0.042, 0.42),
      new THREE.Vector3(x * 0.48, 0.042, (z + 0.42) * 0.52),
      new THREE.Vector3(x, 0.042, z),
    );
    const linkMat = new THREE.LineBasicMaterial({
      color: item.color,
      transparent: true,
      opacity: 0.24,
    });
    const linkLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(18)), linkMat);
    root.add(linkLine);

    const group = new THREE.Group();
    group.position.set(x, 0.03, z);
    root.add(group);

    const haloMat = createBaseHaloMaterial(item.color);
    const haloMesh = new THREE.Mesh(haloPlaneGeo, haloMat);
    haloMesh.position.y = 0.008;
    group.add(haloMesh);

    const plate = new THREE.Mesh(basePlateGeo, platinumMat);
    plate.scale.set(width / 0.56, 1, width / 0.56);
    plate.position.y = 0.03;
    group.add(plate);

    const bodyGroup = new THREE.Group();
    bodyGroup.position.y = 0.06;
    group.add(bodyGroup);

    const shellGeo = new RoundedBoxGeometry(width, height, width, 4, 0.065);
    const shellMat = createTowerGlassMaterial(item.color);
    const shell = new THREE.Mesh(shellGeo, shellMat);
    shell.position.y = height / 2;
    shell.renderOrder = 3;
    shell.userData.pickIndex = i;
    bodyGroup.add(shell);
    pickables.push(shell);

    const edgeMat = new THREE.LineBasicMaterial({
      color: item.color,
      transparent: true,
      opacity: 0.42,
    });
    const edgeLines = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(width * 0.99, height * 0.99, width * 0.99)),
      edgeMat,
    );
    edgeLines.position.y = height / 2;
    bodyGroup.add(edgeLines);

    const crownLine = new THREE.LineSegments(
      crownGeo,
      new THREE.LineBasicMaterial({ color: item.color, transparent: true, opacity: 0.85 }),
    );
    crownLine.scale.set(width / 0.5, 1, width / 0.5);
    crownLine.position.y = height + 0.065;
    bodyGroup.add(crownLine);

    // 塔顶悬浮微型菱晶 + 柔和星冕
    const gemTipMat = new THREE.MeshPhysicalMaterial({
      color: item.color,
      emissive: item.color,
      emissiveIntensity: 0.35,
      roughness: 0.12,
      metalness: 0.18,
      clearcoat: 1.0,
    });
    const gemTip = new THREE.Mesh(gemTipGeo, gemTipMat);
    gemTip.position.y = height + 0.22;
    gemTip.scale.set(0.85, 1.3, 0.85);
    bodyGroup.add(gemTip);

    const tipGlow = createGlowSprite(runtime, item.color, 0.65, 0.36);
    tipGlow.position.y = height + 0.22;
    bodyGroup.add(tipGlow);

    const pageCount = Math.max(2, Math.min(11, Math.round(2 + ratio * 9)));
    const pageStart = pageCursor;
    for (let p = 0; p < pageCount; p++) {
      const f = pageCount === 1 ? 0.5 : p / (pageCount - 1);
      tmpCol.setHex(item.color).lerp(lightSky, 0.08 + f * 0.42);
      pagesInst.setColorAt(pageCursor, tmpCol);
      pageCursor++;
    }

    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'cl3d-tag-pill';
    pill.innerHTML = `<span class="cl3d-pill-dot" style="background:${hexToCss(item.color)}"></span><span class="cl3d-pill-text"></span><span class="cl3d-pill-num">${item.count}</span>`;
    pill.querySelector('.cl3d-pill-text').textContent = item.name;
    pill.addEventListener('click', () => {
      selectItem(i, true);
      runtime.requestRender();
    });
    labelsWrap.appendChild(pill);

    towers.push({
      item,
      group,
      bodyGroup,
      shellMat,
      edgeMat,
      haloMat,
      crownLine,
      gemTip,
      tipGlow,
      linkMat,
      x,
      z,
      width,
      height,
      pageStart,
      pageCount,
      lift: 0,
      activeLevel: i === 0 ? 1 : 0,
      pill,
    });
  });

  if (pagesInst.instanceColor) pagesInst.instanceColor.needsUpdate = true;

  // 4) 空中漫游的 24 枚半透明发光书笺薄片（InstancedMesh）+ 空气微尘
  const leafCount = 24;
  const leafGeo = new THREE.PlaneGeometry(0.16, 0.11);
  const leafMat = new THREE.MeshBasicMaterial({
    color: 0x9dd8ff,
    transparent: true,
    opacity: 0.46,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const leavesInst = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  leavesInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(leavesInst);

  const leafSeeds = Array.from({ length: leafCount }, (_, i) => ({
    angle: (i / leafCount) * TAU,
    radius: 2.3 + (i % 5) * 0.52,
    height: 0.65 + (i % 6) * 0.46,
    speed: 0.11 + (i % 4) * 0.035,
    phase: i * 1.17,
  }));

  const dust = createStardust(runtime, 110, 5.2, 2.5, 5.2, 0.14);
  dust.position.y = 1.45;
  root.add(dust);

  // 底部悬浮铭牌 + 移动端横向快选轨
  const dockDot = stage.querySelector('[data-cl3d-dot]');
  const dockTitle = stage.querySelector('[data-cl3d-title]');
  const dockIndex = stage.querySelector('[data-cl3d-index]');
  const dockSub = stage.querySelector('[data-cl3d-sub]');
  const dockAction = stage.querySelector('[data-cl3d-action]');

  let selected = 0;
  let hovered = -1;
  const beamPos = new THREE.Vector3(towers[0].x, 0.04, towers[0].z);

  function openCategoryFold(idx) {
    const targetFold = items[idx]?.fold;
    if (!targetFold) return;
    if (!targetFold.classList.contains('is-open')) {
      targetFold.classList.add('is-open');
      const head = targetFold.querySelector('.claude-fold-head');
      if (head) head.setAttribute('aria-expanded', 'true');
    }
    targetFold.scrollIntoView({ behavior: 'smooth', block: 'center' });
    pulseElement(targetFold);
  }

  const rail = createMobileRail(runtime, items, {
    getLabel: (it) => it.name,
    getCount: (it) => it.count,
    getColor: (it) => it.color,
    onSelect: (idx) => selectItem(idx, false),
  });

  function updateDock(idx) {
    const it = items[idx];
    if (!it) return;
    const css = hexToCss(it.color);
    if (dockDot) {
      dockDot.style.background = css;
      dockDot.style.boxShadow = `0 0 0 4px ${css}2b`;
    }
    if (dockTitle) dockTitle.textContent = it.name;
    if (dockIndex) dockIndex.textContent = `${String(idx + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
    if (dockSub) {
      dockSub.textContent = it.firstPost
        ? `共 ${it.count} 篇 · 首篇《${it.firstPost}》`
        : `共 ${it.count} 篇文章`;
    }
  }

  function selectItem(idx, triggerOpen = false) {
    selected = (idx % total + total) % total;
    updateDock(selected);
    rail.setActive(selected);
    if (triggerOpen) openCategoryFold(selected);
  }

  if (dockAction) {
    dockAction.textContent = '展开系列';
    const onAct = () => openCategoryFold(selected);
    dockAction.addEventListener('click', onAct);
    runtime.addCleanup(() => dockAction.removeEventListener('click', onAct));
  }

  runtime.setOnStep((dir) => {
    selectItem(selected + dir, false);
    runtime.requestRender();
  });

  attachPicker(runtime, pickables, {
    onHover: (idx) => {
      hovered = idx;
      if (idx >= 0) updateDock(idx);
      else updateDock(selected);
    },
    onClick: (idx) => selectItem(idx, true),
  });

  updateDock(0);

  const proj = new THREE.Vector3();
  const worldPos = new THREE.Vector3();
  const beamTarget = new THREE.Vector3();

  runtime.setOnTick((t, dt) => {
    clock.value = t;

    beaconGroup.position.y = 0.80 + Math.sin(t * 1.45) * 0.08;
    beaconInner.rotation.y = t * 0.65;
    beaconInner.rotation.x = Math.sin(t * 0.5) * 0.18;
    beaconShell.rotation.y = -t * 0.42;
    beaconRingA.rotation.z = t * 0.52;
    beaconRingB.rotation.z = -t * 0.68;

    skyArcGroup.rotation.y = t * 0.08;

    shards.forEach((sh) => {
      const a = sh.a + t * sh.speed;
      sh.mesh.position.set(
        Math.cos(a) * sh.rad,
        sh.baseY + Math.sin(t * 1.2 + sh.a) * 0.14,
        Math.sin(a) * sh.rad * 0.82,
      );
      sh.mesh.rotation.y = t * 0.6 + sh.a;
      sh.mesh.rotation.x = Math.sin(t * 0.5 + sh.a) * 0.2;
    });

    // 漫游书笺薄片
    leafSeeds.forEach((lf, i) => {
      const a = lf.angle + t * lf.speed;
      dummy.position.set(
        Math.cos(a) * lf.radius,
        lf.height + Math.sin(t * 1.1 + lf.phase) * 0.22,
        Math.sin(a) * lf.radius * 0.85,
      );
      dummy.rotation.set(
        0.3 + Math.sin(t * 0.9 + lf.phase) * 0.35,
        -a + Math.PI / 2,
        Math.cos(t * 0.8 + lf.phase) * 0.25,
      );
      dummy.scale.setScalar(0.85 + 0.2 * Math.sin(t * 1.4 + lf.phase));
      dummy.updateMatrix();
      leavesInst.setMatrixAt(i, dummy.matrix);
    });
    leavesInst.instanceMatrix.needsUpdate = true;

    dust.rotation.y = t * 0.035;
    dust.position.y = 1.45 + Math.sin(t * 0.5) * 0.12;

    const focusIdx = hovered >= 0 ? hovered : selected;
    const focusTw = towers[focusIdx] || towers[0];
    const lerpRate = dt > 0 ? Math.min(1, dt * 8.5) : 1;

    // 选中极光束平滑飞向焦点书塔
    beamTarget.set(focusTw.x, 0.04, focusTw.z);
    beamPos.lerp(beamTarget, lerpRate);
    skyBeam.mesh.position.copy(beamPos);
    skyBeam.mat.uniforms.uColor.value.setHex(focusTw.item.color);

    const { w, h } = runtime.getCanvasSize();
    const isMobile = w < 640;
    const candidates = [];

    towers.forEach((tw, idx) => {
      const isFocus = idx === focusIdx;
      const targetAct = isFocus ? 1 : 0;
      tw.activeLevel += (targetAct - tw.activeLevel) * lerpRate;

      const floatY = Math.sin(t * 1.15 + idx * 0.75) * 0.025;
      const targetLift = isFocus ? 0.18 : 0;
      tw.lift += (targetLift - tw.lift) * lerpRate;

      tw.bodyGroup.position.y = 0.06 + tw.lift + floatY;
      tw.shellMat.uniforms.uActive.value = tw.activeLevel;
      tw.edgeMat.opacity = 0.34 + tw.activeLevel * 0.54;
      tw.crownLine.material.opacity = 0.62 + tw.activeLevel * 0.38;
      tw.haloMat.uniforms.uActive.value = tw.activeLevel;
      tw.haloMat.uniforms.uTime.value = t;
      tw.linkMat.opacity = 0.18 + tw.activeLevel * 0.72;
      tw.gemTip.rotation.y = t * 1.1 + idx;
      tw.gemTip.position.y = tw.height + 0.22 + Math.sin(t * 2.0 + idx) * 0.03;
      tw.tipGlow.material.opacity = 0.28 + tw.activeLevel * 0.52;
      const glowSc = 0.58 + tw.activeLevel * 0.38;
      tw.tipGlow.scale.set(glowSc, glowSc, 1);

      const span = tw.height * 0.78;
      const baseY = 0.03 + tw.bodyGroup.position.y + tw.height * 0.11;
      const pScale = (tw.width * 0.74) / 0.36;
      for (let p = 0; p < tw.pageCount; p++) {
        const f = tw.pageCount === 1 ? 0.5 : p / (tw.pageCount - 1);
        const breathe = Math.sin(t * 2.2 - p * 0.55 + idx) * (0.008 + 0.014 * tw.activeLevel);
        const spread = tw.activeLevel * (f - 0.5) * 0.08;
        dummy.position.set(tw.x, baseY + f * span + spread + breathe, tw.z);
        dummy.rotation.set(0, Math.sin(t * 0.5 + p * 0.2) * 0.05 * tw.activeLevel, 0);
        const s = pScale * (0.94 + 0.06 * tw.activeLevel);
        dummy.scale.set(s, 1, s);
        dummy.updateMatrix();
        pagesInst.setMatrixAt(tw.pageStart + p, dummy.matrix);
      }

      worldPos.set(tw.x, tw.bodyGroup.position.y + tw.height + 0.48, tw.z);
      root.localToWorld(worldPos);
      proj.copy(worldPos).project(camera);
      const visible = !isMobile && proj.z > -1 && proj.z < 1;
      const sx = (proj.x * 0.5 + 0.5) * w;
      const sy = (-proj.y * 0.5 + 0.5) * h;

      candidates.push({
        el: tw.pill,
        x: sx,
        y: sy,
        visible,
        active: isFocus,
        scale: isFocus ? 1.05 : 0.94,
        opacity: isFocus ? 1 : 0.9,
        priority: isFocus ? 1000 : (200 - idx * 12 + (1 - proj.z) * 40),
        zIndex: isFocus ? 12 : 5,
      });
    });

    pagesInst.instanceMatrix.needsUpdate = true;
    layoutProjectedLabels(candidates, w, h, stage);
  });

  runtime.start();
  return runtime;
}

export { buildCategoriesScene };
