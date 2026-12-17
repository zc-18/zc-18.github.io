import * as THREE from '../lib/pet/three.module.js';
import { groundYAt } from './courtyard-world.js';

const smooth = u => u * u * u * (u * (u * 6 - 15) + 10);
const smoothstep = (e0, e1, x) => {
  const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const angle = value => Math.atan2(Math.sin(value), Math.cos(value));

// Balanced medium hero framing so the robot puppy stays prominent while showcasing the courtyard (user can scroll freely!)
const HERO_OFFSETS = {
  desktop: new THREE.Vector3(-.62, .88, 2.24),
  mobile: new THREE.Vector3(-.52, .96, 2.52)
};

const INDOOR_OFFSETS = {
  hall: new THREE.Vector3(.44, .72, 1.88),
  east: new THREE.Vector3(-.42, .68, 1.72),
  west: new THREE.Vector3(.42, .68, 1.72),
  sanctuary: new THREE.Vector3(.46, .76, 1.96)
};

// Maximum allowed camera orbit distance while inside each enclosed room so indoor zoom-out
// stops cleanly at the room's natural size and NEVER accumulates phantom distance (38m) on exit.
const ROOM_MAX_DIST = {
  hall: 5.2,
  east: 4.2,
  west: 4.0,
  sanctuary: 9.0
};

// All 8 traversable doorways/portals for smooth doorway camera framing (zero jamb zoom pulsing!)
const DOORWAY_PASSAGES = [
  { doorId: 'gate', axis: 'z', plane: 6.5, cx: -1.75, halfW: 1.48, maxY: 3.24 },
  { doorId: 'hallFront', axis: 'z', plane: -6.0, cx: -1.75, halfW: 1.98, maxY: 3.48 },
  { doorId: 'hallBack', axis: 'z', plane: -13.0, cx: -10.0, halfW: .60, maxY: 2.54 },
  { doorId: 'east', axis: 'x', plane: 4.5, cz: 2.05, halfW: 1.35, maxY: 2.96 },
  { doorId: 'eastSide', axis: 'x', plane: 9.5, cz: -4.0, halfW: .50, maxY: 2.34 },
  { doorId: 'west', axis: 'x', plane: -8.0, cz: -.60, halfW: 1.18, maxY: 2.82 },
  { doorId: 'westSide', axis: 'x', plane: -13.0, cz: -.75, halfW: .55, maxY: 2.34 },
  { doorId: null, axis: 'z', plane: -13.0, cx: 7.0, halfW: .92, maxY: 2.30 }
];

// Exact camera room bounds matching the interior door planes (porch z=-6.0..-5.0 is OUTDOORS!).
// Each room lists its real doorway portals so walking through an open door glides smoothly with ZERO flips or snaps,
// while once inside a room the camera stays cleanly contained inside that room!
const ROOM_VOLUMES = {
  hall: {
    minX: -12.30, maxX: 4.30, minY: .64, maxY: 3.56, minZ: -12.78, maxZ: -6.16,
    portals: [
      { side: 'maxZ', plane: -6.0, spanAxis: 'x', min: -3.72, max: .22, maxY: 3.48, doorId: 'hallFront' },
      { side: 'minZ', plane: -13.0, spanAxis: 'x', min: -10.56, max: -9.42, maxY: 2.54, doorId: 'hallBack' }
    ]
  },
  east: {
    minX: 4.66, maxX: 9.28, minY: .54, maxY: 3.00, minZ: -4.98, maxZ: 4.28,
    portals: [
      { side: 'minX', plane: 4.5, spanAxis: 'z', min: .70, max: 3.40, maxY: 2.96, doorId: 'east' },
      { side: 'maxX', plane: 9.5, spanAxis: 'z', min: -4.48, max: -3.52, maxY: 2.34, doorId: 'eastSide' }
    ]
  },
  west: {
    minX: -12.74, maxX: -8.16, minY: .54, maxY: 2.86, minZ: -4.98, maxZ: 3.78,
    portals: [
      { side: 'maxX', plane: -8.0, spanAxis: 'z', min: -1.78, max: .58, maxY: 2.82, doorId: 'west' },
      { side: 'minX', plane: -13.0, spanAxis: 'z', min: -1.28, max: -.22, maxY: 2.34, doorId: 'westSide' }
    ]
  },
  sanctuary: {
    minX: 4.74, maxX: 9.24, minY: .34, maxY: 16.0, minZ: -12.74, maxZ: -5.42,
    portals: [
      { side: 'minZ', plane: -13.0, spanAxis: 'x', min: 6.10, max: 7.90, maxY: 2.30, doorId: null }
    ]
  }
};

// True architectural wall, roof & interior-partition slabs WITH REAL DOORWAY CUTOUTS!
// Never seals open doors; closed doors are added dynamically as thin exact leaf-plane slabs.
const WALL_SLABS = [
  // --- Main Hall & West Study (south wall split around hallFront x=-3.75..0.25; north wall split around hallBack x=-10.60..-9.40) ---
  { minX: -12.56, maxX: -3.76, minY: .40, maxY: 4.45, minZ: -6.16, maxZ: -5.84 },   // Hall south wall (west of door)
  { minX: .26, maxX: 4.56, minY: .40, maxY: 4.45, minZ: -6.16, maxZ: -5.84 },       // Hall south wall (east of door)
  { minX: -3.76, maxX: .26, minY: 3.54, maxY: 4.45, minZ: -6.16, maxZ: -5.84 },     // Hall front doorway transom/lintel
  { minX: -12.60, maxX: -10.60, minY: .40, maxY: 5.20, minZ: -13.20, maxZ: -12.80 },// Hall north wall (west of Back Door)
  { minX: -9.40, maxX: 4.60, minY: .40, maxY: 5.20, minZ: -13.20, maxZ: -12.80 },   // Hall north wall (east of Back Door)
  { minX: -10.60, maxX: -9.40, minY: 2.58, maxY: 5.20, minZ: -13.20, maxZ: -12.80 },// Hall north Back Door lintel
  { minX: -12.70, maxX: -12.30, minY: .40, maxY: 6.90, minZ: -13.20, maxZ: -5.84 }, // Hall west gable wall
  { minX: 4.30, maxX: 4.70, minY: .40, maxY: 6.90, minZ: -13.20, maxZ: -5.84 },     // Hall east gable wall
  { minX: -12.90, maxX: 4.90, minY: 3.92, maxY: 6.95, minZ: -13.55, maxZ: -4.65 },  // Main Hall roof & eaves
  { minX: -8.12, maxX: -7.88, minY: .44, maxY: 3.92, minZ: -12.72, maxZ: -9.32 },   // Interior West Study lattice divider
  { minX: .88, maxX: 2.62, minY: .44, maxY: 2.48, minZ: -11.06, maxZ: -10.14 },     // Interior 3-panel folding screen

  // --- East Tea Shop (west wall split around east door z=0.68..3.42; east wall split around eastSide z=-4.50..-3.50) ---
  { minX: 4.35, maxX: 5.14, minY: .30, maxY: 3.60, minZ: -5.22, maxZ: .68 },        // East shop west counter bar & wall
  { minX: 4.35, maxX: 4.65, minY: .30, maxY: 3.60, minZ: 3.42, maxZ: 4.55 },        // East shop west wall (south of door)
  { minX: 4.35, maxX: 4.65, minY: 3.00, maxY: 3.60, minZ: .68, maxZ: 3.42 },        // East shop courtyard door lintel
  { minX: 9.30, maxX: 9.70, minY: .30, maxY: 3.60, minZ: -5.22, maxZ: -4.50 },      // East shop east wall (north of side door)
  { minX: 9.30, maxX: 9.70, minY: .30, maxY: 3.60, minZ: -3.50, maxZ: 4.55 },       // East shop east wall (south of side door)
  { minX: 9.30, maxX: 9.70, minY: 2.38, maxY: 3.60, minZ: -4.50, maxZ: -3.50 },     // East shop alley side door lintel
  { minX: 4.35, maxX: 9.70, minY: .30, maxY: 5.30, minZ: -5.40, maxZ: -5.00 },      // East shop north gable wall
  { minX: 4.35, maxX: 9.70, minY: .30, maxY: 5.30, minZ: 4.30, maxZ: 4.70 },        // East shop south gable wall
  { minX: 4.10, maxX: 9.95, minY: 3.32, maxY: 5.35, minZ: -5.55, maxZ: 4.85 },      // East shop roof & eaves

  // --- West Tea Kitchen (east wall split around west door z=-1.80..0.60; west wall split around westSide z=-1.30..-0.20) ---
  { minX: -8.15, maxX: -7.85, minY: .30, maxY: 3.40, minZ: -5.22, maxZ: -1.80 },    // West kitchen east wall (north of door)
  { minX: -8.15, maxX: -7.85, minY: .30, maxY: 3.40, minZ: .60, maxZ: 4.05 },       // West kitchen east wall (south of door)
  { minX: -8.15, maxX: -7.85, minY: 2.86, maxY: 3.40, minZ: -1.80, maxZ: .60 },     // West kitchen courtyard door lintel
  { minX: -13.25, maxX: -12.75, minY: .30, maxY: 3.40, minZ: -5.22, maxZ: -1.30 },  // West kitchen west wall (north of side door)
  { minX: -13.25, maxX: -12.75, minY: .30, maxY: 3.40, minZ: -.20, maxZ: 4.05 },    // West kitchen west wall (south of side door)
  { minX: -13.25, maxX: -12.75, minY: 2.38, maxY: 3.40, minZ: -1.30, maxZ: -.20 },  // West kitchen garden side door lintel
  { minX: -13.25, maxX: -7.85, minY: .30, maxY: 5.00, minZ: -5.40, maxZ: -5.00 },   // West kitchen north gable wall
  { minX: -13.25, maxX: -7.85, minY: .30, maxY: 5.00, minZ: 3.80, maxZ: 4.20 },     // West kitchen south gable wall
  { minX: -13.45, maxX: -7.65, minY: 3.15, maxY: 5.05, minZ: -5.55, maxZ: 4.35 },   // West kitchen roof & eaves

  // --- Courtyard Perimeter Brick Walls, South Gate & Sanctuary Vortex Portal ---
  { minX: -13.25, maxX: -3.22, minY: 0, maxY: 3.22, minZ: 6.25, maxZ: 6.75 },       // South wall (west of gate)
  { minX: -.28, maxX: 9.75, minY: 0, maxY: 3.22, minZ: 6.25, maxZ: 6.75 },          // South wall (east of gate)
  { minX: -3.96, maxX: -3.22, minY: 0, maxY: 4.08, minZ: 6.02, maxZ: 6.98 },        // Gate west pier
  { minX: -.28, maxX: .46, minY: 0, maxY: 4.08, minZ: 6.02, maxZ: 6.98 },           // Gate east pier
  { minX: -3.25, maxX: -.25, minY: 3.30, maxY: 4.20, minZ: 6.22, maxZ: 6.78 },      // Gate doorway lintel beam
  { minX: -4.45, maxX: .95, minY: 4.18, maxY: 5.25, minZ: 5.15, maxZ: 7.85 },       // Gate high curved roof
  { minX: -13.25, maxX: -12.75, minY: 0, maxY: 3.22, minZ: -13.25, maxZ: -5.18 },   // West perimeter wall (north)
  { minX: -13.25, maxX: -12.75, minY: 0, maxY: 3.22, minZ: 3.98, maxZ: 6.75 },      // West perimeter wall (south)
  { minX: 9.25, maxX: 9.75, minY: 0, maxY: 3.22, minZ: -13.25, maxZ: -5.18 },       // East perimeter wall (north)
  { minX: 9.25, maxX: 9.75, minY: 0, maxY: 3.22, minZ: 4.48, maxZ: 6.75 },          // East perimeter wall (south)
  { minX: 4.48, maxX: 6.04, minY: 0, maxY: 3.22, minZ: -13.25, maxZ: -12.75 },      // Sanctuary north wall (west of portal)
  { minX: 7.96, maxX: 9.75, minY: 0, maxY: 3.22, minZ: -13.25, maxZ: -12.75 },      // Sanctuary north wall (east of portal)
  { minX: 6.04, maxX: 7.96, minY: 2.34, maxY: 3.22, minZ: -13.25, maxZ: -12.75 }    // Portal lintel above vortex
];

// Analytical slab intersection of segment P(t) = O + t * D (t in [0, 1]) against an AABB padded by `pad`.
function rayBoxHit(ox, oy, oz, dx, dy, dz, b, pad = .12) {
  const minX = b.minX - pad, maxX = b.maxX + pad;
  const minY = b.minY - pad, maxY = b.maxY + pad;
  const minZ = b.minZ - pad, maxZ = b.maxZ + pad;

  // If ray origin is already inside this padded box, ignore it so we don't snap to t = 0
  if (ox > minX && ox < maxX && oy > minY && oy < maxY && oz > minZ && oz < maxZ) return null;

  let tmin = 0;
  let tmax = 1;

  const clip = (o, d, lo, hi) => {
    if (Math.abs(d) < 1e-6) return o >= lo && o <= hi;
    let t1 = (lo - o) / d;
    let t2 = (hi - o) / d;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    return tmin <= tmax;
  };

  if (!clip(ox, dx, minX, maxX)) return null;
  if (!clip(oy, dy, minY, maxY)) return null;
  if (!clip(oz, dz, minZ, maxZ)) return null;
  if (tmin <= .005 || tmin > 1) return null;
  return tmin;
}

// Strict interior room detector using the actual doorway planes (excludes the open-air Main Hall front porch!).
function getCameraRoomKey(x, z) {
  if (x >= -12.48 && x <= 4.48 && z >= -12.96 && z <= -6.04) return 'hall';
  if (x >= 4.54 && x <= 9.46 && z >= -5.18 && z <= 4.46) return 'east';
  if (x >= -12.96 && x <= -8.04 && z >= -5.18 && z <= 3.96) return 'west';
  if (x >= 4.58 && x <= 9.42 && z >= -12.96 && z <= -5.24) return 'sanctuary';
  return null;
}

function isPortalOpen(portal, doors) {
  if (!portal.doorId) return true; // Sanctuary Cyber Vortex portal is always open
  const d = doors?.[portal.doorId];
  return !!(d && d.isOpen && d.mix >= .72);
}

// Intersect ray with all solid architectural wall slabs + any currently closed doors.
function raycastWorldSlabs(ox, oy, oz, dx, dy, dz, doors, pad = .08) {
  let bestT = 1.0;
  for (let i = 0; i < WALL_SLABS.length; i++) {
    const t = rayBoxHit(ox, oy, oz, dx, dy, dz, WALL_SLABS[i], pad);
    if (t !== null && t < bestT) bestT = t;
  }
  if (doors) {
    for (const d of Object.values(doors)) {
      if (!d || (d.isOpen && d.mix >= .72) || !d.blockBox) continue;
      const [x0, x1, z0, z1] = d.blockBox;
      const t = rayBoxHit(ox, oy, oz, dx, dy, dz, { minX: x0, maxX: x1, minY: 0, maxY: 3.35, minZ: z0, maxZ: z1 }, .08);
      if (t !== null && t < bestT) bestT = t;
    }
  }
  return bestT;
}

// Compute the ceiling/roof height directly above (x, z) so upward wall-slide never pokes into a roof/ceiling.
function ceilingLimitAt(x, z, roomKey) {
  if (roomKey && ROOM_VOLUMES[roomKey]) return ROOM_VOLUMES[roomKey].maxY;
  // Under Main Hall front porch eave
  if (x >= -12.9 && x <= 4.9 && z >= -6.1 && z <= -4.6) return 3.60;
  // Under South Gate roof
  if (x >= -4.4 && x <= .9 && z >= 5.15 && z <= 7.85) return 3.12;
  return 16.0;
}

// Unified follow-camera constraint:
// Computes the wall/room-safe camera distance along the ray `target -> rigPos` plus ceiling cap,
// leaving smooth distance damping to RoomCamera._armDist so doorways NEVER teleport or flip 180°!
function computeSafeArmDistance(target, rigPos, pupPos, doors) {
  const ox = target.x, oy = target.y, oz = target.z;
  const dx = rigPos.x - ox;
  const dy = rigPos.y - oy;
  const dz = rigPos.z - oz;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-4) {
    return { dist: 0, safeDist: 0, roomLimitDist: 0, hitWall: false, roomKey: null, nearOpenDoor: false };
  }

  // Pass 1: Real 3D walls, roofs, partitions & closed doors (always open through open doorways!)
  const slabT = raycastWorldSlabs(ox, oy, oz, dx, dy, dz, doors, .08);

  // Pass 2: Room containment (solid walls & ceiling clip cleanly; OPEN doorways NEVER artificially slam shut!)
  const roomKey = getCameraRoomKey(pupPos.x, pupPos.z);
  let roomT = 1.0;
  let nearOpenDoor = false;
  if (roomKey) {
    const room = ROOM_VOLUMES[roomKey];
    for (let i = 0; i < room.portals.length; i++) {
      const p = room.portals[i];
      if (!isPortalOpen(p, doors)) continue;
      const pupDepth = Math.abs((p.spanAxis === 'x' ? pupPos.z : pupPos.x) - p.plane);
      const pupSpan = (p.spanAxis === 'x' ? pupPos.x : pupPos.z);
      if (pupDepth < 1.65 && pupSpan >= p.min - .65 && pupSpan <= p.max + .65) {
        nearOpenDoor = true;
        break;
      }
    }

    const clipRoomFace = (side, coord, origin, dir, isMax) => {
      // ONLY clip when origin is strictly on the interior side of this plane & ray heads outward -> 180° flip is IMPOSSIBLE!
      if (isMax) {
        if (origin >= coord || dir <= 1e-5) return;
      } else {
        if (origin <= coord || dir >= -1e-5) return;
      }
      const tPlane = (coord - origin) / dir;
      if (tPlane <= .005 || tPlane >= roomT) return;

      // If the ray passes cleanly through an OPEN doorway portal, let it pass unobstructed!
      // (Solid walls, lintels, roofs & closed doors are still enforced by Pass 1, and indoor zoom is capped by ROOM_MAX_DIST.)
      for (let i = 0; i < room.portals.length; i++) {
        const p = room.portals[i];
        if (p.side !== side || !isPortalOpen(p, doors)) continue;
        const tDoor = (p.plane - origin) / dir;
        if (tDoor <= 0) continue;
        const hitSpan = (p.spanAxis === 'x' ? ox + dx * tDoor : oz + dz * tDoor);
        const hitY = oy + dy * tDoor;
        if (hitSpan >= p.min + .04 && hitSpan <= p.max - .04 && hitY <= p.maxY - .04) {
          return;
        }
      }
      roomT = tPlane;
    };

    clipRoomFace('minX', room.minX, ox, dx, false);
    clipRoomFace('maxX', room.maxX, ox, dx, true);
    clipRoomFace('minZ', room.minZ, oz, dz, false);
    clipRoomFace('maxZ', room.maxZ, oz, dz, true);
    if (oy < room.maxY && dy > 1e-5) {
      const tTop = (room.maxY - oy) / dy;
      if (tTop > .005 && tTop < roomT) roomT = tTop;
    }
  }

  const bestT = Math.min(slabT, roomT);
  const hitWall = bestT < 1.0;
  const safeDist = hitWall ? Math.max(.28, (bestT - .015) * dist) : dist;
  const roomLimitDist = roomT < 1.0 ? Math.max(.28, (roomT - .015) * dist) : dist;
  return { dist, safeDist, roomLimitDist, hitWall, roomKey, nearOpenDoor };
}

export class RoomCamera {
  constructor(pet) {
    this.pet = pet;
    this.rig = pet.controls.object;
    this.mode = 'free';
    this.previous = new THREE.Vector3();
    this.initialized = false;
    this.userAdjusted = false;
    this.lookAhead = new THREE.Vector3();
    this._desiredPos = new THREE.Vector3();
    this._lastRoomKey = null;
    this._armDist = null;
    this._indoorCapDist = null;
    this._lastRigDist = null;
    this._tmpProbe = new THREE.Vector3();
    this._tmpAheadTgt = new THREE.Vector3();
    this._tmpAheadPup = new THREE.Vector3();
    this._tmpSph = new THREE.Spherical();
    this._tmpOff = new THREE.Vector3();
  }

  flush() {
    const controls = this.pet.controls;
    controls.enableDamping = false;
    controls.update(0);
    controls.enableDamping = true;
  }

  manual(start = false) {
    this.flight = null;
    this.item = null;
    this.dragging = start;
    this.userAdjusted = true;
    this.pet.controls.autoRotate = false;
    // Stay strictly locked onto the puppy while & after dragging when followPet is active!
    if (this.pet.followPet && !this.pet.skyView) {
      this.mode = 'follow';
    } else {
      this.mode = this.pet.skyView ? 'sky' : 'manual';
    }
    this.pet.updateHUD();
  }

  endManual() {
    this.dragging = false;
    if (this.pet.followPet && !this.pet.skyView) {
      this.mode = 'follow';
    }
  }

  transition(target, offset, mode, snap = false) {
    if (snap || !this.initialized) this.flush();
    const controls = this.pet.controls;
    this.mode = mode;
    this.dragging = false;
    const fromVec = this.rig.position.clone().sub(controls.target);
    if (fromVec.lengthSq() < .01) fromVec.copy(offset);
    this.flight = {
      start: this.pet.time,
      targetFrom: controls.target.clone(),
      target: target.clone(),
      from: new THREE.Spherical().setFromVector3(fromVec),
      to: new THREE.Spherical().setFromVector3(offset)
    };
    if (snap || !this.initialized || this.pet.reduced) {
      controls.target.copy(target);
      this.rig.position.copy(target).add(offset);
      this.flight = null;
      this.render(true);
    }
  }

  _heroOffsetFor(pupPos) {
    const zone = getCameraRoomKey(pupPos.x, pupPos.z);
    if (zone && INDOOR_OFFSETS[zone]) return INDOOR_OFFSETS[zone].clone();
    return (this.pet.mobile ? HERO_OFFSETS.mobile : HERO_OFFSETS.desktop).clone();
  }

  // Default hero close-up view (puppy prominently large; user can zoom out freely!)
  reset(snap = false) {
    const pet = this.pet;
    pet.skyView = false;
    pet.controls.autoRotate = false;
    pet.controls.maxPolarAngle = Math.PI / 2 - .03;
    this.item = null;
    this.userAdjusted = false;
    this.lookAhead.set(0, 0, 0);
    const pupPos = pet.cat.root.position;
    const target = pet.followPet
      ? new THREE.Vector3(pupPos.x, pupPos.y + .28, pupPos.z)
      : new THREE.Vector3(-1.4, 1.35, .6);
    const offset = pet.followPet
      ? this._heroOffsetFor(pupPos)
      : new THREE.Vector3(...(pet.mobile ? [5.8, 5.6, 11.4] : [6.2, 5.2, 10.6]));
    this.transition(target, offset, pet.followPet ? 'follow' : 'free', snap);
    const skyBtn = pet.host.querySelector('[data-action="sky"]');
    if (skyBtn) skyBtn.setAttribute('aria-pressed', 'false');
    pet.updateHUD();
  }

  // Sweeping diorama vista overlooking the entire Rainy Cyberpunk Courtyard (free wall pass-through!)
  stars() {
    const pet = this.pet;
    pet.skyView = true;
    pet.controls.autoRotate = false;
    pet.controls.maxPolarAngle = Math.PI / 2 - .05;
    this.item = null;
    const target = new THREE.Vector3(-.6, 1.65, 1.0);
    const offset = pet.mobile
      ? new THREE.Vector3(14.5, 12.6, 20.8)
      : new THREE.Vector3(14.2, 11.2, 17.8);
    this.transition(target, offset, 'sky');
    const skyBtn = pet.host.querySelector('[data-action="sky"]');
    if (skyBtn) skyBtn.setAttribute('aria-pressed', 'true');
    pet.updateHUD();
  }

  activityTarget(item) {
    const pet = this.pet;
    const p = pet.cat.root.position;
    const focus = item.focus || item.target;
    const dist = Math.hypot(p.x - focus.x, p.z - focus.z);
    if (item.id === 'study' || item.id === 'bed') {
      const bed = item.id === 'bed';
      const transfer = pet.play.transfer || pet.play.perchTransfer;
      const blend = 1 - THREE.MathUtils.smoothstep(dist, bed ? .62 : .96, 2.25);
      const target = p.clone().lerp(focus, blend * (bed ? .075 : pet.mobile ? .14 : .32));
      // Follow the two support planes through the jump, without bouncing at the apex.
      const base = transfer
        ? THREE.MathUtils.lerp(transfer.from.y, transfer.to.y, THREE.MathUtils.smoothstep(
          Math.hypot(p.x - transfer.from.x, p.z - transfer.from.z), 0,
          Math.hypot(transfer.to.x - transfer.from.x, transfer.to.z - transfer.from.z)))
        : p.y;
      target.y = base + .36 - (bed ? .106 * pet.cat.sleepBlend : .035 * blend);
      return target;
    }
    if (item.respond || item.id === 'koi') {
      const blend = 1 - THREE.MathUtils.smoothstep(dist, .85, 2.55);
      const target = p.clone().lerp(focus, .53 * blend);
      target.y = p.y + .34 + (item.respond ? .36 : 0) * blend;
      return target;
    }
    // While walking from far away, stay locked tightly on the puppy; gently share focus on arrival.
    const maxBlend = pet.followPet ? .16 : .34;
    const focusBlend = THREE.MathUtils.clamp(1 - (dist - 1.4) / 2.8, 0, maxBlend);
    const target = p.clone().lerp(focus, focusBlend);
    target.y = THREE.MathUtils.lerp(p.y + .34, Math.max(p.y + .34, Math.min(1.65, focus.y * .40 + .34)), maxBlend > 0 ? focusBlend / maxBlend : 0);
    return target;
  }

  frame(item) {
    const pet = this.pet;
    pet.skyView = false;
    pet.controls.autoRotate = false;
    pet.controls.maxPolarAngle = Math.PI / 2 - .03;
    const skyBtn = pet.host.querySelector('[data-action="sky"]');
    if (skyBtn) skyBtn.setAttribute('aria-pressed', 'false');
    // If user manually rotated/zoomed while followPet is locked, preserve their viewing angle!
    if (pet.followPet && this.userAdjusted) {
      this.item = null;
      this.mode = 'follow';
      pet.updateHUD();
      return;
    }
    this.item = item;
    this.approaching = Boolean(item.approach && pet.state === 'visit' &&
      pet.cat.root.position.distanceTo(item.approach) > 1.65);

    let offset;
    if (item.cameraOffset) {
      offset = item.cameraOffset.clone().multiplyScalar(pet.followPet && !item.respond ? .72 : 1.0);
      if (pet.mobile) offset.multiplyScalar(item.id === 'study' ? 1.45 : item.id === 'bed' ? 1.32 : 1.1);
    } else {
      const focus = item.focus || item.target;
      const outward = (item.approach || item.preferred).clone().sub(focus).setY(0);
      if (outward.lengthSq() < .1) outward.copy(this.rig.position).sub(pet.controls.target).setY(0);
      outward.normalize().multiplyScalar(pet.mobile ? 2.6 : 2.2).add(new THREE.Vector3(.35, 1.05, 0));
      offset = outward;
    }
    this.transition(this.activityTarget(item), offset, 'activity');
    pet.updateHUD();
  }

  release() {
    if (this.mode !== 'activity') return;
    this.item = null;
    this.flight = null;
    this.mode = this.pet.followPet ? 'follow' : 'free';
  }

  follow(enabled) {
    this.pet.followPet = enabled;
    this.userAdjusted = false;
    if (!enabled) {
      this.release();
      if (this.mode === 'follow') this.mode = 'free';
      this.pet.updateHUD();
      return;
    }
    this.pet.skyView = false;
    this.pet.controls.maxPolarAngle = Math.PI / 2 - .03;
    this.pet.controls.autoRotate = false;
    const skyBtn = this.pet.host.querySelector('[data-action="sky"]');
    if (skyBtn) skyBtn.setAttribute('aria-pressed', 'false');
    this.item = null;
    const p = this.pet.cat.root.position;
    const offset = this._heroOffsetFor(p);
    this.transition(new THREE.Vector3(p.x, p.y + .28, p.z), offset, 'follow');
    this.pet.updateHUD();
  }

  update(dt) {
    const pet = this.pet;
    const controls = pet.controls;
    // Restore the authored view after doorway avoidance, unless the visitor took control.
    if (this.mode === 'activity' && this.approaching && this.item &&
        (pet.state !== 'visit' || pet.cat.root.position.distanceTo(this.item.approach) <= 1.65)) {
      this.frame(this.item);
    }
    if (pet.followPet && !pet.skyView && !this.flight && this.mode !== 'activity') {
      this.mode = 'follow';
    }
    if (this.flight) {
      const shot = this.flight;
      if (this.mode === 'activity' && this.item) shot.target.copy(this.activityTarget(this.item));
      if (this.mode === 'follow') {
        shot.target.set(pet.cat.root.position.x, pet.cat.root.position.y + .28, pet.cat.root.position.z);
      }
      const u = pet.reduced ? 1 : THREE.MathUtils.clamp((pet.time - shot.start) / .80, 0, 1);
      const ease = smooth(u);
      const orbit = new THREE.Spherical(
        THREE.MathUtils.lerp(shot.from.radius, shot.to.radius, ease),
        THREE.MathUtils.lerp(shot.from.phi, shot.to.phi, ease),
        shot.from.theta + angle(shot.to.theta - shot.from.theta) * ease
      );
      controls.target.lerpVectors(shot.targetFrom, shot.target, ease);
      this.rig.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(orbit));
      if (u === 1) this.flight = null;
      this._lastRigDist = null;
    } else if ((this.mode === 'activity' && this.item) || this.mode === 'follow') {
      const p = pet.cat.root.position;
      let desired;
      if (this.mode === 'activity') {
        desired = this.activityTarget(this.item);
      } else {
        const targetAhead = this.dragging
          ? new THREE.Vector3(0, 0, 0)
          : pet.moveVelocity.clone().multiplyScalar(.07).clampLength(0, .12);
        this.lookAhead.lerp(targetAhead, 1 - Math.exp(-dt * 8));
        desired = new THREE.Vector3(p.x, p.y + .28, p.z).add(this.lookAhead);
      }
      // Ultra-tight tracking even while dragging the mouse so orbit stays centered on the walking puppy!
      const followRate = this.mode === 'follow' ? (this.dragging ? 26 : 19) : 12;
      const alpha = pet.reduced ? 1 : 1 - Math.exp(-dt * followRate);
      const delta = desired.sub(controls.target).multiplyScalar(alpha);
      controls.target.add(delta);
      this.rig.position.add(delta);

      // Gentle indoor ceiling pitch assist when user zoomed high up before puppy walked indoors
      // (Adjusts polar angle phi ONLY, preserving orbit radius so apparent puppy size stays steady!)
      if (!this.dragging && (this.mode === 'follow' || (this.mode === 'activity' && this.approaching))) {
        const roomKey = getCameraRoomKey(p.x, p.z);
        if (roomKey && roomKey !== 'sanctuary') {
          const room = ROOM_VOLUMES[roomKey];
          const curOff = this._tmpOff.copy(this.rig.position).sub(controls.target);
          const curR = curOff.length();
          if (curR > .2 && this.rig.position.y > room.maxY) {
            const maxDy = Math.max(.22, room.maxY - controls.target.y - .14);
            const targetCosPhi = THREE.MathUtils.clamp(maxDy / curR, .04, .98);
            const targetPhi = Math.min(controls.maxPolarAngle, Math.acos(targetCosPhi));
            this._tmpSph.setFromVector3(curOff);
            if (targetPhi > this._tmpSph.phi) {
              this._tmpSph.phi = THREE.MathUtils.lerp(this._tmpSph.phi, targetPhi, 1 - Math.exp(-dt * 4.0));
              this.rig.position.copy(controls.target).add(curOff.setFromSpherical(this._tmpSph));
            }
          }
        }
        // Smooth doorway whisker assist: glide azimuth/pitch gently around open doorjambs/lintels
        // at CONSTANT orbit radius so walking through any door NEVER zooms in then back out!
        this._assistDoorwayFraming(dt, p, controls.target, pet.world?.doors);
      }
    }

    // Allow full outer exploration and smooth tracking when puppy tumbles off the diorama edge
    controls.target.x = THREE.MathUtils.clamp(controls.target.x, -17.4, 17.4);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, -17.4, 17.4);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, pet.falling ? -2.8 : .22, 6.5);

    // Close-up zoom allowed everywhere; indoors, cap zoom-out cleanly to the room's actual wall/size
    // so scrolling out indoors NEVER secretly accumulates 38m of phantom distance!
    const followConstrained = pet.followPet && !pet.skyView;
    controls.minDistance = followConstrained ? .78 : 1.4;
    const pupPos = pet.cat.root.position;
    const roomKeyNow = followConstrained ? getCameraRoomKey(pupPos.x, pupPos.z) : null;
    if (followConstrained && roomKeyNow && ROOM_MAX_DIST[roomKeyNow]) {
      const hardMax = ROOM_MAX_DIST[roomKeyNow];
      const curRigDist = this.rig.position.distanceTo(controls.target);
      const wallLimit = this._indoorWallLimit(controls.target, this.rig.position, pupPos, hardMax, pet.world?.doors);
      const prevDist = this._lastRigDist;
      const zoomedOut = prevDist !== null && curRigDist > prevDist + 1e-4;
      const zoomedIn = prevDist !== null && curRigDist < prevDist - 1e-4;

      if (zoomedOut) {
        // Actively zooming OUT indoors: stop cleanly at the current room wall/size bound!
        // Never allow hidden phantom scroll distance beyond what fits inside the room.
        const stopDist = Math.min(hardMax, Math.max(controls.minDistance, wallLimit));
        if (curRigDist > stopDist) {
          this._tmpOff.copy(this.rig.position).sub(controls.target).setLength(stopDist);
          this.rig.position.copy(controls.target).add(this._tmpOff);
        }
        controls.maxDistance = stopDist;
        this._indoorCapDist = stopDist;
      } else if (zoomedIn) {
        // Actively zooming IN while pinned closer than rigDist: apply zoom directly from rendered arm
        if (this._armDist !== null && prevDist > this._armDist + .08) {
          const factor = curRigDist / Math.max(prevDist, .01);
          const nextDist = Math.max(controls.minDistance, this._armDist * factor);
          this._tmpOff.copy(this.rig.position).sub(controls.target).setLength(nextDist);
          this.rig.position.copy(controls.target).add(this._tmpOff);
        }
        controls.maxDistance = Math.max(hardMax, this.rig.position.distanceTo(controls.target));
      } else if (curRigDist > hardMax + .02) {
        // Walked indoors from a far outdoor zoom: smoothly glide maxDistance down to room size (monotonic, no pop on exit!)
        const startCap = this._indoorCapDist !== null ? Math.min(this._indoorCapDist, curRigDist) : curRigDist;
        this._indoorCapDist = THREE.MathUtils.lerp(startCap, hardMax, 1 - Math.exp(-dt * 4.2));
        if (this._indoorCapDist < hardMax + .02) this._indoorCapDist = hardMax;
        controls.maxDistance = this._indoorCapDist;
      } else {
        this._indoorCapDist = hardMax;
        controls.maxDistance = hardMax;
      }
    } else {
      this._indoorCapDist = null;
      controls.maxDistance = 38;
    }

    controls.dampingFactor = 1 - Math.exp(-dt * 9);
    controls.update(dt);
    this._lastRigDist = this.rig.position.distanceTo(controls.target);
    this.render(false, dt);
  }

  _indoorWallLimit(tgt, rigPos, pupPos, hardMax, doors) {
    this._tmpOff.copy(rigPos).sub(tgt);
    const len = this._tmpOff.length();
    if (len < 1e-4) return hardMax;
    this._tmpProbe.copy(tgt).addScaledVector(this._tmpOff, hardMax / len);
    const res = computeSafeArmDistance(tgt, this._tmpProbe, pupPos, doors);
    return Math.min(hardMax, res.safeDist);
  }

  _assistDoorwayFraming(dt, pupPos, tgt, doors) {
    const pet = this.pet;
    const controls = pet.controls;
    if (controls.autoRotate) return;

    // Find if puppy is traversing near any OPEN doorway/portal
    let activeDoor = null;
    for (let i = 0; i < DOORWAY_PASSAGES.length; i++) {
      const p = DOORWAY_PASSAGES[i];
      if (!isPortalOpen(p, doors)) continue;
      const normalDist = Math.abs((p.axis === 'z' ? pupPos.z : pupPos.x) - p.plane);
      const lateralDist = Math.abs((p.axis === 'z' ? pupPos.x - p.cx : pupPos.z - p.cz));
      if (normalDist < 2.85 && lateralDist < p.halfW + 1.05) {
        activeDoor = p;
        break;
      }
    }
    if (!activeDoor) return;

    const velSq = pet.moveVelocity.x * pet.moveVelocity.x + pet.moveVelocity.z * pet.moveVelocity.z;
    const curRes = computeSafeArmDistance(tgt, this.rig.position, pupPos, doors);
    const curRatio = curRes.dist > 1e-4 ? curRes.safeDist / curRes.dist : 1;

    // Look 0.55m and 1.15m ahead along walking velocity so even 90°–110° oblique angles start
    // gliding smoothly around narrow side-door jambs BEFORE touching the adjacent wall!
    let aheadRatio = curRatio;
    const hasVel = velSq > .015;
    let vxDir = 0, vzDir = 0;
    if (hasVel) {
      const invV = 1 / Math.sqrt(velSq);
      vxDir = pet.moveVelocity.x * invV;
      vzDir = pet.moveVelocity.z * invV;
      for (const lead of [.55, 1.15]) {
        const ax = vxDir * lead;
        const az = vzDir * lead;
        this._tmpAheadTgt.set(tgt.x + ax, tgt.y, tgt.z + az);
        this._tmpAheadPup.set(pupPos.x + ax, pupPos.y, pupPos.z + az);
        this._tmpProbe.set(this.rig.position.x + ax, this.rig.position.y, this.rig.position.z + az);
        const aheadRes = computeSafeArmDistance(this._tmpAheadTgt, this._tmpProbe, this._tmpAheadPup, doors);
        const r = aheadRes.dist > 1e-4 ? aheadRes.safeDist / aheadRes.dist : 1;
        if (r < aheadRatio) aheadRatio = r;
      }
    }

    const baseScore = Math.min(curRatio, aheadRatio);
    // Only engage when camera ray is actually obstructed (or about to graze a jamb/lintel while moving)
    if (baseScore >= .96 || (!hasVel && curRatio >= .96)) return;

    this._tmpOff.copy(this.rig.position).sub(tgt);
    this._tmpSph.setFromVector3(this._tmpOff);
    const baseRadius = this._tmpSph.radius;
    const basePhi = this._tmpSph.phi;
    const baseTheta = this._tmpSph.theta;
    if (baseRadius < .5) return;

    const evalAngle = (th, ph) => {
      this._tmpSph.set(baseRadius, ph, th);
      this._tmpOff.setFromSpherical(this._tmpSph);
      this._tmpProbe.copy(tgt).add(this._tmpOff);
      const rNow = computeSafeArmDistance(tgt, this._tmpProbe, pupPos, doors);
      let ratio = rNow.dist > 1e-4 ? rNow.safeDist / rNow.dist : 1;
      if (hasVel) {
        for (const lead of [.55, 1.15]) {
          const ax = vxDir * lead;
          const az = vzDir * lead;
          this._tmpAheadTgt.set(tgt.x + ax, tgt.y, tgt.z + az);
          this._tmpAheadPup.set(pupPos.x + ax, pupPos.y, pupPos.z + az);
          this._tmpProbe.copy(this._tmpAheadTgt).add(this._tmpOff);
          const rAhead = computeSafeArmDistance(this._tmpAheadTgt, this._tmpProbe, this._tmpAheadPup, doors);
          const aRatio = rAhead.dist > 1e-4 ? rAhead.safeDist / rAhead.dist : 1;
          if (aRatio < ratio) ratio = aRatio;
        }
      }
      return ratio;
    };

    let bestTheta = baseTheta;
    let bestPhi = basePhi;
    let bestScore = baseScore;
    let bestClear = baseScore;

    const yawSteps = [.16, -.16, .32, -.32, .50, -.50, .72, -.72, .96, -.96, 1.24, -1.24, 1.56, -1.56, 1.92, -1.92];
    for (let i = 0; i < yawSteps.length; i++) {
      const dTh = yawSteps[i];
      const clear = evalAngle(baseTheta + dTh, basePhi);
      const score = clear - Math.abs(dTh) * .072;
      if (score > bestScore) {
        bestScore = score;
        bestClear = clear;
        bestTheta = baseTheta + dTh;
        bestPhi = basePhi;
      }
      if (clear >= .995 && Math.abs(dTh) <= .52) break;
    }

    // If pure yaw still clips an overhead lintel/eave, test modest pitch ducking while keeping radius constant!
    if (bestClear < .94) {
      const phiSteps = [.18, .36, .54];
      const subYaws = [0, .24, -.24, .52, -.52, .88, -.88, 1.28, -1.28, 1.72, -1.72];
      for (let pi = 0; pi < phiSteps.length; pi++) {
        const candPhi = Math.min(controls.maxPolarAngle, basePhi + phiSteps[pi]);
        if (candPhi <= basePhi + .02) continue;
        for (let yi = 0; yi < subYaws.length; yi++) {
          const dTh = subYaws[yi];
          const clear = evalAngle(baseTheta + dTh, candPhi);
          const score = clear - Math.abs(dTh) * .072 - (candPhi - basePhi) * .12;
          if (score > bestScore) {
            bestScore = score;
            bestClear = clear;
            bestTheta = baseTheta + dTh;
            bestPhi = candPhi;
          }
        }
      }
    }

    if (bestClear > baseScore + .03) {
      const urgent = baseScore < .86;
      const rate = 1 - Math.exp(-dt * (urgent ? 7.4 : 5.6));
      const maxAngStep = (urgent ? 3.8 : 2.6) * dt;
      const dTh = THREE.MathUtils.clamp(angle(bestTheta - baseTheta) * rate, -maxAngStep, maxAngStep);
      const dPh = THREE.MathUtils.clamp((bestPhi - basePhi) * rate, -maxAngStep * .75, maxAngStep * .75);
      this._tmpSph.set(baseRadius, THREE.MathUtils.clamp(basePhi + dPh, controls.minPolarAngle, controls.maxPolarAngle), baseTheta + dTh);
      this.rig.position.copy(tgt).add(this._tmpOff.setFromSpherical(this._tmpSph));
    }
  }

  render(snap = false, dt = 1 / 60) {
    const pet = this.pet;
    const fov = pet.skyView
      ? (pet.mobile ? 52 : 44)
      : pet.camera.aspect < .8
        ? 52
        : pet.camera.aspect > 1.8
          ? 43
          : 46;
    pet.camera.fov = snap || pet.reduced ? fov : THREE.MathUtils.damp(pet.camera.fov, fov, 5.5, dt);
    pet.camera.updateProjectionMatrix();
    this.rig.fov = pet.camera.fov;
    this.rig.aspect = pet.camera.aspect;
    this.rig.updateProjectionMatrix();

    const desiredPos = this._desiredPos.copy(this.rig.position);
    const followConstrained = pet.followPet && !pet.skyView;
    const tgt = pet.controls.target;

    if (followConstrained) {
      // Spring-arm wall/room raycast + smooth distance damping:
      // Zero 1-frame doorjamb teleports, zero 180° flips, strict room containment once inside!
      const pupPos = pet.cat.root.position;
      const res = computeSafeArmDistance(tgt, this.rig.position, pupPos, pet.world?.doors);
      this._lastRoomKey = res.roomKey;

      if (res.dist > 1e-4) {
        if (snap || !this.initialized || pet.reduced || this._armDist === null) {
          this._armDist = res.safeDist;
        } else {
          const diff = res.safeDist - this._armDist;
          if (diff < 0) {
            // Pull in smoothly (instant containment during manual orbit drag so walls never clip!)
            const step = this.dragging
              ? -diff
              : Math.min(-diff, Math.max(-diff * (1 - Math.exp(-dt * 11.5)), 0), 7.8 * dt);
            this._armDist -= step;
          } else {
            // Glide smoothly back out once clear of a wall
            const step = Math.min(diff, diff * (1 - Math.exp(-dt * 6.5)), 5.4 * dt);
            this._armDist += step;
          }
          // Strictly contain inside solid enclosing room walls during live manual orbit drag
          if (res.roomKey && this.dragging) {
            this._armDist = Math.min(this._armDist, res.roomLimitDist);
          }
        }
        this._armDist = Math.min(this._armDist, res.safeDist);
        const scale = Math.min(1, this._armDist / res.dist);
        const nx = tgt.x + (this.rig.position.x - tgt.x) * scale;
        let ny = tgt.y + (this.rig.position.y - tgt.y) * scale;
        const nz = tgt.z + (this.rig.position.z - tgt.z) * scale;

        // C1-continuous anti-head-clipping upward glide when a close wall pulls camera within 0.72m
        if (this._armDist < .72) {
          const liftBlend = smoothstep(.72, .34, this._armDist);
          const horiz2 = (nx - tgt.x) * (nx - tgt.x) + (nz - tgt.z) * (nz - tgt.z);
          const neededDy = Math.sqrt(Math.max(0, .72 * .72 - horiz2));
          const maxCeil = ceilingLimitAt(nx, nz, res.roomKey);
          const targetY = Math.min(maxCeil, tgt.y + neededDy);
          if (targetY > ny) ny = THREE.MathUtils.lerp(ny, targetY, liftBlend);
        }
        desiredPos.set(nx, ny, nz);
      }
    } else {
      this._lastRoomKey = null;
      this._armDist = this.rig.position.distanceTo(tgt);
    }

    // Prevent camera from dipping below ground/plinth in all modes
    const onPlinth = Math.abs(desiredPos.x) <= 16.05 && Math.abs(desiredPos.z) <= 16.05;
    const minY = onPlinth ? groundYAt(desiredPos.x, desiredPos.z) + .24 : -2.2;
    if (desiredPos.y < minY) desiredPos.y = minY;

    if (!snap && this.initialized && !pet.reduced) {
      pet.camera.position.lerp(desiredPos, 1 - Math.exp(-dt * 18));
    } else {
      pet.camera.position.copy(desiredPos);
    }
    // Damping can cut a corner even when both endpoints are safe.
    if (followConstrained && !snap && this.initialized && !pet.reduced) {
      const camera = pet.camera.position;
      const safe = computeSafeArmDistance(tgt, camera, pet.cat.root.position, pet.world?.doors);
      if (safe.safeDist < safe.dist) camera.lerp(tgt, 1 - safe.safeDist / safe.dist);
    }
    pet.camera.lookAt(tgt);
    this.previous.copy(pet.camera.position);
    this.initialized = true;
  }
}
