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
      const m = new THREE.Mesh(new THREE.BoxGeometry(...sp.size), sp.inner ? this.innerMat : this.stoneMat);
      m.visible = false;
      this.box.add(m);
      this.parts[n] = { m, sp };
    }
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
        },
        done: () => {
          m.position.copy(to); m.rotation.set(0, 0, 0);
          this.puff(new V3(to.x, sp.inner ? 0.2 : Math.max(0.1, to.y - 1), to.z), sp.inner ? 6 : 14);
          this.shake = 0.12;
          resolve();
        },
      });
    });
  }

  // 全部そろったときの演出
  complete() {
    return new Promise((resolve) => {
      this.anims.push({
        t: 0, dur: 2.6,
        step: (a) => {
          this.glowLight.intensity = Math.sin(a * Math.PI) * 40;
          this.guide.material.opacity = 0.35 * (1 - a);
          this.yawVel = 0.06 * Math.sin(a * Math.PI);
          this.box.position.y = Math.sin(a * Math.PI) * 0.25;
        },
        done: () => { this.box.position.y = 0; resolve(); },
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
