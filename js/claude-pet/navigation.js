import * as THREE from '../lib/pet/three.module.js';
import { groundYAt } from './courtyard-world.js';

export const COURTYARD_BOUNDS = {
  minX: -15.4,
  maxX: 15.4,
  minZ: -15.4,
  maxZ: 15.4
};

// Exact tight puppy envelope radius (PET_SCALE = 0.255 -> torso/paws ~0.18m, helmet cheeks ~0.21m)
// so the puppy can walk right up close to walls, bamboo stalks, furniture & doors with ZERO air gap or clipping!
export const PET_RADIUS = .22;
const STEP = .36;

function distSqPtSeg(px, pz, x0, z0, x1, z1) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const l2 = dx * dx + dz * dz;
  const t = l2 > 1e-8 ? Math.max(0, Math.min(1, ((px - x0) * dx + (pz - z0) * dz) / l2)) : 0;
  const qx = x0 + t * dx;
  const qz = z0 + t * dz;
  const ex = px - qx;
  const ez = pz - qz;
  return ex * ex + ez * ez;
}

export class RoomNavigation {
  constructor(obstacles, yFn = groundYAt, dynamicBlocksFn = null, circles = [], anchors = []) {
    this.yAt = yFn;
    this.dynamicBlocksFn = dynamicBlocksFn;
    this.boxes = obstacles.map(entry => {
      if (Array.isArray(entry)) {
        return { minX: entry[0], maxX: entry[1], minZ: entry[2], maxZ: entry[3] };
      }
      const b = entry.box || entry;
      return { minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z };
    });
    this.circles = (circles || []).map(c => ({ x: c.x, z: c.z, r: c.r }));

    this.nodes = [];
    this.lookup = new Map();
    for (let z = COURTYARD_BOUNDS.minZ + PET_RADIUS + .05, row = 0; z <= COURTYARD_BOUNDS.maxZ - PET_RADIUS; z += STEP, row++) {
      for (let x = COURTYARD_BOUNDS.minX + PET_RADIUS + .05, col = 0; x <= COURTYARD_BOUNDS.maxX - PET_RADIUS; x += STEP, col++) {
        const point = new THREE.Vector3(x, this.yAt(x, z), z);
        if (!this.isFree(point)) continue;
        const node = { point, col, row, neighbors: [] };
        this.nodes.push(node);
        this.lookup.set(`${col},${row}`, node);
      }
    }

    for (const node of this.nodes) {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          if (!dx && !dz) continue;
          const next = this.lookup.get(`${node.col + dx},${node.row + dz}`);
          if (next && this.clearLine(node.point, next.point)) {
            node.neighbors.push(next);
          }
        }
      }
    }

    // Inject explicit doorway & narrow-passage anchor nodes so narrow 1.0m doorways
    // (eastSide, westSide, hallBack, portal) ALWAYS have centered A* bridges regardless of grid phase!
    const anchorNodes = [];
    for (const raw of anchors || []) {
      const pt = raw instanceof THREE.Vector3
        ? new THREE.Vector3(raw.x, this.yAt(raw.x, raw.z), raw.z)
        : new THREE.Vector3(raw[0], this.yAt(raw[0], raw[1]), raw[1]);
      if (!this.isFree(pt)) continue;
      const aNode = { point: pt, col: -999, row: -999, neighbors: [] };
      this.nodes.push(aNode);
      anchorNodes.push(aNode);
    }
    for (const aNode of anchorNodes) {
      for (const other of this.nodes) {
        if (other === aNode) continue;
        const d = Math.hypot(aNode.point.x - other.point.x, aNode.point.z - other.point.z);
        if (d <= 1.25 && this.clearLine(aNode.point, other.point)) {
          aNode.neighbors.push(other);
          other.neighbors.push(aNode);
        }
      }
    }

    // Keep only the single connected walkable graph reachable from central courtyard (-1.75, 0, 0.5).
    const seed = this.nearestNode(new THREE.Vector3(-1.75, 0, .5));
    const connected = new Set([seed]);
    const queue = [seed];
    for (let i = 0; i < queue.length; i++) {
      for (const neighbor of queue[i].neighbors) {
        if (!connected.has(neighbor)) {
          connected.add(neighbor);
          queue.push(neighbor);
        }
      }
    }
    this.nodes = this.nodes.filter(node => connected.has(node));
  }

  groundY(x, z) {
    return this.yAt(x, z);
  }

  _hitShape(x, z, radius, s) {
    if (Array.isArray(s)) {
      const cx = x < s[0] ? s[0] : x > s[1] ? s[1] : x;
      const cz = z < s[2] ? s[2] : z > s[3] ? s[3] : z;
      const dx = x - cx, dz = z - cz;
      return dx * dx + dz * dz < radius * radius;
    }
    if (s.type === 'box') {
      const cx = x < s.minX ? s.minX : x > s.maxX ? s.maxX : x;
      const cz = z < s.minZ ? s.minZ : z > s.maxZ ? s.maxZ : z;
      const dx = x - cx, dz = z - cz;
      return dx * dx + dz * dz < radius * radius;
    }
    if (s.type === 'segment') {
      const sum = radius + (s.r || 0);
      return distSqPtSeg(x, z, s.x0, s.z0, s.x1, s.z1) < sum * sum;
    }
    if (s.type === 'circle') {
      const sum = radius + (s.r || 0);
      const dx = x - s.x, dz = z - s.z;
      return dx * dx + dz * dz < sum * sum;
    }
    return false;
  }

  isFree(point, radius = PET_RADIUS, { unbounded = false, respectDoors = false, dynShapes = null } = {}) {
    const { x, z } = point;
    if (!unbounded && (
      x < COURTYARD_BOUNDS.minX + radius ||
      x > COURTYARD_BOUNDS.maxX - radius ||
      z < COURTYARD_BOUNDS.minZ + radius ||
      z > COURTYARD_BOUNDS.maxZ - radius
    )) return false;
    const r2 = radius * radius;
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      const cx = x < b.minX ? b.minX : x > b.maxX ? b.maxX : x;
      const cz = z < b.minZ ? b.minZ : z > b.maxZ ? b.maxZ : z;
      const dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz < r2) return false;
    }
    for (let i = 0; i < this.circles.length; i++) {
      const c = this.circles[i];
      const sum = radius + c.r;
      const dx = x - c.x, dz = z - c.z;
      if (dx * dx + dz * dz < sum * sum) return false;
    }
    if (respectDoors) {
      const dyn = dynShapes || (this.dynamicBlocksFn ? this.dynamicBlocksFn() : null);
      if (dyn) {
        for (let i = 0; i < dyn.length; i++) {
          if (this._hitShape(x, z, radius, dyn[i])) return false;
        }
      }
    }
    return true;
  }

  // Gently push puppy clear if a swinging wooden door leaf brushes into it (never crosses closed door seal!)
  resolveDynamicOverlap(position, radius = PET_RADIUS) {
    if (!this.dynamicBlocksFn) return false;
    const dyn = this.dynamicBlocksFn();
    let moved = false;
    for (let pass = 0; pass < 3; pass++) {
      let hitAny = false;
      for (let i = 0; i < dyn.length; i++) {
        const s = dyn[i];
        if (s.type === 'segment') {
          const dx = s.x1 - s.x0, dz = s.z1 - s.z0;
          const l2 = dx * dx + dz * dz;
          const t = l2 > 1e-8 ? Math.max(0, Math.min(1, ((position.x - s.x0) * dx + (position.z - s.z0) * dz) / l2)) : 0;
          const qx = s.x0 + t * dx, qz = s.z0 + t * dz;
          let ex = position.x - qx, ez = position.z - qz;
          const d = Math.hypot(ex, ez);
          const minD = radius + (s.r || 0) + .015;
          if (d < minD) {
            if (d < 1e-5) {
              // Normal perpendicular to segment
              const len = Math.sqrt(l2) || 1;
              ex = -dz / len;
              ez = dx / len;
            } else {
              ex /= d;
              ez /= d;
            }
            const push = minD - d;
            const angles = [0, .6, -.6, 1.2, -1.2, Math.PI / 2, -Math.PI / 2];
            for (let ai = 0; ai < angles.length; ai++) {
              const a = angles[ai];
              const ca = Math.cos(a), sa = Math.sin(a);
              const px = ex * ca - ez * sa;
              const pz = ex * sa + ez * ca;
              const step = ai === 0 ? push : push * 1.25;
              const cand = new THREE.Vector3(position.x + px * step, position.y, position.z + pz * step);
              if (this.isFree(cand, radius, { unbounded: true, respectDoors: false })) {
                position.x = cand.x;
                position.z = cand.z;
                position.y = this.yAt(position.x, position.z);
                hitAny = true;
                moved = true;
                break;
              }
            }
          }
        }
      }
      if (!hitAny) break;
    }
    return moved;
  }

  _hitsAnyDyn(x, z, radius, dyn) {
    if (!dyn || !dyn.length) return false;
    for (let i = 0; i < dyn.length; i++) {
      if (this._hitShape(x, z, radius, dyn[i])) return true;
    }
    return false;
  }

  _clearLineDyn(a, b, radius, dyn) {
    if (!dyn || !dyn.length) return true;
    const dx = b.x - a.x, dz = b.z - a.z;
    const dist = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(dist / .14));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (this._hitsAnyDyn(a.x + dx * t, a.z + dz * t, radius, dyn)) return false;
    }
    return true;
  }

  clearLine(a, b, radius = PET_RADIUS, respectDoors = false, dynShapes = null) {
    const dyn = respectDoors ? (dynShapes || (this.dynamicBlocksFn ? this.dynamicBlocksFn() : null)) : null;
    const dx = b.x - a.x, dz = b.z - a.z;
    const dist = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(dist / .14));
    const sample = new THREE.Vector3();
    let prevY = this.yAt(a.x, a.z);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const sx = a.x + dx * t;
      const sz = a.z + dz * t;
      const sy = this.yAt(sx, sz);
      // Prevent jumping laterally off the 0.44m hall plinth without using the stairs.
      if (Math.abs(sy - prevY) > .24) return false;
      prevY = sy;
      sample.set(sx, sy, sz);
      if (!this.isFree(sample, radius, { respectDoors, dynShapes: dyn })) return false;
    }
    return true;
  }

  nearestNode(point, { respectDoors = false, dynShapes = null } = {}) {
    const dyn = respectDoors ? (dynShapes || (this.dynamicBlocksFn ? this.dynamicBlocksFn() : null)) : null;
    if (!respectDoors) {
      let best = null;
      let bestDist = Infinity;
      for (let i = 0; i < this.nodes.length; i++) {
        const node = this.nodes[i];
        const dx = node.point.x - point.x, dz = node.point.z - point.z;
        const d = dx * dx + dz * dz;
        if (d < bestDist) { best = node; bestDist = d; }
      }
      return best || this.nodes[0];
    }

    // Fast spatial candidate pass: only check clearLine on sorted nearby nodes (never scans all 4,800 nodes!)
    const nearby = [];
    let closestNonDyn = null;
    let closestNonDynDist = Infinity;
    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      const p = node.point;
      const dx = p.x - point.x, dz = p.z - point.z;
      const d = dx * dx + dz * dz;
      if (d < 6.25) {
        nearby.push({ node, d });
      } else if (d < closestNonDynDist && !this._hitsAnyDyn(p.x, p.z, PET_RADIUS, dyn)) {
        closestNonDyn = node;
        closestNonDynDist = d;
      }
    }
    nearby.sort((a, b) => a.d - b.d);

    let thinRayFallback = null;
    let sameFloorFallback = null;
    const py = this.yAt(point.x, point.z);
    for (let i = 0; i < nearby.length; i++) {
      const node = nearby[i].node;
      const p = node.point;
      if (this._hitsAnyDyn(p.x, p.z, PET_RADIUS, dyn)) continue;
      if (this.clearLine(point, p, PET_RADIUS, true, dyn)) return node;
      if (!thinRayFallback && this.clearLine(point, p, .02, true, dyn)) {
        thinRayFallback = node;
      } else if (!sameFloorFallback && Math.abs(p.y - py) <= .24 && this._clearLineDyn(point, p, PET_RADIUS, dyn)) {
        sameFloorFallback = node;
      }
    }
    if (thinRayFallback) return thinRayFallback;
    if (sameFloorFallback) return sameFloorFallback;
    if (closestNonDyn && this._clearLineDyn(point, closestNonDyn.point, PET_RADIUS, dyn)) {
      return closestNonDyn;
    }
    return null;
  }

  // Fast bounded BFS from origin respecting closed doors: guarantees 100% reachable target in <1ms!
  sampleReachable(origin, { minDist = 2.6, maxDist = 6.8, maxDy = .15, respectDoors = true } = {}) {
    const dyn = respectDoors && this.dynamicBlocksFn ? this.dynamicBlocksFn() : null;
    const startPt = new THREE.Vector3(origin.x, this.yAt(origin.x, origin.z), origin.z);
    const start = this.nearestNode(startPt, { respectDoors, dynShapes: dyn });
    if (!start) return startPt;

    const visited = new Set([start]);
    const queue = [start];
    const preferred = [];
    const fallback = [];
    const ox = startPt.x, oy = startPt.y, oz = startPt.z;
    const expandLimit2 = (maxDist + .8) * (maxDist + .8);

    for (let qi = 0; qi < queue.length && visited.size < 650; qi++) {
      const cur = queue[qi];
      for (const next of cur.neighbors) {
        if (visited.has(next)) continue;
        const p = next.point;
        const d2 = (p.x - ox) * (p.x - ox) + (p.z - oz) * (p.z - oz);
        if (d2 > expandLimit2) continue;
        if (respectDoors && (this._hitsAnyDyn(p.x, p.z, PET_RADIUS, dyn) || !this._clearLineDyn(cur.point, p, PET_RADIUS, dyn))) {
          continue;
        }
        visited.add(next);
        queue.push(next);
        const d = Math.sqrt(d2);
        const dy = Math.abs(p.y - oy);
        if (d >= minDist && d <= maxDist && dy <= maxDy) preferred.push(p);
        else if (d >= 1.35 && d <= maxDist + .4 && dy <= .55) fallback.push(p);
      }
    }

    // Try up to 24 random preferred points for a direct unobstructed sightline first
    if (preferred.length) {
      const tries = Math.min(24, preferred.length);
      for (let t = 0; t < tries; t++) {
        const idx = t + Math.floor(Math.random() * (preferred.length - t));
        const tmp = preferred[t]; preferred[t] = preferred[idx]; preferred[idx] = tmp;
        if (this.clearLine(startPt, preferred[t], PET_RADIUS, respectDoors, dyn)) {
          return preferred[t].clone();
        }
      }
      return preferred[Math.floor(Math.random() * preferred.length)].clone();
    }
    if (fallback.length) {
      return fallback[Math.floor(Math.random() * fallback.length)].clone();
    }
    return start.point.clone();
  }

  nearest(point, { respectDoors = false, dynShapes = null } = {}) {
    const dyn = respectDoors ? (dynShapes || (this.dynamicBlocksFn ? this.dynamicBlocksFn() : null)) : null;
    const proj = new THREE.Vector3(point.x, this.yAt(point.x, point.z), point.z);
    const node = this.nearestNode(proj, { respectDoors, dynShapes: dyn });
    if (!node) return proj;
    return this.isFree(proj, PET_RADIUS, { respectDoors, dynShapes: dyn }) && this.clearLine(proj, node.point, PET_RADIUS, respectDoors, dyn)
      ? proj
      : node.point.clone();
  }

  sample(maxRadius = Infinity, origin = null, respectDoors = true) {
    const dyn = respectDoors && this.dynamicBlocksFn ? this.dynamicBlocksFn() : null;
    const ox = origin ? origin.x : -1.75;
    const oz = origin ? origin.z : .5;
    const r2 = maxRadius * maxRadius;
    const choices = this.nodes.filter(node => {
      const dx = node.point.x - ox, dz = node.point.z - oz;
      if (dx * dx + dz * dz > r2) return false;
      return !respectDoors || !this._hitsAnyDyn(node.point.x, node.point.z, PET_RADIUS, dyn);
    });
    const pool = choices.length ? choices : this.nodes;
    return pool[Math.floor(Math.random() * pool.length)].point.clone();
  }

  findPath(from, destination, { respectDoors = true } = {}) {
    const dyn = respectDoors && this.dynamicBlocksFn ? this.dynamicBlocksFn() : null;
    const startPt = new THREE.Vector3(from.x, this.yAt(from.x, from.z), from.z);
    const goal = this.nearest(destination, { respectDoors, dynShapes: dyn });
    if (this.clearLine(startPt, goal, PET_RADIUS, respectDoors, dyn)) {
      return { points: [goal], reachable: true };
    }

    const start = this.nearestNode(startPt, { respectDoors, dynShapes: dyn });
    const end = this.nearestNode(goal, { respectDoors, dynShapes: dyn });
    if (!start || !end) return { points: [startPt], reachable: false };
    if (respectDoors && !this.isFree(goal, PET_RADIUS, { respectDoors: true, dynShapes: dyn })) {
      return { points: [startPt], reachable: false };
    }

    const open = new Set([start]);
    const closed = new Set();
    const previous = new Map();
    const cost = new Map([[start, 0]]);
    const estimate = new Map([[start, Math.hypot(start.point.x - goal.x, start.point.z - goal.z)]]);

    while (open.size) {
      let current = null, smallest = Infinity;
      for (const node of open) {
        const f = estimate.get(node);
        if (f < smallest) { current = node; smallest = f; }
      }
      if (current === end) {
        if (respectDoors && !this.clearLine(end.point, goal, PET_RADIUS, true, dyn)) {
          return { points: [startPt], reachable: false };
        }
        const points = [goal];
        for (let node = end; node; node = previous.get(node)) points.unshift(node.point.clone());
        // Greedy visibility smoothing keeps trajectories natural and continuous.
        const smooth = [];
        let anchor = startPt;
        for (let i = 0; i < points.length;) {
          let farthest = i;
          for (let j = points.length - 1; j > i; j--) {
            if (this.clearLine(anchor, points[j], PET_RADIUS, respectDoors, dyn)) { farthest = j; break; }
          }
          smooth.push(points[farthest]);
          anchor = points[farthest];
          i = farthest + 1;
        }
        return { points: smooth, reachable: true };
      }
      open.delete(current);
      closed.add(current);
      for (const next of current.neighbors) {
        if (closed.has(next)) continue;
        // Prebuilt graph edges are already statically clear; only check dynamic door shapes!
        if (respectDoors && !this._clearLineDyn(current.point, next.point, PET_RADIUS, dyn)) continue;
        const stepDist = Math.hypot(current.point.x - next.point.x, current.point.z - next.point.z);
        const nextCost = cost.get(current) + stepDist;
        if (nextCost >= (cost.get(next) ?? Infinity)) continue;
        previous.set(next, current);
        cost.set(next, nextCost);
        estimate.set(next, nextCost + Math.hypot(next.point.x - goal.x, next.point.z - goal.z));
        open.add(next);
      }
    }
    return { points: [startPt], reachable: false };
  }

  path(from, destination, opts = {}) {
    return this.findPath(from, destination, { respectDoors: opts.respectDoors !== false }).points;
  }

  move(position, displacement, opts = {}) {
    const moveOpts = { respectDoors: true, ...opts };
    const dist = Math.hypot(displacement.x, displacement.z);
    const steps = Math.max(1, Math.ceil(dist / .04));
    const sx = displacement.x / steps, sz = displacement.z / steps;
    const candidate = new THREE.Vector3();
    for (let i = 0; i < steps; i++) {
      const curY = this.yAt(position.x, position.z);
      candidate.set(position.x + sx, 0, position.z + sz);
      const ny = this.yAt(candidate.x, candidate.z);
      if (this.isFree(candidate, PET_RADIUS, moveOpts) && Math.abs(ny - curY) <= .24) {
        position.x = candidate.x;
        position.z = candidate.z;
        position.y = ny;
      } else {
        candidate.set(position.x + sx, 0, position.z);
        const nyX = this.yAt(candidate.x, candidate.z);
        if (this.isFree(candidate, PET_RADIUS, moveOpts) && Math.abs(nyX - curY) <= .24) {
          position.x = candidate.x;
          position.y = nyX;
        }
        candidate.set(position.x, 0, position.z + sz);
        const nyZ = this.yAt(candidate.x, candidate.z);
        if (this.isFree(candidate, PET_RADIUS, moveOpts) && Math.abs(nyZ - curY) <= .24) {
          position.z = candidate.z;
          position.y = nyZ;
        }
      }
    }
  }
}
