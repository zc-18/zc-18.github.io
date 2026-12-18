/**
 * claude-pages-runtime.js — 晴空琉璃美术馆 Three.js 光学公共引擎
 * 仅在存在 [data-cl3d] 的页面由 claude-pages.js 按需动态加载，首页与文章页零开销。
 * 复用本地 vendored Three.js 0.169.0 (/js/lib/pet/)，无外部 CDN 依赖。
 */
import * as THREE from '/js/lib/pet/three.module.js';
import { OrbitControls } from '/js/lib/pet/OrbitControls.js';

// 高定晴空琉璃色板：清透天蓝 × 深湛蔚蓝 × 冰川青 × 矢车菊 × 月光紫罗兰 × 碧海青岚
const PALETTE = [
  0x1d8be8, // 湛空天蓝
  0x359ff5, // 站点澄蓝
  0x12a4cc, // 冰川晴青
  0x4e7df2, // 矢车菊蓝
  0x1fb39e, // 碧海青岚
  0x7078f2, // 鸢尾雾紫
  0x2b95eb, // 晴岚海蓝
  0x28b0de, // 琉璃清青
];

const reducedMotionMQ = window.matchMedia('(prefers-reduced-motion: reduce)');

function hexToCss(hex) {
  return '#' + hex.toString(16).padStart(6, '0');
}

/**
 * 自研「晴空柔光摄影棚」PMREM 环境反射贴图：
 * 取代默认灰暗的 RoomEnvironment，用高净度纯白软箱 + 冰蓝天光带 + 淡紫轮廓补光，
 * 让琉璃与拉丝铂金反射出如光学玻璃与现代产品渲染般洁净柔滑的光泽。
 */
function createSkyStudioEnv(renderer) {
  const studio = new THREE.Scene();

  // 具有明暗雕塑对比的晴空摄影棚穹顶（深蔚蓝地平线暗带 → 柔天蓝中调 → 纯白柔光箱），
  // 只有环境里有“深色对比带 + 纯白高光带”，透明琉璃和拉丝金属才能反射出真正的高级立体雕塑感！
  const domeGeo = new THREE.SphereGeometry(28, 32, 20);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 nadir  = vec3(0.24, 0.48, 0.78);
        vec3 band   = vec3(0.14, 0.36, 0.68);
        vec3 sky    = vec3(0.56, 0.82, 0.99);
        vec3 zenith = vec3(0.92, 0.97, 1.00);
        vec3 col = mix(nadir, band, smoothstep(0.0, 0.38, h));
        col = mix(col, sky, smoothstep(0.38, 0.68, h));
        col = mix(col, zenith, smoothstep(0.68, 1.0, h));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  studio.add(new THREE.Mesh(domeGeo, domeMat));

  // 纯白主软箱（左上顶光，在水晶与金属曲面上拉出锋利优雅的白色刀锋高光）
  const panelGeo = new THREE.PlaneGeometry(1, 1);
  const addSoftbox = (color, intensity, pos, look, scale) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(panelGeo, mat);
    m.position.set(...pos);
    m.lookAt(...look);
    m.scale.set(scale[0], scale[1], 1);
    studio.add(m);
    return mat;
  };

  const mats = [
    addSoftbox(0xffffff, 3.2, [-8, 11, 9], [0, 0, 0], [11, 5]),
    addSoftbox(0xdaf0ff, 2.2, [11, 6, 7], [0, 0, 0], [8, 4.5]),
    addSoftbox(0x3ba8f5, 2.0, [-11, 2, -9], [0, 0, 0], [10, 6]),
    addSoftbox(0x6d84f8, 1.4, [10, -3, -10], [0, 0, 0], [9, 5]),
  ];

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(studio, 0.035);

  domeGeo.dispose();
  domeMat.dispose();
  panelGeo.dispose();
  mats.forEach((m) => m.dispose());
  pmrem.dispose();

  return envRT;
}

/** 拉丝冷银铂金材质（带湛蓝环境倒影与清晰金属明暗对比） */
function createPlatinumMaterial(tint = 0xc5def4, extra = {}) {
  return new THREE.MeshPhysicalMaterial({
    color: tint,
    metalness: 0.88,
    roughness: 0.16,
    clearcoat: 0.5,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.5,
    ...extra,
  });
}

/** 晴空高定宝石琉璃材质（鲜明清澈的蓝青紫饱和度 + 彩虹清漆镜面反光） */
function createCrystalShellMaterial(hex, {
  opacity = 0.72,
  iridescence = 0.88,
  roughness = 0.05,
  envMapIntensity = 1.85,
  emissiveIntensity = 0.14,
  side = THREE.FrontSide,
  depthWrite = false,
} = {}) {
  const col = new THREE.Color(hex).lerp(new THREE.Color(0xd8f1ff), 0.16);
  return new THREE.MeshPhysicalMaterial({
    color: col,
    emissive: new THREE.Color(hex),
    emissiveIntensity,
    roughness,
    metalness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence,
    iridescenceIOR: 1.38,
    iridescenceThicknessRange: [180, 480],
    transparent: true,
    opacity,
    side,
    depthWrite,
    envMapIntensity,
  });
}

/** 光学琉璃晶球着色器（专为浅白背景设计：深湛折光内缘 + 清透中心 + 左上双刀锋窗光高光） */
function createOpticalGemMaterial(hex) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(hex) },
      uActive: { value: 0 },
    },
    vertexShader: `
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vN;
      varying vec3 vV;
      uniform vec3 uColor;
      uniform float uActive;
      float glint(vec2 p, vec2 s) {
        vec2 q = p / s;
        return exp(-dot(q, q));
      }
      void main() {
        vec3 n = normalize(vN);
        vec3 v = normalize(vV);
        float ndv = max(0.0, dot(n, v));
        float rim = 1.0 - ndv;

        // 主光照 & 底部焦散回光
        float key = max(0.0, dot(n, normalize(vec3(-0.48, 0.80, 0.36))));
        float caustic = pow(max(0.0, dot(n, normalize(vec3(0.32, -0.78, 0.54)))), 2.4);

        vec3 deepTone = uColor * vec3(0.34, 0.44, 0.72);
        vec3 midTone  = uColor * (0.68 + 0.42 * key);
        vec3 iceTint  = mix(uColor, vec3(0.84, 0.96, 1.0), 0.62);

        // 中心通透明亮，外缘厚重折射深蓝，浅底上立刻拥有“实打实的宝石轮廓”
        vec3 col = mix(midTone, iceTint, pow(ndv, 1.8) * 0.44);
        col = mix(col, deepTone, smoothstep(0.36, 0.86, rim) * 0.76);

        // 底部琉璃焦散透光
        col += mix(uColor, vec3(0.75, 0.96, 1.0), 0.55) * caustic * (0.48 + 0.32 * uActive);

        // 顶部天光软箱 & 刀锋双高光
        vec2 uv = mat2(0.88, -0.47, 0.47, 0.88) * n.xy;
        col += vec3(0.92, 0.98, 1.0) * glint(uv - vec2(-0.14, 0.56), vec2(0.30, 0.11)) * 0.78;
        col += vec3(1.0) * glint(uv - vec2(-0.28, 0.48), vec2(0.09, 0.07)) * 1.05;
        col += vec3(0.72, 0.92, 1.0) * glint(uv - vec2(0.46, -0.40), vec2(0.14, 0.09)) * 0.42;

        // 极细外轮廓冰光
        col += mix(uColor, vec3(0.85, 0.97, 1.0), 0.5) * pow(rim, 3.2) * (0.52 + 0.45 * uActive);
        col += uColor * 0.18 * uActive;

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** 柔润菲涅尔边缘冰光层，赋予水晶与棱柱真实光学边界折光 */
function createFresnelRimMaterial(hex, { power = 2.6, opacity = 0.58 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(hex) },
      uPower: { value: power },
      uOpacity: { value: opacity },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      uniform vec3 uColor;
      uniform float uPower;
      uniform float uOpacity;
      void main() {
        float ndv = max(0.0, dot(normalize(vNormal), normalize(vView)));
        float rim = pow(1.0 - ndv, uPower);
        vec3 col = mix(uColor, vec3(0.95, 0.99, 1.0), 0.45 * rim);
        gl_FragColor = vec4(col, rim * uOpacity);
      }`,
  });
}

/** 柔和星冕柔光精灵工厂（共享径向柔光纹理，赋予晶珠/星体梦幻空气光晕） */
let sharedGlowTex = null;
function createGlowSprite(runtime, hex, scale = 0.9, opacity = 0.42) {
  if (!sharedGlowTex) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    g.addColorStop(0.24, 'rgba(190, 232, 255, 0.62)');
    g.addColorStop(0.55, 'rgba(86, 184, 250, 0.20)');
    g.addColorStop(1, 'rgba(86, 184, 250, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    sharedGlowTex = new THREE.CanvasTexture(c);
    sharedGlowTex.colorSpace = THREE.SRGBColorSpace;
  }
  const mat = new THREE.SpriteMaterial({
    map: sharedGlowTex,
    color: new THREE.Color(hex),
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale, scale, 1);
  return sprite;
}

/** 移动端专属横向滑选快选胶囊带（仅在 ≤768px 显示，单手拇指一滑即切，不干扰页面纵滚） */
function createMobileRail(runtime, items, { getLabel, getCount, getColor, onSelect }) {
  const rail = runtime.stage.querySelector('[data-cl3d-rail]');
  if (!rail) return { setActive: () => {} };
  rail.replaceChildren();
  const buttons = items.map((item, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cl3d-rail-chip';
    if (i === 0) btn.classList.add('is-active');
    btn.setAttribute('aria-pressed', String(i === 0));
    const css = hexToCss(getColor(item));
    const count = getCount ? getCount(item) : '';
    btn.innerHTML = `<span class="cl3d-rail-dot" style="background:${css}"></span><span class="cl3d-rail-label"></span>${count !== '' ? `<span class="cl3d-rail-num">${count}</span>` : ''}`;
    btn.querySelector('.cl3d-rail-label').textContent = getLabel(item);
    btn.addEventListener('click', () => {
      onSelect(i);
      runtime.requestRender();
    });
    rail.appendChild(btn);
    return btn;
  });

  return {
    setActive: (idx) => {
      buttons.forEach((btn, i) => {
        const on = i === idx;
        btn.classList.toggle('is-active', on);
        btn.setAttribute('aria-pressed', String(on));
        if (on && rail.offsetParent !== null) {
          // 仅在轨道内部横向居中滚动，绝不触发外层页面纵向跳动
          const targetLeft = btn.offsetLeft - (rail.clientWidth - btn.clientWidth) / 2;
          rail.scrollTo({
            left: Math.max(0, targetLeft),
            behavior: reducedMotionMQ.matches ? 'auto' : 'smooth',
          });
        }
      });
    },
  };
}

/** 2D 投影标签防重叠排布器，自动避让顶部展签和底部悬浮铭牌 */
const labelSizes = new WeakMap();
function layoutProjectedLabels(candidates, w, h, stage) {
  const placed = [];
  const compact = w < 640;
  const padX = 12;
  const padTop = compact ? 44 : 66;
  const padBottom = compact ? 10 : 88;

  for (const { el } of candidates) {
    if (!labelSizes.has(el)) labelSizes.set(el, [el.offsetWidth, el.offsetHeight]);
  }
  candidates.sort((a, b) => b.priority - a.priority);

  candidates.forEach((c) => {
    const el = c.el;
    if ((!c.visible && document.activeElement !== el) || !w || !h) {
      if (el.tabIndex !== -1) el.tabIndex = -1;
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      return;
    }
    const sc = c.scale ?? 1;
    const [measuredW, measuredH] = labelSizes.get(el);
    const bw = (measuredW || c.width || 110) * sc;
    const bh = (measuredH || c.height || 26) * sc;
    if (c.y < padTop * 0.5 || c.y > h - padBottom * 0.35) {
      if (!c.active) {
        if (el.tabIndex !== -1) el.tabIndex = -1;
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        return;
      }
    }
    const sx = THREE.MathUtils.clamp(c.x, padX + bw / 2, w - padX - bw / 2);
    const sy = THREE.MathUtils.clamp(c.y, padTop + bh, h - padBottom);
    const rect = {
      l: sx - bw / 2 - 6,
      r: sx + bw / 2 + 6,
      t: sy - bh - 5,
      b: sy + 5,
    };

    const collides = placed.some((p) =>
      rect.l < p.r && rect.r > p.l && rect.t < p.b && rect.b > p.t,
    );
    if (collides) {
      if (el.tabIndex !== -1) el.tabIndex = -1;
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      return;
    }

    placed.push(rect);
    if (el.tabIndex !== 0) el.tabIndex = 0;
    el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%) scale(${sc.toFixed(2)})`;
    el.style.opacity = (c.opacity ?? 1).toFixed(2);
    el.style.zIndex = String(c.zIndex ?? 4);
    el.classList.toggle('is-active', Boolean(c.active));
    el.style.pointerEvents = 'auto';
  });
}

function createSoftDotTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.28, 'rgba(176, 226, 255, 0.82)');
  g.addColorStop(0.68, 'rgba(73, 177, 245, 0.22)');
  g.addColorStop(1, 'rgba(73, 177, 245, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 柔和的悬浮空气光尘 */
function createStardust(runtime, count, spreadX, spreadY, spreadZ, size = 0.14) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const c1 = new THREE.Color(0x52b6f7);
  const c2 = new THREE.Color(0xbce4ff);
  const c3 = new THREE.Color(0xa6b4fc);
  for (let i = 0; i < count; i++) {
    const r = Math.sqrt(Math.random());
    const a = Math.random() * Math.PI * 2;
    pos[i * 3] = Math.cos(a) * r * spreadX;
    pos[i * 3 + 1] = (Math.random() - 0.45) * spreadY * 2;
    pos[i * 3 + 2] = Math.sin(a) * r * spreadZ;
    const pick = i % 5 === 0 ? c3 : (i % 2 === 0 ? c1 : c2);
    col[i * 3] = pick.r;
    col[i * 3 + 1] = pick.g;
    col[i * 3 + 2] = pick.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const tex = runtime.trackTexture(createSoftDotTexture());
  const mat = new THREE.PointsMaterial({
    size,
    map: tex,
    vertexColors: true,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  return new THREE.Points(geo, mat);
}

function pulseElement(el) {
  if (!el) return;
  el.classList.remove('cl3d-pulse');
  void el.offsetWidth;
  el.classList.add('cl3d-pulse');
  setTimeout(() => el.classList.remove('cl3d-pulse'), 1400);
}

function createStageRuntime(stage, {
  cameraPos = [0, 3.2, 8.2],
  target = [0, 0, 0],
  fov = 36,
  minPolarAngle = 0.28,
  maxPolarAngle = Math.PI * 0.52,
  autoRotateSpeed = 0.48,
  autoRotateArc = 0,
  allowFullPolar = false,
} = {}) {
  const viewport = stage.querySelector('.cl3d-viewport');
  const labelsWrap = stage.querySelector('.cl3d-labels');
  if (!viewport || !labelsWrap) return null;

  stage.hidden = false;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch (e) {
    stage.hidden = true;
    return null;
  }

  renderer.domElement.className = 'cl3d-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  viewport.prepend(renderer.domElement);

  const measureSize = () => ({
    w: Math.max(260, renderer.domElement.clientWidth || viewport.clientWidth || 720),
    h: Math.max(240, renderer.domElement.clientHeight || 380),
  });
  const initSize = measureSize();

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(initSize.w, initSize.h, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();

  // 自研晴空柔光摄影棚环境贴图
  const envRT = createSkyStudioEnv(renderer);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 1.05;

  // 明亮有立体雕塑对比的光学三点布光
  const hemi = new THREE.HemisphereLight(0xf6fbff, 0x6eaee4, 0.92);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.75);
  keyLight.position.set(6.5, 10, 7.5);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x3baaf5, 1.35);
  rimLight.position.set(-7.5, 5.0, -6.5);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(0x9fb8ff, 0.55);
  fillLight.position.set(2, -4.5, 6);
  scene.add(fillLight);

  const computeResponsiveFov = (w, h) => {
    const aspect = w / Math.max(1, h);
    // 手机竖屏/窄画布自动温和放宽视场角，确保两侧星体与书塔完整居中不裁边
    if (aspect < 1.35) {
      return Math.min(54, fov + (1.35 - aspect) * 24);
    }
    return fov;
  };

  const camera = new THREE.PerspectiveCamera(computeResponsiveFov(initSize.w, initSize.h), initSize.w / initSize.h, 0.1, 80);
  camera.position.set(...cameraPos);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...target);
  renderer.domElement.style.touchAction = 'pan-y';
  controls.enableDamping = !reducedMotionMQ.matches;
  controls.dampingFactor = 0.065;
  controls.enablePan = false;
  controls.enableZoom = false; // 绝不劫持页面正常滚轮滚动
  controls.rotateSpeed = 0.64;
  if (!allowFullPolar) {
    controls.minPolarAngle = minPolarAngle;
    controls.maxPolarAngle = maxPolarAngle;
  } else {
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = Math.PI - 0.22;
  }
  controls.autoRotate = false;
  controls.autoRotateSpeed = autoRotateSpeed;
  controls.update();

  // 移动端智能触摸方向锁：纵向滑动优先放行页面原生惯性滚动，横向滑动才丝滑旋转 3D 雕塑
  let touchStartX = 0;
  let touchStartY = 0;
  let touchDecided = false;
  let touchPointerId = -1;
  const domEl = renderer.domElement;
  const onTouchDownCap = (e) => {
    if (e.pointerType !== 'touch') return;
    touchPointerId = e.pointerId;
    touchStartX = e.clientX;
    touchStartY = e.clientY;
    touchDecided = false;
    controls.enabled = true;
  };
  const onTouchMoveCap = (e) => {
    if (e.pointerType !== 'touch' || e.pointerId !== touchPointerId || touchDecided) return;
    const dx = Math.abs(e.clientX - touchStartX);
    const dy = Math.abs(e.clientY - touchStartY);
    if (dx + dy < 7) return;
    touchDecided = true;
    if (dy > dx * 1.05) {
      // 用户在上下浏览页面：立刻放弃 3D 拖拽，绝不卡死滚动
      controls.enabled = false;
      isDragging = false;
    }
  };
  const onTouchEndCap = (e) => {
    if (e.pointerType !== 'touch') return;
    touchPointerId = -1;
    touchDecided = false;
    controls.enabled = true;
  };
  domEl.addEventListener('pointerdown', onTouchDownCap, { capture: true, passive: true });
  domEl.addEventListener('pointermove', onTouchMoveCap, { capture: true, passive: true });
  domEl.addEventListener('pointerup', onTouchEndCap, { capture: true, passive: true });
  domEl.addEventListener('pointercancel', onTouchEndCap, { capture: true, passive: true });

  const defaultCamPos = new THREE.Vector3(...cameraPos);
  const defaultTarget = new THREE.Vector3(...target);
  let flight = null;
  let phase = 0;
  const extraCleanups = [];
  const textures = new Set();
  let visible = true;
  let disposed = false;
  let rafId = 0;
  let lastTime = 0;
  let elapsed = 0;
  let onTick = null;
  let onStep = null;
  let playing = !reducedMotionMQ.matches;
  let isDragging = false;
  let isHovering = false;
  let updating = false;
  let settleTime = 0;

  const toggleBtn = stage.querySelector('[data-cl3d-spin]');
  const resetBtn = stage.querySelector('[data-cl3d-reset]');
  const prevBtn = stage.querySelector('[data-cl3d-prev]');
  const nextBtn = stage.querySelector('[data-cl3d-next]');

  function syncSpinBtn() {
    if (!toggleBtn) return;
    toggleBtn.setAttribute('aria-pressed', String(playing));
    toggleBtn.title = playing ? '暂停动画' : '播放动画';
  }
  syncSpinBtn();

  // 球面最短弧相机滑翔
  const offset = new THREE.Vector3();
  const orbit = new THREE.Spherical();
  function flyTo(pos, tgt) {
    const start = new THREE.Spherical().setFromVector3(offset.subVectors(camera.position, controls.target));
    const end = new THREE.Spherical().setFromVector3(offset.subVectors(pos, tgt));
    const delta = end.theta - start.theta;
    end.theta = start.theta + Math.atan2(Math.sin(delta), Math.cos(delta));
    flight = { start, end, from: controls.target.clone(), to: tgt.clone(), progress: 0 };
    phase = 0;
    startLoop();
  }

  function renderFrame(dt = 0) {
    if (disposed) return;
    updating = true;
    const moving = playing && !isDragging && !isHovering && !flight;
    if (moving && autoRotateArc) {
      phase += dt * Math.PI / 30 * autoRotateSpeed / autoRotateArc;
      controls.autoRotateSpeed = autoRotateSpeed * Math.cos(phase);
    } else if (moving) {
      controls.autoRotateSpeed = autoRotateSpeed;
    }
    controls.autoRotate = moving;
    controls.enableDamping = !reducedMotionMQ.matches && !flight && playing;
    controls.dampingFactor = 1 - Math.exp(-Math.max(dt, 1 / 120) * 7.5);
    if (flight) {
      const { from, to, start, end } = flight;
      const t = flight.progress = reducedMotionMQ.matches ? 1 : Math.min(1, flight.progress + dt / 0.72);
      const k = 1 - Math.pow(1 - t, 3); // cubic easeOut
      controls.target.lerpVectors(from, to, k);
      orbit.set(
        THREE.MathUtils.lerp(start.radius, end.radius, k),
        THREE.MathUtils.lerp(start.phi, end.phi, k),
        THREE.MathUtils.lerp(start.theta, end.theta, k),
      );
      camera.position.setFromSpherical(orbit).add(controls.target);
      if (t === 1) flight = null;
    }
    controls.update(dt);
    camera.updateMatrixWorld();
    if (onTick) onTick(elapsed, reducedMotionMQ.matches && !playing ? 0 : dt);
    renderer.render(scene, camera);
    updating = false;
  }

  function loop(now) {
    rafId = 0;
    if (disposed || !visible || document.hidden) return;
    const dt = Math.min(0.06, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    if (playing) elapsed += dt;
    settleTime -= dt;
    renderFrame(dt);
    if (playing || flight || settleTime > 0) rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    if (disposed || !visible || document.hidden || rafId) return;
    lastTime = performance.now();
    rafId = requestAnimationFrame(loop);
  }
  function stopLoop() {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  function requestRender() {
    if (!playing && !reducedMotionMQ.matches) settleTime = 0.45;
    startLoop();
  }

  function onControlsStart() {
    isDragging = true;
    flight = null;
    controls.autoRotate = false;
  }
  function onControlsEnd() {
    isDragging = false;
    requestRender();
  }
  function onControlsChange() {
    if (!updating) requestRender();
  }
  controls.addEventListener('start', onControlsStart);
  controls.addEventListener('end', onControlsEnd);
  controls.addEventListener('change', onControlsChange);

  function setPlaying(next) {
    playing = next;
    controls.autoRotate = false;
    syncSpinBtn();
    startLoop();
  }
  const onToggle = () => setPlaying(!playing);
  const onReset = () => flyTo(defaultCamPos, defaultTarget);
  const onPrev = () => { if (onStep) onStep(-1); };
  const onNext = () => { if (onStep) onStep(1); };
  const onKey = (e) => {
    if (!onStep || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); onStep(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); onStep(1); }
  };

  if (toggleBtn) {
    toggleBtn.addEventListener('click', onToggle);
    extraCleanups.push(() => toggleBtn.removeEventListener('click', onToggle));
  }
  if (resetBtn) {
    resetBtn.addEventListener('click', onReset);
    extraCleanups.push(() => resetBtn.removeEventListener('click', onReset));
  }
  if (prevBtn) {
    prevBtn.addEventListener('click', onPrev);
    extraCleanups.push(() => prevBtn.removeEventListener('click', onPrev));
  }
  if (nextBtn) {
    nextBtn.addEventListener('click', onNext);
    extraCleanups.push(() => nextBtn.removeEventListener('click', onNext));
  }
  stage.addEventListener('keydown', onKey);
  extraCleanups.push(() => stage.removeEventListener('keydown', onKey));

  const ro = new ResizeObserver(() => {
    const { w, h } = measureSize();
    if (disposed || !w || !h) return;
    camera.fov = computeResponsiveFov(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    startLoop();
  });
  ro.observe(renderer.domElement);

  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    stage.classList.toggle('is-in-view', visible);
    if (visible) startLoop();
    else stopLoop();
  });
  io.observe(stage);

  const onVis = () => (document.hidden ? stopLoop() : startLoop());
  const onRMChange = () => setPlaying(!reducedMotionMQ.matches);
  document.addEventListener('visibilitychange', onVis);
  reducedMotionMQ.addEventListener('change', onRMChange);
  document.fonts.ready.then(() => {
    stage.querySelectorAll('.cl3d-tag-pill').forEach((el) => labelSizes.delete(el));
    startLoop();
  });

  const runtime = {
    stage, viewport, labelsWrap, scene, camera, renderer, controls,
    getCanvasSize: measureSize,
    trackTexture: (t) => { textures.add(t); return t; },
    addCleanup: (fn) => extraCleanups.push(fn),
    setHovering: (v) => { isHovering = v; },
    flyTo,
    setOnTick: (fn) => { onTick = fn; },
    setOnStep: (fn) => { onStep = fn; },
    requestRender,
    start: () => {
      renderFrame(0);
      startLoop();
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      stopLoop();
      ro.disconnect();
      io.disconnect();
      stage.classList.remove('is-in-view');
      document.removeEventListener('visibilitychange', onVis);
      reducedMotionMQ.removeEventListener('change', onRMChange);
      controls.removeEventListener('start', onControlsStart);
      controls.removeEventListener('end', onControlsEnd);
      controls.removeEventListener('change', onControlsChange);
      domEl.removeEventListener('pointerdown', onTouchDownCap, { capture: true });
      domEl.removeEventListener('pointermove', onTouchMoveCap, { capture: true });
      domEl.removeEventListener('pointerup', onTouchEndCap, { capture: true });
      domEl.removeEventListener('pointercancel', onTouchEndCap, { capture: true });
      extraCleanups.forEach((fn) => { try { fn(); } catch (_) {} });
      controls.dispose();

      const resources = new Set();
      scene.traverse((obj) => {
        if (obj.geometry) resources.add(obj.geometry);
        if (obj.isInstancedMesh) resources.add(obj);
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if (m.map && m.map !== sharedGlowTex) textures.add(m.map);
            resources.add(m);
          });
        }
      });
      resources.forEach((r) => r.dispose());
      textures.forEach((t) => t.dispose());
      envRT.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      labelsWrap.replaceChildren();
      stage.querySelector('[data-cl3d-years]')?.replaceChildren();
      stage.querySelector('[data-cl3d-rail]')?.replaceChildren();
      renderer.domElement.remove();
    },
  };

  return runtime;
}

/** 通用射线拾取（区分拖拽与点击，支持悬停高亮与触摸轻点） */
function attachPicker(runtime, pickables, { onHover, onClick }) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const dom = runtime.renderer.domElement;
  let downX = 0;
  let downY = 0;
  let downTime = 0;
  let hoveredIdx = -1;

  const hitTest = (e) => {
    const rect = dom.getBoundingClientRect();
    if (!rect.width || !rect.height) return -1;
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, runtime.camera);
    const hits = raycaster.intersectObjects(pickables, false);
    if (!hits.length) return -1;
    const idx = hits[0].object.userData.pickIndex;
    return typeof idx === 'number' ? idx : -1;
  };

  const onMove = (e) => {
    if (e.pointerType === 'touch') return;
    const idx = hitTest(e);
    if (idx !== hoveredIdx) {
      hoveredIdx = idx;
      dom.style.cursor = idx >= 0 ? 'pointer' : '';
      runtime.setHovering(idx >= 0);
      if (onHover) onHover(idx);
      runtime.requestRender();
    }
  };

  const onLeave = () => {
    if (hoveredIdx !== -1) {
      hoveredIdx = -1;
      dom.style.cursor = '';
      runtime.setHovering(false);
      if (onHover) onHover(-1);
      runtime.requestRender();
    }
  };

  const onDown = (e) => {
    downX = e.clientX;
    downY = e.clientY;
    downTime = performance.now();
  };

  const onUp = (e) => {
    const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
    const dt = performance.now() - downTime;
    if (dist > 8 || dt > 520) return;
    const idx = hitTest(e);
    if (idx >= 0 && onClick) {
      onClick(idx);
      runtime.requestRender();
    }
  };

  dom.addEventListener('pointermove', onMove);
  dom.addEventListener('pointerleave', onLeave);
  dom.addEventListener('pointerdown', onDown);
  dom.addEventListener('pointerup', onUp);

  runtime.addCleanup(() => {
    dom.removeEventListener('pointermove', onMove);
    dom.removeEventListener('pointerleave', onLeave);
    dom.removeEventListener('pointerdown', onDown);
    dom.removeEventListener('pointerup', onUp);
  });
}

export {
  PALETTE,
  reducedMotionMQ,
  hexToCss,
  createPlatinumMaterial,
  createCrystalShellMaterial,
  createOpticalGemMaterial,
  createFresnelRimMaterial,
  createGlowSprite,
  createMobileRail,
  createStardust,
  layoutProjectedLabels,
  createSoftDotTexture,
  pulseElement,
  createStageRuntime,
  attachPicker,
};
