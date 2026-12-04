// YUVANT の立方体パズル（自動で組み上がる演出）
// あとで「自分でパーツをはめる」形にも変えられるよう、組み立ての処理を分けてあります。
import * as THREE from 'three';

const V3 = THREE.Vector3;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const easeOutBack = (t) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 石のテクスチャ（コンクリートのようなざらざら）
function stoneTexture() {
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const R = rng(77);
  g.fillStyle = '#8c8f92';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    const x = R() * S, y = R() * S, r = 2 + R() * 26, v = 110 + R() * 70;
    g.fillStyle = `rgba(${v},${v + 2},${v + 5},${0.05 + R() * 0.08})`;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 9000; i++) {
    const v = R() < 0.5 ? 60 : 200;
    g.fillStyle = `rgba(${v},${v},${v},${0.08 + R() * 0.12})`;
    g.fillRect(R() * S, R() * S, 1 + R() * 2, 1 + R() * 2);
  }
  g.strokeStyle = 'rgba(50,52,55,0.28)';
  for (let i = 0; i < 70; i++) {
    g.lineWidth = 0.5 + R() * 1.2;
    g.beginPath();
    let x = R() * S, y = R() * S;
    g.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += (R() - 0.5) * 60; y += (R() - 0.5) * 60; g.lineTo(x, y); }
    g.stroke();
  }
  // 横すじ（石を削ったような）
  g.strokeStyle = 'rgba(70,72,75,0.18)';
  for (let y = 0; y < S; y += 6 + R() * 10) { g.lineWidth = R() * 1.5; g.beginPath(); g.moveTo(0, y); g.lineTo(S, y + (R() - 0.5) * 8); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// フィルムのテクスチャ
function filmTexture(i, emblem) {
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(40,22,8,0.82)';
  g.fillRect(0, 0, S, S);
  g.fillStyle = 'rgba(255,190,110,0.22)';
  g.fillRect(28, 20, S - 56, S - 40);
  // 送り穴
  g.fillStyle = 'rgba(0,0,0,0.9)';
  for (let y = 10; y < S; y += 22) { g.fillRect(6, y, 12, 12); g.fillRect(S - 18, y, 12, 12); }
  // 図形（8枚それぞれ違う一部。上と正面が合体すると星の紋章になる）
  g.save();
  g.translate(S / 2, S / 2);
  g.strokeStyle = emblem ? 'rgba(255,230,170,0.95)' : 'rgba(255,215,150,0.6)';
  g.lineWidth = emblem ? 6 : 4;
  g.beginPath();
  if (emblem === 'top' || emblem === 'front') {
    for (let k = 0; k < 10; k++) {
      if (emblem === 'top' && k % 2) continue;
      const a = -Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? 34 : 86;
      const a2 = -Math.PI / 2 + ((k + 1) * Math.PI) / 5, r2 = (k + 1) % 2 ? 34 : 86;
      g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      g.lineTo(Math.cos(a2) * r2, Math.sin(a2) * r2);
    }
    g.stroke();
    g.beginPath(); g.arc(0, 0, 100, emblem === 'top' ? Math.PI : 0, emblem === 'top' ? Math.PI * 2 : Math.PI); g.stroke();
  } else {
    g.rotate((i * Math.PI) / 4);
    g.moveTo(-70, -40); g.lineTo(0, -80); g.lineTo(70, -40);
    g.moveTo(-40, 30); g.lineTo(40, 30);
    g.arc(0, 30, 40, 0, Math.PI);
    g.stroke();
  }
  g.restore();
  g.fillStyle = 'rgba(255,220,160,0.7)';
  g.font = 'bold 16px monospace';
  g.fillText(`YV-${String(i + 1).padStart(2, '0')}`, 30, S - 26);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 3x3x3 のマスを、ギザギザにかみ合うパーツに分ける
function makePartition(n = 3, pieces = 9, seed = 2026) {
  const R = rng(seed);
  const id = new Array(n * n * n).fill(-1);
  const idx = (x, y, z) => x + y * n + z * n * n;
  const seeds = [[0, 0, 0], [2, 0, 0], [0, 0, 2], [2, 0, 2], [0, 2, 0], [2, 2, 0], [0, 2, 2], [2, 2, 2], [1, 1, 1]].slice(0, pieces);
  const fronts = seeds.map((s, p) => { id[idx(...s)] = p; return [s]; });
  const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  let left = n * n * n - seeds.length;
  while (left > 0) {
    for (let p = 0; p < pieces && left > 0; p++) {
      const cells = fronts[p];
      for (let tries = 0; tries < 12; tries++) {
        const c = cells[Math.floor(R() * cells.length)];
        const d = dirs[Math.floor(R() * 6)];
        const x = c[0] + d[0], y = c[1] + d[1], z = c[2] + d[2];
        if (x < 0 || y < 0 || z < 0 || x >= n || y >= n || z >= n) continue;
        if (id[idx(x, y, z)] !== -1) continue;
        id[idx(x, y, z)] = p;
        cells.push([x, y, z]);
        left--;
        break;
      }
    }
  }
  return { id, n, idx };
}

// パーツの形を作る（同じパーツ同士の間には線が出ないように、外側とほかのパーツに面する面だけ作る）
function pieceGeometry(part, p) {
  const { id, n, idx } = part;
  const pos = [], nor = [], uv = [];
  const inset = 0.014;
  const faces = [
    { d: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] }, { d: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
    { d: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] }, { d: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
    { d: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] }, { d: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
  ];
  const off = (n - 1) / 2;
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (id[idx(x, y, z)] !== p) continue;
    for (const f of faces) {
      const nx = x + f.d[0], ny = y + f.d[1], nz = z + f.d[2];
      const inside = nx >= 0 && ny >= 0 && nz >= 0 && nx < n && ny < n && nz < n;
      if (inside && id[idx(nx, ny, nz)] === p) continue;
      const c = new V3(x - off, y - off, z - off).addScaledVector(new V3(...f.d), 0.5 - inset);
      const U = new V3(...f.u).multiplyScalar(0.5), Vv = new V3(...f.v).multiplyScalar(0.5);
      // 同じパーツの隣があるときは、角のすき間を作らない
      const ext = (dir) => {
        const ax = x + dir[0], ay = y + dir[1], az = z + dir[2];
        const same = ax >= 0 && ay >= 0 && az >= 0 && ax < n && ay < n && az < n && id[idx(ax, ay, az)] === p;
        return same ? 0.5 : 0.5 - inset;
      };
      const uP = ext(f.u), uN = ext(f.u.map((q) => -q)), vP = ext(f.v), vN = ext(f.v.map((q) => -q));
      const U1 = new V3(...f.u), V1 = new V3(...f.v);
      const corners = [
        c.clone().addScaledVector(U1, -uN).addScaledVector(V1, -vN), c.clone().addScaledVector(U1, uP).addScaledVector(V1, -vN),
        c.clone().addScaledVector(U1, uP).addScaledVector(V1, vP), c.clone().addScaledVector(U1, -uN).addScaledVector(V1, vP),
      ];
      void U; void Vv;
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const q = corners[k];
        pos.push(q.x, q.y, q.z);
        nor.push(...f.d);
        // 面ごとに平らに貼る（パーツをまたいでも模様がつながる）
        const a = Math.abs(f.d[0]) ? [q.z, q.y] : Math.abs(f.d[1]) ? [q.x, q.z] : [q.x, q.y];
        uv.push(a[0] / 3 + 0.5, a[1] / 3 + 0.5);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

export class CubePuzzle {
  constructor(canvas, labelEl) {
    this.cv = canvas;
    this.label = labelEl;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8d95a2);
    this.scene.fog = new THREE.Fog(0x8d95a2, 14, 34);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    this.build();
    this.resize();
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
  }

  resize() {
    const W = window.innerWidth, H = window.innerHeight;
    this.renderer.setSize(W, H, false);
    this.camera.aspect = W / H;
    this.portrait = H > W;
    this.camera.fov = this.portrait ? 58 : 40;
    this.camera.updateProjectionMatrix();
  }

  build() {
    const S = this.scene;
    S.add(new THREE.HemisphereLight(0xdfe6f2, 0x4a4d55, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(-5, 9, 6);
    S.add(sun);
    this.glowLight = new THREE.PointLight(0xffc070, 0, 12, 1.4);
    this.glowLight.position.set(0, 1.5, 0);
    S.add(this.glowLight);

    // 床と丸い台
    const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshStandardMaterial({ color: 0xa9b0bc, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.62;
    S.add(floor);
    const padTex = stoneTexture();
    padTex.repeat.set(3, 3);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.8, 0.6, 64), new THREE.MeshStandardMaterial({ color: 0x3a3b3f, map: padTex, roughness: 1 }));
    pad.position.y = -0.31;
    S.add(pad);

    // 立方体のパーツ
    const tex = stoneTexture();
    this.stoneMat = new THREE.MeshStandardMaterial({ color: 0xd8dade, map: tex, bumpMap: tex, bumpScale: 0.025, roughness: 0.95, transparent: true, opacity: 1 });
    const part = makePartition(3, 9);
    this.cube = new THREE.Group();
    this.cube.position.y = 1.5;
    S.add(this.cube);
    this.pieces = [];
    const R = rng(9);
    for (let p = 0; p < 9; p++) {
      const geo = pieceGeometry(part, p);
      geo.computeBoundingBox();
      const cen = geo.boundingBox.getCenter(new V3());
      const m = new THREE.Mesh(geo, this.stoneMat);
      const dir = cen.lengthSq() < 0.01 ? new V3(0, 1, 0) : cen.clone().normalize();
      this.cube.add(m);
      this.pieces.push({ m, from: dir.multiplyScalar(9).add(new V3((R() - 0.5) * 3, 3 + R() * 3, (R() - 0.5) * 3)), rot: new THREE.Euler((R() - 0.5) * 4, (R() - 0.5) * 4, (R() - 0.5) * 4), center: cen.lengthSq() < 0.01 });
    }
    // 中央のパーツは最初に置く（中にあるので見えない）
    this.pieces.sort((a, b) => (b.center ? 1 : 0) - (a.center ? 1 : 0));
    // フィルムを差し込むすき間
    const slotMat = new THREE.MeshBasicMaterial({ color: 0x101012 });
    this.slots = new THREE.Group();
    const topSlot = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.02, 0.08), slotMat);
    topSlot.position.set(0, 1.5 + 0.001, 0);
    const frontSlot = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.02), slotMat);
    frontSlot.position.set(0, 0, 1.5 + 0.001);
    this.slots.add(topSlot, frontSlot);
    this.slots.visible = false;
    this.cube.add(this.slots);

    // フィルム
    this.films = [];
    for (let i = 0; i < 8; i++) {
      const emblem = i === 6 ? 'top' : i === 7 ? 'front' : null;
      const mat = new THREE.MeshStandardMaterial({ map: filmTexture(i, emblem), transparent: true, side: THREE.DoubleSide, roughness: 0.4, emissive: 0x3a1c00, emissiveIntensity: 0.6, depthWrite: false });
      const f = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5), mat);
      f.visible = false;
      this.cube.add(f);
      this.films.push(f);
    }
    // 光
    const gc = document.createElement('canvas');
    gc.width = gc.height = 128;
    const gg = gc.getContext('2d');
    const gr = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(0.3, 'rgba(255,200,120,0.5)'); gr.addColorStop(1, 'rgba(255,180,90,0)');
    gg.fillStyle = gr; gg.fillRect(0, 0, 128, 128);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, opacity: 0 }));
    this.glow.scale.setScalar(6);
    this.cube.add(this.glow);
    // ほこり
    this.dust = [];
    const dg = new THREE.SphereGeometry(0.06, 6, 4);
    const dm = new THREE.MeshBasicMaterial({ color: 0xc9ccd2, transparent: true, opacity: 0.7 });
    for (let i = 0; i < 60; i++) { const d = new THREE.Mesh(dg, dm); d.visible = false; S.add(d); this.dust.push({ d, v: new V3(), life: 0 }); }
  }

  setLabel(text) { if (this.label && this.label.textContent !== text) this.label.textContent = text; }

  puff(at) {
    let k = 0;
    for (const p of this.dust) {
      if (p.life > 0) continue;
      p.d.position.copy(at);
      p.v.set((Math.random() - 0.5) * 4, Math.random() * 2.5, (Math.random() - 0.5) * 4);
      p.life = 0.8 + Math.random() * 0.5;
      p.d.visible = true;
      if (++k > 10) break;
    }
  }

  // 自動で組み上がる演出。終わったら resolve する
  playAuto() {
    return new Promise((resolve) => {
      const t0 = performance.now();
      let last = t0;
      const NP = this.pieces.length;
      const pieceT = (i) => 0.3 + i * 0.62;
      const tFilms = pieceT(NP) + 0.6;
      const filmT = (i) => tFilms + 1.0 + i * 0.55;
      const tMerge = filmT(6) + 0.4;
      const tDone = tMerge + 2.2;
      const landed = new Set();
      const loop = (now) => {
        const t = (now - t0) / 1000;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        // カメラ：ゆっくり回りながら、最後は正面へ
        const ang = 0.9 - easeInOut(seg(t, 0, tMerge)) * 0.9 + Math.sin(t * 0.4) * 0.05 * (1 - seg(t, tMerge - 1, tMerge));
        const dist = (this.portrait ? 11.5 : 9.6) - seg(t, tMerge, tDone) * 1.2;
        let shake = 0;
        for (const i of landed) shake += Math.max(0, 0.12 - (t - pieceT(i) - 0.55) * 0.4);
        this.camera.position.set(Math.sin(ang) * dist + (Math.random() - 0.5) * shake * 0.3, 5.2 - seg(t, tFilms, tDone) * 1.4 + (Math.random() - 0.5) * shake * 0.3, Math.cos(ang) * dist);
        this.camera.lookAt(0, 1.4, 0);
        // パーツ
        this.pieces.forEach((p, i) => {
          const a = seg(t, pieceT(i), pieceT(i) + 0.55);
          p.m.visible = a > 0;
          const e = easeOutBack(a);
          p.m.position.copy(p.from).multiplyScalar(1 - e);
          p.m.rotation.set(p.rot.x * (1 - easeOut(a)), p.rot.y * (1 - easeOut(a)), p.rot.z * (1 - easeOut(a)));
          if (a >= 1 && !landed.has(i)) {
            landed.add(i);
            const w = new V3(); p.m.getWorldPosition(w);
            this.puff(new V3(w.x * 0.3, 0.1, w.z * 0.3 + 1.6));
          }
        });
        if (t < tFilms) this.setLabel(`ASSEMBLING ${Math.min(NP, landed.size)}/${NP}`);
        // 透けて中が見えるように
        const clear = seg(t, tFilms, tFilms + 0.8) * (1 - seg(t, tMerge + 0.6, tMerge + 1.4));
        this.stoneMat.opacity = 1 - clear * 0.62;
        this.stoneMat.depthWrite = clear < 0.05;
        this.slots.visible = t > tFilms;
        // フィルム（6枚は中へ、2枚は上と正面へ）
        this.films.forEach((f, i) => {
          if (i < 6) {
            const a = seg(t, filmT(i), filmT(i) + 0.5);
            f.visible = t > tFilms + 0.3;
            const z = -1.1 + i * 0.44;
            const hover = (1 - seg(t, tFilms + 0.3, tFilms + 0.9));
            f.position.set(0, (3.8 + i * 0.12) * (1 - easeInOut(a)) + hover * 2, z);
            f.rotation.set(0, (1 - easeOut(a)) * (i % 2 ? 0.6 : -0.6), 0);
            f.material.emissiveIntensity = 0.6 + (a > 0 && a < 1 ? 1.4 : 0);
          } else {
            const a = seg(t, filmT(i), filmT(i) + 0.55);
            f.visible = t > tFilms + 0.3;
            const m = seg(t, tMerge, tMerge + 1.2);
            if (i === 6) {
              // 上のフィルム：上から降りて上の面へ → 合体で正面の角へ
              f.position.set(0, 4.6 - easeOut(a) * 3.08 + Math.sin(t * 3) * 0.03 * (1 - a), 0);
              f.rotation.set(-Math.PI / 2 + easeInOut(m) * Math.PI / 4, 0, 0);
              f.position.y += easeInOut(m) * 0.25;
              f.position.z += easeInOut(m) * 1.0;
            } else {
              // 正面のフィルム：前から近づいて正面へ → 合体
              f.position.set(0, 0, 4.6 - easeOut(a) * 3.08);
              f.rotation.set(-easeInOut(m) * Math.PI / 4, 0, 0);
              f.position.y += easeInOut(m) * 1.0;
              f.position.z += easeInOut(m) * 0.25;
            }
            f.material.emissiveIntensity = 0.8 + m * 3;
          }
        });
        if (t >= tFilms && t < tMerge) {
          const k = this.films.filter((f, i) => t > filmT(i) + 0.5).length;
          this.setLabel(`INSERTING FILM ${Math.min(8, k)}/8`);
        }
        // 合体と完成
        const flash = seg(t, tMerge + 1.0, tMerge + 1.25) * (1 - seg(t, tMerge + 1.25, tMerge + 2.2));
        this.glow.material.opacity = flash;
        this.glow.position.set(0, 1.5, 1.5);
        this.glow.scale.setScalar(4 + flash * 6);
        this.glowLight.intensity = flash * 30 + seg(t, tMerge, tMerge + 1) * 4;
        if (t > tMerge + 1.2) { this.films[6].visible = false; this.films[7].visible = false; }
        if (t >= tMerge && t < tMerge + 1.2) this.setLabel('SYNCHRONIZING…');
        if (t >= tMerge + 1.2) this.setLabel('COMPLETE');
        // ほこり
        for (const p of this.dust) {
          if (p.life <= 0) continue;
          p.life -= dt;
          p.v.y -= 3 * dt;
          p.d.position.addScaledVector(p.v, dt);
          p.d.material.opacity = 0.7;
          if (p.life <= 0 || p.d.position.y < 0) { p.d.visible = false; p.life = 0; }
        }
        this.renderer.render(this.scene, this.camera);
        if (t < tDone) requestAnimationFrame(loop);
        else resolve();
      };
      requestAnimationFrame(loop);
    });
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
    });
    this.renderer.dispose();
    try { this.renderer.forceContextLoss(); } catch {}
  }
}
