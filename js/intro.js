// クリスマスのオープニング演出（約30秒）＋ 思い出パート用の背景
// すべて Canvas でリアルタイム描画しています。

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeGlow(rgb) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `rgba(${rgb},1)`);
  gr.addColorStop(0.18, `rgba(${rgb},0.65)`);
  gr.addColorStop(0.45, `rgba(${rgb},0.16)`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return c;
}

const GLOWS = {
  white: '255,255,255', gold: '255,204,92', warm: '255,168,72', red: '255,64,64',
  green: '96,255,150', blue: '120,175,255', pink: '255,120,205',
};
const BULBS = ['red', 'gold', 'green', 'blue', 'pink', 'warm'];
const BULB_CORE = { red: '#ffd0d0', gold: '#fff3c4', green: '#d6ffe4', blue: '#dbe8ff', pink: '#ffe0f3', warm: '#fff0d8', white: '#ffffff' };

export class ChristmasScene {
  constructor(canvas, opts = {}) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.name = opts.name || '';
    this.duration = 30;
    this.mode = 'idle';
    this.t = 0;
    this.clock = 0;
    this.trail = [];
    this.snow = [];
    this.onEnd = null;
    this.skipAt = null;
    this.sprites = {};
    for (const k in GLOWS) this.sprites[k] = makeGlow(GLOWS[k]);
    this._loop = this._loop.bind(this);
    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.last = performance.now();
    requestAnimationFrame(this._loop);
  }

  // ---------- 公開メソッド ----------
  start(offset = 0) {
    this.mode = 'intro';
    this.skipAt = null;
    this.trail = [];
    this.t0 = performance.now() - offset * 1000;
    this.t = offset;
  }
  skip() {
    if (this.mode === 'intro' && this.skipAt === null) this.skipAt = this.t;
  }
  setName(n) { this.name = n || ''; }

  // ---------- レイアウト ----------
  resize() {
    const W = this.cv.clientWidth || innerWidth;
    const H = this.cv.clientHeight || innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cv.width = Math.round(W * dpr);
    this.cv.height = Math.round(H * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.W = W; this.H = H; this.dpr = dpr;
    this.U = Math.min(W, H) / 400;
    this.portrait = H >= W;
    this.layout();
  }

  layout() {
    const { W, H, U } = this;
    const R = rng(20251225);

    this.stars = [];
    const ns = Math.min(260, Math.round(90 + (W * H) / 4500));
    for (let i = 0; i < ns; i++) {
      const big = R() < 0.08;
      this.stars.push({ x: R() * W, y: R() * H * 1.05, r: big ? 1.4 + R() * 0.9 : 0.5 + R() * 0.9, big, ph: R() * TAU, sp: 0.8 + R() * 2.4 });
    }

    this.moonR = Math.min(W, H) * 0.19;
    this.moon0 = { x: W * 0.64, y: H * (this.portrait ? 0.46 : 0.5) };
    this.moon1 = { x: W * 0.8, y: H * 0.13 };

    this.gy = H * (this.portrait ? 0.8 : 0.83);
    this.Th = Math.min(H * 0.44, 300 * U * (this.portrait ? 1 : 1.12));
    this.cx = W / 2;
    const hwT = this.Th * 0.36;

    // 家
    const palette = [
      { a: '#7a2633', b: '#521824' }, { a: '#2c4a7a', b: '#1d3157' }, { a: '#2f6250', b: '#1e4236' },
      { a: '#8a6a3c', b: '#5e4525' }, { a: '#5d3a6e', b: '#3d264a' },
    ];
    const mkHouse = (x, w, h, scale, back) => {
      const col = palette[Math.floor(R() * palette.length)];
      const roofH = h * (0.55 + R() * 0.25);
      const cols = w > 80 * U * scale ? 3 : 2;
      const windows = [];
      const ww = w * 0.16, wh = h * 0.26;
      for (let c = 0; c < cols; c++) {
        const wx = x + (w * (c + 1)) / (cols + 1) - ww / 2;
        if (!back && cols === 3 && c === 1) continue; // 真ん中はドア
        windows.push({ x: wx, y: -h * 0.72, w: ww, h: wh, on: 13.0 + R() * 3.0 });
      }
      if (h > 60 * U * scale) windows.push({ x: x + w / 2 - ww * 0.6, y: -h - roofH * 0.45, w: ww * 1.2, h: wh * 0.75, on: 13.4 + R() * 2.8, round: true });
      return {
        x, w, h, roofH, col, back, scale, windows,
        chim: x + w * (R() < 0.5 ? 0.28 : 0.7), door: !back && R() < 0.85, wreath: R() < 0.7,
        lightsOn: 15.0 + R() * 0.5, seed: R() * 100,
      };
    };
    this.housesBack = [];
    for (let x = -30 * U; x < W + 30 * U;) {
      const s = 0.62;
      const w = (58 + R() * 26) * U * s * 1.3;
      const h = (44 + R() * 24) * U * s * 1.3;
      this.housesBack.push(mkHouse(x, w, h, s, true));
      x += w + (6 + R() * 16) * U;
    }
    this.housesFront = [];
    let xl = this.cx - hwT - 16 * U;
    while (xl > -60 * U) {
      const w = (66 + R() * 28) * U, h = (52 + R() * 22) * U;
      this.housesFront.push(mkHouse(xl - w, w, h, 1, false));
      xl -= w + (14 + R() * 18) * U;
    }
    let xr = this.cx + hwT + 16 * U;
    while (xr < W + 60 * U) {
      const w = (66 + R() * 28) * U, h = (52 + R() * 22) * U;
      this.housesFront.push(mkHouse(xr, w, h, 1, false));
      xr += w + (14 + R() * 18) * U;
    }

    // 遠くのモミの木
    this.farPines = [];
    for (let x = -10; x < W + 20; x += (14 + R() * 26) * U) {
      this.farPines.push({ x, h: (16 + R() * 22) * U });
    }

    // ツリーの電飾・オーナメント
    const Th = this.Th, top = this.gy - Th;
    this.treeLights = [];
    const NL = 64;
    for (let i = 0; i < NL; i++) {
      const u = 0.06 + (i / (NL - 1)) * 0.86;
      const ang = u * TAU * 4.2;
      const y = top + u * Th * 0.9;
      const hw = this.treeHalfW(y) * 0.86;
      this.treeLights.push({
        x: this.cx + Math.sin(ang) * hw, y: y + Math.cos(ang) * 3 * U,
        front: Math.cos(ang), col: BULBS[i % BULBS.length], on: 14.6 + (1 - u) * 2.2, ph: R() * TAU,
      });
    }
    this.ornaments = [];
    const ornCols = [['#ff5a6e', '#a8102a'], ['#ffe08a', '#b8860b'], ['#8ec5ff', '#1f5fae'], ['#f2f2f2', '#9aa3b5']];
    for (let i = 0; i < 18; i++) {
      const u = 0.18 + R() * 0.72;
      const y = top + u * Th * 0.88;
      const hw = this.treeHalfW(y) * 0.8;
      this.ornaments.push({ x: this.cx + (R() * 2 - 1) * hw, y, r: Th * (0.018 + R() * 0.01), c: ornCols[i % 4] });
    }

    // プレゼント
    const giftCols = [['#e8344e', '#ffd34d'], ['#2e9c5e', '#ffffff'], ['#3d6fd6', '#ffd34d'], ['#f3c13a', '#d0213a'], ['#b04ad6', '#ffffff'], ['#ffffff', '#e8344e']];
    this.gifts = [];
    const gtx = [-0.34, 0.3, -0.16, 0.12, 0.42, -0.44];
    for (let i = 0; i < 6; i++) {
      const w = (18 + R() * 12) * U, h = (14 + R() * 12) * U;
      this.gifts.push({
        tx: this.cx + gtx[i] * Th, ty: this.gy + (6 + R() * 10) * U, w, h, c: giftCols[i],
        ts: i < 2 ? null : 19.0 + (i - 2) * 0.7, spin: (R() * 2 - 1) * 5,
      });
    }

    // 花火
    const fw = [
      [22.9, 0.25, 0.16, 'gold', 'white'], [23.6, 0.76, 0.11, 'red', 'gold'], [24.3, 0.5, 0.08, 'white', 'blue'],
      [25.1, 0.17, 0.25, 'green', 'gold'], [25.9, 0.83, 0.22, 'gold', 'red'], [26.7, 0.34, 0.1, 'pink', 'white'],
      [27.4, 0.66, 0.17, 'gold', 'green'], [28.0, 0.5, 0.22, 'red', 'gold'],
    ];
    this.fireworks = fw.map(([t, x, y, c1, c2]) => {
      const parts = [];
      const n = 56;
      for (let i = 0; i < n; i++) parts.push({ a: (i / n) * TAU + R() * 0.12, s: 0.75 + R() * 0.3, tw: R() * TAU, inner: i % 2 === 0 });
      return { t, x: x * W, y: y * H, c1, c2, parts };
    });

    // 吊りオーナメント（フィナーレ）
    const hang = this.portrait
      ? [[0.08, 0.13, 0], [0.24, 0.07, 1], [0.76, 0.08, 2], [0.92, 0.15, 3]]
      : [[0.06, 0.16, 0], [0.16, 0.09, 1], [0.28, 0.05, 2], [0.72, 0.06, 3], [0.84, 0.1, 0], [0.94, 0.17, 1]];
    this.hanging = hang.map(([x, l, c], i) => ({ x: x * W, L: l * H, r: (15 + R() * 6) * U, c: ornCols[c], t: 23.1 + i * 0.22, ph: R() * TAU }));

    // ボケ光（思い出パート背景）
    this.bokeh = [];
    for (let i = 0; i < 22; i++) {
      this.bokeh.push({ x: R() * W, y: R() * H, r: (24 + R() * 56) * U, col: ['gold', 'warm', 'red', 'green', 'gold'][i % 5], a: 0.07 + R() * 0.12, sp: (4 + R() * 8) * U, ph: R() * TAU });
    }

    // 雪
    this.snow = [];
    const nsnow = Math.round(clamp((W * H) / 2600, 120, 380));
    for (let i = 0; i < nsnow; i++) this.snow.push(this.newFlake(R, true));
    this.glints = [];
    for (let i = 0; i < 40; i++) this.glints.push({ x: R() * W, y: this.gy + R() * (H - this.gy), ph: R() * TAU, sp: 1 + R() * 2 });
  }

  newFlake(R = Math.random, anywhere = false) {
    const { W, H, U } = this;
    const p = R();
    const z = p < 0.5 ? 0 : p < 0.9 ? 1 : 2;
    const conf = [[0.7, 0.8, 16, 12, 0.55], [1.3, 1.2, 30, 18, 0.85], [2.6, 2.4, 52, 26, 0.9]][z];
    return {
      x: R() * W, y: anywhere ? R() * H : -10 * U, z,
      r: (conf[0] + R() * conf[1]) * U, vy: (conf[2] + R() * conf[3]) * U,
      sw: 0.6 + R() * 1.4, ph: R() * TAU, drift: (8 + R() * 18) * U * (z + 1) * 0.5, a: conf[4],
    };
  }

  treeHalfW(y) {
    const top = this.gy - this.Th;
    const u = clamp((y - top) / (this.Th * 0.9));
    return this.Th * (0.05 + u * 0.31);
  }

  // ---------- メインループ ----------
  _loop(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.clock += dt;
    if (this.mode === 'intro') {
      this.t = (now - this.t0) / 1000;
      const ended = this.t >= this.duration || (this.skipAt !== null && this.t - this.skipAt > 0.8);
      if (ended) {
        this.mode = 'ambient';
        if (this.onEnd) { const f = this.onEnd; this.onEnd = null; f(); }
      }
    }
    this.update(dt);
    this.draw();
    requestAnimationFrame(this._loop);
  }

  update(dt) {
    const { W, H } = this;
    const wind = Math.sin(this.clock * 0.3) * 10 * this.U;
    for (const f of this.snow) {
      f.y += f.vy * dt;
      f.x += (Math.sin(this.clock * f.sw + f.ph) * f.drift + wind) * dt;
      if (f.y > H + 10) Object.assign(f, this.newFlake(), { y: -10 });
      if (f.x < -10) f.x = W + 10;
      else if (f.x > W + 10) f.x = -10;
    }
    for (let i = this.trail.length - 1; i >= 0; i--) {
      const p = this.trail[i];
      p.life -= dt;
      if (p.life <= 0) { this.trail.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 14 * this.U * dt;
    }
  }

  emit(x, y, n, spread, col = 'gold') {
    const U = this.U;
    for (let i = 0; i < n; i++) {
      this.trail.push({
        x: x + (Math.random() - 0.5) * spread, y: y + (Math.random() - 0.5) * spread,
        vx: (Math.random() - 0.5) * 20 * U, vy: (Math.random() - 0.3) * 14 * U,
        life: 0.8 + Math.random() * 1.0, max: 1.8, s: (3 + Math.random() * 6) * U, col: Math.random() < 0.25 ? 'white' : col,
      });
    }
  }

  // ---------- 描画 ----------
  draw() {
    const { ctx, W, H } = this;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    if (this.mode === 'intro') {
      this.drawIntro(this.t);
      let amb = seg(this.t, 28.6, 30);
      if (this.skipAt !== null) amb = Math.max(amb, seg(this.t, this.skipAt, this.skipAt + 0.8));
      if (amb > 0) { ctx.globalAlpha = easeInOut(amb); this.drawAmbient(); ctx.globalAlpha = 1; }
      this.drawSnow(seg(this.t, 0.2, 3));
      const fade = 1 - seg(this.t, 0, 1.6);
      if (fade > 0) { ctx.fillStyle = `rgba(0,0,0,${fade})`; ctx.fillRect(0, 0, W, H); }
    } else {
      this.drawAmbient();
      this.drawSnow(1);
    }
  }

  drawIntro(t) {
    const { ctx, W, H, U } = this;
    const cam = easeInOut(seg(t, 10.6, 14.0));

    // 空
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#040820');
    sky.addColorStop(0.55, lerpColor('#0d1a46', '#16205a', cam));
    sky.addColorStop(1, lerpColor('#24346f', '#3d3a7c', cam));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    this.drawStars(t, -cam * H * 0.18, 1);
    this.drawShootingStar(t, 2.4, 0.15, 0.12);
    this.drawShootingStar(t, 15.6, 0.7, 0.06);

    // 月
    const mx = lerp(this.moon0.x, this.moon1.x, cam);
    const my = lerp(this.moon0.y, this.moon1.y, cam);
    this.drawMoon(mx, my, this.moonR * lerp(1, 0.62, cam));

    // オープニングの文字
    this.drawOpeningText(t);

    // サンタ（月の前を横切るシルエット）
    if (t > 4.6 && t < 12.5) {
      const p = seg(t, 4.8, 11.6);
      const k = U * 0.6;
      const teamLen = this.teamLength(k);
      const m0 = this.moon0, R0 = this.moonR;
      const headX = lerp(W + 30 * U, -teamLen - 60 * U, p);
      const camLift = cam * H * 0.18;
      const pathY = (x) => m0.y - R0 * 0.12 - (m0.x - x) * 0.2 + Math.sin(x / W * Math.PI * 2) * 6 * U - camLift;
      this.drawTeam(t, headX, pathY, -1, k, true);
    }

    // 花火
    this.drawFireworks(t);

    // 村
    const off = (1 - cam) * H * 0.95;
    if (off < H) {
      this.drawVillage(t, off, cam);
    }

    // サンタ2回目（カラーで手前を飛ぶ）
    if (t > 17.6 && t < 23.4) {
      const p = seg(t, 17.8, 23.0);
      const k = U * (this.portrait ? 0.92 : 1.05);
      const teamLen = this.teamLength(k);
      const headX = lerp(-40 * U, W + teamLen + 50 * U, p);
      const base = this.gy - this.Th - H * 0.1;
      const pathY = (x) => base - Math.sin(clamp(x / W) * Math.PI) * H * 0.06 + Math.sin(x / W * 9) * 3 * U;
      this.drawTeam(t, headX, pathY, 1, k, false);
    }

    // 落ちてくるプレゼント
    this.drawGifts(t, off, true);

    // キラキラ
    this.drawTrail();

    // 吊りオーナメント
    this.drawHanging(t);

    // ボケ光
    const bk = seg(t, 22.5, 25);
    if (bk > 0) this.drawBokeh(bk * 0.8);

    // フィナーレのタイトル
    this.drawFinale(t);

    // 星の点灯フラッシュ
    if (t > 17 && t < 17.7) {
      ctx.fillStyle = `rgba(255,240,200,${0.28 * (1 - seg(t, 17, 17.7))})`;
      ctx.fillRect(0, 0, W, H);
    }

    // ビネット
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,10,0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  drawStars(t, dy, alpha) {
    const { ctx } = this;
    ctx.fillStyle = '#fff';
    for (const s of this.stars) {
      const y = s.y + dy;
      if (y < -4 || y > this.H) continue;
      const a = alpha * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(this.clock * s.sp + s.ph)));
      ctx.globalAlpha = a;
      if (s.big) {
        ctx.globalCompositeOperation = 'lighter';
        const sz = s.r * 7 * this.U;
        ctx.drawImage(this.sprites.white, s.x - sz / 2, y - sz / 2, sz, sz);
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillRect(s.x - s.r * 2.2, y - 0.4, s.r * 4.4, 0.8);
        ctx.fillRect(s.x - 0.4, y - s.r * 2.2, 0.8, s.r * 4.4);
      } else {
        ctx.fillRect(s.x - s.r / 2, y - s.r / 2, s.r, s.r);
      }
    }
    ctx.globalAlpha = 1;
  }

  drawShootingStar(t, t0, x0, y0) {
    const p = seg(t, t0, t0 + 0.9);
    if (p <= 0 || p >= 1) return;
    const { ctx, W, H, U } = this;
    const sx = W * x0 + p * W * 0.45, sy = H * y0 + p * H * 0.16;
    const len = 90 * U;
    const g = ctx.createLinearGradient(sx, sy, sx - len, sy - len * 0.36);
    const a = Math.sin(p * Math.PI);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 2 * U;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - len, sy - len * 0.36);
    ctx.stroke();
  }

  drawMoon(x, y, r) {
    const { ctx } = this;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.55;
    ctx.drawImage(this.sprites.gold, x - r * 3.4, y - r * 3.4, r * 6.8, r * 6.8);
    ctx.globalAlpha = 0.5;
    ctx.drawImage(this.sprites.white, x - r * 1.9, y - r * 1.9, r * 3.8, r * 3.8);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    g.addColorStop(0, '#fffdf2');
    g.addColorStop(0.7, '#fbefc8');
    g.addColorStop(1, '#ecd9a4');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(190,165,110,0.22)';
    for (const [cx, cy, cr] of [[-0.3, -0.2, 0.18], [0.25, 0.1, 0.24], [-0.1, 0.42, 0.12], [0.38, -0.38, 0.1], [-0.48, 0.2, 0.09]]) {
      ctx.beginPath(); ctx.arc(x + cx * r, y + cy * r, cr * r, 0, TAU); ctx.fill();
    }
  }

  fitFont(text, family, maxW, maxSize, weight = '') {
    const { ctx } = this;
    let fs = maxSize;
    ctx.font = `${weight} ${fs}px ${family}`;
    const w = ctx.measureText(text).width;
    if (w > maxW) fs = (fs * maxW) / w;
    return fs;
  }

  drawOpeningText(t) {
    if (t < 0.6 || t > 6.2) return;
    const { ctx, W, H, U } = this;
    const text = 'Once upon a Christmas night';
    const fam = '"Great Vibes", cursive';
    const fs = this.fitFont(text, fam, W * 0.86, 50 * U);
    ctx.font = `${fs}px ${fam}`;
    const tw = ctx.measureText(text).width;
    const reveal = easeInOut(seg(t, 0.8, 3.4));
    const out = seg(t, 4.9, 6.0);
    const y = H * (this.portrait ? 0.2 : 0.18) - out * 20 * U;
    const x0 = W / 2 - tw / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0 - 10 * U, y - fs, (tw + 20 * U) * reveal, fs * 1.8);
    ctx.clip();
    ctx.globalAlpha = 1 - out;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(255,200,90,0.7)';
    ctx.shadowBlur = 16 * U;
    ctx.fillStyle = goldGradient(ctx, x0, tw, (this.clock * 0.35) % 1.6 - 0.3);
    ctx.fillText(text, W / 2, y);
    ctx.restore();
    if (reveal > 0 && reveal < 1 && Math.random() < 0.9) this.emit(x0 + tw * reveal, y + (Math.random() - 0.5) * fs * 0.6, 2, 6 * U);
  }

  teamLength(k) { return (4 * 46 + 76) * k; }

  drawTeam(t, headX, pathY, dir, k, sil) {
    const { ctx, U } = this;
    const N = 5, gap = 46 * k;
    const slope = (x) => (pathY(x + 2) - pathY(x - 2)) / 4;
    const pts = [];
    for (let i = 0; i < N; i++) {
      const x = headX - dir * i * gap;
      const y = pathY(x) + Math.sin(t * 7 - i * 0.9) * 2.2 * k;
      pts.push({ x, y, a: Math.atan(slope(x)) });
    }
    const xs = headX - dir * ((N - 1) * gap + 76 * k);
    const ys = pathY(xs) + Math.sin(t * 7 - N * 0.9) * 1.6 * k;
    const as = Math.atan(slope(xs));

    // 手綱
    ctx.strokeStyle = sil ? '#0b1233' : '#c8a24a';
    ctx.lineWidth = Math.max(1, 1.3 * k);
    ctx.beginPath();
    ctx.moveTo(xs + dir * 20 * k, ys - 26 * k);
    for (let i = N - 1; i >= 0; i--) ctx.lineTo(pts[i].x + dir * 14 * k, pts[i].y - 5 * k);
    ctx.stroke();

    const place = (x, y, a) => {
      ctx.save();
      ctx.translate(x, y);
      if (dir < 0) { ctx.scale(-1, 1); ctx.rotate(-a); } else ctx.rotate(a);
      ctx.scale(k, k);
    };
    place(xs, ys, as);
    this.drawSleigh(t, sil);
    ctx.restore();
    for (let i = N - 1; i >= 0; i--) {
      place(pts[i].x, pts[i].y, pts[i].a);
      this.drawReindeer(t * 9 - i * 1.1, sil, i === 0);
      ctx.restore();
    }
    // ルドルフの鼻
    const nx = pts[0].x + dir * 31 * k, ny = pts[0].y - 15 * k;
    ctx.globalCompositeOperation = 'lighter';
    const ns = (16 + Math.sin(t * 6) * 3) * k;
    ctx.drawImage(this.sprites.red, nx - ns, ny - ns, ns * 2, ns * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#ff3b3b';
    ctx.beginPath(); ctx.arc(nx, ny, 2.4 * k, 0, TAU); ctx.fill();
    // キラキラの軌跡
    if (Math.random() < 0.95) this.emit(xs - dir * 30 * k, ys + 10 * k, sil ? 2 : 3, 10 * k);
    if (!sil && Math.random() < 0.4) this.emit(xs, ys - 30 * k, 1, 20 * k, 'white');
  }

  drawReindeer(ph, sil, rudolph) {
    const { ctx } = this;
    const C = sil
      ? { body: '#0b1233', belly: '#0b1233', leg: '#0b1233', ant: '#0b1233', dark: '#0b1233' }
      : { body: '#8a5a2e', belly: '#d2a571', leg: '#5c3a1b', ant: '#e3cc92', dark: '#2b1a0c' };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const leg = (x, y, a1, a2, front) => {
      const l1 = 9, l2 = 8;
      const kx = x + Math.sin(a1) * l1, ky = y + Math.cos(a1) * l1;
      const fx = kx + Math.sin(a1 + a2) * l2, fy = ky + Math.cos(a1 + a2) * l2;
      ctx.strokeStyle = C.leg;
      ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
      ctx.fillStyle = C.dark;
      ctx.beginPath(); ctx.arc(fx, fy, 1.8, 0, TAU); ctx.fill();
    };
    const s = Math.sin(ph);
    // 奥の脚
    leg(10, 3, 1.1 + s * 0.5, -1.5 - s * 0.4, true);
    leg(-12, 3, -1.0 - s * 0.5, 1.2 + s * 0.3, false);
    // しっぽ
    ctx.fillStyle = sil ? C.body : '#f4ead8';
    ctx.beginPath(); ctx.ellipse(-18, -4, 4, 2.6, -0.5, 0, TAU); ctx.fill();
    // 胴体
    ctx.fillStyle = C.body;
    ctx.beginPath(); ctx.ellipse(0, 0, 17, 8.5, -0.05, 0, TAU); ctx.fill();
    if (!sil) {
      ctx.fillStyle = C.belly;
      ctx.beginPath(); ctx.ellipse(1, 4, 13, 4, 0, 0, Math.PI); ctx.fill();
    }
    // 首と頭
    ctx.fillStyle = C.body;
    ctx.beginPath();
    ctx.moveTo(8, -6); ctx.quadraticCurveTo(15, -10, 18, -19); ctx.lineTo(25, -17);
    ctx.quadraticCurveTo(22, -7, 14, 4); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(24, -18, 7.5, 4.6, 0.32, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(29.5, -15.5, 3.2, 2.6, 0.3, 0, TAU); ctx.fill();
    // 耳
    ctx.beginPath(); ctx.ellipse(19, -22, 3.5, 1.6, -0.7, 0, TAU); ctx.fill();
    // 角
    ctx.strokeStyle = C.ant;
    ctx.lineWidth = 1.9;
    const antler = (ox, oy, sc) => {
      ctx.beginPath();
      ctx.moveTo(ox, oy); ctx.quadraticCurveTo(ox - 2 * sc, oy - 9 * sc, ox - 8 * sc, oy - 15 * sc);
      ctx.moveTo(ox - 1 * sc, oy - 5 * sc); ctx.lineTo(ox + 4 * sc, oy - 10 * sc);
      ctx.moveTo(ox - 4 * sc, oy - 10 * sc); ctx.lineTo(ox - 1 * sc, oy - 16 * sc);
      ctx.moveTo(ox - 6 * sc, oy - 13 * sc); ctx.lineTo(ox - 12 * sc, oy - 15 * sc);
      ctx.stroke();
    };
    antler(21, -22, 1);
    antler(23.5, -21.5, 0.85);
    if (!sil) {
      ctx.fillStyle = '#1a0f05';
      ctx.beginPath(); ctx.arc(25, -19.5, 1.1, 0, TAU); ctx.fill();
      // 首輪と鈴
      ctx.strokeStyle = '#c4162f';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(13, -9); ctx.quadraticCurveTo(17, -5, 20, -11); ctx.stroke();
      ctx.fillStyle = '#ffd34d';
      ctx.beginPath(); ctx.arc(17, -6.4, 1.6, 0, TAU); ctx.fill();
      if (!rudolph) {
        ctx.fillStyle = '#2b1a0c';
        ctx.beginPath(); ctx.arc(31.5, -15.5, 1.6, 0, TAU); ctx.fill();
      }
    }
    // 手前の脚
    leg(13, 4, 0.8 + s * 0.6, -1.7 - s * 0.3, true);
    leg(-9, 4, -0.7 - s * 0.6, 1.4 + s * 0.4, false);
  }

  drawSleigh(t, sil) {
    const { ctx } = this;
    const S = sil ? '#0b1233' : null;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // ソリの後ろの袋
    ctx.fillStyle = S || '#7a4a24';
    ctx.beginPath(); ctx.ellipse(-24, -22, 13, 15, -0.25, 0, TAU); ctx.fill();
    if (!sil) {
      ctx.fillStyle = '#2e9c5e'; ctx.fillRect(-32, -42, 9, 9);
      ctx.fillStyle = '#e8344e'; ctx.fillRect(-23, -40, 8, 8);
      ctx.fillStyle = '#ffd34d'; ctx.fillRect(-28.5, -42, 2, 9);
      ctx.fillStyle = '#5a3418';
      ctx.beginPath(); ctx.ellipse(-24, -33, 9, 3, -0.2, 0, TAU); ctx.fill();
    }
    // サンタ
    ctx.fillStyle = S || '#c8102e';
    ctx.beginPath(); ctx.ellipse(2, -24, 12, 13, 0, 0, TAU); ctx.fill();
    // 腕（手綱を持つ）
    ctx.strokeStyle = S || '#c8102e';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(6, -28); ctx.lineTo(17, -26); ctx.stroke();
    ctx.fillStyle = S || '#2a2a2a';
    ctx.beginPath(); ctx.arc(19, -26, 3, 0, TAU); ctx.fill();
    // 手を振る腕
    const wave = Math.sin(t * 8) * 0.5;
    ctx.save();
    ctx.translate(-2, -32);
    ctx.rotate(-2.2 + wave);
    ctx.strokeStyle = S || '#c8102e';
    ctx.lineWidth = 5.5;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(13, 0); ctx.stroke();
    ctx.fillStyle = S || '#f4f1ea';
    ctx.beginPath(); ctx.arc(15, 0, 3.2, 0, TAU); ctx.fill();
    ctx.restore();
    // 頭
    ctx.fillStyle = S || '#f3c9a4';
    ctx.beginPath(); ctx.arc(6, -41, 6.5, 0, TAU); ctx.fill();
    ctx.fillStyle = S || '#ffffff';
    ctx.beginPath(); ctx.moveTo(0, -41); ctx.quadraticCurveTo(4, -28, 13, -38); ctx.quadraticCurveTo(10, -36, 6, -38); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(6, -34, 7, 5.5, 0, 0, TAU); ctx.fill();
    // 帽子
    ctx.fillStyle = S || '#c8102e';
    ctx.beginPath(); ctx.moveTo(0, -45); ctx.quadraticCurveTo(4, -58, -8, -55); ctx.lineTo(12, -45); ctx.closePath(); ctx.fill();
    ctx.fillStyle = S || '#ffffff';
    ctx.beginPath(); ctx.ellipse(6, -45.5, 7.5, 2.6, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(-8.5, -55, 3, 0, TAU); ctx.fill();
    if (!sil) {
      ctx.fillStyle = '#1a1a1a';
      ctx.beginPath(); ctx.arc(9, -42, 0.9, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e88b7a';
      ctx.beginPath(); ctx.arc(11.5, -39.5, 1.6, 0, TAU); ctx.fill();
    }
    // ソリ本体
    const body = new Path2D('M-40,-26 C-40,-10 -36,2 -26,6 L22,6 C32,6 36,-2 38,-10 C40,-16 46,-16 46,-10 C46,-4 40,-2 38,-6');
    ctx.fillStyle = S || '#b3122b';
    ctx.beginPath();
    ctx.moveTo(-42, -28); ctx.quadraticCurveTo(-44, 0, -26, 6); ctx.lineTo(24, 6);
    ctx.quadraticCurveTo(36, 4, 38, -10); ctx.lineTo(30, -12); ctx.quadraticCurveTo(10, -10, -12, -12);
    ctx.quadraticCurveTo(-24, -14, -30, -28); ctx.closePath(); ctx.fill();
    if (!sil) {
      ctx.strokeStyle = '#f2c14e';
      ctx.lineWidth = 2;
      ctx.stroke(body);
      ctx.beginPath(); ctx.moveTo(-36, -4); ctx.quadraticCurveTo(0, -2, 30, -6); ctx.stroke();
    }
    // ランナー
    ctx.strokeStyle = S || '#f2c14e';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-34, 6); ctx.lineTo(-30, 14); ctx.moveTo(18, 6); ctx.lineTo(16, 14);
    ctx.moveTo(-42, 14); ctx.lineTo(34, 14); ctx.quadraticCurveTo(46, 14, 46, 4); ctx.quadraticCurveTo(46, -2, 40, 0);
    ctx.stroke();
  }

  drawFireworks(t) {
    const { ctx, H, U } = this;
    ctx.globalCompositeOperation = 'lighter';
    const BR = Math.min(this.W, H) * 0.5;
    for (const f of this.fireworks) {
      const tr = t - (f.t - 0.75);
      if (tr < 0 || t - f.t > 2.4) continue;
      if (t < f.t) {
        const p = easeOut(tr / 0.75);
        const y = lerp(H * 0.95, f.y, p);
        ctx.globalAlpha = 0.9;
        ctx.drawImage(this.sprites.gold, f.x - 6 * U, y - 6 * U, 12 * U, 12 * U);
        for (let i = 1; i < 6; i++) {
          ctx.globalAlpha = 0.5 * (1 - i / 6);
          const yy = y + i * 8 * U;
          ctx.drawImage(this.sprites.warm, f.x - 3 * U, yy - 3 * U, 6 * U, 6 * U);
        }
        continue;
      }
      const tau = t - f.t;
      if (tau < 0.15) {
        ctx.globalAlpha = 1 - tau / 0.15;
        const s = 140 * U;
        ctx.drawImage(this.sprites.white, f.x - s / 2, f.y - s / 2, s, s);
      }
      const spread = (1 - Math.exp(-2.6 * tau)) / 2.6;
      const fall = 0.5 * 40 * U * tau * tau;
      for (const p of f.parts) {
        const sp = p.inner ? p.s * 0.55 : p.s;
        const x = f.x + Math.cos(p.a) * sp * BR * spread;
        const y = f.y + Math.sin(p.a) * sp * BR * spread + fall;
        const a = Math.pow(clamp(1 - tau / 2.2), 1.4) * (0.65 + 0.35 * Math.sin(tau * 28 + p.tw));
        if (a <= 0.01) continue;
        ctx.globalAlpha = a;
        const sz = (p.inner ? 9 : 12) * U * (1 - tau / 3.2);
        ctx.drawImage(this.sprites[p.inner ? f.c2 : f.c1], x - sz / 2, y - sz / 2, sz, sz);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  drawVillage(t, off, cam) {
    const { ctx, W, H, U } = this;
    const gy = this.gy;
    // 遠い丘
    const offFar = off * 0.75;
    ctx.save();
    ctx.translate(0, offFar);
    const fh = (x) => gy - H * 0.15 + Math.sin(x / W * 3.1 + 1) * H * 0.025 + Math.sin(x / W * 7.3) * H * 0.01;
    let g = ctx.createLinearGradient(0, gy - H * 0.2, 0, gy);
    g.addColorStop(0, '#3b4c88'); g.addColorStop(1, '#1f2a5a');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8) ctx.lineTo(x, fh(x));
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    for (const p of this.farPines) {
      const y = fh(p.x) + 3 * U;
      ctx.fillStyle = '#18224a';
      ctx.beginPath(); ctx.moveTo(p.x, y - p.h); ctx.lineTo(p.x - p.h * 0.32, y); ctx.lineTo(p.x + p.h * 0.32, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(220,232,255,0.55)';
      ctx.beginPath(); ctx.moveTo(p.x, y - p.h); ctx.lineTo(p.x - p.h * 0.12, y - p.h * 0.62); ctx.lineTo(p.x + p.h * 0.12, y - p.h * 0.62); ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(0, off);
    // 中景の丘
    const mh = (x) => gy - H * 0.05 + Math.sin(x / W * 2.3 + 2) * H * 0.018;
    g = ctx.createLinearGradient(0, gy - H * 0.08, 0, gy);
    g.addColorStop(0, '#7d8fc8'); g.addColorStop(1, '#5a6aa6');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8) ctx.lineTo(x, mh(x));
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();

    for (const h of this.housesBack) this.drawHouse(h, t, gy - 16 * U);

    // 地面
    g = ctx.createLinearGradient(0, gy - 8 * U, 0, H);
    g.addColorStop(0, '#dfe8fb'); g.addColorStop(1, '#a9b9e2');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, H + 10);
    for (let x = 0; x <= W + 8; x += 8) ctx.lineTo(x, gy - 4 * U + Math.sin(x / W * 5 + 1) * 3 * U);
    ctx.lineTo(W, H + 10); ctx.closePath(); ctx.fill();

    for (const h of this.housesFront) this.drawHouse(h, t, gy);

    // ツリーの光（地面）
    const lit = seg(t, 14.6, 17.2);
    if (lit > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.35 * lit;
      const s = this.Th * 1.6;
      ctx.drawImage(this.sprites.warm, this.cx - s / 2, gy - this.Th * 0.5 - s / 2, s, s);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    this.drawTree(t);
    this.drawGifts(t, 0, false);
    this.drawSnowman(t);

    // 雪のきらめき
    ctx.fillStyle = '#ffffff';
    for (const s of this.glints) {
      const a = Math.max(0, Math.sin(this.clock * s.sp + s.ph));
      if (a < 0.7) continue;
      ctx.globalAlpha = (a - 0.7) / 0.3;
      ctx.fillRect(s.x - 1.5 * U, s.y, 3 * U, 0.8);
      ctx.fillRect(s.x - 0.4, s.y - 1.5 * U, 0.8, 3 * U);
    }
    ctx.globalAlpha = 1;

    // 手前の雪山
    g = ctx.createLinearGradient(0, gy + H * 0.05, 0, H);
    g.addColorStop(0, '#f6f9ff'); g.addColorStop(1, '#c9d7f3');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, H + 10);
    const fy = (x) => gy + H * 0.075 + Math.sin(x / W * 4 + 0.5) * 7 * U + Math.pow((x - W / 2) / (W / 2), 2) * -10 * U;
    for (let x = 0; x <= W + 8; x += 8) ctx.lineTo(x, fy(x));
    ctx.lineTo(W, H + 10); ctx.closePath(); ctx.fill();
    // 手前のモミの木（フレーム）
    this.drawPine(W * 0.03, H + 6 * U, H * 0.27, t, 1);
    this.drawPine(W * 0.97, H + 6 * U, H * 0.32, t, 2);
    ctx.restore();
  }

  drawPine(x, by, h, t, seed) {
    const { ctx } = this;
    const tiers = [[0, 0.42, 0.2], [0.22, 0.68, 0.3], [0.44, 0.94, 0.4]];
    for (let k = tiers.length - 1; k >= 0; k--) {
      const [a, b, hwf] = tiers[k];
      const yt = by - h + h * a, yb = by - h + h * b, hw = h * hwf;
      ctx.fillStyle = k % 2 ? '#0c2f22' : '#0a281d';
      ctx.beginPath();
      ctx.moveTo(x, yt);
      ctx.quadraticCurveTo(x - hw * 0.4, yt + (yb - yt) * 0.6, x - hw, yb);
      for (let j = 0; j < 4; j++) {
        const x0 = x - hw + (2 * hw * j) / 4, x1 = x - hw + (2 * hw * (j + 1)) / 4;
        ctx.quadraticCurveTo((x0 + x1) / 2, yb + h * 0.04, x1, yb);
      }
      ctx.quadraticCurveTo(x + hw * 0.4, yt + (yb - yt) * 0.6, x, yt);
      ctx.fill();
      ctx.strokeStyle = 'rgba(235,243,255,0.9)';
      ctx.lineWidth = h * 0.02;
      ctx.beginPath();
      ctx.moveTo(x - hw, yb);
      for (let j = 0; j < 4; j++) {
        const x0 = x - hw + (2 * hw * j) / 4, x1 = x - hw + (2 * hw * (j + 1)) / 4;
        ctx.quadraticCurveTo((x0 + x1) / 2, yb + h * 0.035, x1, yb);
      }
      ctx.stroke();
    }
    if (this.mode === 'intro' && t < 15.4) return;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 16; i++) {
      const u = 0.1 + (i / 15) * 0.8;
      const yy = by - h + u * h;
      const xx = x + Math.sin(u * 22 + seed) * h * (0.04 + u * 0.3);
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(this.clock * 3 + i * 1.7 + seed);
      const s = h * 0.07;
      ctx.drawImage(this.sprites.warm, xx - s / 2, yy - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  drawHouse(h, t, by) {
    const { ctx, U } = this;
    const s = h.scale;
    const { x, w } = h, hh = h.h;
    const top = by - hh;
    const ov = 6 * U * s;
    const cxh = x + w / 2;
    const peakY = top - h.roofH;
    const roofY = (px) => top - h.roofH * (1 - Math.abs(px - cxh) / (w / 2 + ov));

    // 煙突
    const chW = 10 * U * s;
    const chTop = roofY(h.chim) - 16 * U * s;
    ctx.fillStyle = h.back ? '#3c2230' : '#6b2f33';
    ctx.fillRect(h.chim - chW / 2, chTop, chW, roofY(h.chim) - chTop + 6 * U * s);
    // 煙
    if (!h.back) {
      for (let k = 0; k < 5; k++) {
        const tau = (this.clock * 0.6 + k / 5 + h.seed) % 1;
        ctx.fillStyle = `rgba(210,220,245,${0.22 * (1 - tau)})`;
        ctx.beginPath();
        ctx.arc(h.chim + Math.sin(tau * 5 + h.seed) * 6 * U + tau * 10 * U, chTop - tau * 40 * U, (3 + tau * 8) * U, 0, TAU);
        ctx.fill();
      }
    }
    // 壁
    const g = ctx.createLinearGradient(0, top, 0, by);
    g.addColorStop(0, h.back ? shade(h.col.a, -0.35) : h.col.a);
    g.addColorStop(1, h.back ? shade(h.col.b, -0.35) : h.col.b);
    ctx.fillStyle = g;
    ctx.fillRect(x, top, w, hh);
    // 屋根の妻壁
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(cxh, peakY + 2); ctx.lineTo(x + w, top); ctx.closePath(); ctx.fill();
    // 屋根
    ctx.fillStyle = h.back ? '#1f1a2e' : '#2d2238';
    ctx.beginPath();
    ctx.moveTo(x - ov, top + 2 * s); ctx.lineTo(cxh, peakY - 2 * U * s); ctx.lineTo(x + w + ov, top + 2 * s);
    ctx.lineTo(x + w + ov - 4 * U * s, top + 2 * s); ctx.lineTo(cxh, peakY + 6 * U * s); ctx.lineTo(x - ov + 4 * U * s, top + 2 * s);
    ctx.closePath(); ctx.fill();
    // 屋根の雪
    ctx.fillStyle = h.back ? '#c9d4ef' : '#f1f6ff';
    ctx.beginPath();
    const th = 6 * U * s;
    ctx.moveTo(x - ov - 2 * U * s, top + 2 * s);
    ctx.lineTo(cxh, peakY - th);
    ctx.lineTo(x + w + ov + 2 * U * s, top + 2 * s);
    const steps = 10;
    for (let i = steps; i >= 0; i--) {
      const px = x - ov + ((w + 2 * ov) * i) / steps;
      const drip = i % 2 === 0 ? 3.5 * U * s : 0;
      ctx.lineTo(px, roofY(px) + th * 0.35 + drip);
    }
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(h.chim, chTop, chW * 0.75, 3 * U * s, 0, 0, TAU); ctx.fill();

    // 窓
    for (const wi of h.windows) {
      const wy = by + wi.y;
      const l = seg(t, wi.on, wi.on + 0.5);
      const lit = this.mode === 'intro' ? l : 1;
      ctx.fillStyle = h.back ? '#141a3a' : '#1b2350';
      if (wi.round) { ctx.beginPath(); ctx.arc(wi.x + wi.w / 2, wy + wi.h / 2, wi.w / 2, 0, TAU); ctx.fill(); }
      else ctx.fillRect(wi.x, wy, wi.w, wi.h);
      if (lit > 0) {
        const wg = ctx.createLinearGradient(0, wy, 0, wy + wi.h);
        wg.addColorStop(0, '#ffe7a3'); wg.addColorStop(1, '#ff9b3d');
        ctx.globalAlpha = lit * (h.back ? 0.75 : 1);
        ctx.fillStyle = wg;
        if (wi.round) { ctx.beginPath(); ctx.arc(wi.x + wi.w / 2, wy + wi.h / 2, wi.w / 2, 0, TAU); ctx.fill(); }
        else ctx.fillRect(wi.x, wy, wi.w, wi.h);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = lit * 0.55;
        const gs = wi.w * 4;
        ctx.drawImage(this.sprites.warm, wi.x + wi.w / 2 - gs / 2, wy + wi.h / 2 - gs / 2, gs, gs);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }
      if (!wi.round) {
        ctx.strokeStyle = h.back ? '#1a1428' : '#2b2238';
        ctx.lineWidth = 1.4 * U * s;
        ctx.strokeRect(wi.x, wy, wi.w, wi.h);
        ctx.beginPath();
        ctx.moveTo(wi.x + wi.w / 2, wy); ctx.lineTo(wi.x + wi.w / 2, wy + wi.h);
        ctx.moveTo(wi.x, wy + wi.h / 2); ctx.lineTo(wi.x + wi.w, wy + wi.h / 2);
        ctx.stroke();
        ctx.fillStyle = h.back ? '#c9d4ef' : '#eef4ff';
        ctx.fillRect(wi.x - 1.5 * U * s, wy + wi.h, wi.w + 3 * U * s, 2.5 * U * s);
      }
    }
    // ドア
    if (h.door) {
      const dw = w * 0.2, dh = hh * 0.48;
      const dx = cxh - dw / 2;
      ctx.fillStyle = '#4a2a1f';
      ctx.beginPath();
      ctx.moveTo(dx, by); ctx.lineTo(dx, by - dh + dw / 2); ctx.arc(cxh, by - dh + dw / 2, dw / 2, Math.PI, 0); ctx.lineTo(dx + dw, by); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd34d';
      ctx.beginPath(); ctx.arc(dx + dw * 0.78, by - dh * 0.45, 1.3 * U, 0, TAU); ctx.fill();
      if (h.wreath) {
        const wr = dw * 0.28, wy = by - dh * 0.68;
        ctx.strokeStyle = '#1f7a45'; ctx.lineWidth = 2.6 * U;
        ctx.beginPath(); ctx.arc(cxh, wy, wr, 0, TAU); ctx.stroke();
        ctx.fillStyle = '#e8344e';
        ctx.beginPath(); ctx.arc(cxh - 1.6 * U, wy + wr, 1.6 * U, 0, TAU); ctx.arc(cxh + 1.6 * U, wy + wr, 1.6 * U, 0, TAU); ctx.fill();
      }
    }
    // 屋根の電飾
    if (!h.back && (this.mode !== 'intro' || t > h.lightsOn)) {
      const n = 12;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i <= n; i++) {
        const px = x - ov + ((w + 2 * ov) * i) / n;
        const py = roofY(px) + 5 * U + Math.sin((i / n) * Math.PI * 6) * 1.5 * U;
        const col = BULBS[(i + Math.floor(this.clock * 2)) % BULBS.length];
        const a = 0.6 + 0.4 * Math.sin(this.clock * 4 + i);
        ctx.globalAlpha = a;
        const s2 = 12 * U;
        ctx.drawImage(this.sprites[col], px - s2 / 2, py - s2 / 2, s2, s2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  drawTree(t) {
    const { ctx, U } = this;
    const Th = this.Th, cx = this.cx, gy = this.gy;
    const top = gy - Th;
    // 幹
    ctx.fillStyle = '#4b2e1c';
    ctx.fillRect(cx - Th * 0.045, gy - Th * 0.12, Th * 0.09, Th * 0.12);
    // 段
    const tiers = [[0.0, 0.3, 0.13], [0.16, 0.5, 0.2], [0.34, 0.71, 0.27], [0.52, 0.91, 0.34]];
    for (let k = tiers.length - 1; k >= 0; k--) {
      const [a, b, hwf] = tiers[k];
      const yt = top + Th * a, yb = top + Th * b, hw = Th * hwf;
      const path = new Path2D();
      path.moveTo(cx, yt);
      path.quadraticCurveTo(cx - hw * 0.4, yt + (yb - yt) * 0.6, cx - hw, yb);
      const n = 5;
      for (let j = 0; j < n; j++) {
        const x0 = cx - hw + (2 * hw * j) / n, x1 = cx - hw + (2 * hw * (j + 1)) / n;
        path.quadraticCurveTo((x0 + x1) / 2, yb + Th * 0.035, x1, yb);
      }
      path.quadraticCurveTo(cx + hw * 0.4, yt + (yb - yt) * 0.6, cx, yt);
      const g = ctx.createLinearGradient(cx - hw, 0, cx + hw, 0);
      g.addColorStop(0, '#1d6e44'); g.addColorStop(0.45, '#145a36'); g.addColorStop(1, '#0a3320');
      ctx.fillStyle = g;
      ctx.fill(path);
      // 葉の陰影
      ctx.save();
      ctx.clip(path);
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = Th * 0.012;
      for (let j = -3; j <= 3; j++) {
        ctx.beginPath();
        ctx.moveTo(cx, yt + (yb - yt) * 0.15);
        ctx.quadraticCurveTo(cx + j * hw * 0.2, yt + (yb - yt) * 0.6, cx + j * hw * 0.32, yb + Th * 0.03);
        ctx.stroke();
      }
      ctx.restore();
      // 雪
      ctx.strokeStyle = 'rgba(240,246,255,0.92)';
      ctx.lineWidth = Th * 0.016;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - hw, yb);
      for (let j = 0; j < n; j++) {
        const x0 = cx - hw + (2 * hw * j) / n, x1 = cx - hw + (2 * hw * (j + 1)) / n;
        ctx.quadraticCurveTo((x0 + x1) / 2, yb + Th * 0.03, x1, yb);
      }
      ctx.stroke();
      // ガーランド
      const ga = yt + (yb - yt) * 0.35, gb = yb - (yb - yt) * 0.12;
      ctx.fillStyle = '#f2c14e';
      for (let i = 0; i <= 14; i++) {
        const u = i / 14;
        const gx = lerp(cx - this.treeHalfW(ga) * 0.9, cx + this.treeHalfW(gb) * 0.9, u);
        const gyy = lerp(ga, gb, u) + Math.sin(u * Math.PI) * Th * 0.03;
        ctx.beginPath(); ctx.arc(gx, gyy, Th * 0.006, 0, TAU); ctx.fill();
      }
    }
    // オーナメント
    for (const o of this.ornaments) {
      const g = ctx.createRadialGradient(o.x - o.r * 0.35, o.y - o.r * 0.35, o.r * 0.1, o.x, o.y, o.r);
      g.addColorStop(0, o.c[0]); g.addColorStop(1, o.c[1]);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.arc(o.x - o.r * 0.35, o.y - o.r * 0.35, o.r * 0.22, 0, TAU); ctx.fill();
    }
    // 電飾
    const intro = this.mode === 'intro';
    ctx.globalCompositeOperation = 'lighter';
    for (const L of this.treeLights) {
      if (intro && t < L.on) continue;
      const pop = intro ? easeOut(seg(t, L.on, L.on + 0.3)) : 1;
      const depth = 0.45 + 0.55 * (L.front * 0.5 + 0.5);
      const tw = 0.65 + 0.35 * Math.sin(this.clock * 3.2 + L.ph);
      ctx.globalAlpha = pop * depth * tw;
      const s = Th * 0.075 * (0.7 + 0.3 * depth);
      ctx.drawImage(this.sprites[L.col], L.x - s / 2, L.y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    for (const L of this.treeLights) {
      if ((intro && t < L.on) || L.front < -0.2) continue;
      ctx.fillStyle = BULB_CORE[L.col];
      ctx.beginPath(); ctx.arc(L.x, L.y, Th * 0.006, 0, TAU); ctx.fill();
    }
    // 星
    const sp = intro ? seg(t, 17.0, 17.8) : 1;
    if (sp > 0) {
      const R = Th * 0.07 * easeOutBack(sp);
      const sx = cx, sy = top - R * 0.15;
      ctx.globalCompositeOperation = 'lighter';
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(this.clock * 0.25);
      for (let i = 0; i < 12; i++) {
        ctx.rotate(TAU / 12);
        const rl = R * (i % 2 ? 3.2 : 4.6) * (0.85 + 0.15 * Math.sin(this.clock * 3 + i));
        const rg = ctx.createLinearGradient(0, 0, rl, 0);
        rg.addColorStop(0, 'rgba(255,230,150,0.55)'); rg.addColorStop(1, 'rgba(255,230,150,0)');
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.moveTo(0, -R * 0.12); ctx.lineTo(rl, 0); ctx.lineTo(0, R * 0.12); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      const gs = R * (6 + Math.sin(this.clock * 4) * 0.6);
      ctx.drawImage(this.sprites.gold, sx - gs / 2, sy - gs / 2, gs, gs);
      ctx.globalCompositeOperation = 'source-over';
      const g = ctx.createLinearGradient(sx, sy - R, sx, sy + R);
      g.addColorStop(0, '#fff6c8'); g.addColorStop(0.5, '#ffd24a'); g.addColorStop(1, '#d99a1b');
      ctx.fillStyle = g;
      starPath(ctx, sx, sy, R, R * 0.45, 5);
      ctx.fill();
      ctx.strokeStyle = '#fff3c0';
      ctx.lineWidth = 1 * U;
      ctx.stroke();
    }
  }

  drawSnowman(t) {
    const { ctx, U, W } = this;
    const intro = this.mode === 'intro';
    const pop = intro ? easeOutBack(seg(t, 13.6, 14.4)) : 1;
    if (pop <= 0) return;
    let sx = this.cx + this.Th * 0.42 + 26 * U;
    sx = Math.min(sx, W - 30 * U);
    const sy = this.gy + 16 * U;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(pop, pop);
    const bob = Math.sin(this.clock * 2) * 1 * U;
    ctx.fillStyle = 'rgba(40,60,120,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 0, 30 * U, 6 * U, 0, 0, TAU); ctx.fill();
    const ball = (y, r) => {
      const g = ctx.createRadialGradient(-r * 0.35, y - r * 0.35, r * 0.1, 0, y, r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#c4d2f0');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, y, r, 0, TAU); ctx.fill();
    };
    ball(-22 * U, 24 * U);
    ball(-58 * U + bob * 0.5, 17 * U);
    // 腕
    ctx.strokeStyle = '#5a3a1e';
    ctx.lineWidth = 2.4 * U;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-14 * U, -60 * U); ctx.lineTo(-38 * U, -72 * U); ctx.moveTo(-30 * U, -68 * U); ctx.lineTo(-34 * U, -78 * U); ctx.stroke();
    const wave = intro && t < 15 ? 0 : Math.sin(this.clock * 6) * 0.45;
    ctx.save();
    ctx.translate(14 * U, -60 * U);
    ctx.rotate(-0.9 + wave);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(26 * U, 0); ctx.moveTo(18 * U, 0); ctx.lineTo(24 * U, -7 * U); ctx.stroke();
    ctx.restore();
    ball(-86 * U + bob, 12.5 * U);
    // マフラー
    ctx.fillStyle = '#d6233c';
    ctx.beginPath(); ctx.ellipse(0, -74 * U + bob, 14 * U, 4.5 * U, 0, 0, TAU); ctx.fill();
    ctx.save();
    ctx.translate(6 * U, -72 * U + bob);
    ctx.rotate(0.25 + Math.sin(this.clock * 5) * 0.12);
    ctx.fillRect(0, 0, 6 * U, 18 * U);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 6 * U, 6 * U, 2 * U);
    ctx.restore();
    // 顔
    ctx.fillStyle = '#1a1a22';
    ctx.beginPath(); ctx.arc(-4.5 * U, -89 * U + bob, 1.6 * U, 0, TAU); ctx.arc(4.5 * U, -89 * U + bob, 1.6 * U, 0, TAU); ctx.fill();
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * (0.2 + i * 0.15);
      ctx.beginPath(); ctx.arc(Math.cos(a) * 6 * U, -86 * U + bob + Math.sin(a) * 5 * U, 0.9 * U, 0, TAU); ctx.fill();
    }
    ctx.beginPath(); ctx.arc(0, -46 * U, 1.8 * U, 0, TAU); ctx.arc(0, -30 * U, 2 * U, 0, TAU); ctx.arc(0, -18 * U, 2 * U, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f08a24';
    ctx.beginPath(); ctx.moveTo(0, -87 * U + bob); ctx.lineTo(13 * U, -85 * U + bob); ctx.lineTo(0, -84 * U + bob); ctx.closePath(); ctx.fill();
    // 帽子
    ctx.fillStyle = '#1c1c26';
    ctx.fillRect(-13 * U, -98 * U + bob, 26 * U, 3.5 * U);
    ctx.fillRect(-8.5 * U, -114 * U + bob, 17 * U, 16 * U);
    ctx.fillStyle = '#d6233c';
    ctx.fillRect(-8.5 * U, -102 * U + bob, 17 * U, 3.5 * U);
    ctx.fillStyle = '#2e9c5e';
    ctx.beginPath(); ctx.ellipse(6 * U, -101 * U + bob, 3 * U, 1.6 * U, 0.5, 0, TAU); ctx.fill();
    ctx.restore();
  }

  giftState(gf, t) {
    if (gf.ts === null) return { x: gf.tx, y: gf.ty, rot: 0, show: this.mode !== 'intro' || t > 13.6 };
    if (this.mode !== 'intro') return { x: gf.tx, y: gf.ty, rot: 0, show: true };
    if (t < gf.ts) return { show: false };
    // ソリの位置から落下
    if (!gf.launch) gf.launch = this.sleighPos2(gf.ts);
    const g = 380 * this.U;
    const x0 = gf.launch.x, y0 = gf.launch.y;
    const T = Math.sqrt((2 * Math.max(10, gf.ty - y0)) / g);
    const tau = t - gf.ts;
    if (tau < T) {
      return { x: lerp(x0, gf.tx, tau / T), y: y0 + 0.5 * g * tau * tau, rot: gf.spin * tau, show: true, falling: true };
    }
    const b = (tau - T) / 0.4;
    const bh = b < 1 ? 4 * b * (1 - b) * 14 * this.U : 0;
    return { x: gf.tx, y: gf.ty - bh, rot: gf.spin * T * (1 - easeOut(clamp(b))), show: true };
  }

  sleighPos2(t) {
    const { W, H, U } = this;
    const p = seg(t, 17.8, 23.0);
    const k = U * (this.portrait ? 0.92 : 1.05);
    const teamLen = this.teamLength(k);
    const headX = lerp(-40 * U, W + teamLen + 50 * U, p);
    const xs = headX - teamLen;
    const base = this.gy - this.Th - H * 0.1;
    return { x: xs, y: base - Math.sin(clamp(xs / W) * Math.PI) * H * 0.06 };
  }

  drawGifts(t, off, fallingOnly) {
    const { ctx } = this;
    for (const gf of this.gifts) {
      const s = this.giftState(gf, t);
      if (!s.show) continue;
      if (fallingOnly !== !!s.falling) continue;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      const { w, h } = gf;
      const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
      g.addColorStop(0, shade(gf.c[0], 0.12)); g.addColorStop(1, shade(gf.c[0], -0.2));
      ctx.fillStyle = g;
      ctx.fillRect(-w / 2, -h, w, h);
      ctx.fillStyle = shade(gf.c[0], 0.05);
      ctx.fillRect(-w / 2 - w * 0.06, -h, w * 1.12, h * 0.24);
      ctx.fillStyle = gf.c[1];
      ctx.fillRect(-w * 0.08, -h, w * 0.16, h);
      ctx.fillRect(-w / 2 - w * 0.06, -h * 0.9, w * 1.12, h * 0.1);
      ctx.beginPath(); ctx.ellipse(-w * 0.16, -h - h * 0.08, w * 0.17, h * 0.12, -0.5, 0, TAU); ctx.ellipse(w * 0.16, -h - h * 0.08, w * 0.17, h * 0.12, 0.5, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  drawTrail() {
    const { ctx } = this;
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.trail) {
      const a = clamp(p.life / p.max) * (0.6 + 0.4 * Math.sin(p.life * 30));
      ctx.globalAlpha = a;
      ctx.drawImage(this.sprites[p.col], p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  drawHanging(t) {
    const { ctx, U } = this;
    for (const o of this.hanging) {
      const tau = t - o.t;
      if (tau < 0) continue;
      const y = o.L - (o.L + o.r * 3) * Math.exp(-3.2 * tau) * Math.cos(7.5 * tau);
      const ang = Math.sin(this.clock * 1.6 + o.ph) * 0.05;
      ctx.save();
      ctx.translate(o.x, 0);
      ctx.rotate(ang);
      ctx.strokeStyle = 'rgba(255,220,140,0.75)';
      ctx.lineWidth = 1.2 * U;
      ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(0, y - o.r); ctx.stroke();
      ctx.fillStyle = '#d9a83a';
      ctx.fillRect(-o.r * 0.28, y - o.r - o.r * 0.25, o.r * 0.56, o.r * 0.3);
      const g = ctx.createRadialGradient(-o.r * 0.35, y - o.r * 0.35, o.r * 0.1, 0, y, o.r);
      g.addColorStop(0, o.c[0]); g.addColorStop(1, o.c[1]);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, y, o.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = o.r * 0.12;
      ctx.beginPath(); ctx.ellipse(0, y, o.r * 0.98, o.r * 0.28, 0, 0, Math.PI); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.ellipse(-o.r * 0.38, y - o.r * 0.4, o.r * 0.2, o.r * 0.12, -0.6, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  drawBokeh(alpha) {
    const { ctx, H } = this;
    ctx.globalCompositeOperation = 'lighter';
    for (const b of this.bokeh) {
      const y = ((b.y - this.clock * b.sp) % (H + b.r * 2) + H + b.r * 2) % (H + b.r * 2) - b.r;
      const x = b.x + Math.sin(this.clock * 0.3 + b.ph) * 14 * this.U;
      ctx.globalAlpha = alpha * b.a * (0.7 + 0.3 * Math.sin(this.clock + b.ph));
      ctx.drawImage(this.sprites[b.col], x - b.r, y - b.r, b.r * 2, b.r * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  drawFinale(t) {
    const p = seg(t, 24.6, 26.0);
    if (p <= 0) return;
    const { ctx, W, H, U } = this;
    const out = seg(t, 28.6, 29.6);
    const ty = H * (this.portrait ? 0.27 : 0.3);
    // 文字の後ろを少し暗く
    const vg = ctx.createRadialGradient(W / 2, ty, 0, W / 2, ty, Math.max(W, H) * 0.5);
    vg.addColorStop(0, `rgba(5,8,30,${0.45 * p})`);
    vg.addColorStop(1, 'rgba(5,8,30,0)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    const fam = '"Great Vibes", cursive';
    const text = 'Merry Christmas';
    const fs = this.fitFont(text, fam, W * 0.9, 96 * U);
    ctx.save();
    ctx.globalAlpha = easeOut(p) * (1 - out);
    ctx.translate(W / 2, ty);
    const sc = lerp(0.82, 1, easeOutBack(p)) + Math.sin(this.clock * 1.4) * 0.008;
    ctx.scale(sc, sc);
    ctx.font = `${fs}px ${fam}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(text).width;
    ctx.shadowColor = 'rgba(255,190,80,0.8)';
    ctx.shadowBlur = 22 * U;
    ctx.fillStyle = goldGradient(ctx, -tw / 2, tw, ((t - 25.2) % 3.2) / 1.6 - 0.3);
    ctx.fillText(text, 0, 0);
    ctx.shadowBlur = 0;
    ctx.restore();
    if (p < 1 && Math.random() < 0.8) this.emit(W / 2 + (Math.random() - 0.5) * tw, ty + (Math.random() - 0.5) * fs * 0.5, 2, 4 * U);

    const p2 = seg(t, 25.8, 26.8);
    if (p2 > 0) {
      const line = this.name ? `${this.name}へ` : 'Happy Holidays';
      const fam2 = this.name ? '"Zen Maru Gothic", sans-serif' : fam;
      const fs2 = this.fitFont(line, fam2, W * 0.8, this.name ? 30 * U : 44 * U, this.name ? '700' : '');
      ctx.save();
      ctx.globalAlpha = easeOut(p2) * (1 - out);
      ctx.font = `${this.name ? '700' : ''} ${fs2}px ${fam2}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(255,255,255,0.7)';
      ctx.shadowBlur = 12 * U;
      ctx.fillStyle = '#fffaf0';
      ctx.fillText(line, W / 2, ty + fs * 0.78 + (1 - easeOut(p2)) * 12 * U);
      ctx.restore();
    }
  }

  drawAmbient() {
    const { ctx, W, H } = this;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#070b24');
    g.addColorStop(0.6, '#1a1640');
    g.addColorStop(1, '#3a1830');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const a = ctx.globalAlpha;
    this.drawStars(0, 0, 0.6 * a);
    ctx.globalAlpha = a;
    this.drawBokeh(a);
    ctx.globalAlpha = a;
  }

  drawSnow(alpha) {
    if (alpha <= 0) return;
    const { ctx } = this;
    ctx.fillStyle = '#ffffff';
    for (let z = 0; z < 2; z++) {
      ctx.globalAlpha = alpha * (z === 0 ? 0.55 : 0.85);
      ctx.beginPath();
      for (const f of this.snow) {
        if (f.z !== z) continue;
        ctx.moveTo(f.x + f.r, f.y);
        ctx.arc(f.x, f.y, f.r, 0, TAU);
      }
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const f of this.snow) {
      if (f.z !== 2) continue;
      ctx.globalAlpha = alpha * 0.55;
      const s = f.r * 4;
      ctx.drawImage(this.sprites.white, f.x - s / 2, f.y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}

// ---------- ヘルパー ----------
function starPath(ctx, x, y, R, r, n) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const rr = i % 2 ? r : R;
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

function goldGradient(ctx, x0, w, shine) {
  const g = ctx.createLinearGradient(x0, 0, x0 + w, 0);
  const stops = [[0, '#c8902a'], [0.3, '#f6d27a'], [0.6, '#d9a441'], [1, '#f8dc8c']];
  for (const [o, c] of stops) g.addColorStop(o, c);
  if (shine > 0.04 && shine < 0.96) {
    g.addColorStop(shine - 0.04, '#f3cf73');
    g.addColorStop(shine, '#fffbea');
    g.addColorStop(shine + 0.04, '#f3cf73');
  }
  return g;
}

function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function lerpColor(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`;
}
function shade(hex, amt) {
  const c = hexToRgb(hex).map((v) => Math.round(clamp(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt, 0, 255)));
  return `rgb(${c.join(',')})`;
}
