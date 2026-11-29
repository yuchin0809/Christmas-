// 3D のクリスマス演出（約32秒）
// Three.js で立体の村・ツリー・サンタ・花火を描きます。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const V3 = THREE.Vector3;
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t) => { const c1 = 1.7, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

const T = {
  flash: 2.7, text: [3.6, 7.8], pass1: [6.4, 11.8], descend: [10.8, 14.6], win: 12.4, roof: 14.0,
  grow: [13.3, 14.4], spark: [14.4, 16.5], star: 16.5, orbit: 16.9, gift: 18.6,
  fw: 21.6, big: [23.6, 24.25], shake: [24.8, 25.8], open: 26.0, title: 26.1, name: 27.1, end: [31.0, 32.0],
};
const DURATION = 32;
const TREE_S = 1.3;

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- テクスチャ（Canvasで作る） ----------
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glowTex = () => canvasTex(128, 128, (g, w) => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.6)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
}, false);
const windowTex = () => canvasTex(64, 80, (g) => {
  const gr = g.createLinearGradient(0, 0, 0, 80);
  gr.addColorStop(0, '#fff2c4'); gr.addColorStop(1, '#ffa94d');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 80);
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.fillRect(6, 6, 22, 30);
  g.fillStyle = '#3a2a2a';
  g.fillRect(0, 0, 64, 5); g.fillRect(0, 75, 64, 5); g.fillRect(0, 0, 5, 80); g.fillRect(59, 0, 5, 80);
  g.fillRect(30, 0, 4, 80); g.fillRect(0, 38, 64, 4);
});
const moonTex = () => canvasTex(256, 256, (g) => {
  const gr = g.createRadialGradient(100, 100, 10, 128, 128, 128);
  gr.addColorStop(0, '#fffdf2'); gr.addColorStop(0.75, '#f6e8c2'); gr.addColorStop(1, '#e2cf9c');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const R = rng(7);
  for (let i = 0; i < 26; i++) {
    const x = R() * 256, y = R() * 256, r = 6 + R() * 26;
    const cg = g.createRadialGradient(x, y, 0, x, y, r);
    cg.addColorStop(0, 'rgba(170,145,100,0.28)'); cg.addColorStop(1, 'rgba(170,145,100,0)');
    g.fillStyle = cg; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
});
const lanternTex = () => canvasTex(64, 96, (g) => {
  const gr = g.createLinearGradient(0, 0, 0, 96);
  gr.addColorStop(0, '#ff9a3c'); gr.addColorStop(0.7, '#ffd27a'); gr.addColorStop(1, '#fff3c8');
  g.fillStyle = gr;
  g.beginPath(); g.moveTo(14, 8); g.lineTo(50, 8); g.quadraticCurveTo(62, 50, 54, 88); g.lineTo(10, 88); g.quadraticCurveTo(2, 50, 14, 8); g.fill();
  g.strokeStyle = 'rgba(160,60,20,0.35)'; g.lineWidth = 2;
  for (const x of [22, 32, 42]) { g.beginPath(); g.moveTo(x, 10); g.lineTo(x, 86); g.stroke(); }
});

// ---------- 素材 ----------
function std(color, rough = 0.7, metal = 0, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
}
function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}
function sphere(r, mat, x, y, z, seg = 20) { return mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)), mat, x, y, z); }
function cylBetween(a, b, r, mat) {
  const d = new V3().subVectors(b, a);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.8, d.length(), 8), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize());
  return m;
}

// ---------- 粒子（花火・火花・キラキラ） ----------
const PART_VS = `
attribute float size;
attribute vec3 color;
varying vec3 vColor;
uniform float uScale;
void main() {
  vColor = clamp(color, 0.0, 40.0);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * uScale / max(0.1, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const PART_FS = `
varying vec3 vColor;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = 1.0 - smoothstep(0.0, 0.5, d);
  float core = 1.0 - smoothstep(0.0, 0.18, d);
  gl_FragColor = vec4(max(vColor * (a * a * 0.8 + core * 1.6), 0.0), 1.0);
}`;
const HOT = 1, CRACKLE = 2, ATTRACT = 4, TRAIL = 8, TARGET = 16;

class Particles {
  constructor(n) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.vel = new Float32Array(n * 3);
    this.base = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n);
    this.s0 = new Float32Array(n);
    this.drag = new Float32Array(n);
    this.grav = new Float32Array(n);
    this.flag = new Uint8Array(n);
    this.tgt = new Float32Array(n * 3);
    this.cursor = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 400 } }, vertexShader: PART_VS, fragmentShader: PART_FS,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.attractor = new V3();
  }
  spawn(x, y, z, vx, vy, vz, life, c, size, drag = 1, grav = 0, flag = 0) {
    const i = this.cursor;
    this.cursor = (i + 1) % this.n;
    const i3 = i * 3;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    this.base[i3] = c[0]; this.base[i3 + 1] = c[1]; this.base[i3 + 2] = c[2];
    this.life[i] = life; this.max[i] = life; this.s0[i] = size;
    this.drag[i] = drag; this.grav[i] = grav; this.flag[i] = flag;
  }
  killFlag(f) { for (let i = 0; i < this.n; i++) if (this.flag[i] & f) this.life[i] = 0; }
  clear() { this.life.fill(0); this.size.fill(0); }
  update(dt, t) {
    const { pos, vel, col, base, size, life, max } = this;
    const A = this.attractor;
    for (let i = 0; i < this.n; i++) {
      if (life[i] <= 0) { size[i] = 0; continue; }
      life[i] -= dt;
      if (life[i] <= 0) { size[i] = 0; continue; }
      const i3 = i * 3, fl = this.flag[i];
      const d = Math.exp(-this.drag[i] * dt);
      vel[i3] *= d; vel[i3 + 1] = vel[i3 + 1] * d - this.grav[i] * dt; vel[i3 + 2] *= d;
      if (fl & ATTRACT) {
        const dx = A.x - pos[i3], dy = A.y - pos[i3 + 1], dz = A.z - pos[i3 + 2];
        const k = 2.5 + t * 2.2;
        vel[i3] += (dx * k - dz * 3.2) * dt;
        vel[i3 + 1] += dy * k * dt;
        vel[i3 + 2] += (dz * k + dx * 3.2) * dt;
      }
      if (fl & TARGET) {
        const tg = this.tgt, k = 7;
        vel[i3] += (tg[i3] - pos[i3]) * k * dt; vel[i3 + 1] += (tg[i3 + 1] - pos[i3 + 1]) * k * dt; vel[i3 + 2] += (tg[i3 + 2] - pos[i3 + 2]) * k * dt;
      }
      pos[i3] += vel[i3] * dt; pos[i3 + 1] += vel[i3 + 1] * dt; pos[i3 + 2] += vel[i3 + 2] * dt;
      if (fl & TARGET) {
        const a2 = Math.min(1, life[i] / 0.8) * (0.75 + 0.25 * Math.sin(t * 9 + i));
        col[i3] = base[i3] * a2; col[i3 + 1] = base[i3 + 1] * a2; col[i3 + 2] = base[i3 + 2] * a2;
        size[i] = this.s0[i];
        continue;
      }
      const f = life[i] / max[i];
      const age = max[i] - life[i];
      const hot = fl & HOT ? Math.max(0, 1 - age / 0.18) : 0;
      let a = Math.pow(f, 0.9);
      if (fl & CRACKLE && f < 0.45) a *= Math.random() < 0.45 ? 0.15 : 1.5;
      col[i3] = (base[i3] * (1 - hot) + 2.2 * hot) * a;
      col[i3 + 1] = (base[i3 + 1] * (1 - hot) + 2.0 * hot) * a;
      col[i3 + 2] = (base[i3 + 2] * (1 - hot) + 1.6 * hot) * a;
      size[i] = this.s0[i] * (0.35 + 0.65 * f);
      if (fl & TRAIL && Math.random() < 0.4) {
        const j = this.cursor;
        this.spawn(pos[i3], pos[i3 + 1], pos[i3 + 2], (Math.random() - 0.5) * 0.4, -0.3, (Math.random() - 0.5) * 0.4,
          0.35 + Math.random() * 0.35, [base[i3] * 0.8 + 0.25, base[i3 + 1] * 0.7 + 0.15, base[i3 + 2] * 0.5], this.s0[i] * 0.45, 2.5, 1.5, 0);
        if (j < i) { /* 生成済み */ }
      }
    }
    const g = this.points.geometry.attributes;
    g.position.needsUpdate = true; g.color.needsUpdate = true; g.size.needsUpdate = true;
  }
}

const COLORS = {
  gold: [1.9, 1.15, 0.35], red: [2.0, 0.28, 0.3], green: [0.4, 1.8, 0.6], blue: [0.45, 0.8, 2.1],
  pink: [2.0, 0.5, 1.4], white: [1.7, 1.7, 1.7], silver: [1.3, 1.4, 1.6], orange: [2.0, 0.7, 0.2],
};

// ---------- モデル ----------
function makeReindeer(rudolph, env) {
  const g = new THREE.Group();
  const fur = std(0x8b5a36, 0.85), light = std(0xe0bd92, 0.9), dark = std(0x2b1a10, 0.5), ant = std(0xe8d6a8, 0.6);
  const white = std(0xffffff, 0.3), black = std(0x111111, 0.2);
  const body = mesh(new THREE.CapsuleGeometry(0.27, 0.6, 8, 16), fur, 0, 0.92, 0);
  body.rotation.x = Math.PI / 2; g.add(body);
  const belly = sphere(0.24, light, 0, 0.82, 0.05); belly.scale.set(0.85, 0.75, 1.5); g.add(belly);
  const neck = mesh(new THREE.CapsuleGeometry(0.14, 0.28, 6, 12), fur, 0, 1.2, 0.42);
  neck.rotation.x = 0.55; g.add(neck);
  const head = new THREE.Group();
  head.position.set(0, 1.44, 0.6);
  g.add(head);
  const skull = sphere(0.21, fur, 0, 0, 0); skull.scale.set(0.95, 0.92, 1.1); head.add(skull);
  const snout = sphere(0.14, light, 0, -0.06, 0.17); snout.scale.set(1, 0.85, 1.1); head.add(snout);
  const noseMat = rudolph ? new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff1010, emissiveIntensity: 4, roughness: 0.3 }) : std(0x1a0d08, 0.3);
  head.add(sphere(rudolph ? 0.075 : 0.055, noseMat, 0, -0.03, 0.32));
  for (const s of [-1, 1]) {
    head.add(sphere(0.055, white, s * 0.095, 0.06, 0.14, 12));
    head.add(sphere(0.036, black, s * 0.1, 0.065, 0.183, 10));
    head.add(sphere(0.012, white, s * 0.088, 0.08, 0.212, 6));
    const ear = sphere(0.075, fur, s * 0.17, 0.1, -0.03, 10); ear.scale.set(0.45, 1, 0.3); ear.rotation.z = s * -0.9; head.add(ear);
    const b = new V3(s * 0.08, 0.16, -0.04);
    const m1 = new V3(s * 0.2, 0.42, -0.1), m2 = new V3(s * 0.28, 0.62, -0.02);
    head.add(cylBetween(b, m1, 0.028, ant), cylBetween(m1, m2, 0.022, ant));
    head.add(cylBetween(m1, new V3(s * 0.12, 0.6, 0.02), 0.018, ant));
    head.add(cylBetween(new V3(s * 0.15, 0.3, -0.08), new V3(s * 0.32, 0.36, 0.05), 0.018, ant));
  }
  const cheekMat = std(0xff9aa8, 0.8);
  for (const s of [-1, 1]) head.add(sphere(0.035, cheekMat, s * 0.14, -0.05, 0.12, 8));
  const legs = [];
  for (const [x, z, front] of [[-0.14, 0.3, 1], [0.14, 0.3, 1], [-0.14, -0.3, 0], [0.14, -0.3, 0]]) {
    const pv = new THREE.Group();
    pv.position.set(x, 0.8, z);
    pv.add(mesh(new THREE.CapsuleGeometry(0.06, 0.3, 4, 8), fur, 0, -0.22, 0));
    pv.add(sphere(0.07, dark, 0, -0.44, 0, 10));
    pv.userData.front = front;
    g.add(pv);
    legs.push(pv);
  }
  g.add(sphere(0.08, std(0xfaf6ee, 0.9), 0, 1.02, -0.62, 10));
  const harness = mesh(new THREE.TorusGeometry(0.26, 0.04, 8, 24), std(0xc4162f, 0.5), 0, 1.0, 0.3);
  harness.rotation.x = 1.1; g.add(harness);
  const bellMat = std(0xffc94a, 0.25, 1, { envMap: env, envMapIntensity: 1.2 });
  g.add(sphere(0.06, bellMat, 0, 0.8, 0.48, 12));
  g.userData.legs = legs;
  g.userData.head = head;
  return g;
}

function makeSleigh(env) {
  const g = new THREE.Group();
  const red = std(0xc0142e, 0.35, 0.1, { envMap: env, envMapIntensity: 0.6 });
  const gold = std(0xffc84a, 0.25, 1, { envMap: env, envMapIntensity: 1.3 });
  const s = new THREE.Shape();
  s.moveTo(-1.0, 1.0); s.quadraticCurveTo(-1.08, 0.2, -0.75, 0.15); s.lineTo(0.7, 0.15);
  s.quadraticCurveTo(1.05, 0.2, 1.1, 0.6); s.quadraticCurveTo(1.15, 0.95, 0.9, 0.92);
  s.quadraticCurveTo(0.8, 0.62, 0.55, 0.55); s.lineTo(-0.45, 0.6); s.quadraticCurveTo(-0.6, 0.95, -0.78, 1.0); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.95, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 14 });
  geo.translate(0, 0, -0.475);
  geo.rotateY(-Math.PI / 2);
  g.add(new THREE.Mesh(geo, red));
  const seat = mesh(new THREE.BoxGeometry(0.85, 0.12, 0.9), std(0x5a0c1a, 0.8), 0, 0.6, -0.15);
  g.add(seat);
  for (const x of [-0.42, 0.42]) {
    const curve = new THREE.CatmullRomCurve3([new V3(x, 0, -0.95), new V3(x, -0.06, 0), new V3(x, -0.03, 0.85), new V3(x, 0.25, 1.22), new V3(x, 0.5, 1.06), new V3(x, 0.42, 0.9)]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.04, 8), gold));
    for (const z of [-0.55, 0.5]) g.add(cylBetween(new V3(x, 0.17, z), new V3(x, -0.03, z), 0.03, gold));
    const trim = new THREE.CatmullRomCurve3([new V3(x * 1.13, 0.95, -0.98), new V3(x * 1.13, 0.6, -0.5), new V3(x * 1.13, 0.6, 0.4), new V3(x * 1.13, 0.85, 0.95)]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(trim, 24, 0.025, 6), gold));
  }
  // 袋とプレゼント
  const sack = sphere(0.45, std(0x8a5a2b, 0.95), 0, 1.0, -0.72); sack.scale.set(1, 1.1, 0.9); g.add(sack);
  g.add(mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), std(0x2e9c5e, 0.5), -0.15, 1.5, -0.7));
  g.add(mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), std(0xe8344e, 0.5), 0.18, 1.45, -0.62));
  // サンタ
  const santa = new THREE.Group();
  santa.position.set(0, 0, 0.05);
  g.add(santa);
  const suit = std(0xc8102e, 0.6), fur = std(0xffffff, 0.95), skin = std(0xf6c9a4, 0.7), black = std(0x1a1a1a, 0.4);
  const bod = sphere(0.42, suit, 0, 0.98, 0); bod.scale.set(1, 1.05, 0.95); santa.add(bod);
  const trim = mesh(new THREE.TorusGeometry(0.34, 0.08, 10, 28), fur, 0, 0.64, 0); trim.rotation.x = Math.PI / 2; santa.add(trim);
  const belt = mesh(new THREE.TorusGeometry(0.41, 0.05, 8, 28), black, 0, 0.9, 0); belt.rotation.x = Math.PI / 2; santa.add(belt);
  santa.add(mesh(new THREE.BoxGeometry(0.16, 0.12, 0.05), gold, 0, 0.9, 0.41));
  const head = new THREE.Group();
  head.position.set(0, 1.55, 0.05);
  santa.add(head);
  head.add(sphere(0.23, skin, 0, 0, 0));
  const beard = sphere(0.25, fur, 0, -0.13, 0.07); beard.scale.set(1.05, 1.0, 0.75); head.add(beard);
  for (const s of [-1, 1]) {
    const mu = sphere(0.09, fur, s * 0.075, -0.03, 0.2, 12); mu.scale.set(1.2, 0.7, 0.8); head.add(mu);
    head.add(sphere(0.03, black, s * 0.08, 0.08, 0.2, 10));
    head.add(sphere(0.045, std(0xff9a9a, 0.8), s * 0.14, 0.0, 0.16, 10));
  }
  head.add(sphere(0.05, std(0xf09a8a, 0.6), 0, 0.02, 0.23, 12));
  const hat = mesh(new THREE.ConeGeometry(0.22, 0.48, 24), suit, 0, 0.3, -0.06); hat.rotation.x = -0.55; head.add(hat);
  head.add(sphere(0.075, fur, 0, 0.45, -0.28, 12));
  const brim = mesh(new THREE.TorusGeometry(0.21, 0.065, 10, 28), fur, 0, 0.16, -0.01); brim.rotation.x = Math.PI / 2 - 0.25; head.add(brim);
  // 腕
  const armL = new THREE.Group(); armL.position.set(-0.36, 1.2, 0.05); santa.add(armL);
  const a1 = mesh(new THREE.CapsuleGeometry(0.09, 0.3, 4, 10), suit, 0, 0, 0.2); a1.rotation.x = Math.PI / 2 - 0.3; armL.add(a1);
  armL.add(sphere(0.095, black, 0, -0.08, 0.42, 12));
  const armR = new THREE.Group(); armR.position.set(0.38, 1.22, 0.02); santa.add(armR);
  const a2 = mesh(new THREE.CapsuleGeometry(0.09, 0.3, 4, 10), suit, 0, 0.22, 0); armR.add(a2);
  armR.add(sphere(0.1, fur, 0, 0.45, 0, 12));
  g.userData.armR = armR;
  g.userData.head = head;
  return g;
}

function makeGift(w, h, d, color, ribbon, env) {
  const g = new THREE.Group();
  const m = std(color, 0.45, 0.05, { envMap: env, envMapIntensity: 0.5 });
  const r = std(ribbon, 0.3, 0.4, { envMap: env, envMapIntensity: 1 });
  g.add(mesh(new THREE.BoxGeometry(w, h, d), m, 0, h / 2, 0));
  g.add(mesh(new THREE.BoxGeometry(w * 1.02, h * 1.01, d * 0.16), r, 0, h / 2, 0));
  g.add(mesh(new THREE.BoxGeometry(w * 0.16, h * 1.01, d * 1.02), r, 0, h / 2, 0));
  for (const s of [-1, 1]) {
    const loop = mesh(new THREE.TorusGeometry(w * 0.16, w * 0.05, 8, 16), r, s * w * 0.13, h + w * 0.1, 0);
    loop.rotation.y = Math.PI / 2; loop.rotation.x = s * 0.5; loop.scale.set(1, 1, 0.6);
    g.add(loop);
  }
  g.add(sphere(w * 0.07, r, 0, h + w * 0.03, 0, 10));
  return g;
}

function makeHouse(w, d, h, color, env) {
  const g = new THREE.Group();
  const wall = std(color, 0.85);
  const roof = std(0x4a2a32, 0.8), snow = std(0xf4f8ff, 0.95);
  g.add(mesh(new THREE.BoxGeometry(w, h, d), wall, 0, h / 2, 0));
  const rh = w * 0.42;
  const tri = new THREE.Shape();
  tri.moveTo(-w / 2, 0); tri.lineTo(w / 2, 0); tri.lineTo(0, rh); tri.closePath();
  const pg = new THREE.ExtrudeGeometry(tri, { depth: d, bevelEnabled: false });
  pg.translate(0, h, -d / 2);
  g.add(new THREE.Mesh(pg, wall));
  const slope = Math.hypot(w / 2, rh);
  const ang = Math.atan2(rh, w / 2);
  for (const s of [-1, 1]) {
    const p = mesh(new THREE.BoxGeometry(slope + 0.3, 0.12, d + 0.35), roof, s * w / 4, h + rh / 2, 0);
    p.rotation.z = -s * ang; g.add(p);
    const sn = mesh(new THREE.BoxGeometry(slope + 0.32, 0.12, d + 0.4), snow, s * w / 4 - s * Math.sin(ang) * 0.1, h + rh / 2 + Math.cos(ang) * 0.11, 0);
    sn.rotation.z = -s * ang; g.add(sn);
  }
  g.add(mesh(new THREE.BoxGeometry(0.32, 0.7, 0.32), std(0x7a3a34, 0.9), w * 0.24, h + rh * 0.75, -d * 0.2));
  g.add(mesh(new THREE.BoxGeometry(0.4, 0.1, 0.4), snow, w * 0.24, h + rh * 0.75 + 0.38, -d * 0.2));
  // ドアとリース
  g.add(mesh(new THREE.BoxGeometry(w * 0.26, h * 0.5, 0.06), std(0x5a3322, 0.8), 0, h * 0.25, d / 2 + 0.02));
  g.add(sphere(0.035, std(0xffd34d, 0.3, 1, { envMap: env }), w * 0.08, h * 0.24, d / 2 + 0.07, 8));
  const wr = mesh(new THREE.TorusGeometry(w * 0.07, 0.035, 8, 20), std(0x1f7a45, 0.8), 0, h * 0.38, d / 2 + 0.07); g.add(wr);
  g.add(sphere(0.04, std(0xe8344e, 0.5), 0, h * 0.38 - w * 0.07, d / 2 + 0.09, 8));
  // 窓
  const windows = [];
  const wt = g.userData.wt;
  const addWin = (x, y, z, ry) => {
    const m = new THREE.MeshBasicMaterial({ map: wt, color: 0x1a2048, toneMapped: false });
    const p = mesh(new THREE.PlaneGeometry(0.42, 0.5), m, x, y, z);
    p.rotation.y = ry; g.add(p);
    windows.push(m);
  };
  g.userData.addWin = addWin;
  g.userData.windows = windows;
  g.userData.dims = { w, d, h, rh };
  return g;
}

// ---------- 本体 ----------
export class Christmas3D {
  constructor(canvas, overlay) {
    this.cv = canvas;
    this.ov = overlay;
    this.name = '';
    this.mode = 'idle';
    this.duration = DURATION;
    this.onEnd = null;
    this.q = 1;
    this.avgDt = 1 / 60;
    this.slowFor = 0;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.5, 1400);
    const pm = new THREE.PMREMGenerator(r);
    this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.tex = { glow: glowTex(), win: windowTex(), moon: moonTex(), lantern: lanternTex() };
    this.parts = new Particles(9000);
    this.scene.add(this.parts.points);
    this.textParts = new Particles(3400);
    this.scene.add(this.textParts.points);
    this.build();
    this.setupComposer();
    this.makeOverlay();
    if (new URLSearchParams(location.search).has('debug')) {
      this.dbg = document.createElement('div');
      this.dbg.style.cssText = 'position:fixed;left:6px;top:calc(6px + env(safe-area-inset-top));z-index:99;font:12px monospace;color:#0f0;background:rgba(0,0,0,.7);padding:4px 6px;border-radius:6px;pointer-events:none;white-space:pre-wrap;max-width:92vw';
      document.body.appendChild(this.dbg);
    }
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this._loop = this._loop.bind(this);
    // 3Dの画面がスマホに止められたとき（メモリ不足など）は2Dに切り替える
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      this.fail('lost');
    });
    // 止まっていないか見張る（2.5秒以上止まったら2Dに切り替え）
    setInterval(() => {
      if (this.mode === 'intro' && this.running && this.lastFrameAt && performance.now() - this.lastFrameAt > 2500) this.fail('stall');
    }, 500);
  }

  // 読み込み画面のあいだに、すべての描き方を準備しておく（途中で止まらないように）
  async warmup(onP = () => {}) {
    const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
    const shown = [this.team.group, this.bigGift, this.beams, this.ring, this.sky, this.village, this.tree, this.lasers, this.textBack, this.coreGlow, this.spark, ...this.lanterns.map((l) => l.g), ...this.flashes.map((f) => f.s)];
    const saved = shown.map((o) => o.visible);
    shown.forEach((o) => { o.visible = true; });
    this.skySphere.visible = true; this.moon.visible = true; this.moonGlow.visible = true;
    this.curtain.visible = false;
    this.conf.count = 4;
    this.textBack.material.opacity = 0.01;
    for (let i = 0; i < 40; i++) { this.parts.spawn(0, 8, 0, 0, 0, 0, 0.2, COLORS.gold, 0.1); this.textParts.spawn(0, 8, 0, 0, 0, 0, 0.2, COLORS.gold, 0.1); }
    this.parts.update(0.01, 0); this.textParts.update(0.01, 0);
    const c = this.camera;
    const gl = this.renderer.getContext();
    const px = new Uint8Array(4);
    const flush = () => { try { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } catch (e) { /* 無視 */ } };
    // 読み込み画面の後ろで、本当に表示した状態で準備する
    this.cv.style.transition = 'none';
    this.cv.style.opacity = '1';
    c.position.set(0, 4.6, 17); c.lookAt(0, 4.8, 0); c.updateMatrixWorld();
    onP(0.05);
    try {
      const rt = this.composer.renderTarget1;
      this.renderer.setRenderTarget(rt);
      if (this.renderer.compileAsync) await this.renderer.compileAsync(this.scene, c);
      else this.renderer.compile(this.scene, c);
      this.renderer.setRenderTarget(null);
    } catch (e) { console.warn(e); this.renderer.setRenderTarget(null); }
    onP(0.35);
    const views = [
      [[0, 4.6, 17], [0, 4.8, 0]], [[0, 6, 22], [0, 28, -60]], [[0, 6.6, 20.5], [0, 29, -60]], [[0, 7, 22], [0, 8, 0]],
      [[6, 5.6, 15], [0, 5.6, 0]], [[0, 4, 15], [0, 3.4, 4]], [[-8, 6, 10], [0, 4, 0]], [[8, 6, 10], [0, 4, 0]],
    ];
    for (let i = 0; i < views.length; i++) {
      const [p, l] = views[i];
      c.position.set(p[0], p[1], p[2]); c.lookAt(l[0], l[1], l[2]); c.updateMatrixWorld();
      if (i === 1) {
        // 爆発の瞬間と同じ状態も一度描いておく
        this.focus = new V3(0, 9.1, 10.4);
        this.flashSparks(200);
        this.flash(this.focus, 30, 0.6, [2.5, 2.2, 1.6]);
        this.parts.update(0.02, 0);
        for (const f of this.flashes) { f.s.visible = true; f.s.scale.setScalar(10); }
      }
      for (let k = 0; k < 2; k++) {
        this.composer.render(1 / 60);
        flush();
        await nextFrame();
      }
      onP(0.35 + (0.65 * (i + 1)) / views.length);
    }
    shown.forEach((o, i) => { o.visible = saved[i]; });
    this.conf.count = 0;
    this.textBack.material.opacity = 0;
    this.parts.clear(); this.textParts.clear();
    for (const f of this.flashes) { f.s.visible = false; f.t0 = -99; }
    this.renderer.setRenderTarget(null);
    this.renderer.clear();
    this.cv.style.opacity = '0';
    await nextFrame();
    this.cv.style.transition = '';
    onP(1);
  }

  prewarm() {
    try {
      const c = this.camera;
      const shown = [this.team.group, this.bigGift, this.beams, this.ring, this.sky, this.village, this.tree, this.lasers, ...this.lanterns.map((l) => l.g)];
      this.skySphere.visible = true; this.moon.visible = true; this.moonGlow.visible = true;
      shown.forEach((o) => { o.visible = true; });
      this.conf.count = 4;
      c.position.set(0, 4.6, 17); c.lookAt(0, 4.8, 0); c.updateMatrixWorld();
      this.composer.render(0.016);
      c.position.set(0, 6, 22); c.lookAt(0, 28, -60); c.updateMatrixWorld();
      this.composer.render(0.016);
      shown.forEach((o) => { o.visible = false; });
      this.conf.count = 0;
    } catch (e) { console.warn(e); }
  }

  flashSparks(n) {
    const P = this.parts, F = this.focus;
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, th = Math.random() * TAU, r = Math.sqrt(1 - u * u);
      const s = 3 + Math.pow(Math.random(), 0.6) * 16;
      const c = [COLORS.gold, COLORS.white, COLORS.gold, COLORS.orange, COLORS.pink][i % 5];
      P.spawn(F.x, F.y, F.z, r * Math.cos(th) * s, u * s, r * Math.sin(th) * s, 1.2 + Math.random() * 1.3, c, 0.18 + Math.random() * 0.14, 1.4, 1.6, HOT | CRACKLE | (i % 8 === 0 ? TRAIL : 0));
    }
  }

  setupComposer() {
    const r = this.renderer;
    const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: new URLSearchParams(location.search).has('nomsaa') ? 0 : 4 });
    this.composer = new EffectComposer(r, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    // 計算できない値（NaN）を取りのぞく。これがないとiPhoneで画面全体が真っ黒になる
    this.composer.addPass(new ShaderPass({
      uniforms: { tDiffuse: { value: null } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); bvec4 bad = notEqual(c, c); c = min(max(c, vec4(0.0)), vec4(60.0)); if (any(bad)) c = vec4(0.0, 0.0, 0.0, 1.0); gl_FragColor = c; }',
    }));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.62, 0.45, 1.0);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  resize() {
    const W = window.innerWidth, H = window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, this.q < 0.5 ? 1 : this.q < 1 ? 1.2 : 1.6);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(W, H, false);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(W, H);
    this.camera.aspect = W / H;
    this.portrait = H > W;
    this.camera.fov = this.portrait ? 62 : 46;
    this.camera.updateProjectionMatrix();
    const scale = (H * pr) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    this.parts.mat.uniforms.uScale.value = scale;
    this.textParts.mat.uniforms.uScale.value = scale;
    if (this.decoUni) this.decoUni.uScale.value = scale;
    this.snowMat.uniforms.uScale.value = scale;
    this.starMat.uniforms.uScale.value = scale;
    this.lightUni.uScale.value = scale;
    this.W = W; this.H = H;
  }

  // ---------- 世界を作る ----------
  build() {
    const S = this.scene, env = this.env, R = rng(1225);
    S.fog = new THREE.FogExp2(0x0d1838, 0.011);
    this.world = new THREE.Group();
    S.add(this.world);

    // 光
    this.hemi = new THREE.HemisphereLight(0x7d93d6, 0x262c4a, 0.55);
    S.add(this.hemi);
    this.moonDir = new V3(0.08, 0.3, -0.95).normalize();
    const ml = (this.moonLight = new THREE.DirectionalLight(0xb5c8ff, 0.75));
    ml.position.copy(this.moonDir).multiplyScalar(50).add(new V3(-20, 0, 40));
    S.add(ml);
    this.treeLight = new THREE.PointLight(0xffb060, 0, 20, 1.6);
    this.treeLight.position.set(0, 3.2, 7);
    S.add(this.treeLight);
    this.fwLight = new THREE.PointLight(0xffffff, 0, 90, 1.1);
    S.add(this.fwLight);
    this.boxLight = new THREE.PointLight(0xffd890, 0, 16, 1.3);
    S.add(this.boxLight);

    // 空
    this.sky = new THREE.Group();
    S.add(this.sky);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(0x030716) }, mid: { value: new THREE.Color(0x0e1b4a) }, bot: { value: new THREE.Color(0x34417e) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.15 ? mix(mid, top, smoothstep(0.15, 0.8, h)) : mix(bot, mid, smoothstep(-0.05, 0.15, h)); gl_FragColor = vec4(c, 1.0); }',
    });
    this.skySphere = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), skyMat);
    this.sky.add(this.skySphere);
    // 星
    const ns = 2200, sp = new Float32Array(ns * 3), sph = new Float32Array(ns), ssz = new Float32Array(ns);
    for (let i = 0; i < ns; i++) {
      const u = R() * TAU, v = 0.04 + R() * 0.96;
      const r = 520;
      const y = v, rr = Math.sqrt(1 - y * y);
      sp[i * 3] = Math.cos(u) * rr * r; sp[i * 3 + 1] = y * r; sp[i * 3 + 2] = Math.sin(u) * rr * r;
      sph[i] = R() * TAU; ssz[i] = R() < 0.06 ? 4 + R() * 3 : 1.4 + R() * 1.8;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    sg.setAttribute('phase', new THREE.BufferAttribute(sph, 1));
    sg.setAttribute('size', new THREE.BufferAttribute(ssz, 1));
    this.starMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uScale: { value: 400 }, uAlpha: { value: 1 } }, fog: false,
      vertexShader: 'attribute float phase; attribute float size; uniform float uTime; uniform float uScale; varying float vA; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vA = 0.55 + 0.45*sin(uTime*(1.0+fract(phase)*2.5)+phase*7.0); gl_PointSize = size * uScale * 0.0042; gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'varying float vA; uniform float uAlpha; void main(){ float d = length(gl_PointCoord-0.5); float a = 1.0 - smoothstep(0.0,0.5,d); a = a*a; gl_FragColor = vec4(vec3(1.0,0.97,0.9)*a*vA*1.6*uAlpha, 1.0); }',
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    });
    this.starPoints = new THREE.Points(sg, this.starMat);
    this.sky.add(this.starPoints);
    // 月
    const mpos = this.moonDir.clone().multiplyScalar(400);
    const moonMat = new THREE.MeshBasicMaterial({ map: this.tex.moon, color: new THREE.Color(1.15, 1.1, 1.0), fog: false, toneMapped: false });
    this.moon = mesh(new THREE.SphereGeometry(30, 32, 20), moonMat, mpos.x, mpos.y, mpos.z);
    this.moon.lookAt(0, 0, 0);
    this.sky.add(this.moon);
    const mg = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.glow, color: new THREE.Color(0.45, 0.4, 0.28), blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    mg.position.copy(mpos); mg.scale.setScalar(200); this.sky.add(mg);
    this.moonGlow = mg;
    // オーロラ
    this.auroraMats = [];
    for (let k = 0; k < 2; k++) {
      const geo = new THREE.PlaneGeometry(1, 1, 160, 1);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5;
        const th = (u - 0.5) * 2.2 + k * 0.4 - 0.2;
        const rr = 470 + Math.sin(u * 9 + k) * 30;
        p.setXYZ(i, Math.sin(th) * rr, 90 + k * 30 + v * (130 - k * 20) + Math.sin(u * 6 + k) * 18, -Math.cos(th) * rr);
      }
      const am = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, c1: { value: new THREE.Color(k ? 0x30d0ff : 0x40ffb0) }, c2: { value: new THREE.Color(k ? 0xc060ff : 0x7a50ff) } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: 'varying vec2 vUv; uniform float uTime; uniform float uAlpha; uniform vec3 c1; uniform vec3 c2; void main(){ float x = vUv.x; float v = vUv.y; float fold = sin(x*9.0 - uTime*0.35)*0.06 + sin(x*23.0 + uTime*0.5)*0.025; float vv = v + fold; float n = 0.5+0.5*sin(x*38.0+uTime*0.7+sin(x*9.0-uTime*0.4)*2.0); n *= 0.55+0.45*sin(x*13.0-uTime*0.5); float rays = 0.55 + 0.45*sin(x*260.0 + sin(x*31.0+uTime*0.8)*4.0); rays *= 0.75 + 0.25*sin(x*610.0 - uTime*1.3); float edge = smoothstep(0.0,0.06,vv) * (1.0 + 1.4*exp(-vv*14.0)); float f = edge*pow(clamp(1.0-vv,0.0,1.0),1.4); vec3 c = mix(c1*1.25, c2, smoothstep(0.15,0.9,vv)); gl_FragColor = vec4(c*n*rays*f*uAlpha*1.05, 1.0); }',
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false,
      });
      this.auroraMats.push(am);
      const amesh = new THREE.Mesh(geo, am);
      (this.auroraMeshes = this.auroraMeshes || []).push(amesh);
      this.sky.add(amesh);
    }

    // 地面
    const gg = new THREE.PlaneGeometry(500, 500, 140, 140);
    gg.rotateX(-Math.PI / 2);
    const gp = gg.attributes.position;
    for (let i = 0; i < gp.count; i++) {
      const x = gp.getX(i), z = gp.getZ(i);
      const r = Math.hypot(x, z);
      const hill = Math.sin(x * 0.05) * Math.cos(z * 0.045) * 3 + Math.sin(x * 0.11 + z * 0.07) * 1.2 + Math.max(0, r - 60) * 0.08;
      gp.setY(i, hill * clamp((r - 16) / 20) + Math.sin(x * 0.7 + z * 0.9) * 0.05);
    }
    gg.computeVertexNormals();
    this.village = new THREE.Group();
    this.world.add(this.village);
    this.village.add(new THREE.Mesh(gg, std(0xd8e2f6, 0.95)));
    // 雪のきらめき
    const ng = 600, gpos = new Float32Array(ng * 3), gph = new Float32Array(ng), gsz = new Float32Array(ng);
    for (let i = 0; i < ng; i++) {
      const a = R() * TAU, r = 2 + Math.pow(R(), 0.7) * 22;
      gpos[i * 3] = Math.sin(a) * r; gpos[i * 3 + 1] = 0.05; gpos[i * 3 + 2] = Math.cos(a) * r;
      gph[i] = R() * TAU; gsz[i] = 0.5 + R() * 0.8;
    }
    const glg = new THREE.BufferGeometry();
    glg.setAttribute('position', new THREE.BufferAttribute(gpos, 3));
    glg.setAttribute('phase', new THREE.BufferAttribute(gph, 1));
    glg.setAttribute('size', new THREE.BufferAttribute(gsz, 1));
    this.glintMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uScale: { value: 400 } },
      vertexShader: 'attribute float phase; attribute float size; uniform float uTime; varying float vA; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); float s = sin(uTime*2.0+phase*9.0); vA = smoothstep(0.75,1.0,s); gl_PointSize = size*60.0/max(0.5,-mv.z); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'varying float vA; void main(){ vec2 p = gl_PointCoord-0.5; float c = max(0.0, 1.0-abs(p.x)*12.0)*max(0.0,1.0-abs(p.y)*2.2) + max(0.0,1.0-abs(p.y)*12.0)*max(0.0,1.0-abs(p.x)*2.2); gl_FragColor = vec4(vec3(2.0)*c*vA, 1.0); }',
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    });
    this.glintPoints = new THREE.Points(glg, this.glintMat);
    this.village.add(this.glintPoints);

    // 森（遠くのモミの木）
    const coneG = new THREE.ConeGeometry(1, 1, 8);
    coneG.translate(0, 0.5, 0);
    const forest = new THREE.InstancedMesh(coneG, std(0x123d2a, 0.9), 520);
    const snowTips = new THREE.InstancedMesh(coneG, std(0xe8f0ff, 0.9), 520);
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion();
    let fi = 0;
    while (fi < 520) {
      const a = (R() - 0.5) * 4.2, r = 24 + Math.pow(R(), 0.8) * 70;
      const x = Math.sin(a) * r, z = -Math.cos(a) * r;
      if (z > 10) continue;
      const h = 3 + R() * 5, w = h * 0.32;
      const y = Math.sin(x * 0.05) * Math.cos(z * 0.045) * 3 + Math.sin(x * 0.11 + z * 0.07) * 1.2 + Math.max(0, r - 60) * 0.08;
      m4.compose(new V3(x, y - 0.2, z), q4, new V3(w, h, w)); forest.setMatrixAt(fi, m4);
      m4.compose(new V3(x, y - 0.2 + h * 0.62, z), q4, new V3(w * 0.42, h * 0.38, w * 0.42)); snowTips.setMatrixAt(fi, m4);
      fi++;
    }
    this.village.add(forest, snowTips);

    // 家
    this.windowMats = [];
    const houseCols = [0xc0504d, 0x3d7d78, 0xe9d7a6, 0x4a68a8, 0x79b393, 0xd98a9b, 0xb07a4a];
    const spots = [];
    for (let i = 0; i < 7; i++) { const a = -1.1 + i * 0.37; spots.push([Math.sin(a) * 11.5, -Math.cos(a) * 11.5, -a, 1]); }
    spots.push([-8.6, 3.2, 1.05, 1], [8.6, 3.2, -1.05, 1], [-12.5, -3.5, 1.2, 1], [12.5, -3.5, -1.2, 1]);
    for (let i = 0; i < 7; i++) { const a = -1.0 + i * 0.34 + 0.15; spots.push([Math.sin(a) * 19, -Math.cos(a) * 19, -a, 0.8]); }
    this.roofBulbs = [];
    spots.forEach(([x, z, ry, sc], i) => {
      const w = (2.0 + R() * 0.9) * sc, d = (2.0 + R() * 0.8) * sc, h = (1.7 + R() * 0.8) * sc;
      const house = makeHouse(w, d, h, houseCols[i % houseCols.length], env);
      house.userData.wt = this.tex.win;
      house.position.set(x, 0, z);
      house.rotation.y = ry;
      const { rh } = house.userData.dims;
      const wins = [];
      const add = (wx, wy, wz, wry) => {
        const m = new THREE.MeshBasicMaterial({ map: this.tex.win, color: 0x141a3c, toneMapped: false });
        const p = mesh(new THREE.PlaneGeometry(0.4 * sc, 0.5 * sc), m, wx, wy, wz);
        p.rotation.y = wry; house.add(p);
        wins.push(m);
        this.windowMats.push({ m, on: T.win + R() * 1.8 });
      };
      add(-w * 0.32, h * 0.62, d / 2 + 0.02, 0); add(w * 0.32, h * 0.62, d / 2 + 0.02, 0);
      add(0, h + rh * 0.4, d / 2 + 0.02, 0);
      add(w / 2 + 0.02, h * 0.6, 0, Math.PI / 2); add(-w / 2 - 0.02, h * 0.6, 0, -Math.PI / 2);
      // 屋根の電飾の位置
      for (let k = 0; k <= 8; k++) {
        const u = k / 8;
        for (const s of [-1, 1]) {
          const lx = s * (w / 2 + 0.12) * (1 - u), ly = h - 0.05 + rh * u;
          this.roofBulbs.push(house.localToWorld ? { house, p: new V3(lx, ly, d / 2 + 0.2), i: k } : null);
        }
      }
      this.village.add(house);
      if (i < 7) { house.updateMatrixWorld(true); (this.houseTops = this.houseTops || []).push(house.localToWorld(new V3(0, h + rh * 0.55, d / 2 + 0.25))); }
    });
    this.village.updateMatrixWorld(true);
    const bulbG = new THREE.SphereGeometry(0.055, 8, 6);
    this.bulbs = new THREE.InstancedMesh(bulbG, new THREE.MeshBasicMaterial({ toneMapped: false }), this.roofBulbs.length);
    this.roofBulbs.forEach((b, i) => {
      const wp = b.house.localToWorld(b.p.clone());
      m4.compose(wp, q4, new V3(1, 1, 1));
      this.bulbs.setMatrixAt(i, m4);
      this.bulbs.setColorAt(i, new THREE.Color(0, 0, 0));
    });
    this.village.add(this.bulbs);

    // ツリー
    this.buildTree(R);

    // 雪だるま
    this.snowman = this.buildSnowman();
    this.snowman.position.set(4.7, 0, 4.0);
    this.snowman.rotation.y = -0.45;
    this.village.add(this.snowman);

    // プレゼント
    const gc = [[0xe8344e, 0xffd34d], [0x2e9c5e, 0xffffff], [0x3d6fd6, 0xffd34d], [0xf3c13a, 0xd0213a], [0xb04ad6, 0xffffff], [0xffffff, 0xe8344e]];
    this.gifts = [];
    for (let i = 0; i < 12; i++) {
      const w = 0.45 + R() * 0.35, h = 0.35 + R() * 0.35;
      const m = makeGift(w, h, w * (0.8 + R() * 0.4), gc[i % 6][0], gc[i % 6][1], env);
      const a = -1.6 + (i / 11) * 3.2 + (R() - 0.5) * 0.2;
      const r = 3.7 + R() * 1.2;
      const gift = { m, tx: Math.sin(a) * r, tz: Math.cos(a) * r, ry: R() * TAU, ts: i < 4 ? null : T.gift + (i - 4) * 0.36, spin: (R() - 0.5) * 8, launch: null };
      m.visible = false;
      this.village.add(m);
      this.gifts.push(gift);
    }

    // サンタ（2組：1回目の遠景用と、ツリーを回る用）
    this.team = this.buildTeam();
    this.world.add(this.team.group);
    this.reins = new THREE.Line(new THREE.BufferGeometry().setFromPoints(new Array(6).fill(0).map(() => new V3())), new THREE.LineBasicMaterial({ color: 0xffd27a }));
    this.reins.frustumCulled = false;
    this.world.add(this.reins);

    // 巨大プレゼント
    this.buildBigGift();

    // サーチライト
    this.searchMats = [];
    this.searchlights = [];
    const sgeo = new THREE.ConeGeometry(5, 50, 32, 1, true);
    sgeo.rotateX(Math.PI);
    sgeo.translate(0, 25, 0);
    [[-7, -16, 0xfff0c0], [-15, -12, 0xff9ad8], [7, -16, 0x9adfff], [15, -12, 0xfff0c0]].forEach(([x, z, c], i) => {
      const m = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(c) }, uAlpha: { value: 0 } },
        vertexShader: 'varying float vH; varying vec3 vN; varying vec3 vV; void main(){ vH = position.y/50.0; vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
        fragmentShader: 'uniform vec3 uColor; uniform float uAlpha; varying float vH; varying vec3 vN; varying vec3 vV; void main(){ float e = pow(abs(dot(vN, vV)), 1.6); float a = pow(clamp(1.0-vH,0.0,1.0), 1.8)*e*uAlpha; gl_FragColor = vec4(uColor*a*0.5, 1.0); }',
        blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, side: THREE.DoubleSide,
      });
      const cone = new THREE.Mesh(sgeo, m);
      cone.position.set(x, 0.5, z);
      this.searchMats.push(m);
      this.searchlights.push(cone);
      this.village.add(cone);
    });

    // ランタン
    this.lanterns = [];
    for (let i = 0; i < 14; i++) {
      const sp2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.lantern, color: new THREE.Color(1.6, 1.4, 1.1), toneMapped: false, transparent: true, depthWrite: false }));
      sp2.scale.set(0.55, 0.8, 1);
      const gl2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.glow, color: new THREE.Color(0.6, 0.32, 0.1), blending: THREE.AdditiveBlending, depthWrite: false }));
      gl2.scale.setScalar(1.6);
      const grp = new THREE.Group();
      grp.add(gl2, sp2);
      grp.visible = false;
      const a = (R() - 0.5) * 2.6, r = 8 + R() * 14;
      this.lanterns.push({ g: grp, x: Math.sin(a) * r, z: -Math.cos(a) * r, delay: R() * 9, vy: 1.1 + R() * 0.9, ph: R() * TAU });
      this.world.add(grp);
    }

    // 光るスプライト（爆発の光、星の光など）
    this.flashes = [];
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.glow, color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      s.visible = false;
      this.world.add(s);
      this.flashes.push({ s, t0: -99, dur: 0.4, size: 10, col: new THREE.Color() });
    }
    this.coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.glow, color: new THREE.Color(2.0, 1.4, 0.6), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.world.add(this.coreGlow);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 1.6, 0.9), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    this.ring.visible = false;
    this.world.add(this.ring);

    // 雪
    const nSnow = 2600, spos = new Float32Array(nSnow * 3), sv = new Float32Array(nSnow * 2);
    for (let i = 0; i < nSnow; i++) {
      spos[i * 3] = (R() - 0.5) * 60; spos[i * 3 + 1] = R() * 40; spos[i * 3 + 2] = (R() - 0.5) * 60 - 5;
      sv[i * 2] = 0.8 + R() * 1.2; sv[i * 2 + 1] = R() * TAU;
    }
    const sng = new THREE.BufferGeometry();
    sng.setAttribute('position', new THREE.BufferAttribute(spos, 3));
    sng.setAttribute('sv', new THREE.BufferAttribute(sv, 2));
    this.snowMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uScale: { value: 400 }, uAlpha: { value: 0 }, uCam: { value: new V3() } },
      vertexShader: 'attribute vec2 sv; uniform float uTime; uniform float uScale; uniform vec3 uCam; varying float vA; void main(){ vec3 p = position; p.y = mod(p.y - uTime*sv.x, 40.0); p.x += sin(uTime*0.6+sv.y)*0.8 + uTime*0.3; p.x = mod(p.x - uCam.x + 30.0, 60.0) - 30.0 + uCam.x; p.z = mod(p.z - uCam.z + 30.0, 60.0) - 30.0 + uCam.z; p.y += uCam.y - 14.0; vec4 mv = modelViewMatrix*vec4(p,1.0); vA = smoothstep(0.0, 3.0, -mv.z); gl_PointSize = (0.05 + 0.04*fract(sv.y)) * uScale / max(0.3,-mv.z); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'uniform float uAlpha; varying float vA; void main(){ float d = length(gl_PointCoord-0.5); float a = 1.0 - smoothstep(0.1,0.5,d); gl_FragColor = vec4(vec3(0.95,0.97,1.0)*a*0.9*uAlpha*vA, 1.0); }',
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    });
    const snow = new THREE.Points(sng, this.snowMat);
    snow.frustumCulled = false;
    S.add(snow);
    this.snowPoints = snow;

    // 紙吹雪
    const nc = 420;
    this.conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.09), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), nc);
    this.conf.frustumCulled = false;
    this.confData = [];
    const ccols = [0xff4d6d, 0xffd166, 0x06d6a0, 0x4cc9f0, 0xffffff, 0xf72585, 0xffb703];
    for (let i = 0; i < nc; i++) {
      this.conf.setColorAt(i, new THREE.Color(ccols[i % ccols.length]));
      this.confData.push({ p: new V3(), v: new V3(), ax: new V3(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), ang: R() * TAU, spin: 4 + R() * 10, ph: R() * TAU, alive: false });
    }
    this.conf.count = 0;
    this.world.add(this.conf);

    this.textBack = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.glow, color: 0x02030c, transparent: true, opacity: 0, depthWrite: false }));
    this.world.add(this.textBack);
    this.buildDeco(R);
    this.fixNormals();
    // 最初の真っ黒な時間に、裏で全部描いておくための黒い幕
    this.curtain = new THREE.Mesh(new THREE.SphereGeometry(30, 16, 12), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide, fog: false, depthWrite: true }));
    this.curtain.renderOrder = -10;
    this.curtain.frustumCulled = false;
    S.add(this.curtain);
    // 「Ho Ho Ho!」用
    this.tmpV = new V3();
  }

  // 面の向き（法線）のデータに壊れた値があれば直す（iPhoneでの点線・真っ黒の原因）
  fixNormals() {
    let fixed = 0;
    this.scene.traverse((o) => {
      const n = o.geometry && o.geometry.attributes && o.geometry.attributes.normal;
      if (!n || o.userData.normalsFixed) return;
      for (let i = 0; i < n.count; i++) {
        const x = n.getX(i), y = n.getY(i), z = n.getZ(i);
        const l = Math.hypot(x, y, z);
        if (!Number.isFinite(l) || l < 1e-5) {
          const py = o.geometry.attributes.position.getY(i);
          n.setXYZ(i, 0, py >= 0 ? 1 : -1, 0);
          fixed++;
          (this.fixedTypes = this.fixedTypes || new Set()).add(o.geometry.type + (o.parent && o.parent.parent ? '' : ''));
        } else if (Math.abs(l - 1) > 1e-3) {
          n.setXYZ(i, x / l, y / l, z / l);
        }
      }
      n.needsUpdate = true;
      o.userData.normalsFixed = true;
    });
    this.normalsFixed = fixed;
  }

  buildTree(R) {
    const tree = (this.tree = new THREE.Group());
    this.village.add(tree);
    tree.add(mesh(new THREE.CylinderGeometry(0.32, 0.4, 1.1, 12), std(0x5a3622, 0.9), 0, 0.55, 0));
    const green = new THREE.Color(0x1c6b40), green2 = new THREE.Color(0x124d2e), white = new THREE.Color(0xf4f8ff);
    const tiers = 6;
    for (let k = 0; k < tiers; k++) {
      const rad = lerp(2.65, 0.75, k / (tiers - 1)), h = 1.9 - k * 0.08, y0 = 0.75 + k * 0.86;
      const geo = new THREE.ConeGeometry(rad, h, 40, 6);
      const p = geo.attributes.position;
      const cols = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const frac = (y + h / 2) / h;
        const a = Math.atan2(x, z);
        const wave = Math.sin(a * 11 + k * 1.7) * 0.5 + 0.5;
        const rf = 1 + (frac < 0.35 ? (0.35 - frac) * 0.25 * wave : 0);
        x *= rf; z *= rf;
        y -= frac < 0.2 ? wave * 0.12 * (0.2 - frac) * 5 : 0;
        p.setXYZ(i, x, y, z);
        const snowy = frac < 0.13 && wave > 0.25 ? 1 : frac > 0.13 && frac < 0.3 && Math.sin(a * 23 + k) > 0.6 ? 0.7 : 0;
        const c = green.clone().lerp(green2, Math.sin(a * 5 + k) * 0.5 + 0.5).lerp(white, snowy);
        cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      geo.computeVertexNormals();
      const m = mesh(geo, std(0xffffff, 0.85, 0, { vertexColors: true }), 0, y0 + h / 2, 0);
      tree.add(m);
    }
    const topY = 0.75 + (tiers - 1) * 0.86 + 1.5;
    this.treeTop = topY;
    const radAt = (y) => lerp(2.62, 0.12, clamp((y - 0.8) / (topY - 0.8)));
    // 電飾（USJみたいな光のショー。色の計算はスマホのGPUに任せる）
    const lp = [], lu = [], la = [], lr = [], lk = [];
    const addL = (x, y, z, kind) => {
      lp.push(x, y, z); lu.push(clamp((y - 0.8) / (topY - 0.8))); la.push(Math.atan2(x, z)); lr.push(R()); lk.push(kind);
    };
    const nSurf = Math.round(1300 * (this.q < 1 ? 0.6 : 1));
    for (let i = 0; i < nSurf; i++) {
      const f = 1 - Math.sqrt(R());
      const y = 0.9 + f * (topY - 1.1);
      const a = R() * TAU;
      const r = radAt(y) * 0.97 + 0.07;
      addL(Math.sin(a) * r, y - 0.05, Math.cos(a) * r, 0);
    }
    const strands = 30, per = 26;
    for (let s2 = 0; s2 < strands; s2++) {
      const a0 = (s2 / strands) * TAU;
      for (let k = 1; k <= per; k++) {
        const f = k / per;
        const y = topY + 0.1 - f * (topY - 0.7);
        const a = a0 + f * 0.35;
        const r = radAt(y) + 0.16 + Math.sin(f * Math.PI) * 0.12;
        addL(Math.sin(a) * r, y, Math.cos(a) * r, 1);
      }
    }
    for (let i = 0; i < 260; i++) {
      const f = 1 - Math.sqrt(R());
      const y = 0.9 + f * (topY - 1.1);
      const a = R() * TAU;
      const r = radAt(y) * 0.95 + 0.09;
      addL(Math.sin(a) * r, y, Math.cos(a) * r, 2);
    }
    const lgeo = new THREE.BufferGeometry();
    lgeo.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    lgeo.setAttribute('u', new THREE.Float32BufferAttribute(lu, 1));
    lgeo.setAttribute('ang', new THREE.Float32BufferAttribute(la, 1));
    lgeo.setAttribute('rnd', new THREE.Float32BufferAttribute(lr, 1));
    lgeo.setAttribute('kind', new THREE.Float32BufferAttribute(lk, 1));
    this.lightUni = {
      uTime: { value: 0 }, uOn: { value: -1 }, uScale: { value: 400 }, uW: { value: new THREE.Vector4(1, 0, 0, 0) },
      uGold: { value: 0 }, uFlash: { value: 0 }, uWarm: { value: 0 },
    };
    this.lightMat = new THREE.ShaderMaterial({
      uniforms: this.lightUni,
      vertexShader: `
        attribute float u; attribute float ang; attribute float rnd; attribute float kind;
        uniform float uTime; uniform float uOn; uniform float uScale; uniform vec4 uW; uniform float uGold; uniform float uFlash; uniform float uWarm;
        varying vec3 vC;
        vec3 hsv(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
        void main() {
          float on = step(u, uOn);
          float boost = 1.0 + 2.5 * exp(-18.0 * max(0.0, uOn - u));
          float tw = 0.55 + 0.45 * sin(uTime * (2.0 + rnd * 4.0) + rnd * 40.0);
          vec3 multi = mix(hsv(floor(rnd * 6.0) / 6.0), vec3(1.0, 0.8, 0.5), uWarm) * tw;
          vec3 rainbow = hsv(fract(u * 1.3 - uTime * 0.35 + ang / 6.2831)) * (0.75 + 0.25 * tw);
          float w = fract(u * 1.6 - uTime * 0.7);
          float wave = smoothstep(0.0, 0.08, w) * (1.0 - smoothstep(0.08, 0.3, w));
          vec3 waveC = mix(vec3(0.25, 0.55, 1.0), vec3(1.0, 0.35, 0.85), u) * (0.12 + wave * 1.8);
          float ch = mod(floor((ang + 3.1416) / 6.2831 * 16.0 + u * 10.0 + uTime * 4.0), 2.0);
          vec3 rg = (ch < 1.0 ? vec3(1.0, 0.12, 0.15) : vec3(0.15, 1.0, 0.3)) * (0.8 + 0.2 * tw);
          float sp = step(0.9, fract(rnd * 17.0 + uTime * 1.3));
          vec3 gold = vec3(1.0, 0.78, 0.35) * (0.55 + 1.6 * sp);
          vec3 c = multi * uW.x + rainbow * uW.y + waveC * uW.z + rg * uW.w + gold * uGold;
          if (kind > 1.5) {
            float g = step(0.985, fract(sin(rnd * 91.0 + floor(uTime * 8.0 + rnd * 20.0)) * 4375.5));
            c = vec3(2.5) * g;
          }
          vC = (c * 2.1 * boost + uFlash * vec3(2.2, 1.8, 1.0)) * on;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float size = kind > 1.5 ? 0.12 : kind > 0.5 ? 0.085 : 0.1;
          gl_PointSize = size * (0.8 + 0.4 * rnd) * uScale / max(0.2, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec3 vC;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = 1.0 - smoothstep(0.0, 0.5, d);
          float core = 1.0 - smoothstep(0.0, 0.16, d);
          gl_FragColor = vec4(vC * (a * a * 0.7 + core * 1.3), 1.0);
        }`,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    });
    this.treeLightPts = new THREE.Points(lgeo, this.lightMat);
    this.treeLightPts.frustumCulled = false;
    tree.add(this.treeLightPts);
    // 下からのカラーライト
    this.upMats = [];
    const ug = new THREE.ConeGeometry(1.6, 12, 24, 1, true);
    ug.rotateX(Math.PI);
    ug.translate(0, 6, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.4;
      const m = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(1, 1, 1) }, uAlpha: { value: 0 } },
        vertexShader: 'varying float vH; varying vec3 vN; varying vec3 vV; void main(){ vH = position.y/12.0; vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
        fragmentShader: 'uniform vec3 uColor; uniform float uAlpha; varying float vH; varying vec3 vN; varying vec3 vV; void main(){ float e = pow(abs(dot(vN,vV)),1.6); float a = pow(clamp(1.0-vH,0.0,1.0),1.6)*e*uAlpha; gl_FragColor = vec4(uColor*a, 1.0); }',
        blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, side: THREE.DoubleSide,
      });
      const c = new THREE.Mesh(ug, m);
      c.position.set(Math.sin(a) * 4.6, 0.1, Math.cos(a) * 4.6);
      c.rotation.set(Math.cos(a) * -0.45, 0, Math.sin(a) * 0.45);
      this.upMats.push(m);
      (this.upCones = this.upCones || []).push(c);
      this.village.add(c);
    }
    this.groundGlow = mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ map: this.tex.glow, color: 0x000000, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }), 0, 0.06, 0);
    this.groundGlow.rotation.x = -Math.PI / 2;
    this.village.add(this.groundGlow);
    // オーナメント
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion();
    const NO = 70;
    const orn = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 16, 12), std(0xffffff, 0.18, 0.75, { envMap: this.env, envMapIntensity: 1.4 }), NO);
    const oc = [0xe0233c, 0xffc94a, 0xffc94a, 0x3a7bd5, 0xe8e8f0, 0xb03ad6, 0xffc94a];
    for (let i = 0; i < NO; i++) {
      const y = 1.1 + R() * (topY - 2.2);
      const a = R() * TAU;
      const r = radAt(y) * 0.92 + 0.08;
      m4.compose(new V3(Math.sin(a) * r, y - 0.1, Math.cos(a) * r), q4, new V3(1, 1, 1).multiplyScalar(0.8 + R() * 0.5));
      orn.setMatrixAt(i, m4);
      orn.setColorAt(i, new THREE.Color(oc[i % oc.length]));
    }
    tree.add(orn);
    // ガーランド
    const gp = [];
    for (let i = 0; i <= 200; i++) {
      const u = 0.05 + (i / 200) * 0.85;
      const y = 0.9 + u * (topY - 1.4);
      const a = u * TAU * 4 + 1.3;
      const r = radAt(y) * 0.97 + 0.04;
      gp.push(new V3(Math.sin(a) * r, y, Math.cos(a) * r));
    }
    tree.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gp), 400, 0.035, 6), std(0xffcf5a, 0.3, 0.9, { envMap: this.env, envMapIntensity: 1.2, emissive: 0x3a2400 })));
    // 星
    const st = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.2 : 0.48, a = Math.PI / 2 + (i * Math.PI) / 5;
      if (i === 0) st.moveTo(Math.cos(a) * r, Math.sin(a) * r); else st.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    st.closePath();
    const sgeo = new THREE.ExtrudeGeometry(st, { depth: 0.12, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 });
    sgeo.translate(0, 0, -0.06);
    this.starMatT = std(0xffd24a, 0.25, 0.8, { envMap: this.env, emissive: 0xffb020, emissiveIntensity: 0 });
    this.star = mesh(sgeo, this.starMatT, 0, topY + 0.45, 0);
    this.star.scale.setScalar(1.6);
    tree.add(this.star);
    const rays = canvasTex(256, 256, (g2) => {
      g2.translate(128, 128);
      for (let i = 0; i < 16; i++) {
        g2.rotate(TAU / 16);
        const len = i % 2 ? 80 : 126;
        const gr = g2.createLinearGradient(0, 0, len, 0);
        gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(1, 'rgba(255,240,200,0)');
        g2.fillStyle = gr;
        g2.beginPath(); g2.moveTo(0, -4); g2.lineTo(len, 0); g2.lineTo(0, 4); g2.closePath(); g2.fill();
      }
    }, false);
    this.starRays = new THREE.Sprite(new THREE.SpriteMaterial({ map: rays, color: new THREE.Color(0, 0, 0), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.starRays.position.set(0, topY + 0.45, 0.15);
    this.starRays.scale.setScalar(5);
    tree.add(this.starRays);
    this.starGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.glow, color: new THREE.Color(2.0, 1.5, 0.6), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.starGlow.position.set(0, topY + 0.45, 0.1);
    this.starGlow.scale.setScalar(0.01);
    tree.add(this.starGlow);
    this.spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.glow, color: new THREE.Color(2.4, 2.2, 1.6), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.spark.visible = false;
    tree.add(this.spark);
    this.radAt = radAt;
  }

  buildSnowman() {
    const g = new THREE.Group();
    const snow = std(0xf6f9ff, 0.95), coal = std(0x151515, 0.4), stick = std(0x5a3a1e, 0.9);
    g.add(sphere(0.78, snow, 0, 0.72, 0, 28), sphere(0.57, snow, 0, 1.78, 0, 24), sphere(0.42, snow, 0, 2.55, 0, 24));
    for (const s of [-1, 1]) g.add(sphere(0.055, coal, s * 0.14, 2.65, 0.37, 10));
    for (let i = 0; i < 5; i++) { const a = -0.5 + i * 0.25; g.add(sphere(0.035, coal, Math.sin(a) * 0.2, 2.45 - Math.cos(a) * 0.05 + Math.abs(a) * 0.08, 0.38, 8)); }
    for (let i = 0; i < 3; i++) g.add(sphere(0.06, coal, 0, 1.55 + i * 0.22, 0.55 - Math.abs(i - 1) * 0.04, 10));
    const carrot = mesh(new THREE.ConeGeometry(0.07, 0.42, 12), std(0xf07a1a, 0.6), 0, 2.55, 0.6); carrot.rotation.x = Math.PI / 2; g.add(carrot);
    for (const s of [-1, 1]) g.add(sphere(0.06, std(0xff9aa8, 0.9), s * 0.27, 2.5, 0.3, 10));
    const scarfMat = std(0xd6233c, 0.85);
    const scarf = mesh(new THREE.TorusGeometry(0.42, 0.1, 10, 28), scarfMat, 0, 2.18, 0); scarf.rotation.x = Math.PI / 2; g.add(scarf);
    const tail = mesh(new THREE.BoxGeometry(0.18, 0.5, 0.06), scarfMat, 0.2, 1.9, 0.38); tail.rotation.z = 0.25; g.add(tail);
    const hatMat = std(0x1c1c26, 0.6);
    g.add(mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.05, 24), hatMat, 0, 2.88, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.45, 24), hatMat, 0, 3.12, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.305, 0.305, 0.08, 24), std(0xd6233c, 0.6), 0, 2.96, 0));
    g.add(cylBetween(new V3(-0.5, 1.9, 0), new V3(-1.15, 2.35, 0), 0.04, stick));
    const arm = new THREE.Group(); arm.position.set(0.5, 1.95, 0); g.add(arm);
    arm.add(cylBetween(new V3(0, 0, 0), new V3(0.7, 0.35, 0), 0.04, stick));
    arm.add(cylBetween(new V3(0.5, 0.25, 0), new V3(0.62, 0.48, 0), 0.03, stick));
    g.userData.arm = arm;
    return g;
  }

  buildTeam() {
    const group = new THREE.Group();
    const deer = [];
    for (let i = 0; i < 5; i++) { const d = makeReindeer(i === 0, this.env); group.add(d); deer.push(d); }
    const sleigh = makeSleigh(this.env);
    group.add(sleigh);
    group.visible = false;
    return { group, deer, sleigh };
  }

  buildBigGift() {
    const g = (this.bigGift = new THREE.Group());
    const env = this.env;
    const red = std(0xd0182f, 0.4, 0.05, { envMap: env, envMapIntensity: 0.6 });
    const gold = std(0xffcc4d, 0.25, 0.9, { envMap: env, envMapIntensity: 1.4 });
    const W = 2.3, H = 1.55;
    g.add(mesh(new THREE.BoxGeometry(W, H, W), red, 0, H / 2, 0));
    g.add(mesh(new THREE.BoxGeometry(W * 1.01, H * 1.005, W * 0.16), gold, 0, H / 2, 0));
    g.add(mesh(new THREE.BoxGeometry(W * 0.16, H * 1.005, W * 1.01), gold, 0, H / 2, 0));
    const inner = mesh(new THREE.PlaneGeometry(W * 0.96, W * 0.96), new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0), toneMapped: false }), 0, H - 0.02, 0);
    inner.rotation.x = -Math.PI / 2;
    g.add(inner);
    this.bigInner = inner.material;
    const lid = (this.bigLid = new THREE.Group());
    lid.position.y = H;
    g.add(lid);
    lid.add(mesh(new THREE.BoxGeometry(W * 1.08, 0.38, W * 1.08), red, 0, 0.19, 0));
    lid.add(mesh(new THREE.BoxGeometry(W * 1.09, 0.385, W * 0.16), gold, 0, 0.19, 0));
    lid.add(mesh(new THREE.BoxGeometry(W * 0.16, 0.385, W * 1.09), gold, 0, 0.19, 0));
    for (const s of [-1, 1]) {
      const loop = mesh(new THREE.TorusGeometry(0.42, 0.13, 12, 28), gold, s * 0.36, 0.62, 0);
      loop.rotation.y = Math.PI / 2; loop.rotation.x = s * 0.55; loop.scale.set(1, 1, 0.55);
      lid.add(loop);
    }
    lid.add(sphere(0.2, gold, 0, 0.48, 0, 16));
    g.position.set(0, 0, 5.9);
    g.visible = false;
    this.village.add(g);
    // 光の柱
    this.beamMats = [];
    const bg = new THREE.ConeGeometry(0.9, 14, 24, 1, true);
    bg.rotateX(Math.PI);
    bg.translate(0, 7, 0);
    this.beams = new THREE.Group();
    for (let i = 0; i < 7; i++) {
      const m = new THREE.ShaderMaterial({
        uniforms: { uAlpha: { value: 0 } },
        vertexShader: 'varying float vH; varying vec3 vN; varying vec3 vV; void main(){ vH = position.y/14.0; vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
        fragmentShader: 'uniform float uAlpha; varying float vH; varying vec3 vN; varying vec3 vV; void main(){ float e = pow(abs(dot(vN,vV)),1.5); float a = pow(clamp(1.0-vH,0.0,1.0),1.5)*e*uAlpha; gl_FragColor = vec4(vec3(2.2,1.8,1.0)*a, 1.0); }',
        blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, side: THREE.DoubleSide,
      });
      const b = new THREE.Mesh(bg, m);
      b.rotation.z = (i - 3) * 0.22;
      b.rotation.x = (i % 2 ? 0.15 : -0.15);
      b.scale.set(0.6 + (i % 3) * 0.25, 1, 0.6 + (i % 3) * 0.25);
      this.beamMats.push(m);
      this.beams.add(b);
    }
    this.beams.position.set(0, H, 5.9);
    this.beams.visible = false;
    this.village.add(this.beams);
    this.bigH = H;
  }

  makeOverlay() {
    const ov = this.ov;
    ov.innerHTML = `
      <div class="x3-t1">Once upon a Christmas night</div>
      <div class="x3-t2">Merry Christmas</div>
      <div class="x3-t3"></div>
      <div class="x3-ho">Ho Ho Ho!</div>
      <div class="x3-flash"></div>`;
    this.el = {
      t1: ov.querySelector('.x3-t1'), t2: ov.querySelector('.x3-t2'), t3: ov.querySelector('.x3-t3'),
      ho: ov.querySelector('.x3-ho'), flash: ov.querySelector('.x3-flash'),
    };
  }

  setName(n) {
    this.name = n || '';
    const line = this.name ? `${this.name}へ` : 'Happy Holidays';
    this.el.t3.classList.toggle('script', !this.name);
    this.el.t3.innerHTML = '';
    Array.from(line).forEach((c, i) => {
      const s = document.createElement('span');
      s.textContent = c;
      s.style.animationDelay = `${i * Math.min(0.09, 1.2 / line.length)}s`;
      this.el.t3.appendChild(s);
    });
  }

  // ---------- 再生 ----------
  start(offset = 0) {
    this.parts.clear();
    this.textParts.clear();
    this.textQueue = null;
    for (const g of this.gifts) { g.launch = null; g.m.visible = false; }
    for (const c of this.confData) c.alive = false;
    this.conf.count = 0;
    this.fired = new Set();
    this.skipAt = null;
    this.ended = false;
    this.maxDt = 0;
    // 前回見つけた犯人の部品は、最初から消しておく
    if (this.diag) { this.kill = new Set(this.diag.split(',')); this.diagDone = true; } else { this.kill = null; this.diagDone = false; }
    this.nextCheck = 0;
    this.lastFrameAt = 0;
    this.t0 = performance.now() - offset * 1000;
    this.last = performance.now();
    this.t = offset;
    this.mode = 'intro';
    // 1フレーム描いてから表示する
    this.update(offset, 1 / 60);
    this.composer.render(1 / 60);
    this.cv.style.opacity = '1';
    this.ov.style.opacity = '1';
    for (const k of ['t1', 't2', 't3', 'ho']) this.el[k].classList.remove('on');
    this.nextMeteor = 0;
    // 開始位置より前のイベントは済んだことにする
    for (const f of this.fwList()) if (f[0] < offset - 2.5) this.fired.add('fw' + f[0]);
    if (!this.running) { this.running = true; requestAnimationFrame(this._loop); }
  }
  skip() { if (this.mode === 'intro' && this.skipAt === null) this.skipAt = this.t; }

  // 画面の明るさ（真っ黒かどうか）を調べる
  brightness() {
    const gl = this.renderer.getContext();
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const px = new Uint8Array(4);
    let maxv = 0;
    for (const [fx, fy] of [[0.5, 0.5], [0.2, 0.7], [0.8, 0.7], [0.5, 0.85], [0.3, 0.3], [0.7, 0.3], [0.5, 0.15], [0.1, 0.5]]) {
      gl.readPixels(Math.floor(w * fx), Math.floor(h * fy), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      maxv = Math.max(maxv, px[0], px[1], px[2]);
    }
    return maxv;
  }

  // 消して試す部品の一覧
  killList() {
    return [
      ['bloom', () => { this.bloom.enabled = false; }, () => { this.bloom.enabled = this.q >= 0.5; }],
      ['aurora', () => this.auroraMeshes.forEach((m) => { m.visible = false; }), () => this.auroraMeshes.forEach((m) => { m.visible = true; })],
      ['parts', () => { this.parts.points.visible = false; }, () => { this.parts.points.visible = true; }],
      ['text', () => { this.textParts.points.visible = false; }, () => { this.textParts.points.visible = true; }],
      ['deco', () => { this.deco.visible = false; this.flakes.forEach((f) => { f.visible = false; }); }, () => { this.deco.visible = true; this.flakes.forEach((f) => { f.visible = true; }); }],
      ['uplight', () => this.upCones.forEach((c) => { c.visible = false; }), () => this.upCones.forEach((c) => { c.visible = true; })],
      ['search', () => this.searchlights.forEach((c) => { c.visible = false; }), () => {}],
      ['flash', () => { this.flashes.forEach((f) => { f.s.visible = false; }); this.ring.visible = false; this.coreGlow.visible = false; }, () => {}],
      ['snow', () => { this.snowPoints.visible = false; }, () => { this.snowPoints.visible = true; }],
      ['stars', () => { this.starPoints.visible = false; }, () => { this.starPoints.visible = true; }],
      ['glint', () => { this.glintPoints.visible = false; }, () => { this.glintPoints.visible = true; }],
      ['moon', () => { this.moon.visible = false; this.moonGlow.visible = false; }, () => {}],
      ['lights', () => { this.treeLight.intensity = 0; this.fwLight.intensity = 0; this.boxLight.intensity = 0; }, () => {}],
      ['sky', () => { this.skySphere.visible = false; }, () => {}],
      ['lanterns', () => this.lanterns.forEach((l) => { l.g.visible = false; }), () => {}],
      ['tree', () => { this.tree.visible = false; }, () => {}],
      ['village', () => { this.village.visible = false; }, () => { this.village.visible = true; }],
    ];
  }

  applyKills() {
    if (!this.kill || !this.kill.size) return;
    for (const [name, off] of this.killList()) if (this.kill.has(name)) off();
  }

  // 真っ黒になったら、部品を1つずつ消して犯人を探す
  diagnose() {
    if (this.diagDone) return;
    this.diagDone = true;
    const list = this.killList();
    this.kill = new Set();
    let found = -1;
    for (let i = 0; i < list.length; i++) {
      this.kill.add(list[i][0]);
      this.applyKills();
      this.composer.render(1 / 60);
      if (this.brightness() >= 6) { found = i; break; }
    }
    if (found < 0) { this.kill.clear(); this.fail('black'); return; }
    // 関係なかった部品は元に戻す
    for (let j = 0; j < found; j++) {
      const [name, , on] = list[j];
      this.kill.delete(name);
      on();
      this.applyKills();
      this.composer.render(1 / 60);
      if (this.brightness() < 6) { this.kill.add(name); this.applyKills(); }
    }
    this.diag = [...this.kill].join(',');
    console.warn('3D修復:', this.diag);
    const d = document.createElement('div');
    d.textContent = `3D修復：${this.diag}`;
    d.style.cssText = 'position:fixed;left:8px;bottom:calc(8px + env(safe-area-inset-bottom));z-index:40;font:11px sans-serif;color:rgba(255,255,255,.65);pointer-events:none';
    document.body.appendChild(d);
    this.diagEl = d;
  }

  // 3Dがうまく動かないときは2Dに切り替える
  fail(reason) {
    if (this.failed) return;
    this.failed = reason + (this.lastErr ? `:${this.lastErr}` : '');
    console.warn('3D failed:', this.failed);
    this.running = false;
    this.mode = 'idle';
    this.cv.style.opacity = '0';
    this.ov.style.opacity = '0';
    if (this.onLost) this.onLost(this.t || 0, this.failed);
  }
  stop() { this.running = false; this.mode = 'idle'; }

  _loop(now) {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.t = (now - this.t0) / 1000;
    this.avgDt = this.avgDt * 0.92 + dt * 0.08;
    if (this.q > 0.4 && this.t > 6) {
      this.slowFor = this.avgDt > 0.042 ? this.slowFor + dt : Math.max(0, this.slowFor - dt);
      if (this.slowFor > 1.6) {
        this.q = this.q === 1 ? 0.6 : 0.4;
        this.slowFor = -3;
        if (this.q < 0.5) this.bloom.enabled = false;
        this.resize();
      }
    }
    if (dt > (this.maxDt || 0) && this.t > 0.3) { this.maxDt = dt; this.maxAt = this.t; }
    try {
      this.update(this.t, dt);
    } catch (e) {
      this.errCount = (this.errCount || 0) + 1;
      this.lastErr = (e && e.message) || String(e);
      console.error(e);
    }
    try {
      this.composer.render(dt);
    } catch (e) {
      this.errCount = (this.errCount || 0) + 1;
      this.lastErr = 'render: ' + ((e && e.message) || String(e));
      console.error(e);
    }
    this.lastFrameAt = performance.now();
    // 本当に描けているか確認（爆発のあと、空が見えているはずの時間に）
    if (!this.diagDone && this.t > T.flash + 1.2 && this.t < T.end[0] && this.t > (this.nextCheck || 0)) {
      this.nextCheck = this.t + 1.5;
      try {
        this.blackCheck = this.brightness();
        if (this.blackCheck < 6) this.diagnose();
      } catch (e) { console.warn(e); }
    }
    if (this.dbg && (!this.dbgNext || now > this.dbgNext)) {
      this.dbgNext = now + 400;
      const inf = this.renderer.info;
      this.dbg.textContent = `t=${this.t.toFixed(1)} fps=${(1 / this.avgDt).toFixed(0)} q=${this.q} 最長=${((this.maxDt || 0) * 1000).toFixed(0)}ms@${(this.maxAt || 0).toFixed(1)}s pr=${this.renderer.getPixelRatio().toFixed(2)} prog=${inf.programs ? inf.programs.length : '-'} tex=${inf.memory.textures} lost=${this.lost ? 1 : 0} px=${this.blackCheck ?? '-'} 修復=${this.diag || '-'} 法線修正=${this.normalsFixed}` + (this.lastErr ? `\nエラー(${this.errCount}): ${this.lastErr}` : '');
    }
    const endAt = this.skipAt !== null ? this.skipAt + 0.8 : this.duration;
    if (this.t >= endAt && !this.ended) {
      this.ended = true;
      this.mode = 'ambient';
      this.cv.style.opacity = '0';
      this.ov.style.opacity = '0';
      setTimeout(() => { if (this.mode !== 'intro') this.running = false; }, 900);
      if (this.onEnd) { const f = this.onEnd; this.onEnd = null; f(); }
    }
    requestAnimationFrame(this._loop);
  }

  fwList() {
    return [
      [21.6, -8, 17, -14, 'peony', 'gold', 'white'], [22.2, 7, 19, -16, 'ring', 'red', 'gold'], [22.8, 0, 22, -18, 'heart', 'pink', 'red'],
      [23.4, -11, 15, -12, 'willow', 'gold', 'gold'], [24.0, 10, 17, -13, 'star', 'gold', 'white'], [24.7, -4, 21, -17, 'peony', 'green', 'gold'],
      [25.3, 5, 18, -15, 'ring', 'blue', 'white'], [26.5, -9, 19, -15, 'heart', 'red', 'pink'], [27.0, 9, 20, -16, 'peony', 'gold', 'red'],
      [27.6, -12, 22, -18, 'star', 'white', 'gold'], [28.2, -7, 16, -13, 'willow', 'gold', 'gold'], [28.8, 7, 17, -14, 'peony', 'pink', 'white'],
      [29.3, -12, 18, -15, 'peony', 'gold', 'white'], [29.35, 12, 18, -15, 'peony', 'red', 'gold'], [29.42, 13, 21, -17, 'ring', 'white', 'gold'],
      [29.5, -5, 15, -12, 'star', 'pink', 'white'], [29.55, 5, 15, -12, 'heart', 'red', 'pink'], [29.95, -9, 22, -18, 'willow', 'gold', 'gold'],
      [30.0, 9, 22, -18, 'willow', 'gold', 'gold'],
      [17.8, -11, 16, -14, 'peony', 'gold', 'white'], [18.6, 10, 17, -14, 'ring', 'pink', 'white'], [19.7, -9, 18, -15, 'palm', 'gold', 'gold'],
      [20.8, 9, 16, -13, 'peony', 'blue', 'white'], [25.8, -13, 20, -16, 'palm', 'gold', 'gold'], [27.9, 13, 21, -16, 'palm', 'gold', 'gold'],
      [28.6, -11, 12, -10, 'ring', 'green', 'gold'], [30.4, -11, 17, -14, 'peony', 'red', 'white'], [30.45, 11, 17, -14, 'peony', 'green', 'white'],
      [30.5, 0, 25, -20, 'willow', 'gold', 'gold'],
    ];
  }

  flash(pos, size, dur, col) {
    const f = this.flashes.find((x) => this.t - x.t0 > x.dur) || this.flashes[0];
    f.t0 = this.t; f.dur = dur; f.size = size;
    f.col.setRGB(col[0], col[1], col[2]);
    f.s.position.copy(pos);
    f.s.visible = true;
  }

  lightFlash(pos, col, power) {
    this.fwLight.position.copy(pos);
    this.fwLight.color.setRGB(Math.min(1, col[0] / 2), Math.min(1, col[1] / 2), Math.min(1, col[2] / 2));
    this.fwPower = power;
  }

  burst(pos, type, c1, c2, scale = 1) {
    const P = this.parts, q = this.q;
    const cam = this.camera;
    const right = new V3().setFromMatrixColumn(cam.matrixWorld, 0);
    const up = new V3().setFromMatrixColumn(cam.matrixWorld, 1);
    const A = COLORS[c1], B = COLORS[c2];
    const n = Math.round((type === 'peony' ? 260 : type === 'willow' ? 160 : 200) * (q < 1 ? 0.55 : 1) * scale);
    const sp = 10 * scale;
    const starV = [];
    for (let j = 0; j < 10; j++) { const a = Math.PI / 2 + (j * Math.PI) / 5, r = j % 2 ? 0.42 : 1; starV.push([Math.cos(a) * r, Math.sin(a) * r]); }
    for (let i = 0; i < n; i++) {
      let d;
      if (type === 'ring' || type === 'heart' || type === 'star') {
        let x, y;
        if (type === 'ring') { const th = (i / n) * TAU; x = Math.cos(th); y = Math.sin(th); }
        else if (type === 'heart') { const th = (i / n) * TAU; x = (16 * Math.pow(Math.sin(th), 3)) / 17; y = (13 * Math.cos(th) - 5 * Math.cos(2 * th) - 2 * Math.cos(3 * th) - Math.cos(4 * th)) / 17; }
        else { const k = (i / n) * 10, j = Math.floor(k), f = k - j; const a = starV[j % 10], b = starV[(j + 1) % 10]; x = lerp(a[0], b[0], f); y = lerp(a[1], b[1], f); }
        d = right.clone().multiplyScalar(x).addScaledVector(up, y).add(new V3((Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.08));
      } else {
        const u = Math.random() * 2 - 1, th = Math.random() * TAU, r = Math.sqrt(1 - u * u);
        d = new V3(r * Math.cos(th), u, r * Math.sin(th)).multiplyScalar(0.75 + Math.random() * 0.3);
      }
      const c = i % 3 === 0 ? B : A;
      if (type === 'palm') {
        if (i > 16) break;
        P.spawn(pos.x, pos.y, pos.z, d.x * sp * 0.9, d.y * sp * 0.9 + 2, d.z * sp * 0.9, 2.2 + Math.random() * 0.5, c, 0.55, 1.0, 3.0, HOT | TRAIL);
        P.spawn(pos.x, pos.y, pos.z, d.x * sp * 0.9, d.y * sp * 0.9 + 2, d.z * sp * 0.9, 2.0, c, 0.4, 1.0, 3.0, TRAIL);
        continue;
      }
      if (type === 'willow') {
        P.spawn(pos.x, pos.y, pos.z, d.x * sp * 0.8, d.y * sp * 0.8, d.z * sp * 0.8, 2.6 + Math.random() * 0.8, c, 0.32, 1.6, 4.5, HOT | TRAIL | CRACKLE);
      } else {
        const tr = Math.random() < 0.35 ? TRAIL : 0;
        P.spawn(pos.x, pos.y, pos.z, d.x * sp, d.y * sp, d.z * sp, 1.5 + Math.random() * 0.7, c, 0.36, 1.9, 3.2, HOT | CRACKLE | tr);
      }
    }
    // 真ん中の光と煙のような余韻
    for (let i = 0; i < 30; i++) {
      const v = new V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(3 * scale);
      P.spawn(pos.x, pos.y, pos.z, v.x, v.y, v.z, 0.6 + Math.random() * 0.5, [A[0] * 0.5, A[1] * 0.5, A[2] * 0.5], 1.2 * scale, 3, 0.5, 0);
    }
    this.flash(pos, 5 * scale, 0.3, [A[0] * 0.8, A[1] * 0.8, A[2] * 0.8]);
    this.lightFlash(pos, A, 120 * scale);
  }


  // ---------- いろんな光の飾り ----------
  buildDeco(R) {
    const P = [], K = [], U = [], RN = [], SD = [];
    const add = (v, kind, u, seed) => { P.push(v.x, v.y, v.z); K.push(kind); U.push(u); RN.push(R()); SD.push(seed); };
    // 光だけでできたツリー（8本）
    const coneAngles = [-60, -95, -130, -165, 60, 95, 130, 165];
    coneAngles.forEach((deg, ti) => {
      const a = (deg * Math.PI) / 180, r0 = 9.2;
      const cx = Math.sin(a) * r0, cz = Math.cos(a) * r0;
      const h = 3.2 + R() * 1.2, rad = 1.1;
      const n = 150;
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const ang = u * TAU * 9;
        const r = rad * (1 - u);
        add(new V3(cx + Math.sin(ang) * r, 0.15 + u * h, cz + Math.cos(ang) * r), 0, u, ti);
      }
      add(new V3(cx, h + 0.35, cz), 2, 1, ti);
    });
    // 家と家の間のガーランド
    const fronts = this.houseTops || [];
    for (let i = 0; i < fronts.length - 1; i++) {
      const a = fronts[i], b = fronts[i + 1];
      if (a.distanceTo(b) > 9) continue;
      for (let k = 0; k <= 26; k++) {
        const u = k / 26;
        const p = a.clone().lerp(b, u);
        p.y -= Math.sin(u * Math.PI) * 0.9;
        add(p, 1, u, i);
      }
    }
    // 道の街灯とつなぐ電飾
    this.postTops = [];
    for (const x of [-2.7, 2.7]) {
      for (const z of [7.4, 9.8, 12.2]) {
        const top = new V3(x, 1.9, z);
        this.postTops.push(top);
        for (let k = 0; k < 6; k++) add(top.clone().add(new V3((R() - 0.5) * 0.12, (R() - 0.5) * 0.12, (R() - 0.5) * 0.12)), 2, 0, 0);
      }
    }
    for (const x of [-2.7, 2.7]) {
      for (const [z0, z1] of [[7.4, 9.8], [9.8, 12.2]]) {
        for (let k = 1; k < 14; k++) {
          const u = k / 14;
          add(new V3(x, 1.9 - Math.sin(u * Math.PI) * 0.35, lerp(z0, z1, u)), 1, u, 3);
        }
      }
    }
    // ツリーの足元の虹色の輪
    for (let i = 0; i < 110; i++) {
      const u = i / 110, a = u * TAU;
      add(new V3(Math.sin(a) * 4.5, 0.12, Math.cos(a) * 4.5), 3, u, 0);
    }
    // つららライト
    for (const b of this.roofBulbs) {
      const wp = b.house.localToWorld(b.p.clone());
      const len = 0.25 + R() * 0.3;
      for (let k = 1; k <= 4; k++) add(wp.clone().add(new V3(0, -len * (k / 4), 0)), 4, k / 4, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('kind', new THREE.Float32BufferAttribute(K, 1));
    geo.setAttribute('u', new THREE.Float32BufferAttribute(U, 1));
    geo.setAttribute('rnd', new THREE.Float32BufferAttribute(RN, 1));
    geo.setAttribute('seed', new THREE.Float32BufferAttribute(SD, 1));
    this.decoUni = { uTime: { value: 0 }, uOn: { value: 0 }, uScale: { value: 400 }, uFin: { value: 0 } };
    this.decoMat = new THREE.ShaderMaterial({
      uniforms: this.decoUni,
      vertexShader: `
        attribute float kind; attribute float u; attribute float rnd; attribute float seed;
        uniform float uTime; uniform float uOn; uniform float uScale; uniform float uFin;
        varying vec3 vC;
        vec3 hsv(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
        void main() {
          float tw = 0.6 + 0.4 * sin(uTime * (2.0 + rnd * 4.0) + rnd * 50.0);
          vec3 c; float sz;
          if (kind < 0.5) {
            float wave = 0.35 + 0.9 * smoothstep(0.75, 1.0, 0.5 + 0.5 * sin(u * 28.0 - uTime * 5.0));
            c = hsv(fract(seed * 0.137 + uTime * 0.05 + u * 0.15)) * wave + vec3(0.15);
            sz = 0.11;
          } else if (kind < 1.5) {
            c = hsv(floor(rnd * 6.0) / 6.0) * tw; sz = 0.12;
          } else if (kind < 2.5) {
            c = vec3(1.0, 0.75, 0.4) * (0.9 + 0.1 * tw); sz = 0.3;
          } else if (kind < 3.5) {
            c = hsv(fract(u * 2.0 - uTime * 0.6)) * (0.8 + 0.4 * smoothstep(0.9, 1.0, 0.5 + 0.5 * sin(u * 62.8 - uTime * 9.0))); sz = 0.16;
          } else if (kind < 4.5) {
            float d = fract(u * 0.5 - uTime * 0.9 - rnd * 3.0);
            c = vec3(0.75, 0.9, 1.0) * (0.15 + 1.4 * exp(-d * 7.0)); sz = 0.07;
          } else {
            float sp = step(0.93, fract(rnd * 13.0 + uTime * 0.8));
            c = vec3(0.6, 0.85, 1.0) * (0.7 + 0.3 * tw) + vec3(1.5) * sp; sz = 0.16;
          }
          float on = step(rnd, uOn * 1.05);
          vC = c * 1.9 * on * (1.0 + uFin * 0.5);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = sz * (0.85 + 0.3 * rnd) * uScale / max(0.3, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec3 vC;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = 1.0 - smoothstep(0.0, 0.5, d);
          float core = 1.0 - smoothstep(0.0, 0.16, d);
          gl_FragColor = vec4(max(vC * (a * a * 0.7 + core * 1.3), 0.0), 1.0);
        }`,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    });
    this.deco = new THREE.Points(geo, this.decoMat);
    this.deco.frustumCulled = false;
    this.village.add(this.deco);
    // 街灯の柱
    const poleMat = std(0x1d3b2c, 0.5, 0.3, { envMap: this.env });
    const goldMat = std(0xffcc55, 0.3, 0.9, { envMap: this.env });
    for (const tp of this.postTops) {
      this.village.add(mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.8, 10), poleMat, tp.x, 0.9, tp.z));
      this.village.add(mesh(new THREE.SphereGeometry(0.09, 10, 8), goldMat, tp.x, 1.78, tp.z));
    }
    // 雪の結晶のイルミネーション
    const fp = [], fk = [], fu = [], fr = [], fs = [];
    for (let arm = 0; arm < 6; arm++) {
      const a = (arm / 6) * TAU;
      const dir = new V3(Math.cos(a), Math.sin(a), 0);
      const side = new V3(-dir.y, dir.x, 0);
      for (let k = 0; k <= 12; k++) { const p = dir.clone().multiplyScalar(k / 12); fp.push(p.x, p.y, 0); }
      for (const bpos of [0.45, 0.72]) {
        for (const sg of [-1, 1]) {
          for (let k = 1; k <= 4; k++) {
            const p = dir.clone().multiplyScalar(bpos + k * 0.05).addScaledVector(side, sg * k * 0.07);
            fp.push(p.x, p.y, 0);
          }
        }
      }
    }
    const nf = fp.length / 3;
    for (let i = 0; i < nf; i++) { fk.push(5); fu.push(0); fr.push(R()); fs.push(0); }
    const fgeo = new THREE.BufferGeometry();
    fgeo.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
    fgeo.setAttribute('kind', new THREE.Float32BufferAttribute(fk, 1));
    fgeo.setAttribute('u', new THREE.Float32BufferAttribute(fu, 1));
    fgeo.setAttribute('rnd', new THREE.Float32BufferAttribute(fr, 1));
    fgeo.setAttribute('seed', new THREE.Float32BufferAttribute(fs, 1));
    this.flakes = [];
    for (const [x, y, z, sc] of [[-6, 10.5, 0.5, 1.3], [6, 10.8, 0.5, 1.3], [-4.2, 13.4, -3, 1.1], [4.4, 13.2, -3, 1.1], [0, 15.2, -5, 1.4]]) {
      const f = new THREE.Points(fgeo, this.decoMat);
      f.position.set(x, y, z);
      f.scale.setScalar(sc);
      f.frustumCulled = false;
      this.flakes.push(f);
      this.village.add(f);
    }
    // レーザー光線
    this.lasers = new THREE.Group();
    this.laserMats = [];
    const lg = new THREE.CylinderGeometry(0.035, 0.035, 60, 6, 1, true);
    lg.translate(0, 30, 0);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false });
      const l = new THREE.Mesh(lg, m);
      this.laserMats.push(m);
      this.lasers.add(l);
    }
    this.lasers.position.set(0, this.treeTop * TREE_S + 0.6, 0);
    this.lasers.visible = false;
    this.village.add(this.lasers);
  }

  updateDeco(t) {
    if (!this.decoUni) return;
    const tt = performance.now() / 1000;
    this.decoUni.uTime.value = tt;
    this.decoUni.uOn.value = this.mode === 'intro' ? seg(t, T.roof - 0.3, T.roof + 2.2) : 1;
    this.decoUni.uFin.value = seg(t, T.open, T.open + 1);
    this.flakes.forEach((f, i) => { f.rotation.z = tt * (0.15 + i * 0.03) * (i % 2 ? -1 : 1); f.rotation.y = Math.sin(tt * 0.4 + i) * 0.3; });
    const on = (t > T.star && t < T.star + 3.2) || (t > T.open + 0.2 && t < T.end[0]);
    const a = on ? 1 : 0;
    this.lasers.visible = on;
    if (on) {
      const cols = [[0.2, 2.2, 0.6], [2.2, 0.3, 1.6], [0.3, 1.6, 2.4], [2.2, 1.6, 0.3]];
      this.lasers.children.forEach((l, i) => {
        const ph = tt * (0.7 + i * 0.07) + i * 0.8;
        l.rotation.set(Math.sin(ph) * 0.9 - 0.25, (i / 8) * TAU + tt * 0.3, Math.cos(ph * 0.8) * 0.9);
        const c = cols[i % 4];
        this.laserMats[i].color.setRGB(c[0] * a, c[1] * a, c[2] * a);
      });
    }
  }

  // ---------- 毎フレームの更新 ----------
  update(t, dt) {
    const cam = this.camera;
    const P = this.parts;
    // 空と村の表示
    const pre = t < T.flash;
    this.sky.visible = true;
    this.skySphere.visible = true;
    this.moon.visible = true;
    this.moonGlow.visible = true;
    this.starMat.uniforms.uAlpha.value = 1;
    this.village.visible = true;
    this.curtain.visible = pre;
    this.curtain.position.copy(this.camera.position);
    // 幕より手前にある地面などは、真っ黒な霧で隠す
    this.scene.fog.color.setHex(pre ? 0x000000 : 0x0d1838);
    this.scene.fog.density = pre ? 0.6 : 0.011;
    this.snowMat.uniforms.uAlpha.value = seg(t, T.flash, T.flash + 2);
    const tt = performance.now() / 1000;
    this.starMat.uniforms.uTime.value = tt;
    this.glintMat.uniforms.uTime.value = tt;
    this.snowMat.uniforms.uTime.value = tt;
    for (const m of this.auroraMats) {
      m.uniforms.uTime.value = tt;
      m.uniforms.uAlpha.value = pre ? 0 : seg(t, T.flash, T.flash + 3) * (1 - 0.35 * seg(t, T.fw, T.fw + 2));
    }

    this.updateCamera(t);
    this.snowMat.uniforms.uCam.value.copy(cam.position);

    // はじまりの光の粒
    const F = this.focus;
    if (t < T.flash) {
      P.attractor.copy(F);
      const rate = Math.round(lerp(8, 24, seg(t, 0.2, 2.4)) * (this.q < 1 ? 0.6 : 1));
      if (t > 0.15 && t < 2.45) {
        for (let i = 0; i < rate; i++) {
          const u = Math.random() * 2 - 1, th = Math.random() * TAU, r = Math.sqrt(1 - u * u);
          const rad = 4 + Math.random() * 5;
          const d = new V3(r * Math.cos(th), u * 0.7, r * Math.sin(th));
          const p = F.clone().addScaledVector(d, rad);
          const tang = new V3(-d.z, 0, d.x).multiplyScalar(4 + Math.random() * 3);
          const c = Math.random() < 0.65 ? COLORS.gold : Math.random() < 0.5 ? COLORS.white : COLORS.pink;
          P.spawn(p.x, p.y, p.z, tang.x, tang.y, tang.z, 3, [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8], 0.07 + Math.random() * 0.08, 1.2, 0, ATTRACT);
        }
      }
      const g = seg(t, 0.3, T.flash - 0.1);
      this.coreGlow.visible = true;
      this.coreGlow.position.copy(F);
      this.coreGlow.scale.setScalar((0.5 + g * g * 5) * (1 + Math.sin(t * 16) * 0.08));
    } else this.coreGlow.visible = false;
    if (!this.fired.has('flash') && t >= T.flash) {
      this.fired.add('flash');
      if (t < T.flash + 1) {
        P.killFlag(ATTRACT);
        this.flashSparks(Math.round(280 * (this.q < 1 ? 0.6 : 1)));
        this.flash(F, 30, 0.6, [2.5, 2.2, 1.6]);
        this.ringStart(F, 0.9, 16, [2, 1.6, 0.9]);
      }
    }
    if (this.fired.has('flash') && !this.fired.has('flash2') && t < T.flash + 1) {
      this.fired.add('flash2');
      this.flashSparks(Math.round(260 * (this.q < 1 ? 0.6 : 1)));
    }
    // 画面フラッシュ
    let fl = 0;
    if (t > T.flash - 0.08 && t < T.flash + 1.2) fl = t < T.flash ? (t - T.flash + 0.08) / 0.08 : Math.pow(1 - seg(t, T.flash, T.flash + 1.2), 2.2);
    if (t > T.star && t < T.star + 0.6) fl = Math.max(fl, 0.4 * (1 - seg(t, T.star, T.star + 0.6)));
    if (t > T.open && t < T.open + 0.6) fl = Math.max(fl, 0.3 * Math.pow(1 - seg(t, T.open, T.open + 0.6), 2));
    this.el.flash.style.opacity = fl.toFixed(3);

    // 文字
    this.el.t1.classList.toggle('on', t > T.text[0] && t < T.text[1]);
    // 文字は光の粒で作る（重い端末では普通の文字）
    const domText = this.q < 0.5;
    this.el.t2.classList.toggle('on', domText && t > T.title && t < T.end[0]);
    this.el.t3.classList.toggle('on', domText && t > T.name && t < T.end[0]);

    this.updateTeam(t, dt);
    this.updateVillage(t, dt);
    this.updateBigGift(t, dt);
    this.updateFireworks(t);
    this.updateConfetti(t, dt);
    this.updateExtras(t, dt);
    this.updateDeco(t);
    // 文字が出ている間は、まわりを少し落ち着かせる
    const calm = this.q >= 0.5 ? seg(t, T.title + 0.3, T.title + 1.3) * (1 - seg(t, T.end[0], T.end[0] + 0.6)) : 0;
    this.calm = calm;
    this.textBack.material.opacity = calm * 0.6;
    this.moon.material.color.setRGB(1.15 - calm * 0.6, 1.1 - calm * 0.58, 1.0 - calm * 0.55);
    this.moonGlow.material.color.setRGB(0.45 * (1 - calm * 0.7), 0.4 * (1 - calm * 0.7), 0.28 * (1 - calm * 0.7));

    // 光るスプライト
    for (const f of this.flashes) {
      const a = (t - f.t0) / f.dur;
      if (a < 0 || a > 1) { f.s.visible = false; continue; }
      f.s.visible = true;
      f.s.scale.setScalar(f.size * (0.6 + a * 0.8));
      f.s.material.color.copy(f.col).multiplyScalar(Math.pow(1 - a, 2));
    }
    if (this.ringT0 !== undefined) {
      const a = (t - this.ringT0) / this.ringDur;
      if (a >= 0 && a <= 1) {
        this.ring.visible = true;
        this.ring.scale.setScalar(0.2 + easeOut(a) * this.ringSize);
        this.ring.lookAt(cam.position);
        this.ring.material.opacity = 1 - a;
      } else this.ring.visible = false;
    }
    this.fwPower = (this.fwPower || 0) * Math.exp(-dt * 6);
    this.fwLight.intensity = this.fwPower;

    P.update(dt, t);
    this.textParts.update(dt, t);
    this.applyKills();
  }

  ringStart(pos, dur, size, col) {
    this.ringT0 = this.t; this.ringDur = dur; this.ringSize = size;
    this.ring.position.copy(pos);
    this.ring.material.color.setRGB(col[0], col[1], col[2]);
  }

  updateCamera(t) {
    const cam = this.camera;
    const port = this.portrait;
    const zf = port ? 1.12 : 1;
    const keys = [
      [0, [0, 6, 22], [0, 28, -60]],
      [T.flash, [0, 6, 22], [0, 28, -60]],
      [5.0, [0, 6.6, 20.5], [0, 29, -60]],
      [10.6, [2.5, 7.2, 19], [2, 28, -60]],
      [14.6, [0, 4.6, 17 * zf], [0, 4.8, 0]],
      [16.4, [0, 5.4, 15 * zf], [0, 6.6, 0]],
      [17.4, [-1.5, 5.4, 16 * zf], [0, 5.8, 0]],
      [20.0, [4.8, 6, 16 * zf], [0, 5.8, 0]],
      [22.6, [6.5, 5.8, 15.5 * zf], [0, 5.6, 0]],
      [24.2, [1.5, 4.2, 16 * zf], [0, 3.2, 3.5]],
      [26.0, [0, 4, 15 * zf], [0, 3.6, 4]],
      [28.4, [0, 7, 22 * zf], [0, 8.2, 0]],
      [32.5, [0, 7.6, 23.5 * zf], [0, 8.8, 0]],
    ];
    let i = 0;
    while (i < keys.length - 2 && t >= keys[i + 1][0]) i++;
    const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(keys.length - 1, i + 2)];
    const u = clamp((t - k1[0]) / (k2[0] - k1[0]));
    const cr = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u * u * u);
    const p = [0, 1, 2].map((j) => cr(k0[1][j], k1[1][j], k2[1][j], k3[1][j]));
    const l = [0, 1, 2].map((j) => cr(k0[2][j], k1[2][j], k2[2][j], k3[2][j]));
    // 揺れ
    let sh = 0;
    for (const [e, a, k] of [[T.flash, 0.25, 5], [T.star, 0.08, 6], [T.big[1], 0.2, 7], [T.open, 0.12, 6]]) if (t > e) sh += a * Math.exp(-k * (t - e));
    cam.position.set(p[0] + Math.sin(t * 61) * sh, p[1] + Math.cos(t * 53) * sh, p[2]);
    cam.lookAt(l[0], l[1], l[2]);
    cam.updateMatrixWorld();
    if (!this.focus) this.focus = new V3();
    if (t < T.flash + 0.05) {
      const dir = new V3(0, 22, -82).normalize();
      this.focus.set(0, 6, 22).addScaledVector(dir, 12);
    }
  }

  orbitCurve() {
    if (!this.curve) {
      this.curve = new THREE.CatmullRomCurve3([
        new V3(-26, 18, -16), new V3(-14, 11, -8), new V3(-7.8, 7.2, 0), new V3(0, 6.4, 7.8), new V3(7.8, 7.2, 0),
        new V3(0, 8.2, -7.8), new V3(-7.8, 7.4, 0), new V3(-3, 7.6, 7.4), new V3(6, 11, 11), new V3(16, 17, 8), new V3(28, 25, 0),
      ], false, 'catmullrom', 0.5);
      this.curveLen = this.curve.getLength();
    }
    return this.curve;
  }

  placeTeam(getPos, scale, t) {
    // getPos(d): 先頭からの距離 d の位置と向き
    const { deer, sleigh } = this.team;
    const gap = 1.75 * scale;
    const pts = [];
    for (let i = 0; i <= 5; i++) {
      const d = i * gap + (i === 5 ? 0.6 * scale : 0);
      const { p, tan } = getPos(d);
      const obj = i < 5 ? deer[i] : sleigh;
      obj.position.copy(p);
      obj.position.y += Math.sin(t * 7 - i * 0.9) * 0.08 * scale;
      obj.scale.setScalar(scale);
      this.tmpV.copy(p).add(tan);
      obj.lookAt(this.tmpV);
      pts.push(obj.position.clone().add(new V3(0, (i < 5 ? 1.0 : 1.2) * scale, 0)));
      if (i < 5) {
        const ph = t * 9 - i * 1.1;
        for (const lg of obj.userData.legs) {
          const s = Math.sin(ph + (lg.position.x > 0 ? 0.4 : 0));
          lg.rotation.x = lg.userData.front ? -0.9 + s * 0.45 : 0.8 + s * 0.4;
        }
        obj.userData.head.rotation.x = Math.sin(ph) * 0.06;
      }
    }
    sleigh.userData.armR.rotation.z = -0.4 - Math.abs(Math.sin(t * 6)) * 0.9;
    const pa = this.reins.geometry.attributes.position;
    pts.forEach((p, i) => pa.setXYZ(i, p.x, p.y, p.z));
    pa.needsUpdate = true;
    // キラキラの尾
    const sp = sleigh.position;
    const P = this.parts;
    const n = this.q < 1 ? 3 : 6;
    for (let i = 0; i < n; i++) {
      const c = Math.random() < 0.7 ? COLORS.gold : COLORS.white;
      P.spawn(sp.x + (Math.random() - 0.5) * 0.6 * scale, sp.y + (Math.random() - 0.2) * 0.4 * scale, sp.z + (Math.random() - 0.5) * 0.6 * scale,
        (Math.random() - 0.5) * 0.6, -0.2 - Math.random() * 0.4, (Math.random() - 0.5) * 0.6, 1.2 + Math.random() * 1.0, c, (0.08 + Math.random() * 0.1) * scale, 0.8, 0.6, CRACKLE);
    }
  }

  updateTeam(t, dt) {
    const team = this.team;
    let vis = false;
    if (t > T.pass1[0] && t < T.pass1[1]) {
      vis = true;
      const p = seg(t, T.pass1[0], T.pass1[1]);
      const a = new V3(24, 15.2, -18), b = new V3(-20, 19.6, -18);
      const head = a.clone().lerp(b, p);
      const dir = b.clone().sub(a).normalize();
      this.placeTeam((d) => ({ p: head.clone().addScaledVector(dir, -d).add(new V3(0, Math.sin((p * 6) - d * 0.3) * 0.6, 0)), tan: dir }), 1.25, t);
    } else if (t > T.orbit && t < T.orbit + 6.2) {
      vis = true;
      const curve = this.orbitCurve();
      const L = this.curveLen;
      const headD = seg(t, T.orbit, T.orbit + 6.2) * (L + 12);
      this.placeTeam((d) => {
        const u = clamp((headD - d) / L);
        return { p: curve.getPointAt(u), tan: curve.getTangentAt(u) };
      }, 0.85, t);
      // Ho Ho Ho!
      const ho = t > T.orbit + 2.5 && t < T.orbit + 3.8;
      if (ho) {
        this.tmpV.copy(team.sleigh.position).add(new V3(0, 2.2, 0)).project(this.camera);
        const x = clamp((this.tmpV.x * 0.5 + 0.5) * this.W, this.W * 0.2, this.W * 0.8), y = (-this.tmpV.y * 0.5 + 0.5) * this.H;
        this.el.ho.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      }
      this.el.ho.classList.toggle('on', ho);
    }
    team.group.visible = vis;
    this.reins.visible = false;
    if (!vis) this.el.ho.classList.remove('on');
  }

  updateVillage(t, dt) {
    if (!this.village.visible) return;
    const intro = this.mode === 'intro';
    // 窓
    for (const w of this.windowMats) {
      const lit = intro ? seg(t, w.on, w.on + 0.35) : 1;
      const pop = 1 + 1.2 * (1 - seg(t, w.on, w.on + 0.7));
      w.m.color.setRGB(lerp(0.08, 2.0 * pop, lit), lerp(0.1, 1.7 * pop, lit), lerp(0.24, 1.2 * pop, lit));
    }
    // 屋根の電飾
    const bc = [[2.4, 0.4, 0.4], [2.4, 1.8, 0.5], [0.5, 2.2, 0.7], [0.6, 1.1, 2.6], [2.3, 0.7, 1.9]];
    const col = new THREE.Color();
    const tt = performance.now() / 1000;
    this.roofBulbs.forEach((b, i) => {
      const on = t > T.roof + (b.i / 8) * 0.6;
      const c = bc[(i + Math.floor(tt * 3)) % bc.length];
      const a = on ? 0.6 + 0.4 * Math.sin(tt * 5 + i) : 0;
      col.setRGB(c[0] * a, c[1] * a, c[2] * a);
      this.bulbs.setColorAt(i, col);
    });
    this.bulbs.instanceColor.needsUpdate = true;
    // ツリーが伸びる
    const gs = easeOutBack(seg(t, T.grow[0], T.grow[1]));
    this.tree.scale.setScalar(Math.max(0.001, gs) * TREE_S);
    this.tree.visible = gs > 0.002;
    if (t > T.grow[0] && t < T.grow[1] + 0.6) {
      const P = this.parts;
      const n = this.q < 1 ? 4 : 8;
      for (let i = 0; i < n; i++) {
        const u = Math.random();
        const a = u * TAU * 3 + t * 6;
        const k = Math.max(gs, 0.3) * TREE_S;
        const y = u * this.treeTop * k;
        const r = (this.radAt(y / k) + 0.4) * k;
        const c = [COLORS.gold, COLORS.white, COLORS.green][i % 3];
        P.spawn(Math.sin(a) * r, y, Math.cos(a) * r, Math.cos(a) * 2, 1.5, -Math.sin(a) * 2, 0.8 + Math.random() * 0.6, c, 0.12, 1.2, -0.5, CRACKLE);
      }
    }
    // ツリーの電飾（光のショー）
    const sp = T.spark;
    const L = this.lightUni;
    L.uTime.value = tt;
    const onU = t < sp[0] ? -1 : t > sp[1] ? 2 : seg(t, sp[0], sp[1]);
    L.uOn.value = onU;
    // 光り方の切り替え（重みを少しずつ入れ替える）
    const ws = [
      [T.spark[0], 1, 0, 0, 0, 0], [T.star, 1, 0, 0, 0, 0], [T.star + 0.8, 0, 1, 0, 0, 0], [19.2, 0, 1, 0, 0, 0], [19.9, 0, 0, 1, 0, 0],
      [21.6, 0, 0, 1, 0, 0], [22.3, 0, 0, 0, 1, 0], [24.0, 0, 0, 0, 1, 0], [24.7, 1, 0, 0, 0, 0], [T.open - 0.1, 1, 0, 0, 0, 0],
      [T.open + 0.3, 0, 0, 0, 0, 1], [28.4, 0, 0, 0, 0, 1], [29.2, 0, 1, 0, 0, 0.4], [40, 0, 1, 0, 0, 0.4],
    ];
    let wi = 0;
    while (wi < ws.length - 2 && t >= ws[wi + 1][0]) wi++;
    const wa = ws[wi], wb = ws[wi + 1], wu = clamp((t - wa[0]) / (wb[0] - wa[0]));
    L.uW.value.set(lerp(wa[1], wb[1], wu), lerp(wa[2], wb[2], wu), lerp(wa[3], wb[3], wu), lerp(wa[4], wb[4], wu));
    L.uGold.value = lerp(wa[5], wb[5], wu);
    L.uWarm.value = 0.25;
    L.uFlash.value = (t > T.star ? 1.2 * Math.exp(-4 * (t - T.star)) : 0) + (t > T.open ? 1.5 * Math.exp(-3 * (t - T.open)) : 0);
    if (t > sp[0] && t < sp[1]) {
      const u = seg(t, sp[0], sp[1]);
      const y = 0.9 + u * (this.treeTop - 1.2);
      const a = u * TAU * 6.5;
      const r = this.radAt(y) + 0.12;
      this.spark.visible = true;
      this.spark.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
      this.spark.scale.setScalar(1.5);
      const wp = this.spark.getWorldPosition(new V3());
      for (let i = 0; i < 2; i++) this.parts.spawn(wp.x, wp.y, wp.z, (Math.random() - 0.5) * 2, Math.random() * 1.5, (Math.random() - 0.5) * 2, 0.6, COLORS.gold, 0.14, 1.5, 2, HOT);
    } else this.spark.visible = false;
    const lit = clamp(onU);
    this.treeLight.intensity = lit * 7 + (t > T.star ? 3 : 0);
    // 下からのライトと地面の光
    const showA = seg(t, T.star, T.star + 1) * (1 - seg(t, T.end[0], T.end[0] + 0.8));
    this.upMats.forEach((m, i) => {
      m.uniforms.uColor.value.setHSL((tt * 0.12 + i * 0.25) % 1, 0.9, 0.55);
      m.uniforms.uAlpha.value = showA * 0.55;
    });
    this.groundGlow.material.color.setHSL((tt * 0.12) % 1, 0.7, 0.18 * lit + 0.12 * showA);
    // 星
    const sOn = seg(t, T.star, T.star + 0.6);
    this.star.rotation.y = tt * 0.8;
    this.starMatT.emissiveIntensity = sOn * (2.2 + Math.sin(tt * 4) * 0.4) + (t > T.star ? 4 * Math.exp(-3 * (t - T.star)) : 0);
    const boost = t > T.star ? 1 + 5 * Math.exp(-2.5 * (t - T.star)) : 0;
    this.starGlow.scale.setScalar(Math.max(0.01, sOn * 2.2 * Math.min(boost, 2.5) * (1 + Math.sin(tt * 4) * 0.05)));
    this.starRays.material.color.setScalar(sOn * (0.45 + 0.15 * Math.sin(tt * 3)) * (1 + Math.min(boost, 3) * 0.3));
    this.starRays.material.rotation = tt * 0.3;
    this.starRays.scale.setScalar(3.4 + Math.min(boost, 3) * 0.8);
    if (!this.fired.has('star') && t >= T.star && t < T.star + 1) {
      this.fired.add('star');
      const wp = this.star.getWorldPosition(new V3());
      this.burst(wp, 'peony', 'gold', 'white', 0.55);
      this.ringStart(wp, 1.0, 14, [2.2, 1.7, 0.9]);
    }
    // 雪だるま
    const sm = this.snowman;
    const pop = easeOutBack(seg(t, 13.6, 14.4));
    sm.scale.setScalar(Math.max(0.001, pop));
    sm.userData.arm.rotation.z = t > 15 ? Math.sin(tt * 6) * 0.45 : 0;
    sm.position.y = t > T.open ? Math.abs(Math.sin((t - T.open) * 7)) * 0.25 * Math.exp(-0.6 * (t - T.open)) : 0;
    // プレゼント
    for (const g of this.gifts) {
      if (g.ts === null) {
        g.m.visible = t > 13.4;
        g.m.position.set(g.tx, 0, g.tz);
        g.m.rotation.set(0, g.ry, 0);
        continue;
      }
      if (t < g.ts) { g.m.visible = false; continue; }
      if (!g.launch) {
        const s = this.team.sleigh.position;
        g.launch = this.team.group.visible ? s.clone() : new V3(g.tx, 8, g.tz);
      }
      g.m.visible = true;
      const tau = t - g.ts, grav = 14;
      const y0 = g.launch.y;
      const Tf = Math.sqrt((2 * Math.max(0.5, y0)) / grav);
      if (tau < Tf) {
        const u = tau / Tf;
        g.m.position.set(lerp(g.launch.x, g.tx, u), y0 - 0.5 * grav * tau * tau, lerp(g.launch.z, g.tz, u));
        g.m.rotation.set(g.spin * tau, g.ry + g.spin * tau * 0.5, g.spin * tau * 0.3);
      } else {
        const b = (tau - Tf) / 0.45;
        const bh = b < 1 ? 4 * b * (1 - b) * 0.5 : 0;
        g.m.position.set(g.tx, bh, g.tz);
        const k = 1 - easeOut(clamp(b));
        g.m.rotation.set(g.spin * Tf * k, g.ry, g.spin * Tf * 0.3 * k);
      }
    }
    // サーチライト
    const sa = seg(t, 21.4, 23) * (1 - seg(t, T.end[0], T.end[0] + 0.8));
    this.searchlights.forEach((c, i) => {
      c.visible = sa > 0;
      c.rotation.z = Math.sin(tt * 0.8 + i * 1.9) * 0.45 + (c.position.x < 0 ? -0.15 : 0.15);
      c.rotation.x = Math.sin(tt * 0.6 + i) * 0.2 - 0.1;
      this.searchMats[i].uniforms.uAlpha.value = sa * 0.4 * (1 - (this.calm || 0) * 0.5);
    });
    // ランタン
    for (const l of this.lanterns) {
      const tau = t - 17.2 - l.delay;
      l.g.visible = tau > 0 && tau < 30;
      if (!l.g.visible) continue;
      l.g.position.set(l.x + Math.sin(tau * 0.7 + l.ph) * 0.8, 1.5 + tau * l.vy, l.z + Math.cos(tau * 0.5 + l.ph) * 0.6);
      const a = clamp(tau) * (0.85 + 0.15 * Math.sin(tau * 9 + l.ph));
      l.g.children[0].material.opacity = a;
      l.g.children[1].material.opacity = a;
    }
  }

  updateBigGift(t, dt) {
    const g = this.bigGift;
    const vis = t > T.big[0];
    g.visible = vis;
    this.beams.visible = t > T.open;
    if (!vis) { this.boxLight.intensity = 0; return; }
    const land = T.big[1];
    let y = 0;
    if (t < land) y = (1 - Math.pow(seg(t, T.big[0], land), 2)) * 26;
    g.position.y = y;
    let sy = 1, sxz = 1;
    if (t > land) { const k = Math.exp(-6 * (t - land)) * Math.sin((t - land) * 18) * 0.22; sy = 1 - k; sxz = 1 + k * 0.6; }
    let rz = 0, rx = 0;
    for (const [a, b] of [[T.shake[0], T.shake[0] + 0.4], [T.shake[1] - 0.45, T.shake[1]]]) {
      if (t > a && t < b) { const e = Math.sin(seg(t, a, b) * Math.PI); rz = Math.sin((t - a) * 46) * 0.07 * e; rx = Math.cos((t - a) * 40) * 0.05 * e; }
    }
    if (t > T.shake[0] && t < T.shake[1]) g.position.y += Math.abs(Math.sin((t - T.shake[0]) * 9)) * 0.12;
    g.scale.set(sxz, sy, sxz);
    g.rotation.set(rx, 0, rz);
    if (!this.fired.has('land') && t >= land && t < land + 1) {
      this.fired.add('land');
      const P = this.parts;
      for (let i = 0; i < 70; i++) {
        const a = Math.random() * TAU, s = 2 + Math.random() * 5;
        P.spawn(Math.cos(a) * 1.3, 0.1, 5.9 + Math.sin(a) * 1.3, Math.cos(a) * s, 0.5 + Math.random() * 2.0, Math.sin(a) * s, 0.6 + Math.random() * 0.5, [0.16, 0.18, 0.24], 0.25 + Math.random() * 0.25, 3, 2, 0);
      }
    }
    // 開く前のすき間の光
    const leak = seg(t, T.shake[0], T.open);
    const open = t > T.open;
    const to = t - T.open;
    const I = open ? (to < 0.3 ? to / 0.3 : 1) * (0.4 + 0.6 * Math.exp(-1.2 * Math.max(0, to - 0.3))) : leak * 0.3;
    this.bigInner.color.setRGB(1.6 * I + 0.02, 1.35 * I + 0.02, 0.8 * I + 0.02);
    this.boxLight.position.set(0, 2.2, 5.9);
    this.boxLight.intensity = I * 25;
    const lid = this.bigLid;
    if (open) {
      const p = seg(to, 0, 1.2);
      lid.position.set(-easeOut(p) * 2.6, this.bigH + easeOut(p) * 5.5 - p * p * 3, easeOut(p) * 1.2);
      lid.rotation.set(easeOut(p) * 0.6, 0, easeOut(p) * 1.6);
      lid.visible = p < 1;
    } else {
      lid.position.set(0, this.bigH + (leak > 0 ? Math.abs(Math.sin(t * 30)) * 0.04 * leak : 0), 0);
      lid.rotation.set(0, 0, 0);
      lid.visible = true;
    }
    for (const m of this.beamMats) m.uniforms.uAlpha.value = I * 0.3 * (1 - (this.calm || 0) * 0.5);
    this.beams.rotation.y = performance.now() / 4000;
    if (!this.fired.has('open') && t >= T.open && t < T.open + 1) {
      this.fired.add('open');
      const P = this.parts;
      const top = new V3(0, this.bigH + 0.2, 5.9);
      const n = Math.round(320 * (this.q < 1 ? 0.55 : 1));
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, sp = 0.5 + Math.random() * 3.5, up = 6 + Math.random() * 12;
        const c = [COLORS.gold, COLORS.white, COLORS.pink, COLORS.gold, COLORS.green][i % 5];
        P.spawn(top.x, top.y, top.z, Math.cos(a) * sp, up, Math.sin(a) * sp, 1.6 + Math.random() * 1.4, c, 0.09 + Math.random() * 0.1, 1.0, 4.5, HOT | CRACKLE | (i % 5 === 0 ? TRAIL : 0));
      }
      this.flash(top, 8, 0.45, [1.8, 1.5, 1.0]);
      this.lightFlash(top, COLORS.gold, 90);
      this.launchConfetti();
    }
  }

  // 文字の形の点を集める
  textPoints(text, font, n) {
    const c = document.createElement('canvas');
    const g = c.getContext('2d');
    g.font = font;
    const fs = parseInt(font.match(/(\d+)px/)[1], 10);
    c.width = Math.ceil(g.measureText(text).width) + 40;
    c.height = Math.ceil(fs * 1.6);
    g.font = font;
    g.textBaseline = 'middle';
    g.fillStyle = '#fff';
    g.fillText(text, 20, c.height / 2);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const pts = [];
    for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) if (d[(y * c.width + x) * 4 + 3] > 120) pts.push([x, y]);
    for (let i = pts.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pts[i], pts[j]] = [pts[j], pts[i]]; }
    return { pts: pts.slice(0, n), w: c.width, h: c.height };
  }

  launchText() {
    const P = this.parts;
    const cam = this.camera;
    const zf = this.portrait ? 1.12 : 1;
    const tz = 3.5;
    const dist = 22 * zf + 0.8 - tz;
    const tanH = Math.tan((cam.fov * Math.PI) / 360);
    const halfW = dist * tanH * cam.aspect;
    const W = Math.min(14, halfW * 2 * 0.88);
    const cy = 8.0 + tanH * dist * 0.42;
    this.textBack.position.set(0, cy - W * 0.08, tz - 0.6);
    this.textBack.scale.set(W * 1.5, W * 0.75, 1);
    const from = new V3(0, this.bigH + 0.3, 5.9);
    const q = this.q < 1 ? 0.6 : 1;
    const lines = [
      { text: 'Merry Christmas', font: '160px "Great Vibes"', n: Math.round(2600 * q), w: W, y: cy, c: [2.3, 1.65, 0.7], s: 0.12, delay: 0 },
    ];
    const nm = this.name ? `${this.name}へ` : 'Happy Holidays';
    const nmW = Math.min(W * 0.62, W * (this.name ? 0.13 * Array.from(nm).length : 0.6));
    lines.push({ text: nm, font: this.name ? '700 120px "Zen Maru Gothic"' : '140px "Great Vibes"', n: Math.round(1300 * q), w: nmW, y: cy - W * 0.2, c: [2.0, 1.9, 1.7], s: 0.11, delay: 0.9 });
    this.textQueue = [];
    for (const L of lines) {
      const { pts, w, h } = this.textPoints(L.text, L.font, L.n);
      const sc = L.w / w;
      pts.forEach(([x, y], i) => {
        this.textQueue.push({ at: T.title + L.delay + (i / pts.length) * 0.7, tx: (x - w / 2) * sc, ty: L.y - (y - h / 2) * sc, tz: tz + (Math.random() - 0.5) * 0.1, c: L.c, s: L.s });
      });
    }
    this.textQueue.sort((a, b) => a.at - b.at);
    this.textFrom = from;
  }

  launchConfetti() {
    const cam = this.camera;
    const right = new V3().setFromMatrixColumn(cam.matrixWorld, 0);
    const up = new V3().setFromMatrixColumn(cam.matrixWorld, 1);
    const fwd = new V3().setFromMatrixColumn(cam.matrixWorld, 2).negate();
    const n = this.q < 1 ? 260 : this.confData.length;
    this.confData.forEach((c, i) => {
      c.alive = i < n;
      if (!c.alive) return;
      if (i % 3 === 0) {
        c.p.set(0, this.bigH + 0.3, 5.9);
        c.v.set((Math.random() - 0.5) * 5, 7 + Math.random() * 8, (Math.random() - 0.5) * 5);
      } else {
        const s = i % 3 === 1 ? -1 : 1;
        c.p.copy(cam.position).addScaledVector(fwd, 5).addScaledVector(right, s * 3.2).addScaledVector(up, -3.2);
        c.v.copy(up).multiplyScalar(9 + Math.random() * 5).addScaledVector(right, -s * (2 + Math.random() * 3)).addScaledVector(fwd, 1 + Math.random() * 4);
      }
      c.t0 = this.t;
    });
    this.conf.count = n;
  }

  updateConfetti(t, dt) {
    if (this.conf.count === 0) return;
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), one = new V3(1, 1, 1);
    for (let i = 0; i < this.conf.count; i++) {
      const c = this.confData[i];
      if (!c.alive) { m4.makeScale(0, 0, 0); this.conf.setMatrixAt(i, m4); continue; }
      const d = Math.exp(-1.6 * dt);
      c.v.x = c.v.x * d + Math.sin(t * 3 + c.ph) * 0.8 * dt;
      c.v.z *= d;
      c.v.y = c.v.y * d - 6 * dt;
      if (c.v.y < -1.4) c.v.y = -1.4 + Math.sin(t * 4 + c.ph) * 0.3;
      c.p.addScaledVector(c.v, dt);
      if (c.p.y < 0.02) { c.p.y = 0.02; c.v.set(0, 0, 0); }
      c.ang += c.spin * dt * (c.p.y > 0.03 ? 1 : 0);
      q4.setFromAxisAngle(c.ax, c.ang);
      m4.compose(c.p, q4, one);
      this.conf.setMatrixAt(i, m4);
    }
    this.conf.instanceMatrix.needsUpdate = true;
  }

  updateExtras(t, dt) {
    const P = this.parts;
    const q = this.q < 1 ? 0.55 : 1;
    // 流れ星
    if (t > T.flash + 0.3 && t < 11.5 && t > (this.nextMeteor || 0)) {
      this.nextMeteor = t + 0.35 + Math.random() * 0.5;
      const dir = Math.random() < 0.5 ? -1 : 1;
      P.spawn(-dir * (20 + Math.random() * 60), 70 + Math.random() * 40, -120 - Math.random() * 40, dir * (45 + Math.random() * 30), -14 - Math.random() * 10, 0, 1.1, COLORS.white, 1.6, 0.2, 0, TRAIL | HOT);
    }
    // ツリーのまわりの噴水花火
    const fountain = (t > T.star && t < T.star + 3.5) || (t > T.open && t < T.end[0]);
    if (fountain && this.tree.visible) {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU + Math.PI / 6;
        const x = Math.sin(a) * 5.4, z = Math.cos(a) * 5.4;
        const n = Math.max(1, Math.round(3 * q));
        for (let i = 0; i < n; i++) {
          const c = Math.random() < 0.75 ? COLORS.gold : COLORS.white;
          P.spawn(x, 0.2, z, (Math.random() - 0.5) * 1.6, 7 + Math.random() * 4, (Math.random() - 0.5) * 1.6, 1.0 + Math.random() * 0.5, c, 0.11, 0.6, 7.5, HOT | CRACKLE);
        }
      }
    }
    // 光の玉
    if (t > T.star && t < T.end[0] && Math.random() < 0.6 * q) {
      const a = Math.random() * TAU, r = 3 + Math.random() * 7;
      const hue = [COLORS.pink, COLORS.blue, COLORS.gold, COLORS.green, COLORS.white][Math.floor(Math.random() * 5)];
      P.spawn(Math.sin(a) * r, 0.5 + Math.random() * 2, Math.cos(a) * r - 1, (Math.random() - 0.5) * 0.3, 0.6 + Math.random() * 0.7, (Math.random() - 0.5) * 0.3, 6 + Math.random() * 3, [hue[0] * 0.55, hue[1] * 0.55, hue[2] * 0.55], 0.32, 0.1, -0.03, 0);
    }
    // 光の粒で文字
    if (this.q >= 0.5) {
      if (!this.fired.has('text') && t >= T.title - 0.05 && t < T.title + 1) { this.fired.add('text'); this.launchText(); }
      const Q = this.textQueue;
      if (Q) {
        const life = T.end[0] + 0.6 - t;
        while (Q.length && Q[0].at <= t) {
          const it = Q.shift();
          const f = this.textFrom;
          const TP = this.textParts;
          const p = TP.cursor;
          TP.spawn(f.x + (Math.random() - 0.5) * 0.8, f.y, f.z, (Math.random() - 0.5) * 10, 6 + Math.random() * 10, (Math.random() - 0.5) * 6, Math.max(0.5, life), it.c, it.s, 3.2, 0, TARGET);
          TP.tgt[p * 3] = it.tx; TP.tgt[p * 3 + 1] = it.ty; TP.tgt[p * 3 + 2] = it.tz;
        }
      }
    }
  }

  updateFireworks(t) {
    const P = this.parts;
    for (const f of this.fwList()) {
      const [tb, x, y, z, type, c1, c2] = f;
      const key = 'fw' + tb;
      const rk = 'rk' + tb;
      if (!this.fired.has(rk) && t >= tb - 0.9 && t < tb) {
        this.fired.add(rk);
        P.spawn(x, 1, z, 0, (y - 1) / 0.9, 0, 0.9, COLORS.gold, 0.25, 0, 0, TRAIL | HOT);
      }
      if (!this.fired.has(key) && t >= tb && t < tb + 1) {
        this.fired.add(key);
        this.burst(new V3(x, y, z), type, c1, c2);
      }
    }
  }
}
