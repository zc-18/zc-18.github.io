import * as THREE from '../lib/pet/three.module.js';
import { groundYAt, indoorZoneAt } from './courtyard-world.js';

const smooth = u => u * u * u * (u * (u * 6 - 15) + 10);
const angle = value => Math.atan2(Math.sin(value), Math.cos(value));

const INDOOR_OFFSETS = {
  hall: new THREE.Vector3(.45, 1.18, 2.45),
  east: new THREE.Vector3(-.38, .96, 1.92),
  west: new THREE.Vector3(.42, .96, 1.85)
};

// Camera-safe interior boxes (inset from walls & below ceiling beams) so small-room cameras never clip outside.
const ROOM_VOLUMES = {
  hall: {
    minX: -12.05, maxX: 4.05, minY: .88, maxY: 3.48, minZ: -12.48, maxZ: -6.32,
    isOpen: (face, x, y, z) => face === 'maxZ' && x > -3.55 && x < .05 && y > .72 && y < 3.25
  },
  study: {
    minX: -12.05, maxX: -8.32, minY: .88, maxY: 3.45, minZ: -12.48, maxZ: -6.32
  },
  east: {
    minX: 4.82, maxX: 9.05, minY: .76, maxY: 2.86, minZ: -4.78, maxZ: 4.08
  },
  west: {
    minX: -12.52, maxX: -8.32, minY: .76, maxY: 2.75, minZ: -4.78, maxZ: 3.62
  }
};

function roomVolumeAt(x, z) {
  const zone = indoorZoneAt(x, z);
  if (!zone || zone === 'gate') return null;
  if (zone === 'hall' && x < -8.12 && z < -9.15) return ROOM_VOLUMES.study;
  return ROOM_VOLUMES[zone] || null;
}

// Ray-box indoor camera pull-in so the camera never clips outside small room walls or roofs.
function constrainIndoorPos(target, desiredPos, room) {
  if (!room) return desiredPos;
  const dx = desiredPos.x - target.x;
  const dy = desiredPos.y - target.y;
  const dz = desiredPos.z - target.z;
  let bestT = 1.0;

  const testPlane = (face, coord, origin, dir) => {
    if (Math.abs(dir) < 1e-5) return;
    const t = (coord - origin) / dir;
    if (t <= .02 || t >= bestT) return;
    const hx = target.x + dx * t;
    const hy = target.y + dy * t;
    const hz = target.z + dz * t;
    if (room.isOpen && room.isOpen(face, hx, hy, hz)) return;
    bestT = t;
  };

  if (dx < 0 && desiredPos.x < room.minX) testPlane('minX', room.minX, target.x, dx);
  if (dx > 0 && desiredPos.x > room.maxX) testPlane('maxX', room.maxX, target.x, dx);
  if (dy < 0 && desiredPos.y < room.minY) testPlane('minY', room.minY, target.y, dy);
  if (dy > 0 && desiredPos.y > room.maxY) testPlane('maxY', room.maxY, target.y, dy);
  if (dz < 0 && desiredPos.z < room.minZ) testPlane('minZ', room.minZ, target.z, dz);
  if (dz > 0 && desiredPos.z > room.maxZ) testPlane('maxZ', room.maxZ, target.z, dz);

  if (bestT < 1.0) {
    const safeT = Math.max(.26, bestT - .02);
    desiredPos.set(
      target.x + dx * safeT,
      target.y + dy * safeT,
      target.z + dz * safeT
    );
  }
  return desiredPos;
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

  // Default balanced courtyard view (or follow-puppy close view when followPet is enabled)
  reset(snap = false) {
    const pet = this.pet;
    pet.skyView = false;
    pet.controls.autoRotate = false;
    pet.controls.maxPolarAngle = Math.PI / 2 - .04;
    this.item = null;
    this.userAdjusted = false;
    this.lookAhead.set(0, 0, 0);
    const pupPos = pet.cat.root.position;
    const zone = indoorZoneAt(pupPos.x, pupPos.z);
    const target = pet.followPet
      ? new THREE.Vector3(pupPos.x, pupPos.y + .48, pupPos.z)
      : new THREE.Vector3(-1.4, 1.35, .6);
    const followBase = (zone && INDOOR_OFFSETS[zone])
      ? INDOOR_OFFSETS[zone].clone()
      : new THREE.Vector3(...(pet.mobile ? [-.6, 2.35, 4.7] : [-.85, 2.2, 4.35]));
    const offset = pet.followPet
      ? followBase
      : new THREE.Vector3(...(pet.mobile ? [5.8, 5.6, 11.4] : [6.2, 5.2, 10.6]));
    this.transition(target, offset, pet.followPet ? 'follow' : 'free', snap);
    const skyBtn = pet.host.querySelector('[data-action="sky"]');
    if (skyBtn) skyBtn.setAttribute('aria-pressed', 'false');
    pet.updateHUD();
  }

  // Sweeping diorama vista overlooking the entire Rainy Cyberpunk Courtyard
  stars() {
    const pet = this.pet;
    pet.skyView = true;
    pet.controls.autoRotate = false;
    pet.controls.maxPolarAngle = Math.PI / 2 - .06;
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
    // While walking from far away, stay locked tightly on the puppy; gently share focus on arrival.
    const maxBlend = pet.followPet ? .16 : .34;
    const focusBlend = THREE.MathUtils.clamp(1 - (dist - 1.4) / 2.8, 0, maxBlend);
    const target = p.clone().lerp(focus, focusBlend);
    target.y = THREE.MathUtils.lerp(p.y + .48, Math.max(p.y + .48, Math.min(1.9, focus.y * .42 + .42)), maxBlend > 0 ? focusBlend / maxBlend : 0);
    return target;
  }

  frame(item) {
    const pet = this.pet;
    pet.skyView = false;
    pet.controls.autoRotate = false;
    pet.controls.maxPolarAngle = Math.PI / 2 - .04;
    const skyBtn = pet.host.querySelector('[data-action="sky"]');
    if (skyBtn) skyBtn.setAttribute('aria-pressed', 'false');
    // If user manually rotated while followPet is locked, keep their viewing angle & stay locked on the puppy!
    if (pet.followPet && this.userAdjusted) {
      this.item = null;
      this.mode = 'follow';
      pet.updateHUD();
      return;
    }
    this.item = item;

    let offset;
    if (item.cameraOffset) {
      offset = item.cameraOffset.clone();
      if (pet.mobile) offset.multiplyScalar(1.12);
    } else {
      const focus = item.focus || item.target;
      const outward = (item.approach || item.preferred).clone().sub(focus).setY(0);
      if (outward.lengthSq() < .1) outward.copy(this.rig.position).sub(pet.controls.target).setY(0);
      outward.normalize().multiplyScalar(pet.mobile ? 4.4 : 3.9).add(new THREE.Vector3(.5, 1.9, 0));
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
    this.pet.controls.maxPolarAngle = Math.PI / 2 - .04;
    this.pet.controls.autoRotate = false;
    const skyBtn = this.pet.host.querySelector('[data-action="sky"]');
    if (skyBtn) skyBtn.setAttribute('aria-pressed', 'false');
    this.item = null;
    const p = this.pet.cat.root.position;
    const zone = indoorZoneAt(p.x, p.z);
    const offset = this.rig.position.clone().sub(this.pet.controls.target);
    const dist = offset.length();
    if (zone && INDOOR_OFFSETS[zone]) {
      offset.copy(INDOOR_OFFSETS[zone]);
    } else if (dist > 7.5 || dist < 2.2) {
      offset.set(...(this.pet.mobile ? [-.6, 2.35, 4.7] : [-.85, 2.2, 4.35]));
    } else if (offset.y < 1.1) {
      offset.y = 2.05;
    }
    this.transition(new THREE.Vector3(p.x, p.y + .48, p.z), offset, 'follow');
    this.pet.updateHUD();
  }

  update(dt) {
    const pet = this.pet;
    const controls = pet.controls;
    if (pet.followPet && !pet.skyView && !this.flight && this.mode !== 'activity') {
      this.mode = 'follow';
    }
    if (this.flight) {
      const shot = this.flight;
      if (this.mode === 'activity' && this.item) shot.target.copy(this.activityTarget(this.item));
      if (this.mode === 'follow') {
        shot.target.set(pet.cat.root.position.x, pet.cat.root.position.y + .48, pet.cat.root.position.z);
      }
      const u = pet.reduced ? 1 : THREE.MathUtils.clamp((pet.time - shot.start) / .85, 0, 1);
      const ease = smooth(u);
      const orbit = new THREE.Spherical(
        THREE.MathUtils.lerp(shot.from.radius, shot.to.radius, ease),
        THREE.MathUtils.lerp(shot.from.phi, shot.to.phi, ease),
        shot.from.theta + angle(shot.to.theta - shot.from.theta) * ease
      );
      controls.target.lerpVectors(shot.targetFrom, shot.target, ease);
      this.rig.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(orbit));
      if (u === 1) this.flight = null;
    } else if ((this.mode === 'activity' && this.item) || this.mode === 'follow') {
      const p = pet.cat.root.position;
      let desired;
      if (this.mode === 'activity') {
        desired = this.activityTarget(this.item);
      } else {
        const targetAhead = this.dragging
          ? new THREE.Vector3(0, 0, 0)
          : pet.moveVelocity.clone().multiplyScalar(.09).clampLength(0, .16);
        this.lookAhead.lerp(targetAhead, 1 - Math.exp(-dt * 7));
        desired = new THREE.Vector3(p.x, p.y + .48, p.z).add(this.lookAhead);
      }
      // Ultra-tight tracking even while dragging the mouse so orbit stays centered on the walking puppy!
      const followRate = this.mode === 'follow' ? (this.dragging ? 24 : 18) : 12;
      const alpha = pet.reduced ? 1 : 1 - Math.exp(-dt * followRate);
      const delta = desired.sub(controls.target).multiplyScalar(alpha);
      controls.target.add(delta);
      this.rig.position.add(delta);

      // Gentle indoor framing assist without fighting the user's manually dragged orbit angle
      if (this.mode === 'follow' && !this.dragging) {
        const zone = indoorZoneAt(p.x, p.z);
        const curOff = this.rig.position.clone().sub(controls.target);
        if (!this.userAdjusted) {
          if (zone && INDOOR_OFFSETS[zone]) {
            const ideal = INDOOR_OFFSETS[zone];
            curOff.lerp(ideal, 1 - Math.exp(-dt * 2.8));
            this.rig.position.copy(controls.target).add(curOff);
          } else if (curOff.length() < 3.4) {
            curOff.setLength(THREE.MathUtils.lerp(curOff.length(), 4.35, 1 - Math.exp(-dt * 1.8)));
            this.rig.position.copy(controls.target).add(curOff);
          }
        } else if (zone && INDOOR_OFFSETS[zone] && this.rig.position.y > 2.75) {
          // Only dip gently beneath the ceiling if the puppy walks indoors while user zoomed high up
          curOff.y = THREE.MathUtils.lerp(curOff.y, Math.min(curOff.y, 1.35), 1 - Math.exp(-dt * 3.0));
          this.rig.position.copy(controls.target).add(curOff);
        }
      }
    }

    // Allow full outer exploration and smooth tracking when puppy tumbles off the diorama edge
    controls.target.x = THREE.MathUtils.clamp(controls.target.x, -17.4, 17.4);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, -17.4, 17.4);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, pet.falling ? -2.8 : .25, 6.5);

    // Allow closer zoom inside small rooms so camera stays comfortably within walls
    const activeRoom = !pet.skyView ? roomVolumeAt(controls.target.x, controls.target.z) : null;
    controls.minDistance = activeRoom ? 1.2 : 2.2;

    controls.dampingFactor = 1 - Math.exp(-dt * 9);
    controls.update(dt);
    this.render(false, dt);
  }

  render(snap = false, dt = 1 / 60) {
    const pet = this.pet;
    const fov = pet.skyView
      ? (pet.mobile ? 52 : 44)
      : pet.camera.aspect < .8
        ? 54
        : pet.camera.aspect > 1.8
          ? 44
          : 48;
    pet.camera.fov = snap || pet.reduced ? fov : THREE.MathUtils.damp(pet.camera.fov, fov, 5.5, dt);
    pet.camera.updateProjectionMatrix();
    this.rig.fov = pet.camera.fov;
    this.rig.aspect = pet.camera.aspect;
    this.rig.updateProjectionMatrix();

    // Prevent camera from dipping below ground/plinth OR clipping outside small indoor rooms
    const desiredPos = this._desiredPos.copy(this.rig.position);
    const room = !pet.skyView ? roomVolumeAt(pet.controls.target.x, pet.controls.target.z) : null;
    if (room) {
      constrainIndoorPos(pet.controls.target, desiredPos, room);
    }
    const onPlinth = Math.abs(desiredPos.x) <= 16.05 && Math.abs(desiredPos.z) <= 16.05;
    const minY = onPlinth ? groundYAt(desiredPos.x, desiredPos.z) + .42 : -2.2;
    if (desiredPos.y < minY) desiredPos.y = minY;

    if (!snap && this.initialized && !pet.reduced) {
      pet.camera.position.lerp(desiredPos, 1 - Math.exp(-dt * 24));
    } else {
      pet.camera.position.copy(desiredPos);
    }
    pet.camera.lookAt(pet.controls.target);
    this.previous.copy(pet.camera.position);
    this.initialized = true;
  }
}
