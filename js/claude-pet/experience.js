import * as THREE from '../lib/pet/three.module.js';
import * as CANNON from '../lib/pet/cannon-es.js';
import { OrbitControls } from '../lib/pet/OrbitControls.js';
import { RoomEnvironment } from '../lib/pet/RoomEnvironment.js';
import { RobotCat, PET_SCALE } from './model.js';
import { buildCourtyardWorld, groundYAt } from './courtyard-world.js';
import { CourtyardPipeline } from './courtyard-pipeline.js';
import { RoomNavigation, PET_RADIUS, COURTYARD_BOUNDS } from './navigation.js';
import { icons } from '../lib/pet/icons.js';
import { RoomPlay } from './play.js';
import { RoomCamera } from './camera.js';

const clamp = THREE.MathUtils.clamp;
const BALL_RADIUS = .135;
const AUTO_IDLE_DELAY = 30; // Wait 30s with no user control before autonomous roaming resumes

const STATE_NAMES = {
  idle: '听雨发呆中',
  wander: '庭院漫步中',
  manual: '键盘漫步中',
  chase: '雨中追球去',
  retrieve: '叼起发光球',
  return: '叼着球跑回来啦',
  'drop-ball': '轻轻放下发光球',
  pet: '开心地蹭蹭你',
  celebrate: '摇尾巴庆祝中',
  dock: '前往灵枢充能座',
  charging: '正厅灵枢充能中',
  sleep: '正厅软榻好梦中',
  visit: '穿梭听雨轩',
  interact: '享受庭院时光',
  treasure: '庭院寻星中',
  door: '小狗正在开关门',
  fall: '哎呀掉出庭院啦',
  'hop-bed': '轻盈跃上软榻',
  'leave-bed': '伸个懒腰再出发',
  'hop-perch': '轻盈跃上坐垫',
  'leave-perch': '轻轻跳下来啦'
};

const EXTRA_ICONS = {
  stars: {
    width: 24, height: 24,
    path: 'M10 2l2.3 6.5L19 11l-6.7 2.5L10 20l-2.3-6.5L1 11l6.7-2.5L10 2zM20 1l.9 2.6L23.5 4.5l-2.6.9L20 8l-.9-2.6-2.6-.9 2.6-.9L20 1zM20 15l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1 1-2.5z'
  },
  rain: {
    width: 24, height: 24,
    path: 'M6 15a4 4 0 0 1-.4-7.98A5.5 5.5 0 0 1 16.4 6a4 4 0 0 1 1.6 7.67V15H6zm2.5 2.2l-1.3 3.4a.9.9 0 1 0 1.68.64l1.3-3.4a.9.9 0 1 0-1.68-.64zm4.5 0l-1.3 3.4a.9.9 0 1 0 1.68.64l1.3-3.4a.9.9 0 1 0-1.68-.64zm4.5 0l-1.3 3.4a.9.9 0 1 0 1.68.64l1.3-3.4a.9.9 0 1 0-1.68-.64z'
  },
  follow: {
    width: 24, height: 24,
    path: 'M12 13.4c-2.5 0-4.6 2-4.6 4.1 0 1.5 1.2 2.5 2.7 2.5.8 0 1.3-.3 1.9-.3s1.1.3 1.9.3c1.5 0 2.7-1 2.7-2.5 0-2.1-2.1-4.1-4.6-4.1zM7 10.5c1.1 0 2-1.1 2-2.4S8.1 5.7 7 5.7 5 6.8 5 8.1s.9 2.4 2 2.4zm10 0c1.1 0 2-1.1 2-2.4s-.9-2.4-2-2.4-2 1.1-2 2.4.9 2.4 2 2.4zM10.2 8.2c1 0 1.8-1 1.8-2.2s-.8-2.2-1.8-2.2-1.8 1-1.8 2.2.8 2.2 1.8 2.2zm3.6 0c1 0 1.8-1 1.8-2.2s-.8-2.2-1.8-2.2-1.8 1-1.8 2.2.8 2.2 1.8 2.2z'
  }
};

const icon = name => {
  const entry = EXTRA_ICONS[name] || icons[name];
  return `<svg viewBox="0 0 ${entry.width} ${entry.height}" aria-hidden="true" focusable="false"><path d="${entry.path}"></path></svg>`;
};

const button = (action, label, symbol, pressed) =>
  `<button class="cl-pet-icon" type="button" data-action="${action}" aria-label="${label}" data-tip="${label}"${pressed === undefined ? '' : ` aria-pressed="${pressed}"`}>${icon(symbol)}</button>`;

export class PetExperience {
  constructor() {
    this.reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
    this.reduced = this.reducedQuery.matches;
    this.mobile = matchMedia('(max-width: 600px)').matches;
    this.lowPower = false;
    this.room = false;
    this.visible = false;
    this.running = false;
    this.paused = false;
    this.followPet = true;
    this.skyView = false;
    this.night = true; // true = 雨夜听雨, false = 霁夜星灯
    this.time = 0;
    this.lastControlTime = 0;
    this.userControlled = false;
    this.state = 'idle';
    this.stateUntil = AUTO_IDLE_DELAY;
    this.target = new THREE.Vector3(-1.75, 0, .5);
    this.moveVelocity = new THREE.Vector3();
    this.turnSpeed = 0;
    this.climbRate = 0;
    this.keys = new Set();
    this.joyVec = { x: 0, y: 0 };
    this._camFwd = new THREE.Vector3();
    this._camRight = new THREE.Vector3();
    this._keyDir = new THREE.Vector3();
    this._wasdActive = false;
    this.returnPoint = new THREE.Vector3(-1.75, 0, .5);
    this.stats = { energy: 86, affection: 12, catches: 0 };
    try {
      const saved = JSON.parse(localStorage.getItem('cl-pet-v1'));
      if (saved) {
        for (const key of Object.keys(this.stats)) {
          if (Number.isFinite(saved[key])) this.stats[key] = clamp(saved[key], 0, key === 'catches' ? 99999 : 100);
        }
      }
    } catch (_) { /* Storage can be disabled in private browsing. */ }

    this.host = document.createElement('section');
    this.host.id = 'cl-pet';
    this.host.hidden = true;
    this.host.setAttribute('aria-label', '听雨轩 · 烟雨古巷茶轩');

    this.renderer = new THREE.WebGLRenderer({ alpha: false, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.mobile ? 1.5 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // CourtyardPipeline's composite shader performs ACES Filmic tone mapping + gamma cleanly.
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setClearColor(0x05070f, 1);

    const canvas = this.renderer.domElement;
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'button');
    canvas.setAttribute('aria-label', '进入听雨轩雨夜庭院');
    this.host.append(canvas);

    this.hud = document.createElement('div');
    this.hud.className = 'cl-pet-hud';
    this.hud.hidden = true;
    this.hud.innerHTML = `<div class="cl-pet-heading"><p>TINGYU PAVILION · 烟雨古巷茶轩</p><h2>听雨轩</h2><div class="cl-pet-state">听雨发呆中</div></div>
      <div class="cl-pet-toptools">${button('follow', '锁定跟随小狗（拖动仍跟随）', 'follow', true)}${button('light', '切换晴雨（当前：雨夜听雨）', 'rain', true)}${button('sky', '俯瞰庭院全景', 'stars', false)}${button('orbit', '环绕欣赏', 'rotate', false)}${button('camera', '镜头复位', 'crosshairs')}${button('close', '回到博客', 'xmark')}</div>
      <div class="cl-pet-bottom"><div class="cl-pet-toast" role="status" aria-live="polite"></div>
      <div class="cl-pet-meters"><label class="cl-pet-meter">电量 <meter data-meter="energy" min="0" max="100" value="86"></meter></label><label class="cl-pet-meter">亲密 <meter data-meter="affection" min="0" max="100" value="12"></meter></label><span class="cl-pet-score">接球 0</span></div>
      <div class="cl-pet-actions">${button('explore', '庭院漫游手册', 'stars')}${button('pet', '摸摸小狗', 'hand')}${button('ball', '抛球接球', 'baseball')}${button('charge', '正厅充能', 'bolt')}${button('sleep', '软榻小憩', 'bed', false)}${button('pause', '暂停自主漫步', 'pause', this.paused)}</div><p class="cl-pet-hint">${this.mobile ? '摇杆或点地面移动 · 双指缩放 · 点景物、书架与门互动' : 'WASD 移动 · E 键互动 · 拖动环顾 · 点击景物、藏书、友链与木门'}</p></div>
      <div class="cl-pet-joy" aria-label="虚拟方向摇杆"><div class="cl-pet-joy-knob"></div></div>`;
    this.hud.querySelector('[data-action="explore"]').setAttribute('aria-controls', 'cl-pet-explore');
    this.hud.querySelector('[data-action="explore"]').setAttribute('aria-expanded', 'false');
    this.host.append(this.hud);
    document.body.append(this.host);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(46, 1, .08, 160);
    this.camera.layers.enableAll();

    this.controls = new OrbitControls(this.camera.clone(), canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = .075;
    this.controls.enablePan = false;
    this.controls.minDistance = .82;
    this.controls.maxDistance = 38;
    this.controls.minPolarAngle = .22;
    this.controls.maxPolarAngle = Math.PI / 2 - .03;
    this.controls.autoRotateSpeed = .42;
    this.controls.enabled = false;

    // Subtle crisp PMREM environment so the puppy's ceramic shell & visor gleam cleanly at night
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = new RoomEnvironment();
    this.environment = pmrem.fromScene(env, .04);
    this.scene.environment = this.environment.texture;
    this.scene.environmentIntensity = .24;
    env.dispose();
    pmrem.dispose();

    // Build upgraded 3D Robot Puppy (layer 0 -> shadows, outlines & wet-ground reflections!)
    this.cat = new RobotCat();
    this.cat.root.position.set(-1.75, 0, .5);
    this.scene.add(this.cat.root);

    // Build Rainy Cyberpunk Chinese Courtyard World ("听雨轩")
    this.stage = new THREE.Group();
    this.stage.name = 'courtyard-stage';
    this.scene.add(this.stage);
    this.createStage();

    this.play = new RoomPlay(this);
    this.cameraDirector = new RoomCamera(this);
    this.createPhysics();

    // Crisp multi-pass Courtyard Pipeline (Planar ground reflection + Bloom + Ink Outlines + ACES)
    this.pipeline = new CourtyardPipeline(this.renderer, this.scene, this.camera, {
      hideInReflection: this.world.reflHide,
      lowPower: this.lowPower,
      mobile: this.mobile
    });

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.setLight(true);
    this.bind();
    this.resetCamera(true);
    this.updateHUD();
  }

  createStage() {
    this.world = buildCourtyardWorld(this.renderer, this.stage, {
      lowPower: this.lowPower,
      reducedMotion: this.reduced
    });
    const doorAnchors = [
      [7.0, -13.0], [7.0, -14.2], [7.0, -11.6]
    ];
    for (const d of Object.values(this.world.doors || {})) {
      if (!d) continue;
      if (d.center) doorAnchors.push([d.center.x, d.center.z]);
      if (d.approachOut) doorAnchors.push([d.approachOut.x, d.approachOut.z]);
      if (d.approachIn) doorAnchors.push([d.approachIn.x, d.approachIn.z]);
    }
    this.navigation = new RoomNavigation(
      this.world.obstacles,
      this.world.groundYAt,
      () => {
        const blocks = [];
        if (this.world?.doors) {
          for (const d of Object.values(this.world.doors)) {
            if (d?.getDynamicShapes) d.getDynamicShapes(blocks);
          }
        }
        return blocks;
      },
      this.world.circles || [],
      doorAnchors
    );
    this.dock = this.world.activities.dockPos.clone();
    this.dockApproach = this.navigation.nearest(this.world.activities.dockApproach);
    this.dockRing = this.world.activities.dockRing;

    // High-visibility luminous cyber fetch ball + glowing halo + ground landing beacon ring
    this.ball = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 24, 18),
      new THREE.MeshPhysicalMaterial({
        color: 0xffb35c,
        emissive: 0xff8424,
        emissiveIntensity: 1.05,
        roughness: .28,
        metalness: .18,
        clearcoat: .75
      })
    );
    this.ball.castShadow = true;
    this.ball.receiveShadow = true;
    this.ball.visible = false;
    const stripe = new THREE.Mesh(
      new THREE.TorusGeometry(BALL_RADIUS + .004, .016, 8, 36),
      new THREE.MeshBasicMaterial({ color: 0x55f4ff, toneMapped: false })
    );
    stripe.layers.set(1);
    this.ball.add(stripe);
    const ballHalo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.world.T.glow,
      color: 0x62f2ff,
      transparent: true,
      opacity: .72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }));
    ballHalo.scale.setScalar(.72);
    ballHalo.layers.set(1);
    this.ball.add(ballHalo);
    this.stage.add(this.ball);

    this.ballBeacon = new THREE.Mesh(
      new THREE.RingGeometry(.20, .27, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffcf70,
        transparent: true,
        opacity: .82,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      })
    );
    this.ballBeacon.rotation.x = -Math.PI / 2;
    this.ballBeacon.layers.set(1);
    this.ballBeacon.visible = false;
    this.stage.add(this.ballBeacon);

    // Subtle ground contact ring under puppy
    const contactCanvas = document.createElement('canvas');
    contactCanvas.width = contactCanvas.height = 64;
    const cg = contactCanvas.getContext('2d');
    const grad = cg.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(5, 8, 18, 0.55)');
    grad.addColorStop(.65, 'rgba(5, 8, 18, 0.22)');
    grad.addColorStop(1, 'rgba(5, 8, 18, 0)');
    cg.fillStyle = grad;
    cg.fillRect(0, 0, 64, 64);
    const contactTex = new THREE.CanvasTexture(contactCanvas);
    this.contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(.95, 1.15),
      new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false })
    );
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.layers.set(1);
    this.stage.add(this.contactShadow);

    // Cyan jade destination marker ring on ground
    this.marker = new THREE.Mesh(
      new THREE.RingGeometry(.16, .21, 32),
      new THREE.MeshBasicMaterial({
        color: 0x35e8ff,
        transparent: true,
        opacity: .8,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      })
    );
    this.marker.rotation.x = -Math.PI / 2;
    this.marker.layers.set(1);
    this.marker.visible = false;
    this.stage.add(this.marker);
  }

  createPhysics() {
    this.physics = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0), allowSleep: true });
    this.physics.solver.iterations = 16;
    const rubber = new CANNON.Material('rubber');
    const ground = new CANNON.Material('ground');
    this.physics.addContactMaterial(new CANNON.ContactMaterial(rubber, ground, { friction: .42, restitution: .58 }));

    const plane = new CANNON.Body({ mass: 0, material: ground, shape: new CANNON.Plane() });
    plane.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.physics.addBody(plane);

    // Build matching static obstacle solids from courtyard obstacles + outer courtyard bounds
    this.ballSolids = [];
    const addBoxSolid = (minX, maxX, minY, maxY, minZ, maxZ) => {
      const box = new THREE.Box3(new THREE.Vector3(minX, minY, minZ), new THREE.Vector3(maxX, maxY, maxZ));
      this.ballSolids.push(box);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const body = new CANNON.Body({
        mass: 0,
        material: ground,
        shape: new CANNON.Box(new CANNON.Vec3(size.x / 2, size.y / 2, size.z / 2))
      });
      body.position.set(center.x, center.y, center.z);
      this.physics.addBody(body);
    };
    for (const [x0, x1, z0, z1] of this.world.obstacles) {
      addBoxSolid(x0, x1, 0, 2.8, z0, z1);
    }
    for (const c of this.world.circles || []) {
      addBoxSolid(c.x - c.r, c.x + c.r, 0, 2.8, c.z - c.r, c.z + c.r);
    }
    // Outer perimeter containment so ball never flies off the diorama plinth
    addBoxSolid(COURTYARD_BOUNDS.minX - 1, COURTYARD_BOUNDS.minX, 0, 4, COURTYARD_BOUNDS.minZ - 1, COURTYARD_BOUNDS.maxZ + 1);
    addBoxSolid(COURTYARD_BOUNDS.maxX, COURTYARD_BOUNDS.maxX + 1, 0, 4, COURTYARD_BOUNDS.minZ - 1, COURTYARD_BOUNDS.maxZ + 1);
    addBoxSolid(COURTYARD_BOUNDS.minX - 1, COURTYARD_BOUNDS.maxX + 1, 0, 4, COURTYARD_BOUNDS.minZ - 1, COURTYARD_BOUNDS.minZ);
    addBoxSolid(COURTYARD_BOUNDS.minX - 1, COURTYARD_BOUNDS.maxX + 1, 0, 4, COURTYARD_BOUNDS.maxZ, COURTYARD_BOUNDS.maxZ + 1);

    this.ballBody = new CANNON.Body({
      mass: .24,
      material: rubber,
      shape: new CANNON.Sphere(BALL_RADIUS),
      linearDamping: .42,
      angularDamping: .4
    });
    this.ballBody.position.set(0, -10, 0);
    this.physics.addBody(this.ballBody);

    this.robotBody = new CANNON.Body({ type: CANNON.Body.KINEMATIC, material: ground });
    this.robotBody.addShape(new CANNON.Box(new CANNON.Vec3(.68 * PET_SCALE, .55 * PET_SCALE, 1.05 * PET_SCALE)), new CANNON.Vec3(0, .82 * PET_SCALE, 0));
    this.robotBody.position.set(-1.75, 0, .5);
    this.physics.addBody(this.robotBody);

    const ballPoint = new THREE.Vector3(), nearest = new THREE.Vector3(), normal = new THREE.Vector3();
    this.physics.addEventListener('postStep', () => {
      const body = this.ballBody;
      if (!body.collisionResponse || body.position.y < -1 || body.sleepState === CANNON.Body.SLEEPING) return;
      const floorY = groundYAt(body.position.x, body.position.z);
      if (body.position.y < floorY + BALL_RADIUS) {
        body.position.y = floorY + BALL_RADIUS;
        if (body.velocity.y < -.55) {
          this.world.spawnFootSplash(body.position.x, body.position.z, Math.min(1.2, Math.abs(body.velocity.y) * .35), this.time);
          body.velocity.y *= -.52;
        } else if (body.velocity.y < 0) {
          body.velocity.y = 0;
        }
      }
      const activeSolids = this.ballSolids.slice();
      if (this.world?.doors) {
        for (const d of Object.values(this.world.doors)) {
          if (!d?.getDynamicShapes) continue;
          const shapes = d.getDynamicShapes([]);
          for (const sh of shapes) {
            if (sh.type === 'box') {
              activeSolids.push(new THREE.Box3(new THREE.Vector3(sh.minX, 0, sh.minZ), new THREE.Vector3(sh.maxX, 2.8, sh.maxZ)));
            } else if (sh.type === 'segment') {
              const r = sh.r || .06;
              activeSolids.push(new THREE.Box3(
                new THREE.Vector3(Math.min(sh.x0, sh.x1) - r, 0, Math.min(sh.z0, sh.z1) - r),
                new THREE.Vector3(Math.max(sh.x0, sh.x1) + r, 2.8, Math.max(sh.z0, sh.z1) + r)
              ));
            }
          }
        }
      }
      for (let pass = 0; pass < 2; pass++) {
        for (const box of activeSolids) {
          ballPoint.copy(body.position);
          box.clampPoint(ballPoint, nearest);
          normal.subVectors(ballPoint, nearest);
          const dist = normal.length();
          if (dist >= BALL_RADIUS) continue;
          if (dist > .00001) normal.divideScalar(dist);
          else {
            const faces = ['x', 'y', 'z'].flatMap(axis =>
              [-1, 1].map(sign => ({ axis, sign, distance: Math.abs(ballPoint[axis] - box[sign < 0 ? 'min' : 'max'][axis]) }))
            );
            faces.sort((a, b) => a.distance - b.distance);
            const face = faces[0];
            normal.set(0, 0, 0);
            normal[face.axis] = face.sign;
            body.position[face.axis] += face.sign * face.distance;
          }
          const corr = BALL_RADIUS + .001 - dist;
          body.position.x += normal.x * corr;
          body.position.y += normal.y * corr;
          body.position.z += normal.z * corr;
          const inward = body.velocity.x * normal.x + body.velocity.y * normal.y + body.velocity.z * normal.z;
          if (inward < 0) {
            body.velocity.x -= normal.x * inward * 1.45;
            body.velocity.y -= normal.y * inward * 1.45;
            body.velocity.z -= normal.z * inward * 1.45;
          }
          body.aabbNeedsUpdate = true;
        }
      }
    });
  }

  bind() {
    const canvas = this.renderer.domElement;
    let orbitDragging = false;
    this.controls.addEventListener('start', () => {
      // Do NOT immediately trigger cameraDirector.manual(true) on plain click pointerdown;
      // wait until actual drag (>5px), multi-touch, or wheel zoom to prevent click camera jolt!
      this.play.tooltip.hidden = true;
    });
    this.controls.addEventListener('end', () => {
      if (orbitDragging) {
        orbitDragging = false;
        this.cameraDirector.endManual();
      }
    });
    canvas.addEventListener('wheel', () => {
      if (!this.room) return;
      this.cameraDirector.manual(false);
    }, { passive: true });
    this.host.addEventListener('click', e => {
      const action = e.target.closest('[data-action]')?.dataset.action;
      if (action) this.command(action);
    });

    const pointers = new Set();
    let down;
    canvas.addEventListener('pointerdown', e => {
      pointers.add(e.pointerId);
      if (pointers.size > 1) {
        down = null;
        if (!orbitDragging) {
          orbitDragging = true;
          this.cameraDirector.manual(true);
        }
        return;
      }
      down = { x: e.clientX, y: e.clientY, id: e.pointerId };
    });
    canvas.addEventListener('pointermove', e => {
      if (down && !down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) {
        down.moved = true;
        if (this.room && !orbitDragging) {
          orbitDragging = true;
          this.cameraDirector.manual(true);
        }
      }
      if (this.room && !down && e.pointerType !== 'touch' && performance.now() > (this.nextHover || 0)) {
        this.nextHover = performance.now() + 90;
        this.play.hit(e);
      }
    });
    canvas.addEventListener('pointerleave', () => { this.play.tooltip.hidden = true; });
    canvas.addEventListener('pointercancel', e => {
      pointers.delete(e.pointerId);
      down = null;
      if (orbitDragging) { orbitDragging = false; this.cameraDirector.endManual(); }
    });
    canvas.addEventListener('lostpointercapture', e => { pointers.delete(e.pointerId); });

    canvas.addEventListener('pointerup', e => {
      pointers.delete(e.pointerId);
      if (!down || down.id !== e.pointerId || down.moved) { down = null; return; }
      down = null;
      if (!this.room) { this.open(); this.command('pet'); return; }
      if (this.play.hit(e, true)) return;

      // Floor click: check Main Hall mat/floor, side rooms, and Courtyard/Street ground with wall occlusion!
      const rect = canvas.getBoundingClientRect();
      this.pointer.set((e.clientX - rect.left) / rect.width * 2 - 1, -(e.clientY - rect.top) / rect.height * 2 + 1);
      this.raycaster.layers.enable(0);
      this.raycaster.layers.enable(1);
      this.raycaster.setFromCamera(this.pointer, this.camera);

      const occList = this.world?.getWallOccluders ? this.world.getWallOccluders() : [];
      const wallHits = occList.length ? this.raycaster.intersectObjects(occList, true) : [];
      // Exclude groundGroup itself from blocking floor clicks!
      const wallBlocker = wallHits.find(w => {
        for (let o = w.object; o; o = o.parent) {
          if (o === this.world.groundGroup) return false;
        }
        return true;
      });
      const wallDist = wallBlocker ? wallBlocker.distance : Infinity;

      const candidates = [];
      for (const planeY of [.613, .468, .44, .34, 0]) {
        const pt = new THREE.Vector3();
        if (!this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -planeY), pt)) continue;
        if (Math.abs(pt.x) > 15.9 || Math.abs(pt.z) > 15.9) continue;
        const gy = groundYAt(pt.x, pt.z);
        if (Math.abs(gy - planeY) > .16) continue;
        pt.y = gy;
        const dist = this.camera.position.distanceTo(pt);
        if (dist > wallDist + .14) continue; // Wall or closed door is closer than this floor tile!
        candidates.push({ pt, dist });
      }
      candidates.sort((a, b) => a.dist - b.dist);
      const chosen = candidates[0];
      if (chosen && this.navigation.isFree(chosen.pt, PET_RADIUS, { respectDoors: true })) {
        const route = this.navigation.findPath(this.cat.root.position, chosen.pt, { respectDoors: true });
        if (!route.reachable) {
          this.toast('那扇木门正关着呢 · 点击木门或按 E 键推开再过去吧');
          return;
        }
        this.markUserControl();
        this.play.interrupt(() => {
          this.target.copy(chosen.pt);
          this.manualMove = true;
          this.setState('wander');
          this.marker.position.set(chosen.pt.x, chosen.pt.y + .025, chosen.pt.z);
          this.marker.visible = true;
        });
      } else if (chosen) {
        this.toast('这块青石板太挤啦，点一片开阔的地面吧');
      }
    });

    const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD']);
    const isTypingTarget = el => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

    window.addEventListener('keydown', e => {
      if (!this.room) return;
      if (e.code === 'KeyE' && !e.repeat && !isTypingTarget(document.activeElement) && !this.play.hasOpenModal()) {
        e.preventDefault();
        this.play.interactNearest();
        return;
      }
      if (MOVE_KEYS.has(e.code) || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        if (isTypingTarget(document.activeElement) || this.play.hasOpenModal()) return;
        this.keys.add(e.code);
        if (MOVE_KEYS.has(e.code)) e.preventDefault();
      }
    });
    window.addEventListener('keyup', e => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => { this.keys.clear(); this.joyVec.x = 0; this.joyVec.y = 0; });

    // Mobile virtual joystick touch/pointer handler (smooth 360° movement relative to camera!)
    const joy = this.hud.querySelector('.cl-pet-joy');
    const knob = this.hud.querySelector('.cl-pet-joy-knob');
    if (joy && knob) {
      let joyId = null;
      const maxR = 34;
      const updateJoy = (clientX, clientY) => {
        const r = joy.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        let dx = clientX - cx, dy = clientY - cy;
        const len = Math.hypot(dx, dy);
        if (len > maxR) { dx = dx / len * maxR; dy = dy / len * maxR; }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        this.joyVec.x = Math.abs(dx) > 4 ? dx / maxR : 0;
        this.joyVec.y = Math.abs(dy) > 4 ? -dy / maxR : 0;
      };
      const resetJoy = () => {
        joyId = null;
        knob.style.transform = 'translate(0px, 0px)';
        joy.classList.remove('is-active');
        this.joyVec.x = 0;
        this.joyVec.y = 0;
      };
      joy.addEventListener('pointerdown', e => {
        e.stopPropagation();
        joyId = e.pointerId;
        joy.setPointerCapture?.(e.pointerId);
        joy.classList.add('is-active');
        updateJoy(e.clientX, e.clientY);
      });
      joy.addEventListener('pointermove', e => {
        if (joyId !== e.pointerId) return;
        e.stopPropagation();
        updateJoy(e.clientX, e.clientY);
      });
      joy.addEventListener('pointerup', e => { if (joyId === e.pointerId) { e.stopPropagation(); resetJoy(); } });
      joy.addEventListener('pointercancel', resetJoy);
    }

    this.host.addEventListener('keydown', e => {
      if (e.key === 'Escape' && this.room) {
        e.preventDefault();
        if (this.play.hasOpenModal()) {
          this.play.closeModals();
        } else if (!this.play.panel.hidden) {
          this.play.closePanel();
          this.host.querySelector('[data-action="explore"]').focus();
        } else this.close();
      }
      if (e.key === 'Tab' && this.room) {
        const focusable = [canvas, ...this.host.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]')].filter(el => el.getClientRects().length);
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
      if (e.target !== canvas) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!this.room) this.open(); this.command('pet'); }
      if (this.room && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '-'].includes(e.key)) {
        e.preventDefault();
        this.cameraDirector.manual();
        const offset = this.controls.object.position.clone().sub(this.controls.target);
        const spherical = new THREE.Spherical().setFromVector3(offset);
        spherical.theta += e.key === 'ArrowLeft' ? .15 : e.key === 'ArrowRight' ? -.15 : 0;
        spherical.phi = clamp(spherical.phi + (e.key === 'ArrowUp' ? -.1 : e.key === 'ArrowDown' ? .1 : 0), this.controls.minPolarAngle, this.controls.maxPolarAngle);
        spherical.radius = clamp(spherical.radius + (e.key === '+' ? -.7 : e.key === '-' ? .7 : 0), this.controls.minDistance, this.controls.maxDistance);
        this.controls.object.position.copy(this.controls.target).add(new THREE.Vector3().setFromSpherical(spherical));
        this.controls.update();
      }
    });

    window.addEventListener('resize', () => { this.resize(); this.updateVisibility(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { this.keys.clear(); this.save(); }
      this.updateVisibility();
    });
    window.addEventListener('pagehide', () => this.save());
    this.reducedQuery.addEventListener('change', e => {
      this.reduced = e.matches;
      if (this.reduced) { this.paused = true; this.controls.autoRotate = false; }
      this.updateHUD();
    });
    canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      this.contextLost = true;
      this.close();
      this.updateVisibility();
      this.toast('3D 显示已暂停');
    });
    canvas.addEventListener('webglcontextrestored', () => { this.contextLost = false; this.updateVisibility(); });
  }

  suspend() {
    if (this.room) this.close();
    this.updateVisibility();
  }

  updateVisibility() {
    this.visible = !document.hidden && !this.contextLost && this.room;
    this.host.hidden = !this.visible;
    this.play?.audio.setActive(this.visible);
    if (this.visible) {
      this.resize();
      if (!this.running) {
        this.running = true;
        this.lastFrame = performance.now();
        this.frame = requestAnimationFrame(t => this.tick(t));
      }
    } else {
      cancelAnimationFrame(this.frame);
      this.running = false;
    }
  }

  open() {
    if (this.room || this.contextLost) return;
    this.previousFocus = document.activeElement;
    this.room = true;
    document.querySelectorAll('.cl-pet-launch').forEach(btn => btn.setAttribute('aria-expanded', 'true'));
    this.host.classList.add('cl-pet-room', 'cl-pet-night');
    this.host.setAttribute('role', 'dialog');
    this.host.setAttribute('aria-modal', 'true');
    this.renderer.domElement.setAttribute('aria-label', '听雨轩 · 小狗互动庭院场景');
    this.hud.hidden = false;
    this.stage.visible = true;
    this.controls.enabled = true;

    this.cat.root.position.set(-1.75, 0, .5);
    this.cat.root.rotation.set(0, .2, 0);
    this.cat.resetMotion(true);
    this.falling = null;
    this.respawnDrop = null;
    this._inSecretYard = false;
    this.moveVelocity.set(0, 0, 0);
    this.turnSpeed = 0;
    this.lastControlTime = this.time;
    this.userControlled = false;
    this.setState('idle', AUTO_IDLE_DELAY);
    this.cancelBall();

    this.scrollStyle = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    this.inertNodes = [...document.body.children]
      .filter(el => el !== this.host && !['SCRIPT', 'STYLE', 'LINK'].includes(el.tagName))
      .map(el => [el, el.inert]);
    this.inertNodes.forEach(([el]) => { el.inert = true; });

    this.setLight(this.night);
    this.resize();
    this.resetCamera(true);
    this.updateVisibility();
    this.host.querySelector('[data-action="close"]').focus();
    this.toast('欢迎来到听雨轩 · 点击景物或青石板和小狗一起逛庭院');
  }

  close() {
    if (!this.room) return;
    this.room = false;
    this.keys.clear();
    this.joyVec.x = 0;
    this.joyVec.y = 0;
    this._wasdActive = false;
    this.falling = null;
    this.respawnDrop = null;
    this.play.close();
    document.querySelectorAll('.cl-pet-launch').forEach(btn => btn.setAttribute('aria-expanded', 'false'));
    this.host.classList.remove('cl-pet-room', 'cl-pet-night');
    this.host.removeAttribute('role');
    this.host.removeAttribute('aria-modal');
    this.renderer.domElement.setAttribute('aria-label', '进入听雨轩雨夜庭院');
    this.hud.hidden = true;
    this.stage.visible = false;
    this.controls.enabled = false;
    this.controls.autoRotate = false;
    this.setState('idle', 2);
    this.cancelBall();
    this.marker.visible = false;
    document.body.style.overflow = this.scrollStyle;
    this.inertNodes?.forEach(([el, inert]) => { if (el.isConnected) el.inert = inert; });
    this.inertNodes = null;
    this.save();
    this.updateVisibility();
    if (this.previousFocus?.isConnected) this.previousFocus.focus({ preventScroll: true });
    this.updateHUD();
  }

  resize() {
    this.mobile = innerWidth <= 768 || matchMedia('(pointer: coarse)').matches;
    const width = innerWidth;
    const height = innerHeight;
    if (this.width === width && this.height === height && this._lastLowPower === this.lowPower) return;
    this.width = width;
    this.height = height;
    this._lastLowPower = this.lowPower;
    this.host.style.setProperty('--pet-height', innerHeight + 'px');
    this.host.querySelector('.cl-pet-hint').textContent = this.mobile
      ? '左下摇杆/点地面移动 · 双指缩放 · 点景物、书架或门互动'
      : 'WASD 操控小狗 · E 键互动 · 拖动环顾 · 点击景物、藏书、友链或木门';
    const dpr = Math.min(devicePixelRatio, this.lowPower ? 1 : this.mobile ? 1.5 : 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.pipeline.setLowPower(this.lowPower);
    this.pipeline.setSize(Math.round(width * dpr), Math.round(height * dpr));
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.controls.object.aspect = this.camera.aspect;
    this.controls.object.updateProjectionMatrix();
  }

  resetCamera(snap = false) { this.cameraDirector.reset(snap); }
  lookAtStars() { this.cameraDirector.stars(); }
  frameActivity(item) { this.cameraDirector.frame(item); }

  // Toggle between 雨夜听雨 (night=true, rain) and 霁夜星灯 (night=false, clear starlit night)
  setLight(isRain) {
    this.night = Boolean(isRain);
    this.world.setWeather(this.night ? 'rain' : 'clear', !this.room);
    const btn = this.host.querySelector('[data-action="light"]');
    if (btn) {
      btn.setAttribute('aria-pressed', String(this.night));
      btn.dataset.tip = this.night ? '雨夜听雨 · 点此切换霁夜星灯' : '霁夜星灯 · 点此切换雨夜听雨';
      btn.setAttribute('aria-label', btn.dataset.tip);
      btn.innerHTML = icon(this.night ? 'rain' : 'moon');
    }
  }

  markUserControl() {
    this.lastControlTime = this.time;
    this.userControlled = true;
  }

  setState(state, duration = 0) {
    this.state = state;
    this.stateUntil = this.time + duration;
    this.host.dataset.state = state;
    this.updateHUD();
  }

  toast(text) {
    this.host.querySelector('.cl-pet-toast').textContent = text;
    this.toastUntil = this.time + 3.6;
  }

  command(action) {
    if (action === 'close') { this.close(); return; }
    if (!['light', 'sky', 'camera', 'orbit', 'pause', 'explore', 'sound', 'quality', 'follow'].includes(action)) {
      this.markUserControl();
    }
    if (this.play.handle(action)) return;
    if (action === 'light') {
      this.setLight(!this.night);
      this.toast(this.night ? '夜雨复落，青石板泛起霓虹涟漪' : '雨霁云开，星灯与流萤点亮听雨轩');
      return;
    }
    if (action === 'sky') {
      if (this.skyView) {
        this.resetCamera();
        this.toast('回到小狗身旁');
      } else {
        this.lookAtStars();
        this.toast('俯瞰听雨轩雨夜全景 · 拖动可自由欣赏');
      }
      return;
    }
    if (action === 'camera') { this.resetCamera(); return; }
    if (action === 'orbit') {
      const rotate = !this.controls.autoRotate;
      this.cameraDirector.manual();
      this.cameraDirector.mode = this.skyView ? 'sky' : this.followPet ? 'follow' : 'free';
      this.controls.autoRotate = rotate;
      this.updateHUD();
      return;
    }
    if (action === 'pause') {
      this.paused = !this.paused;
      if (this.paused && this.state === 'wander' && !this.manualMove) this.setState('idle', 3);
      if (this.paused && this.play.automatic) this.play.interrupt(() => this.setState('idle', 3));
      this.updateHUD();
      return;
    }
    if (action === 'pet') {
      if (this.lastPet !== undefined && this.time < this.lastPet + .55) return;
      this.lastPet = this.time;
      this.stats.affection = Math.min(100, this.stats.affection + 3);
      if (['chase', 'retrieve', 'return', 'dock', 'charging', 'visit', 'interact', 'sleep', 'hop-bed', 'leave-bed', 'treasure'].includes(this.state)) {
        this.petUntil = this.time + 1.5;
      } else {
        this.setState('pet', 2.4);
      }
      this.toast(this.stats.affection >= 100 ? '雨夜有你陪伴，小狗最幸福啦' : '摸摸小脑袋 · 亲密 +3');
    }
    if (action === 'ball') {
      if (this.stats.energy < 8) { this.toast('电量不足啦，先回正厅灵枢座充会儿电吧'); return; }
      if (['chase', 'retrieve', 'return', 'drop-ball'].includes(this.state)) return;
      this.play.interrupt(() => this.throwBall());
    }
    if (action === 'charge') {
      const route = this.navigation.findPath(this.cat.root.position, this.dockApproach, { respectDoors: true });
      if (!route.reachable) {
        const blocker = this.play.findBlockingDoor(this.cat.root.position, this.dockApproach);
        if (blocker) {
          this.play.toggleDoor(blocker, true, false, () => this.command('charge'));
          return;
        }
      }
      this.play.interrupt(() => {
        this.target.copy(this.dockApproach);
        this.setState('dock');
        this.marker.position.set(this.dock.x, this.dock.y + .025, this.dock.z);
        this.marker.visible = true;
        this.frameActivity({
          approach: this.dockApproach,
          focus: this.dock,
          cameraOffset: new THREE.Vector3(-2.4, 1.55, 2.7)
        });
        this.toast('前往正厅灵枢充能座');
      });
    }
    if (action === 'sleep') {
      if (this.play.onBed || this.play.active?.id === 'bed' || this.play.transfer) {
        this.play.interrupt(() => this.setState('idle', 3));
      } else {
        this.play.visit('bed');
      }
    }
    this.updateHUD();
    this.save();
  }

  throwBall() {
    const position = this.cat.root.position;
    this.returnPoint.copy(position);
    // Bounded door-aware BFS guarantees a 100% reachable landing spot in <1ms (even inside closed rooms!)
    const destination = this.navigation.sampleReachable(position, {
      minDist: 2.8,
      maxDist: 6.8,
      maxDy: .15,
      respectDoors: true
    });
    destination.y = groundYAt(destination.x, destination.z);
    this.target.copy(destination);
    this.pathTarget = null;

    // Launch visibly from slightly behind/above puppy toward destination with 3 bouncy arcs!
    const toDest = new THREE.Vector3(destination.x - position.x, 0, destination.z - position.z);
    if (toDest.lengthSq() < 1e-4) toDest.set(0, 0, 1);
    toDest.normalize();
    const source = new THREE.Vector3(
      position.x - toDest.x * .35,
      position.y + 1.55,
      position.z - toDest.z * .35
    );

    this.ballBody.collisionResponse = false;
    this.ballBody.velocity.setZero();
    this.ballBody.sleep();
    this.ballFlight = {
      start: this.time,
      from: source.clone(),
      to: destination.clone(),
      bounced: [false, false, false],
      settled: false
    };
    this.ballDrop = null;
    this.ball.scale.setScalar(1);
    this.ball.position.copy(source);
    this.ball.visible = true;
    this.ballBeacon.position.set(destination.x, destination.y + .022, destination.z);
    this.ballBeacon.visible = true;
    this.carrying = false;
    this.fetchStarted = this.time;
    this.setState('chase');
    this.play.audio.tone(523.25, .18, .15);
    this.toast('发光球抛出去啦 · 小狗正全速追过去捡！');
    this.marker.visible = false;
  }

  cancelBall() {
    this.ball.visible = false;
    this.ball.scale.setScalar(1);
    if (this.ballBeacon) this.ballBeacon.visible = false;
    this.ballFlight = null;
    this.ballDrop = null;
    this.carrying = false;
    this.ballBody.position.set(0, -10, 0);
    this.ballBody.velocity.setZero();
    this.ballBody.sleep();
  }

  updateHUD() {
    if (!this.hud) return;
    this.host.querySelector('.cl-pet-state').textContent =
      this.state === 'settling' ? '找个最暖的睡姿'
      : this.state === 'waking' ? '慢慢醒来'
      : this.state === 'interact' && this.play?.active ? this.play.active.label
      : this.paused && this.state === 'idle' ? '乖乖陪在你身边'
      : this.state === 'idle' && (this.time - this.lastControlTime < AUTO_IDLE_DELAY) ? '乖乖等你指令'
      : this.state === 'trick' ? '雨夜默契小把戏'
      : STATE_NAMES[this.state] || '听雨发呆中';

    for (const key of ['energy', 'affection']) {
      const meter = this.host.querySelector(`[data-meter="${key}"]`);
      meter.value = Math.round(this.stats[key]);
      meter.title = Math.round(this.stats[key]) + '%';
    }
    this.host.querySelector('.cl-pet-score').textContent = '接球 ' + this.stats.catches;
    for (const [action, pressed] of [
      ['follow', this.followPet && !this.skyView],
      ['pause', this.paused],
      ['sleep', Boolean(this.play?.onBed || this.play?.active?.id === 'bed')],
      ['orbit', this.controls?.autoRotate || false]
    ]) {
      const el = this.host.querySelector(`[data-action="${action}"]`);
      if (el) el.setAttribute('aria-pressed', String(pressed));
    }
    const followBtn = this.host.querySelector('[data-action="follow"]');
    if (followBtn) {
      followBtn.dataset.tip = (this.followPet && !this.skyView)
        ? '已锁定跟随小狗（拖动仍跟随）· 点此取消'
        : '自由视角 · 点此锁定跟随小狗';
      followBtn.setAttribute('aria-label', followBtn.dataset.tip);
    }
    const pause = this.host.querySelector('[data-action="pause"]');
    pause.dataset.tip = this.paused ? '恢复自主漫步' : '暂停自主漫步';
    pause.setAttribute('aria-label', pause.dataset.tip);
    pause.innerHTML = icon(this.paused ? 'play' : 'pause');
    this.host.querySelector('[data-action="ball"]').disabled = ['chase', 'retrieve', 'return', 'drop-ball'].includes(this.state);
  }

  save() {
    try { localStorage.setItem('cl-pet-v1', JSON.stringify(this.stats)); } catch (_) { /* Optional persistence. */ }
  }

  moveTo(target, dt, maxSpeed, faceTarget = null) {
    const position = this.cat.root.position;
    if (target && (!this.pathTarget || this.pathTarget.distanceTo(target) > .45 || this.pathState !== this.state)) {
      const route = this.navigation.findPath(position, target, { respectDoors: true });
      this.path = route.reachable ? route.points : [];
      this.pathTarget = target.clone();
      this.pathState = this.state;
      if (!route.reachable && this.state === 'wander') {
        this.manualMove = false;
        this.marker.visible = false;
        this.setState('idle', 2.5);
        return 0;
      }
    }
    if (target) {
      while (
        this.path.length > 1 &&
        Math.hypot(position.x - this.path[0].x, position.z - this.path[0].z) < .32 &&
        this.navigation.clearLine(position, this.path[1], PET_RADIUS, true)
      ) {
        this.path.shift();
      }
    }
    const waypoint = target ? this.path[0] : null;
    const delta = waypoint ? new THREE.Vector3(waypoint.x - position.x, 0, waypoint.z - position.z) : new THREE.Vector3();
    const distance = delta.length();
    let desiredTurn = 0;
    const faceOnly = faceTarget && distance < .2 && this.path.length === 1;

    if (distance > .04 || faceOnly) {
      const aim = faceOnly ? new THREE.Vector3(faceTarget.x - position.x, 0, faceTarget.z - position.z) : delta;
      const desired = Math.atan2(aim.x, aim.z);
      const difference = Math.atan2(Math.sin(desired - this.cat.root.rotation.y), Math.cos(desired - this.cat.root.rotation.y));
      desiredTurn = clamp(difference * 5.2, -3.2, 3.2);
      const remaining = this.path.length > 1
        ? distance + Math.hypot(waypoint.x - this.path[1].x, waypoint.z - this.path[1].z)
        : distance;
      const speed = faceOnly
        ? 0
        : Math.min(maxSpeed, Math.max(0, remaining - .04) * 2.5) * Math.max(0, Math.cos(difference)) ** 3;
      if (speed > 0) {
        delta.set(Math.sin(this.cat.root.rotation.y), 0, Math.cos(this.cat.root.rotation.y)).multiplyScalar(speed);
      } else {
        delta.set(0, 0, 0);
      }
    } else {
      delta.set(0, 0, 0);
    }

    const turnBlend = 1 - Math.exp(-dt * 10);
    this.cat.root.rotation.y += desiredTurn * dt + (this.turnSpeed - desiredTurn) * turnBlend / 10;
    this.turnSpeed += (desiredTurn - this.turnSpeed) * turnBlend;

    const damping = delta.lengthSq() > this.moveVelocity.lengthSq() ? 5.5 : 8.5;
    const blend = 1 - Math.exp(-dt * damping);
    const step = this.moveVelocity.clone().multiplyScalar(blend / damping).addScaledVector(delta, dt - blend / damping);
    const before = position.clone();
    this.navigation.move(position, step, { respectDoors: true });
    this.moveVelocity.lerp(delta, blend);

    const stepXZ = step.x * step.x + step.z * step.z;
    const movedXZ = (position.x - before.x) ** 2 + (position.z - before.z) ** 2;
    const blocked = stepXZ > .000001 && movedXZ < stepXZ * .25;
    if (blocked) this.moveVelocity.multiplyScalar(.4);
    this.blockedTime = target && blocked ? (this.blockedTime || 0) + dt : 0;
    if (this.blockedTime > .32) {
      this.pathTarget = null;
      this.blockedTime = 0;
    }

    const actualSpeed = dt > 0 ? Math.sqrt(movedXZ) / dt : 0;
    const animSpeed = target ? Math.max(actualSpeed, this.moveVelocity.length() * .4) : actualSpeed;
    // Periodic soft puddle ripples under paws when trotting outdoors in the rain
    if (actualSpeed > .42 && !this.reduced && this.time > (this.nextStepSplash || 0)) {
      this.nextStepSplash = this.time + Math.max(.22, .44 / actualSpeed);
      this.world.spawnFootSplash(position.x, position.z, .62, this.time);
    }
    return animSpeed;
  }

  driveByKeyboard(dt) {
    if (this.falling || this.respawnDrop) return null;
    const kbFwd = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const kbStr = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const fwd = clamp(kbFwd + (this.joyVec?.y || 0), -1, 1);
    const str = clamp(kbStr + (this.joyVec?.x || 0), -1, 1);
    const mag = Math.hypot(fwd, str);
    if (mag < .06) return null;
    this.markUserControl();

    if (this.play.onBed || this.play.transfer || this.play.onPerch || this.play.perchTransfer) {
      if (!this._wasdWaking) {
        this._wasdWaking = true;
        this.play.interrupt(() => {
          this._wasdWaking = false;
          this.setState('manual');
        });
      }
      return null;
    }

    if (!this._wasdActive) {
      this._wasdActive = true;
      this.play.interrupt(() => {
        this.setState('manual');
      });
    } else if (this.state !== 'manual') {
      this.setState('manual');
    }

    this.camera.getWorldDirection(this._camFwd);
    this._camFwd.y = 0;
    if (this._camFwd.lengthSq() < 1e-4) this._camFwd.set(0, 0, -1);
    else this._camFwd.normalize();
    this._camRight.set(-this._camFwd.z, 0, this._camFwd.x);

    this._keyDir.set(0, 0, 0)
      .addScaledVector(this._camFwd, fwd)
      .addScaledVector(this._camRight, str);
    if (this._keyDir.lengthSq() < 1e-4) return 0;
    this._keyDir.normalize();

    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || mag > .92;
    const targetSpeed = (sprint ? 2.05 : 1.48) * Math.min(1, mag);
    const desiredYaw = Math.atan2(this._keyDir.x, this._keyDir.z);
    const diff = Math.atan2(Math.sin(desiredYaw - this.cat.root.rotation.y), Math.cos(desiredYaw - this.cat.root.rotation.y));
    const desiredTurn = clamp(diff * 7.5, -5.2, 5.2);
    const turnBlend = 1 - Math.exp(-dt * 14);
    this.cat.root.rotation.y += desiredTurn * dt;
    this.turnSpeed += (desiredTurn - this.turnSpeed) * turnBlend;

    const align = Math.max(.22, Math.cos(diff) * .5 + .5);
    const desiredVel = this._keyDir.clone().multiplyScalar(targetSpeed * align);
    const velBlend = 1 - Math.exp(-dt * 11);
    this.moveVelocity.lerp(desiredVel, velBlend);

    const position = this.cat.root.position;
    const before = position.clone();
    // Unbounded WASD movement: ZERO outer air wall, solid closed doors!
    const wantStep = this.moveVelocity.clone().multiplyScalar(dt);
    this.navigation.move(position, wantStep, { unbounded: true, respectDoors: true });

    const movedXZ = (position.x - before.x) ** 2 + (position.z - before.z) ** 2;
    const wantXZ = wantStep.x * wantStep.x + wantStep.z * wantStep.z;
    if (wantXZ > .00001 && movedXZ < wantXZ * .16 && this.time > (this._nextDoorHint || 0)) {
      for (const d of Object.values(this.world?.doors || {})) {
        if (d && (!d.isOpen || d.mix < .88) && Math.hypot(position.x - d.center.x, position.z - d.center.z) < 1.55) {
          this._nextDoorHint = this.time + 2.4;
          this.toast(`${d.label}正关着呢 · 点击木门或按 E 键让小狗推开`);
          break;
        }
      }
    }
    const actualSpeed = dt > 0 ? Math.sqrt(movedXZ) / dt : 0;
    if (actualSpeed > .42 && !this.reduced && this.time > (this.nextStepSplash || 0)) {
      this.nextStepSplash = this.time + Math.max(.2, .42 / actualSpeed);
      this.world.spawnFootSplash(position.x, position.z, .62, this.time);
    }
    return Math.max(actualSpeed, this.moveVelocity.length() * .42);
  }

  updateRoom(dt) {
    let speed;
    const position = this.cat.root.position;
    const prevY = position.y;
    this.robotBody.position.set(position.x, position.y, position.z);
    this.robotBody.quaternion.setFromEuler(0, this.cat.root.rotation.y, 0);
    this.physics.step(1 / 120, dt, 10);

    // Smooth, deterministic 3-bounce glowing ball trajectory + gentle post-return drop animation!
    if (this.ball.visible && !this.carrying) {
      if (this.ballFlight) {
        const fl = this.ballFlight;
        const el = this.time - fl.start;
        // Phase timing: hop1 (0..0.72s), hop2 (0.72..1.08s), hop3 (1.08..1.30s), gentle roll (1.30..1.52s)
        const totalT = 1.52;
        const frac = clamp(el / totalT, 0, 1);
        const hFrac = 1 - Math.pow(1 - frac, 1.55);
        const bx = THREE.MathUtils.lerp(fl.from.x, fl.to.x, hFrac);
        const bz = THREE.MathUtils.lerp(fl.from.z, fl.to.z, hFrac);
        const floorY = groundYAt(bx, bz) + BALL_RADIUS;
        let by = floorY;
        if (el < .72) {
          const u = el / .72;
          by = THREE.MathUtils.lerp(fl.from.y, floorY, u * u) + 4 * 1.18 * u * (1 - u);
        } else if (el < 1.08) {
          if (!fl.bounced[0]) {
            fl.bounced[0] = true;
            this.world.spawnFootSplash(bx, bz, 1.15, this.time);
            this.play.audio.tone(440, .12, .12);
          }
          const u = (el - .72) / .36;
          by = floorY + 4 * .42 * u * (1 - u);
        } else if (el < 1.30) {
          if (!fl.bounced[1]) {
            fl.bounced[1] = true;
            this.world.spawnFootSplash(bx, bz, .78, this.time);
            this.play.audio.tone(493.88, .10, .09);
          }
          const u = (el - 1.08) / .22;
          by = floorY + 4 * .14 * u * (1 - u);
        } else {
          if (!fl.bounced[2]) {
            fl.bounced[2] = true;
            this.world.spawnFootSplash(bx, bz, .52, this.time);
          }
          by = floorY;
          if (el >= totalT) fl.settled = true;
        }
        this.ball.position.set(bx, by, bz);
        this.ball.rotation.x += dt * (fl.settled ? 0 : 9.5 * (1 - frac * .7));
        this.ball.rotation.z += dt * (fl.settled ? 0 : 5.2 * (1 - frac * .7));
      } else if (this.ballDrop) {
        const dr = this.ballDrop;
        const el = this.time - dr.start;
        if (el < .34) {
          const u = el / .34;
          const bx = THREE.MathUtils.lerp(dr.from.x, dr.to.x, u);
          const bz = THREE.MathUtils.lerp(dr.from.z, dr.to.z, u);
          const fy = dr.to.y;
          const by = THREE.MathUtils.lerp(dr.from.y, fy, u * u) + 4 * .14 * u * (1 - u);
          this.ball.position.set(bx, by, bz);
          this.ball.rotation.x += dt * 7;
        } else {
          if (!dr.landed) {
            dr.landed = true;
            this.world.spawnFootSplash(dr.to.x, dr.to.z, .95, this.time);
          }
          this.ball.position.copy(dr.to);
          // Gracefully linger for 2.2s so the owner sees the delivered glowing orb, then shrink away
          const fadeStart = 2.35;
          if (el > fadeStart) {
            const sc = Math.max(.001, 1 - (el - fadeStart) / .38);
            this.ball.scale.setScalar(sc);
            if (sc <= .01) this.cancelBall();
          }
        }
      }
    }
    if (this.ballBeacon?.visible) {
      const pulse = 1 + Math.sin(this.time * 5.2) * .16;
      this.ballBeacon.scale.setScalar(pulse);
      this.ballBeacon.material.opacity = .52 + Math.sin(this.time * 5.2) * .28;
    }

    // Edge-fall physics when walking off the floating diorama edge (±16.08) -> smooth respawn at courtyard center!
    let fallPose = null;
    if (!this.falling && !this.respawnDrop && !this.play.transfer && !this.play.onBed && !this.play.perchTransfer && !this.play.onPerch && (Math.abs(position.x) > 16.08 || Math.abs(position.z) > 16.08)) {
      this.falling = {
        vx: clamp(this.moveVelocity.x * .55, -1.6, 1.6),
        vz: clamp(this.moveVelocity.z * .55, -1.6, 1.6),
        vy: .35,
        start: this.time
      };
      this.play.interrupt(() => {});
      this._wasdActive = false;
      this.setState('fall');
      this.toast('哎呀！走出浮空庭院边缘啦——');
    }

    let activity = { handled: false, speed: 0, pose: 'idle', jumpProgress: 0 };
    if (this.falling) {
      this.falling.vy -= 14.5 * dt;
      position.x += this.falling.vx * dt;
      position.z += this.falling.vz * dt;
      position.y += this.falling.vy * dt;
      speed = 0;
      fallPose = 'fall';
      if (position.y < -3.6 || this.time - this.falling.start > 1.25) {
        this.falling = null;
        position.set(-1.75, .72, .5);
        this.cat.root.rotation.set(0, .2, 0);
        this.moveVelocity.set(0, 0, 0);
        this.turnSpeed = 0;
        this.cat.resetMotion(true);
        this.respawnDrop = { start: this.time, fromY: .72 };
        this.world.fx.spawnSplash(-1.75, .01, .5, 1.45, this.time);
        this.play.audio.tone(587.33, .28, .18);
        this.setState('idle', 2.8);
        this.toast('咻的一下，小狗安全回到庭院中央啦！');
      }
    } else if (this.respawnDrop) {
      const u = clamp((this.time - this.respawnDrop.start) / .36, 0, 1);
      position.y = THREE.MathUtils.lerp(this.respawnDrop.fromY, 0, u * u);
      speed = 0;
      fallPose = u > .72 ? 'land' : 'jump';
      if (u >= 1) {
        position.y = 0;
        this.respawnDrop = null;
      }
    } else {
      const kbSpeed = this.driveByKeyboard(dt);
      activity = this.play.update(dt);
      if (kbSpeed !== null) {
        speed = kbSpeed;
      } else {
        if (this._wasdActive) {
          this._wasdActive = false;
          if (this.state === 'manual') this.setState('idle', 5.5);
        }
        if (activity.handled) {
          speed = activity.speed;
        } else if (this.state === 'chase') {
        if (!this.ballFlight) {
          this.target.copy(this.navigation.nearest(this.ball.position, { respectDoors: true }));
        }
        speed = this.moveTo(this.target, dt, 2.2, this.ball.position);

        const ballDist = Math.hypot(position.x - this.ball.position.x, position.z - this.ball.position.z);
        const readyToGrab = !this.ballFlight || this.ballFlight.settled || this.ballFlight.bounced[0];
        if (readyToGrab && ballDist < .78) {
          this.carrying = true;
          this.ballFlight = null;
          this.ballBeacon.visible = false;
          this.pickupStart = this.ball.position.clone();
          this.play.audio.tone(659.25, .20, .18);
          this.setState('retrieve', .55);
          this.toast('小狗叼起发光球，欢快地跑回来啦！');
        } else if (this.time - this.fetchStarted > 24) {
          this.cancelBall();
          this.setState('idle', 2);
          this.toast('小球滚进花丛角落啦，再抛一次吧');
        }
      } else if (this.state === 'retrieve') {
        speed = this.moveTo(null, dt, 0, this.pickupStart);
        if (this.time >= this.stateUntil) {
          this.target.copy(this.navigation.nearest(this.returnPoint, { respectDoors: true }));
          this.setState('return');
        }
      } else if (this.state === 'return') {
        speed = this.moveTo(this.target, dt, 1.75);
        if (Math.hypot(position.x - this.target.x, position.z - this.target.z) < .42 || this.time - this.fetchStarted > 26) {
          this.setState('drop-ball', .38);
        }
      } else if (this.state === 'drop-ball') {
        speed = this.moveTo(null, dt, 0);
        if (this.carrying) {
          this.carrying = false;
          const dropFrom = this.ball.position.clone();
          const dropX = position.x + Math.sin(this.cat.root.rotation.y) * .42;
          const dropZ = position.z + Math.cos(this.cat.root.rotation.y) * .42;
          const dropY = groundYAt(dropX, dropZ) + BALL_RADIUS;
          this.ballDrop = {
            start: this.time,
            from: dropFrom,
            to: new THREE.Vector3(dropX, dropY, dropZ),
            landed: false
          };
        }
        if (this.time >= this.stateUntil) {
          this.stats.catches++;
          this.stats.affection = Math.min(100, this.stats.affection + 5);
          this.stats.energy = Math.max(0, this.stats.energy - 3);
          this.play.audio.tone(587.33, .18, .16);
          setTimeout(() => this.play?.audio?.tone(880, .32, .18), 110);
          this.setState('celebrate', 2.6);
          this.toast('接球成功 · 小狗把发光球放回你脚边啦！亲密 +5');
          this.save();
        }
      } else if (this.state === 'dock') {
        speed = this.moveTo(this.dockApproach, dt, 1.45, this.dock);
        if (Math.hypot(position.x - this.dockApproach.x, position.z - this.dockApproach.z) < .24) {
          this.marker.visible = false;
          this.setState('charging');
          this.toast('灵枢充能座已连接 · 能量回升中');
        }
      } else if (this.state === 'charging') {
        this.stats.energy = Math.min(100, this.stats.energy + dt * 8);
        if (this.stats.energy >= 100) {
          this.setState('celebrate', 2.8);
          this.cameraDirector.release();
          this.toast('电量已充满 · 精神满满继续逛庭院！');
          this.save();
        }
      } else if (this.state === 'sleep') {
        this.stats.energy = Math.min(100, this.stats.energy + dt * .8);
      } else if (this.state === 'wander') {
        if (!this.paused || this.manualMove) speed = this.moveTo(this.target, dt, 1.05);
        if (Math.hypot(position.x - this.target.x, position.z - this.target.z) < .2) {
          this.manualMove = false;
          this.setState('idle', 2.8 + Math.random() * 3.5);
          this.marker.visible = false;
        }
      } else if (this.time > this.stateUntil) {
        const idleFor = this.time - this.lastControlTime;
        const canAutoRoam = !this.paused && !this.play.hasOpenModal() && idleFor >= AUTO_IDLE_DELAY;
        if (canAutoRoam) {
          this.userControlled = false;
          const r = Math.random();
          if (r < .36 && this.stats.energy > 15) {
            const choices = this.play.items.filter(item => !['bed'].includes(item.id));
            this.play.visit(choices[Math.floor(Math.random() * choices.length)].id, true);
          } else if (r < .52 && this.stats.energy > 15) {
            const autoTricks = ['playBow', 'spin', 'stretch', 'scratchEar', 'watch', 'rollover'];
            const pick = autoTricks[Math.floor(Math.random() * autoTricks.length)];
            this.play.startTrick(pick, true);
          } else {
            this.target.copy(this.navigation.sample(9, position, true));
            this.setState('wander');
          }
        } else if (this.state !== 'idle') {
          this.setState('idle', 2);
        }
      }
      }
      // Keep swinging door leaves from ever clipping into the puppy's body
      if (!this.play.onBed && !this.play.transfer && !this.play.onPerch && !this.play.perchTransfer && !this.falling && !this.respawnDrop) {
        this.navigation.resolveDynamicOverlap(position, PET_RADIUS);
      }
      // Keep autonomous timer paused while user is reading a book or playing an interactive panel
      if (this.play.hasOpenModal()) {
        this.lastControlTime = this.time;
      }
    }

    if (speed === undefined) speed = this.moveTo(null, dt, 0);
    const instClimb = dt > 0 && !this.play.transfer && !this.play.perchTransfer && !this.falling && !this.respawnDrop ? (position.y - prevY) / dt : 0;
    this.climbRate = THREE.MathUtils.damp(this.climbRate || 0, clamp(instClimb, -2.5, 2.5), 10, dt);
    if (!this.play.onBed && !this.play.transfer && !this.play.onPerch && !this.play.perchTransfer && !this.falling && !['sleep', 'charging', 'dock'].includes(this.state)) {
      this.stats.energy = Math.max(0, this.stats.energy - dt * (speed > .1 ? .09 : .02));
      if (this.stats.energy < 3 && this.play.active?.id !== 'bed' && !['chase', 'retrieve', 'return', 'drop-ball'].includes(this.state)) {
        this.play.interrupt(() => { this.target.copy(this.dockApproach); this.setState('dock'); });
      }
    }

    // Per-paw terrain height adaptation (smooth stair climbing, cooling mat & charging dock pad lift!)
    const activePose = fallPose
      ? fallPose
      : this.state === 'drop-ball'
        ? 'retrieve'
      : this.time < this.petUntil && !this.play.onBed && !this.play.transfer && !this.play.onPerch && !this.play.perchTransfer
        ? 'pet'
        : activity.handled
          ? activity.pose
          : this.state;

    const item = this.state === 'interact' ? this.play.active : null;
    const gaze = item?.id === 'koi' ? this.play.props.koi.position
      : item?.id === 'study' ? item.focus
      : item?.respond && activePose !== 'sniff' ? item.focus : null;
    this.cat.animate(this.time, speed, activePose, dt, this.reduced, (x, z) => {
      if (this.play.onBed || this.play.transfer || this.play.onPerch || this.play.perchTransfer || this.falling || this.respawnDrop) return 0;
      const cos = Math.cos(this.cat.root.rotation.y), sin = Math.sin(this.cat.root.rotation.y);
      const wx = position.x + (x * cos + z * sin) * PET_SCALE;
      const wz = position.z + (-x * sin + z * cos) * PET_SCALE;
      let lift = groundYAt(wx, wz) - position.y;
      const dockEdge = Math.hypot(wx - this.dock.x, wz - this.dock.z);
      if (dockEdge < .76) {
        lift += .045 * (1 - THREE.MathUtils.smoothstep(dockEdge, .58, .74));
      }
      return clamp(lift / PET_SCALE, -.85, .85);
    }, this.turnSpeed, this.climbRate, activity.jumpProgress || 0, gaze);

    this.cat.head.updateWorldMatrix(true, false);
    const mouth = this.cat.head.localToWorld(new THREE.Vector3(0, -.48, 1.04));
    if (this.carrying) {
      const progress = this.state === 'retrieve' ? clamp(1 - (this.stateUntil - this.time) / .55, 0, 1) : 1;
      const ease = progress * progress * progress * (progress * (progress * 6 - 15) + 10);
      this.ball.position.lerpVectors(this.pickupStart, mouth, ease);
    }

    // Ground contact shadow follows puppy cleanly on flagstones, steps, mat, cushion/stool perch, or daybed
    const transfer = this.play.transfer || this.play.perchTransfer;
    const support = transfer && position.distanceTo(transfer.from) < position.distanceTo(transfer.to)
      ? transfer.from : transfer?.to;
    const shadowY = (support?.y ?? position.y) + .008;
    this.contactShadow.position.set(position.x, shadowY, position.z);
    this.contactShadow.rotation.z = -this.cat.root.rotation.y;
    this.contactShadow.visible = !this.falling && (!transfer || (position.y - support.y < .055 && position.distanceTo(support) < .12));

    this.cameraDirector.update(dt);
    // Detect crossing through the Cyber Vortex Portal (x ≈ 7.0, z = -13.0) into/out of the Secret Sanctuary!
    const inSecretNow = position.x > 4.65 && position.x < 9.35 && position.z > -12.85 && position.z < -5.35;
    if (this._inSecretYard !== undefined && inSecretNow !== this._inSecretYard && Math.abs(position.x - 7.0) < 1.35) {
      this.world.secret?.triggerPortalPulse();
      this.world.fx.spawnSplash(7.0, .01, -13.0, 1.35, this.time);
      this.play.audio.tone(inSecretNow ? 587.33 : 440, .18, .15);
      setTimeout(() => this.room && this.play.audio.tone(inSecretNow ? 880 : 523.25, .28, .14), 100);
      this.toast(inSecretNow
        ? '✦ 穿过赛博虫洞，进入「友链星渊」！点击浮空星碑可拜访好友博客'
        : '穿过星渊虫洞，回到听雨轩幽深古巷');
    }
    this._inSecretYard = inSecretNow;
    this.world.update(this.time, dt, { reduced: this.reduced, mouthPos: mouth });
    this.dockRing.material.emissiveIntensity = this.state === 'charging' ? 2.4 + Math.sin(this.time * 4) * .6 : 1.4;
    this.marker.material.opacity = .58 + Math.sin(this.time * 4.5) * .22;
    return speed;
  }

  tick(now) {
    if (!this.visible) { this.running = false; return; }
    this.frame = requestAnimationFrame(t => this.tick(t));
    const interval = this.room && !this.mobile && !this.lowPower ? 1000 / 60 : 1000 / 30;
    if (now - this.lastFrame < interval - 1) return;
    const dt = Math.min((now - this.lastFrame) / 1000, .06);
    this.lastFrame = now;
    this.time += dt;
    this.updateRoom(dt);
    if (this.room && this.time > (this.nextHUD || 0)) {
      this.nextHUD = this.time + .45;
      this.updateHUD();
      if (this.time > this.toastUntil) this.host.querySelector('.cl-pet-toast').textContent = '';
    }
    this.pipeline.render(this.time);
  }
}
