import * as THREE from '../lib/pet/three.module.js';
import { groundYAt } from './courtyard-world.js';

export const COURTYARD_BOUNDS = {
  minX: -15.4,
  maxX: 15.4,
  minZ: -15.4,
  maxZ: 15.4
};

// Tight puppy collision radius (puppy scaled to 0.255 -> ~0.32m wide): zero invisible air-wall feel!
export const PET_RADIUS = .24;
const STEP = .45;

export class RoomNavigation {
  constructor(obstacles, yFn = groundYAt, dynamicBlocksFn = null) {
    this.yAt = yFn;
    this.dynamicBlocksFn = dynamicBlocksFn;
    this.boxes = obstacles.map(entry => {
      if (Array.isArray(entry)) {
        return { minX: entry[0], maxX: entry[1], minZ: entry[2], maxZ: entry[3] };
      }
      const b = entry.box || entry;
      return { minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z };
    });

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

  isFree(point, radius = PET_RADIUS, { unbounded = false, respectDoors = false } = {}) {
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
    if (respectDoors && this.dynamicBlocksFn) {
      const dyn = this.dynamicBlocksFn();
      for (let i = 0; i < dyn.length; i++) {
        const b = dyn[i];
        const cx = x < b[0] ? b[0] : x > b[1] ? b[1] : x;
        const cz = z < b[2] ? b[2] : z > b[3] ? b[3] : z;
        const dx = x - cx, dz = z - cz;
        if (dx * dx + dz * dz < r2) return false;
      }
    }
    return true;
  }

  clearLine(a, b, radius = PET_RADIUS, respectDoors = false) {
    const dx = b.x - a.x, dz = b.z - a.z;
    const dist = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(dist / .16));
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
      if (!this.isFree(sample, radius, { respectDoors })) return false;
    }
    return true;
  }

  nearestNode(point, { respectDoors = false } = {}) {
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      const p = node.point;
      const dx = p.x - point.x, dz = p.z - point.z;
      const d = dx * dx + dz * dz;
      if (d >= bestDist) continue;
      if (respectDoors && (!this.isFree(p, PET_RADIUS, { respectDoors: true }) || !this.clearLine(point, p, PET_RADIUS, true))) {
        continue;
      }
      best = node;
      bestDist = d;
    }
    return best || (!respectDoors ? this.nodes[0] : null);
  }

  nearest(point) {
    const proj = new THREE.Vector3(point.x, this.yAt(point.x, point.z), point.z);
    const node = this.nearestNode(proj);
    if (!node) return proj;
    return this.isFree(proj) && this.clearLine(proj, node.point) ? proj : node.point.clone();
  }

  sample(maxRadius = Infinity, origin = null) {
    const ox = origin ? origin.x : -1.75;
    const oz = origin ? origin.z : .5;
    const r2 = maxRadius * maxRadius;
    const choices = this.nodes.filter(node => {
      const dx = node.point.x - ox, dz = node.point.z - oz;
      return dx * dx + dz * dz <= r2;
    });
    const pool = choices.length ? choices : this.nodes;
    return pool[Math.floor(Math.random() * pool.length)].point.clone();
  }

  findPath(from, destination, { respectDoors = true } = {}) {
    const startPt = new THREE.Vector3(from.x, this.yAt(from.x, from.z), from.z);
    const goal = this.nearest(destination);
    if (this.clearLine(startPt, goal, PET_RADIUS, respectDoors)) {
      return { points: [goal], reachable: true };
    }

    const start = this.nearestNode(startPt, { respectDoors });
    const end = this.nearestNode(goal, { respectDoors });
    if (!start || !end) return { points: [startPt], reachable: false };
    if (respectDoors && !this.isFree(goal, PET_RADIUS, { respectDoors: true })) {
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
        if (respectDoors && !this.clearLine(end.point, goal, PET_RADIUS, true)) {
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
            if (this.clearLine(anchor, points[j], PET_RADIUS, respectDoors)) { farthest = j; break; }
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
        if (respectDoors && !this.clearLine(current.point, next.point, PET_RADIUS, true)) continue;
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
    const steps = Math.max(1, Math.ceil(dist / .05));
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
