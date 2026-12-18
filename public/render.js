import * as THREE from '/vendor/three.module.js';
import { aimPath, ARENA } from './game.js';

export const TEAM = ['#64dcff', '#ff9b62'];
const box = new THREE.BoxGeometry(1, 1, 1);
const round = new THREE.SphereGeometry(1, 12, 8);
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 18);
const cone = new THREE.ConeGeometry(1, 1, 5);
const ring = new THREE.RingGeometry(0.88, 1, 36);
const circle = new THREE.CircleGeometry(1, 24);
const particleGeometry = new THREE.OctahedronGeometry(1);
const color = new THREE.Color();

function makeDisc() {
  const shape = new THREE.Shape();
  shape.moveTo(-1.1, 0.52);
  shape.quadraticCurveTo(-1.03, 0.82, -0.78, 0.72);
  shape.lineTo(0, 0.26);
  shape.lineTo(0.78, 0.72);
  shape.quadraticCurveTo(1.03, 0.82, 1.1, 0.52);
  shape.lineTo(0.26, -0.46);
  shape.quadraticCurveTo(0, -0.72, -0.26, -0.46);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}
const discGeometry = makeDisc();

const flat = (color, opacity = 1) => new THREE.MeshBasicMaterial({
  color, opacity, transparent: opacity < 1, depthWrite: opacity === 1,
});
const lit = color => new THREE.MeshLambertMaterial({ color });
function mesh(parent, geometry, material, x, y, z, sx, sy = sx, sz = sx) {
  const item = new THREE.Mesh(geometry, material);
  item.position.set(x, y, z);
  item.scale.set(sx, sy, sz);
  parent.add(item);
  return item;
}

function groundMark(parent, geometry, material, x, z, scale, y = 0.03) {
  const item = mesh(parent, geometry, material, x, y, z, scale);
  item.rotation.x = -Math.PI / 2;
  return item;
}

function field(scene) {
  const root = new THREE.Group();
  scene.add(root);
  const { x, z } = ARENA;
  const navy = lit('#142642');
  const navyLight = lit('#304970');
  const gold = flat('#f7f3cf');
  mesh(root, box, lit('#070f24'), 0, -0.93, 0, x * 2 + 1.35, 0.23, z * 2 + 1.28);
  mesh(root, box, navy, 0, -0.55, 0, x * 2 + 1.15, 0.78, z * 2 + 1.15);
  mesh(root, box, navyLight, 0, -0.22, 0, x * 2 + 0.65, 0.29, z * 2 + 0.65);
  const columns = 18;
  const rows = 10;
  const tiles = new THREE.InstancedMesh(box, lit('#ffffff'), columns * rows);
  const dummy = new THREE.Object3D();
  const tileColors = ['#203351', '#283f5e', '#463241', '#533c49'].map(value => new THREE.Color(value));
  for (let col = 0; col < columns; col++) {
    for (let row = 0; row < rows; row++) {
      const w = x * 2 / columns;
      const d = z * 2 / rows;
      dummy.position.set(-x + w * (col + 0.5), -0.07, -z + d * (row + 0.5));
      dummy.scale.set(w - 0.019, 0.14, d - 0.019);
      dummy.updateMatrix();
      const index = col * rows + row;
      tiles.setMatrixAt(index, dummy.matrix);
      tiles.setColorAt(index, tileColors[(col < columns / 2 ? 0 : 2) + (row + col) % 2]);
    }
  }
  root.add(tiles);
  const center = flat('#a8bdd3', 0.35);
  groundMark(root, circle, flat('#131e39', 0.8), 0, 0, 1.67, 0.021);
  groundMark(root, ring, center, 0, 0, 1.74);
  groundMark(root, ring, flat('#f6df94', 0.35), 0, 0, 1.42);
  const midline = new THREE.InstancedMesh(box, center, 14);
  for (let i = 0; i < 14; i++) {
    dummy.position.set(0, 0.017, -z + (i + 0.5) * z / 7);
    dummy.scale.set(0.048, 0.012, 0.33);
    dummy.updateMatrix();
    midline.setMatrixAt(i, dummy.matrix);
  }
  root.add(midline);
  const mark = mesh(root, discGeometry, flat('#fff2a0'), 0, 0.035, 0, 0.78, 0.06, 0.78);
  mark.rotation.y = Math.PI;
  for (const side of [-1, 1]) {
    const accent = flat(TEAM[side < 0 ? 0 : 1]);
    const line = flat(TEAM[side < 0 ? 0 : 1], 0.43);
    mesh(root, box, accent, side * (x + 0.17), 0.23, 0, 0.11, 0.09, 2 * z);
    mesh(root, box, navyLight, side * (x + 0.19), 0.05, 0, 0.27, 0.32, 2 * z + 0.35);
    mesh(root, box, line, side * (x - 0.55), 0.015, 0, 0.045, 0.02, 2 * z - 0.86);
    groundMark(root, circle, flat(TEAM[side < 0 ? 0 : 1], 0.11), side * 5.8, 0, 0.95);
    groundMark(root, ring, line, side * 5.8, 0, 0.94);
    for (const edge of [-1, 1]) {
      mesh(root, box, accent, side * x / 2, edge < 0 ? 0.31 : 0.12, edge * (z + 0.17), x, 0.08, 0.1);
      mesh(root, box, navyLight, side * x / 2, edge < 0 ? 0.13 : -0.035, edge * (z + 0.19), x, 0.28, 0.28);
      mesh(root, box, line, side * x / 2, -0.33, edge * (z + 0.578), x - 0.19, 0.06, 0.035);
      const pillar = mesh(root, box, navy, side * (x + 0.23), 0.30, edge * (z + 0.23), 0.45, 0.88, 0.45);
      pillar.rotation.y = Math.PI / 4;
      mesh(root, box, gold, side * (x + 0.23), 0.75, edge * (z + 0.23), 0.25, 0.10, 0.25);
    }
  }
  const tickMarks = new THREE.InstancedMesh(box, flat('#92b4d5', 0.3), 28);
  for (let i = 0; i < 28; i++) {
    const side = i < 14 ? -1 : 1;
    dummy.position.set((i % 14 - 6.5) * 1.17, 0.014, side * (z - 0.45));
    dummy.scale.set(0.052, 0.016, i % 3 ? 0.19 : 0.39);
    dummy.updateMatrix();
    tickMarks.setMatrixAt(i, dummy.matrix);
  }
  root.add(tickMarks);
  return root;
}

function plinth(scene, identity, x, z) {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  scene.add(root);
  const accent = TEAM[identity];
  mesh(root, cylinder, lit('#1b2945'), 0, -0.51, 0, 1.58, 0.85, 1.58);
  mesh(root, cylinder, lit('#344664'), 0, -0.12, 0, 1.44, 0.24, 1.44);
  mesh(root, cylinder, flat(accent), 0, -0.31, 0, 1.57, 0.055, 1.57);
  groundMark(root, ring, flat(accent, 0.42), 0, 0, 1.32);
  return root;
}

function fighter(scene, identity, config) {
  const root = new THREE.Group();
  const bodyArt = new THREE.Group();
  scene.add(root);
  root.add(bodyArt);
  const materials = [];
  const matte = value => { const material = lit(value); materials.push(material); return material; };
  const basic = (value, opacity) => { const material = flat(value, opacity); materials.push(material); return material; };
  const dark = matte('#182137');
  const main = matte(config.body);
  const palette = {
    Panda: ['#fff5e7', '#24283d'], Dinosaur: ['#d9ffac', '#318271'], Robot: ['#d0e9fc', '#466ea6'],
  }[config.kind];
  const light = matte(palette[0]);
  const contrast = matte(palette[1]);
  const accent = matte(TEAM[identity]);
  const bright = matte('#ffdc88');
  const white = basic('#fff5e7');
  const boomerang = basic(config.disc);
  const shadow = groundMark(root, circle, basic('#0a1222', 0.38), 0, 0.02, 0.83);
  shadow.scale.y = 0.52;
  const marker = groundMark(root, ring, basic(TEAM[identity], 0.85), 0, 0, 0.79);
  const catchRing = groundMark(root, ring, basic('#fbf6ab', 0.85), 0, 0, 1.36, 0.055);
  const pointer = mesh(root, cone, basic(TEAM[identity]), 0, 0.045, 1.04, 0.17, 0.36, 0.17);
  pointer.rotation.x = Math.PI / 2;
  const robot = config.kind === 'Robot';
  const dino = config.kind === 'Dinosaur';
  const panda = config.kind === 'Panda';
  const torso = robot ? box : round;
  mesh(bodyArt, torso, main, 0, 0.91, 0, robot ? 1.03 : 0.59, robot ? 0.8 : 0.65, robot ? 0.68 : 0.53);
  mesh(bodyArt, round, light, 0, 0.83, 0.385, 0.39, 0.43, 0.16);

  const head = new THREE.Group();
  head.position.y = 1.69;
  bodyArt.add(head);
  mesh(head, robot ? box : round, main, 0, 0, 0, robot ? 1.36 : 0.73,
    robot ? 0.96 : 0.64, robot ? 0.95 : 0.63);
  if (robot) {
    mesh(head, box, dark, 0, 0, 0.493, 1.1, 0.58, 0.06);
    for (const side of [-1, 1]) {
      mesh(head, round, accent, side * 0.71, 0, 0, 0.19, 0.29, 0.25);
      mesh(head, box, basic('#aef8ff'), side * 0.24, 0.075, 0.54, 0.185, 0.14, 0.045);
    }
    mesh(head, box, light, 0, -0.13, 0.535, 0.25, 0.045, 0.04);
  } else {
    if (panda) {
      mesh(head, round, light, 0, -0.055, 0.33, 0.60, 0.51, 0.35);
      for (const side of [-1, 1]) {
        mesh(head, round, contrast, side * 0.55, 0.48, -0.08, 0.27, 0.28, 0.22);
        const patch = mesh(head, round, contrast, side * 0.29, 0.01, 0.55, 0.21, 0.26, 0.14);
        patch.rotation.z = side * -0.4;
      }
      mesh(head, round, dark, 0, -0.145, 0.657, 0.132, 0.092, 0.071);
    } else {
      mesh(head, round, main, 0, -0.22, 0.48, 0.57, 0.37, 0.49);
      mesh(head, round, light, 0, -0.40, 0.46, 0.44, 0.17, 0.44);
      for (let i = 0; i < 3; i++) mesh(head, cone, bright, 0, 0.52 - i * 0.17, -0.16 - i * 0.23, 0.18, 0.43, 0.17);
      for (const side of [-1, 1]) {
        mesh(head, round, light, side * 0.28, 0.11, 0.48, 0.22, 0.23, 0.15);
        mesh(head, round, dark, side * 0.16, -0.18, 0.9, 0.047, 0.05, 0.03);
      }
      const tail = mesh(bodyArt, cone, contrast, 0, 0.54, -0.74, 0.26, 0.79, 0.26);
      tail.rotation.x = -Math.PI * 0.41;
    }
    for (const side of [-1, 1]) {
      mesh(head, round, panda ? white : dark, side * 0.27, 0.09, 0.657, 0.086, 0.108, 0.042);
      mesh(head, round, panda ? dark : white, side * 0.25, 0.11, 0.688, 0.031, 0.043, 0.02);
    }
  }

  const arms = [];
  const feet = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.6, 1.12, 0);
    bodyArt.add(arm);
    mesh(arm, round, contrast, side * 0.09, -0.19, 0, 0.22, 0.38, 0.21);
    mesh(arm, round, accent, side * 0.09, -0.36, 0.02, 0.20, 0.14, 0.20);
    arms.push(arm);
    feet.push(mesh(bodyArt, robot ? box : round, contrast, side * 0.32, 0.22, 0.12, 0.27, 0.24, 0.37));
  }
  const held = mesh(arms[1], discGeometry, boomerang, 0.19, -0.42, 0.30, 0.41);
  held.rotation.set(0.95, -0.25, 0.25);

  if (config.costume === 'Varsity') {
    mesh(bodyArt, box, accent, 0, 0.98, 0.54, 0.54, 0.20, 0.1);
    mesh(bodyArt, box, bright, 0, 0.98, 0.60, 0.11, 0.13, 0.02);
  } else if (config.costume === 'Scarf') {
    mesh(bodyArt, cylinder, accent, 0, 1.28, 0, 0.57, 0.20, 0.52);
    const flap = mesh(bodyArt, box, accent, 0.32, 0.95, 0.52, 0.24, 0.52, 0.1);
    flap.rotation.z = 0.25;
  }
  if (config.accessory === 'Visor') {
    mesh(head, box, bright, 0, 0.53, 0.32, 1.24, 0.16, 0.64);
    mesh(head, box, accent, 0, 0.57, 0.67, 1.24, 0.07, 0.22);
  } else if (config.accessory === 'Crown') {
    mesh(head, cylinder, bright, 0, 0.69, 0, 0.40, 0.13, 0.37);
    for (const side of [-1, 0, 1]) mesh(head, cone, bright, side * 0.25, 0.84, 0.12, 0.14, 0.28, 0.14);
  } else if (config.accessory === 'Antenna') {
    mesh(head, cylinder, dark, 0.23, 0.69, -0.10, 0.06, 0.43, 0.06);
    mesh(head, round, accent, 0.23, 0.93, -0.10, 0.15);
  }

  return { root, bodyArt, arms, feet, held, marker, pointer, catchRing, materials };
}

export class ArenaView {
  constructor(canvas, configs) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    this.renderer.setClearColor(0, 0);
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    this.scene.add(new THREE.HemisphereLight('#edf6ff', '#7184b5', 2.05));
    const key = new THREE.DirectionalLight('#fff0ce', 1.55);
    key.position.set(-4, 9, 6);
    this.scene.add(key);
    this.arena = field(this.scene);
    this.plinths = [plinth(this.scene, 0, -1.3, 0.6), plinth(this.scene, 1, 1.6, -0.8)];
    this.fighters = [];
    this.guides = TEAM.map(team => {
      const guide = new THREE.InstancedMesh(box, flat(team, 0.7), 40);
      guide.count = 0;
      guide.frustumCulled = false;
      guide.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.scene.add(guide);
      return guide;
    });
    this.discs = configs.map(config => {
      const root = new THREE.Group();
      this.scene.add(root);
      const material = flat(config.disc);
      const head = mesh(root, discGeometry, material, 0, 0, 0, 0.53);
      const trail = Array.from({ length: 12 }, (_, i) =>
        mesh(this.scene, round, flat(config.disc, (1 - i / 12) * 0.75), 0, 0, 0, 0.13));
      return { root, head, trail, points: [], lastSample: -1 };
    });
    configs.forEach((config, i) => this.character(i, config));
    this.particles = new THREE.InstancedMesh(particleGeometry, flat('#ffffff'), 48);
    this.particles.frustumCulled = false;
    this.particles.count = 0;
    this.scene.add(this.particles);
    this.effects = [];
    this.dummy = new THREE.Object3D();
    this.shake = 0;
    this.low = false;
    this.width = 0;
    this.height = 0;
  }

  character(index, config) {
    const old = this.fighters[index];
    if (old) {
      old.root.removeFromParent();
      for (const material of old.materials) material.dispose();
    }
    this.fighters[index] = fighter(this.scene, index, config);
    const { head, trail } = this.discs[index];
    head.material.color.set(config.disc);
    for (const node of trail) node.material.color.set(config.disc);
  }

  reset() {
    this.effects.length = 0;
    this.shake = 0;
    for (const disc of this.discs) {
      disc.points.length = 0;
      disc.lastSample = -1;
    }
  }

  effect(event) {
    if (!['hit', 'catch', 'steal', 'win', 'bounce', 'dodge'].includes(event.type)) return;
    const count = event.type === 'win' ? 30 : event.type === 'hit' ? 16 : 6;
    if (event.type === 'hit') this.shake = 0.21;
    if (event.type === 'win') this.shake = 0.34;
    for (let i = 0; i < (this.low ? Math.ceil(count / 2) : count) && this.effects.length < 48; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spread = 1.1 + Math.random() * (event.type === 'win' ? 8 : 5);
      const ttl = (event.type === 'win' ? 0.7 : 0.23) + Math.random() * 0.49;
      this.effects.push({
        x: event.x, z: event.z, y: 0.9, vx: Math.cos(angle) * spread,
        vz: Math.sin(angle) * spread, vy: 1.1 + Math.random() * 4,
        ttl, max: ttl, color: i % 3 ? TEAM[event.id ?? 0] : '#fff1b5',
      });
    }
  }

  size(mode) {
    const w = Math.max(1, this.canvas.clientWidth);
    const h = Math.max(1, this.canvas.clientHeight);
    if (this.width !== w || this.height !== h || this.wasLow !== this.low || this.savedResolution !== this.resolutionSaver) {
      this.width = w;
      this.height = h;
      this.wasLow = this.low;
      this.savedResolution = this.resolutionSaver;
      const cap = this.resolutionSaver ? [640, 360] : this.low ? [896, 504] : [1280, 720];
      const scale = Math.min(cap[0] / w, cap[1] / h, 1);
      this.renderer.setSize(Math.round(w * scale), Math.round(h * scale), false);
    }
    const aspect = w / h;
    const halfHeight = mode === 'arena' ? Math.max(6.25, 10.50 / aspect) :
      mode === 'selection' ? Math.max(2.09, 3.55 / aspect) : Math.max(2.55, 3.55 / aspect);
    Object.assign(this.camera, { left: -halfHeight * aspect, right: halfHeight * aspect, top: halfHeight, bottom: -halfHeight });
    this.camera.updateProjectionMatrix();
  }

  draw(mode, match, time, dt, reduceMotion = false, highlight = 0) {
    this.size(mode);
    const game = mode === 'arena';
    const selection = mode === 'selection';
    this.arena.visible = game;
    for (const [i, plinth] of this.plinths.entries()) {
      plinth.visible = !game;
      plinth.position.x = selection ? (i ? 1 : -1) * Math.min(5.25, this.camera.right * 0.50) : i ? 1.6 : -1.3;
      plinth.position.z = selection ? 0 : i ? -0.8 : 0.6;
    }
    this.shake = Math.max(0, this.shake - dt);
    const shake = reduceMotion ? 0 : Math.sin(time * 91) * this.shake;
    if (game) {
      const target = highlight > 0 ? match.players[1 - match.winner] : null;
      const panX = (target?.x ?? 0) * highlight * 0.19;
      const panZ = (target?.z ?? 0) * highlight * 0.15;
      this.camera.position.set(shake + panX, 16 + shake, 15 + panZ);
      this.camera.lookAt(shake + panX, 0, panZ);
    } else {
      this.camera.position.set(selection ? 0 : 3.5, selection ? 3.2 : 3.8, 11);
      this.camera.lookAt(0, 0.98, 0);
    }

    for (const [i, player] of match.players.entries()) {
      const model = this.fighters[i];
      const { root, bodyArt, arms, feet, held, catchRing, marker, pointer } = model;
      const showcase = this.plinths[i].position;
      root.position.set(game ? player.x : showcase.x, 0, game ? player.z : showcase.z);
      root.rotation.y = game ? Math.PI / 2 - player.angle : (i ? -0.22 : 0.41) + Math.sin(time * 0.64 + i) * 0.11;
      root.scale.setScalar(game ? 0.83 : 1);
      const moving = game ? player.moving : 0;
      const winner = game && match.winner === i && (highlight === 0 || highlight > 0.6);
      const idle = Math.sin(time * 3 + i);
      const gait = Math.sin(time * 16 + i);
      bodyArt.position.y = reduceMotion ? 0 : winner ? Math.abs(Math.sin(time * 8)) * 0.42 :
        (moving ? Math.abs(gait) * 0.12 : idle * 0.045);
      bodyArt.rotation.z = game && player.hit ? Math.sin(player.hit * 20) * 0.45 : idle * 0.025;
      bodyArt.rotation.x = game && player.dash ? 0.34 : 0;
      arms[0].rotation.x = gait * moving * 0.5;
      arms[1].rotation.x = game && player.throwTime ? -Math.sin(player.throwTime / 0.29 * Math.PI) * 2.6 : -0.47 - gait * moving * 0.34;
      arms[0].rotation.z = winner ? -2.35 : -0.17;
      arms[1].rotation.z = winner ? 2.35 : 0.25;
      feet[0].position.z = 0.12 + gait * moving * 0.22;
      feet[1].position.z = 0.12 - gait * moving * 0.22;
      marker.visible = pointer.visible = game;
      held.visible = !game || !player.disc;
      catchRing.visible = game && !!player.catch;
      if (catchRing.visible) catchRing.scale.setScalar(1.15 + player.catch * 0.94);
      this.drawGuide(i, game && match.winner === null && !player.disc && !player.cooldown && !player.hit ? player : null);
      this.drawDisc(i, game ? player.disc : null, time);
    }
    this.drawEffects(dt);
    this.renderer.render(this.scene, this.camera);
  }

  drawGuide(index, player) {
    const guide = this.guides[index];
    guide.count = 0;
    if (!player) return;
    const path = aimPath(player, player.aiming ? undefined : 3.9);
    guide.material.opacity = player.aiming ? 0.92 : 0.63;
    for (let i = 1; i < path.length; i++) {
      const start = path[i - 1];
      const end = path[i];
      const dx = end.x - start.x;
      const dz = end.z - start.z;
      const length = Math.hypot(dx, dz);
      const angle = -Math.atan2(dz, dx);
      const spacing = this.low ? 0.76 : 0.52;
      for (let along = i === 1 ? 0.43 : 0.24; along < length && guide.count < 40; along += spacing) {
        this.dummy.position.set(start.x + dx * along / length, 0.059, start.z + dz * along / length);
        this.dummy.rotation.set(0, angle, 0);
        this.dummy.scale.set(player.aiming ? 0.27 : 0.23, 0.018, player.aiming ? 0.09 : 0.065);
        this.dummy.updateMatrix();
        guide.setMatrixAt(guide.count++, this.dummy.matrix);
      }
    }
    guide.instanceMatrix.needsUpdate = true;
  }

  drawDisc(index, disc, time) {
    const model = this.discs[index];
    model.root.visible = !!disc;
    if (disc) {
      model.root.position.set(disc.x, 0.82, disc.z);
      model.head.rotation.y = time * 29;
      model.head.rotation.z = Math.sin(time * 22) * 0.17;
      if (time - model.lastSample >= 0.017) {
        model.points.unshift([disc.x, disc.z]);
        if (model.points.length > model.trail.length) model.points.pop();
        model.lastSample = time;
      }
    } else {
      model.points.length = 0;
      model.lastSample = -1;
    }
    for (const [i, node] of model.trail.entries()) {
      node.visible = !!model.points[i] && i < (this.low ? 5 : 12);
      if (node.visible) {
        node.position.set(model.points[i][0], 0.78, model.points[i][1]);
        node.scale.setScalar(0.16 * (1 - i / 15));
      }
    }
  }

  drawEffects(dt) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.ttl -= dt;
      if (fx.ttl <= 0) { this.effects.splice(i, 1); continue; }
      fx.x += fx.vx * dt;
      fx.z += fx.vz * dt;
      fx.y = Math.max(0.08, fx.y + fx.vy * dt);
      fx.vy -= 10 * dt;
      this.dummy.position.set(fx.x, fx.y, fx.z);
      this.dummy.rotation.set(fx.ttl * 4, fx.ttl * 7, 0);
      this.dummy.scale.setScalar(0.17 * fx.ttl / fx.max);
      this.dummy.updateMatrix();
      this.particles.setMatrixAt(i, this.dummy.matrix);
      this.particles.setColorAt(i, color.set(fx.color));
    }
    this.particles.count = this.effects.length;
    this.particles.instanceMatrix.needsUpdate = true;
    if (this.particles.instanceColor) this.particles.instanceColor.needsUpdate = true;
  }
}
