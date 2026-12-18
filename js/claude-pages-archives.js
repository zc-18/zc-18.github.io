/**
 * claude-pages-archives.js — 归档页「流光年轮 · Chrono Ribbon」
 * 晴空极光丝绸光带 + 底部冰镜时间刻度线 + 月度声波光柱（映照每月发文量）+ 游弋光粒 + 冷铂金年轮星环。
 */
import * as THREE from '/js/lib/pet/three.module.js';
import {
  PALETTE, hexToCss,
  createPlatinumMaterial, createOpticalGemMaterial, createGlowSprite,
  createMobileRail, createStardust,
  layoutProjectedLabels, pulseElement, createStageRuntime, attachPicker,
} from './claude-pages-runtime.js';

const TAU = Math.PI * 2;
const FLOOR_Y = -1.28;

/** 舒展轻盈的 3D S-形时间丝带曲线 */
function curvePoint(t, target = new THREE.Vector3()) {
  const a = (t - 0.08) * TAU * 0.92;
  return target.set(
    6.2 * t - 3.1,
    0.62 * Math.sin(a) + (0.5 - t) * 0.14 + 0.18,
    0.82 * Math.cos(a) * 0.90,
  );
}

/** 底部清透冰镜时间基准面（带柔边渐变与精细横向刻度线，让光带仿佛漂浮在极光湖面上） */
function createTimeFloorPlane(clock) {
  const geo = new THREE.PlaneGeometry(9.6, 3.6);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: clock },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(vec2(p.x * 0.92, p.y * 1.15));
        if (r > 1.0) discard;
        float fade = smoothstep(1.0, 0.25, r);

        // 精细横向时间轴基线与均匀刻度
        float axis = exp(-pow(p.y * 34.0, 2.0)) * 0.45;
        float tickX = abs(fract(vUv.x * 24.0) - 0.5);
        float ticks = smoothstep(0.08, 0.01, tickX) * exp(-pow(p.y * 9.0, 2.0)) * 0.34;
        float majorX = abs(fract(vUv.x * 6.0) - 0.5);
        float majors = smoothstep(0.05, 0.008, majorX) * exp(-pow(p.y * 5.2, 2.0)) * 0.48;

        // 湖面淡淡极光倒影波纹
        float shimmer = (0.5 + 0.5 * sin(vUv.x * 16.0 - uTime * 0.9)) * exp(-pow(p.y * 2.4, 2.0)) * 0.16;

        vec3 col = mix(vec3(0.22, 0.62, 0.95), vec3(0.56, 0.84, 0.99), axis + majors);
        float alpha = (0.09 + axis + ticks + majors + shimmer) * fade;
        gl_FragColor = vec4(col, alpha);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = FLOOR_Y;
  return mesh;
}

/** 晴空极光丝绸主带 + 伴行光弦 */
function buildSilkRibbon(parent, clock) {
  const segments = 128;
  const positions = [];
  const uvs = [];
  const indices = [];
  const p = new THREE.Vector3();
  const pNext = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const across = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const t = u * 1.12 - 0.06;
    curvePoint(t, p);
    curvePoint(t + 0.002, pNext);
    tangent.subVectors(pNext, p).normalize();
    normal.set(-tangent.y, tangent.x, 0).normalize();
    binormal.crossVectors(tangent, normal).normalize();

    const twist = Math.sin(t * TAU * 1.15 - 0.5) * 0.85;
    const halfW = 0.25 * (0.88 + 0.12 * Math.cos(t * TAU * 1.4));
    across.copy(normal).multiplyScalar(Math.cos(twist)).addScaledVector(binormal, Math.sin(twist));

    for (const side of [-1, 1]) {
      positions.push(
        p.x + across.x * side * halfW,
        p.y + across.y * side * halfW,
        p.z + across.z * side * halfW,
      );
      uvs.push(u, side);
    }
    if (i > 0) {
      const k = i * 2;
      indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: clock,
      uFocusU: { value: 0.08 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uFocusU;
      void main() {
        float u = vUv.x;
        float y = vUv.y;
        float ay = abs(y);
        float endFade = smoothstep(0.0, 0.075, u) * smoothstep(1.0, 0.925, u);
        float body = smoothstep(1.0, 0.12, ay);
        float edgeGlow = exp(-pow((ay - 0.84) * 14.0, 2.0));

        float flow = 0.5 + 0.5 * sin(u * 10.0 - uTime * 0.75 + y * 0.6);
        vec3 cDeep  = vec3(0.10, 0.44, 0.86);
        vec3 cSky   = vec3(0.18, 0.62, 0.96);
        vec3 cCyan  = vec3(0.16, 0.76, 0.90);
        vec3 cLilac = vec3(0.44, 0.54, 0.94);
        vec3 tint = mix(cDeep, cSky, flow);
        tint = mix(tint, cCyan, 0.35 * (1.0 - flow));
        tint = mix(tint, cLilac, smoothstep(0.55, 0.95, u) * 0.38);

        float pulse = pow(0.5 + 0.5 * cos(u * 14.0 - uTime * 1.45), 10.0) * 0.58;
        float focusGlow = exp(-pow((u - uFocusU) * 7.5, 2.0)) * 0.64;

        vec3 col = mix(tint, vec3(0.86, 0.96, 1.0), 0.24 * body + pulse * 0.45 + focusGlow * 0.40);
        col = mix(col, cDeep * 0.85, edgeGlow * 0.48);
        float alpha = (0.48 * body + 0.66 * edgeGlow + 0.22 * pulse + 0.26 * focusGlow) * endFade;
        gl_FragColor = vec4(col, min(0.95, alpha));
        #include <colorspace_fragment>
      }`,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 1;
  parent.add(mesh);

  const makeCompanionStrand = (phaseOffset, rad, color, opacity) => {
    const pts = [];
    for (let i = 0; i <= 112; i++) {
      const t = (i / 112) * 1.1 - 0.05;
      const pt = curvePoint(t, new THREE.Vector3());
      const a = t * TAU * 2.1 + phaseOffset;
      pt.y += Math.sin(a) * rad;
      pt.z += Math.cos(a) * rad * 0.75;
      pts.push(pt);
    }
    parent.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity }),
    ));
  };

  makeCompanionStrand(0.3, 0.38, 0x4ba8ec, 0.52);
  makeCompanionStrand(Math.PI + 0.6, 0.32, 0x8ea6f8, 0.42);

  return mat;
}

/** 极简拉丝冷铂金年度里程碑年轮环 */
function buildYearAstrolabeRing(radius, platinumMat, accentMat) {
  const g = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.017, 10, 64), platinumMat);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.84, 0.011, 8, 56), accentMat);
  g.add(outer, inner);

  const dotGeo = new THREE.SphereGeometry(0.026, 8, 8);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    const dot = new THREE.Mesh(dotGeo, accentMat);
    dot.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
    g.add(dot);
  }
  return g;
}

function buildArchivesScene(stage) {
  const yearSections = Array.from(document.querySelectorAll('.claude-timeline .claude-tl-year'));
  if (!yearSections.length) return null;

  const items = [];
  const years = [];

  yearSections.forEach((sec) => {
    const yearText = sec.querySelector('.claude-tl-year-num')?.textContent?.trim() || '';
    const monthBlocks = Array.from(sec.querySelectorAll('.claude-tl-month'));
    if (!monthBlocks.length) return;
    const yearStartIndex = items.length;
    monthBlocks.forEach((mb, mIdx) => {
      const mLabel = mb.querySelector('.claude-tl-month-label')?.textContent?.trim() || '';
      const mNum = parseInt(mLabel, 10) || (mIdx + 1);
      const posts = Array.from(mb.querySelectorAll('.claude-tl-item'));
      const latestTitle = posts[0]?.querySelector('.claude-tl-title')?.textContent?.trim() || '';
      items.push({
        index: items.length,
        year: yearText,
        month: mNum,
        shortLabel: `${yearText}.${String(mNum).padStart(2, '0')}`,
        fullLabel: `${yearText} 年 ${mNum} 月`,
        count: posts.length || 1,
        latestTitle,
        el: mb,
        isYearStart: mIdx === 0,
        color: PALETTE[items.length % PALETTE.length],
      });
    });
    years.push({
      year: yearText,
      startIndex: yearStartIndex,
      endIndex: items.length - 1,
    });
  });

  if (!items.length) return null;

  const runtime = createStageRuntime(stage, {
    cameraPos: [0, 1.48, 8.2],
    target: [0, -0.04, 0],
    fov: 36,
    minPolarAngle: 0.42,
    maxPolarAngle: Math.PI * 0.62,
    autoRotateSpeed: 0.30,
    autoRotateArc: 0.28,
  });
  if (!runtime) return null;

  const { scene, camera, labelsWrap } = runtime;
  const clock = { value: 0 };
  const root = new THREE.Group();
  root.position.y = 0.08;
  scene.add(root);

  // 0) 底部冰镜时间刻度湖面
  root.add(createTimeFloorPlane(clock));

  // 1) 晴空极光丝绸主带 + 伴行光弦
  const ribbonMat = buildSilkRibbon(root, clock);

  const platinumMat = createPlatinumMaterial(0x9bc8ee);
  const platinumSoftMat = createPlatinumMaterial(0x5eb2ee, { roughness: 0.16 });
  const sphereGeo = new THREE.SphereGeometry(1, 24, 18);
  const focusRingGeo = new THREE.TorusGeometry(1.48, 0.055, 10, 48);
  const rippleRingGeo = new THREE.RingGeometry(0.14, 0.20, 32);
  rippleRingGeo.rotateX(-Math.PI / 2);

  const maxCount = Math.max(...items.map((it) => it.count), 1);
  const total = items.length;
  const pickables = [];
  const nodes = [];

  // 2) 月度光学宝石时光露珠 + 垂直细光柱（连接露珠与底部冰镜刻度）+ 湖面倒影涟漪
  items.forEach((item, i) => {
    const t = total === 1 ? 0.5 : i / (total - 1);
    const uOnRibbon = (t + 0.06) / 1.12;
    const basePos = curvePoint(t, new THREE.Vector3());
    const weight = Math.sqrt(item.count / maxCount);
    const radius = 0.175 + weight * 0.135;

    const nodeGroup = new THREE.Group();
    nodeGroup.position.copy(basePos);
    root.add(nodeGroup);

    const gemMat = createOpticalGemMaterial(item.color);
    const gemMesh = new THREE.Mesh(sphereGeo, gemMat);
    gemMesh.scale.setScalar(radius);
    gemMesh.renderOrder = 3;
    gemMesh.userData.pickIndex = i;
    nodeGroup.add(gemMesh);
    pickables.push(gemMesh);

    const glow = createGlowSprite(runtime, item.color, radius * 4.0, 0.34);
    nodeGroup.add(glow);

    const focusRingMat = new THREE.MeshBasicMaterial({
      color: item.color,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const focusRing = new THREE.Mesh(focusRingGeo, focusRingMat);
    focusRing.scale.setScalar(radius);
    focusRing.rotation.x = Math.PI / 2;
    nodeGroup.add(focusRing);

    let yearRing = null;
    if (item.isYearStart) {
      yearRing = buildYearAstrolabeRing(radius * 1.95, platinumMat, platinumSoftMat);
      yearRing.rotation.set(0.35, -0.25, 0);
      nodeGroup.add(yearRing);
    }

    // 垂直映射细光柱（映照每月发文权重，把空中丝带与底部湖面牢牢锚定成一座空间雕塑）
    const stemGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -1, 0),
    ]);
    const stemMat = new THREE.LineBasicMaterial({
      color: item.color,
      transparent: true,
      opacity: 0.30,
    });
    const stemLine = new THREE.Line(stemGeo, stemMat);
    root.add(stemLine);

    // 底部湖面发光落点与文章数微缩光柱（高度直接表达当月产出）
    const barH = 0.10 + weight * 0.44;
    const barMat = new THREE.MeshBasicMaterial({
      color: item.color,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const barMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.048, barH, 12), barMat);
    barMesh.position.set(basePos.x, FLOOR_Y + barH / 2, basePos.z);
    root.add(barMesh);

    const rippleMat = new THREE.MeshBasicMaterial({
      color: item.color,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const rippleMesh = new THREE.Mesh(rippleRingGeo, rippleMat);
    rippleMesh.position.set(basePos.x, FLOOR_Y + 0.008, basePos.z);
    root.add(rippleMesh);

    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'cl3d-tag-pill';
    pill.innerHTML = `<span class="cl3d-pill-dot" style="background:${hexToCss(item.color)}"></span><span class="cl3d-pill-text"></span><span class="cl3d-pill-num">${item.count}</span>`;
    pill.querySelector('.cl3d-pill-text').textContent = item.shortLabel;
    pill.addEventListener('click', () => {
      selectItem(i, true);
      runtime.requestRender();
    });
    labelsWrap.appendChild(pill);

    nodes.push({
      item,
      t,
      uOnRibbon,
      basePos,
      radius,
      group: nodeGroup,
      gemMat,
      glow,
      focusRing,
      focusRingMat,
      yearRing,
      stemLine,
      stemMat,
      barMesh,
      barMat,
      barH,
      rippleMesh,
      rippleMat,
      activeLevel: i === 0 ? 1 : 0,
      pill,
    });
  });

  // 3) 8 颗沿时光丝带往复游弋的透明流光萤火微粒
  const sparkGeo = new THREE.SphereGeometry(0.038, 8, 8);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const sparks = [];
  for (let s = 0; s < 8; s++) {
    const sg = new THREE.Group();
    sg.add(new THREE.Mesh(sparkGeo, sparkMat));
    sg.add(createGlowSprite(runtime, PALETTE[s % PALETTE.length], 0.42, 0.7));
    root.add(sg);
    sparks.push({
      group: sg,
      offset: s / 8,
      speed: 0.055 + (s % 3) * 0.015,
      radial: 0.24 + (s % 2) * 0.14,
      phase: s * 1.4,
    });
  }

  // 4) 轻盈微尘
  const dust = createStardust(runtime, 100, 5.2, 2.2, 3.2, 0.13);
  root.add(dust);

  // 5) 顶部年份切换胶囊
  const yearsWrap = stage.querySelector('[data-cl3d-years]');
  const yearButtons = [];
  let activeYear = years[0]?.year || '';

  function syncYearButtons(yStr) {
    activeYear = yStr;
    yearButtons.forEach(({ year, btn }) => {
      btn.setAttribute('aria-pressed', String(year === activeYear));
    });
  }

  if (yearsWrap && years.length > 0) {
    years.forEach((yr) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cl3d-year-pill';
      btn.textContent = yr.year;
      btn.setAttribute('aria-pressed', String(yr.year === activeYear));
      btn.addEventListener('click', () => {
        syncYearButtons(yr.year);
        selectItem(yr.startIndex, false);
        const midIdx = Math.round((yr.startIndex + yr.endIndex) / 2);
        const midPos = nodes[midIdx].basePos;
        const focusX = THREE.MathUtils.clamp(midPos.x * 0.48, -2.0, 2.0);
        runtime.flyTo(
          new THREE.Vector3(focusX * 0.85, 1.45, 7.6),
          new THREE.Vector3(focusX * 0.52, midPos.y * 0.25, 0),
        );
      });
      yearsWrap.appendChild(btn);
      yearButtons.push({ year: yr.year, btn });
    });
  }

  // 底部悬浮铭牌 + 移动端横向快选轨
  const dockDot = stage.querySelector('[data-cl3d-dot]');
  const dockTitle = stage.querySelector('[data-cl3d-title]');
  const dockIndex = stage.querySelector('[data-cl3d-index]');
  const dockSub = stage.querySelector('[data-cl3d-sub]');
  const dockAction = stage.querySelector('[data-cl3d-action]');

  let selected = 0;
  let hovered = -1;
  let currentFocusU = nodes[0]?.uOnRibbon ?? 0.1;

  function jumpToMonth(idx) {
    const el = items[idx]?.el;
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    pulseElement(el);
  }

  const rail = createMobileRail(runtime, items, {
    getLabel: (it) => it.shortLabel,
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
    if (dockTitle) dockTitle.textContent = it.fullLabel;
    if (dockIndex) dockIndex.textContent = `${String(idx + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
    if (dockSub) {
      dockSub.textContent = it.latestTitle
        ? `共 ${it.count} 篇 · 最新《${it.latestTitle}》`
        : `共 ${it.count} 篇文章`;
    }
  }

  function selectItem(idx, triggerJump = false) {
    selected = (idx % total + total) % total;
    syncYearButtons(items[selected].year);
    updateDock(selected);
    rail.setActive(selected);
    if (triggerJump) jumpToMonth(selected);
  }

  if (dockAction) {
    dockAction.textContent = '跳至该月';
    const onAct = () => jumpToMonth(selected);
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
  const sparkPt = new THREE.Vector3();

  runtime.setOnTick((t, dt) => {
    clock.value = t;
    dust.rotation.y = t * 0.025;

    const focusIdx = hovered >= 0 ? hovered : selected;
    const lerpRate = dt > 0 ? Math.min(1, dt * 8.5) : 1;
    const targetU = nodes[focusIdx]?.uOnRibbon ?? 0.1;
    currentFocusU += (targetU - currentFocusU) * lerpRate;
    ribbonMat.uniforms.uFocusU.value = currentFocusU;

    const { w, h } = runtime.getCanvasSize();
    const isMobile = w < 640;
    const scaleX = w < 500 ? 0.84 : (w < 720 ? 0.92 : 1.0);
    const candidates = [];

    // 更新丝带流光萤火微粒
    sparks.forEach((sp) => {
      const u = (sp.offset + t * sp.speed) % 1;
      curvePoint(u, sparkPt);
      const a = u * TAU * 3.0 + sp.phase;
      sp.group.position.set(
        sparkPt.x * scaleX,
        sparkPt.y + Math.sin(a) * sp.radial,
        sparkPt.z + Math.cos(a) * sp.radial * 0.7,
      );
    });

    nodes.forEach((nd, idx) => {
      const isFocus = idx === focusIdx;
      const targetAct = isFocus ? 1 : 0;
      nd.activeLevel += (targetAct - nd.activeLevel) * lerpRate;

      const bobY = Math.sin(t * 1.45 + idx * 0.85) * 0.045;
      const liftY = nd.activeLevel * 0.12;
      const nx = nd.basePos.x * scaleX;
      const ny = nd.basePos.y + bobY + liftY;
      const nz = nd.basePos.z;
      nd.group.position.set(nx, ny, nz);

      const scaleBoost = 1 + nd.activeLevel * 0.22;
      nd.group.scale.setScalar(scaleBoost);
      nd.gemMat.uniforms.uActive.value = nd.activeLevel;
      nd.glow.material.opacity = 0.28 + nd.activeLevel * 0.54;

      nd.focusRingMat.opacity = nd.activeLevel * 0.84;
      nd.focusRing.rotation.z = t * 0.8;
      if (nd.yearRing) {
        nd.yearRing.rotation.z = t * 0.32;
        nd.yearRing.rotation.y = -0.25 + Math.sin(t * 0.5 + idx) * 0.14;
      }

      // 同步垂直光柱与底部文章数光柱位置
      const stemAttr = nd.stemLine.geometry.attributes.position;
      stemAttr.setXYZ(0, nx, ny - nd.radius * scaleBoost, nz);
      stemAttr.setXYZ(1, nx, FLOOR_Y + nd.barH, nz);
      stemAttr.needsUpdate = true;
      nd.stemMat.opacity = 0.22 + nd.activeLevel * 0.62;

      nd.barMesh.position.set(nx, FLOOR_Y + nd.barH / 2, nz);
      nd.barMesh.scale.set(1 + nd.activeLevel * 0.45, 1 + nd.activeLevel * 0.28, 1 + nd.activeLevel * 0.45);
      nd.barMat.opacity = 0.36 + nd.activeLevel * 0.54;

      nd.rippleMesh.position.set(nx, FLOOR_Y + 0.008, nz);
      const ripScale = 1 + nd.activeLevel * (0.45 + 0.25 * Math.sin(t * 3.0));
      nd.rippleMesh.scale.set(ripScale, 1, ripScale);
      nd.rippleMat.opacity = 0.26 + nd.activeLevel * 0.58;

      worldPos.copy(nd.group.position);
      worldPos.y += nd.radius * scaleBoost + (nd.item.isYearStart ? 0.34 : 0.20);
      root.localToWorld(worldPos);
      proj.copy(worldPos).project(camera);
      const isKey = isFocus || nd.item.isYearStart || idx === total - 1 || idx === Math.floor(total / 2);
      const visible = !isMobile && proj.z > -1 && proj.z < 1 && (isKey || w >= 900);
      const sx = (proj.x * 0.5 + 0.5) * w;
      const sy = (-proj.y * 0.5 + 0.5) * h;

      candidates.push({
        el: nd.pill,
        x: sx,
        y: sy,
        visible,
        active: isFocus,
        scale: isFocus ? 1.06 : 0.92,
        opacity: isFocus ? 1 : 0.88,
        priority: isFocus ? 1000 : (nd.item.isYearStart ? 450 : (isKey ? 300 : 120 - idx * 4)),
        zIndex: isFocus ? 12 : 5,
      });
    });

    layoutProjectedLabels(candidates, w, h, stage);
  });

  runtime.start();
  return runtime;
}

export { buildArchivesScene };
