/**
 * claude-pages-tags.js — 标签页「晴空星象仪 · Tag Astrolabe」
 * 晴空双旋臂星云薄纱 + 极光水晶主星 + 拉丝冷铂金三环与巡游彗星 + 宝石标签星座 + 动态能量弧。
 */
import * as THREE from '/js/lib/pet/three.module.js';
import {
  PALETTE, hexToCss,
  createPlatinumMaterial, createCrystalShellMaterial, createOpticalGemMaterial,
  createFresnelRimMaterial, createGlowSprite, createMobileRail, createStardust,
  layoutProjectedLabels, createStageRuntime, attachPicker,
} from './claude-pages-runtime.js';

const TAU = Math.PI * 2;

/** 自定义 GLSL 双旋臂晴空星云柔光盘（赋予星象仪浪漫纵深，彻底告别白底空旷） */
function createSkyNebulaDisc(clock) {
  const geo = new THREE.PlaneGeometry(11.6, 11.6);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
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
        float rot = uTime * 0.08;
        // 双旋臂柔和极光带
        float spiral1 = 0.5 + 0.5 * sin(a * 2.0 - r * 7.2 + rot);
        float spiral2 = 0.5 + 0.5 * cos(a * 3.0 - r * 5.0 - rot * 0.8);
        float arm = pow(spiral1, 2.2) * 0.65 + pow(spiral2, 2.4) * 0.35;
        float radial = smoothstep(1.0, 0.16, r) * smoothstep(0.08, 0.32, r);
        float coreHalo = exp(-r * r * 5.2);

        vec3 sky    = vec3(0.26, 0.68, 0.98);
        vec3 cyan   = vec3(0.30, 0.84, 0.95);
        vec3 lilac  = vec3(0.58, 0.66, 0.98);
        vec3 col = mix(sky, cyan, spiral1);
        col = mix(col, lilac, spiral2 * 0.38);

        // 精细轨道同心微丝
        float orbit1 = exp(-pow((r - 0.56) * 52.0, 2.0)) * 0.22;
        float orbit2 = exp(-pow((r - 0.78) * 52.0, 2.0)) * 0.16;

        float alpha = (arm * radial * 0.26 + coreHalo * 0.24 + orbit1 + orbit2) * smoothstep(1.0, 0.72, r);
        gl_FragColor = vec4(col, alpha);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.set(0.28, 0.0, 0.14);
  mesh.position.y = -0.18;
  return mesh;
}

/** 自定义 GLSL 晴空极光丝绸水晶核心 */
function createAuroraCoreMaterial(clock) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: clock },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      varying vec3 vLocal;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        vLocal = normalize(position);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      varying vec3 vLocal;
      uniform float uTime;

      float fbmSilk(vec3 p) {
        float t = uTime * 0.24;
        float v = 0.0;
        v += 0.50 * sin(p.x * 3.1 + p.y * 2.4 + t);
        v += 0.28 * cos(p.y * 4.6 - p.z * 3.2 - t * 1.15);
        v += 0.16 * sin((p.z + p.x) * 6.2 + p.y * 2.8 + t * 0.85);
        v += 0.08 * cos((p.x - p.y) * 9.0 + t * 1.4);
        return v * 0.5 + 0.5;
      }

      void main() {
        vec3 n = normalize(vNormal);
        vec3 v = normalize(vView);
        float ndv = max(0.0, dot(n, v));
        float rim = pow(1.0 - ndv, 2.0);

        float silk1 = fbmSilk(vLocal);
        float silk2 = fbmSilk(vLocal * 1.35 + vec3(1.4, -0.8, 0.6));

        vec3 abyssSky  = vec3(0.08, 0.34, 0.76);
        vec3 brightSky = vec3(0.20, 0.64, 0.96);
        vec3 iceCyan   = vec3(0.28, 0.84, 0.94);
        vec3 pearl     = vec3(0.90, 0.97, 1.00);
        vec3 mistLilac = vec3(0.52, 0.64, 0.96);

        vec3 col = mix(abyssSky, brightSky, smoothstep(0.16, 0.84, silk1));
        col = mix(col, iceCyan, smoothstep(0.52, 0.92, silk2) * 0.55);
        col = mix(col, mistLilac, smoothstep(0.65, 0.95, 1.0 - silk1) * 0.30);

        float veil = smoothstep(0.54, 0.88, silk1 * 0.6 + silk2 * 0.4);
        col = mix(col, pearl, veil * 0.48);

        float key = max(0.0, dot(n, normalize(vec3(-0.46, 0.82, 0.34))));
        col *= 0.76 + 0.36 * key;
        col = mix(col, abyssSky * 0.8, smoothstep(0.45, 0.85, 1.0 - ndv) * 0.45);
        col = mix(col, vec3(0.84, 0.96, 1.0), rim * 0.68);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** 精密拉丝冷铂金浑天仪三环 + 3 颗巡游流光彗星 */
function buildArmillaryCore(runtime, clock, platinumMat, platinumSoftMat) {
  const core = new THREE.Group();

  // 主星外星冕柔光
  core.add(createGlowSprite(runtime, 0x4db7fa, 3.2, 0.44));

  const innerBall = new THREE.Mesh(
    new THREE.SphereGeometry(0.84, 48, 36),
    createAuroraCoreMaterial(clock),
  );
  core.add(innerBall);

  const outerGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.93, 48, 36),
    createCrystalShellMaterial(0x52b6f7, {
      opacity: 0.24,
      iridescence: 0.9,
      emissiveIntensity: 0.04,
      depthWrite: false,
    }),
  );
  outerGlass.renderOrder = 4;
  core.add(outerGlass);

  const aura = new THREE.Mesh(
    new THREE.SphereGeometry(1.03, 36, 28),
    createFresnelRimMaterial(0x52b6f7, { power: 3.0, opacity: 0.46 }),
  );
  aura.renderOrder = 5;
  core.add(aura);

  const ring1 = new THREE.Group();
  ring1.rotation.set(1.18, 0.12, -0.28, 'ZYX');
  core.add(ring1);

  ring1.add(new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.021, 12, 112), platinumMat));
  ring1.add(new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.013, 10, 104), platinumSoftMat));
  ring1.add(new THREE.Mesh(
    new THREE.RingGeometry(1.255, 1.365, 104),
    new THREE.MeshBasicMaterial({
      color: 0x6ec3fa,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  ));

  const beadGeo = new THREE.SphereGeometry(0.018, 8, 8);
  const beads = new THREE.InstancedMesh(beadGeo, platinumMat, 36);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU;
    const major = i % 9 === 0;
    dummy.position.set(Math.cos(a) * 1.31, Math.sin(a) * 1.31, 0);
    const s = major ? 1.95 : 0.9;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    beads.setMatrixAt(i, dummy.matrix);
  }
  beads.instanceMatrix.needsUpdate = true;
  ring1.add(beads);

  // 3 颗沿主环游弋的流光彗星微点
  const comets = [];
  const cometGeo = new THREE.SphereGeometry(0.042, 10, 10);
  const cometMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (let c = 0; c < 3; c++) {
    const cg = new THREE.Group();
    cg.add(new THREE.Mesh(cometGeo, cometMat));
    cg.add(createGlowSprite(runtime, PALETTE[c * 2], 0.48, 0.72));
    ring1.add(cg);
    comets.push({ group: cg, offset: (c / 3) * TAU, speed: 0.65 + c * 0.12 });
  }

  const ring2 = new THREE.Group();
  ring2.rotation.set(0.55, 0.72, 0.42);
  ring2.add(new THREE.Mesh(new THREE.TorusGeometry(1.14, 0.014, 10, 96), platinumSoftMat));
  core.add(ring2);

  const ring3 = new THREE.Group();
  ring3.rotation.set(-0.42, -0.58, 0.25);
  ring3.add(new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.011, 10, 112), platinumMat));
  core.add(ring3);

  return { core, innerBall, ring1, ring2, ring3, comets };
}

function buildTagsScene(stage) {
  const chips = Array.from(document.querySelectorAll('.claude-tags-grid .claude-tag-chip'));
  if (!chips.length) return null;

  const items = chips.map((chip, i) => {
    const name = chip.querySelector('.claude-tag-name')?.textContent?.trim() || `标签 ${i + 1}`;
    const count = parseInt(chip.querySelector('.claude-tag-count')?.textContent?.trim() || '1', 10) || 1;
    const href = chip.getAttribute('href') || '#';
    return {
      index: i,
      name,
      count,
      href,
      chip,
      color: PALETTE[i % PALETTE.length],
    };
  });

  const runtime = createStageRuntime(stage, {
    cameraPos: [0, 1.55, 8.2],
    target: [0, 0.05, 0],
    fov: 36,
    allowFullPolar: true,
    autoRotateSpeed: 0.42,
  });
  if (!runtime) return null;

  const { scene, camera, labelsWrap } = runtime;
  const clock = { value: 0 };
  const root = new THREE.Group();
  root.position.y = 0.05;
  scene.add(root);

  const platinumMat = createPlatinumMaterial(0x9bc8ee);
  const platinumSoftMat = createPlatinumMaterial(0x6bb4ec, { roughness: 0.16 });

  // 0) 背景晴空双旋臂星云薄纱
  const nebula = createSkyNebulaDisc(clock);
  root.add(nebula);

  // 1) 中央极光浑天仪
  const armillary = buildArmillaryCore(runtime, clock, platinumMat, platinumSoftMat);
  root.add(armillary.core);

  // 2) 三层柔和星轨细丝
  const trackSpecs = [
    { rx: 3.05, rz: 2.30, rotX: 0.24, rotZ: 0.14 },
    { rx: 3.68, rz: 2.82, rotX: -0.22, rotZ: -0.17 },
  ];
  const trackLineMat = new THREE.LineBasicMaterial({
    color: 0x4da8eb,
    transparent: true,
    opacity: 0.36,
  });
  trackSpecs.forEach((tr) => {
    const pts = [];
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * TAU;
      pts.push(new THREE.Vector3(Math.cos(a) * tr.rx, 0, Math.sin(a) * tr.rz));
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), trackLineMat);
    line.rotation.set(tr.rotX, 0, tr.rotZ);
    root.add(line);
  });

  // 3) 宝石折光标签星群 + 星冕柔光精灵
  const maxCount = Math.max(...items.map((it) => it.count), 1);
  const total = items.length;
  const pickables = [];
  const nodes = [];
  const sphereGeo = new THREE.SphereGeometry(1, 28, 22);
  const miniRingGeo = new THREE.TorusGeometry(1.52, 0.052, 8, 48);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  items.forEach((item, i) => {
    const weight = Math.sqrt(item.count / maxCount);
    const radius = 0.155 + weight * 0.165;

    const track = i % 2 === 0 ? trackSpecs[0] : trackSpecs[1];
    const angle = i * goldenAngle + 0.55;
    const radialJitter = 0.92 + ((i * 37) % 10) * 0.022;
    const localPos = new THREE.Vector3(
      Math.cos(angle) * track.rx * radialJitter,
      Math.sin(i * 1.9 + 0.6) * 0.56,
      Math.sin(angle) * track.rz * radialJitter,
    );
    localPos.applyEuler(new THREE.Euler(track.rotX, 0, track.rotZ));

    const nodeGroup = new THREE.Group();
    nodeGroup.position.copy(localPos);
    root.add(nodeGroup);

    const gemMat = createOpticalGemMaterial(item.color);
    const gemMesh = new THREE.Mesh(sphereGeo, gemMat);
    gemMesh.scale.setScalar(radius);
    gemMesh.userData.pickIndex = i;
    nodeGroup.add(gemMesh);
    pickables.push(gemMesh);

    const glow = createGlowSprite(runtime, item.color, radius * 4.2, i < 6 ? 0.42 : 0.26);
    nodeGroup.add(glow);

    let satRing = null;
    if (i < 5) {
      satRing = new THREE.Mesh(miniRingGeo, platinumSoftMat);
      satRing.scale.setScalar(radius);
      satRing.rotation.set(1.15 + i * 0.25, 0.4 * i, -0.35);
      nodeGroup.add(satRing);
    }

    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'cl3d-tag-pill';
    pill.innerHTML = `<span class="cl3d-pill-dot" style="background:${hexToCss(item.color)}"></span><span class="cl3d-pill-text"></span><span class="cl3d-pill-num">${item.count}</span>`;
    pill.querySelector('.cl3d-pill-text').textContent = `#${item.name}`;
    pill.addEventListener('click', () => {
      if (selected === i) navigateToTag(i);
      else selectItem(i, false);
      runtime.requestRender();
    });
    labelsWrap.appendChild(pill);

    nodes.push({
      item,
      group: nodeGroup,
      basePos: localPos.clone(),
      radius,
      gemMat,
      glow,
      satRing,
      activeLevel: i === 0 ? 1 : 0,
      pill,
      neighbors: [],
    });
  });

  // 4) 立体知识星座光丝网 + 中心发射向焦点星体的弯曲极光能量弧
  const edgePairs = [];
  const edgeSet = new Set();
  for (let i = 0; i < nodes.length; i++) {
    const dists = [];
    for (let j = 0; j < nodes.length; j++) {
      if (i === j) continue;
      dists.push({ j, d: nodes[i].basePos.distanceTo(nodes[j].basePos) });
    }
    dists.sort((a, b) => a.d - b.d);
    for (let k = 0; k < Math.min(2, dists.length); k++) {
      const a = Math.min(i, dists[k].j);
      const b = Math.max(i, dists[k].j);
      const key = `${a}-${b}`;
      if (!edgeSet.has(key)) {
        edgeSet.add(key);
        edgePairs.push([a, b]);
        nodes[a].neighbors.push(b);
        nodes[b].neighbors.push(a);
      }
    }
  }

  const baseLinePos = new Float32Array(edgePairs.length * 6);
  edgePairs.forEach(([a, b], idx) => {
    baseLinePos.set([nodes[a].basePos.x, nodes[a].basePos.y, nodes[a].basePos.z], idx * 6);
    baseLinePos.set([nodes[b].basePos.x, nodes[b].basePos.y, nodes[b].basePos.z], idx * 6 + 3);
  });
  const baseNetGeo = new THREE.BufferGeometry();
  baseNetGeo.setAttribute('position', new THREE.BufferAttribute(baseLinePos, 3));
  root.add(new THREE.LineSegments(
    baseNetGeo,
    new THREE.LineBasicMaterial({ color: 0x4aa8ea, transparent: true, opacity: 0.24 }),
  ));

  const hiLinePos = new Float32Array(edgePairs.length * 6);
  const hiNetGeo = new THREE.BufferGeometry();
  hiNetGeo.setAttribute('position', new THREE.BufferAttribute(hiLinePos, 3));
  hiNetGeo.setDrawRange(0, 0);
  root.add(new THREE.LineSegments(
    hiNetGeo,
    new THREE.LineBasicMaterial({ color: 0x1680d4, transparent: true, opacity: 0.85 }),
  ));

  // 中央星核 → 当前焦点标签的优雅弯曲极光能量弧
  const arcSegs = 28;
  const arcPos = new Float32Array((arcSegs + 1) * 3);
  const arcGeo = new THREE.BufferGeometry();
  arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPos, 3));
  const arcMat = new THREE.LineBasicMaterial({ color: 0x2ca2f5, transparent: true, opacity: 0.72 });
  const focusArc = new THREE.Line(arcGeo, arcMat);
  root.add(focusArc);

  // 5) 远近双层星尘场
  const dustNear = createStardust(runtime, 100, 4.8, 2.3, 4.8, 0.14);
  const dustFar = createStardust(runtime, 130, 8.2, 4.2, 6.8, 0.09);
  root.add(dustNear, dustFar);

  // 底部悬浮铭牌 + 移动端横向快选轨
  const dockDot = stage.querySelector('[data-cl3d-dot]');
  const dockTitle = stage.querySelector('[data-cl3d-title]');
  const dockIndex = stage.querySelector('[data-cl3d-index]');
  const dockSub = stage.querySelector('[data-cl3d-sub]');
  const dockAction = stage.querySelector('[data-cl3d-action]');

  let selected = 0;
  let hovered = -1;

  function navigateToTag(idx) {
    const it = items[idx];
    if (!it) return;
    if (it.chip && typeof it.chip.click === 'function') {
      it.chip.click();
    } else if (it.href) {
      window.location.href = it.href;
    }
  }

  const rail = createMobileRail(runtime, items, {
    getLabel: (it) => `#${it.name}`,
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
    if (dockTitle) dockTitle.textContent = `# ${it.name}`;
    if (dockIndex) dockIndex.textContent = `${String(idx + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
    if (dockSub) dockSub.textContent = `收录 ${it.count} 篇笔记 · 轻点直达标签页`;
  }

  function selectItem(idx, triggerNav = false) {
    selected = (idx % total + total) % total;
    updateDock(selected);
    rail.setActive(selected);
    if (triggerNav) navigateToTag(selected);
  }

  if (dockAction) {
    dockAction.textContent = '查看文章';
    const onAct = () => navigateToTag(selected);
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
    onClick: (idx) => {
      if (selected === idx) navigateToTag(idx);
      else selectItem(idx, false);
    },
  });

  updateDock(0);

  const proj = new THREE.Vector3();
  const worldPos = new THREE.Vector3();
  const arcMid = new THREE.Vector3();
  const arcPt = new THREE.Vector3();
  const origin = new THREE.Vector3(0, 0, 0);

  runtime.setOnTick((t, dt) => {
    clock.value = t;

    armillary.innerBall.rotation.y = t * 0.22;
    armillary.ring1.rotation.z = -0.28 + t * 0.26;
    armillary.ring2.rotation.y = 0.72 - t * 0.34;
    armillary.ring2.rotation.x = 0.55 + Math.sin(t * 0.4) * 0.08;
    armillary.ring3.rotation.z = 0.25 + t * 0.16;

    armillary.comets.forEach((cm) => {
      const a = cm.offset + t * cm.speed;
      cm.group.position.set(Math.cos(a) * 1.38, Math.sin(a) * 1.38, 0);
    });

    dustNear.rotation.y = -t * 0.03;
    dustFar.rotation.y = t * 0.015;

    const focusIdx = hovered >= 0 ? hovered : selected;
    const { w, h } = runtime.getCanvasSize();
    const isMobile = w < 640;
    const candidates = [];
    const lerpRate = dt > 0 ? Math.min(1, dt * 8.5) : 1;

    nodes.forEach((nd, idx) => {
      const isFocus = idx === focusIdx;
      const isNeighbor = nodes[focusIdx]?.neighbors.includes(idx);
      const targetAct = isFocus ? 1 : (isNeighbor ? 0.35 : 0);
      nd.activeLevel += (targetAct - nd.activeLevel) * lerpRate;

      const bobY = Math.sin(t * 1.3 + idx * 0.9) * 0.06;
      nd.group.position.set(nd.basePos.x, nd.basePos.y + bobY, nd.basePos.z);

      const scaleBoost = 1 + (isFocus ? 0.24 : 0) * nd.activeLevel;
      nd.group.scale.setScalar(scaleBoost);
      nd.gemMat.uniforms.uActive.value = nd.activeLevel;
      nd.glow.material.opacity = (idx < 6 ? 0.36 : 0.22) + nd.activeLevel * 0.48;
      if (nd.satRing) nd.satRing.rotation.z = -0.35 + t * (0.45 + idx * 0.08);

      worldPos.copy(nd.group.position);
      worldPos.y += nd.radius * scaleBoost + 0.16;
      root.localToWorld(worldPos);
      proj.copy(worldPos).project(camera);
      const visible = !isMobile && proj.z > -1 && proj.z < 1 && (isFocus || idx < 7);
      const sx = (proj.x * 0.5 + 0.5) * w;
      const sy = (-proj.y * 0.5 + 0.5) * h;

      candidates.push({
        el: nd.pill,
        x: sx,
        y: sy,
        visible,
        active: isFocus,
        scale: isFocus ? 1.06 : 0.93,
        opacity: isFocus ? 1 : (proj.z < 0.92 ? 0.92 : 0.65),
        priority: isFocus ? 1000 : (300 - idx * 14 + (1 - proj.z) * 80),
        zIndex: isFocus ? 12 : 5,
      });
    });

    // 更新中心到焦点标签的弯曲极光能量弧
    const targetNode = nodes[focusIdx];
    if (targetNode) {
      const endPos = targetNode.group.position;
      arcMid.copy(endPos).multiplyScalar(0.5);
      arcMid.y += 0.65 + Math.sin(t * 2.0) * 0.08;
      const attr = arcGeo.attributes.position;
      for (let s = 0; s <= arcSegs; s++) {
        const u = s / arcSegs;
        const inv = 1 - u;
        arcPt.set(
          inv * inv * origin.x + 2 * inv * u * arcMid.x + u * u * endPos.x,
          inv * inv * origin.y + 2 * inv * u * arcMid.y + u * u * endPos.y,
          inv * inv * origin.z + 2 * inv * u * arcMid.z + u * u * endPos.z,
        );
        attr.setXYZ(s, arcPt.x, arcPt.y, arcPt.z);
      }
      attr.needsUpdate = true;
      arcMat.color.setHex(targetNode.item.color);
    }

    let hiVerts = 0;
    const baseAttr = baseNetGeo.attributes.position;
    const hiAttr = hiNetGeo.attributes.position;
    edgePairs.forEach(([a, b], idx) => {
      const pa = nodes[a].group.position;
      const pb = nodes[b].group.position;
      baseAttr.setXYZ(idx * 2, pa.x, pa.y, pa.z);
      baseAttr.setXYZ(idx * 2 + 1, pb.x, pb.y, pb.z);
      if (a === focusIdx || b === focusIdx) {
        hiAttr.setXYZ(hiVerts++, pa.x, pa.y, pa.z);
        hiAttr.setXYZ(hiVerts++, pb.x, pb.y, pb.z);
      }
    });
    baseAttr.needsUpdate = true;
    hiAttr.needsUpdate = true;
    hiNetGeo.setDrawRange(0, hiVerts);

    layoutProjectedLabels(candidates, w, h, stage);
  });

  runtime.start();
  return runtime;
}

export { buildTagsScene };
