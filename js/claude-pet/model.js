import * as THREE from '../lib/pet/three.module.js';
import { RoundedBoxGeometry } from '../lib/pet/RoundedBoxGeometry.js';

const Y = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp;
const smoothstep = THREE.MathUtils.smoothstep;
const damp = THREE.MathUtils.damp;
const power = (value, exponent) => Math.sign(value) * Math.abs(value) ** exponent;

// Reusable scratch vectors so animate() allocates zero objects per frame.
const _hip = new THREE.Vector3();
const _foot = new THREE.Vector3();
const _delta = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _bend = new THREE.Vector3();
const _knee = new THREE.Vector3();
const _segDir = new THREE.Vector3();
const _worldTmp = new THREE.Vector3();
const _localTmp = new THREE.Vector3();

export const PET_SCALE = .255;

export class RobotCat {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'robot-cat';
    this.root.scale.setScalar(PET_SCALE);
    this.geometries = new Map();

    const grain = new THREE.TextureLoader().load('/img/pet-ceramic-roughness.webp');
    grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
    grain.repeat.set(4, 4);

    this.materials = {
      shell: new THREE.MeshPhysicalMaterial({
        color: 0xd9e1e6,
        roughness: .42,
        roughnessMap: grain,
        metalness: .02,
        clearcoat: .26,
        clearcoatRoughness: .38,
        sheen: .08,
        sheenColor: 0xbcd4e6,
        sheenRoughness: .55,
        envMapIntensity: .22
      }),
      blue: new THREE.MeshPhysicalMaterial({
        color: 0x3482ba,
        metalness: .12,
        roughness: .36,
        clearcoat: .36,
        clearcoatRoughness: .32,
        envMapIntensity: .25
      }),
      trim: new THREE.MeshPhysicalMaterial({
        color: 0x8ea9bc,
        metalness: .48,
        roughness: .36,
        clearcoat: .24,
        envMapIntensity: .30
      }),
      joint: new THREE.MeshStandardMaterial({
        color: 0x2f5370,
        metalness: .46,
        roughness: .42,
        envMapIntensity: .25
      }),
      seam: new THREE.MeshStandardMaterial({
        color: 0x5c96bd,
        metalness: .24,
        roughness: .40,
        envMapIntensity: .25
      }),
      pad: new THREE.MeshStandardMaterial({
        color: 0x5ba0c4,
        roughness: .56,
        metalness: .04,
        envMapIntensity: .2
      }),
      light: new THREE.MeshStandardMaterial({
        color: 0x9ce2ef,
        emissive: 0x2aa8d0,
        emissiveIntensity: .52,
        roughness: .24,
        envMapIntensity: .2
      }),
      glass: new THREE.MeshPhysicalMaterial({
        color: 0x02060c,
        metalness: 0,
        roughness: .44,
        clearcoat: .06,
        clearcoatRoughness: .46,
        specularIntensity: .14,
        envMapIntensity: .03
      })
    };

    // The chest overlaps the shoulder shells through the full stride.
    this.body = new THREE.Group();
    this.body.position.set(0, .73, 0);
    this.root.add(this.body);

    this.mesh(this.body, this.torsoGeometry(), [0, 0, 0], 'shell');
    // Smooth neck column bridging chest to head base so no gap appears at any pitch
    this.neck = this.cylinder(this.body, .346, .47, [0, .495, .42], 'shell');

    // Machined tail-root socket collar on the croup
    this.cylinder(this.body, .151, .12, [0, .172, -1.07], 'joint').rotation.x = Math.PI / 2 + .45;
    this.torus(this.body, .138, .018, [0, .193, -1.124], 'trim', [.45, 0, 0]);

    // Contoured collar hugging the chest-neck line (clearly visible below chin)
    this.collar = new THREE.Group();
    this.collar.position.set(0, .478, .42);
    this.collar.rotation.x = .11;
    this.body.add(this.collar);
    this.cylinder(this.collar, .465, .145, [0, 0, 0], 'blue');
    this.torus(this.collar, .458, .032, [0, -.048, 0], 'blue', [Math.PI / 2, 0, 0]);
    this.torus(this.collar, .454, .016, [0, .068, 0], 'trim', [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      const tick = this.box(this.collar, [.014, .096, .022], [Math.sin(a) * .472, -.004, Math.cos(a) * .472], 'joint', .005);
      tick.rotation.y = a;
    }

    this.torus(this.body, .063, .019, [0, .361, .904], 'trim');
    this.box(this.body, [.051, .115, .044], [0, .315, .902], 'blue', .02);
    this.pendant = new THREE.Group();
    this.pendant.position.set(0, .148, .91);
    this.pendant.rotation.x = -.09;
    this.body.add(this.pendant);
    this.box(this.pendant, [.355, .15, .058], [0, -.01, -.005], 'blue', .028);
    this.box(this.pendant, [.32, .34, .086], [0, 0, .012], 'shell', .068);
    this.box(this.pendant, [.235, .25, .026], [0, 0, .052], 'blue', .036);
    const stamp = (parent, scale) => {
      const paw = new THREE.Group();
      parent.add(paw);
      paw.scale.setScalar(scale);
      this.sphere(paw, .052, [0, -.03, 0], 'light', [1.24, .88, .28]);
      for (const i of [-1, 0, 1]) {
        this.sphere(paw, .024, [i * .056, .06 - Math.abs(i) * .025, 0], 'light', [.86, 1.12, .53]);
      }
      return paw;
    };
    stamp(this.pendant, 1).position.z = .066;

    // 2. Sculpted closed-manifold helmet, curved obsidian visor, 3D lofted ears & springy antennas
    this.head = new THREE.Group();
    this.head.scale.setScalar(.944);
    this.head.position.set(0, 1.81, .42);
    this.root.add(this.head);
    this.mouthLocal = new THREE.Vector3(0, -.40, .74);

    this.housing();
    this.displaySurface(1.45, .985, .465, .056, this.materials.trim);
    this.displaySurface(1.41, .95, .480, .054, this.materials.glass);

    this.faceCanvas = document.createElement('canvas');
    this.faceCanvas.width = 768;
    this.faceCanvas.height = 512;
    this.faceTexture = new THREE.CanvasTexture(this.faceCanvas);
    this.faceTexture.colorSpace = THREE.SRGBColorSpace;
    this.faceTexture.anisotropy = 4;
    this.faceImages = {};
    for (const mood of ['idle', 'sleep', 'happy']) {
      const image = new Image();
      image.onload = () => { this.lastFace = ''; };
      image.src = '/img/pet-face-' + mood + '.webp';
      this.faceImages[mood] = image;
    }
    const screenMaterial = new THREE.MeshBasicMaterial({
      color: 0xc4d4e2,
      map: this.faceTexture,
      transparent: true,
      depthWrite: false,
      toneMapped: false
    });
    this.screen = this.displaySurface(1.345, .895, .498, .050, screenMaterial);
    this.screen.name = 'curved-display';

    // Forehead blue crown crest & glowing cyan brow bar
    const crown = new THREE.Group();
    crown.position.set(0, .635, .07);
    crown.rotation.x = .12;
    this.head.add(crown);
    this.box(crown, [.48, .115, .38], [0, 0, 0], 'blue', .048);
    this.box(crown, [.36, .036, .26], [0, .052, .01], 'trim', .016);
    this.browLight = this.box(crown, [.26, .034, .055], [0, .036, .178], 'light', .015);

    // Subtle rear head accent plate
    this.soft(this.head, [.60, .38, .065], [0, -.03, -.505], 'blue', .68);
    for (let i = 0; i < 3; i++) {
      this.box(this.head, [.34, .022, .022], [0, .04 - i * .065, -.538], 'joint', .01);
    }

    this.ears = [];
    this.antennas = [];
    this.earLights = [];
    for (const side of [-1, 1]) {
      this.ear(side);

      // Snug multi-ringed temple ear-pods with forward cyan indicator pill
      const earcup = new THREE.Group();
      earcup.position.set(side * .845, -.035, -.01);
      earcup.rotation.z = -side * Math.PI / 2;
      this.head.add(earcup);
      this.cylinder(earcup, .305, .11, [0, 0, 0], 'shell');
      this.torus(earcup, .295, .022, [0, .042, 0], 'trim', [Math.PI / 2, 0, 0]);
      this.cylinder(earcup, .282, .135, [0, .068, 0], 'blue');
      this.torus(earcup, .235, .018, [0, .136, 0], 'shell', [Math.PI / 2, 0, 0]);
      this.cylinder(earcup, .195, .052, [0, .148, 0], 'blue');
      const emblem = stamp(earcup, 1.52);
      emblem.position.y = .176;
      emblem.rotation.set(0, side * Math.PI / 2, side * Math.PI / 2, 'ZXY');
      this.earLights.push(
        this.box(this.head, [.046, .175, .062], [side * .898, -.035, .175], 'light', .022)
      );

      // Springy dual antennas behind crown crest
      const antennaBase = new THREE.Group();
      antennaBase.position.set(side * .185, .645, -.085);
      antennaBase.rotation.set(-.08, 0, -side * .21);
      this.head.add(antennaBase);
      const antennaPivot = new THREE.Group();
      antennaBase.add(antennaPivot);
      this.cylinder(antennaPivot, .042, .036, [0, .012, 0], 'blue');
      this.cylinder(antennaPivot, .022, .24, [0, .125, 0], 'joint');
      for (let j = 0; j < 3; j++) {
        this.cylinder(antennaPivot, .031, .022, [0, .065 + j * .062, 0], 'trim');
      }
      this.sphere(antennaPivot, .068, [0, .265, 0], 'blue');
      this.sphere(antennaPivot, .034, [-side * .008, .286, .042], 'light');
      this.antennas.push(antennaPivot);
    }
    this.head.traverse(mesh => { if (mesh.isMesh) mesh.receiveShadow = false; });

    // 3. Poised upright legs with glowing cyan shoulder rings, blue rear hock caps & 3-toed paws
    this.legs = [];
    this.shoulderLights = [];
    for (const side of [-1, 1]) {
      for (const front of [-1, 1]) {
        const isFront = front === 1;
        const leg = {
          side,
          front,
          x: side * (isFront ? .433 : .415),
          z: isFront ? .49 : -.69,
          phase: (side === front ? 0 : Math.PI) + (isFront ? 0 : .28),
          planted: null,
          swingStart: null,
          swingProgress: 0
        };

        leg.hip = this.sphere(this.root, isFront ? .182 : .215, [0, 0, 0], 'shell');
        leg.hip.visible = false;

        leg.upper = new THREE.Group();
        this.root.add(leg.upper);
        this.mesh(
          leg.upper,
          this.limbGeometry(isFront ? .205 : .249, isFront ? .144 : .156, isFront ? .47 : .437),
          [0, 0, 0],
          'shell'
        );
        if (isFront) {
          // Signature blue + glowing cyan circular shoulder pivot ring at upper shoulder
          const badge = new THREE.Group();
          badge.position.set(side * .176, .095, .01);
          badge.rotation.z = -side * Math.PI / 2;
          leg.upper.add(badge);
          this.cylinder(badge, .112, .032, [0, 0, 0], 'blue');
          const glowRing = this.torus(badge, .076, .016, [0, .017, 0], 'light', [Math.PI / 2, 0, 0]);
          this.shoulderLights.push(glowRing);
          this.cylinder(badge, .052, .036, [0, .004, 0], 'shell');
        }

        // Clean articulated mid-joint with cuff seam (and blue hock cap on rear legs)
        leg.knee = new THREE.Group();
        this.root.add(leg.knee);
        this.sphere(leg.knee, isFront ? .142 : .148, [0, 0, 0], 'shell');
        if (!isFront) {
          const hock = new THREE.Group();
          hock.position.set(side * .156, -.004, -.012);
          hock.rotation.z = -side * Math.PI / 2;
          leg.knee.add(hock);
          this.cylinder(hock, .086, .036, [0, 0, 0], 'blue');
          this.torus(hock, .084, .011, [0, .016, 0], 'trim', [Math.PI / 2, 0, 0]);
        }

        leg.lower = new THREE.Group();
        this.root.add(leg.lower);
        this.mesh(
          leg.lower,
          this.limbGeometry(isFront ? .145 : .146, isFront ? .152 : .149, isFront ? .428 : .387),
          [0, 0, 0],
          'shell'
        );
        this.torus(leg.lower, isFront ? .153 : .149, .012, [0, isFront ? .145 : .115, 0], 'seam', [Math.PI / 2, 0, 0]);

        // Plump rounded paw with 3 sky-blue vertical toe caps and flush sole pad (minY = -0.132)
        leg.foot = new THREE.Group();
        this.root.add(leg.foot);
        this.torus(leg.foot, .156, .013, [0, .095, .008], 'seam', [Math.PI / 2, 0, 0]);
        this.soft(leg.foot, [.40, .245, .45], [0, .012, .042], 'shell', .82);
        this.soft(leg.foot, [.345, .054, .38], [0, -.104, .038], 'pad', .74);
        for (let i = -1; i <= 1; i++) {
          const toe = this.soft(leg.foot, [.076, .093, .066], [i * .099, -.038, .25 - Math.abs(i) * .018], 'blue', .84);
          toe.rotation.x = -.16;
        }
        this.sphere(leg.foot, .078, [0, -.121, .042], 'blue', [1, .12, 1.04]);
        for (const x of [-.088, 0, .088]) {
          this.sphere(leg.foot, .031, [x, -.121, .155], 'blue', [1, .16, 1]);
        }
        leg.foot.traverse(mesh => { if (mesh.isMesh) mesh.receiveShadow = false; });
        this.legs.push(leg);
      }
    }

    // Overlapping sleeves keep the tail continuous even at the tightest curl.
    this.tail = [];
    let parent = this.body;
    for (let i = 0; i < 9; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(0, i ? 0 : .19, i ? -.146 : -1.115);
      parent.add(pivot);
      const radius = .113 - i * .005;
      this.soft(pivot, [radius * 2.02, radius * 2.02, .21], [0, 0, -.064], 'blue', .72);
      this.torus(pivot, radius * .93, .011, [0, 0, -.131], i === 7 ? 'light' : 'trim');
      this.tail.push(pivot);
      parent = pivot;
    }
    const tipPivot = new THREE.Group();
    tipPivot.position.set(0, 0, -.124);
    parent.add(tipPivot);
    this.mesh(tipPivot, this.tailTipGeometry(), [0, 0, -.115], 'shell').scale.set(1.24, 1.24, 1.38);
    this.tail.push(tipPivot);

    this.phase = 0;
    this.tailPhase = 0;
    this.lastFace = '';
    this.animate(0, 0, 'idle', 0, false);
  }

  geometry(key, factory) {
    if (!this.geometries.has(key)) this.geometries.set(key, factory());
    return this.geometries.get(key);
  }

  mesh(parent, geometry, position, material) {
    const mesh = new THREE.Mesh(geometry, this.materials[material] || material);
    mesh.position.set(...position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  box(parent, size, position, material, radius = .04) {
    return this.mesh(parent, this.geometry('b' + size + radius, () => new RoundedBoxGeometry(...size, 4, radius)), position, material);
  }

  soft(parent, size, position, material, exponent = .72) {
    const geometry = this.geometry('soft' + size + exponent, () => {
      const large = size[0] > 1.2;
      const geo = new THREE.SphereGeometry(1, large ? 56 : 28, large ? 36 : 20);
      const vertices = geo.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        vertices.setXYZ(
          i,
          power(vertices.getX(i), exponent) * size[0] / 2,
          power(vertices.getY(i), exponent) * size[1] / 2,
          power(vertices.getZ(i), exponent) * size[2] / 2
        );
      }
      geo.computeVertexNormals();
      return geo;
    });
    return this.mesh(parent, geometry, position, material);
  }

  sphere(parent, radius, position, material, scale) {
    const mesh = this.mesh(parent, this.geometry('s' + radius, () => new THREE.SphereGeometry(radius, 28, 20)), position, material);
    if (scale) mesh.scale.set(...scale);
    return mesh;
  }

  cylinder(parent, radius, height, position, material) {
    return this.mesh(parent, this.geometry('c' + radius + height, () => new THREE.CylinderGeometry(radius, radius, height, 48)), position, material);
  }

  torus(parent, radius, tube, position, material, rotation) {
    const mesh = this.mesh(parent, this.geometry('t' + radius + tube, () => new THREE.TorusGeometry(radius, tube, 10, 48)), position, material);
    if (rotation) mesh.rotation.set(...rotation);
    return mesh;
  }

  limbGeometry(topR, botR, length) {
    return this.geometry(`limb_${topR}_${botR}_${length}`, () => {
      const rings = 18, segments = 32;
      const half = length * .5;
      const vertices = [0, -half - botR * .38, 0], indices = [];
      for (let ring = 1; ring < rings; ring++) {
        const t = ring / rings;
        const y = THREE.MathUtils.lerp(-half - botR * .34, half + topR * .34, t);
        const cap = Math.sin(t * Math.PI) ** .28;
        const bulge = 1 + .07 * Math.sin(t * Math.PI);
        const r = THREE.MathUtils.lerp(botR, topR, t) * cap * bulge;
        for (let i = 0; i < segments; i++) {
          const a = i / segments * Math.PI * 2;
          vertices.push(Math.cos(a) * r, y, Math.sin(a) * r * 1.04);
          const idx = 1 + (ring - 1) * segments + i;
          const next = 1 + (ring - 1) * segments + (i + 1) % segments;
          if (ring === 1) indices.push(0, idx, next);
          else indices.push(idx - segments, idx, next, idx - segments, next, next - segments);
        }
      }
      const end = vertices.length / 3;
      const start = 1 + (rings - 2) * segments;
      vertices.push(0, half + topR * .38, 0);
      for (let i = 0; i < segments; i++) {
        indices.push(start + i, end, start + (i + 1) % segments);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    });
  }

  torsoGeometry() {
    return this.geometry('canine_torso', () => {
      const rings = 44, segments = 48;
      const zMin = -1.14, zMax = .906;
      const vertices = [0, .035, zMin], indices = [];
      for (let ring = 1; ring < rings; ring++) {
        const t = ring / rings;
        const z = THREE.MathUtils.lerp(zMin, zMax, t);
        // Elliptical end caps leave a level spine between the two shoulder girdles.
        const endDist = Math.max(0, (.255 - t) / .255, (t - .755) / .245);
        const cap = Math.sqrt(1 - endDist ** 2);
        const chest = smoothstep(t, .4, .8);
        const waist = Math.exp(-(((t - .43) / .18) ** 2));
        const back = .432 + .038 * chest;
        const belly = -.343 - .056 * chest + .029 * waist;
        const rx = (.457 - .05 * waist + .048 * chest) * cap;
        const ry = (back - belly) * .5 * cap;
        const cy = (back + belly) * .5;
        for (let i = 0; i < segments; i++) {
          const a = i / segments * Math.PI * 2;
          const x = power(Math.cos(a), .86) * rx;
          const y = power(Math.sin(a), .86) * ry + cy;
          vertices.push(x, y, z);
          const idx = 1 + (ring - 1) * segments + i;
          const next = 1 + (ring - 1) * segments + (i + 1) % segments;
          if (ring === 1) indices.push(0, next, idx);
          else indices.push(idx - segments, next - segments, idx, idx, next - segments, next);
        }
      }
      const end = vertices.length / 3;
      const start = 1 + (rings - 2) * segments;
      vertices.push(0, .035, zMax);
      for (let i = 0; i < segments; i++) {
        indices.push(start + i, start + (i + 1) % segments, end);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    });
  }

  tailTipGeometry() {
    return this.geometry('tail_tip', () => {
      const rings = 20, segments = 28;
      const vertices = [0, 0, .125], indices = [];
      for (let ring = 1; ring < rings; ring++) {
        const t = ring / rings;
        const z = THREE.MathUtils.lerp(.125, -.155, t);
        const r = .108 * Math.sin(t * Math.PI) ** .62 * (1.16 - .38 * t);
        for (let i = 0; i < segments; i++) {
          const a = i / segments * Math.PI * 2;
          vertices.push(Math.cos(a) * r, Math.sin(a) * r, z);
          const idx = 1 + (ring - 1) * segments + i;
          const next = 1 + (ring - 1) * segments + (i + 1) % segments;
          if (ring === 1) indices.push(0, idx, next);
          else indices.push(idx - segments, idx, next, idx - segments, next, next - segments);
        }
      }
      const end = vertices.length / 3;
      const start = 1 + (rings - 2) * segments;
      vertices.push(0, 0, -.155);
      for (let i = 0; i < segments; i++) {
        indices.push(start + i, end, start + (i + 1) % segments);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    });
  }

  displaySurface(width, height, depth, bulge, material) {
    const vertices = [0, 0, depth + bulge], uvs = [.5, .5], indices = [];
    const segments = 96, rings = 18;
    for (let ring = 1; ring <= rings; ring++) {
      for (let i = 0; i < segments; i++) {
        const angle = i / segments * Math.PI * 2, r = ring / rings;
        const cheek = 1 - .045 * Math.sin(angle) * r;
        const x = power(Math.cos(angle), .58) * r * cheek;
        const y = power(Math.sin(angle), .58) * r;
        vertices.push(x * width / 2, y * height / 2, depth + bulge * (1 - r * r));
        uvs.push(power(Math.cos(angle), .58) * r / 2 + .5, y / 2 + .5);
        const current = 1 + (ring - 1) * segments + i;
        const next = 1 + (ring - 1) * segments + (i + 1) % segments;
        if (ring === 1) indices.push(0, current, next);
        else indices.push(current - segments, current, next, current - segments, next, next - segments);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = this.mesh(this.head, geometry, [0, -.015, 0], material);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    return mesh;
  }

  housing() {
    // Watertight closed-manifold pebble helmet: organic domed rear, full cheeks, smooth rolled front bezel.
    const profiles = [
      [0, 0, -.505],
      [.78, .58, -.495],
      [1.34, .98, -.43],
      [1.64, 1.18, -.28],
      [1.76, 1.26, -.06],
      [1.78, 1.28, .18],
      [1.77, 1.27, .36],
      [1.72, 1.23, .475],
      [1.62, 1.15, .532],
      [1.50, 1.03, .538],
      [1.43, .97, .498],
      [1.38, .93, .455],
      [0, 0, .44]
    ];
    const curve = new THREE.CatmullRomCurve3(profiles.map(p => new THREE.Vector3(...p)));
    const rings = curve.getPoints(76).slice(1, -1), segments = 96;
    const vertices = [0, -.015, -.505], indices = [];
    rings.forEach((profile, ring) => {
      for (let i = 0; i < segments; i++) {
        const angle = i / segments * Math.PI * 2;
        const cheek = 1 - .05 * Math.sin(angle);
        vertices.push(
          power(Math.cos(angle), .58) * (profile.x / 2) * cheek,
          power(Math.sin(angle), .58) * (profile.y / 2) - .015,
          profile.z
        );
        const a = 1 + ring * segments + i;
        const next = 1 + ring * segments + (i + 1) % segments;
        if (!ring) indices.push(0, next, a);
        else indices.push(a - segments, next - segments, a, a, next - segments, next);
      }
    });
    const end = vertices.length / 3, start = 1 + (rings.length - 1) * segments;
    vertices.push(0, -.015, .44);
    for (let i = 0; i < segments; i++) indices.push(start + i, start + (i + 1) % segments, end);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const material = this.materials.shell.clone();
    material.roughnessMap = null;
    this.shell = this.mesh(this.head, geometry, [0, 0, 0], material);
    this.shell.name = 'closed-head-shell';
  }

  earShellGeometry(inner = false) {
    return this.geometry(inner ? 'ear_inner' : 'ear_outer', () => {
      const rings = 26, segments = 48;
      const h = inner ? .42 : .58;
      const baseW = inner ? .185 : .28;
      const baseD = inner ? .048 : .138;
      const vertices = [0, -.06, inner ? .02 : -.01], indices = [];
      for (let ring = 1; ring < rings; ring++) {
        const v = ring / rings;
        const y = THREE.MathUtils.lerp(-.05, h, v);
        const env = Math.sin(Math.acos(clamp(v * 1.12 - .12, -1, 1)));
        const taper = (1 - .42 * v) * env;
        const rx = baseW * taper + (inner ? .012 : .022) * (1 - v);
        const rz = baseD * taper + .012 * (1 - v);
        const skewX = .045 * Math.sin(v * Math.PI * .85);
        const curlZ = .038 * (v ** 1.45);
        for (let i = 0; i < segments; i++) {
          const a = i / segments * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          const x = power(ca, .82) * rx + skewX;
          let z;
          if (inner) {
            z = sa * rz * (sa > 0 ? .55 : .85) + curlZ;
          } else {
            const pocket = sa > 0 ? -.024 * Math.sin(v * Math.PI) * (1 - Math.abs(ca)) : 0;
            z = sa * rz * (sa > 0 ? .52 : 1.18) + pocket + curlZ;
          }
          vertices.push(x, y, z);
          const idx = 1 + (ring - 1) * segments + i;
          const next = 1 + (ring - 1) * segments + (i + 1) % segments;
          if (ring === 1) indices.push(0, idx, next);
          else indices.push(idx - segments, idx, next, idx - segments, next, next - segments);
        }
      }
      const end = vertices.length / 3;
      const start = 1 + (rings - 2) * segments;
      vertices.push(.032, h + .018, .038);
      for (let i = 0; i < segments; i++) {
        indices.push(start + i, end, start + (i + 1) % segments);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    });
  }

  ear(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * .55, .49, -.02);
    pivot.rotation.set(.05, side * .10, -side * .25);
    this.head.add(pivot);

    const holder = new THREE.Group();
    holder.scale.x = side;
    pivot.add(holder);

    this.mesh(holder, this.earShellGeometry(false), [0, 0, 0], 'blue');
    const rim = this.mesh(holder, this.earShellGeometry(true), [.006, .012, .034], 'seam');
    rim.scale.set(1.06, 1.04, .75);
    this.mesh(holder, this.earShellGeometry(true), [.008, .018, .046], 'shell');

    this.ears.push(pivot);
  }

  drawFace(mood, blink) {
    const activeMood = blink ? 'sleep' : mood;
    if (activeMood === this.lastFace) return;
    this.lastFace = activeMood;
    const ctx = this.faceCanvas.getContext('2d');
    ctx.clearRect(0, 0, 768, 512);

    const refMood = activeMood === 'idle' || activeMood === 'sleep' || activeMood === 'happy' ? activeMood : null;
    const reference = refMood ? this.faceImages[refMood] : null;
    if (reference?.complete && reference.naturalWidth) {
      ctx.drawImage(reference, 0, 0, 768, 512);
      this.faceTexture.needsUpdate = true;
      return;
    }

    const patterns = {
      idle: [
        '000111000',
        '001111100',
        '011000110',
        '110000011',
        '110000011',
        '110000011',
        '110000011',
        '110000011',
        '011000110'
      ],
      happy: [
        '000111000',
        '001111100',
        '011000110',
        '110000011',
        '110000011',
        '110000011',
        '000000000',
        '000000000',
        '000000000'
      ],
      sleep: [
        '000000000',
        '000000000',
        '000000000',
        '110000011',
        '011000110',
        '001111100',
        '000111000',
        '000000000',
        '000000000'
      ],
      chase: [
        '001111100',
        '011111110',
        '111010111',
        '110111011',
        '110010011',
        '110000011',
        '111000111',
        '011111110',
        '001111100'
      ],
      love: [
        '011000110',
        '111101111',
        '111111111',
        '111111111',
        '011111110',
        '001111100',
        '000111000',
        '000010000',
        '000000000'
      ],
      starry: [
        '000010000',
        '000111000',
        '001111100',
        '111101111',
        '011111110',
        '111101111',
        '001111100',
        '000111000',
        '000010000'
      ],
      music: [
        '000011110',
        '000010010',
        '000011110',
        '000010000',
        '000010000',
        '011110000',
        '111110000',
        '111110000',
        '011100000'
      ],
      curiousSm: [
        '000000000',
        '001111000',
        '011001100',
        '010000100',
        '010000100',
        '011001100',
        '001111000',
        '000000000',
        '000000000'
      ],
      squint: [
        '110000000',
        '011100000',
        '000111000',
        '000001110',
        '000111000',
        '011100000',
        '110000000',
        '000000000',
        '000000000'
      ],
      squintR: [
        '000000011',
        '000001110',
        '000111000',
        '011100000',
        '000111000',
        '000001110',
        '000000011',
        '000000000',
        '000000000'
      ]
    };

    const drawGrid = (pattern, left, top, size = 14, core = '#ccfbff', glow = '#27d0ff') => {
      ctx.fillStyle = '#7be8ff';
      ctx.shadowColor = glow;
      ctx.shadowBlur = 14;
      pattern.forEach((row, y) => [...row].forEach((v, x) => {
        if (v === '1') ctx.fillRect(left + x * size, top + y * size, size - 2.2, size - 2.2);
      }));
      ctx.shadowBlur = 0;
      ctx.fillStyle = core;
      pattern.forEach((row, y) => [...row].forEach((v, x) => {
        if (v === '1') ctx.fillRect(left + x * size + 1.4, top + y * size + 1.4, size - 5, size - 5);
      }));
    };

    if (activeMood === 'shakeOff') {
      drawGrid(patterns.squint, 152, 152, 14);
      drawGrid(patterns.squintR, 490, 152, 14);
    } else if (activeMood === 'curious') {
      drawGrid(patterns.idle, 148, 144, 14.5, '#d8fcff', '#27d0ff');
      drawGrid(patterns.curiousSm, 500, 158, 14, '#ffe9b8', '#ffba52');
    } else if (activeMood === 'proud') {
      drawGrid(patterns.happy, 150, 148, 14, '#d6fcff', '#35e8ff');
      drawGrid(patterns.squintR, 492, 152, 14, '#ffe8a8', '#ffba52');
    } else if (activeMood === 'howl') {
      drawGrid(patterns.happy, 150, 144, 14, '#d6fcff', '#35e8ff');
      drawGrid(patterns.happy, 492, 144, 14, '#d6fcff', '#35e8ff');
    } else {
      const eyes = patterns[activeMood] || patterns.idle;
      const isLove = activeMood === 'love';
      const isStar = activeMood === 'starry';
      const isMusic = activeMood === 'music';
      const core = isLove ? '#ffdff0' : isStar ? '#fff0ba' : isMusic ? '#e5d8ff' : '#ccfbff';
      const glow = isLove ? '#ff6fb5' : isStar ? '#ffb838' : isMusic ? '#a272ff' : '#27d0ff';
      drawGrid(eyes, 150, 148, 14, core, glow);
      drawGrid(eyes, 492, 148, 14, core, glow);
    }

    // Cute pixel nose, expressive mouth ('o' when howling/singing, 'w' otherwise), and cheek blushes
    drawGrid(['01110', '11111', '00100'], 356, 296, 11);
    if (activeMood === 'howl' || activeMood === 'music') {
      drawGrid(['01110', '11011', '10001', '11011', '01110'], 356, 330, 11, '#ffe6b0', '#ffaa44');
    } else {
      drawGrid(['10000100001', '11000100011', '01101101110', '00111011100'], 323, 330, 11);
    }
    drawGrid(['01110', '11111', '11111', '01110'], 134, 318, 11, '#aeefff', '#37c8ff');
    drawGrid(['01110', '11111', '11111', '01110'], 579, 318, 11, '#aeefff', '#37c8ff');
    this.faceTexture.needsUpdate = true;
  }

  segment(mesh, a, b) {
    mesh.position.copy(a).add(b).multiplyScalar(.5);
    _segDir.subVectors(b, a).normalize();
    mesh.quaternion.setFromUnitVectors(Y, _segDir);
  }

  resetMotion(resetPose = false) {
    this.walkBlend = 0;
    this.turnLean = 0;
    for (const leg of this.legs) {
      leg.planted = null;
      leg.swingStart = null;
    }
    if (resetPose) {
      for (const key of [
        'gaitSpeed', 'sleepBlend', 'happyBlend', 'pickupBlend', 'sniffBlend', 'watchBlend',
        'danceBlend', 'crouchBlend', 'landBlend', 'jumpBlend', 'stretchBlend', 'shakeBlend',
        'wishBlend', 'pushDoorBlend', 'fallBlend', 'slopePitch', 'gazeYaw', 'gazePitch',
        'sitBlend', 'sipBlend', 'typeBlend', 'peekBlend', 'warmBlend', 'bowBlend', 'splashJumpBlend',
        'spinBlend', 'rollBlend', 'playBowBlend', 'begBlend', 'scratchBlend', 'howlBlend',
        'readBlend', 'strumBlend', 'idleSitBlend', 'idleTiltBlend', 'idleSniffBlend'
      ]) {
        this[key] = 0;
      }
      this._lastAction = '';
      this._actionAge = 0;
      this._idleAge = 0;
      this.previousPosition = null;
    }
  }

  animate(time, speed, action, elapsed, reduced, groundHeight = () => 0, turnSpeed = 0, climbRate = 0, jumpProgress = 0, gaze = null) {
    if (this.previousPosition && this.previousPosition.distanceTo(this.root.position) > .7) this.resetMotion();
    if (!this.previousPosition) this.previousPosition = this.root.position.clone();
    else this.previousPosition.copy(this.root.position);

    if (action !== this._lastAction) {
      this._lastAction = action;
      this._actionAge = 0;
    } else {
      this._actionAge = (this._actionAge || 0) + elapsed;
    }
    const actAge = this._actionAge;

    const sleeping = action === 'sleep';
    const sitting = ['sitSip', 'sipTea', 'studyRead', 'readBook', 'strumGuqin', 'pawSwipe', 'sitSniff', 'admire', 'wish', 'howl'].includes(action);
    const happy = ['pet', 'celebrate', 'dance', 'grooveDance', 'paw', 'pawSwipe', 'pawSplash', 'shake', 'wish', 'pushDoor', 'sitSip', 'sipTea', 'bowGreet', 'splashJump', 'typeCode', 'spin', 'rollover', 'playBow', 'begSit', 'howl', 'strumGuqin'].includes(action);
    const shakingOff = action === 'shakeOff';
    const falling = action === 'fall';
    const linMotion = reduced ? 0 : Math.max(0, speed) / PET_SCALE;
    const turnMotion = reduced ? 0 : Math.abs(turnSpeed) * .68;
    const rawMotion = Math.max(linMotion, turnMotion);
    // Smooth gait speed damping so key taps & stops flow organically without cadence snaps
    this.gaitSpeed = damp(this.gaitSpeed || 0, rawMotion, rawMotion > (this.gaitSpeed || 0) ? 14 : 9, elapsed);
    const motion = this.gaitSpeed;

    // Organic idle micro-choreography (head tilt -> sniff -> cozy sit -> alert) so idle never looks frozen or repetitive
    const isCalmIdle = action === 'idle' && !reduced && motion < .05;
    if (isCalmIdle) {
      this._idleAge = (this._idleAge || 0) + elapsed;
    } else {
      this._idleAge = 0;
    }
    const idleCycle = (this._idleAge || 0) % 18;
    const idleCycleIdx = Math.floor((this._idleAge || 0) / 18);
    const idleTiltTarget = isCalmIdle && idleCycle >= 3.8 && idleCycle < 7.2 ? (idleCycleIdx % 2 === 0 ? 1 : -1) : 0;
    const idleSniffTarget = isCalmIdle && idleCycle >= 7.6 && idleCycle < 10.2 ? 1 : 0;
    const idleSitTarget = isCalmIdle && idleCycle >= 10.6 && idleCycle < 16.0 ? 1 : 0;
    this.idleTiltBlend = damp(this.idleTiltBlend || 0, idleTiltTarget, 3.6, elapsed);
    this.idleSniffBlend = damp(this.idleSniffBlend || 0, idleSniffTarget, 3.8, elapsed);
    this.idleSitBlend = damp(this.idleSitBlend || 0, idleSitTarget, 2.8, elapsed);

    // Engage walk cycle immediately on any movement or turning (zero gliding/skating!)
    const walkTarget = falling ? 0 : smoothstep(motion, .012, .22);
    this.walkBlend = damp(this.walkBlend || 0, walkTarget, walkTarget > (this.walkBlend || 0) ? 14 : 8.5, elapsed);
    this.sleepBlend = clamp((this.sleepBlend || 0) + elapsed * (sleeping ? .77 : -1.65), 0, 1);
    this.happyBlend = damp(this.happyBlend || 0, happy && !reduced ? 1 : 0, 5.2, elapsed);
    this.pickupBlend = damp(this.pickupBlend || 0, action === 'retrieve' ? 1 : 0, 6, elapsed);
    this.sniffBlend = damp(this.sniffBlend || 0, ['sniff', 'drink', 'sitSniff'].includes(action) ? 1 : 0, 4.4, elapsed);
    this.watchBlend = damp(this.watchBlend || 0, ['watch', 'admire', 'scanHolo', 'studyRead', 'readBook'].includes(action) ? 1 : 0, 4.4, elapsed);
    this.danceBlend = damp(this.danceBlend || 0, ['dance', 'grooveDance'].includes(action) && !reduced ? 1 : 0, 4.6, elapsed);
    this.crouchBlend = damp(this.crouchBlend || 0, action === 'crouch' ? 1 : 0, 14, elapsed);
    this.landBlend = damp(this.landBlend || 0, action === 'land' ? 1 : 0, 14, elapsed);
    this.jumpBlend = damp(this.jumpBlend || 0, action === 'jump' ? 1 : 0, 13, elapsed);
    this.stretchBlend = damp(this.stretchBlend || 0, action === 'stretch' ? 1 : 0, 3.2, elapsed);
    this.shakeBlend = damp(this.shakeBlend || 0, shakingOff && !reduced ? 1 : 0, 8, elapsed);
    this.wishBlend = damp(this.wishBlend || 0, action === 'wish' ? 1 : 0, 4, elapsed);
    this.pushDoorBlend = damp(this.pushDoorBlend || 0, action === 'pushDoor' ? 1 : 0, 10, elapsed);
    this.fallBlend = damp(this.fallBlend || 0, falling ? 1 : 0, 12, elapsed);
    this.sitBlend = damp(this.sitBlend || 0, sitting ? 1 : 0, 5.5, elapsed);
    this.sipBlend = damp(this.sipBlend || 0, ['sitSip', 'sipTea'].includes(action) ? 1 : 0, 5.0, elapsed);
    this.typeBlend = damp(this.typeBlend || 0, ['typeCode', 'pawSwipe', 'pawSplash'].includes(action) && !reduced ? 1 : 0, 6.5, elapsed);
    this.peekBlend = damp(this.peekBlend || 0, ['peekRim', 'scanHolo'].includes(action) ? 1 : 0, 5.5, elapsed);
    this.warmBlend = damp(this.warmBlend || 0, action === 'warmCozy' ? 1 : 0, 3.8, elapsed);
    this.bowBlend = damp(this.bowBlend || 0, action === 'bowGreet' ? 1 : 0, 6.2, elapsed);
    this.splashJumpBlend = damp(this.splashJumpBlend || 0, action === 'splashJump' && !reduced ? 1 : 0, 7.5, elapsed);

    // Rich multi-phase action blends
    this.spinBlend = damp(this.spinBlend || 0, action === 'spin' && !reduced ? 1 : 0, 7.2, elapsed);
    // Rollover progresses across 3 vivid stages: quick tuck (0..0.28s) -> full belly-up paddle (0.28..3.85s) -> spring upright (3.85..4.55s)
    const rollStage = action === 'rollover' && !reduced
      ? (actAge < .28 ? smoothstep(actAge, .02, .28) * .45
        : actAge < 3.85 ? .45 + smoothstep(actAge, .28, .68) * .55
        : 1 - smoothstep(actAge, 3.85, 4.48))
      : 0;
    this.rollBlend = damp(this.rollBlend || 0, rollStage, 10.5, elapsed);
    this.playBowBlend = damp(this.playBowBlend || 0, action === 'playBow' && !reduced ? 1 : 0, 6.5, elapsed);
    this.begBlend = damp(this.begBlend || 0, action === 'begSit' && !reduced ? 1 : 0, 5.2, elapsed);
    this.scratchBlend = damp(this.scratchBlend || 0, action === 'scratchEar' && !reduced ? 1 : 0, 5.8, elapsed);
    this.howlBlend = damp(this.howlBlend || 0, action === 'howl' && !reduced ? 1 : 0, 4.5, elapsed);
    this.readBlend = damp(this.readBlend || 0, action === 'readBook' ? 1 : 0, 5.0, elapsed);
    this.strumBlend = damp(this.strumBlend || 0, action === 'strumGuqin' && !reduced ? 1 : 0, 6.0, elapsed);

    const effSit = clamp(this.sitBlend + this.idleSitBlend * .82 + this.scratchBlend * .78, 0, 1);
    const effSniff = clamp(this.sniffBlend + this.idleSniffBlend * .75, 0, 1);
    const effBow = clamp(this.bowBlend + this.playBowBlend, 0, 1);

    const crouch = clamp(this.crouchBlend + this.landBlend * .85, 0, 1) * (1 - this.sleepBlend);
    this.turnLean = damp(this.turnLean || 0, reduced ? 0 : clamp(turnSpeed * (speed + .25) * -.032, -.095, .095), 7, elapsed);

    // Readable, joyful quadruped trot cadence (1.45..3.45 Hz) synced smoothly to speed, turning & tail-chase spin
    const spinPace = this.spinBlend * 3.1;
    const stepHz = clamp(1.45 + motion * .26 + turnMotion * .34 + Math.abs(climbRate) * .32 + spinPace * .45, 1.45, 3.85);
    if (!reduced && (motion > .012 || this.walkBlend > .025 || this.spinBlend > .1)) {
      this.phase += stepHz * Math.PI * 2 * elapsed * Math.max(this.walkBlend, this.spinBlend, .36);
    }
    const bob = (.026 * Math.max(this.walkBlend, this.spinBlend * .85) + clamp(motion * .004, 0, .014)) * Math.sin(this.phase * 2);
    this.breathPhase = (this.breathPhase || 0) + elapsed * (2.1 - (this.sleepBlend + this.warmBlend * .5) * .6);
    const breathe = reduced ? 0 : Math.sin(this.breathPhase) * (.008 + this.sleepBlend * .006);
    const fold = smoothstep(this.sleepBlend, 0, .86);
    const doze = smoothstep(this.sleepBlend, .28, 1);
    const shakeWave = this.shakeBlend * Math.sin(time * 28);
    const pushPulse = this.pushDoorBlend * (Math.sin(time * 9.5) * .5 + .5);
    const splashHop = this.splashJumpBlend * Math.pow(Math.max(0, Math.sin(time * 6.8)), 1.6);
    const playBounce = this.playBowBlend * Math.pow(Math.max(0, Math.sin(actAge * 5.2)), 2) * .11;
    const spinHop = this.spinBlend * Math.pow(Math.max(0, Math.sin(actAge * 9.2)), 1.5) * .085;
    // Multi-stage tea appreciation: sniff aroma -> dip sip -> bliss nod
    const sipDip = action === 'sipTea'
      ? this.sipBlend * (actAge < 1.1 ? .35 * smoothstep(actAge, 0, .9) : actAge < 2.6 ? .35 + .65 * Math.sin((actAge - 1.1) / 1.5 * Math.PI) : .15 * Math.sin(actAge * 5))
      : this.sipBlend * (Math.sin(time * 2.6) * .5 + .5);
    const rollAngle = this.rollBlend * 1.62 + (this.rollBlend > .55 ? Math.sin(time * 5.2) * .14 * this.rollBlend : 0);
    const pageTurnPulse = this.readBlend * Math.pow(Math.max(0, Math.sin(time * 1.55)), 6);

    // Expressive stair-climbing & slope pitch adaptation
    const frontGround = this.fallBlend > .4 || this.rollBlend > .2 ? 0 : groundHeight(0, .54);
    const rearGround = this.fallBlend > .4 || this.rollBlend > .2 ? 0 : groundHeight(0, -.69);
    const stepDelta = frontGround - rearGround;
    const climbIntensity = clamp(Math.abs(stepDelta) * .55 + Math.abs(climbRate) * .35, 0, 1) * (1 - this.fallBlend) * (1 - this.rollBlend);
    const rawSlopePitch = clamp((-stepDelta * .52 - climbRate * .14), -.34, .34) * (1 - this.sleepBlend) * (1 - this.jumpBlend) * (1 - this.fallBlend) * (1 - effSit) * (1 - this.begBlend) * (1 - this.rollBlend);
    this.slopePitch = damp(this.slopePitch || 0, rawSlopePitch, 10, elapsed);

    // Dynamic ballistic jump pitch (nose-up on takeoff -> level at apex -> nose-down preparing to land)
    const flight = action === 'jump' ? jumpProgress : 1;
    const jumpArcPitch = this.jumpBlend * (flight < .5
      ? THREE.MathUtils.lerp(-.34, .0, jumpProgress * 2)
      : THREE.MathUtils.lerp(.0, .18, (flight - .5) * 2));
    const crouchPitch = this.crouchBlend * -.14 + this.landBlend * .12;

    const stairLiftBody = climbIntensity * .055 * this.walkBlend;
    const bodyY = .842 + this.walkBlend * .05 + stairLiftBody + bob + breathe
      - fold * .407 - this.warmBlend * .145 - crouch * .135 - effSit * .09 - effBow * .12
      - this.rollBlend * .22 - this.begBlend * .04
      + this.jumpBlend * .06 + this.pushDoorBlend * .055 + this.peekBlend * .06 + splashHop * .18 + playBounce + spinHop;
    this.body.position.y = bodyY;
    this.body.rotation.z = this.walkBlend * .036 * Math.sin(this.phase) + this.turnLean
      + this.danceBlend * Math.sin(time * 5.2) * .085
      + this.typeBlend * Math.sin(time * 10.5) * .045
      + this.strumBlend * Math.sin(time * 4.2) * .04
      + this.spinBlend * -.18
      + this.scratchBlend * -.18
      + this.begBlend * Math.sin(time * 5.6) * .05
      + rollAngle
      + shakeWave * .14 + this.fallBlend * Math.sin(time * 16) * .16 - this.pushDoorBlend * .06;
    this.body.rotation.x = this.slopePitch + jumpArcPitch + crouchPitch + this.walkBlend * .022 * Math.cos(this.phase * 2)
      + this.stretchBlend * .115 - this.wishBlend * .05 - effSit * .18 - this.peekBlend * .16
      + effBow * .30 - this.begBlend * .56 - this.howlBlend * .12
      + this.warmBlend * .05 - this.pushDoorBlend * (.11 + pushPulse * .06) + this.fallBlend * .28;

    this.pendant.rotation.z = reduced ? 0 : Math.sin(time * 2.5) * .045 + this.walkBlend * Math.sin(this.phase) * .11 + shakeWave * .22 + this.fallBlend * Math.sin(time * 18) * .25;
    this.pendant.rotation.x = -.10 - this.walkBlend * .04 * Math.cos(this.phase * 2) - this.jumpBlend * .15 - this.fallBlend * .24 - effBow * .18 + this.begBlend * .34;

    // Keep head anchored cleanly to neck top during rollover, upright begging, play-bow & normal poses!
    const headBaseY = 2.01 + this.walkBlend * .05 + stairLiftBody + bob * .85 + breathe
      - fold * .407 - doze * .32 - this.stretchBlend * .12
      - this.warmBlend * .135 - this.pickupBlend * .12 - effSniff * .08 - crouch * .125 - effBow * .22
      - sipDip * .09 + effSit * .04 + this.peekBlend * .08 + this.jumpBlend * .08 + this.pushDoorBlend * .06
      + splashHop * .19 + playBounce * 1.1 + spinHop
      + this.begBlend * .26 - this.rollBlend * .92;
    const headBaseZ = .546 + doze * .475 + this.stretchBlend * .13
      + effSniff * .09 + this.pickupBlend * .05 + this.walkBlend * .03 + this.jumpBlend * .06
      + this.pushDoorBlend * .09 + this.peekBlend * .11 + effBow * .14 + sipDip * .07 - effSit * .06
      - this.begBlend * .30 - this.howlBlend * .08;
    this.head.position.x = -Math.sin(rollAngle) * .74 * this.rollBlend - this.scratchBlend * .10;
    this.head.position.y = headBaseY;
    this.head.position.z = headBaseZ;
    this.neck.rotation.x = .11 + doze * .92;
    this.neck.position.set(0, .495 - doze * .075, .42 + doze * .21);
    this.collar.rotation.x = .11 + doze * .63;
    this.collar.position.set(0, .478 - doze * .09, .42 + doze * .16);

    this.head.rotation.x =
      this.slopePitch * .52 +
      jumpArcPitch * .48 -
      this.crouchBlend * .18 +
      this.landBlend * .14 +
      doze * .25 +
      this.warmBlend * .14 +
      this.pickupBlend * .16 +
      this.happyBlend * Math.sin(time * 6.8) * .038 -
      .02 +
      effSniff * (.19 + (reduced ? 0 : Math.sin(time * 5.8) * .03)) +
      sipDip * .22 -
      this.watchBlend * (action === 'studyRead' || action === 'readBook' ? -.10 : .18) -
      this.wishBlend * .16 -
      this.peekBlend * .10 -
      effBow * .24 -
      this.howlBlend * (.46 + Math.sin(time * 5.2) * .06) +
      this.begBlend * .12 +
      this.scratchBlend * .16 +
      this.strumBlend * .14 -
      this.pushDoorBlend * .12 +
      this.fallBlend * .22 +
      this.stretchBlend * .10;
    this.head.rotation.z =
      this.happyBlend * Math.sin(time * 4.1) * .072 +
      (action === 'admire' || action === 'scanHolo' ? Math.sin(time * 1.9) * .16 : 0) +
      this.idleTiltBlend * .22 + doze * .105 +
      this.walkBlend * Math.sin(this.phase) * .024 +
      this.scratchBlend * .30 +
      this.strumBlend * Math.sin(time * 2.4) * .12 +
      rollAngle * .86 +
      shakeWave * .24 +
      this.pushDoorBlend * .08 +
      this.fallBlend * Math.cos(time * 15) * .14 +
      (reduced ? 0 : Math.sin(time * .75) * .022 * (1 - this.sleepBlend));
    this.head.rotation.y =
      shakeWave * .18 +
      (action === 'studyRead' ? Math.sin(time * 2.2) * .22 : 0) +
      (action === 'readBook' ? Math.sin(time * 1.7) * .28 : 0) +
      (action === 'scanHolo' ? Math.sin(time * 1.6) * .26 : 0) +
      this.spinBlend * .62 +
      this.strumBlend * Math.sin(time * 1.6) * .18 +
      clamp(turnSpeed * .085, -.22, .22) +
      (reduced ? 0 : Math.sin(time * .58) * (.095 + this.watchBlend * .12) * (1 - this.walkBlend) * (1 - this.sleepBlend) * (1 - this.pushDoorBlend) * (1 - this.spinBlend));

    // Keep the neck inside its joint limits while the eyes follow a nearby object.
    let yaw = 0, pitch = 0;
    if (gaze && !reduced) {
      const dx = gaze.x - this.root.position.x, dz = gaze.z - this.root.position.z;
      const angle = Math.atan2(dx, dz) - this.root.rotation.y;
      yaw = clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -.52, .52);
      pitch = clamp(Math.atan2(this.root.position.y + headBaseY * PET_SCALE - gaze.y, Math.hypot(dx, dz)), -.28, .32);
    }
    this.gazeYaw = damp(this.gazeYaw || 0, yaw, 9, elapsed);
    this.gazePitch = damp(this.gazePitch || 0, pitch, 8, elapsed);
    this.head.rotation.y += this.gazeYaw;
    this.head.rotation.x += this.gazePitch;

    // Expressive ears & springy dual antennas
    this.ears.forEach((ear, i) => {
      const side = i === 0 ? -1 : 1;
      const idleTiltPerk = this.idleTiltBlend * (i === 0 ? .09 : -.09);
      const scratchFold = i === 0 ? this.scratchBlend * (.28 + Math.sin(time * 15) * .09) : 0;
      ear.rotation.z = -side * .25 + this.gazeYaw * .22 + (reduced ? 0 : (
        this.happyBlend * Math.sin(time * 7.2 + i * 1.2) * .055 +
        this.walkBlend * Math.sin(this.phase * 2 + i * .7) * .032 +
        shakeWave * .16 +
        idleTiltPerk +
        scratchFold -
        side * this.sleepBlend * .06 -
        side * this.howlBlend * (.14 + Math.sin(time * 6.5 + i) * .05) -
        side * this.jumpBlend * .09 -
        side * this.fallBlend * (.22 + Math.sin(time * 22 + i) * .12) +
        side * this.landBlend * .08
      ));
      ear.rotation.x = .05 + this.watchBlend * .06 - this.sleepBlend * .05 - this.howlBlend * .18 - this.jumpBlend * .16 - this.fallBlend * .28 + this.landBlend * .12;
    });
    this.antennas.forEach((ant, i) => {
      ant.rotation.x = reduced ? 0 : -this.walkBlend * .09 - this.jumpBlend * .22 - this.fallBlend * .34 + this.landBlend * .18 + this.howlBlend * .18 + Math.sin(time * 5.2 + i) * (.025 + this.walkBlend * .055 + this.strumBlend * .04) - bob * 1.6;
      ant.rotation.z = reduced ? 0 : Math.cos(time * 4.4 + i * 1.7) * (.02 + this.happyBlend * .05 + this.begBlend * .08) + shakeWave * .28 + this.fallBlend * Math.sin(time * 24 + i) * .24;
    });

    // Subtle emissive breathing during charging or happy interactions (kept crisp without bloom halo)
    const glowBoost = action === 'charging' ? .82 + Math.sin(time * 3.6) * .18 : .52 + this.happyBlend * .14 + this.howlBlend * .22;
    this.materials.light.emissiveIntensity = glowBoost;

    this.root.updateWorldMatrix(true, false);

    // Expressive, continuous 4-paw gait IK with high stair-clearing lift, door-push paw, begging, scratching & rollover paddle
    const walkOrSpin = Math.max(this.walkBlend, this.spinBlend * .92);
    const strideAmp = (.135 + clamp(motion * .024, 0, .12)) * walkOrSpin;
    const stairLiftExtra = climbIntensity * .22 * this.walkBlend;
    const liftAmp = (.17 + clamp(motion * .014, 0, .065)) * walkOrSpin + stairLiftExtra;
    const danceBounce = this.danceBlend * (1 - this.walkBlend);
    const cosRoll = Math.cos(rollAngle), sinRoll = Math.sin(rollAngle);

    for (const leg of this.legs) {
      const isFront = leg.front === 1;
      const rawCycle = ((this.phase + leg.phase) / (Math.PI * 2)) % 1;
      const cycle = rawCycle < 0 ? rawCycle + 1 : rawCycle;
      const swingDuty = .48;
      const swing = cycle < swingDuty;
      const progress = swing ? cycle / swingDuty : (cycle - swingDuty) / (1 - swingDuty);
      const smoothProg = progress * progress * (3 - 2 * progress);

      const swingArc = swing ? Math.sin(progress * Math.PI) : 0;
      const danceStep = danceBounce * Math.max(0, Math.sin(time * 8.4 + leg.phase)) * .11;
      const lift = swingArc * liftAmp + danceStep;
      const stride = swing
        ? THREE.MathUtils.lerp(-strideAmp, strideAmp, smoothProg)
        : THREE.MathUtils.lerp(strideAmp, -strideAmp, progress);
      const turnShuffle = clamp(turnSpeed * .028, -.06, .06) * leg.front * (swing ? smoothProg - .5 : .5 - progress) * 2 * this.walkBlend;

      const wave = isFront && leg.side === -1 && ['paw', 'shake', 'pet', 'celebrate', 'dance', 'grooveDance', 'bowGreet', 'scanHolo'].includes(action)
        ? this.happyBlend * (1 - this.walkBlend)
        : 0;
      const altPaw = isFront ? this.typeBlend * Math.max(0, Math.sin(time * (action === 'typeCode' ? 11.5 : 7.2) + (leg.side > 0 ? Math.PI : 0))) : 0;
      const strumPaw = isFront ? this.strumBlend * Math.max(0, Math.sin(time * 5.6 + (leg.side > 0 ? Math.PI : 0))) : 0;
      const pagePaw = isFront && leg.side === 1 ? pageTurnPulse : 0;
      const begWave = isFront ? this.begBlend * (.5 + .5 * Math.sin(time * 7.8)) : 0;
      const scratchLift = !isFront && leg.side === -1 ? this.scratchBlend : 0;
      const peekReach = isFront && leg.side === 1 ? this.peekBlend * (.5 + .5 * Math.sin(time * 3.4)) : 0;
      const doorPush = isFront && leg.side === -1 ? this.pushDoorBlend : 0;
      const fallPaddleY = this.fallBlend * (.14 + Math.sin(time * 18 + leg.phase) * .09);
      const fallPaddleZ = this.fallBlend * Math.cos(time * 18 + leg.phase) * .16;
      const fallSplayX = this.fallBlend * leg.side * .09;

      // Expressive jump tuck/reach: front paws reach ahead at launch & landing, rear legs push back then tuck
      const jumpReachZ = this.jumpBlend * (isFront
        ? .22 * (1 - smoothstep(flight, .58, 1))
        : -.22 * (1 - smoothstep(flight, .22, .91)));
      const jumpLiftY = this.jumpBlend * (isFront
        ? .25 * Math.sin(Math.PI * Math.min(1, flight / .93))
        : .26 * Math.sin(flight * Math.PI) + .075);

      // Seated tuck, begging haunch support & play-bow reach
      const sitZ = effSit * (isFront ? -.04 : .22) + this.begBlend * (isFront ? -.14 : .34);
      const bowZ = effBow * (isFront ? .22 : -.05);
      const baseZ = leg.z + (isFront ? .038 + this.stretchBlend * .22 + fold * .53 : -.015 - this.stretchBlend * .055 + fold * .07) + sitZ + bowZ;
      const baseHipY = (isFront ? .99 : .89) +
        this.walkBlend * (isFront ? .035 : .062) +
        stairLiftBody +
        bob -
        fold * (isFront ? .46 : .41) -
        this.warmBlend * .125 -
        effSit * (isFront ? -.04 : .16) -
        effBow * (isFront ? .16 : -.06) +
        this.begBlend * (isFront ? .24 : -.18) -
        this.rollBlend * .22 -
        crouch * .12 +
        this.jumpBlend * (isFront ? .04 : -.02) +
        this.pushDoorBlend * (isFront ? .06 : -.01) +
        this.peekBlend * (isFront ? .08 : -.02) +
        splashHop * .18 + playBounce * (isFront ? .4 : 1.1) + spinHop -
        this.stretchBlend * (isFront ? .06 : -.015);
      const baseHipZ = leg.z + this.begBlend * (isFront ? -.16 : .06);

      if (this.rollBlend > .02) {
        // Rotate hips smoothly with rolling torso so limbs stay anatomically seated
        const relY = baseHipY - bodyY;
        const rHipX = leg.x * cosRoll - relY * sinRoll;
        const rHipY = bodyY + leg.x * sinRoll + relY * cosRoll;
        _hip.set(rHipX, rHipY, baseHipZ);
        // Paws point playfully outward/upward along the rolled-body ventral axis & paddle in the air!
        const paddle = Math.sin(time * 9.5 + leg.phase * 1.4);
        const reach = .46 + paddle * .08 * this.rollBlend;
        const rollFootX = rHipX + sinRoll * reach + leg.side * .05;
        const rollFootY = Math.max(.14, rHipY - cosRoll * reach + .18 * this.rollBlend + Math.cos(time * 9.5 + leg.phase) * .06);
        const rollFootZ = baseZ + paddle * .10 * this.rollBlend;
        const normalFootX = leg.x + turnShuffle;
        const normalFootY = .136 + lift;
        _foot.set(
          THREE.MathUtils.lerp(normalFootX, rollFootX, this.rollBlend),
          THREE.MathUtils.lerp(normalFootY, rollFootY, this.rollBlend),
          THREE.MathUtils.lerp(baseZ + stride, rollFootZ, this.rollBlend)
        );
      } else {
        _hip.set(leg.x, baseHipY, baseHipZ);
        _foot.set(
          leg.x + turnShuffle - wave * .09 - doorPush * .06 + fallSplayX
            + altPaw * leg.side * -.04 + strumPaw * leg.side * -.05
            - pagePaw * .16 - this.begBlend * (isFront ? leg.side * .12 : 0)
            - scratchLift * .10,
          .136 + lift + jumpLiftY + fallPaddleY + splashHop * .20 + spinHop
            + wave * (.25 + Math.sin(time * 8) * .03)
            + altPaw * (action === 'pawSwipe' ? .30 : .22)
            + strumPaw * .24
            + pagePaw * .28
            + (isFront ? this.begBlend * (.96 + begWave * .26) : 0)
            + scratchLift * (.54 + Math.sin(time * 15) * .09)
            + peekReach * .22
            + doorPush * (.27 + pushPulse * .07),
          baseZ + stride + jumpReachZ + fallPaddleZ
            + wave * .13 + altPaw * .18 + strumPaw * .20 + pagePaw * .22
            + (isFront ? this.begBlend * (.56 + begWave * .12) : 0)
            + scratchLift * (.56 + Math.cos(time * 15) * .06)
            + peekReach * .16 + doorPush * (.22 + pushPulse * .09)
        );
        if (this.fallBlend < .5) _foot.y += groundHeight(_foot.x, _foot.z);
      }

      // Silky settle smoothing when easing out of tricks/walk into idle (zero snap!)
      if (this.walkBlend < .12 && this.jumpBlend < .05 && this.fallBlend < .05 && this.rollBlend < .05 && this.scratchBlend < .05 && this.begBlend < .05 && elapsed > 0 && leg.foot.position.lengthSq() > 0) {
        _foot.lerpVectors(leg.foot.position, _foot, 1 - Math.exp(-elapsed * 20));
      }

      if (this.rollBlend < .05 && scratchLift < .05 && this.begBlend < .05) {
        _foot.x = clamp(_foot.x, leg.x - .24, leg.x + .24);
        _foot.z = clamp(_foot.z, baseZ - .34, baseZ + .40);
      }
      const footPitch = -wave * .58 - altPaw * .52 - strumPaw * .46 - pagePaw * .55
        - (isFront ? this.begBlend * (.68 + begWave * .22) : 0)
        - scratchLift * .72
        - peekReach * .42 - doorPush * (.52 + pushPulse * .12)
        + swingArc * .28 * walkOrSpin + this.jumpBlend * (isFront ? -.28 : .32)
        + this.fallBlend * Math.sin(time * 18 + leg.phase) * .35;
      // Keep sole strictly >= support plane when grounded
      if (this.fallBlend < .5 && this.rollBlend < .1) {
        _foot.y = Math.max(_foot.y, .136 + groundHeight(_foot.x, _foot.z) + Math.max(0, -footPitch) * .20);
      }

      _delta.subVectors(_foot, _hip);
      const lengthA = isFront ? .45 : .418;
      const lengthB = isFront ? .413 : .378;
      const distance = clamp(_delta.length(), .08, lengthA + lengthB - .002);
      _dir.copy(_delta).normalize();
      const along = (lengthA * lengthA - lengthB * lengthB + distance * distance) / (2 * distance);
      const bendHeight = Math.sqrt(Math.max(0, lengthA * lengthA - along * along));
      _bend.set(0, _dir.z, -_dir.y);
      if (_bend.lengthSq() < 1e-6) _bend.set(0, 0, isFront ? 1 : -1);
      else _bend.normalize().multiplyScalar(isFront ? -1 : 1);

      _knee.copy(_hip).addScaledVector(_dir, along).addScaledVector(_bend, bendHeight);
      // Leave room for the curved shin casing when the elbows fold flat.
      if (fold > 0) _knee.y = Math.max(.237, _knee.y);
      leg.hip.position.copy(_hip);
      leg.knee.position.copy(_knee);
      leg.foot.position.copy(_foot);
      leg.foot.rotation.x = footPitch;
      leg.foot.rotation.z = rollAngle * .85;
      // Align +Y upward (from lower joint to upper joint) so topR & shoulder badges sit at top
      this.segment(leg.upper, _knee, _hip);
      this.segment(leg.lower, _foot, _knee);
    }

    this.tailPhase += reduced ? 0 : elapsed * (2.5 + walkOrSpin * 2.4 + this.happyBlend * 4.4 + this.playBowBlend * 4.6 + this.spinBlend * 5.2 + this.shakeBlend * 8 + this.fallBlend * 10);
    this.tail.forEach((pivot, i) => {
      const rest = clamp(fold + this.warmBlend * .45, 0, 1);
      const curl = i === 0 ? .67 : .142 + .113 * smoothstep(i, 1, 7);
      pivot.rotation.x = THREE.MathUtils.lerp(curl, i === 0 ? -.12 : -.018, rest)
        + this.begBlend * (i === 0 ? .53 : .024) - effBow * .033
        + (reduced ? 0 : Math.sin(this.tailPhase - i * .31) * .021 * (1 - rest));
      pivot.rotation.y = (i === 0 ? -.18 : -.016) - rest * (i === 0 ? 1.05 : .23) + (reduced ? 0 : (
        Math.sin(this.tailPhase - i * .33) * (.083 + this.happyBlend * .073 + this.playBowBlend * .07 + this.spinBlend * .09 + this.shakeBlend * .11 + this.fallBlend * .08) * (1 - this.sleepBlend * .92)
      ));
    });

    const faceMood =
      this.sleepBlend > .65 || this.warmBlend > .72 ? 'sleep' :
      shakingOff || falling ? 'shakeOff' :
      action === 'howl' ? 'howl' :
      action === 'strumGuqin' || action === 'grooveDance' ? 'music' :
      action === 'wish' || action === 'pet' || action === 'sitSip' || action === 'sipTea' || action === 'rollover' ? 'love' :
      action === 'begSit' || action === 'playBow' || action === 'celebrate' ? 'starry' :
      action === 'readBook' || action === 'studyRead' || action === 'watch' || Math.abs(this.idleTiltBlend) > .45 ? 'curious' :
      action === 'spin' || action === 'scratchEar' ? 'proud' :
      happy || action === 'charging' ? 'happy' :
      action === 'chase' || action === 'scanHolo' ? 'chase' :
      'idle';
    const blink = (faceMood === 'idle' || faceMood === 'curious') && this.sleepBlend < .2 && (time % 4.6 > 4.44);
    this.drawFace(faceMood, blink);
  }

  dispose() {
    this.geometries.forEach(g => g.dispose());
    this.geometries.clear();
    Object.values(this.materials).forEach(m => m.dispose());
    this.faceTexture?.dispose();
  }
}
