import * as THREE from '../lib/pet/three.module.js';
import { mergeGeometries } from '../lib/pet/BufferGeometryUtils.js';
import { TAU, DEG, rand, randInt, pick } from './courtyard-tex.js';

export { TAU, DEG, rand, randInt, pick };

export const clampVal = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerpVal = (a, b, t) => a + (b - a) * t;
export const smoothstepVal = (e0, e1, x) => {
  const t = clampVal((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

const _col = new THREE.Color();
const _hsl = { h: 0, s: 0, l: 0 };

export function rgbArr(hex, mul = 1) {
  if (Array.isArray(hex)) return [hex[0] * mul, hex[1] * mul, hex[2] * mul];
  _col.set(hex);
  return [_col.r * mul, _col.g * mul, _col.b * mul];
}

export function scaleLightness(hex, factor) {
  _col.set(hex);
  _col.getHSL(_hsl);
  _col.setHSL(_hsl.h, _hsl.s, clampVal(_hsl.l * factor, 0, 1));
  return _col.getHex();
}

function fillVertexColor(geo, col, mul = 1) {
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  let r = 1, g = 1, b = 1;
  if (col !== undefined) {
    if (Array.isArray(col)) [r, g, b] = col;
    else { _col.set(col); r = _col.r; g = _col.g; b = _col.b; }
  }
  for (let i = 0; i < count; i++) {
    arr[i * 3] = r * mul;
    arr[i * 3 + 1] = g * mul;
    arr[i * 3 + 2] = b * mul;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function mapVertexColor(geo, fn) {
  const pos = geo.attributes.position;
  const count = pos.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const out = fn(pos.getX(i), pos.getY(i), pos.getZ(i));
    let r = 1, g = 1, b = 1;
    if (out !== undefined) {
      if (Array.isArray(out)) [r, g, b] = out;
      else { _col.set(out); r = _col.r; g = _col.g; b = _col.b; }
    }
    arr[i * 3] = r;
    arr[i * 3 + 1] = g;
    arr[i * 3 + 2] = b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

export function composeMatrix(x, y, z, opts = {}) {
  const euler = new THREE.Euler(opts.rx || 0, opts.ry || 0, opts.rz || 0, 'YXZ');
  const quat = new THREE.Quaternion().setFromEuler(euler);
  const s = opts.s === undefined ? [1, 1, 1] : typeof opts.s === 'number' ? [opts.s, opts.s, opts.s] : opts.s;
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), quat, new THREE.Vector3(s[0], s[1], s[2]));
}

function boxProjectUV(geo, scale) {
  const pos = geo.attributes.position, nrm = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i)), nz = Math.abs(nrm.getZ(i));
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    if (ny >= .7) uv.setXY(i, px / scale, pz / scale);
    else if (nx > nz) uv.setXY(i, pz / scale, py / scale);
    else uv.setXY(i, px / scale, py / scale);
  }
  return geo;
}

function polylinePath(pts) {
  const path = new THREE.CurvePath();
  for (let i = 0; i < pts.length - 1; i++) {
    path.add(new THREE.LineCurve3(new THREE.Vector3(...pts[i]), new THREE.Vector3(...pts[i + 1])));
  }
  return path;
}

export function buildTaperTube(points, radiusFn, radial = 6) {
  const pts = points.map(p => (p.isVector3 ? p : new THREE.Vector3(...p)));
  const n = pts.length;
  const pos = [], nrm = [], uv = [], idx = [];
  const upRef = new THREE.Vector3(0, 1, 0);
  let prevN = null;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const tang = (i === 0 ? pts[1].clone().sub(pts[0]) : i === n - 1 ? pts[n - 1].clone().sub(pts[n - 2]) : pts[i + 1].clone().sub(pts[i - 1])).normalize();
    let normal = prevN ? prevN.clone().sub(tang.clone().multiplyScalar(prevN.dot(tang))).normalize() : null;
    if (!normal || normal.lengthSq() < .5) {
      normal = Math.abs(tang.y) > .9 ? new THREE.Vector3(1, 0, 0) : upRef.clone();
      normal.sub(tang.clone().multiplyScalar(normal.dot(tang))).normalize();
    }
    prevN = normal;
    const binorm = new THREE.Vector3().crossVectors(tang, normal).normalize();
    const r = radiusFn(t);
    for (let j = 0; j <= radial; j++) {
      const ang = (j / radial) * TAU;
      const dir = normal.clone().multiplyScalar(Math.cos(ang)).add(binorm.clone().multiplyScalar(Math.sin(ang)));
      pos.push(pts[i].x + dir.x * r, pts[i].y + dir.y * r, pts[i].z + dir.z * r);
      nrm.push(dir.x, dir.y, dir.z);
      uv.push(j / radial, t);
    }
  }
  const ring = radial + 1;
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * ring + j, b = a + 1, c = a + ring, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

function buildRoofCapPrism(width, height, len) {
  const hw = width / 2, hl = len / 2;
  const v = [
    [-hl, 0, hw], [-hl, 0, -hw], [-hl, height, 0],
    [hl, 0, hw], [hl, 0, -hw], [hl, height, 0]
  ];
  const faces = [[0, 2, 1], [3, 4, 5], [0, 3, 5], [0, 5, 2], [1, 2, 5], [1, 5, 4], [0, 1, 4], [0, 4, 3]];
  const pos = [];
  for (const f of faces) for (const k of f) pos.push(...v[k]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  geo.computeVertexNormals();
  return geo;
}

export class GeometryBatcher {
  constructor() {
    this.groups = new Map();
  }

  add(matKey, geo, opts = {}) {
    let g = geo;
    if (geo.index) {
      g = geo.toNonIndexed();
      if (opts.disposeSrc !== false) geo.dispose();
    } else if (g === geo) {
      g = geo.clone();
      if (opts.disposeSrc !== false) geo.dispose();
    }
    for (const attr of Object.keys(g.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') g.deleteAttribute(attr);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    if (opts.byLocal) mapVertexColor(g, opts.by);
    if (opts.m) g.applyMatrix4(opts.m);
    if (opts.uv) boxProjectUV(g, opts.uv);
    if (!opts.byLocal) {
      if (opts.by) mapVertexColor(g, opts.by);
      else fillVertexColor(g, opts.color, opts.mul);
    }
    let list = this.groups.get(matKey);
    if (!list) {
      list = [];
      this.groups.set(matKey, list);
    }
    list.push(g);
    return g;
  }

  box(mat, w, h, d, x, y, z, opts = {}) {
    const geo = new THREE.BoxGeometry(w, h, d, opts.sx || 1, opts.sy || 1, opts.sz || 1);
    return this.add(mat, geo, { ...opts, m: composeMatrix(x, y + h / 2, z, opts) });
  }

  cyl(mat, rt, rb, h, x, y, z, opts = {}) {
    const geo = new THREE.CylinderGeometry(rt, rb, h, opts.seg || 10, opts.hseg || 1, !!opts.open);
    const cy = (opts.rx || opts.rz) ? y : y + h / 2;
    return this.add(mat, geo, { ...opts, m: composeMatrix(x, cy, z, opts) });
  }

  cone(mat, r, h, x, y, z, opts = {}) {
    const geo = new THREE.ConeGeometry(r, h, opts.seg || 10, 1, !!opts.open);
    return this.add(mat, geo, { ...opts, m: composeMatrix(x, y + h / 2, z, opts) });
  }

  sph(mat, r, x, y, z, opts = {}) {
    const geo = new THREE.SphereGeometry(r, opts.seg || 10, opts.rings || 7);
    return this.add(mat, geo, { ...opts, m: composeMatrix(x, y, z, opts) });
  }

  lathe(mat, profile, x, y, z, opts = {}) {
    const geo = new THREE.LatheGeometry(profile.map(([px, py]) => new THREE.Vector2(px, py)), opts.seg || 12);
    return this.add(mat, geo, { ...opts, m: composeMatrix(x, y, z, opts) });
  }

  plane(mat, w, h, x, y, z, opts = {}) {
    const geo = new THREE.PlaneGeometry(w, h);
    return this.add(mat, geo, { ...opts, m: composeMatrix(x, y, z, opts) });
  }

  disc(mat, r, x, y, z, opts = {}) {
    const geo = new THREE.CircleGeometry(r, opts.seg || 16);
    return this.add(mat, geo, { ...opts, m: composeMatrix(x, y, z, { rx: -Math.PI / 2, ...opts }) });
  }

  torus(mat, r, tube, x, y, z, opts = {}) {
    const geo = new THREE.TorusGeometry(r, tube, opts.rseg || 6, opts.seg || 16, opts.arc || TAU);
    return this.add(mat, geo, { ...opts, m: composeMatrix(x, y, z, opts) });
  }

  tube(mat, pts, r, opts = {}) {
    const vecs = pts.map(p => (p.isVector3 ? p : new THREE.Vector3(...p)));
    const curve = opts.linear ? polylinePath(pts) : new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', .5);
    const geo = new THREE.TubeGeometry(curve, opts.tseg || Math.max(4, pts.length * 5), r, opts.rseg || 5, false);
    return this.add(mat, geo, { ...opts, m: opts.m || null });
  }

  beam(mat, p0, p1, thick = .05, opts = {}) {
    const a = new THREE.Vector3(...p0), b = new THREE.Vector3(...p1);
    const len = a.distanceTo(b);
    const geo = new THREE.BoxGeometry(opts.t2 || thick, len, thick);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5), q, new THREE.Vector3(1, 1, 1));
    return this.add(mat, geo, { ...opts, m });
  }

  build(parent, materials) {
    const out = {};
    for (const [key, geos] of this.groups) {
      const spec = materials[key];
      if (!spec) throw new Error('Unregistered courtyard material: ' + key);
      const merged = mergeGeometries(geos, false);
      const mesh = new THREE.Mesh(merged, spec.mat);
      mesh.castShadow = spec.cast !== false;
      mesh.receiveShadow = spec.receive !== false;
      if (spec.noOutline) mesh.layers.set(1);
      if (spec.order !== undefined) mesh.renderOrder = spec.order;
      mesh.name = 'batch:' + key;
      parent.add(mesh);
      out[key] = mesh;
      for (const g of geos) g.dispose();
    }
    this.groups.clear();
    return out;
  }
}

export const LAYOUT = {
  B: 16,
  chan: { x0: 14.6, x1: 15.8 },
  wall: { x0: -13, x1: 9.5, z0: -13, z1: 6.5, t: .5, h: 3 },
  hall: { x0: -12.5, x1: 4.5, z0: -13, z1: -6, floor: .4, top: 4.45, ridge: 6.9 },
  east: { x0: 4.5, x1: 9.5, z0: -5.2, z1: 4.5, floor: .3, top: 3.6, ridge: 5.3 },
  west: { x0: -13, x1: -8, z0: -5.2, z1: 4, floor: .3, top: 3.4, ridge: 5 },
  gate: { x0: -3.95, x1: .45, cx: -1.75 },
  puddles: [
    [-1.75, -2.6, 2.3], [-5.6, -3.6, 1.7], [1.6, 1.4, 1.9], [-5, 3.6, 1.6],
    [-1.75, 5, 1.4], [2.6, -3.8, 1.2], [-1.75, 9.6, 2.3], [3.6, 8.7, 1.7],
    [-9, 10.6, 2.1], [12, 11.4, 2.5], [6, 12.4, 1.9], [-13, 12.2, 1.7],
    [-5.5, 13, 1.4], [12, 3, 1.5], [12.2, -4.2, 1.7], [11.8, -10, 1.4],
    [11.6, -14.2, 1.3], [-14.5, 2, 1.3], [2, -14.5, 1.6], [-6, -14.6, 1.3],
    [7, -14.6, 1.2]
  ]
};

export const PALETTE = {
  woodD: 5911335,
  woodM: 8014384,
  woodL: 11569758,
  red: 9056036,
  redBright: 13120043,
  stone: 9410718,
  stoneD: 7107964,
  bamboo: 12096602,
  paper: 15721932,
  gold: 14267482,
  metal: 1843760,
  clay: 10111538,
  celadon: 10470345,
  white: 15265520,
  tea: 7049034
};

export const BOOK_COLORS = [2572395, 9056036, 4156239, 13214302, 5982827, 14275264, 3104623];
export const GRAIN_COLORS = [9067054, 12597547, 14266970, 7049034, 15260080, 8014384];

export function frameAt(x, y, z, ry = 0) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const baseP = (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
  const make = (P, curRy, curRx) => {
    const rot = o => (curRx ? { ...o, ry: curRy + (o.ry || 0), rx: (o.rx || 0) + curRx } : { ...o, ry: curRy + (o.ry || 0) });
    return {
      P,
      ry: curRy,
      box(B, m, w, h, d, lx, ly, lz, o = {}) { const p = P(lx, ly, lz); return B.box(m, w, h, d, p[0], p[1], p[2], rot(o)); },
      cyl(B, m, rt, rb, h, lx, ly, lz, o = {}) { const p = P(lx, ly, lz); return B.cyl(m, rt, rb, h, p[0], p[1], p[2], rot(o)); },
      cone(B, m, r, h, lx, ly, lz, o = {}) { const p = P(lx, ly, lz); return B.cone(m, r, h, p[0], p[1], p[2], rot(o)); },
      sph(B, m, r, lx, ly, lz, o = {}) { const p = P(lx, ly, lz); return B.sph(m, r, p[0], p[1], p[2], rot(o)); },
      lathe(B, m, prof, lx, ly, lz, o = {}) { const p = P(lx, ly, lz); return B.lathe(m, prof, p[0], p[1], p[2], rot(o)); },
      plane(B, m, w, h, lx, ly, lz, o = {}) { const p = P(lx, ly, lz); return B.plane(m, w, h, p[0], p[1], p[2], rot(o)); },
      disc(B, m, r, lx, ly, lz, o = {}) { const p = P(lx, ly, lz); return B.disc(m, r, p[0], p[1], p[2], rot(o)); },
      torus(B, m, r, tube, lx, ly, lz, o = {}) { const p = P(lx, ly, lz); return B.torus(m, r, tube, p[0], p[1], p[2], rot(o)); },
      beam(B, m, a, b, th, o = {}) { return B.beam(m, P(...a), P(...b), th, o); },
      taper(B, m, pts, rFn, o = {}) { return B.add(m, buildTaperTube(pts.map(pt => P(...pt)), rFn, o.radial || 6), o); },
      tube(B, m, pts, r, o = {}) { return B.tube(m, pts.map(pt => P(...pt)), r, o); },
      m(lx = 0, ly = 0, lz = 0, o = {}) { const p = P(lx, ly, lz); return composeMatrix(p[0], p[1], p[2], rot(o)); },
      tilt(rx) {
        const cr = Math.cos(rx), sr = Math.sin(rx);
        return make((lx, ly, lz) => P(lx, ly * cr - lz * sr, ly * sr + lz * cr), curRy, rx);
      },
      shift(dx, dy, dz) {
        return make((lx, ly, lz) => P(lx + dx, ly + dy, lz + dz), curRy, curRx);
      }
    };
  };
  return make(baseP, ry, 0);
}

export function tiledPlane(w, h, ru, rv) {
  const geo = new THREE.PlaneGeometry(w, h);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv);
  return geo;
}

export function wallGradient(topHex = 0xffffff, botHex = 6265438, damp = 1) {
  const top = rgbArr(topHex), bot = rgbArr(botHex);
  return (_x, y) => {
    const shade = .66 + .34 * smoothstepVal(0, 1.5, y);
    const moss = (1 - smoothstepVal(.05, .75, y)) * .42 * damp;
    return [
      lerpVal(top[0] * shade, bot[0] * .7, moss),
      lerpVal(top[1] * shade, bot[1] * .7, moss),
      lerpVal(top[2] * shade, bot[2] * .7, moss)
    ];
  };
}

export function buildWallRun(B, mat, x0, z0, x1, z1, y0, y1, thick, opts = {}) {
  const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  const len = Math.abs(alongX ? x1 - x0 : z1 - z0);
  const dir = Math.sign(alongX ? x1 - x0 : z1 - z0);
  const openings = (opts.open || []).slice().sort((a, b) => a.a - b.a);
  const emit = (a, b, ya, yb) => {
    if (b - a < .001 || yb - ya < .001) return;
    const mid = ((a + b) / 2) * dir;
    const cx = alongX ? x0 + mid : x0;
    const cz = alongX ? z0 : z0 + mid;
    B.box(mat, alongX ? b - a : thick, yb - ya, alongX ? thick : b - a, cx, ya, cz, {
      ...opts,
      sy: Math.max(1, Math.round((yb - ya) / .7))
    });
  };
  let cur = 0;
  for (const op of openings) {
    emit(cur, op.a, y0, y1);
    emit(op.a, op.b, y0, op.y0);
    emit(op.a, op.b, op.y1, y1);
    cur = op.b;
  }
  emit(cur, len, y0, y1);
}

export function buildWallCap(B, x0, z0, x1, z1, y, thick, opts = {}) {
  const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  const len = Math.abs(alongX ? x1 - x0 : z1 - z0);
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const ry = alongX ? 0 : Math.PI / 2;
  const color = opts.color ?? 5596783;
  B.add('paint', buildRoofCapPrism(thick + .34, .24, len + .1), { m: composeMatrix(cx, y, cz, { ry }), color, mul: .9 });
  B.box('paint', len + .14, .1, .14, cx, y + .2, cz, { ry, color: 4148565 });
}

export function buildCurvedRoof(B, cfg) {
  const {
    cx, cz, len, halfF, halfB, eaveF, eaveB, ridgeH,
    ry = 0, pitch = .5, liftF = .5, liftB = .5,
    corr = .075, th = .14, tileColor = [.86, 1, 1.08],
    eaves = null, drops = true
  } = cfg;
  const matM = composeMatrix(cx, 0, cz, { ry });
  const c = Math.cos(ry), s = Math.sin(ry);
  const toWorld = p => [cx + p[0] * c + p[2] * s, p[1], cz - p[0] * s + p[2] * c];
  const cols = Math.max(2, Math.round(len / pitch));
  const segU = 6;
  const slopes = [
    { s: halfF, e: eaveF, sg: 1, lf: liftF },
    { s: halfB, e: eaveB, sg: -1, lf: liftB }
  ];
  const surf = (u, v, sl) => {
    const corner = Math.max(0, (Math.abs(u) - .45) / .55);
    const sag = .42 * v + .58 * (1 - Math.pow(1 - v, 1.7));
    const y = ridgeH - (ridgeH - sl.e) * sag + sl.lf * corner * corner * Math.pow(v, 2.4);
    const z = sl.sg * sl.s * v * (1 + .045 * corner * corner * v);
    return [(u * len) / 2, y, z];
  };
  const baseCol = rgbArr(tileColor);
  for (const sl of slopes) {
    const span = Math.hypot(sl.s, ridgeH - sl.e);
    const rows = Math.max(3, Math.round(span / .42));
    const pos = [], uv = [], col = [], idx = [];
    let vBase = 0;
    for (let ci = 0; ci < cols; ci++) {
      const u0 = -1 + (2 * ci) / cols, u1 = -1 + (2 * (ci + 1)) / cols;
      for (let ri = 0; ri < rows; ri++) {
        const v0 = ri / rows, v1 = (ri + 1) / rows;
        const mul = rand(.84, 1.1), tint = rand(-.05, .05);
        for (let pass = 0; pass < 2; pass++) {
          for (let k = 0; k <= segU; k++) {
            const f = k / segU;
            const pt = surf(lerpVal(u0, u1, f), pass ? v1 : v0, sl);
            pos.push(pt[0], pt[1] + corr * Math.sin(Math.PI * f) + (pass ? .03 : 0), pt[2]);
            uv.push(f, pass ? 0 : 1);
            col.push(mul * (baseCol[0] + tint), mul * (baseCol[1] + tint * .5), mul * baseCol[2]);
          }
        }
        const stride = segU + 1;
        for (let k = 0; k < segU; k++) {
          const a = vBase + k, b = a + 1, cc = vBase + stride + k, d = cc + 1;
          if (sl.sg > 0) idx.push(a, cc, b, b, cc, d);
          else idx.push(a, b, cc, b, d, cc);
        }
        vBase += stride * 2;
      }
    }
    const tileGeo = new THREE.BufferGeometry();
    tileGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    tileGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    tileGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    tileGeo.setIndex(idx);
    tileGeo.computeVertexNormals();
    B.add('tile', tileGeo, { m: matM });

    const uPos = [], uIdx = [];
    for (let ui = 0; ui <= 14; ui++) {
      for (let vi = 0; vi <= 7; vi++) {
        const pt = surf(-1 + (2 * ui) / 14, vi / 7, sl);
        uPos.push(pt[0], pt[1] - th, pt[2]);
      }
    }
    for (let ui = 0; ui < 14; ui++) {
      for (let vi = 0; vi < 7; vi++) {
        const a = ui * 8 + vi, b = a + 1, cc = a + 8, d = cc + 1;
        if (sl.sg > 0) uIdx.push(a, b, cc, b, d, cc);
        else uIdx.push(a, cc, b, b, cc, d);
      }
    }
    const underGeo = new THREE.BufferGeometry();
    underGeo.setAttribute('position', new THREE.Float32BufferAttribute(uPos, 3));
    underGeo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((uPos.length / 3) * 2), 2));
    underGeo.setIndex(uIdx);
    underGeo.computeVertexNormals();
    B.add('wood', underGeo, { m: matM, color: 4863272 });

    for (let ci = 0; ci <= cols; ci++) {
      const u = -1 + (2 * ci) / cols;
      const tip = surf(u, 1, sl);
      const cap = toWorld([tip[0], tip[1] + .035, tip[2] + sl.sg * .03]);
      B.cyl('paint', .085, .085, .06, cap[0], cap[1], cap[2], { rx: Math.PI / 2, ry, seg: 8, color: 4017237 });
      const drip = toWorld([tip[0], tip[1] - .03, tip[2] + sl.sg * .03]);
      B.box('paint', .13, .13, .03, drip[0], drip[1] - .065, drip[2], { ry, rz: Math.PI / 4, color: 4609631 });
      if (drops && ci > 0 && ci < cols) {
        const bead = toWorld([tip[0], tip[1] - .13, tip[2] + sl.sg * .03]);
        B.sph('paint', .032, bead[0], bead[1], bead[2], { seg: 6, rings: 4, color: 14085375 });
      }
      if (eaves) {
        const ep = toWorld([tip[0], tip[1] - .1, tip[2] + sl.sg * .1]);
        eaves.push({ x: ep[0], y: ep[1], z: ep[2], nx: sl.sg * s, nz: sl.sg * c });
      }
    }

    const rafters = Math.round(len / .55);
    for (let ri = 0; ri <= rafters; ri++) {
      const u = -1 + (2 * ri) / rafters;
      const p0 = surf(u, .5, sl), p1 = surf(u, .97, sl);
      B.beam('wood', toWorld([p0[0], p0[1] - th - .05, p0[2]]), toWorld([p1[0], p1[1] - th - .05, p1[2]]), .085, { color: 5913130 });
    }
    for (const side of [-1, 1]) {
      const ridgePts = [];
      for (let k = 0; k <= 8; k++) {
        const pt = surf(side * .985, k / 8, sl);
        ridgePts.push(toWorld([pt[0], pt[1] + .07, pt[2]]));
      }
      const end = surf(side * .985, 1, sl);
      ridgePts.push(toWorld([end[0] + side * .06, end[1] + .3, end[2] + sl.sg * .3]));
      ridgePts.push(toWorld([end[0] + side * .1, end[1] + .52, end[2] + sl.sg * .52]));
      B.add('paint', buildTaperTube(ridgePts, t => lerpVal(.13, .04, t), 6), { color: 4148565 });
    }
  }
  B.box('paint', len + .16, .3, .24, cx, ridgeH, cz, { ry, color: 4148565 });
  B.box('paint', len + .2, .07, .3, cx, ridgeH + .28, cz, { ry, color: 5596783 });
  for (const side of [-1, 1]) {
    const horn = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      horn.push(toWorld([side * (len / 2 - .15 + .5 * Math.sin(t * 1.5)) - side * .25 * t * t, ridgeH + .2 + .75 * t, 0]));
    }
    B.add('paint', buildTaperTube(horn, t => lerpVal(.16, .04, t), 6), { color: 4148565 });
  }
  return {
    yAt(wx, wz) {
      const dx = wx - cx, dz = wz - cz;
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      const sl = lz >= 0 ? slopes[0] : slopes[1];
      const u = Math.max(-1, Math.min(1, lx / (len / 2)));
      const v = Math.max(0, Math.min(1, Math.abs(lz) / sl.s));
      return surf(u, v, sl)[1];
    },
    eave(u, side) {
      return toWorld(surf(u, 1, side > 0 ? slopes[0] : slopes[1]));
    }
  };
}

export function buildGableWall(B, mat, frame, profile, thick, opts = {}) {
  const pos = [], hz = thick / 2;
  for (let i = 0; i < profile.length - 1; i++) {
    const [x0, yb0, yt0] = profile[i], [x1, yb1, yt1] = profile[i + 1];
    pos.push(x0, yb0, hz, x1, yb1, hz, x1, yt1, hz, x0, yb0, hz, x1, yt1, hz, x0, yt0, hz);
    pos.push(x0, yb0, -hz, x1, yt1, -hz, x1, yb1, -hz, x0, yb0, -hz, x0, yt0, -hz, x1, yt1, -hz);
    pos.push(x0, yt0, hz, x1, yt1, hz, x1, yt1, -hz, x0, yt0, hz, x1, yt1, -hz, x0, yt0, -hz);
  }
  const [fx, fyb, fyt] = profile[0], [lx, lyb, lyt] = profile[profile.length - 1];
  pos.push(fx, fyb, hz, fx, fyt, hz, fx, fyt, -hz, fx, fyb, hz, fx, fyt, -hz, fx, fyb, -hz);
  pos.push(lx, lyb, hz, lx, lyt, -hz, lx, lyt, hz, lx, lyb, hz, lx, lyb, -hz, lx, lyt, -hz);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  geo.computeVertexNormals();
  return B.add(mat, geo, { ...opts, m: frame.m() });
}

export function buildLatticeWindow(B, F, w, h, opts = {}) {
  const {
    cols = 4, rows = 4, color = 7028524, bar = .045, fr = .09,
    glass = true, dep = .09, inner = false, paper = false
  } = opts;
  F.box(B, 'wood', w, fr, dep, 0, -h / 2, 0, { color });
  F.box(B, 'wood', w, fr, dep, 0, h / 2 - fr, 0, { color });
  F.box(B, 'wood', fr, h - 2 * fr, dep, -w / 2 + fr / 2, -h / 2 + fr, 0, { color });
  F.box(B, 'wood', fr, h - 2 * fr, dep, w / 2 - fr / 2, -h / 2 + fr, 0, { color });
  const iw = w - 2 * fr, ih = h - 2 * fr;
  for (let i = 1; i < cols; i++) F.box(B, 'wood', bar, ih, dep * .6, -iw / 2 + (iw * i) / cols, -ih / 2, 0, { color });
  for (let i = 1; i < rows; i++) F.box(B, 'wood', iw, bar, dep * .55, 0, -ih / 2 + (ih * i) / rows - bar / 2, 0, { color });
  if (inner) {
    const bw = iw * .42, bh = ih * .42;
    F.box(B, 'wood', bw, bar * 1.4, dep * .7, 0, -bh / 2 - bar * .7, 0, { color });
    F.box(B, 'wood', bw, bar * 1.4, dep * .7, 0, bh / 2 - bar * .7, 0, { color });
    F.box(B, 'wood', bar * 1.4, bh, dep * .7, -bw / 2, -bh / 2, 0, { color });
    F.box(B, 'wood', bar * 1.4, bh, dep * .7, bw / 2, -bh / 2, 0, { color });
  }
  if (paper) F.plane(B, 'paper', iw, ih, 0, 0, -.01, { color: 16769192 });
  else if (glass) F.plane(B, 'glass', iw, ih, 0, 0, 0);
}

export function buildDoorLeaf(B, F, w, h, opts = {}) {
  const {
    color = 8008487, panel = .85, cols = 3, rows = 4,
    glass = true, paper = false, fr = .08, stud = true
  } = opts;
  const dep = .07;
  F.box(B, 'wood', w, fr, dep, w / 2, 0, 0, { color });
  F.box(B, 'wood', w, fr, dep, w / 2, h - fr, 0, { color });
  F.box(B, 'wood', fr, h - 2 * fr, dep, fr / 2, fr, 0, { color });
  F.box(B, 'wood', fr, h - 2 * fr, dep, w - fr / 2, fr, 0, { color });
  F.box(B, 'wood', w - 2 * fr, panel, dep * .6, w / 2, fr, 0, { color, mul: .85 });
  const topY = fr + panel, topH = h - 2 * fr - panel, iw = w - 2 * fr;
  F.box(B, 'wood', w, fr, dep, w / 2, topY - fr / 2, 0, { color });
  if (opts.solid) {
    F.box(B, 'wood', iw, topH, dep * .6, w / 2, topY, 0, { color, mul: .92 });
  } else {
    for (let i = 1; i < cols; i++) F.box(B, 'wood', .035, topH, dep * .55, fr + (iw * i) / cols, topY, 0, { color });
    for (let i = 1; i < rows; i++) F.box(B, 'wood', iw, .035, dep * .5, w / 2, topY + (topH * i) / rows - .017, 0, { color });
    if (paper) F.plane(B, 'paper', iw, topH, w / 2, topY + topH / 2, -.005, { color: 16769192 });
    else if (glass) F.plane(B, 'glass', iw, topH, w / 2, topY + topH / 2, 0);
  }
  if (stud) {
    for (const side of opts.stud2 ? [1, -1] : [1]) {
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          F.sph(B, 'paint', .035, fr + (iw * (c + .5)) / 3, fr + panel * (.2 + .3 * r), side * dep * .32, {
            seg: 6, rings: 4, color: 14267482
          });
        }
      }
    }
  }
}

export function buildSubGroup(materials, builderFn) {
  const b = new GeometryBatcher();
  builderFn(b, frameAt(0, 0, 0, 0));
  const grp = new THREE.Group();
  b.build(grp, materials);
  return grp;
}

export function buildLanternMeshes() {
  const body = new THREE.SphereGeometry(.3, 20, 14);
  body.scale(1, .84, 1);
  body.translate(0, -.78, 0);
  const b = new GeometryBatcher();
  const f = frameAt(0, 0, 0, 0);
  f.cyl(b, 'paint', .012, .012, .5, 0, -.5, 0, { seg: 6, color: 2759188 });
  f.cyl(b, 'paint', .13, .16, .07, 0, -.55, 0, { seg: 16, color: 14858318 });
  f.torus(b, 'paint', .155, .014, 0, -.55, 0, { rx: Math.PI / 2, seg: 16, rseg: 6, color: 11898664 });
  f.cyl(b, 'paint', .16, .13, .07, 0, -1.07, 0, { seg: 16, color: 14858318 });
  f.torus(b, 'paint', .155, .014, 0, -1.00, 0, { rx: Math.PI / 2, seg: 16, rseg: 6, color: 11898664 });
  f.cyl(b, 'paint', .022, .036, .34, 0, -1.39, 0, { seg: 8, color: 14170666 });
  f.sph(b, 'paint', .048, 0, -1.16, 0, { seg: 10, rings: 6, color: 14858318 });
  const dummyMat = new THREE.MeshBasicMaterial();
  const tmp = new THREE.Group();
  b.build(tmp, { paint: { mat: dummyMat } });
  const trim = tmp.children[0].geometry;
  dummyMat.dispose();
  return { body, trim };
}

export function buildSteps(B, F, w, count, rise, run, opts = {}) {
  const color = opts.color ?? 10134442;
  for (let i = 0; i < count; i++) {
    const h = rise * (count - i);
    F.box(B, 'stone', w, h, run, 0, 0, run * (i + .5), { color, uv: 2 });
  }
}

export function buildTable(B, F, w = 2.2, d = 1.1, h = .42, color = PALETTE.woodM, x = 0, y = 0, z = 0) {
  // Molded tabletop with beveled trim lip & carved apron
  F.box(B, 'wood', w, .055, d, x, y + h - .055, z, { color });
  F.box(B, 'wood', w - .04, .025, d - .04, x, y + h - .08, z, { color, mul: .84 });
  F.box(B, 'wood', w - .16, .085, d - .16, x, y + h - .165, z, { color, mul: .76 });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const lx = x + sx * (w / 2 - .12), lz = z + sz * (d / 2 - .12);
      F.box(B, 'wood', .092, h - .075, .092, lx, y, lz, { color, mul: .88 });
      F.box(B, 'paint', .098, .035, .098, lx, y, lz, { color: 3944998 });
    }
  }
  if (h >= .58) {
    const sy = y + .16;
    for (const sx of [-1, 1]) F.box(B, 'wood', .045, .045, d - .26, x + sx * (w / 2 - .12), sy, z, { color, mul: .82 });
    F.box(B, 'wood', w - .26, .045, .045, x, sy, z, { color, mul: .82 });
  }
}

export function buildStool(B, F, x, y, z, color = PALETTE.woodM) {
  F.box(B, 'wood', .43, .045, .43, x, y + .405, z, { color });
  F.box(B, 'wood', .37, .045, .37, x, y + .36, z, { color, mul: .78 });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      F.box(B, 'wood', .055, .405, .055, x + sx * .155, y, z + sz * .155, { color, mul: .85 });
    }
  }
  for (const sx of [-1, 1]) F.box(B, 'wood', .032, .032, .31, x + sx * .155, y + .12, z, { color, mul: .8 });
  for (const sz of [-1, 1]) F.box(B, 'wood', .31, .032, .032, x, y + .12, z + sz * .155, { color, mul: .8 });
}

export function buildCushion(B, F, x, y, z, r = .36, color = 13214302) {
  // Plump physical Chinese brocade tea cushion (绣花蒲团, top at y + 0.145) with braided piping & central tuft
  F.cyl(B, 'paint', r * 1.02, r * .96, .035, x, y, z, { seg: 24, color: scaleLightness(color, .68) });
  F.cyl(B, 'paint', r * 1.00, r * 1.02, .105, x, y + .03, z, { seg: 24, color });
  F.torus(B, 'paint', r * .98, .024, x, y + .128, z, { rx: Math.PI / 2, seg: 24, rseg: 8, color: PALETTE.gold });
  F.torus(B, 'paint', r * .99, .016, x, y + .032, z, { rx: Math.PI / 2, seg: 24, rseg: 6, color: scaleLightness(color, .78) });
  F.sph(B, 'paint', r * .95, x, y + .124, z, { s: [1, .16, 1], seg: 20, rings: 8, color: scaleLightness(color, 1.08) });
  F.cyl(B, 'paint', r * .34, r * .38, .018, x, y + .138, z, { seg: 16, color: scaleLightness(color, .82) });
  F.sph(B, 'paint', .032, x, y + .156, z, { s: [1, .55, 1], seg: 10, rings: 6, color: PALETTE.gold });
}

export function buildBench(B, F, len = 1.8, x = 0, y = 0, z = 0, color = 7230528) {
  F.box(B, 'wood', len, .065, .43, x, y + .425, z, { color });
  F.box(B, 'wood', len - .08, .05, .34, x, y + .375, z, { color, mul: .8 });
  for (const sx of [-1, 1]) {
    const lx = x + sx * (len / 2 - .2);
    F.box(B, 'wood', .08, .425, .36, lx, y, z, { color, mul: .85 });
    F.box(B, 'wood', .11, .04, .40, lx, y, z, { color, mul: .75 });
  }
  F.box(B, 'wood', len - .4, .055, .055, x, y + .15, z, { color, mul: .8 });
}

export function buildCabinet(B, F, w, h, d, x, y, z, color = PALETTE.woodD) {
  F.box(B, 'wood', w, h, d, x, y, z, { color });
  F.box(B, 'wood', w + .05, .06, d + .05, x, y, z, { color, mul: .75 });
  const doors = w > 1.6 ? 3 : 2;
  for (let i = 0; i < doors; i++) {
    const dx = x - w / 2 + (w * (i + .5)) / doors;
    F.box(B, 'wood', w / doors - .08, h - .22, .03, dx, y + .12, z + d / 2 + .01, { color, mul: 1.16 });
    F.box(B, 'wood', w / doors - .16, h - .32, .02, dx, y + .17, z + d / 2 + .026, { color, mul: .92 });
    F.sph(B, 'paint', .028, dx + (w / doors) * .28, y + h * .52, z + d / 2 + .045, { seg: 10, rings: 6, color: PALETTE.gold });
  }
  F.box(B, 'wood', w + .1, .065, d + .1, x, y + h, z, { color, mul: .82 });
}

export function buildShelf(B, F, w, h, d, rows, cols, color, slotFn, x = 0, y = 0, z = 0) {
  F.box(B, 'wood', w, .06, d, x, y, z, { color });
  F.box(B, 'wood', w + .06, .07, d + .04, x, y + h - .06, z, { color, mul: .88 });
  for (let c = 0; c <= cols; c++) F.box(B, 'wood', .06, h - .12, d, x - w / 2 + .03 + ((w - .06) * c) / cols, y + .06, z, { color });
  for (let r = 1; r < rows; r++) F.box(B, 'wood', w - .12, .048, d - .02, x, y + .06 + ((h - .12) * r) / rows, z, { color, mul: .9 });
  F.box(B, 'wood', w - .04, h - .04, .03, x, y + .02, z - d / 2 + .02, { color, mul: .6 });
  if (slotFn) {
    const cw = (w - .06) / cols, rh = (h - .12) / rows;
    for (let r = 0; r < rows; r++) {
      const plankOffset = r > 0 ? .048 : 0;
      const slotY = y + .06 + rh * r + plankOffset;
      const clearH = rh - plankOffset;
      for (let c = 0; c < cols; c++) {
        slotFn(B, F, x - w / 2 + .03 + cw * (c + .5), slotY, z, cw, clearH, r, c);
      }
    }
  }
}

export function buildTeapot(B, F, x, y, z, s = 1, color = 9063226) {
  F.lathe(B, 'paint', [
    [0, 0], [.082, 0], [.088, .016], [.132, .055], [.144, .105], [.126, .155],
    [.082, .182], [.092, .192], [.068, .206], [.022, .212], [0, .212]
  ].map(([a, b]) => [a * s, b * s]), x, y, z, { seg: 20, color });
  F.sph(B, 'paint', .026 * s, x, y + .226 * s, z, { seg: 10, rings: 8, color: PALETTE.gold });
  F.taper(B, 'paint', [
    [x + .115 * s, y + .085 * s, z],
    [x + .185 * s, y + .115 * s, z],
    [x + .235 * s, y + .165 * s, z],
    [x + .265 * s, y + .208 * s, z]
  ], t => lerpVal(.032 * s, .013 * s, t), { color, radial: 8 });
  F.taper(B, 'paint', [
    [x - .112 * s, y + .165 * s, z],
    [x - .205 * s, y + .162 * s, z],
    [x - .228 * s, y + .110 * s, z],
    [x - .205 * s, y + .062 * s, z],
    [x - .120 * s, y + .050 * s, z]
  ], () => .014 * s, { color, radial: 8 });
}

export function buildTeacup(B, F, x, y, z, s = 1, color = PALETTE.white) {
  F.lathe(B, 'paint', [
    [0, 0], [.024, 0], [.026, .012], [.044, .042], [.052, .076], [.046, .078], [.032, .022], [0, .02]
  ].map(([a, b]) => [a * s, b * s]), x, y, z, { seg: 16, color });
}

export function buildTray(B, F, w, d, x, y, z, color = PALETTE.woodD) {
  F.box(B, 'wood', w, .03, d, x, y, z, { color });
  F.box(B, 'wood', w, .05, .032, x, y + .03, z - d / 2 + .016, { color });
  F.box(B, 'wood', w, .05, .032, x, y + .03, z + d / 2 - .016, { color });
  F.box(B, 'wood', .032, .05, d, x - w / 2 + .016, y + .03, z, { color });
  F.box(B, 'wood', .032, .05, d, x + w / 2 - .016, y + .03, z, { color });
}

export function buildTeaJar(B, F, x, y, z, s = 1, color = 7311258) {
  F.lathe(B, 'paint', [
    [0, 0], [.098, 0], [.106, .02], [.152, .10], [.164, .19], [.132, .285],
    [.086, .325], [.104, .358], [.088, .362], [0, .362]
  ].map(([a, b]) => [a * s, b * s]), x, y, z, { seg: 18, color });
  F.cyl(B, 'paint', .088 * s, .092 * s, .034 * s, x, y + .36 * s, z, { seg: 16, color: PALETTE.woodM });
  F.sph(B, 'paint', .022 * s, x, y + .402 * s, z, { seg: 10, rings: 6, color: PALETTE.gold });
}

export function buildVase(B, F, x, y, z, s = 1, color = PALETTE.celadon) {
  F.lathe(B, 'paint', [
    [0, 0], [.062, 0], [.068, .02], [.105, .09], [.112, .165], [.088, .24],
    [.044, .30], [.052, .34], [.064, .365], [.054, .365], [0, .34]
  ].map(([a, b]) => [a * s, b * s]), x, y, z, { seg: 18, color });
}

export function buildBowl(B, F, x, y, z, s = 1, color = PALETTE.white) {
  F.lathe(B, 'paint', [
    [0, 0], [.042, 0], [.044, .016], [.084, .042], [.104, .072], [.096, .074], [.04, .026], [0, .024]
  ].map(([a, b]) => [a * s, b * s]), x, y, z, { seg: 18, color });
}

export function buildCanister(B, F, x, y, z, color = 4160085, s = 1) {
  F.cyl(B, 'paint', .06 * s, .062 * s, .16 * s, x, y, z, { seg: 16, color });
  F.cyl(B, 'paint', .064 * s, .064 * s, .032 * s, x, y + .16 * s, z, { seg: 16, color: PALETTE.gold });
  F.sph(B, 'paint', .016 * s, x, y + .198 * s, z, { seg: 8, rings: 6, color: PALETTE.gold });
}

export function buildBooks(B, F, count, x, y, z, opts = {}) {
  const { h = .30, d = .21, maxW = .52 } = opts;
  const pageCol = 15589580;
  const labelCol = 16182238;
  let curX = x - maxW / 2 + .01;
  const endX = x + maxW / 2 - .02;

  // Occasional neat horizontal stacked folio pile (平叠线装古籍) on the left end
  if (count >= 5 && maxW >= .42 && rand() < .42) {
    const stackW = Math.min(.20, maxW * .36);
    const stackN = randInt(3, 4);
    const bh = .034;
    for (let s = 0; s < stackN; s++) {
      const sy = y + s * (bh + .003);
      const col = pick(BOOK_COLORS);
      const jx = rand(-.006, .006), jz = rand(-.008, .008);
      F.box(B, 'paint', stackW, bh, d * .92, curX + stackW / 2 + jx, sy, z + jz, { color: col });
      // Cream paper page edge visible on front & sides
      F.box(B, 'paint', stackW - .014, bh * .68, d * .94, curX + stackW / 2 + jx, sy + bh * .16, z + jz, { color: pageCol });
      // Top cover & silk slip
      F.box(B, 'paint', stackW, .006, d * .92, curX + stackW / 2 + jx, sy + bh - .006, z + jz, { color: col });
    }
    // Small jade paperweight / silk tassel resting atop the folio stack
    F.box(B, 'paint', stackW * .56, .012, .026, curX + stackW / 2, y + stackN * (bh + .003), z, { ry: .12, color: 6661770 });
    curX += stackW + .028;
  }

  // Upright fine-bound books with recessed paper edges, title slips & thread-stitching bands
  for (let i = 0; i < count && curX < endX - .038; i++) {
    const bw = rand(.036, .064);
    const bh = h * rand(.76, 1.02);
    const bd = d * rand(.84, 1.0);
    const col = pick(BOOK_COLORS);
    const isLast = i === count - 1 || curX + bw + .06 >= endX;
    const lean = isLast && rand() < .35 ? -.14 : 0;
    const cx = curX + bw / 2 + (lean ? .018 : 0);
    // Book covers & spine
    F.box(B, 'paint', bw, bh, bd, cx, y, z, { color: col, rz: lean });
    // Recessed cream paper block visible at top edge
    F.box(B, 'paint', bw * .74, .010, bd * .94, cx, y + bh - .005, z - .003, { color: pageCol, rz: lean });
    // Traditional white calligraphy title slip (书签题条) on the front spine
    F.box(B, 'paint', bw * .46, bh * .42, .006, cx, y + bh * .46, z + bd / 2 + .002, { color: labelCol, rz: lean });
    // Subtle gold / stitched spine bands
    for (const fy of [.16, .84]) {
      F.box(B, 'paint', bw * .94, .008, .007, cx, y + bh * fy, z + bd / 2 + .001, { color: PALETTE.gold, rz: lean });
    }
    curX += bw + .005 + (lean ? .024 : 0);
  }
}

export function buildLabelBox(B, F, w, h, d, x, y, z, color) {
  F.box(B, 'label', w, h, d, x, y, z, { color: color ?? 0xffffff, uv: 0 });
}

export function buildLacquerBox(B, F, w, h, d, x, y, z, col = 7875622) {
  // Fine Chinese carved lacquer scholar chest (雕漆函匣) with stepped lid & brass lock clasp
  F.box(B, 'wood', w, h * .76, d, x, y, z, { color: col });
  F.box(B, 'wood', w + .022, h * .24, d + .022, x, y + h * .76, z, { color: scaleLightness(col, 1.12) });
  F.box(B, 'wood', w - .04, .018, d - .04, x, y + h, z, { color: scaleLightness(col, 1.2) });
  // Circular brass lock plate (铜面页) & corner brackets
  F.cyl(B, 'paint', Math.min(w, h) * .16, Math.min(w, h) * .16, .012, x, y + h * .64, z + d / 2 + .006, { rx: Math.PI / 2, seg: 14, color: PALETTE.gold });
  F.box(B, 'paint', .016, h * .22, .014, x, y + h * .58, z + d / 2 + .012, { color: PALETTE.gold });
  for (const sx of [-1, 1]) {
    F.box(B, 'paint', .022, .022, .016, x + sx * (w / 2 - .014), y + .012, z + d / 2 + .004, { color: PALETTE.gold });
  }
}

export function buildScrollJar(B, F, x, y, z, s = 1, col = PALETTE.celadon) {
  // Porcelain calligraphy scroll cylinder (青瓷画筒) filled with rolled art scrolls
  F.lathe(B, 'paint', [
    [0, 0], [.076, 0], [.082, .02], [.086, .24], [.092, .26], [.078, .265], [.072, .03], [0, .03]
  ].map(([a, b]) => [a * s, b * s]), x, y, z, { seg: 18, color: col });
  F.torus(B, 'paint', .086 * s, .009 * s, x, y + .255 * s, z, { rx: Math.PI / 2, seg: 18, rseg: 5, color: PALETTE.gold });
  const scrollCols = [15721932, 14865352, 13490148, 15586712];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + .35;
    const ox = x + Math.cos(a) * .026 * s;
    const oz = z + Math.sin(a) * .026 * s;
    const spread = (.044 + (i % 2) * .018) * s;
    const topY = y + (.31 + (i % 3) * .036) * s;
    const tx = ox + Math.cos(a) * spread;
    const tz = oz + Math.sin(a) * spread;
    F.taper(B, 'paint', [[ox, y + .05 * s, oz], [tx, topY, tz]], () => .017 * s, {
      color: scrollCols[i], radial: 10
    });
    // Protruding jade / rosewood roller finial cap at top of each scroll
    const fx = tx + Math.cos(a) * .005 * s;
    const fz = tz + Math.sin(a) * .005 * s;
    F.taper(B, 'paint', [[tx, topY, tz], [fx, topY + .026 * s, fz]], () => .010 * s, {
      color: i % 2 ? PALETTE.woodD : 6661770, radial: 8
    });
  }
}

export function buildPorcelainGourd(B, F, x, y, z, s = 1, col = 10470345) {
  // Double-bulb Chinese auspicious gourd vase (福禄葫芦瓶) on carved rosewood base
  F.cyl(B, 'wood', .065 * s, .072 * s, .024 * s, x, y, z, { seg: 16, color: PALETTE.woodD });
  F.lathe(B, 'paint', [
    [0, 0], [.056, 0], [.098, .055], [.102, .115], [.068, .17], [.046, .195],
    [.068, .235], [.066, .28], [.032, .325], [.038, .355], [.030, .356], [0, .33]
  ].map(([a, b]) => [a * s, b * s]), x, y + .022 * s, z, { seg: 20, color: col });
  F.torus(B, 'paint', .047 * s, .007 * s, x, y + .217 * s, z, { rx: Math.PI / 2, seg: 16, rseg: 5, color: PALETTE.gold });
}

export function buildGrainBasket(B, F, r, h, x, y, z, grainCol) {
  F.lathe(B, 'paint', [[0, 0], [r * .78, 0], [r * .92, h * .45], [r, h], [r * .93, h], [r * .75, .05], [0, .05]], x, y, z, { seg: 18, color: PALETTE.bamboo });
  F.torus(B, 'paint', r * .97, .016, x, y + h, z, { rx: Math.PI / 2, seg: 18, rseg: 6, color: scaleLightness(PALETTE.bamboo, .82) });
  F.sph(B, 'paint', r * .88, x, y + h * .82, z, { seg: 14, rings: 8, s: [1, .42, 1], color: grainCol ?? pick(GRAIN_COLORS) });
}

export function buildPaperRoll(B, F, len, r, x, y, z, color = PALETTE.paper) {
  // Traditional brocade-mounted scroll (锦绫画卷) with protruding jade/wood rollers & crimson tie
  F.cyl(B, 'paint', r, r, len, x, y + r, z, { rz: Math.PI / 2, seg: 16, color });
  // Silk brocade end bands
  for (const sx of [-1, 1]) {
    F.cyl(B, 'paint', r * 1.04, r * 1.04, len * .09, x + sx * len * .455, y + r, z, { rz: Math.PI / 2, seg: 14, color: 3104623 });
  }
  // Protruding carved rosewood & celadon jade roller knobs (玉轴头)
  F.cyl(B, 'wood', r * .54, r * .54, len + .085, x, y + r, z, { rz: Math.PI / 2, seg: 12, color: PALETTE.woodD });
  for (const sx of [-1, 1]) {
    F.cyl(B, 'paint', r * .62, r * .58, .026, x + sx * (len / 2 + .042), y + r, z, { rz: Math.PI / 2, seg: 12, color: 14606046 });
  }
  // Crimson-gold silk tie ribbon wrapped neatly around waist
  F.torus(B, 'paint', r * 1.03, r * .16, x, y + r, z, { ry: Math.PI / 2, seg: 16, rseg: 5, color: 11548458 });
}

export function buildStove(B, F, w = 2.2, x = 0, y = 0, z = 0) {
  F.box(B, 'brick', w, .82, 1, x, y, z, { uv: 2.4, color: 14211288 });
  F.box(B, 'stone', w + .12, .075, 1.1, x, y + .82, z, { color: 7370878, uv: 2 });
  for (const sx of [-1, 1]) {
    const fx = x + sx * w * .25;
    F.box(B, 'paint', .44, .38, .07, fx, y + .09, z + .5, { color: 1380366 });
    F.plane(B, 'neonD', .32, .22, fx, y + .24, z + .538, { color: 16742946, mul: 2.2 });
    // Iron firebox grate bars
    for (let g = -1; g <= 1; g++) {
      F.box(B, 'paint', .022, .26, .02, fx + g * .09, y + .11, z + .545, { color: 1843760 });
    }
  }
  // Cast-iron wok + side loop handles
  F.lathe(B, 'paint', [[0, 0], [.14, .01], [.35, .14], [.38, .17], [.35, .17], [.12, .04], [0, .04]], x - w * .25, y + .89, z, { seg: 20, color: 2434603 });
  for (const s of [-1, 1]) {
    F.torus(B, 'paint', .048, .012, x - w * .25 + s * .39, y + 1.04, z, { ry: Math.PI / 2, seg: 10, rseg: 4, color: 2434603 });
  }
  // Stacked woven bamboo steamers + conical lid & handle
  for (let i = 0; i < 3; i++) {
    F.cyl(B, 'paint', .31, .31, .11, x + w * .25, y + .895 + i * .115, z, { seg: 20, color: i % 2 ? 13084010 : 14203260 });
    F.torus(B, 'paint', .314, .01, x + w * .25, y + .95 + i * .115, z, { rx: Math.PI / 2, seg: 20, rseg: 4, color: 9857088 });
  }
  F.cone(B, 'paint', .32, .11, x + w * .25, y + 1.24, z, { seg: 20, color: 12096602 });
  F.torus(B, 'paint', .055, .014, x + w * .25, y + 1.345, z, { seg: 12, rseg: 5, color: 8014384 });
  // Brick chimney + stone collar cap
  F.box(B, 'brick', .44, 2.5, .44, x + w * .38, y + .895, z - .30, { uv: 2.4, color: 13158600 });
  F.box(B, 'stone', .52, .08, .52, x + w * .38, y + 3.35, z - .30, { color: 7370878, uv: 2 });
}

export function buildKettle(B, F, x, y, z, s = 1) {
  F.lathe(B, 'paint', [[0, 0], [.155, 0], [.205, .1], [.195, .24], [.145, .28], [.1, .28], [0, .28]].map(([a, b]) => [a * s, b * s]), x, y, z, { seg: 18, color: PALETTE.clay });
  F.box(B, 'paint', .12 * s, .1 * s, .035, x, y + .05 * s, z + .19 * s, { color: 1380366 });
  F.plane(B, 'neonD', .1 * s, .07 * s, x, y + .09 * s, z + .21 * s, { color: 16747050, mul: 2.6 });
  F.lathe(B, 'paint', [[0, 0], [.105, 0], [.145, .06], [.135, .14], [.075, .185], [.05, .205], [0, .205]].map(([a, b]) => [a * s, b * s]), x, y + .28 * s, z, { seg: 18, color: 2763569 });
  F.sph(B, 'paint', .022 * s, x, y + .495 * s, z, { seg: 8, rings: 6, color: PALETTE.gold });
  F.taper(B, 'paint', [[x - .1 * s, y + .42 * s, z], [x - .07 * s, y + .52 * s, z], [x, y + .555 * s, z], [x + .07 * s, y + .52 * s, z], [x + .1 * s, y + .42 * s, z]], () => .012 * s, { color: 2763569, radial: 8 });
  F.taper(B, 'paint', [[x + .12 * s, y + .36 * s, z], [x + .21 * s, y + .41 * s, z], [x + .255 * s, y + .475 * s, z]], t => lerpVal(.026 * s, .012 * s, t), { color: 2763569, radial: 8 });
}

export function buildHangingScrollLamp(B, F, x, y, z, r = .3) {
  F.cyl(B, 'paint', .012, .012, .5, x, y - .5, z, { seg: 6, color: 2759188 });
  F.lathe(B, 'paper', [[0, 0], [r * .55, 0], [r * .95, r * .35], [r, r * .7], [r * .95, r * 1.05], [r * .55, r * 1.4], [0, r * 1.4]], x, y - .5 - r * 1.4 - .05, z, { seg: 20, color: 16767392 });
  F.cyl(B, 'wood', r * .58, r * .58, .055, x, y - .55, z, { seg: 16, color: PALETTE.woodD });
  F.torus(B, 'paint', r * .58, .012, x, y - .55, z, { rx: Math.PI / 2, seg: 16, rseg: 5, color: PALETTE.gold });
  F.cyl(B, 'wood', r * .58, r * .58, .055, x, y - .55 - r * 1.4 - .05, z, { seg: 16, color: PALETTE.woodD });
  F.cyl(B, 'paint', .014, .024, .22, x, y - .55 - r * 1.4 - .27, z, { seg: 8, color: 13120043 });
}

export function buildFoldingScreen(B, F, panels, pw, ph, color = PALETTE.woodD) {
  // Museum-grade carved rosewood Chinese silk folding screen (紫檀雕花山水锦绣屏风)
  // Returns panel painting frames so courtyard-zones can mount double-sided triptych silk art!
  const woodAccent = scaleLightness(color, 1.24);
  const dadoH = .48;
  const topTransom = ph - .32;
  const artY0 = dadoH + .04;
  const artY1 = topTransom - .04;
  const artH = artY1 - artY0;
  const artSlots = [];

  let ax = 0, az = 0;
  for (let i = 0; i < panels; i++) {
    const ang = i % 2 ? -.34 : .34;
    const dx = Math.cos(ang) * pw, dz = Math.sin(ang) * pw;
    const x0 = ax, z0 = az, x1 = ax + dx, z1 = az + dz;
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const ry = Math.atan2(-(z1 - z0), x1 - x0);
    const nx = -Math.sin(ry), nz = Math.cos(ry);

    // Sculpted stepped Sumeru screen base feet (须弥屏足)
    for (const [fx, fz] of [[x0, z0], [x1, z1]]) {
      F.box(B, 'wood', .09, .055, .24, fx, 0, fz, { ry, color: scaleLightness(color, .82) });
      F.box(B, 'wood', .072, .085, .15, fx, .055, fz, { ry, color });
    }
    // Outer carved rosewood vertical stiles + top crest rail + dado/transom crossbars
    F.beam(B, 'wood', [x0, .06, z0], [x0, ph, z0], .062, { color });
    F.beam(B, 'wood', [x1, .06, z1], [x1, ph, z1], .062, { color });
    F.beam(B, 'wood', [x0, ph, z0], [x1, ph, z1], .066, { color });
    F.beam(B, 'wood', [x0, ph + .035, z0], [x1, ph + .035, z1], .042, { color: woodAccent });
    F.beam(B, 'wood', [x0, .12, z0], [x1, .12, z1], .055, { color });
    F.beam(B, 'wood', [x0, dadoH, z0], [x1, dadoH, z1], .055, { color });
    F.beam(B, 'wood', [x0, topTransom, z0], [x1, topTransom, z1], .048, { color });

    // Lower recessed carved rosewood dado skirt (裙板) with inner gold-edged relief medallion
    F.box(B, 'wood', pw - .08, dadoH - .14, .036, mx, .13, mz, { ry, color: scaleLightness(color, .88) });
    F.box(B, 'wood', pw - .18, dadoH - .24, .048, mx, .18, mz, { ry, color: woodAccent });
    for (const side of [-1, 1]) {
      F.sph(B, 'paint', .036, mx + nx * side * .026, .12 + (dadoH - .12) * .5, mz + nz * side * .026, {
        ry, s: [1.35, .85, .45], seg: 10, rings: 6, color: PALETTE.gold
      });
    }

    // Upper openwork Chinese lattice transom (冰裂/回纹棂花格心)
    const trMid = (topTransom + ph) * .5;
    F.beam(B, 'wood', [x0, trMid, z0], [x1, trMid, z1], .022, { color: woodAccent });
    for (const u of [.25, .5, .75]) {
      const ux = lerpVal(x0, x1, u), uz = lerpVal(z0, z1, u);
      F.beam(B, 'wood', [ux, topTransom + .02, uz], [ux, ph - .02, uz], .022, { color: woodAccent });
    }
    // Delicate inner diamond fretwork in transom
    const uL = .32, uR = .68;
    F.beam(B, 'paint', [lerpVal(x0, x1, uL), trMid, lerpVal(z0, z1, uL)], [mx, ph - .04, mz], .014, { color: PALETTE.gold });
    F.beam(B, 'paint', [mx, ph - .04, mz], [lerpVal(x0, x1, uR), trMid, lerpVal(z0, z1, uR)], .014, { color: PALETTE.gold });
    F.beam(B, 'paint', [lerpVal(x0, x1, uR), trMid, lerpVal(z0, z1, uR)], [mx, topTransom + .04, mz], .014, { color: PALETTE.gold });
    F.beam(B, 'paint', [mx, topTransom + .04, mz], [lerpVal(x0, x1, uL), trMid, lerpVal(z0, z1, uL)], .014, { color: PALETTE.gold });

    // Thin gold inner silk-frame fillet + solid opaque backing core so light never bleeds through
    F.box(B, 'paint', pw - .085, artH + .035, .022, mx, artY0 - .017, mz, { ry, color: PALETTE.gold });
    F.box(B, 'wood', pw - .11, artH + .005, .026, mx, artY0 - .002, mz, { ry, color: scaleLightness(color, .75) });

    // Brass barrel hinges (铜合页) connecting adjacent panels
    if (i > 0) {
      for (const hy of [.34, ph * .52, ph - .24]) {
        F.cyl(B, 'paint', .016, .016, .085, x0, hy, z0, { seg: 10, color: PALETTE.gold });
      }
    }

    const wp = F.P(mx, artY0 + artH * .5, mz);
    const wRy = F.ry + ry;
    artSlots.push({
      panelIndex: i,
      totalPanels: panels,
      x: wp[0], y: wp[1], z: wp[2],
      ry: wRy,
      w: pw - .115,
      h: artH - .015
    });

    ax = x1;
    az = z1;
  }
  return artSlots;
}

export function buildOpenUmbrella(B, F, r = 1.3, colA = 13120043, h = 2.2, colB = 15786176) {
  const ca = rgbArr(colA), cb = rgbArr(colB);
  const stripeFn = (x, _y, z) => (Math.floor((((Math.atan2(z, x) + TAU) % TAU) / TAU) * 16) % 2 ? ca : cb);
  F.cone(B, 'paintDS', r, .34, 0, h - .02, 0, { seg: 32, open: true, by: stripeFn, byLocal: true });
  F.torus(B, 'paint', r, .022, 0, h - .03, 0, { rx: Math.PI / 2, seg: 32, rseg: 6, color: scaleLightness(colA, .7) });
  F.cyl(B, 'paint', .028, .03, h + .14, 0, 0, 0, { seg: 12, color: 4861984 });
  F.cone(B, 'paint', .052, .15, 0, h + .28, 0, { seg: 12, color: PALETTE.gold });
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * TAU;
    F.beam(B, 'paint', [0, h + .02, 0], [Math.cos(ang) * r, h - .03, Math.sin(ang) * r], .014, { color: scaleLightness(colA, .62) });
  }
}

export function buildClosedUmbrella(B, F, h = 1.1, col = 13120043) {
  F.cone(B, 'paint', .075, h, 0, 0, 0, { seg: 14, color: col });
  F.cyl(B, 'paint', .02, .02, .22, 0, h, 0, { seg: 10, color: 4861984 });
  F.torus(B, 'paint', .05, .015, .07, h + .2, 0, { seg: 12, rseg: 6, color: 4861984 });
}

export function buildBucket(B, F, x, y, z, s = 1) {
  F.cyl(B, 'wood', .27 * s, .22 * s, .44 * s, x, y, z, { seg: 18, color: 9071176, open: true });
  F.cyl(B, 'paint', .215 * s, .215 * s, .02, x, y + .02 * s, z, { seg: 18, color: 7230528 });
  F.torus(B, 'paint', .252 * s, .016 * s, x, y + .34 * s, z, { rx: Math.PI / 2, seg: 18, rseg: 6, color: 2763569 });
  F.torus(B, 'paint', .235 * s, .016 * s, x, y + .1 * s, z, { rx: Math.PI / 2, seg: 18, rseg: 6, color: 2763569 });
}

export function buildWaterVat(B, F, x, y, z, s = 1, color = 4863272) {
  F.cyl(B, 'stone', .45 * s, .49 * s, .04 * s, x, y, z, { seg: 20, color: 8686995 });
  F.lathe(B, 'paint', [
    [0, 0], [.42, 0], [.54, .18], [.64, .42], [.69, .70], [.64, .98],
    [.51, 1.10], [.58, 1.20], [.51, 1.21], [.44, 1.08], [.50, .90], [0, .90]
  ].map(([a, b]) => [a * s, b * s]), x, y + .02 * s, z, { seg: 24, color });
  F.torus(B, 'paint', .57 * s, .034 * s, x, y + 1.22 * s, z, { rx: Math.PI / 2, seg: 24, rseg: 8, color: scaleLightness(color, 1.28) });
  F.torus(B, 'paint', .66 * s, .018 * s, x, y + .88 * s, z, { rx: Math.PI / 2, seg: 24, rseg: 6, color: scaleLightness(color, 1.15) });
}

export function buildStoneLion(B, F, x, y, z, s = 1, pawSide = 1) {
  // Museum-grade Carved Chinese Imperial Guardian Stone Lion (须弥座戏球/护幼石狮)
  const st = 10463915;       // Warm weathered granite mid-tone
  const stL = 12107724;      // Highlight silver-limestone
  const stD = 7108220;       // Recessed shadow granite
  const stAccent = 9147800;  // Carved relief stone
  const stMoss = 6518366;    // Subtle aged mossy patina near base
  const eyeCol = 1185820;    // Deep obsidian pupil
  const fangCol = 15132390;  // Pale quartz fang/pearl

  // 1. Ornate Multi-Tiered Sumeru Pedestal (精致须弥座: 仰莲/束腰如意纹/覆莲/雕花披巾, total height 0.60*s)
  // Ground footing plinth with weathered chamfer
  F.box(B, 'stone', .92 * s, .08 * s, 1.12 * s, x, y, z, { color: stMoss, uv: 2 });
  F.box(B, 'stone', .86 * s, .06 * s, 1.06 * s, x, y + .08 * s, z, { color: 8686995, uv: 2 });
  // Lower upturned lotus molding (仰莲) — sculpted petal beads ringing all 4 edges
  F.box(B, 'stone', .78 * s, .06 * s, .98 * s, x, y + .14 * s, z, { color: 9805730, uv: 2 });
  for (let i = -3; i <= 3; i++) {
    for (const sz of [-1, 1]) {
      F.sph(B, 'paint', .042 * s, x + i * .105 * s, y + .168 * s, z + sz * .485 * s, {
        s: [1.1, .68, .65], color: stL, seg: 8, rings: 5
      });
    }
  }
  for (let i = -4; i <= 4; i++) {
    for (const sx of [-1, 1]) {
      F.sph(B, 'paint', .042 * s, x + sx * .385 * s, y + .168 * s, z + i * .105 * s, {
        s: [.65, .68, 1.1], color: stL, seg: 8, rings: 5
      });
    }
  }
  // Recessed waist (束腰) with corner carved pilasters & ruyi relief medallions
  F.box(B, 'stone', .66 * s, .24 * s, .86 * s, x, y + .20 * s, z, { color: 8818832, uv: 2 });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      F.box(B, 'stone', .09 * s, .25 * s, .09 * s, x + sx * .31 * s, y + .195 * s, z + sz * .41 * s, { color: 10990512, uv: 2 });
      F.sph(B, 'paint', .032 * s, x + sx * .335 * s, y + .32 * s, z + sz * .435 * s, { color: stL, seg: 8, rings: 5 });
    }
    // Side carved sunk panel + ruyi medallion
    F.box(B, 'stone', .03 * s, .16 * s, .52 * s, x + sx * .332 * s, y + .24 * s, z, { color: stD, uv: 2 });
    F.torus(B, 'paint', .065 * s, .014 * s, x + sx * .35 * s, y + .32 * s, z, { ry: Math.PI / 2, seg: 14, rseg: 5, color: stL });
    F.sph(B, 'paint', .038 * s, x + sx * .35 * s, y + .32 * s, z, { s: [.45, 1, 1.3], color: stAccent, seg: 8, rings: 6 });
  }
  // Front & back carved sunk panels + cloud-scroll medallions
  for (const sz of [-1, 1]) {
    F.box(B, 'stone', .44 * s, .16 * s, .03 * s, x, y + .24 * s, z + sz * .432 * s, { color: stD, uv: 2 });
    F.torus(B, 'paint', .062 * s, .014 * s, x, y + .32 * s, z + sz * .45 * s, { seg: 14, rseg: 5, color: stL });
    F.sph(B, 'paint', .035 * s, x, y + .32 * s, z + sz * .45 * s, { s: [1.3, 1, .45], color: stAccent, seg: 8, rings: 6 });
  }
  // Upper downturned lotus lip (覆莲) & top plinth slab
  F.box(B, 'stone', .78 * s, .06 * s, .98 * s, x, y + .44 * s, z, { color: 9805730, uv: 2 });
  F.box(B, 'stone', .86 * s, .10 * s, 1.06 * s, x, y + .50 * s, z, { color: 10990514, uv: 2 });
  // Carved pleated brocade pedestal drape (雕花披巾) hanging gracefully over the front lip with corner tassels!
  F.box(B, 'paint', .54 * s, .13 * s, .032 * s, x, y + .42 * s, z + .535 * s, { color: stL });
  for (let i = -2; i <= 2; i++) {
    F.cyl(B, 'paint', .022 * s, .026 * s, .13 * s, x + i * .105 * s, y + .415 * s, z + .545 * s, { seg: 8, color: i % 2 ? stAccent : stL });
  }
  for (const sx of [-1, 1]) {
    F.cyl(B, 'paint', .020 * s, .032 * s, .11 * s, x + sx * .28 * s, y + .35 * s, z + .54 * s, { seg: 8, color: stD });
    F.sph(B, 'paint', .026 * s, x + sx * .28 * s, y + .47 * s, z + .54 * s, { color: stL, seg: 8, rings: 6 });
  }

  const cy = y + .60 * s;

  // 2. Anatomically Sculpted Muscular Seated Body, Haunches, Spine Ridge & Tucked Hind Legs
  // Powerful seated pelvis & croup
  F.sph(B, 'paint', .255 * s, x, cy + .23 * s, z - .18 * s, { s: [1.08, .92, 1.18], color: st, seg: 18, rings: 14 });
  // Tucked narrow waist tapering gracefully into broad muscular ribcage
  F.taper(B, 'paint', [
    [x, cy + .21 * s, z - .19 * s],
    [x, cy + .31 * s, z - .07 * s],
    [x, cy + .43 * s, z + .06 * s],
    [x, cy + .54 * s, z + .12 * s]
  ], t => lerpVal(.22 * s, .245 * s, Math.sin(t * Math.PI * .72) * .7 + t * .3), { color: st, radial: 16 });
  // Broad sculpted chest / sternum & pectoral musculature
  F.sph(B, 'paint', .242 * s, x, cy + .46 * s, z + .115 * s, { s: [1.08, 1.10, .98], color: stL, seg: 18, rings: 14 });
  for (const sx of [-1, 1]) {
    F.sph(B, 'paint', .128 * s, x + sx * .105 * s, cy + .445 * s, z + .215 * s, { s: [.95, 1.08, .85], color: stL, seg: 14, rings: 10 });
  }
  // Carved dorsal spinal crest (脊骨节) running down the back
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    F.sph(B, 'paint', (.042 - t * .006) * s, x, cy + lerpVal(.50, .24, t) * s, z + lerpVal(-.04, -.34, t) * s, {
      s: [.75, 1.15, 1.1], color: stAccent, seg: 8, rings: 6
    });
  }
  // Sculpted folded hind thighs, muscular haunches, hocks & 4-toed rear paws gripping the plinth
  for (const sx of [-1, 1]) {
    // Upper haunch
    F.sph(B, 'paint', .18 * s, x + sx * .185 * s, cy + .20 * s, z - .14 * s, { s: [.76, 1.02, 1.32], ry: sx * .22, color: st, seg: 16, rings: 12 });
    // Sculpted thigh curl tuft
    F.sph(B, 'paint', .055 * s, x + sx * .255 * s, cy + .18 * s, z - .16 * s, { s: [.55, 1.05, 1.35], color: stAccent, seg: 10, rings: 7 });
    // Lower hind leg & ankle
    F.taper(B, 'paint', [
      [x + sx * .19 * s, cy + .17 * s, z - .26 * s],
      [x + sx * .20 * s, cy + .09 * s, z - .15 * s],
      [x + sx * .205 * s, cy + .05 * s, z + .01 * s]
    ], t => lerpVal(.082 * s, .060 * s, t), { color: st, radial: 10 });
    // Rear paw with articulated toes
    F.sph(B, 'paint', .082 * s, x + sx * .205 * s, cy + .048 * s, z + .035 * s, { s: [1.05, .60, 1.36], color: stL, seg: 12, rings: 8 });
    for (const ti of [-1.2, -.4, .4, 1.2]) {
      F.sph(B, 'paint', .024 * s, x + (sx * .205 + ti * .030) * s, cy + .028 * s, z + .118 * s, { s: [.85, .75, 1.3], color: stL, seg: 8, rings: 5 });
    }
  }

  // Ornate braided collar, relief studs, draped shoulder ribbons & hanging central temple bell (项圈铃铛)
  F.torus(B, 'paint', .225 * s, .030 * s, x, cy + .575 * s, z + .12 * s, { rx: Math.PI / 2 + .38, seg: 24, rseg: 10, color: stD });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    F.sph(B, 'paint', .020 * s, x + Math.sin(a) * .225 * s, cy + .575 * s - Math.cos(a) * .085 * s, z + .12 * s + Math.cos(a) * .21 * s, {
      color: stL, seg: 7, rings: 5
    });
  }
  // Central engraved bell + clapper + twin silk-tassel streamers
  F.sph(B, 'paint', .066 * s, x, cy + .465 * s, z + .338 * s, { color: stL, seg: 14, rings: 10 });
  F.torus(B, 'paint', .064 * s, .012 * s, x, cy + .465 * s, z + .338 * s, { rx: Math.PI / 2, seg: 14, rseg: 6, color: stD });
  F.box(B, 'paint', .055 * s, .014 * s, .03 * s, x, cy + .430 * s, z + .388 * s, { color: eyeCol });
  for (const sx of [-1, 1]) {
    F.taper(B, 'paint', [
      [x + sx * .04 * s, cy + .47 * s, z + .33 * s],
      [x + sx * .09 * s, cy + .40 * s, z + .345 * s],
      [x + sx * .11 * s, cy + .33 * s, z + .34 * s]
    ], t => lerpVal(.018 * s, .030 * s, t), { color: stAccent, radial: 8 });
  }

  // 3. Sculpted Muscular Forelegs, Elbow Tufts, Articulated 4-Claw Paws & Brocade Sphere / Playful Cub
  for (const sx of [-1, 1]) {
    const isRaised = sx === pawSide;
    // Broad sculpted shoulder blade & deltoid
    F.sph(B, 'paint', .128 * s, x + sx * .192 * s, cy + .47 * s, z + .165 * s, { s: [.95, 1.18, 1.08], color: st, seg: 14, rings: 10 });
    // Sculpted flame-curl elbow tuft (肘毛)
    F.sph(B, 'paint', .052 * s, x + sx * .235 * s, cy + .34 * s, z + .135 * s, { s: [.65, 1.25, 1.1], rx: -.4, color: stAccent, seg: 10, rings: 7 });
    if (isRaised) {
      F.taper(B, 'paint', [
        [x + sx * .19 * s, cy + .45 * s, z + .175 * s],
        [x + sx * .18 * s, cy + .32 * s, z + .275 * s],
        [x + sx * .155 * s, cy + .22 * s, z + .365 * s]
      ], t => lerpVal(.088 * s, .064 * s, t), { color: st, radial: 14 });
      // Raised arched paw with 4 carved claws gripping sphere / cub
      F.sph(B, 'paint', .082 * s, x + sx * .152 * s, cy + .208 * s, z + .388 * s, { s: [1.08, .58, 1.25], color: stL, seg: 12, rings: 8 });
      for (const ti of [-1.2, -.4, .4, 1.2]) {
        F.sph(B, 'paint', .024 * s, x + (sx * .152 + ti * .030) * s, cy + .188 * s, z + .458 * s, { s: [.82, .85, 1.28], color: stL, seg: 8, rings: 5 });
      }
    } else {
      F.taper(B, 'paint', [
        [x + sx * .19 * s, cy + .45 * s, z + .165 * s],
        [x + sx * .175 * s, cy + .25 * s, z + .215 * s],
        [x + sx * .168 * s, cy + .062 * s, z + .258 * s]
      ], t => lerpVal(.092 * s, .070 * s, t), { color: st, radial: 14 });
      // Grounded sturdy lion paw with 4 sculpted toes & curved stone claws
      F.sph(B, 'paint', .088 * s, x + sx * .168 * s, cy + .052 * s, z + .305 * s, { s: [1.12, .60, 1.35], color: stL, seg: 14, rings: 9 });
      for (const ti of [-1.25, -.42, .42, 1.25]) {
        const tx = x + (sx * .168 + ti * .032) * s;
        F.sph(B, 'paint', .026 * s, tx, cy + .032 * s, z + .392 * s, { s: [.86, .78, 1.35], color: stL, seg: 8, rings: 6 });
        F.cone(B, 'paint', .012 * s, .028 * s, tx, cy + .018 * s, z + .428 * s, { rx: Math.PI * .62, color: stD, seg: 6 });
      }
    }
  }

  if (pawSide > 0) {
    // West Male Lion: Ornate Carved Brocade Sphere (镂空绣球) with intersecting silk ribbons, coin emblem & flowing tails
    const bx = x + pawSide * .152 * s, by = cy + .112 * s, bz = z + .378 * s;
    F.sph(B, 'paint', .112 * s, bx, by, bz, { color: stAccent, seg: 18, rings: 14 });
    F.torus(B, 'paint', .111 * s, .016 * s, bx, by, bz, { rx: .55, ry: .55, seg: 20, rseg: 7, color: stL });
    F.torus(B, 'paint', .111 * s, .016 * s, bx, by, bz, { rx: -.55, ry: -.55, seg: 20, rseg: 7, color: stL });
    F.torus(B, 'paint', .110 * s, .013 * s, bx, by, bz, { rx: Math.PI / 2, seg: 20, rseg: 6, color: stD });
    // Central brocade coin rosette
    F.cyl(B, 'paint', .034 * s, .034 * s, .02 * s, bx, by + .01 * s, bz + .108 * s, { rx: Math.PI / 2, seg: 12, color: stL });
    // Flowing stone ribbon trailing onto plinth
    F.taper(B, 'paint', [
      [bx + .06 * s, by - .04 * s, bz + .04 * s],
      [bx + .14 * s, cy + .035 * s, bz + .06 * s],
      [bx + .18 * s, cy + .02 * s, bz - .05 * s]
    ], t => lerpVal(.024 * s, .014 * s, t), { color: stL, radial: 8 });
  } else {
    // East Female Lion: Detailed Playful Stone Lion Cub (戏幼狮) nestled beneath her protective paw!
    const cx2 = x + pawSide * .152 * s, cy2 = cy + .058 * s, cz2 = z + .365 * s;
    // Cub torso, legs & curled tail
    F.sph(B, 'paint', .088 * s, cx2, cy2 + .022 * s, cz2 - .01 * s, { s: [1.15, .78, 1.32], color: stAccent, seg: 14, rings: 10 });
    F.sph(B, 'paint', .074 * s, cx2 - pawSide * .045 * s, cy2 + .095 * s, cz2 + .075 * s, { s: [1.08, 1.0, 1.05], color: stL, seg: 14, rings: 10 });
    // Cub mini snout, ears & dark expressive eyes
    F.sph(B, 'paint', .032 * s, cx2 - pawSide * .055 * s, cy2 + .082 * s, cz2 + .132 * s, { s: [1.2, .8, .9], color: stL, seg: 10, rings: 7 });
    for (const ex of [-1, 1]) {
      F.sph(B, 'paint', .015 * s, cx2 - pawSide * .045 * s + ex * .030 * s, cy2 + .110 * s, cz2 + .138 * s, { color: eyeCol, seg: 8, rings: 5 });
      F.sph(B, 'paint', .024 * s, cx2 - pawSide * .045 * s + ex * .062 * s, cy2 + .142 * s, cz2 + .068 * s, { color: st, seg: 8, rings: 5 });
    }
    // Cub tiny mane curls & playful raised paws
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      F.sph(B, 'paint', .024 * s, cx2 - pawSide * .045 * s + Math.cos(a) * .072 * s, cy2 + .095 * s + Math.sin(a) * .068 * s, cz2 + .05 * s, {
        color: i % 2 ? stD : stAccent, seg: 7, rings: 5
      });
    }
    F.taper(B, 'paint', [
      [cx2 + .04 * s, cy2 + .05 * s, cz2 + .04 * s],
      [cx2 + .02 * s, cy2 + .12 * s, cz2 + .06 * s]
    ], () => .022 * s, { color: stL, radial: 8 });
  }

  // 4. Majestic Sculpted Lion Head, Furrowed Brows, Rolling Mouth Pearl & 3-Tier Spiral Mane (螺髻鬃毛)
  const hx = x, hy = cy + .75 * s, hz = z + .15 * s;
  // Cranium & broad temple
  F.sph(B, 'paint', .210 * s, hx, hy + .02 * s, hz + .025 * s, { s: [1.10, 1.00, 1.08], color: stL, seg: 20, rings: 16 });
  // Prominent S-curved furrowed brows (剑眉怒目)
  for (const sx of [-1, 1]) {
    F.taper(B, 'paint', [
      [hx + sx * .032 * s, hy + .098 * s, hz + .208 * s],
      [hx + sx * .108 * s, hy + .128 * s, hz + .192 * s],
      [hx + sx * .168 * s, hy + .108 * s, hz + .152 * s]
    ], t => lerpVal(.038 * s, .024 * s, t), { color: st, radial: 10 });
  }
  // Sculpted upper eyelids, bulging guardian eyes, obsidian pupils & tiny specular catchlight
  for (const sx of [-1, 1]) {
    F.torus(B, 'paint', .045 * s, .012 * s, hx + sx * .102 * s, hy + .050 * s, hz + .188 * s, { ry: sx * .35, seg: 14, rseg: 6, color: stD });
    F.sph(B, 'paint', .043 * s, hx + sx * .102 * s, hy + .048 * s, hz + .192 * s, { color: stL, seg: 12, rings: 10 });
    F.sph(B, 'paint', .026 * s, hx + sx * .107 * s, hy + .048 * s, hz + .225 * s, { color: eyeCol, seg: 12, rings: 8 });
    F.sph(B, 'paint', .008 * s, hx + sx * .115 * s, hy + .058 * s, hz + .246 * s, { color: fangCol, seg: 6, rings: 4 });
  }
  // Broad sculpted lion bridge of nose, flared nostrils & textured whisker jowls
  F.sph(B, 'paint', .096 * s, hx, hy - .012 * s, hz + .232 * s, { s: [1.28, .82, .98], color: stL, seg: 16, rings: 12 });
  F.sph(B, 'paint', .048 * s, hx, hy + .018 * s, hz + .278 * s, { s: [1.35, .75, .75], color: stAccent, seg: 12, rings: 8 });
  for (const sx of [-1, 1]) {
    F.sph(B, 'paint', .076 * s, hx + sx * .102 * s, hy - .055 * s, hz + .210 * s, { s: [1.08, .86, .98], color: stL, seg: 14, rings: 10 });
    F.sph(B, 'paint', .022 * s, hx + sx * .044 * s, hy - .015 * s, hz + .310 * s, { color: stD, seg: 8, rings: 6 });
    // Sculpted cheek whisker curls
    F.sph(B, 'paint', .034 * s, hx + sx * .168 * s, hy - .055 * s, hz + .165 * s, { s: [.85, .85, 1.2], color: stAccent, seg: 8, rings: 6 });
  }
  // Open roaring lower jaw, dark recessed mouth cavity, curled tongue, 4 fangs & carved rolling stone pearl (口含石珠)!
  F.sph(B, 'paint', .084 * s, hx, hy - .132 * s, hz + .212 * s, { s: [1.28, .64, .95], color: st, seg: 14, rings: 10 });
  F.box(B, 'paint', .135 * s, .062 * s, .085 * s, hx, hy - .118 * s, hz + .225 * s, { color: 1842726 });
  // Carved rolling stone pearl nestled inside the open roaring mouth!
  F.sph(B, 'paint', .036 * s, hx, hy - .092 * s, hz + .248 * s, { color: fangCol, seg: 12, rings: 9 });
  for (const sx of [-1, 1]) {
    // Upper & lower fangs
    F.cone(B, 'paint', .015 * s, .040 * s, hx + sx * .054 * s, hy - .088 * s, hz + .272 * s, { rx: Math.PI, color: fangCol, seg: 7 });
    F.cone(B, 'paint', .013 * s, .032 * s, hx + sx * .048 * s, hy - .126 * s, hz + .268 * s, { color: fangCol, seg: 7 });
  }
  // Sculpted goatee chin curls
  for (const gx of [-.045, 0, .045]) {
    F.sph(B, 'paint', .032 * s, hx + gx * s, hy - .168 * s, hz + .215 * s, { color: stAccent, seg: 8, rings: 6 });
  }
  // Sculpted folded guardian-lion ears with recessed inner conch
  for (const sx of [-1, 1]) {
    F.sph(B, 'paint', .074 * s, hx + sx * .215 * s, hy + .142 * s, hz + .035 * s, { s: [.62, 1.12, .88], rz: -sx * .48, color: st, seg: 12, rings: 9 });
    F.sph(B, 'paint', .042 * s, hx + sx * .208 * s, hy + .138 * s, hz + .068 * s, { s: [.55, .95, .65], rz: -sx * .48, color: stD, seg: 8, rings: 6 });
  }
  // Lush 3-Tier Spiral Stone Curls (三层螺髻鬃毛 — 36 sculpted rosettes catching moonlight!)
  // Tier 1: Front crown & cheek halo (14 curls)
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    const mx = hx + Math.cos(a) * .232 * s;
    const my = hy + .022 * s + Math.sin(a) * .215 * s;
    const mz = hz + (.028 - Math.abs(Math.cos(a)) * .038) * s;
    const col = i % 3 === 0 ? stL : i % 3 === 1 ? stAccent : stD;
    F.sph(B, 'paint', .062 * s, mx, my, mz, { color: col, seg: 10, rings: 8 });
    F.torus(B, 'paint', .042 * s, .012 * s, mx, my, mz + .022 * s, { seg: 10, rseg: 4, color: stD });
  }
  // Tier 2: Crown top crest curls (5 curls)
  for (let i = -2; i <= 2; i++) {
    F.sph(B, 'paint', .058 * s, hx + i * .078 * s, hy + (.225 - Math.abs(i) * .022) * s, hz - .045 * s, {
      color: i % 2 ? stL : stAccent, seg: 10, rings: 7
    });
  }
  // Tier 3: Cascading rear neck & upper-back mane rows (3 rows × 5-6 curls)
  for (let row = 0; row < 3; row++) {
    const span = row === 2 ? 2 : 2;
    for (let k = -span; k <= span; k++) {
      F.sph(B, 'paint', (.066 - row * .005) * s, hx + k * .085 * s, hy - (.04 + row * .115) * s, hz - (.135 + row * .042) * s, {
        color: (row + k) % 2 ? stD : stAccent, seg: 10, rings: 7
      });
    }
  }

  // 5. Sweeping Carved Flame-Scroll Tail (火焰宝尾) hugging the spine & flaring into a 3-lobe cloud plume
  F.taper(B, 'paint', [
    [x, cy + .18 * s, z - .38 * s],
    [x, cy + .32 * s, z - .46 * s],
    [x, cy + .48 * s, z - .38 * s],
    [x, cy + .56 * s, z - .27 * s]
  ], t => lerpVal(.046 * s, .075 * s, Math.sin(t * Math.PI * .78)), { color: stD, radial: 12 });
  F.sph(B, 'paint', .082 * s, x, cy + .57 * s, z - .26 * s, { s: [.95, 1.18, .92], color: stL, seg: 12, rings: 9 });
  for (const sx of [-1, 1]) {
    F.sph(B, 'paint', .055 * s, x + sx * .068 * s, cy + .51 * s, z - .30 * s, { s: [.85, 1.25, .85], rz: sx * .42, color: stAccent, seg: 10, rings: 7 });
  }
}

function addLeafSpray(B, F, ox, oy, oz, radius, leafCount, scale, greens, upward = .32) {
  // Sculpted rosette of layered pointed lanceolate foliage leaves (zero round-ball look!)
  for (let i = 0; i < leafCount; i++) {
    const az = (i / leafCount) * TAU + rand(-.22, .22);
    const len = radius * rand(.78, 1.18);
    const tilt = upward + rand(-.18, .28);
    const tipX = ox + Math.cos(az) * len;
    const tipZ = oz + Math.sin(az) * len;
    const midX = ox + Math.cos(az) * len * .52;
    const midZ = oz + Math.sin(az) * len * .52;
    const midY = oy + len * (tilt + .14);
    const tipY = oy + len * (tilt - .06);
    // Curved tapering leaf blade using 3-point flat ribbon geometry via taper tube squashed vertically
    F.taper(B, 'paintDS', [
      [ox, oy, oz],
      [midX, midY, midZ],
      [tipX, tipY, tipZ]
    ], t => (Math.sin(t * Math.PI) ** .65) * (.048 * scale) + .005 * scale, {
      color: pick(greens), radial: 4
    });
  }
}

function addRosetteBlossom(B, F, x, y, z, s, petalCol, centerCol = 16565850) {
  // Multi-petal camellia / plum / hydrangea blossom with golden stamen core
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * TAU;
    F.sph(B, 'paint', .028 * s, x + Math.cos(a) * .026 * s, y + .006 * s, z + Math.sin(a) * .026 * s, {
      s: [1.15, .48, .92], ry: -a, color: petalCol, seg: 8, rings: 5
    });
  }
  F.sph(B, 'paint', .015 * s, x, y + .016 * s, z, { color: centerCol, seg: 6, rings: 5 });
}

export function buildPottedPlant(B, F, x, y, z, s = 1, kind = 'bush', potCol = 11034687) {
  // Glazed high-segment ceramic planter with foot ring, waist molding, rolled lip, dark soil & pebbles
  F.lathe(B, 'paint', [
    [0, 0], [.185, 0], [.192, .024], [.215, .06], [.265, .21], [.282, .295],
    [.308, .318], [.298, .336], [.252, .336], [.238, .275], [0, .275]
  ].map(([a, b]) => [a * s, b * s]), x, y, z, { seg: 20, color: potCol });
  F.torus(B, 'paint', .274 * s, .012 * s, x, y + .245 * s, z, { rx: Math.PI / 2, seg: 20, rseg: 5, color: scaleLightness(potCol, 1.22) });
  // Dark rich potting soil mound + decorative river pebbles
  const topY = y + .285 * s;
  F.cyl(B, 'paint', .238 * s, .232 * s, .026 * s, x, topY - .015 * s, z, { seg: 18, color: 3220766 });
  for (let p = 0; p < 5; p++) {
    const pa = (p / 5) * TAU + .4, pr = rand(.08, .17) * s;
    F.sph(B, 'stone', rand(.022, .034) * s, x + Math.cos(pa) * pr, topY + .008 * s, z + Math.sin(pa) * pr, {
      s: [1.2, .52, .95], ry: pa, color: pick([7502975, 9410718, 6318704]), seg: 7, rings: 4
    });
  }

  const greens = [3502652, 4624456, 5742926, 7189342];
  const barkCol = 5323044;

  if (kind === 'bush' || kind === 'flower') {
    // Sculpted woody multi-forked Osmanthus / Camellia shrub with branching limbs & radial leaf sprays
    const branches = [
      [0, .22, 0, .02, .44, .01],
      [-.03, .14, .02, -.19, .34, .11],
      [.03, .15, -.02, .18, .36, -.10],
      [.01, .16, .03, .08, .31, .18],
      [-.02, .13, -.03, -.14, .29, -.16]
    ];
    for (const [x0, y0, z0, x1, y1, z1] of branches) {
      F.taper(B, 'paint', [
        [x + x0 * .3 * s, topY, z + z0 * .3 * s],
        [x + x0 * s, topY + y0 * s, z + z0 * s],
        [x + x1 * s, topY + y1 * s, z + z1 * s]
      ], t => lerpVal(.028 * s, .010 * s, t), { color: barkCol, radial: 7 });
      // Layered foliage rosette at each branch crown
      addLeafSpray(B, F, x + x1 * s, topY + y1 * s, z + z1 * s, .17 * s, 6, s * .95, greens, .22);
      addLeafSpray(B, F, x + lerpVal(x0, x1, .55) * s, topY + lerpVal(y0, y1, .55) * s, z + lerpVal(z0, z1, .55) * s, .13 * s, 5, s * .85, greens, .12);
    }
    // Lower collar foliage filling pot rim naturally
    addLeafSpray(B, F, x, topY + .11 * s, z, .21 * s, 8, s * .92, [3502652, 4624456], .16);
    if (kind === 'flower') {
      const bloomCols = [16415382, 16758980, 15984624];
      const spots = [
        [.02, .49, .01], [-.19, .39, .12], [.18, .41, -.09],
        [.09, .36, .19], [-.14, .34, -.15], [.12, .46, .08], [-.08, .44, -.06]
      ];
      spots.forEach(([bx, by, bz], idx) => {
        addRosetteBlossom(B, F, x + bx * s, topY + by * s, z + bz * s, s * 1.1, bloomCols[idx % bloomCols.length]);
      });
    }
  } else if (kind === 'bonsai') {
    // Gnarled sculptural Welcome-Pine Bonsai (迎客松盆景) with Taihu rock & tiered flat needle clouds
    F.sph(B, 'stone', .085 * s, x + .08 * s, topY + .035 * s, z + .04 * s, { s: [1.3, .75, .9], color: 7502975, seg: 10, rings: 7 });
    // Main sinuous trunk
    F.taper(B, 'paint', [
      [x - .02 * s, topY, z],
      [x + .06 * s, topY + .15 * s, z + .02 * s],
      [x - .07 * s, topY + .34 * s, z - .02 * s],
      [x + .02 * s, topY + .52 * s, z + .03 * s]
    ], t => lerpVal(.048 * s, .014 * s, t), { color: barkCol, radial: 8 });
    // Sweeping horizontal bonsai boughs
    F.taper(B, 'paint', [
      [x + .03 * s, topY + .20 * s, z + .01 * s],
      [x + .16 * s, topY + .27 * s, z - .04 * s],
      [x + .26 * s, topY + .30 * s, z - .06 * s]
    ], t => lerpVal(.024 * s, .009 * s, t), { color: barkCol, radial: 6 });
    F.taper(B, 'paint', [
      [x - .05 * s, topY + .31 * s, z - .01 * s],
      [x - .18 * s, topY + .37 * s, z + .05 * s],
      [x - .27 * s, topY + .39 * s, z + .07 * s]
    ], t => lerpVal(.022 * s, .008 * s, t), { color: barkCol, radial: 6 });
    // Layered flat pine-needle clouds made of radiating sprays (crisp botanical silhouette!)
    const pads = [
      [.02, .53, .03, .19, 8],
      [-.26, .40, .07, .16, 7],
      [.25, .31, -.06, .16, 7],
      [-.08, .44, -.07, .13, 6]
    ];
    for (const [dx, dy, dz, rad, n] of pads) {
      addLeafSpray(B, F, x + dx * s, topY + dy * s, z + dz * s, rad * s, n, s * .88, greens, .04);
      addLeafSpray(B, F, x + dx * s, topY + (dy + .045) * s, z + dz * s, rad * .72 * s, n - 2, s * .72, [5742926, 7189342], .14);
    }
  } else {
    // Graceful Chinese Cymbidium Orchid / Iris (春兰/菖蒲盆栽): 16 arching tapering ribbon leaves + orchid blooms!
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * TAU + rand(-.14, .14);
      const inner = i % 2 === 0;
      const h = (inner ? rand(.56, .82) : rand(.38, .58)) * s;
      const spread = (inner ? rand(.28, .44) : rand(.48, .72));
      const ca = Math.cos(ang), sa = Math.sin(ang);
      F.taper(B, 'paintDS', [
        [x + ca * .03 * s, topY, z + sa * .03 * s],
        [x + ca * h * .28 * spread, topY + h * .56, z + sa * h * .28 * spread],
        [x + ca * h * .76 * spread, topY + h * .86, z + sa * h * .76 * spread],
        [x + ca * h * 1.18 * spread, topY + h * .72, z + sa * h * 1.18 * spread]
      ], t => (1 - t * .84) * .026 * s, { color: pick(greens), radial: 4 });
    }
    // Two slender arching orchid flower spikes with pale jade-white blossoms
    for (let f = 0; f < 2; f++) {
      const fa = .7 + f * 3.1;
      const fh = .66 * s;
      const bx = x + Math.cos(fa) * .16 * s, bz = z + Math.sin(fa) * .16 * s;
      F.taper(B, 'paint', [
        [x, topY, z],
        [x + Math.cos(fa) * .08 * s, topY + fh * .58, z + Math.sin(fa) * .08 * s],
        [bx, topY + fh, bz]
      ], t => lerpVal(.010 * s, .005 * s, t), { color: 6266962, radial: 5 });
      addRosetteBlossom(B, F, bx, topY + fh, bz, s * .88, 16184546, 15714122);
      addRosetteBlossom(B, F, x + Math.cos(fa) * .12 * s, topY + fh * .78, z + Math.sin(fa) * .12 * s, s * .75, 16184546, 15714122);
    }
  }
}

export function buildCourtyardTree(B, F, x, y, z, s = 1, kind = 'maple') {
  // Exquisite Chinese courtyard specimen tree (庭院古枫/丹桂) inside carved octagonal stone planter
  const curbR = .62 * s;
  F.cyl(B, 'stone', curbR, curbR * 1.04, .24 * s, x, y, z, { seg: 8, color: 9410718 });
  F.cyl(B, 'stone', curbR * 1.08, curbR * 1.08, .05 * s, x, y + .22 * s, z, { seg: 8, color: 10529452 });
  F.cyl(B, 'paint', curbR * .88, curbR * .88, .04 * s, x, y + .20 * s, z, { seg: 8, color: 3220766 });
  // Moss mounds & Taihu garden rock around roots
  F.sph(B, 'stone', .18 * s, x + .24 * s, y + .28 * s, z + .14 * s, { s: [1.2, .85, .9], color: 7502975, seg: 10, rings: 7 });
  for (let m = 0; m < 6; m++) {
    const ma = (m / 6) * TAU;
    F.sph(B, 'paint', .13 * s, x + Math.cos(ma) * .34 * s, y + .23 * s, z + Math.sin(ma) * .34 * s, {
      s: [1.2, .38, 1.1], color: pick([4624456, 5742926]), seg: 8, rings: 5
    });
  }

  const ty = y + .21 * s;
  const bark = 4666402;
  // Gnarled, gently curving main trunk
  F.taper(B, 'paint', [
    [x, ty, z],
    [x - .08 * s, ty + .55 * s, z + .05 * s],
    [x + .06 * s, ty + 1.18 * s, z - .04 * s],
    [x + .02 * s, ty + 1.72 * s, z + .02 * s]
  ], t => lerpVal(.145 * s, .058 * s, t), { color: bark, radial: 10 });

  const foliageCols = kind === 'maple'
    ? [12008498, 13847858, 15229498, 10234410, 14712638]
    : [3502652, 4624456, 5742926, 7189342, 8568414];

  // 6 sweeping architectural limbs with multi-layered flat leaf-spray canopies
  const limbs = [
    [-.02, 1.05, .02, -.78, 1.62, .42, .48],
    [.04, 1.18, -.02, .84, 1.78, -.35, .52],
    [.02, 1.32, .03, .55, 1.98, .66, .46],
    [-.03, 1.42, -.02, -.62, 2.08, -.58, .48],
    [.03, 1.58, .01, .16, 2.38, .12, .56],
    [-.01, 1.50, .02, -.28, 2.22, .52, .42]
  ];
  for (const [x0, y0, z0, x1, y1, z1, rad] of limbs) {
    const mx = (x0 + x1) * .52, my = (y0 + y1) * .54 + .08, mz = (z0 + z1) * .52;
    F.taper(B, 'paint', [
      [x + x0 * s, ty + y0 * s, z + z0 * s],
      [x + mx * s, ty + my * s, z + mz * s],
      [x + x1 * s, ty + y1 * s, z + z1 * s]
    ], t => lerpVal(.052 * s, .016 * s, t), { color: bark, radial: 7 });
    // Two overlapping fan-like leaf clusters per branch tip for lush layered silhouette
    addLeafSpray(B, F, x + x1 * s, ty + y1 * s, z + z1 * s, rad * s, 9, s * 1.45, foliageCols, .08);
    addLeafSpray(B, F, x + (x1 * .82) * s, ty + (y1 + .15) * s, z + (z1 * .82) * s, rad * .76 * s, 7, s * 1.22, foliageCols, .18);
  }
}

export function buildSpeaker(B, F, x, y, z) {
  F.box(B, 'paint', .34, .52, .26, x, y, z, { color: PALETTE.metal });
  F.cyl(B, 'paint', .12, .12, .03, x, y + .16, z + .13, { rx: Math.PI / 2, seg: 12, color: 3752282 });
  F.cyl(B, 'paint', .06, .06, .03, x, y + .38, z + .13, { rx: Math.PI / 2, seg: 10, color: 3752282 });
  F.torus(B, 'neonB', .125, .012, x, y + .16, z + .145, { seg: 16, rseg: 4, color: 16732096, mul: 2.4 });
}

export function buildDisplayCase(B, F, w, h, d, x, y, z, tierFn) {
  F.box(B, 'paint', w, .05, d, x, y, z, { color: PALETTE.metal });
  F.box(B, 'paint', w, .05, d, x, y + h - .05, z, { color: PALETTE.metal });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      F.box(B, 'paint', .05, h - .1, .05, x + sx * (w / 2 - .025), y + .05, z + sz * (d / 2 - .025), { color: PALETTE.metal });
    }
  }
  F.plane(B, 'neonD', w - .1, h - .1, x, y + h / 2, z - d / 2 + .05, { color: 2781096, mul: .9 });
  F.plane(B, 'glass', w - .1, h - .1, x, y + h / 2, z + d / 2 - .025);
  const tiers = 3;
  for (let i = 1; i < tiers; i++) {
    const ty = y + .05 + ((h - .1) * i) / tiers;
    F.box(B, 'paint', w - .1, .025, d - .1, x, ty - .025, z, { color: 2765122 });
    F.box(B, 'neonC', w - .1, .02, .02, x, ty - .05, z + d / 2 - .07, { color: 3533055, mul: 2.6 });
  }
  if (tierFn) {
    for (let i = 0; i < tiers; i++) {
      tierFn(B, F, x, y + .05 + ((h - .1) * i) / tiers, z, w - .1, (h - .1) / tiers, i);
    }
  }
}

export function buildPedestal(B, F, x, y, z) {
  F.cyl(B, 'paint', .16, .2, .05, x, y, z, { seg: 10, color: PALETTE.metal });
  F.cyl(B, 'paint', .03, .03, .85, x, y + .05, z, { seg: 6, color: PALETTE.metal });
  F.box(B, 'neonC', .34, .02, .02, x, y + .9, z, { color: 3533055, mul: 2.4 });
}

export function buildVendingMachine(B, F, x, y, z, w = 1.05, h = 1.95, d = .7) {
  F.box(B, 'paint', w, h, d, x, y, z, { color: 1713984 });
  F.box(B, 'paint', w + .06, .08, d + .06, x, y + h, z, { color: 2767450 });
  F.box(B, 'neonC', .03, h - .2, .03, x - w / 2 - .01, y + .1, z + d / 2 + .01, { color: 3533055, mul: 2.6 });
  F.box(B, 'neonB', .03, h - .2, .03, x + w / 2 + .01, y + .1, z + d / 2 + .01, { color: 16732096, mul: 2.6 });
}

export function buildStreetLamp(B, F, x, y, z, arm = 1.5, h = 4.6) {
  F.cyl(B, 'paint', .16, .2, .14, x, y, z, { seg: 8, color: PALETTE.metal });
  F.cyl(B, 'paint', .06, .085, h, x, y + .14, z, { seg: 8, color: 2765122 });
  F.beam(B, 'paint', [x, y + h + .1, z], [x + arm, y + h + .42, z], .08, { color: 2765122 });
  F.box(B, 'paint', .9, .07, .22, x + arm + .25, y + h + .36, z, { color: 2765122 });
  F.box(B, 'neonA', .8, .03, .14, x + arm + .25, y + h + .33, z, { color: 12580095, mul: 2.4 });
  F.torus(B, 'neonB', .14, .02, x, y + h * .62, z, { rx: Math.PI / 2, seg: 14, rseg: 4, color: 16732096, mul: 2.4 });
  F.torus(B, 'neonC', .14, .02, x, y + h * .3, z, { rx: Math.PI / 2, seg: 14, rseg: 4, color: 3533055, mul: 2.2 });
  F.cyl(B, 'paint', .01, .01, .3, x + arm - .3, y + h, z, { seg: 4, color: 2759188 });
  F.box(B, 'paper', .26, .3, .26, x + arm - .3, y + h - .32, z, { color: 16767392 });
  F.box(B, 'paint', .32, .04, .32, x + arm - .3, y + h - .02, z, { color: PALETTE.woodD });
  F.box(B, 'paint', .32, .04, .32, x + arm - .3, y + h - .36, z, { color: PALETTE.woodD });
}

export function buildUtilityPole(B, F, x, y, z, h = 7.2) {
  F.cyl(B, 'paint', .09, .13, h, x, y, z, { seg: 8, color: 5857643 });
  for (const [py, aw] of [[h - .5, 1.8], [h - 1.3, 1.3]]) {
    F.box(B, 'paint', aw, .09, .09, x, y + py, z, { color: 3818064 });
    for (const k of [-.42, 0, .42]) F.cyl(B, 'paint', .035, .045, .12, x + k * aw, y + py + .09, z, { seg: 6, color: 13623528 });
  }
  F.box(B, 'paint', .42, .6, .36, x + .02, y + h - 2.6, z + .25, { color: 4871524 });
  F.box(B, 'neonD', .06, .06, .02, x + .1, y + h - 2.3, z + .44, { color: 6094768, mul: 2.2 });
}

export function buildSecurityCam(B, F, x, y, z) {
  F.box(B, 'paint', .1, .1, .06, x, y, z, { color: PALETTE.metal });
  F.beam(B, 'paint', [x, y + .05, z], [x, y + .05, z + .22], .035, { color: PALETTE.metal });
  F.cyl(B, 'paint', .075, .075, .26, x, y - .02, z + .26, { rx: Math.PI / 2 + .45, seg: 8, color: 14673642 });
  F.cyl(B, 'neonD', .045, .045, .02, x, y - .085, z + .375, { rx: Math.PI / 2 + .45, seg: 8, color: 16726843, mul: 2.6 });
}

export function buildFlowerWindow(B, F, w, h, barCol = 4608604) {
  F.box(B, 'stone', w + .2, .1, .58, 0, -h / 2 - .1, 0, { color: 8358030, uv: 2 });
  F.box(B, 'stone', w + .2, .1, .58, 0, h / 2, 0, { color: 8358030, uv: 2 });
  F.box(B, 'stone', .1, h, .58, -w / 2 - .05, -h / 2, 0, { color: 8358030, uv: 2 });
  F.box(B, 'stone', .1, h, .58, w / 2 + .05, -h / 2, 0, { color: 8358030, uv: 2 });
  const step = .34, hw = w / 2, hh = h / 2;
  for (let i = -6; i <= 6; i++) {
    const off = i * step;
    let a = Math.max(-hw, -hh + off), b = Math.min(hw, hh + off);
    if (b - a > .05) F.beam(B, 'paint', [a, a - off, 0], [b, b - off, 0], .045, { color: barCol });
    a = Math.max(-hw, -hh - off);
    b = Math.min(hw, hh - off);
    if (b - a > .05) F.beam(B, 'paint', [a, -a - off, 0], [b, -b - off, 0], .045, { color: barCol });
  }
}

export function buildPalaceLantern(B, F, x, y, z, s = 1) {
  // Exquisite carved hexagonal Chinese palace lantern (雕花六角宫灯) with glowing warm panes & crimson tassel
  const r = .24 * s, h = .38 * s;
  const topY = y - .34 * s;
  F.cyl(B, 'paint', .012 * s, .012 * s, .34 * s, x, topY, z, { seg: 8, color: 2759188 });
  F.cyl(B, 'paint', .04 * s, .04 * s, .025 * s, x, y - .025 * s, z, { seg: 12, color: PALETTE.gold });
  // Carved hexagonal canopy cap + upturned corner eaves
  F.cone(B, 'wood', r * 1.18, .12 * s, x, topY - .10 * s, z, { seg: 6, color: PALETTE.woodD });
  F.cyl(B, 'wood', r * 1.06, r * 1.06, .035 * s, x, topY - .12 * s, z, { seg: 6, color: PALETTE.gold });
  // Glowing warm parchment body
  F.cyl(B, 'paper', r * .88, r * .82, h, x, topY - .12 * s - h, z, { seg: 6, color: 16768166 });
  // 6 carved rosewood corner ribs + upturned eave finials
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const cx = x + Math.cos(a) * r * .92;
    const cz = z + Math.sin(a) * r * .92;
    F.cyl(B, 'wood', .016 * s, .016 * s, h + .04 * s, cx, topY - .14 * s - h, cz, { seg: 6, color: PALETTE.woodD });
    F.sph(B, 'paint', .022 * s, x + Math.cos(a) * r * 1.18, topY - .08 * s, z + Math.sin(a) * r * 1.18, { seg: 8, rings: 5, color: PALETTE.gold });
  }
  // Bottom carved wooden ring + red silk tassel
  const botY = topY - .12 * s - h;
  F.cyl(B, 'wood', r * .92, r * .72, .05 * s, x, botY - .05 * s, z, { seg: 6, color: PALETTE.woodD });
  F.torus(B, 'paint', r * .82, .012 * s, x, botY, z, { rx: Math.PI / 2, seg: 18, rseg: 5, color: PALETTE.gold });
  F.sph(B, 'paint', .03 * s, x, botY - .08 * s, z, { seg: 8, rings: 6, color: PALETTE.gold });
  F.cyl(B, 'paint', .014 * s, .032 * s, .24 * s, x, botY - .32 * s, z, { seg: 10, color: 13120043 });
}

export function buildCenser(B, F, x, y, z, s = 1, col = PALETTE.celadon) {
  // Traditional tripod Boshan incense burner (博山香炉) with dragon-ear handles & pierced lotus dome
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + .4;
    F.cyl(B, 'paint', .014 * s, .018 * s, .065 * s, x + Math.cos(a) * .065 * s, y, z + Math.sin(a) * .065 * s, { seg: 8, color: PALETTE.gold });
  }
  F.lathe(B, 'paint', [
    [0, 0], [.072, .01], [.102, .048], [.098, .092], [.082, .112], [.094, .122], [.076, .125], [0, .11]
  ].map(([a, b]) => [a * s, b * s]), x, y + .05 * s, z, { seg: 18, color: col });
  // Pierced golden dome lid + lotus knob
  F.sph(B, 'paint', .076 * s, x, y + .165 * s, z, { s: [1, .72, 1], seg: 14, rings: 8, color: PALETTE.gold });
  F.sph(B, 'paint', .022 * s, x, y + .232 * s, z, { seg: 8, rings: 6, color: PALETTE.gold });
  for (const side of [-1, 1]) {
    F.torus(B, 'paint', .032 * s, .01 * s, x + side * .106 * s, y + .135 * s, z, { seg: 10, rseg: 4, color: PALETTE.gold });
  }
}

export function buildScholarSet(B, F, x, y, z) {
  // Four Treasures of the Study (文房四宝): inkstone, brush hanger, porcelain brush pot, jade paperweight & vermilion seal box
  // Carved black She inkstone (砚台) + ink stick
  F.box(B, 'stone', .24, .032, .16, x - .18, y, z + .06, { color: 2303790 });
  F.box(B, 'paint', .17, .012, .11, x - .18, y + .026, z + .06, { color: 1118742 });
  F.box(B, 'paint', .026, .018, .12, x - .02, y, z + .07, { ry: .25, color: 1711138 });
  // Rosewood brush hanger (笔架) with 3 suspended calligraphy brushes
  const bx = x + .24, bz = z - .16;
  F.box(B, 'wood', .32, .035, .07, bx, y, bz, { color: PALETTE.woodD });
  for (const sx of [-.12, .12]) {
    F.cyl(B, 'wood', .012, .014, .32, bx + sx, y + .035, bz, { seg: 8, color: PALETTE.woodD });
  }
  F.cyl(B, 'wood', .012, .012, .30, bx, y + .345, bz, { rz: Math.PI / 2, seg: 8, color: PALETTE.woodM });
  for (let i = -1; i <= 1; i++) {
    const px = bx + i * .072;
    F.cyl(B, 'paint', .008, .009, .18, px, y + .145, bz, { seg: 8, color: i === 0 ? 11567442 : 9067054 });
    F.cone(B, 'paint', .012, .048, px, y + .098, bz, { rx: Math.PI, seg: 8, color: i === 1 ? 15590870 : 2566186 });
  }
  // Celadon porcelain brush pot (笔筒) holding scrolls & brushes
  F.cyl(B, 'paint', .058, .054, .16, x - .42, y, z - .16, { seg: 16, color: PALETTE.celadon });
  F.cyl(B, 'paint', .018, .018, .24, x - .44, y + .04, z - .15, { rz: .16, seg: 10, color: PALETTE.paper });
  F.cyl(B, 'paint', .014, .014, .22, x - .40, y + .04, z - .17, { rz: -.18, seg: 10, color: PALETTE.woodM });
  // Vermilion porcelain seal paste box (印泥盒) + carved jade seal stamp
  F.cyl(B, 'paint', .042, .044, .032, x + .08, y, z + .14, { seg: 14, color: 14674158 });
  F.cyl(B, 'paint', .034, .034, .008, x + .08, y + .03, z + .14, { seg: 14, color: 13120043 });
  F.box(B, 'paint', .036, .062, .036, x + .17, y, z + .13, { color: 7974018 });
  // Jade paperweight bar
  F.box(B, 'paint', .26, .022, .034, x - .12, y, z - .18, { ry: .06, color: 6661770 });
}

export function buildGuqinStand(B, F, x, y, z) {
  // Carved rosewood Guqin table (琴案) with 7-string traditional Chinese Guqin (古琴)
  buildTable(B, F, 1.38, .48, .72, PALETTE.woodD, x, y, z);
  const qy = y + .72;
  // Tapered curved lacquer soundboard (head on -X, narrower tail on +X)
  F.box(B, 'paint', .72, .052, .22, x - .18, qy, z, { color: 3609114 });
  F.box(B, 'paint', .46, .044, .16, x + .34, qy, z, { color: 3609114 });
  F.box(B, 'paint', .05, .058, .23, x - .54, qy, z, { color: PALETTE.gold }); // Yue Shan bridge
  F.box(B, 'paint', .04, .05, .17, x + .56, qy, z, { color: PALETTE.gold });
  // 13 pearl/jade position inlays (十三徽) along front edge
  for (let i = 0; i < 9; i++) {
    F.sph(B, 'paint', .008, x - .42 + i * .108, qy + .052, z + .068, { seg: 6, rings: 4, color: 16249820 });
  }
  // 7 shimmering silk strings
  for (let s = 0; s < 5; s++) {
    const sz = z - .052 + s * .026;
    F.box(B, 'paint', 1.06, .005, .005, x + .01, qy + .054, sz, { color: 15586712 });
  }
  // Crimson silk tassel hanging off the tuning head
  F.cyl(B, 'paint', .012, .024, .18, x - .56, qy - .16, z + .04, { seg: 8, color: 13120043 });
}

export function buildDuobaoge(B, F, w, h, d, x = 0, y = 0, z = 0) {
  // Asymmetric Chinese curio display cabinet (博古架) stocked with porcelain vases, jade bi-disc, & scholar artifacts
  const frameT = .052;
  F.box(B, 'wood', w, .18, d, x, y, z, { color: PALETTE.woodD });
  F.box(B, 'wood', w + .06, .06, d + .04, x, y + h - .06, z, { color: PALETTE.woodD });
  for (const sx of [-1, 1]) {
    F.box(B, 'wood', frameT, h - .24, d, x + sx * (w / 2 - frameT / 2), y + .18, z, { color: PALETTE.woodD });
  }
  // Staggered asymmetrical Chinese lattice dividers
  const y1 = y + .64, y2 = y + 1.18, y3 = y + 1.66;
  F.box(B, 'wood', w - frameT * 2, .042, d - .04, x, y1, z, { color: PALETTE.woodM });
  F.box(B, 'wood', w * .58, .042, d - .04, x - w * .18, y2, z, { color: PALETTE.woodM });
  F.box(B, 'wood', w * .44, .042, d - .04, x + w * .25, y2 - .14, z, { color: PALETTE.woodM });
  F.box(B, 'wood', w - frameT * 2, .042, d - .04, x, y3, z, { color: PALETTE.woodM });
  F.box(B, 'wood', .042, y2 - y1, d - .04, x + w * .08, y1, z, { color: PALETTE.woodM });
  F.box(B, 'wood', .042, y3 - y2, d - .04, x - w * .14, y2, z, { color: PALETTE.woodM });
  F.box(B, 'wood', .042, h - .06 - y3, d - .04, x + w * .16, y3, z, { color: PALETTE.woodM });

  // Curio treasures placed inside each niche (museum-grade sculpted antiques, zero clipping!)
  buildPorcelainGourd(B, F, x - w * .26, y + .18, z, .95, PALETTE.celadon);
  buildLacquerBox(B, F, w * .34, .16, d * .74, x + w * .22, y + .18, z, 8204320);
  buildCenser(B, F, x - w * .22, y1 + .042, z, 1.05, PALETTE.celadon);
  // Jade Bi-Disc on miniature wooden stand
  F.box(B, 'wood', .18, .04, .08, x + w * .28, y1 + .042, z, { color: PALETTE.woodD });
  F.torus(B, 'paint', .11, .032, x + w * .28, y1 + .19, z, { seg: 18, rseg: 6, color: 6661770 });
  buildScrollJar(B, F, x - w * .30, y2 + .042, z, .88, 15265520);
  buildBooks(B, F, 5, x - w * .01, y2 + .042, z, { h: .28, d: d * .65, maxW: w * .24 });
  buildTeapot(B, F, x + w * .25, y2 - .10, z, .88, 9063226);
  buildTeaJar(B, F, x - w * .18, y3 + .042, z, .75, 7311258);
  buildPorcelainGourd(B, F, x + w * .30, y3 + .042, z, .78, 10470345);
}

export function buildApothecaryCabinet(B, F, w, h, d, x = 0, y = 0, z = 0) {
  // Traditional Chinese tea-leaf drawer chest (百子茶柜) with 4x4 drawers, brass pulls & top tea jars
  F.box(B, 'wood', w, h, d, x, y, z, { color: PALETTE.woodD });
  F.box(B, 'wood', w + .08, .065, d + .08, x, y + h, z, { color: PALETTE.woodM });
  const cols = 4, rows = 4;
  const dw = (w - .14) / cols, dh = (h - .22) / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const dx = x - (w - .14) / 2 + (c + .5) * dw;
      const dy = y + .12 + r * dh;
      F.box(B, 'wood', dw - .032, dh - .036, .035, dx, dy, z + d / 2 + .005, { color: 7815210 });
      // White label tag + brass ring pull
      F.box(B, 'paint', dw * .36, dh * .22, .012, dx, dy + dh * .56, z + d / 2 + .024, { color: 15590870 });
      F.torus(B, 'paint', .022, .006, dx, dy + dh * .36, z + d / 2 + .028, { seg: 10, rseg: 4, color: PALETTE.gold });
    }
  }
  // Porcelain tea canisters & celadon vase resting neatly on top
  const topY = y + h + .065;
  buildTeaJar(B, F, x - w * .34, topY, z, .82, 7311258);
  buildCanister(B, F, x - w * .08, topY, z, 4160085, 1.15);
  buildCanister(B, F, x + w * .12, topY, z, 9056036, 1.05);
  buildVase(B, F, x + w * .34, topY, z, .92, PALETTE.celadon);
}

export function buildBonsaiStand(B, F, x, y, z, s = 1, blossom = false) {
  // Tall carved rosewood pedestal stand (几案花架) + ceramic pot + sculptural pine or crimson plum bonsai
  const sh = .68 * s, sw = .38 * s;
  F.box(B, 'wood', sw, .04 * s, sw, x, y + sh - .04 * s, z, { color: PALETTE.woodD });
  F.box(B, 'wood', sw * .86, .025 * s, sw * .86, x, y + .16 * s, z, { color: PALETTE.woodM });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      F.box(B, 'wood', .036 * s, sh - .04 * s, .036 * s, x + sx * (sw * .40), y, z + sz * (sw * .40), { color: PALETTE.woodD });
    }
  }
  // Glazed ceramic planter basin
  const py = y + sh;
  F.lathe(B, 'paint', [
    [0, 0], [.11, 0], [.16, .07], [.175, .14], [.15, .145], [0, .12]
  ].map(([a, b]) => [a * s, b * s]), x, py, z, { seg: 18, color: blossom ? 14674158 : PALETTE.celadon });
  F.cyl(B, 'paint', .145 * s, .145 * s, .018 * s, x, py + .12 * s, z, { seg: 14, color: 3680802 });
  // Gnarled bonsai trunk + spreading twigs
  const ty = py + .12 * s;
  F.taper(B, 'paint', [
    [x, ty, z],
    [x - .05 * s, ty + .14 * s, z + .02 * s],
    [x + .07 * s, ty + .28 * s, z - .02 * s],
    [x - .03 * s, ty + .42 * s, z + .03 * s]
  ], t => lerpVal(.038 * s, .012 * s, t), { color: 4861984, radial: 8 });
  F.taper(B, 'paint', [
    [x - .04 * s, ty + .17 * s, z + .01 * s],
    [x - .15 * s, ty + .26 * s, z + .04 * s]
  ], t => lerpVal(.02 * s, .008 * s, t), { color: 4861984, radial: 6 });
  F.taper(B, 'paint', [
    [x + .05 * s, ty + .25 * s, z - .01 * s],
    [x + .16 * s, ty + .33 * s, z - .04 * s]
  ], t => lerpVal(.019 * s, .008 * s, t), { color: 4861984, radial: 6 });
  if (blossom) {
    // Crimson winter plum blossoms (寒梅盆景) with fine 5-petal rosettes along gnarled twigs
    for (const [dx, dy, dz, bs] of [
      [-.15, .27, .04, 1.05], [-.08, .23, .06, .88], [.16, .34, -.04, 1.12],
      [.09, .31, -.06, .92], [-.03, .44, .03, 1.15], [.03, .38, .05, .90], [-.07, .38, -.03, .85]
    ]) {
      addRosetteBlossom(B, F, x + dx * s, ty + dy * s, z + dz * s, s * bs, 15226728, 16765286);
    }
  } else {
    // Sculptural layered pine needle clouds (迎客松盆景)
    const greens = [3502652, 4624456, 5742926, 7189342];
    for (const [dx, dy, dz, rad] of [[-.15, .26, .04, .14], [.16, .33, -.04, .15], [-.03, .44, .03, .17]]) {
      addLeafSpray(B, F, x + dx * s, ty + dy * s, z + dz * s, rad * s, 7, s * .78, greens, .06);
      addLeafSpray(B, F, x + dx * s, ty + (dy + .04) * s, z + dz * s, rad * .72 * s, 5, s * .65, [5742926, 7189342], .16);
    }
  }
}

export function buildTieredBox(B, F, x, y, z, s = 1) {
  // Traditional lacquered red & gold tiered pastry box (漆器攒盒)
  for (let i = 0; i < 3; i++) {
    F.cyl(B, 'paint', .125 * s, .125 * s, .052 * s, x, y + i * .055 * s, z, { seg: 18, color: i === 1 ? 11548458 : 9056036 });
    F.torus(B, 'paint', .127 * s, .006 * s, x, y + (i + 1) * .054 * s, z, { rx: Math.PI / 2, seg: 18, rseg: 4, color: PALETTE.gold });
  }
  F.sph(B, 'paint', .022 * s, x, y + .175 * s, z, { seg: 10, rings: 6, color: PALETTE.gold });
}
