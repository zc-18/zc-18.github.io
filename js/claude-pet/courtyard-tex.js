import * as THREE from '../lib/pet/three.module.js';

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

function mulberry32(seed) {
  let s = seed | 0;
  return function () {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let rng = mulberry32(20261203);
export function resetSeed(seed = 20261203) {
  rng = mulberry32(seed);
}
export const rand = (a = 1, b) => (b === undefined ? rng() * a : a + rng() * (b - a));
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = arr => arr[Math.floor(rng() * arr.length)];

export const FONT_KAI = '"LXGW WenKai","KaiTi","STKaiti","Kaiti SC","SimSun","Songti SC","Noto Serif CJK SC",serif';
export const FONT_HEI = '"LXGW WenKai","Microsoft YaHei","PingFang SC","Hiragino Sans GB","Noto Sans CJK SC",sans-serif';

const createdTextures = new Set();
export function disposeCourtyardTextures() {
  for (const tex of createdTextures) tex.dispose();
  createdTextures.clear();
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(canvas, opts = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.anisotropy = opts.aniso || 16;
  createdTextures.add(tex);
  return tex;
}

function upgradeWithImage(tex, canvas, ctx, url, afterDraw) {
  if (typeof Image === 'undefined') return tex;
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    if (!createdTextures.has(tex)) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    if (afterDraw) afterDraw(ctx, canvas.width, canvas.height);
    tex.needsUpdate = true;
  };
  img.src = url;
  return tex;
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function fillVerticalText(ctx, text, x, y, size, font, lineStep = 1.08) {
  ctx.font = `bold ${size}px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  [...text].forEach((ch, idx) => {
    ctx.fillText(ch, x, y + size * (.5 + idx * lineStep));
  });
}

function drawNeonText(ctx, text, x, y, size, glowColor, font = FONT_HEI, vertical = false) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${size}px ${font}`;
  const emit = drawFn => {
    if (vertical) {
      [...text].forEach((ch, idx) => drawFn(ch, x, y + (idx - (text.length - 1) / 2) * size * 1.08));
    } else {
      drawFn(text, x, y);
    }
  };
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = size * .45;
  ctx.fillStyle = glowColor;
  emit((ch, px, py) => ctx.fillText(ch, px, py));
  ctx.shadowBlur = size * .16;
  ctx.fillStyle = glowColor;
  emit((ch, px, py) => ctx.fillText(ch, px, py));
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  emit((ch, px, py) => ctx.fillText(ch, px, py));
}

function paintTex(w, h, fn, opts = {}) {
  const scale = opts.hiRes ? 2 : 1;
  const [c, ctx] = makeCanvas(w * scale, h * scale);
  if (scale !== 1) ctx.scale(scale, scale);
  fn(ctx, w, h);
  return toTexture(c, { clamp: true, ...opts });
}

export function brickTex() {
  const [c, ctx] = makeCanvas(1024, 1024);
  ctx.scale(2, 2);
  ctx.fillStyle = '#9aa5aa';
  ctx.fillRect(0, 0, 512, 512);
  const rows = 12, cols = 4, rh = 512 / rows, cw = 512 / cols, gap = 3;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * cw / 2;
    const jitter = [];
    for (let col = 0; col < cols; col++) jitter.push(rand(-1, 1));
    const darkCol = randInt(0, cols - 1);
    for (let col = -1; col < cols; col++) {
      const idx = (col + cols) % cols;
      const delta = jitter[idx] * 9 - (idx === darkCol ? 15 : 0);
      ctx.fillStyle = `rgb(${(106 + delta) | 0},${(120 + delta) | 0},${(130 + delta) | 0})`;
      const x = col * cw + off + gap / 2, y = r * rh + gap / 2, w = cw - gap, h = rh - gap;
      roundRectPath(ctx, x, y, w, h, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fillRect(x + 2, y + 1, w - 4, 3);
      ctx.fillStyle = 'rgba(0,12,24,0.18)';
      ctx.fillRect(x + 2, y + h - 4, w - 4, 3);
    }
  }
  for (let i = 0; i < 12; i++) {
    const x = rand(512), w = rand(6, 20);
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, 'rgba(18,28,40,0.20)');
    g.addColorStop(1, 'rgba(18,28,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, w, 512);
  }
  return toTexture(c);
}

export function stoneTex() {
  const [c, ctx] = makeCanvas(1024, 1024);
  ctx.fillStyle = '#262b33';
  ctx.fillRect(0, 0, 1024, 1024);
  const rows = 8, rh = 1024 / rows, gap = 6;
  for (let r = 0; r < rows; r++) {
    const cols = r % 2 ? 3 : 4;
    const cw = 1024 / cols, off = (r % 2) * cw / 2;
    const jitter = [];
    for (let col = 0; col < cols; col++) jitter.push(rand(-1, 1));
    const mossIdx = randInt(0, cols - 1);
    for (let col = -1; col < cols; col++) {
      const idx = (col + cols) % cols;
      const delta = jitter[idx] * 11;
      const x = col * cw + off + gap / 2, y = r * rh + gap / 2, w = cw - gap, h = rh - gap;
      ctx.fillStyle = `rgb(${(98 + delta) | 0},${(107 + delta) | 0},${(118 + delta) | 0})`;
      roundRectPath(ctx, x, y, w, h, 5);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.fillRect(x + 3, y + 2, w - 6, 3);
      ctx.fillStyle = 'rgba(0,8,20,0.20)';
      ctx.fillRect(x + 3, y + h - 5, w - 6, 3);
      ctx.fillStyle = 'rgba(0,8,20,0.14)';
      ctx.fillRect(x + w - 4, y + 3, 3, h - 6);
      for (let s = 0; s < 14; s++) {
        ctx.fillStyle = `rgba(${rand() < .5 ? '20,28,40' : '200,210,220'},${rand(.04, .12)})`;
        ctx.beginPath();
        ctx.arc(x + rand(8, w - 8), y + rand(8, h - 8), rand(1.5, 4.5), 0, TAU);
        ctx.fill();
      }
      if (rand() < .3) {
        ctx.strokeStyle = 'rgba(20,26,34,0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        let cx = x + rand(w * .2, w * .8), cy = y + 4;
        ctx.moveTo(cx, cy);
        while (cy < y + h - 6) {
          cx += rand(-16, 16);
          cy += rand(10, 26);
          ctx.lineTo(cx, Math.min(cy, y + h - 4));
        }
        ctx.stroke();
      }
      if (idx === mossIdx) {
        const g = ctx.createRadialGradient(x + w * .5, y + h, 4, x + w * .5, y + h, w * .6);
        g.addColorStop(0, 'rgba(70,110,70,0.38)');
        g.addColorStop(1, 'rgba(70,110,70,0)');
        ctx.save();
        roundRectPath(ctx, x, y, w, h, 5);
        ctx.clip();
        ctx.fillStyle = g;
        ctx.fillRect(x, y, w, h);
        ctx.restore();
      }
    }
  }
  return toTexture(c, { aniso: 16 });
}

export function woodTex() {
  const [c, ctx] = makeCanvas(512, 1024);
  ctx.scale(2, 2);
  ctx.fillStyle = '#ece2d2';
  ctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 44; i++) {
    const x0 = rand(256), lw = rand(1, 4), amp = rand(2, 6), ph = rand(TAU), freq = randInt(1, 2);
    ctx.strokeStyle = `rgba(105,75,50,${rand(.08, .22)})`;
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (let y = 0; y <= 512; y += 16) {
      const px = x0 + Math.sin((y / 512) * TAU * freq + ph) * amp;
      if (y === 0) ctx.moveTo(px, y);
      else ctx.lineTo(px, y);
    }
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(60,40,30,0.30)';
  ctx.fillRect(0, 0, 3, 512);
  ctx.fillRect(128, 0, 2, 512);
  return toTexture(c);
}

export function tileTex() {
  const [c, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = '#667a85';
  ctx.fillRect(0, 0, 128, 256);
  const g = ctx.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0, 'rgba(0,6,14,0.36)');
  g.addColorStop(.5, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(0,6,14,0.36)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);
  ctx.fillStyle = 'rgba(10,18,28,0.60)';
  ctx.fillRect(0, 247, 128, 9);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, 241, 128, 5);
  return toTexture(c);
}

export function plankTex() {
  const [c, ctx] = makeCanvas(1024, 1024);
  ctx.scale(2, 2);
  const rows = 8, rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const d = rand(-10, 10);
    ctx.fillStyle = `rgb(${(172 + d) | 0},${(122 + d) | 0},${(76 + d) | 0})`;
    ctx.fillRect(0, r * rh, 512, rh);
    ctx.fillStyle = 'rgba(60,30,10,0.45)';
    ctx.fillRect(0, r * rh, 512, 3);
    ctx.fillStyle = 'rgba(255,240,210,0.10)';
    ctx.fillRect(0, r * rh + 3, 512, 3);
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = `rgba(90,50,20,${rand(.08, .18)})`;
      ctx.lineWidth = rand(1, 2.5);
      const y0 = r * rh + rand(6, rh - 4);
      ctx.beginPath();
      ctx.moveTo(0, y0);
      for (let x = 0; x <= 512; x += 64) {
        ctx.lineTo(x, y0 + Math.sin((x / 512) * TAU + r) * 2.5);
      }
      ctx.stroke();
    }
    const seam = rand(512);
    ctx.fillStyle = 'rgba(60,30,10,0.45)';
    ctx.fillRect(seam, r * rh, 3, rh);
  }
  return toTexture(c);
}

export function glowTex() {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(.25, 'rgba(255,255,255,0.55)');
  g.addColorStop(.6, 'rgba(255,255,255,0.14)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return toTexture(c, { clamp: true });
}

export function puddleTex(spots) {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 512, 512);
  const toUV = (x, z) => [(x / 32 + .5) * 512, (.5 - z / 32) * 512];
  ctx.globalCompositeOperation = 'lighter';
  const dab = (x, z, r, a) => {
    const [px, py] = toUV(x, z);
    const pr = (r / 32) * 512;
    const g = ctx.createRadialGradient(px, py, pr * .25, px, py, pr);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  };
  for (const item of spots) {
    const s = Array.isArray(item) ? { x: item[0], z: item[1], r: item[2], a: item[3] } : item;
    dab(s.x, s.z, s.r, s.a ?? .9);
    for (let i = 0; i < 7; i++) {
      dab(s.x + rand(-s.r, s.r) * .8, s.z + rand(-s.r, s.r) * .8, s.r * rand(.3, .6), .5);
    }
  }
  return toTexture(c, { clamp: true, data: true });
}

export function plaqueTex(text = '听雨轩') {
  return paintTex(512, 176, (ctx, w, h) => {
    ctx.fillStyle = '#121a2c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d8b25a';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.strokeStyle = 'rgba(216,178,90,0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, w - 40, h - 40);
    ctx.font = `bold 112px ${FONT_KAI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f3d488';
    ctx.fillText(text, w / 2, h / 2 + 6);
  }, { hiRes: true });
}

export function neonTex(text, color, { vertical = false, w = 256, h = 256, size = 150, font = FONT_HEI, sub = '' } = {}) {
  return paintTex(w, h, (ctx, cw, ch) => {
    ctx.clearRect(0, 0, cw, ch);
    drawNeonText(ctx, text, cw / 2, ch / 2 - (sub ? (vertical ? 26 : 22) : 0), size, color, font, vertical);
    if (sub) {
      ctx.font = `bold ${Math.round(size * .2)}px ${FONT_HEI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#fff';
      ctx.fillText(sub, cw / 2, ch - size * .22);
    }
  });
}

export function cupTex(color = '#ffb347') {
  return paintTex(256, 256, ctx => {
    ctx.clearRect(0, 0, 256, 256);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const strokeCup = () => {
      ctx.beginPath();
      ctx.moveTo(64, 112);
      ctx.lineTo(74, 178);
      ctx.quadraticCurveTo(78, 198, 100, 198);
      ctx.lineTo(148, 198);
      ctx.quadraticCurveTo(170, 198, 174, 178);
      ctx.lineTo(184, 112);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(184, 126);
      ctx.quadraticCurveTo(220, 128, 214, 154);
      ctx.quadraticCurveTo(208, 174, 178, 170);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(54, 216);
      ctx.lineTo(194, 216);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(98, 90);
      ctx.quadraticCurveTo(86, 72, 98, 56);
      ctx.quadraticCurveTo(110, 42, 98, 28);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(136, 90);
      ctx.quadraticCurveTo(124, 72, 136, 56);
      ctx.quadraticCurveTo(148, 42, 136, 28);
      ctx.stroke();
    };
    ctx.shadowColor = color;
    ctx.strokeStyle = color;
    ctx.shadowBlur = 26;
    ctx.lineWidth = 9;
    strokeCup();
    ctx.shadowBlur = 10;
    ctx.lineWidth = 7;
    strokeCup();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 3;
    strokeCup();
  });
}

export function holoSignTex() {
  return paintTex(256, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cyan = '#8ff4ff', lilac = '#b9a0ff';
    ctx.strokeStyle = cyan;
    ctx.lineWidth = 5;
    ctx.shadowColor = cyan;
    ctx.shadowBlur = 12;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.beginPath();
    ctx.arc(w / 2, 118, 74, 0, TAU);
    ctx.stroke();
    ctx.shadowBlur = 6;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w / 2, 118, 88, -.4, Math.PI + .4);
    ctx.stroke();
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#eaffff';
    ctx.font = `bold 104px ${FONT_KAI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('茶', w / 2, 122);
    ctx.shadowColor = lilac;
    ctx.fillStyle = '#efe8ff';
    fillVerticalText(ctx, '夜雨茶寮', w / 2, 222, 50, FONT_KAI, 1.12);
    ctx.shadowBlur = 8;
    ctx.fillStyle = cyan;
    ctx.font = `bold 22px ${FONT_HEI}`;
    ctx.fillText('OPEN · 24H', w / 2, 462);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(143,244,255,0.55)';
    for (let i = 0; i < 9; i++) ctx.fillRect(40 + i * 20, 482, 12, 4 + ((i * 7) % 5) * 3);
    ctx.strokeStyle = lilac;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(26, 26); ctx.lineTo(26, 60);
    ctx.moveTo(26, 26); ctx.lineTo(60, 26);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w - 26, h - 26); ctx.lineTo(w - 26, h - 60);
    ctx.moveTo(w - 26, h - 26); ctx.lineTo(w - 60, h - 26);
    ctx.stroke();
  });
}

export function holoScreenTex(kind = 0) {
  return paintTex(384, 640, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cyan = '#7ff0ff', lilac = '#c4a8ff', pink = '#ff9be0';
    ctx.fillStyle = 'rgba(90,150,255,0.10)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = cyan;
    ctx.lineWidth = 4;
    ctx.shadowColor = cyan;
    ctx.shadowBlur = 10;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.shadowBlur = 8;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (kind === 0) {
      ctx.fillStyle = '#eaffff';
      ctx.font = `bold 78px ${FONT_KAI}`;
      ctx.fillText('听雨轩', w / 2, 96);
      ctx.fillStyle = cyan;
      ctx.font = `bold 26px ${FONT_HEI}`;
      ctx.fillText('TEA HOUSE · 茶寮', w / 2, 156);
      ctx.strokeStyle = lilac;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(50, 190);
      ctx.lineTo(w - 50, 190);
      ctx.stroke();
      ctx.fillStyle = '#eaffff';
      ctx.font = `bold 40px ${FONT_KAI}`;
      ctx.fillText('茶 · 茶点 · 听雨', w / 2, 246);
      ctx.strokeStyle = cyan;
      ctx.lineWidth = 3;
      ctx.strokeRect(70, 300, 244, 190);
      ctx.strokeRect(110, 340, 90, 70);
      ctx.strokeRect(214, 340, 62, 110);
      ctx.strokeRect(110, 424, 90, 26);
      ctx.fillStyle = pink;
      ctx.beginPath();
      ctx.arc(192, 470, 9, 0, TAU);
      ctx.fill();
      ctx.fillStyle = cyan;
      ctx.font = `bold 24px ${FONT_HEI}`;
      ctx.fillText('← 听雨轩庭院', 155, 530);
      ctx.fillStyle = lilac;
      ctx.fillText('深巷茶廊 ↑', 278, 560);
      ctx.fillStyle = '#eaffff';
      ctx.font = `bold 30px ${FONT_HEI}`;
      ctx.fillText('营业中  18:00 - 02:00', w / 2, 606);
    } else if (kind === 1) {
      ctx.fillStyle = cyan;
      ctx.font = `bold 30px ${FONT_HEI}`;
      ctx.fillText('夜 · 小雨', w / 2, 70);
      ctx.fillStyle = '#eaffff';
      ctx.font = `bold 120px ${FONT_HEI}`;
      ctx.fillText('12°', w / 2, 170);
      ctx.strokeStyle = lilac;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      for (let i = 0; i < 7; i++) {
        const rx = 90 + i * 34, ry = 262 + (i % 3) * 16;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 12, ry + 38);
        ctx.stroke();
      }
      ctx.fillStyle = '#eaffff';
      ctx.font = `bold 54px ${FONT_KAI}`;
      ctx.fillText('宜煮茶', w / 2, 388);
      ctx.fillStyle = lilac;
      ctx.font = `bold 26px ${FONT_HEI}`;
      ctx.fillText('宜听雨 · 宜逗小狗', w / 2, 450);
      ctx.strokeStyle = cyan;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(60, 500);
      ctx.lineTo(w - 60, 500);
      ctx.stroke();
      ctx.fillStyle = cyan;
      ctx.font = `bold 24px ${FONT_HEI}`;
      ctx.fillText('湿度 96%   风 2 级', w / 2, 540);
      ctx.fillStyle = pink;
      ctx.textAlign = 'right';
      ctx.fillText('信号', w / 2 - 8, 590);
      for (let b = 0; b < 5; b++) {
        const bh = 10 + b * 4;
        ctx.fillStyle = b < 4 ? pink : 'rgba(255,155,224,0.28)';
        ctx.fillRect(w / 2 + 6 + b * 14, 598 - bh, 9, bh);
      }
      ctx.textAlign = 'center';
    } else {
      ctx.fillStyle = pink;
      ctx.font = `bold 34px ${FONT_HEI}`;
      ctx.fillText('新品上市', w / 2, 70);
      ctx.fillStyle = '#eaffff';
      ctx.font = `bold 96px ${FONT_KAI}`;
      ctx.fillText('桂花', w / 2, 170);
      ctx.fillText('乌龙', w / 2, 276);
      ctx.strokeStyle = cyan;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(130, 370); ctx.lineTo(150, 470);
      ctx.lineTo(234, 470); ctx.lineTo(254, 370);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(262, 410, 30, -1.2, 1.2);
      ctx.stroke();
      ctx.strokeStyle = lilac;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(160 + i * 32, 350);
        ctx.bezierCurveTo(150 + i * 32, 330, 172 + i * 32, 318, 160 + i * 32, 298);
        ctx.stroke();
      }
      ctx.fillStyle = '#eaffff';
      ctx.font = `bold 56px ${FONT_HEI}`;
      ctx.fillText('¥ 32', w / 2, 540);
      ctx.fillStyle = cyan;
      ctx.font = `bold 24px ${FONT_HEI}`;
      ctx.fillText('第二杯半价', w / 2, 598);
    }
  }, { hiRes: true });
}

export function holoMenuTex() {
  return paintTex(384, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cyan = '#8ff4ff';
    ctx.fillStyle = 'rgba(80,160,255,0.12)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = cyan;
    ctx.lineWidth = 4;
    ctx.shadowColor = cyan;
    ctx.shadowBlur = 10;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#eaffff';
    ctx.font = `bold 64px ${FONT_KAI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('茶 单', w / 2, 62);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(143,244,255,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(40, 104);
    ctx.lineTo(w - 40, 104);
    ctx.stroke();
    [
      ['龙井', '38'], ['碧螺春', '42'], ['铁观音', '35'],
      ['普洱', '48'], ['桂花糕', '18'], ['茶点拼盘', '26']
    ].forEach(([name, price], idx) => {
      const y = 146 + idx * 54;
      ctx.fillStyle = '#eaffff';
      ctx.font = `bold 34px ${FONT_KAI}`;
      ctx.textAlign = 'left';
      ctx.fillText(name, 44, y);
      ctx.fillStyle = 'rgba(143,244,255,0.5)';
      ctx.font = `bold 20px ${FONT_HEI}`;
      ctx.textAlign = 'right';
      ctx.fillText('¥ ' + price, w - 44, y);
      ctx.fillStyle = 'rgba(143,244,255,0.35)';
      for (let d = 0; d < 12; d++) ctx.fillRect(150 + d * 10, y + 10, 4, 2);
    });
    ctx.fillStyle = cyan;
    ctx.font = `bold 20px ${FONT_HEI}`;
    ctx.textAlign = 'center';
    ctx.fillText('TOUCH TO ORDER · 触控点单', w / 2, h - 34);
  }, { hiRes: true });
}

export function blogBoardTex(room = 'east') {
  const isEast = room === 'east';
  const posts = isEast
    ? [
      ['AI', '#38e8ff', 'PentAGI 渗透智能体'],
      ['AI', '#38e8ff', 'vibecoding之工程化控制'],
      ['AI', '#7cf0c8', 'langchain进阶-Mcp'],
      ['SEC', '#ff7ec4', 'java安全-FastJson1.2.83绕过'],
      ['SEC', '#ff7ec4', 'java安全-CC1进阶'],
      ['SEC', '#ffb86c', 'java安全-shiro550漏洞'],
      ['SEC', '#ffb86c', 'java安全-RMI高版本绕过']
    ]
    : [
      ['AI', '#ffd07a', 'langchain开发-AI私厨实战'],
      ['AI', '#ffd07a', 'vibecoding之项目实战'],
      ['WEB', '#6be8ff', 'Javaweb-Springboot原理篇'],
      ['SYS', '#8af0b4', '学成在线-缓存与锁'],
      ['SYS', '#8af0b4', '学成在线-认证实现'],
      ['SEC', '#ff98b6', 'java安全-JNDI注入'],
      ['SEC', '#ff98b6', '包与依赖管理生态']
    ];
  return paintTex(1024, 768, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    if (isEast) {
      bg.addColorStop(0, '#091428');
      bg.addColorStop(1, '#131d3b');
    } else {
      bg.addColorStop(0, '#1e1612');
      bg.addColorStop(1, '#2b1e16');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle grid lines
    ctx.strokeStyle = isEast ? 'rgba(65,220,255,0.08)' : 'rgba(240,196,120,0.08)';
    ctx.lineWidth = 1;
    for (let x = 48; x < w; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 48; y < h; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

    // Ornate double border
    const borderCol = isEast ? '#4be8ff' : '#e6be6c';
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 6;
    roundRectPath(ctx, 18, 18, w - 36, h - 36, 16);
    ctx.stroke();
    ctx.strokeStyle = isEast ? 'rgba(255,126,196,0.45)' : 'rgba(230,190,108,0.38)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, 32, 32, w - 64, h - 64, 10);
    ctx.stroke();

    // Header
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isEast ? '#7df2ff' : '#f4d38a';
    ctx.font = `bold 24px ${FONT_HEI}`;
    ctx.fillText(isEast ? 'TINGYU BLOG · 安全与AI研报馆' : 'TINGYU STUDY · 暖炉藏经札记', 64, 78);

    ctx.fillStyle = '#fff6e4';
    ctx.font = `bold 52px ${FONT_KAI}`;
    ctx.fillText(isEast ? '东厢 · 技术卷宗榜' : '西厢 · 博文手卷录', 64, 134);

    // Divider line
    const divG = ctx.createLinearGradient(64, 0, w - 64, 0);
    divG.addColorStop(0, borderCol);
    divG.addColorStop(1, 'rgba(255,255,255,0.08)');
    ctx.fillStyle = divG;
    ctx.fillRect(64, 174, w - 128, 3);

    // Article entries
    posts.forEach(([tag, tagCol, title], idx) => {
      const rowY = 224 + idx * 72;
      ctx.fillStyle = isEast ? 'rgba(22, 38, 74, 0.72)' : 'rgba(54, 38, 26, 0.72)';
      roundRectPath(ctx, 64, rowY - 26, w - 128, 56, 10);
      ctx.fill();
      ctx.strokeStyle = isEast ? 'rgba(75,232,255,0.22)' : 'rgba(230,190,108,0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Tag pill
      ctx.fillStyle = tagCol;
      roundRectPath(ctx, 82, rowY - 14, 74, 30, 8);
      ctx.fill();
      ctx.fillStyle = '#091220';
      ctx.font = `bold 18px ${FONT_HEI}`;
      ctx.textAlign = 'center';
      ctx.fillText(tag, 119, rowY + 2);

      // Post title
      ctx.textAlign = 'left';
      ctx.fillStyle = '#f8f2e6';
      ctx.font = `bold 30px ${FONT_HEI}`;
      ctx.fillText(title, 176, rowY + 2);

      // Index
      ctx.textAlign = 'right';
      ctx.fillStyle = isEast ? 'rgba(125,242,255,0.58)' : 'rgba(244,211,138,0.58)';
      ctx.font = `bold 20px ${FONT_HEI}`;
      ctx.fillText('0' + (idx + 1), w - 86, rowY + 2);
    });

    // Footer caption
    ctx.textAlign = 'right';
    ctx.fillStyle = isEast ? '#7df2ff' : '#e6be6c';
    ctx.font = `bold 20px ${FONT_HEI}`;
    ctx.fillText('zc-18.github.io  //  持续更新中', w - 64, h - 50);
  });
}

export function blogPlaqueTex(title = 'CC1利用链', tag = 'SEC', accent = '#5ceeff') {
  return paintTex(512, 160, (ctx, w, h) => {
    ctx.fillStyle = '#18141c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = accent;
    ctx.fillRect(24, 34, 8, h - 68);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = accent;
    ctx.font = `bold 22px ${FONT_HEI}`;
    ctx.fillText(tag + ' · BLOG', 48, 48);
    ctx.fillStyle = '#fff5e4';
    ctx.font = `bold 44px ${FONT_KAI}`;
    ctx.fillText(title, 48, 104);
  });
}

export function blogHoloTex() {
  return paintTex(768, 1024, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cyan = '#80f4ff', gold = '#ffd480';
    ctx.fillStyle = 'rgba(42, 118, 220, 0.14)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = cyan;
    ctx.lineWidth = 6;
    ctx.shadowColor = cyan;
    ctx.shadowBlur = 14;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#efffff';
    ctx.font = `bold 64px ${FONT_KAI}`;
    ctx.fillText('听雨轩 · 博文茶单', w / 2, 92);
    ctx.shadowBlur = 0;
    ctx.fillStyle = gold;
    ctx.font = `bold 28px ${FONT_HEI}`;
    ctx.fillText('SECURITY · AGENT · JAVAWEB', w / 2, 152);
    ctx.fillStyle = 'rgba(128,244,255,0.55)';
    ctx.fillRect(60, 190, w - 120, 3);
    const lines = [
      ['01', 'PentAGI 渗透智能体'],
      ['02', 'FastJson1.2.83绕过'],
      ['03', 'java安全-CC1进阶'],
      ['04', 'langchain进阶-Mcp'],
      ['05', 'vibecoding工程化控制'],
      ['06', 'Springboot原理篇'],
      ['07', '学成在线-缓存与锁'],
      ['08', 'shiro550漏洞分析']
    ];
    lines.forEach(([num, title], i) => {
      const y = 256 + i * 86;
      ctx.textAlign = 'left';
      ctx.fillStyle = gold;
      ctx.font = `bold 30px ${FONT_HEI}`;
      ctx.fillText(num, 64, y);
      ctx.fillStyle = '#efffff';
      ctx.font = `bold 38px ${FONT_KAI}`;
      ctx.fillText(title, 126, y);
      ctx.fillStyle = 'rgba(128,244,255,0.22)';
      ctx.fillRect(64, y + 34, w - 128, 2);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = cyan;
    ctx.font = `bold 26px ${FONT_HEI}`;
    ctx.fillText('雨夜煮茶 · 静读好文', w / 2, h - 54);
  });
}

export function norenTex(ch = '茗') {
  return paintTex(256, 384, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#1c3152');
    g.addColorStop(1, '#12223a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d9b56a';
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.strokeStyle = 'rgba(217,181,106,0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(22, 22, w - 44, h - 44);
    ctx.fillStyle = 'rgba(243,234,216,0.12)';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 72, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#d9b56a';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#f5e6c4';
    ctx.font = `bold 116px ${FONT_KAI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ch, w / 2, h / 2 + 6);
  });
}

export function teaPlaqueTex() {
  return paintTex(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#0a1626';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#4fe6ff';
    ctx.lineWidth = 4;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = '#7ff0ff';
    ctx.font = `bold 20px ${FONT_HEI}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('今日推荐', 18, 30);
    ctx.fillStyle = '#eaffff';
    ctx.font = `bold 44px ${FONT_KAI}`;
    ctx.fillText('桂花乌龙', 18, 78);
    ctx.fillStyle = '#ffb0e6';
    ctx.font = `bold 30px ${FONT_HEI}`;
    ctx.textAlign = 'right';
    ctx.fillText('¥32', w - 16, 80);
  }, { hiRes: true });
}

export function lightboxTex(ch = '茶') {
  return paintTex(256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#dffcff');
    g.addColorStop(1, '#8fe6ff');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#0c3a55';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#0c3a55';
    ctx.font = `bold 170px ${FONT_KAI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ch, w / 2, h / 2 + 10);
  });
}

export function coupletTex(text) {
  return paintTex(96, 512, (ctx, w, h) => {
    ctx.fillStyle = '#b9261d';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e2bd62';
    ctx.lineWidth = 4;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = '#f6dc8e';
    fillVerticalText(ctx, text, w / 2, 26, 58, FONT_KAI, 1.12);
  }, { hiRes: true });
}

export function fuTex() {
  return paintTex(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#c2281f';
    ctx.fillRect(-86, -86, 172, 172);
    ctx.strokeStyle = '#e8c468';
    ctx.lineWidth = 6;
    ctx.strokeRect(-76, -76, 152, 152);
    ctx.restore();
    ctx.fillStyle = '#f6dc8e';
    ctx.font = `bold 120px ${FONT_KAI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('福', w / 2, h / 2 + 6);
  });
}

export function bannerTex(text = '茶', bg = '#27406b') {
  return paintTex(128, 384, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(0, 0, w, 8);
    ctx.fillStyle = '#f3ead8';
    ctx.beginPath();
    ctx.arc(w / 2, 96, 46, 0, TAU);
    ctx.fill();
    ctx.fillStyle = bg;
    ctx.font = `bold 62px ${FONT_KAI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text[0], w / 2, 100);
    ctx.fillStyle = '#f3ead8';
    if (text.length > 1) fillVerticalText(ctx, text.slice(1), w / 2, 164, 50, FONT_KAI, 1.1);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, h - 26, w, 4);
    ctx.fillStyle = '#e8c468';
    for (let i = 0; i < 8; i++) ctx.fillRect(i * 16 + 4, h - 22, 8, 22);
  });
}

export function lanternTex() {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#b81a14');
  g.addColorStop(.5, '#ff5a2a');
  g.addColorStop(1, '#b81a14');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(110,10,10,0.45)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    ctx.moveTo((i * 128) / 12 + 1, 0);
    ctx.lineTo((i * 128) / 12 + 1, 128);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,230,150,0.35)';
  ctx.fillRect(0, 128 * .42, 128, 128 * .16);
  return toTexture(c);
}

export function curtainTex() {
  const [c, ctx] = makeCanvas(128, 256);
  ctx.clearRect(0, 0, 128, 256);
  for (let y = 0; y < 256; y += 5) {
    const d = rand(-12, 12);
    ctx.fillStyle = `rgb(${(196 + d) | 0},${(166 + d) | 0},${(110 + d) | 0})`;
    ctx.fillRect(0, y, 128, 4);
    ctx.fillStyle = 'rgba(70,50,20,0.5)';
    ctx.fillRect(0, y + 4, 128, 1);
  }
  ctx.fillStyle = 'rgba(90,50,30,0.8)';
  ctx.fillRect(18, 0, 3, 256);
  ctx.fillRect(107, 0, 3, 256);
  return toTexture(c);
}

export function vendingTex() {
  return paintTex(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#0b1830';
    ctx.fillRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#19d8ff');
    g.addColorStop(1, '#7a6cff');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, 62);
    ctx.fillStyle = '#04121f';
    ctx.font = `bold 34px ${FONT_HEI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('自动贩卖 24H', w / 2, 32);
    const colors = ['#ff6b8a', '#ffd166', '#6bffb0', '#7fd8ff', '#c9a0ff', '#ff9f5a'];
    for (let r = 0; r < 4; r++) {
      for (let col = 0; col < 4; col++) {
        const x = 20 + col * 56, y = 78 + r * 84;
        ctx.fillStyle = '#e8fbff';
        ctx.fillRect(x, y, 46, 70);
        ctx.fillStyle = colors[(r * 4 + col) % colors.length];
        roundRectPath(ctx, x + 12, y + 10, 22, 40, 5);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.fillRect(x + 15, y + 14, 4, 30);
        ctx.fillStyle = '#0b1830';
        ctx.fillRect(x, y + 54, 46, 16);
        ctx.fillStyle = '#7ff0ff';
        ctx.font = `bold 12px ${FONT_HEI}`;
        ctx.fillText('¥' + (5 + ((r * 3 + col * 5) % 9)), x + 23, y + 63);
      }
    }
    ctx.fillStyle = '#06101f';
    ctx.fillRect(20, 424, 150, 56);
    ctx.strokeStyle = '#19d8ff';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 424, 150, 56);
    ctx.fillStyle = '#19d8ff';
    for (let r = 0; r < 3; r++) {
      for (let col = 0; col < 3; col++) {
        ctx.fillRect(186 + col * 18, 426 + r * 18, 12, 12);
      }
    }
    ctx.fillStyle = '#ff5fb0';
    ctx.fillRect(186, 482, 50, 8);
  }, { hiRes: true });
}

export function posterTex(kind = 0) {
  if (kind === 5) {
    const [c, ctx] = makeCanvas(512, 716);
    const g = ctx.createLinearGradient(0, 0, 0, 716);
    g.addColorStop(0, '#0f2238');
    g.addColorStop(1, '#1d1532');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 716);
    ctx.strokeStyle = '#e8c468';
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, 484, 688);
    ctx.fillStyle = '#7ff0ff';
    ctx.font = `bold 52px ${FONT_KAI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('机灵茶犬', 256, 110);
    ctx.fillStyle = '#f3d488';
    ctx.font = `bold 36px ${FONT_KAI}`;
    ctx.fillText('听雨茶馆 · 雨夜迎客', 256, 610);
    const tex = toTexture(c, { clamp: true });
    return upgradeWithImage(tex, c, ctx, '/img/pet-courtyard/courtyard-poster-pup.webp');
  }
  return paintTex(256, 360, (ctx, w, h) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (kind === 0) {
      ctx.fillStyle = '#8f1f1a';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f3d488';
      ctx.lineWidth = 5;
      ctx.strokeRect(12, 12, w - 24, h - 24);
      ctx.strokeStyle = 'rgba(243,212,136,0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(20, 20, w - 40, h - 40);
      ctx.fillStyle = '#f3d488';
      ctx.font = `bold 88px ${FONT_KAI}`;
      ctx.fillText('夜市', w / 2, 102, w - 48);
      ctx.fillStyle = '#ffe9b0';
      ctx.font = `bold 24px ${FONT_HEI}`;
      ctx.fillText('18:00 - 02:00', w / 2, 186, w - 48);
      ctx.font = `bold 23px ${FONT_KAI}`;
      ctx.fillText('巷内 · 茶 · 伞 · 灯', w / 2, 236, w - 48);
      // Decorative golden lantern emblem with tassel
      ctx.strokeStyle = '#f3d488';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w / 2, 266);
      ctx.lineTo(w / 2, 280);
      ctx.stroke();
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.ellipse(w / 2, 298, 20, 15, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#f3d488';
      ctx.fillRect(w / 2 - 9, 281, 18, 4);
      ctx.fillRect(w / 2 - 9, 312, 18, 4);
      ctx.beginPath();
      ctx.moveTo(w / 2, 316);
      ctx.lineTo(w / 2, 330);
      ctx.stroke();
    } else if (kind === 1) {
      ctx.fillStyle = '#e9e2cf';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1c1c22';
      ctx.font = `bold 104px ${FONT_KAI}`;
      ctx.fillText('修伞', w / 2, 108, w - 36);
      ctx.strokeStyle = '#1c1c22';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(w / 2, 248, 54, Math.PI, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w / 2, 248);
      ctx.lineTo(w / 2, 308);
      ctx.stroke();
      ctx.font = `bold 25px ${FONT_KAI}`;
      ctx.fillText('巷内第三家', w / 2, 334, w - 36);
    } else if (kind === 2) {
      ctx.fillStyle = '#f4f1ea';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#e8913a';
      ctx.beginPath();
      ctx.arc(w / 2, 120, 54, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(w / 2 - 48, 92); ctx.lineTo(w / 2 - 38, 42); ctx.lineTo(w / 2 - 12, 76);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(w / 2 + 48, 92); ctx.lineTo(w / 2 + 38, 42); ctx.lineTo(w / 2 + 12, 76);
      ctx.fill();
      ctx.fillStyle = '#222';
      ctx.beginPath();
      ctx.arc(w / 2 - 20, 116, 6, 0, TAU);
      ctx.arc(w / 2 + 20, 116, 6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#c2281f';
      ctx.font = `bold 78px ${FONT_KAI}`;
      ctx.fillText('寻猫', w / 2, 232, w - 36);
      ctx.fillStyle = '#222';
      ctx.font = `bold 22px ${FONT_KAI}`;
      ctx.fillText('橘色 · 胖 · 爱喝茶', w / 2, 302, w - 36);
    } else if (kind === 3) {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#16c8ff');
      g.addColorStop(1, '#ff4fb8');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(4,10,30,0.75)';
      ctx.fillRect(14, 14, w - 28, h - 28);
      ctx.fillStyle = '#7ff0ff';
      ctx.font = `bold 26px ${FONT_HEI}`;
      ctx.fillText('CYBER TEA', w / 2, 58, w - 44);
      ctx.fillStyle = '#fff';
      ctx.font = `bold 76px ${FONT_KAI}`;
      ctx.fillText('赛博', w / 2, 138, w - 44);
      ctx.fillText('茶饮', w / 2, 224, w - 44);
      ctx.strokeStyle = '#ff9be0';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(96, 276); ctx.lineTo(108, 318);
      ctx.lineTo(148, 318); ctx.lineTo(160, 276);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = '#ff9be0';
      ctx.font = `bold 22px ${FONT_HEI}`;
      ctx.fillText('NEW · 新品', w / 2, 338, w - 44);
    } else {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#ffd84a';
      ctx.beginPath();
      ctx.arc(w / 2, 110, 84, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#1c1c22';
      ctx.beginPath();
      ctx.arc(w / 2 - 28, 96, 10, 0, TAU);
      ctx.arc(w / 2 + 28, 96, 10, 0, TAU);
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#1c1c22';
      ctx.beginPath();
      ctx.arc(w / 2, 116, 44, .25, Math.PI - .25);
      ctx.stroke();
      ctx.fillStyle = '#19d8ff';
      ctx.beginPath();
      ctx.arc(w / 2, 270, 70, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#04121f';
      ctx.font = `bold 96px ${FONT_KAI}`;
      ctx.fillText('茶', w / 2, 276);
    }
  }, { hiRes: true });
}

export function runeTex(seed = 1) {
  return paintTex(512, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 6;
    const h2 = (a, b) => {
      const v = Math.sin(seed * 91.7 + a * 12.9898 + b * 78.233) * 43758.5453;
      return v - Math.floor(v);
    };
    for (let i = 0; i < 9; i++) {
      let x = 20 + h2(i, 1) * 160, y = 16 + h2(i, 2) * (h - 32);
      ctx.beginPath();
      ctx.moveTo(x, y);
      const segs = 3 + Math.floor(h2(i, 3) * 3);
      for (let s = 0; s < segs; s++) {
        if (h2(i, 10 + s) < .5) x += 40 + h2(i, 20 + s) * 70;
        else y += (h2(i, 30 + s) - .5) * 70;
        x = Math.min(w - 20, Math.max(20, x));
        y = Math.min(h - 20, Math.max(16, y));
        ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, TAU);
      ctx.fill();
    }
    ctx.font = `bold 26px ${FONT_HEI}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ['0x7F·A3', '0110 1001', '雨夜 03:12', '链路 98%', 'NODE-07', '茶寮 // 在线'].forEach((line, idx) => {
      ctx.fillText(line, 300, 30 + idx * 38);
    });
  });
}

export function scrollTex() {
  const [c, ctx] = makeCanvas(512, 1024);
  const w = 512, h = 1024;
  ctx.fillStyle = '#efe5cc';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#d9ccab';
  ctx.fillRect(0, 0, w, 52);
  ctx.fillRect(0, h - 52, w, 52);
  [
    ['rgba(70,84,96,0.35)', 500, 120],
    ['rgba(52,66,80,0.55)', 620, 100],
    ['rgba(30,40,52,0.85)', 760, 80]
  ].forEach(([col, base, amp], idx) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 16) {
      const y = base - Math.abs(Math.sin(x * .0105 + idx * 1.7)) * amp - Math.abs(Math.sin(x * .0285 + idx)) * amp * .45;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  });
  ctx.fillStyle = 'rgba(190,60,40,0.85)';
  ctx.beginPath();
  ctx.arc(380, 220, 40, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#2a2a30';
  fillVerticalText(ctx, '夜雨剪烛', 104, 140, 68, FONT_KAI, 1.14);
  ctx.fillStyle = '#b8322a';
  ctx.fillRect(72, 524, 60, 60);
  ctx.strokeStyle = '#5b4630';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  const tex = toTexture(c, { clamp: true, aniso: 8 });
  return upgradeWithImage(tex, c, ctx, '/img/pet-courtyard/courtyard-scroll.webp', (g, cw, ch) => {
    g.strokeStyle = 'rgba(91,70,48,0.65)';
    g.lineWidth = 8;
    g.strokeRect(4, 4, cw - 8, ch - 8);
  });
}

export function cushionTex() {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#1b2b4a';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = '#d9b464';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, 476, 476);
  ctx.strokeStyle = 'rgba(217,180,100,0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, 440, 440);
  ctx.fillStyle = 'rgba(243,212,136,0.22)';
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 4; col++) {
      ctx.beginPath();
      ctx.arc(96 + col * 106, 96 + r * 106, 22, 0, TAU);
      ctx.fill();
    }
  }
  const tex = toTexture(c, { clamp: true, aniso: 8 });
  return upgradeWithImage(tex, c, ctx, '/img/pet-courtyard/courtyard-cushion.webp');
}

export function labelTex() {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#e9dcc0';
  ctx.fillRect(0, 0, 128, 128);
  const cols = ['#b8322a', '#27406b', '#3f7a55', '#c9a23a'];
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = cols[i];
    ctx.fillRect(0, i * 32, 128, 32);
    ctx.fillStyle = '#f3ead8';
    ctx.fillRect(14, i * 32 + 9, 100, 14);
  }
  return toTexture(c);
}

export function roomArtTex(kind = 'east') {
  const isWide = kind === 'east';
  const w = isWide ? 1024 : 768;
  const h = isWide ? 768 : 1024;
  const [c, ctx] = makeCanvas(w, h);
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  if (kind === 'east') {
    bg.addColorStop(0, '#0d1b34');
    bg.addColorStop(1, '#1a2d4c');
  } else if (kind === 'west') {
    bg.addColorStop(0, '#2a1d14');
    bg.addColorStop(1, '#3d281a');
  } else {
    bg.addColorStop(0, '#1c2a30');
    bg.addColorStop(1, '#2b3e42');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(218, 182, 110, 0.72)';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  const tex = toTexture(c, { clamp: true, aniso: 16 });
  const url = kind === 'east'
    ? '/img/pet-courtyard/courtyard-art-east.webp'
    : kind === 'west'
      ? '/img/pet-courtyard/courtyard-art-west.webp'
      : '/img/pet-courtyard/courtyard-art-study.webp';
  return upgradeWithImage(tex, c, ctx, url, (g, cw, ch) => {
    g.strokeStyle = 'rgba(222, 188, 118, 0.52)';
    g.lineWidth = 10;
    g.strokeRect(8, 8, cw - 16, ch - 16);
    g.strokeStyle = 'rgba(24, 18, 12, 0.55)';
    g.lineWidth = 4;
    g.strokeRect(20, 20, cw - 40, ch - 40);
  });
}

export function matTex() {
  const [c, ctx] = makeCanvas(1024, 1024);
  // Warm woven Qingzhu bamboo cooling mat (细编青竹凉席)
  ctx.fillStyle = '#c8aa74';
  ctx.fillRect(0, 0, 1024, 1024);
  // Fine horizontal bamboo slats + alternating herringbone weave highlights
  const slatH = 12;
  for (let y = 0; y < 1024; y += slatH) {
    const row = Math.floor(y / slatH);
    const tone = ((row * 17) % 15) - 7;
    ctx.fillStyle = `rgb(${(206 + tone) | 0},${(176 + tone) | 0},${(122 + tone * .7) | 0})`;
    ctx.fillRect(0, y, 1024, slatH - 2);
    ctx.fillStyle = 'rgba(116,84,42,0.34)';
    ctx.fillRect(0, y + slatH - 2, 1024, 2);
    // Subtle vertical woven silk binding threads
    for (let x = (row % 2) * 24; x < 1024; x += 48) {
      ctx.fillStyle = 'rgba(255,244,214,0.16)';
      ctx.fillRect(x, y + 1, 22, slatH - 4);
      ctx.fillStyle = 'rgba(98,68,32,0.20)';
      ctx.fillRect(x + 22, y + 1, 3, slatH - 2);
    }
  }
  // Longitudinal silk stitching channels across the mat
  for (const sx of [160, 336, 512, 688, 864]) {
    ctx.fillStyle = 'rgba(90,62,34,0.30)';
    ctx.fillRect(sx - 2, 62, 4, 900);
    ctx.fillStyle = 'rgba(232,198,128,0.45)';
    for (let y = 68; y < 956; y += 12) ctx.fillRect(sx - 1, y, 2, 6);
  }
  // Ornate dark indigo-jade silk brocade outer trim (锦缎包边) + gold thread border
  const bdr = 58;
  ctx.fillStyle = '#1b2c46';
  ctx.fillRect(0, 0, 1024, bdr);
  ctx.fillRect(0, 1024 - bdr, 1024, bdr);
  ctx.fillRect(0, 0, bdr, 1024);
  ctx.fillRect(1024 - bdr, 0, bdr, 1024);
  ctx.strokeStyle = '#dfc074';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, 1024 - 36, 1024 - 36);
  ctx.strokeStyle = 'rgba(223,192,116,0.72)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(bdr - 8, bdr - 8, 1024 - (bdr - 8) * 2, 1024 - (bdr - 8) * 2);
  // Corner fretwork medallions
  ctx.strokeStyle = '#e8cc84';
  ctx.lineWidth = 3;
  for (const [cx, cy] of [[30, 30], [994, 30], [30, 994], [994, 994]]) {
    ctx.strokeRect(cx - 10, cy - 10, 20, 20);
  }
  return toTexture(c, { clamp: true, aniso: 16 });
}

let _screenImg = null;
const _screenWaiters = [];
function loadScreenImage(cb) {
  if (typeof Image === 'undefined') return;
  if (_screenImg?.complete && _screenImg.naturalWidth) { cb(_screenImg); return; }
  _screenWaiters.push(cb);
  if (!_screenImg) {
    _screenImg = new Image();
    _screenImg.decoding = 'async';
    _screenImg.onload = () => {
      while (_screenWaiters.length) _screenWaiters.shift()(_screenImg);
    };
    _screenImg.src = '/img/pet-courtyard/courtyard-screen.webp';
  }
}

export function screenPanelTex(panelIndex = 0, totalPanels = 3) {
  const [c, ctx] = makeCanvas(512, 1024);
  // Rich antique gold-silk Qinglv Shanshui fallback painting sliced cleanly per panel
  const g = ctx.createLinearGradient(0, 0, 0, 1024);
  g.addColorStop(0, '#c8a86a');
  g.addColorStop(.52, '#dfca96');
  g.addColorStop(1, '#b69458');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 1024);
  // Subtle woven silk shimmer
  ctx.fillStyle = 'rgba(255,244,210,0.08)';
  for (let y = 0; y < 1024; y += 6) ctx.fillRect(0, y, 512, 2);
  // Continuous blue-green mountain ridges offset by panelIndex
  const phase = panelIndex * 1.45;
  const ridges = [
    ['rgba(46,96,108,0.45)', 540, 130],
    ['rgba(30,78,86,0.68)', 680, 115],
    ['rgba(22,52,58,0.86)', 820, 95]
  ];
  ridges.forEach(([col, base, amp], idx) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, 1024);
    for (let x = 0; x <= 512; x += 16) {
      const u = (panelIndex + x / 512) * 2.2 + idx * 1.1;
      const y = base - Math.abs(Math.sin(u + phase * .3)) * amp - Math.abs(Math.cos(u * 2.1)) * amp * .35;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(512, 1024);
    ctx.closePath();
    ctx.fill();
  });
  if (panelIndex === 1) {
    // Golden full moon on center panel
    ctx.fillStyle = 'rgba(255,244,205,0.88)';
    ctx.beginPath();
    ctx.arc(256, 250, 74, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(130,96,42,0.55)';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 1008);
  const tex = toTexture(c, { clamp: true, aniso: 16 });
  loadScreenImage(img => {
    if (!createdTextures.has(tex)) return;
    const sw = img.naturalWidth / totalPanels;
    const sx = sw * panelIndex;
    ctx.clearRect(0, 0, 512, 1024);
    ctx.drawImage(img, sx, 0, sw, img.naturalHeight, 0, 0, 512, 1024);
    ctx.strokeStyle = 'rgba(196,158,86,0.48)';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 504, 1016);
    tex.needsUpdate = true;
  });
  return tex;
}

export function alleyKioskTex() {
  return paintTex(768, 1024, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#091529');
    bg.addColorStop(1, '#141c3c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    const cyan = '#6cf0ff', gold = '#ffd480', pink = '#ff7ec4';
    ctx.strokeStyle = cyan;
    ctx.lineWidth = 6;
    roundRectPath(ctx, 18, 18, w - 36, h - 36, 18);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,212,128,0.42)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, 32, 32, w - 64, h - 64, 12);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = cyan;
    ctx.font = `bold 26px ${FONT_HEI}`;
    ctx.fillText('EAST ALLEY · 深巷赛博茶廊', w / 2, 86);
    ctx.fillStyle = '#fff5e4';
    ctx.font = `bold 68px ${FONT_KAI}`;
    ctx.fillText('深巷 · 夜茶终端', w / 2, 158);

    ctx.fillStyle = 'rgba(108,240,255,0.45)';
    ctx.fillRect(68, 210, w - 136, 3);

    const cards = [
      ['01', '桂花乌龙冷萃', '¥32', cyan],
      ['02', '明前龙井炭焙', '¥38', gold],
      ['03', '雨夜桂花米糕', '¥18', pink],
      ['04', '赛博琥珀拿铁', '¥28', cyan]
    ];
    cards.forEach(([idx, name, price, acc], i) => {
      const cy = 286 + i * 114;
      ctx.fillStyle = 'rgba(20, 38, 72, 0.78)';
      roundRectPath(ctx, 64, cy - 42, w - 128, 86, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(108,240,255,0.28)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = acc;
      ctx.font = `bold 28px ${FONT_HEI}`;
      ctx.fillText(idx, 90, cy + 2);
      ctx.fillStyle = '#f8f2e6';
      ctx.font = `bold 40px ${FONT_KAI}`;
      ctx.fillText(name, 152, cy + 2);
      ctx.textAlign = 'right';
      ctx.fillStyle = gold;
      ctx.font = `bold 36px ${FONT_HEI}`;
      ctx.fillText(price, w - 90, cy + 2);
    });

    // Bottom status bar with crisp vector signal bars
    ctx.fillStyle = 'rgba(12, 24, 48, 0.85)';
    roundRectPath(ctx, 64, 774, w - 128, 134, 12);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = gold;
    ctx.font = `bold 28px ${FONT_HEI}`;
    ctx.fillText('堂食 · 东巷外带窗均可取茶', 92, 818);
    ctx.fillStyle = cyan;
    ctx.font = `bold 24px ${FONT_HEI}`;
    ctx.fillText('听雨轩节点在线 · 欢迎小狗入巷巡游', 92, 868);
    for (let b = 0; b < 5; b++) {
      ctx.fillStyle = b < 4 ? cyan : 'rgba(108,240,255,0.25)';
      ctx.fillRect(w - 170 + b * 16, 876 - (10 + b * 5), 10, 10 + b * 5);
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,212,128,0.85)';
    ctx.font = `bold 24px ${FONT_HEI}`;
    ctx.fillText('OPEN 18:00 - 02:00  //  深巷茶肆', w / 2, h - 56);
  });
}

export function blogWallTex(variant = 0) {
  return paintTex(768, 448, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const themes = [
      {
        accent: '#68f0ff',
        sub: '#ffd480',
        kicker: 'XIAOCHUAN BLOG // 听雨写代码',
        title: 'Java 安全 · 反序列化笔记',
        tags: ['CC1~CC7 利用链', 'FastJson 绕过', 'Shiro-550 / CB', 'RMI & JNDI'],
        footer: 'zc-18.github.io  ·  雨夜归档'
      },
      {
        accent: '#ff8ad2',
        sub: '#72f2ff',
        kicker: 'AI AGENT // 智能体开发日志',
        title: 'LangChain · PentAGI 实战',
        tags: ['Agent 工具编排', 'MCP 协议进阶', '供应链安全审计', 'Vibe Coding'],
        footer: '听雨轩 · 烟雨古巷节点'
      },
      {
        accent: '#ffd480',
        sub: '#6cf0ff',
        kicker: 'FULLSTACK // 后端架构专栏',
        title: '苍穹外卖 · 学成在线实战',
        tags: ['SpringBoot 原理', 'JavaWeb 底层', '动态代理 & 类加载', '归档笔记 80+'],
        footer: '一壶清茶 · 一段代码'
      }
    ];
    const th = themes[variant % themes.length];
    // Subtle dark-glass holographic backing so text pops crisply over brick walls
    ctx.fillStyle = 'rgba(8, 16, 34, 0.42)';
    roundRectPath(ctx, 14, 14, w - 28, h - 28, 18);
    ctx.fill();

    // Cyber corner brackets
    ctx.strokeStyle = th.accent;
    ctx.lineWidth = 4;
    ctx.shadowColor = th.accent;
    ctx.shadowBlur = 12;
    const b = 36;
    for (const [cx, cy, dx, dy] of [
      [22, 22, 1, 1], [w - 22, 22, -1, 1], [22, h - 22, 1, -1], [w - 22, h - 22, -1, -1]
    ]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * b, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * b);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = th.accent;
    ctx.font = `bold 24px ${FONT_HEI}`;
    ctx.fillText(th.kicker, 48, 66);

    ctx.fillStyle = '#fff6e8';
    ctx.shadowColor = th.accent;
    ctx.shadowBlur = 10;
    ctx.font = `bold 54px ${FONT_KAI}`;
    ctx.fillText(th.title, 48, 134);
    ctx.shadowBlur = 0;

    ctx.fillStyle = th.accent;
    ctx.globalAlpha = .45;
    ctx.fillRect(48, 176, w - 96, 2);
    ctx.globalAlpha = 1;

    // 2x2 crisp blog topic badges
    th.tags.forEach((tag, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const bx = 48 + col * 342;
      const by = 204 + row * 72;
      ctx.fillStyle = 'rgba(18, 36, 68, 0.62)';
      roundRectPath(ctx, bx, by, 324, 54, 10);
      ctx.fill();
      ctx.strokeStyle = col === row ? th.accent : th.sub;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#f5f2ea';
      ctx.font = `bold 26px ${FONT_HEI}`;
      ctx.fillText('▸ ' + tag, bx + 18, by + 28);
    });

    ctx.fillStyle = th.sub;
    ctx.font = `bold 22px ${FONT_HEI}`;
    ctx.fillText(th.footer, 48, h - 48);
  }, { hiRes: true });
}

export function secretMandalaTex() {
  const [c, ctx] = makeCanvas(1024, 1024);
  const cx = 512, cy = 512;
  const g = ctx.createRadialGradient(cx, cy, 40, cx, cy, 512);
  g.addColorStop(0, '#11224a');
  g.addColorStop(.55, '#0b1530');
  g.addColorStop(1, '#060b1c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 1024);
  for (const [r, col, lw] of [[470, '#35e8ff', 4], [430, '#f3d488', 2.5], [340, '#8a5cff', 3], [220, '#35e8ff', 2.5], [120, '#ffcf70', 3]]) {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.stroke();
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    ctx.strokeStyle = i % 2 ? 'rgba(53,232,255,0.45)' : 'rgba(243,212,136,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 120, cy + Math.sin(a) * 120);
    ctx.lineTo(cx + Math.cos(a) * 470, cy + Math.sin(a) * 470);
    ctx.stroke();
  }
  const tex = toTexture(c, { clamp: true });
  return upgradeWithImage(tex, c, ctx, '/img/pet-courtyard/courtyard-secret-mandala.webp');
}

export function secretMuralTex() {
  const [c, ctx] = makeCanvas(1024, 682);
  const g = ctx.createLinearGradient(0, 0, 1024, 682);
  g.addColorStop(0, '#091532');
  g.addColorStop(.5, '#13244b');
  g.addColorStop(1, '#1a1638');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 682);
  ctx.strokeStyle = '#ffcf70';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, 988, 646);
  const tex = toTexture(c, { clamp: true });
  return upgradeWithImage(tex, c, ctx, '/img/pet-courtyard/courtyard-secret-mural.webp');
}

export function friendAvatarTex(key, name, accent = '#35e8ff') {
  const [c, ctx] = makeCanvas(512, 512);
  const drawFrame = img => {
    ctx.clearRect(0, 0, 512, 512);
    const cx = 256, cy = 256, r = 216;
    // Soft luminous outer aura
    const aura = ctx.createRadialGradient(cx, cy, r - 8, cx, cy, 254);
    aura.addColorStop(0, accent);
    aura.addColorStop(.55, 'rgba(53,232,255,0.28)');
    aura.addColorStop(1, 'rgba(53,232,255,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, 254, 0, TAU);
    ctx.fill();

    // Circular clipped avatar portrait
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.clip();
    if (img) {
      ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2);
    } else {
      const bg = ctx.createLinearGradient(0, 0, 512, 512);
      bg.addColorStop(0, '#102246');
      bg.addColorStop(1, '#1f1640');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 512);
      ctx.fillStyle = '#fff4df';
      ctx.font = `bold 132px ${FONT_KAI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((name || '?').slice(0, 2), cx, cy + 8);
    }
    // Subtle inner rim vignette for crisp polish
    const vig = ctx.createRadialGradient(cx, cy, r * .72, cx, cy, r);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(6,12,28,0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.restore();

    // Double cyber-gold ornate circular bezel
    ctx.strokeStyle = '#ffcf70';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.setLineDash([28, 12]);
    ctx.beginPath();
    ctx.arc(cx, cy, r + 18, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);

    // 4 cardinal jewel dots
    ctx.fillStyle = '#fff4df';
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * (r + 18), cy + Math.sin(a) * (r + 18), 6, 0, TAU);
      ctx.fill();
    }
  };

  drawFrame(null);
  const tex = toTexture(c, { clamp: true });
  if (typeof Image !== 'undefined' && key) {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (!createdTextures.has(tex)) return;
      drawFrame(img);
      tex.needsUpdate = true;
    };
    img.src = `/img/pet-courtyard/friends/${key}.webp`;
  }
  return tex;
}

export function friendNameplateTex(name, desc, accent = '#35e8ff') {
  return paintTex(512, 160, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(8, 15, 34, 0.84)';
    roundRectPath(ctx, 10, 10, w - 20, h - 20, 20);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,207,112,0.55)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, 18, 18, w - 36, h - 36, 14);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff5e0';
    ctx.shadowColor = accent;
    ctx.shadowBlur = 10;
    ctx.font = `bold 44px ${FONT_KAI}`;
    ctx.fillText(name, w / 2, 62, w - 64);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#a8d8f0';
    ctx.font = `bold 24px ${FONT_HEI}`;
    ctx.fillText(desc || '点击前往友链 ↗', w / 2, 114, w - 64);
  }, { hiRes: true });
}

export function gachaponTex() {
  return paintTex(320, 140, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#122048');
    g.addColorStop(1, '#261442');
    ctx.fillStyle = g;
    roundRectPath(ctx, 4, 4, w - 8, h - 8, 14);
    ctx.fill();
    ctx.strokeStyle = '#ffcf70';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7ff0ff';
    ctx.font = `bold 24px ${FONT_HEI}`;
    ctx.fillText('CYBER GACHAPON', w / 2, 38, w - 30);
    ctx.fillStyle = '#ffdf88';
    ctx.font = `bold 44px ${FONT_KAI}`;
    ctx.fillText('听雨祈运机', w / 2, 92, w - 30);
  }, { hiRes: true });
}

export const TEXTURES = {
  FONT_HEI, FONT_KAI,
  brickTex, stoneTex, woodTex, tileTex, plankTex, matTex, glowTex, puddleTex,
  lanternTex, curtainTex, labelTex, plaqueTex, neonTex, cupTex,
  holoSignTex, holoScreenTex, holoMenuTex, teaPlaqueTex, lightboxTex,
  blogBoardTex, blogPlaqueTex, blogHoloTex, blogWallTex, norenTex, roomArtTex,
  screenPanelTex, alleyKioskTex,
  secretMandalaTex, secretMuralTex, friendAvatarTex, friendNameplateTex, gachaponTex,
  coupletTex, fuTex, bannerTex, vendingTex, posterTex, runeTex,
  scrollTex, cushionTex
};
