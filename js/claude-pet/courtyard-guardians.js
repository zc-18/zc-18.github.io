import * as THREE from '../lib/pet/three.module.js';
import { RoundedBoxGeometry } from '../lib/pet/RoundedBoxGeometry.js';
import { mergeGeometries } from '../lib/pet/BufferGeometryUtils.js';

const tau = 2 * Math.PI;
const sides = [-1, 1];
const jade = 0x9aa9aa, light = 0xc7d1c9, relief = 0x76888b, dark = 0x455963;
const bronze = 0xbc813e, gold = 0xffcf78, ink = 0x192633, silk = 0xad3532;

// Local units are metres before the .92 gate scale. Keep the geometry indexed
// and batch by pivot so a lion, its bell and its companion cost three draws.
function carving() {
  const parts = [];
  function add(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)));
    g.translate(x, y, z);
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    const tint = new THREE.Color(color);
    const { position: p, normal: n } = g.attributes;
    const c = new Float32Array(p.count * 3);
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const shade = .86 + .14 * n.getY(i);
      c[i * 3] = tint.r * shade;
      c[i * 3 + 1] = tint.g * shade;
      c[i * 3 + 2] = tint.b * shade;
      uv[i * 2] = p.getX(i) + p.getZ(i) * .62;
      uv[i * 2 + 1] = p.getY(i) - p.getZ(i) * .76;
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    parts.push(g);
  }
  function oval(col, x, y, z, w, h, d, rz = 0, ry = 0, rx = 0) {
    const segments = w > .12 ? 20 : w > .046 ? 14 : 9;
    add(new THREE.SphereGeometry(1, segments, segments * .65 | 0).scale(w, h, d), col, x, y, z, rx, ry, rz);
  }
  function cord(col, pts, radius, end = radius, steps = pts.length * 3) {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
    const g = new THREE.TubeGeometry(curve, steps, radius, 7);
    if (end !== radius) {
      const p = g.attributes.position, v = new THREE.Vector3();
      for (let k = 0; k <= steps; k++) {
        const origin = curve.getPointAt(k / steps);
        for (let i = k * 8; i < k * 8 + 8; i++) {
          v.fromBufferAttribute(p, i).lerp(origin, (1 - end / radius) * k / steps);
          p.setXYZ(i, v.x, v.y, v.z);
        }
      }
    }
    add(g, col);
  }
  function curl(x, y, z, r, angle, roll) {
    const sin = Math.sin(angle), cos = Math.cos(angle);
    oval(relief, x, y, z, r, r, r * .83, 0, angle);
    const spiral = [];
    for (let j = 0; j <= 20; j++) {
      const t = j / 20, a = roll + 8.8 * t;
      const u = Math.cos(a) * r * (.89 - .82 * t);
      const v = Math.sin(a) * r * (.89 - .82 * t);
      const d = r * (.3 + .58 * Math.sin(1.6 * t));
      spiral.push([x + cos * u + sin * d, y + v, z - sin * u + cos * d]);
    }
    cord(jade, spiral, r * .285, r * .15, 22);
  }
  function finish() {
    const merged = mergeGeometries(parts);
    for (const g of parts) g.dispose();
    return merged;
  }
  return { add, oval, cord, curl, finish };
}

function plinth({ add, oval, cord }) {
  // Same footprint and support height as the collision and rain maps.
  for (const [y, w, h, color] of [
    [0, .92, .09, dark], [.086, .86, .065, relief], [.145, .80, .064, jade],
    [.2, .70, .215, dark], [.41, .78, .06, relief], [.462, .85, .046, jade],
    [.5, .88, .1, relief]
  ]) add(new RoundedBoxGeometry(w, h, w + .20, 1, .019), color, 0, y + h / 2, 0);
  for (const h of [.132, .499]) {
    add(new THREE.BoxGeometry(.852, .012, 1.052), bronze, 0, h, 0);
  }
  for (const s of sides) {
    for (const t of sides) {
      add(new RoundedBoxGeometry(.09, .235, .09, 1, .015), jade, s * .326, .31, t * .425);
    }
    for (let i = -3; i <= 3; i++) {
      oval(light, i * .103, .191, s * .48, .049, .038, .025);
      oval(jade, s * .38, .191, i * .115, .025, .038, .055);
    }
    for (const t of sides) {
      const points = [[.016, .3], [.067, .365], [.14, .325], [.195, .345], [.235, .307], [.195, .28], [.168, .305]];
      cord(jade, points.map(([x,y]) => [x * t, y, s * .451]), .016, .009);
      cord(relief, points.map(([x,y]) => [s * .351, y, x * t * 1.36]), .019, .01);
    }
    add(new THREE.TorusGeometry(.056, .01, 6, 20), bronze, 0, .305, s * .47);
    oval(gold, 0, .305, s * .476, .026, .034, .012);
  }
}

function body(c, side) {
  const { add, oval, cord, curl } = c;
  plinth(c);
  // Broad weight-bearing haunches and a single continuous chest-to-rump contour.
  oval(jade, 0, .86, -.145, .275, .253, .316);
  oval(jade, 0, 1.024, .026, .297, .375, .288, 0, 0, .55);
  cord(jade, [[0, .79, -.36], [0, .85, -.485], [.078, 1.04, -.482], [.008, 1.16, -.396]], .046, .075);
  curl(0, 1.157, -.402, .108, Math.PI, 2.8);
  for (const s of sides) {
    const raised = side === s;
    const px = s * .202, py = raised ? (side > 0 ? .926 : .835) : .678;
    oval(jade, s * .201, .825, -.155, .159, .217, .255, -.13 * s, .17 * s);
    curl(.343 * s, .862, -.197, .085, s * 1.54, s);
    oval(relief, s * .229, .664, -.102, .113, .064, .203);
    oval(jade, px, 1.055, .143, .142, .188, .159, s * .15, 0, -.29);
    cord(jade, [[px, 1.094, .147], [px, .96, .18], [px, py + .095, .259], [px, py, .356]], .116, .087);
    curl(.314 * s, 1.047, .145, .073, 1.23 * s, .3);
    oval(jade, px, py, .34, .126, .08, .131);
    for (let i = -1.5; i <= 1.5; i++) {
      const x = px + i * .057;
      const z = .463 - .022 * Math.abs(i);
      oval(light, x, py - .021, z, .035, .054, .066);
      oval(relief, x, py - .038, z + .052, .018, .026, .031);
    }
    for (const [col, y, r] of [[silk, 1.128, .036], [gold, 1.099, .008]]) {
      cord(col, [[0, y, .34], [s * .17, y + .026, .313], [s * .3, y + .092, .188], [s * .266, y + .132, -.054]], r);
    }
    cord(silk, [[s * .035, 1.139, .339], [s * .097, 1.03, .356], [s * .108, .95, .306]], .024, .015);
    oval(gold, s * .153, 1.15, .353, .015, .015, .012);
  }
  add(new THREE.TorusGeometry(.034, .009, 6, 18), gold, 0, 1.111, .375);
}

function face({ oval, cord, curl }, side) {
  const male = side > 0;
  oval(relief, 0, 1.393, .036, .334, .346, .289);
  oval(jade, 0, 1.426, .183, .299, .276, .262);
  for (let i = -5; i <= 5; i++) {
    const a = i * .393;
    curl(.305 * Math.sin(a), 1.426 + .274 * Math.cos(a), .205 - .037 * Math.cos(a),
      i === 0 ? .09 : .074, .58 * Math.sin(a), -a);
  }
  for (let row = 0; row < 3; row++) {
    for (let k = -3; k <= 3; k++) {
      const a = k * .485 + (row === 1 ? .23 : 0);
      const r = row === 0 ? .233 : .298;
      curl(r * Math.sin(a), 1.617 - row * .147, .038 - r * Math.cos(a), .091, Math.PI - a, a + row);
    }
  }
  for (const s of sides) {
    oval(jade, .324 * s, 1.596, .069, .092, .134, .068, -s * .67);
    oval(dark, .34 * s, 1.623, .115, .061, .083, .029, -s * .67);
    cord(light, [[.305 * s, 1.611, .142],[.372 * s, 1.675, .134],[.386 * s, 1.636, .134],[.349 * s, 1.599, .14]], .018, .007);
    oval(light, .175 * s, 1.395, .347, .108, .092, .081);
    // Deep orbital rim, inset pupil and high curling brow.
    oval(dark, .14 * s, 1.491, .388, .099, .09, .051, .19 * s, .29 * s);
    oval(light, .14 * s, 1.488, .409, .078, .069, .055, .19 * s, .29 * s);
    oval(ink, .134 * s, 1.486, .455, .043, .047, .025, 0, .2 * s);
    oval(gold, .126 * s, 1.496, .477, .011, .012, .005);
    cord(jade, [[.022 * s, 1.514, .445],[.127 * s, 1.568, .427],[.211 * s, 1.581, .369],[.265 * s, 1.624, .299]], .044, .009);
    cord(light, [[.02 * s, 1.553, .438],[.124 * s, 1.607, .402],[.212 * s, 1.624, .323]], .018, .005);
    cord(relief, [[.118 * s, 1.407, .425],[.218 * s, 1.425, .416],[.267 * s, 1.477, .336]], .016, .005);
    curl(.257 * s, 1.347, .322, .071, s * .73, .3);
    curl(.218 * s, 1.237, .269, .063, s * .76, .6);
  }
  const jaw = male ? 1.224 : 1.26;
  oval(jade, 0, jaw, .389, .175, .065, .106);
  oval(ink, 0, jaw + .068, .422, .172, male ? .073 : .041, .058);
  oval(gold, 0, jaw + .063, .453, .046, .045, .043);
  for (const s of sides) {
    cord(light, [[s * .105, 1.35, .482],[s * .099, 1.303, .493],[s * .088,jaw+.04, .492]], .022, .003);
    oval(light, .091 * s, 1.369, .437, .109, .063, .08, .12 * s);
    for (let i = 0; i < 3; i++) oval(relief, (.076 + .031 * i)*s, 1.362 + .011*(i%2), .515 - i * .004, .007, .007, .005);
    cord(light, [[.152 * s, 1.354, .46],[.209 * s, 1.351, .41],[.242 * s, 1.373, .392]], .032, .009);
  }
  oval(jade, 0, 1.471, .407, .085, .094, .069);
  oval(dark, 0, 1.421, .491, .109, .053, .054);
  for (const s of sides) {
    oval(ink, .06 * s, 1.417, .534, .025, .016, .012, s * .36);
    cord(relief, [[.007 * s, 1.392, .535],[.047 * s, 1.436, .541],[.096 * s, 1.43, .521]], .011, .007);
  }
  oval(bronze, 0, 1.614, .391, .041, .055, .022);
  oval(gold, 0, 1.614, .41, .021, .034, .012);
}

function ornament({ oval, add, cord }, male) {
  if (male) {
    oval(silk, 0, 0, 0, .127, .127, .127);
    for (let i = 0; i < 4; i++) {
      add(new THREE.TorusGeometry(.128, .009, 6, 28).rotateY(Math.PI / 2), gold, 0, 0, 0, 0, 0, i * tau / 8);
    }
    add(new THREE.TorusGeometry(.128, .01, 6, 28), bronze);
    for (let i = 0; i < 8; i++) {
      const a = (i + .5) * tau / 8;
      oval(gold, Math.sin(a)*.068, Math.cos(a)*.068, .105, .014, .034, .016, -a);
    }
    oval(bronze, 0, 0, .126, .036, .036, .012);
    oval(gold, 0, 0, .133, .022, .022, .01);
  } else {
    oval(jade, 0, 0, 0, .129, .092, .117);
    for (let i = 0; i < 9; i++) {
      const a = i * tau / 9;
      oval(relief, .129 * Math.sin(a), .094 * Math.cos(a), -.026, .043, .047, .04);
    }
    for (const s of sides) {
      oval(jade, .103 * s, .079, 0, .044, .046, .039);
      oval(dark, .104 * s, .081, .03, .024, .025, .016);
      oval(ink, .053 * s, .015, .105, .022, .026, .013);
      oval(light, .053 * s - .005, .024, .116, .006, .006, .004);
      oval(light, s * .028, -.031, .114, .041, .033, .021);
      cord(jade, [[s * .012, .044, .1],[s * .045, .055, .095],[s * .082, .05, .07]], .011, .006);
    }
    oval(dark, 0, -.012, .14, .022, .015, .011);
  }
}

export function buildGuardians({ scene, disposables }) {
  const grain = new Uint8Array(128 * 128 * 4);
  let seed = 17;
  for (let i = 0; i < grain.length; i += 4) {
    seed = (1664525 * seed + 1013904223) >>> 0;
    grain.fill(200 + (seed >>> 24) * .21, i, i + 3);
    grain[i + 3] = 255;
  }
  const map = new THREE.DataTexture(grain, 128, 128);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.setScalar(2);
  map.generateMipmaps = true;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  const stone = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .75 });
  disposables.push(stone, map);
  return sides.map(side => {
    const male = side === 1;
    const id = male ? 'lionWest' : 'lionEast';
    const title = male ? '雄狮戏球' : '幼狮问好';
    const group = new THREE.Group();
    group.name = id;
    group.position.set(-1.75 - side * 2.6, 0, 8.25);
    group.scale.setScalar(.92);
    scene.add(group);
    function pivot(c, x, y, z, dynamic = false) {
      const g = c.finish();
      const mesh = new THREE.Mesh(g, dynamic ? stone.clone() : stone);
      if (dynamic) disposables.push(mesh.material);
      disposables.push(g);
      mesh.position.set(x, y, z);
      mesh.userData = { activityId: id, activityTitle: title };
      mesh.receiveShadow = mesh.castShadow = true;
      group.add(mesh);
      return mesh;
    }
    const lion = carving(), pendant = carving(), prop = carving();
    body(lion, side);
    face(lion, side);
    if (!male) {
      lion.oval(relief, -.22, .692, .336, .132, .092, .152);
      for (const s of sides) lion.oval(jade, -.121 + s * .087, .64, .478, .044, .04, .068);
    }
    pivot(lion, 0, 0, 0);
    pendant.oval(bronze, 0, -.086, 0, .074, .079, .074);
    pendant.add(new THREE.TorusGeometry(.074, .01, 7, 20), gold, 0, -.089, 0, Math.PI / 2);
    pendant.oval(ink, 0, -.123, .062, .029, .006, .008);
    const bell = pivot(pendant, 0, 1.105, .386, true);
    ornament(prop, male);
    const friend = male ? pivot(prop, .202, .735, .389, true) : pivot(prop, -.094, .752, .48, true);
    return {
      id, title, side, meshes: group.children, zone: male ? '轩门西侧' : '轩门东侧',
      target: friend.getWorldPosition(new THREE.Vector3()),
      preferred: new THREE.Vector3(group.position.x + side * .18, 0, 9.24),
      cameraOffset: new THREE.Vector3(side * 2.56, .66, 1.8),
      duration: 5.8, action: 'admire',
      respond(t, reduced, ringAge = Infinity) {
        const u = t - 1.55;
        const swing = u > 0 && u < 3.8 ? Math.sin(Math.PI * u / 3.8) : 0;
        const echo = ringAge < 1.6 ? Math.sin(ringAge * Math.PI / 1.6) : 0;
        const pulse = Math.max(swing, echo);
        const motion = reduced ? 0 : pulse;
        bell.rotation.z = motion * Math.sin(u * 9) * .46;
        bell.material.emissive.setRGB(.48 * pulse, .16 * pulse, .016 * pulse);
        friend.material.emissive.copy(bell.material.emissive).multiplyScalar(male ? 1 : .34);
        friend.rotation.z = motion * (male ? 1.9 : Math.sin(u * 3.8) * .32);
        friend.rotation.x = male ? 0 : -motion * (.21 + .22 * Math.sin(u * 5));
      }
    };
  });
}
