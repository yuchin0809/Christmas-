// YUVANT の立方体パズル（自分で組み立てる）
// 薄い板 5面（底・正面・背面・左・右）で箱を作り、中に板を5枚差し込み、最後にフタを閉める（全11パーツ）
import * as THREE from 'three';

const V3 = THREE.Vector3;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const easeOutBack = (t) => { const c1 = 1.3, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 石のようなグレーのテクスチャ
export function stoneCanvas(size = 512, seed = 77, base = '#8c8f92') {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const R = rng(seed);
  const k = size / 512;
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 2600 * k * k; i++) {
    const x = R() * size, y = R() * size, r = (2 + R() * 26) * k, v = 110 + R() * 70;
    g.fillStyle = `rgba(${v},${v + 2},${v + 5},${0.05 + R() * 0.08})`;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 9000 * k * k; i++) {
    const v = R() < 0.5 ? 60 : 200;
    g.fillStyle = `rgba(${v},${v},${v},${0.08 + R() * 0.12})`;
    g.fillRect(R() * size, R() * size, 1 + R() * 2, 1 + R() * 2);
  }
  g.strokeStyle = 'rgba(50,52,55,0.25)';
  for (let i = 0; i < 60 * k; i++) {
    g.lineWidth = 0.5 + R() * 1.2;
    g.beginPath();
    let x = R() * size, y = R() * size;
    g.moveTo(x, y);
    for (let j = 0; j < 4; j++) { x += (R() - 0.5) * 60 * k; y += (R() - 0.5) * 60 * k; g.lineTo(x, y); }
    g.stroke();
  }
  return c;
}

// 火花（光る粒）
const SPARK_VS = `attribute float size; attribute vec3 color; varying vec3 vC; void main(){ vC = color; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = size * 300.0 / max(0.5, -mv.z); gl_Position = projectionMatrix*mv; }`;
const SPARK_FS = `varying vec3 vC; void main(){ float d = length(gl_PointCoord-0.5); float a = 1.0 - smoothstep(0.0,0.5,d); float c = 1.0 - smoothstep(0.0,0.15,d); gl_FragColor = vec4(vC*(a*a*0.8 + c*1.4), 1.0); }`;
class Sparks {
  constructor(n) {
    this.n = n; this.i = 0;
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3); this.size = new Float32Array(n);
    this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n); this.base = new Float32Array(n * 3); this.s0 = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: SPARK_VS, fragmentShader: SPARK_FS, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.points.frustumCulled = false;
  }
  spawn(p, v, life, c, size) {
    const i = this.i; this.i = (i + 1) % this.n;
    this.pos.set([p.x, p.y, p.z], i * 3); this.vel.set([v.x, v.y, v.z], i * 3); this.base.set(c, i * 3);
    this.life[i] = life; this.max[i] = life; this.s0[i] = size;
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.size[i] = 0; continue; }
      this.life[i] -= dt;
      const i3 = i * 3, d = Math.exp(-1.8 * dt);
      this.vel[i3] *= d; this.vel[i3 + 1] = this.vel[i3 + 1] * d - 6 * dt; this.vel[i3 + 2] *= d;
      this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      if (this.pos[i3 + 1] < 0.02) { this.pos[i3 + 1] = 0.02; this.vel[i3 + 1] *= -0.35; }
      const f = Math.max(0, this.life[i] / this.max[i]);
      const fl = f < 0.4 ? (Math.random() < 0.5 ? 0.2 : 1.3) : 1;
      this.col[i3] = this.base[i3] * f * fl; this.col[i3 + 1] = this.base[i3 + 1] * f * fl; this.col[i3 + 2] = this.base[i3 + 2] * f * fl;
      this.size[i] = this.s0[i] * (0.4 + 0.6 * f);
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = true; a.color.needsUpdate = true; a.size.needsUpdate = true;
  }
}
const RED = [2.2, 0.35, 0.25], WHITE = [2.0, 1.8, 1.6], ORANGE = [2.2, 0.9, 0.3];

// 番号ごとのパーツ（1〜11）
const W = 3, T = 0.12, H = 3;
export const PART_NAMES = { 1: '底', 2: '正面', 3: '背面', 4: '左', 5: '右', 6: '中の板', 7: '中の板', 8: '中の板', 9: '中の板', 10: '中の板', 11: 'フタ' };
function partSpec(n) {
  const inner = W - 2 * T;
  switch (n) {
    case 1: return { size: [W, T, W], pos: [0, T / 2, 0], from: [0, -4, 0] };
    case 2: return { size: [W, H - T, T], pos: [0, T + (H - T) / 2 - T / 2, W / 2 - T / 2], from: [0, 0, 6] };
    case 3: return { size: [W, H - T, T], pos: [0, T + (H - T) / 2 - T / 2, -W / 2 + T / 2], from: [0, 0, -6] };
    case 4: return { size: [T, H - T, inner], pos: [-W / 2 + T / 2, T + (H - T) / 2 - T / 2, 0], from: [-6, 0, 0] };
    case 5: return { size: [T, H - T, inner], pos: [W / 2 - T / 2, T + (H - T) / 2 - T / 2, 0], from: [6, 0, 0] };
    case 11: return { size: [W, T, W], pos: [0, H - T / 2, 0], from: [0, 6, 0], lid: true };
    default: {
      const i = n - 6; // 中の板 0〜4
      const z = -0.96 + i * 0.48;
      return { size: [inner - 0.08, H - 2 * T - 0.1, 0.06], pos: [0, T + (H - 2 * T - 0.1) / 2 + 0.02, z], from: [0, 7, 0], inner: true };
    }
  }
}

export class BoxPuzzle {
  constructor(canvas) {
    this.cv = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.setClearColor(0x000000, 0);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    this.yaw = 0.65;
    this.yawVel = 0;
    this.anims = [];
    this.placed = new Set();
    this.build();
    this.resize();
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this.setupDrag();
    this.running = true;
    this.last = performance.now();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  resize() {
    const w = this.cv.clientWidth || window.innerWidth, h = this.cv.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 48 : 38;
    this.camera.updateProjectionMatrix();
  }

  // 指で左右になぞると、箱を回して見られる
  setupDrag() {
    let x0 = null, last = 0;
    const down = (x) => { x0 = x; last = x; this.yawVel = 0; };
    const move = (x) => { if (x0 === null) return; const d = (x - last) * 0.008; this.yaw -= d; this.yawVel = -d; last = x; };
    const up = () => { x0 = null; };
    this.cv.addEventListener('pointerdown', (e) => down(e.clientX));
    this.cv.addEventListener('pointermove', (e) => move(e.clientX));
    window.addEventListener('pointerup', up);
    this.cv.addEventListener('pointercancel', up);
  }

  build() {
    const S = this.scene;
    S.add(new THREE.HemisphereLight(0xeef2fa, 0x5a5d66, 1.9));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(-5, 9, 6);
    S.add(sun);
    const rim = new THREE.DirectionalLight(0xff5a4a, 0.5);
    rim.position.set(6, 3, -6);
    S.add(rim);
    this.glowLight = new THREE.PointLight(0xffd6a0, 0, 14, 1.4);
    this.glowLight.position.set(0, 1.6, 0);
    S.add(this.glowLight);

    // 台座
    const padTex = new THREE.CanvasTexture(stoneCanvas(256, 5, '#4a4b50'));
    padTex.colorSpace = THREE.SRGBColorSpace;
    const padMat = new THREE.MeshStandardMaterial({ color: 0x9a9ca2, map: padTex, roughness: 1 });
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.7, 0.5, 64), padMat);
    pad.position.y = -0.25;
    S.add(pad);
    const pad2 = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 4.1, 0.25, 64), padMat);
    pad2.position.y = -0.62;
    S.add(pad2);
    // 台座のふちの赤い光
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.55, 0.035, 8, 96), new THREE.MeshBasicMaterial({ color: 0xff3a30 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.01;
    S.add(ring);
    this.ring = ring;
    // 置く場所の目印（うっすら）
    const guide = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, H, W)), new THREE.LineBasicMaterial({ color: 0xaf1919, transparent: true, opacity: 0.35 }));
    guide.position.y = H / 2;
    S.add(guide);
    this.guide = guide;

    // パーツ
    const tex = new THREE.CanvasTexture(stoneCanvas(512, 77));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    this.stoneMat = new THREE.MeshStandardMaterial({ color: 0xd4d6da, map: tex, bumpMap: tex, bumpScale: 0.02, roughness: 0.95 });
    this.innerMat = new THREE.MeshStandardMaterial({ color: 0xc4c6cb, map: tex, bumpMap: tex, bumpScale: 0.02, roughness: 0.9 });
    this.parts = {};
    this.box = new THREE.Group();
    S.add(this.box);
    for (let n = 1; n <= 11; n++) {
      const sp = partSpec(n);
      const geo = new THREE.BoxGeometry(...sp.size);
      const m = new THREE.Mesh(geo, sp.inner ? this.innerMat : this.stoneMat);
      m.visible = false;
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const glow = new THREE.Mesh(new THREE.BoxGeometry(sp.size[0] + 0.05, sp.size[1] + 0.05, sp.size[2] + 0.05), glowMat);
      const edgeMat = new THREE.LineBasicMaterial({ color: 0xff6a50, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat);
      m.add(glow, edges);
      this.box.add(m);
      this.parts[n] = { m, sp, glowMat, edgeMat, glowT: 99 };
    }
    this.sparks = new Sparks(900);
    S.add(this.sparks.points);
    this.rings = [];
    for (let i = 0; i < 4; i++) {
      const rm = new THREE.MeshBasicMaterial({ color: 0xff4a3a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const r = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 96), rm);
      r.rotation.x = -Math.PI / 2;
      r.position.y = 0.03;
      r.visible = false;
      S.add(r);
      this.rings.push({ r, t: 99, dur: 0.8, size: 4.5 });
    }
    const pc = document.createElement('canvas');
    pc.width = 4; pc.height = 128;
    const pg = pc.getContext('2d');
    const pgr = pg.createLinearGradient(0, 0, 0, 128);
    pgr.addColorStop(0, 'rgba(255,90,70,0)'); pgr.addColorStop(0.7, 'rgba(255,120,90,0.7)'); pgr.addColorStop(1, 'rgba(255,230,210,1)');
    pg.fillStyle = pgr; pg.fillRect(0, 0, 4, 128);
    this.pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 14, 32, 1, true), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pc), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.pillar.position.y = 7;
    S.add(this.pillar);
    this.flashLight = new THREE.PointLight(0xff5040, 0, 16, 1.3);
    S.add(this.flashLight);
    this.flashPow = 0;
    // ほこり
    this.dust = [];
    const dg = new THREE.SphereGeometry(0.05, 6, 4);
    const dm = new THREE.MeshBasicMaterial({ color: 0xc9ccd2, transparent: true, opacity: 0.75 });
    for (let i = 0; i < 50; i++) { const d = new THREE.Mesh(dg, dm); d.visible = false; S.add(d); this.dust.push({ d, v: new V3(), life: 0 }); }
  }

  puff(at, n = 14) {
    let k = 0;
    for (const p of this.dust) {
      if (p.life > 0) continue;
      p.d.position.copy(at).add(new V3((Math.random() - 0.5) * 2.5, 0, (Math.random() - 0.5) * 2.5));
      p.v.set((Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3);
      p.life = 0.7 + Math.random() * 0.5;
      p.d.visible = true;
      if (++k >= n) break;
    }
  }

  isPlaced(n) { return this.placed.has(n); }
  placedCount() { return this.placed.size; }

  // パーツ n を所定の場所へ（アニメーション付き）。終わったら resolve
  place(n) {
    const P = this.parts[n];
    if (!P || this.placed.has(n)) return Promise.resolve();
    this.placed.add(n);
    const { m, sp } = P;
    m.visible = true;
    const to = new V3(...sp.pos);
    const from = to.clone().add(new V3(...sp.from)).add(new V3(0, sp.inner || sp.lid ? 0 : 3, 0));
    const rot = sp.inner || sp.lid ? new THREE.Euler(0, 0, 0) : new THREE.Euler((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6);
    m.position.copy(from);
    // 箱の中が見えるように、正面の板を置くときは少しだけ回り込む
    return new Promise((resolve) => {
      this.anims.push({
        t: 0, dur: sp.inner ? 1.0 : 0.9,
        step: (a) => {
          const e = sp.inner ? easeInOut(a) : easeOutBack(a);
          m.position.lerpVectors(from, to, e);
          const r = 1 - easeOut(a);
          m.rotation.set(rot.x * r, rot.y * r, rot.z * r);
          if (a < 0.95) {
            for (let k = 0; k < 3; k++) this.sparks.spawn(m.position.clone().add(new V3((Math.random() - 0.5) * sp.size[0], (Math.random() - 0.5) * sp.size[1], (Math.random() - 0.5) * sp.size[2])), new V3((Math.random() - 0.5) * 0.6, 0.3, (Math.random() - 0.5) * 0.6), 0.6, Math.random() < 0.3 ? WHITE : RED, 0.12);
          }
          P.glowMat.opacity = 0.15 * a;
          P.edgeMat.opacity = 0.6 * a;
        },
        done: () => {
          m.position.copy(to); m.rotation.set(0, 0, 0);
          this.puff(new V3(to.x, sp.inner ? 0.2 : Math.max(0.1, to.y - 1), to.z), sp.inner ? 6 : 14);
          this.impact(n);
          resolve();
        },
      });
    });
  }

  // 3回まちがえたとき：はまっていたパーツを全部はじき飛ばして、最初の状態に戻す
  reset() {
    const list = [...this.placed];
    this.placed.clear();
    if (!list.length) return Promise.resolve();
    this.shake = 0.6;
    return new Promise((resolve) => {
      let left = list.length;
      for (const n of list) {
        const P = this.parts[n];
        const m = P.m;
        const from = m.position.clone();
        const dir = new V3(from.x, 0, from.z);
        if (dir.lengthSq() < 0.01) dir.set(Math.random() - 0.5, 0, Math.random() - 0.5);
        dir.normalize();
        const to = from.clone().add(dir.multiplyScalar(4 + Math.random() * 2)).add(new V3(0, 3 + Math.random() * 2, 0));
        const rot = new THREE.Euler(Math.random() * 4, Math.random() * 4, Math.random() * 4);
        P.glowT = 99;
        this.anims.push({
          t: 0, dur: 0.85,
          step: (a) => {
            const e = a * a;
            m.position.lerpVectors(from, to, e);
            m.rotation.set(rot.x * e, rot.y * e, rot.z * e);
            P.glowMat.opacity = 0.4 * (1 - a);
            P.edgeMat.opacity = 1 - a;
            if (a < 0.5) this.sparks.spawn(m.position.clone(), new V3((Math.random() - 0.5) * 2, Math.random() * 1.5, (Math.random() - 0.5) * 2), 0.7, RED, 0.14);
          },
          done: () => {
            m.visible = false;
            m.position.copy(from);
            m.rotation.set(0, 0, 0);
            P.glowMat.opacity = 0;
            P.edgeMat.opacity = 0;
            if (--left === 0) resolve();
          },
        });
      }
      this.puff(new V3(0, 0.3, 0), 30);
    });
  }

  // パーツがはまった瞬間の演出
  impact(n) {
    const P = this.parts[n];
    const { sp } = P;
    P.glowT = 0;
    const c = new V3(...sp.pos);
    for (let k = 0; k < 90; k++) {
      const p = c.clone().add(new V3((Math.random() - 0.5) * sp.size[0], (Math.random() - 0.5) * sp.size[1], (Math.random() - 0.5) * sp.size[2]));
      const v = p.clone().sub(new V3(0, 1.2, 0)).normalize().multiplyScalar(2 + Math.random() * 5).add(new V3(0, 2 + Math.random() * 3, 0));
      this.sparks.spawn(p, v, 0.6 + Math.random() * 0.7, [RED, WHITE, ORANGE][k % 3], 0.1 + Math.random() * 0.1);
    }
    this.ringStart(0, 0.7, 4.6);
    this.flashLight.position.copy(c).add(new V3(0, 0.5, 0));
    this.flashPow = 30;
    this.shake = 0.35;
  }

  ringStart(delay, dur, size) {
    const r = this.rings.find((x) => x.t > x.dur) || this.rings[0];
    r.t = -delay; r.dur = dur; r.size = size;
  }

  // 全部そろったときの演出
  complete() {
    return new Promise((resolve) => {
      let burst = false;
      this.anims.push({
        t: 0, dur: 4.0,
        step: (a) => {
          const t = a * 4.0;
          const pulse = 0.5 + 0.5 * Math.sin(t * 14);
          const env = Math.min(1, t / 0.8) * (t < 3.2 ? 1 : 1 - (t - 3.2) / 0.8);
          for (const n in this.parts) {
            const P = this.parts[n];
            P.glowT = 99;
            P.edgeMat.opacity = env * (0.6 + 0.4 * pulse);
            P.glowMat.opacity = env * 0.25 * pulse;
          }
          const lift = Math.sin(clamp((t - 0.3) / 2.6) * Math.PI);
          this.box.position.y = lift * 0.9;
          this.box.rotation.y = easeInOut(clamp((t - 0.4) / 2.4)) * Math.PI * 2;
          this.glowLight.intensity = lift * 45;
          this.guide.material.opacity = 0.35 * (1 - clamp(t));
          const pil = clamp((t - 1.4) / 0.3) * (1 - clamp((t - 2.6) / 1.0));
          this.pillar.material.opacity = pil * 0.85;
          this.pillar.scale.set(1 + pil * 0.2, 1, 1 + pil * 0.2);
          if (!burst && t > 1.6) {
            burst = true;
            const c = new V3(0, 2.4, 0);
            for (let k = 0; k < 420; k++) {
              const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
              const v = new V3(r * Math.cos(th), u * 0.8 + 0.4, r * Math.sin(th)).multiplyScalar(4 + Math.random() * 9);
              this.sparks.spawn(c.clone(), v, 0.9 + Math.random() * 1.2, [RED, WHITE, ORANGE, RED][k % 4], 0.12 + Math.random() * 0.14);
            }
            this.ringStart(0, 0.9, 6);
            this.ringStart(0.18, 1.1, 8.5);
            this.flashLight.position.set(0, 2.5, 0);
            this.flashPow = 60;
            this.shake = 0.6;
            if (this.onBurst) this.onBurst();
          }
        },
        done: () => { this.box.position.y = 0; this.box.rotation.y = 0; resolve(); },
      });
    });
  }

  _loop(now) {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    for (let i = this.anims.length - 1; i >= 0; i--) {
      const A = this.anims[i];
      A.t += dt;
      const a = clamp(A.t / A.dur);
      A.step(a);
      if (a >= 1) { this.anims.splice(i, 1); A.done(); }
    }
    for (const n in this.parts) {
      const P = this.parts[n];
      if (P.glowT < 5) {
        P.glowT += dt;
        const g = Math.max(0, 1 - P.glowT / 0.9);
        P.glowMat.opacity = 0.45 * g * g;
        P.edgeMat.opacity = P.glowT < 0.9 ? Math.min(1, 0.15 + g) : Math.max(0.12, 1 - (P.glowT - 0.9));
      }
    }
    for (const R of this.rings) {
      if (R.t > R.dur + 0.1) { R.r.visible = false; continue; }
      R.t += dt;
      const a = clamp(R.t / R.dur);
      R.r.visible = R.t >= 0;
      R.r.scale.setScalar(0.3 + easeOut(a) * R.size);
      R.r.material.opacity = (1 - a) * 0.9;
    }
    this.sparks.update(dt);
    this.flashPow *= Math.exp(-dt * 7);
    this.flashLight.intensity = this.flashPow;
    this.yaw += this.yawVel;
    this.yawVel *= 0.94;
    if (Math.abs(this.yawVel) < 0.0004) this.yaw += dt * 0.08;
    const portrait = this.camera.aspect < 1;
    const dist = portrait ? 10.2 : 9.2;
    const sh = (this.shake || 0);
    this.shake = sh * 0.88;
    this.camera.position.set(Math.sin(this.yaw) * dist + (Math.random() - 0.5) * sh, 6.4 + (Math.random() - 0.5) * sh, Math.cos(this.yaw) * dist);
    this.camera.lookAt(0, 1.0, 0);
    this.ring.material.color.setRGB(1, 0.23 + 0.1 * Math.sin(now / 400), 0.19);
    for (const p of this.dust) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.v.y -= 3 * dt;
      p.d.position.addScaledVector(p.v, dt);
      if (p.life <= 0 || p.d.position.y < 0) { p.d.visible = false; p.life = 0; }
    }
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(this._loop);
  }

  dispose() {
    this.running = false;
    window.removeEventListener('resize', this._onResize);
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
    });
    this.renderer.dispose();
    try { this.renderer.forceContextLoss(); } catch {}
  }
}
