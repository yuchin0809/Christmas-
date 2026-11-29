// クリスマスのオープニング演出（約32秒）＋ 思い出パート用の背景
// すべて Canvas でリアルタイム描画しています。重い端末では自動で軽量モードになります。

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeIn = (t) => t * t * t;
const easeOutBack = (t) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const bump = (t, t0, k = 4) => (t > t0 ? Math.exp(-k * (t - t0)) * (1 - Math.exp(-30 * (t - t0))) : 0);

// タイムライン（秒）
const T = {
  flash: 2.7, text: [3.6, 7.8], pass1: [6.6, 12.0], descend: [11.4, 14.6],
  win: 12.3, roof: 14.0, spark: [14.3, 16.5], star: 16.5, orbit: 16.9, gift: 18.4,
  fw: 21.6, big: [23.6, 24.2], shake: [24.8, 25.8], open: 26.0, title: 26.1, name: 27.1,
  hang: 26.7, end: [31.0, 32.0], grow: [13.5, 14.5], search: 21.4, lantern: 17.2,
};
const DURATION = 32;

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
function makeAuroraStrip(rgb) {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, `rgba(${rgb},0)`);
  gr.addColorStop(0.55, `rgba(${rgb},0.28)`);
  gr.addColorStop(0.88, `rgba(${rgb},0.85)`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, 4, 128);
  return c;
}

const GLOWS = {
  white: '255,255,255', gold: '255,204,92', warm: '255,168,72', red: '255,64,64',
  green: '96,255,150', blue: '120,175,255', pink: '255,120,205',
};
const BULBS = ['red', 'gold', 'green', 'blue', 'pink', 'warm'];
const BULB_CORE = { red: '#ffd0d0', gold: '#fff3c4', green: '#d6ffe4', blue: '#dbe8ff', pink: '#ffe0f3', warm: '#fff0d8', white: '#ffffff' };
const CONFETTI = ['#ff4d6d', '#ffd166', '#06d6a0', '#4cc9f0', '#ffffff', '#f72585', '#ffb703'];

function makeParts(R, n, shape, cols) {
  const parts = [];
  const starV = [];
  for (let j = 0; j < 10; j++) {
    const a = -Math.PI / 2 + (j * Math.PI) / 5, r = j % 2 ? 0.42 : 1;
    starV.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  for (let i = 0; i < n; i++) {
    let dx, dy;
    if (shape === 'ring') {
      const a = (i / n) * TAU, sp = i % 2 ? 1 : 0.55;
      dx = Math.cos(a) * sp; dy = Math.sin(a) * sp;
    } else if (shape === 'heart') {
      const th = (i / n) * TAU;
      dx = (16 * Math.pow(Math.sin(th), 3)) / 17;
      dy = -(13 * Math.cos(th) - 5 * Math.cos(2 * th) - 2 * Math.cos(3 * th) - Math.cos(4 * th)) / 17;
    } else if (shape === 'star') {
      const k = (i / n) * 10, j = Math.floor(k), f = k - j;
      const a = starV[j % 10], b = starV[(j + 1) % 10];
      dx = lerp(a[0], b[0], f); dy = lerp(a[1], b[1], f);
    } else if (shape === 'cone') {
      const a = -Math.PI / 2 + (R() * 2 - 1) * 0.9, sp = 0.45 + R() * 0.6;
      dx = Math.cos(a) * sp; dy = Math.sin(a) * sp;
    } else {
      const a = R() * TAU, sp = shape === 'willow' ? 0.6 + R() * 0.4 : 0.35 + R() * 0.65;
      dx = Math.cos(a) * sp; dy = Math.sin(a) * sp;
    }
    parts.push({ dx, dy, tw: R() * TAU, c: cols[i % cols.length], s: 0.7 + R() * 0.6 });
  }
  return parts;
}

export class ChristmasScene {
  constructor(canvas, opts = {}) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.name = opts.name || '';
    this.duration = DURATION;
    this.mode = 'idle';
    this.t = 0;
    this.clock = 0;
    this.q = 1;
    this.avgDt = 1 / 60;
    this.slowFor = 0;
    this.trail = [];
    this.snow = [];
    this.onEnd = null;
    this.skipAt = null;
    this.sprites = {};
    for (const k in GLOWS) this.sprites[k] = makeGlow(GLOWS[k]);
    this.aurora = [makeAuroraStrip('80,255,170'), makeAuroraStrip('70,200,255'), makeAuroraStrip('200,110,255')];
    this.rayImg = makeRays(14, 0.06);
    this.beamImg = makeBeams();
    this.darkGlow = makeGlow('5,8,30');
    this.searchImg = [makeSearch('255,236,180'), makeSearch('255,140,210'), makeSearch('140,220,255')];
    this.auroraCv = document.createElement('canvas');
    this.auroraCv.width = 256;
    this.auroraCv.height = 128;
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
    for (const g of this.gifts) g.launch = null;
    this.t0 = performance.now() - offset * 1000;
    this.t = offset;
  }
  skip() {
    if (this.mode === 'intro' && this.skipAt === null) this.skipAt = this.t;
  }
  setName(n) { this.name = n || ''; }
  // 3Dを使うときは、2Dの村の画像を捨ててメモリを空ける
  freeLayers() { this.lite = true; this.layers = null; }
  restoreLayers() { this.lite = false; this.buildLayers(); }

  // ---------- レイアウト ----------
  resize() {
    const W = this.cv.clientWidth || innerWidth;
    const H = this.cv.clientHeight || innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, this.q < 0.5 ? 1 : this.q < 1 ? 1.25 : 2);
    this.cv.width = Math.round(W * dpr);
    this.cv.height = Math.round(H * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.W = W; this.H = H; this.dpr = dpr;
    this.U = Math.min(W, H) / 400;
    this.portrait = H >= W;
    this.layout();
  }

  layout() {
    const { W, H, U, q } = this;
    const R = rng(20251225);
    const maxD = Math.max(W, H);

    this.stars = [];
    const ns = Math.round(Math.min(260, 90 + (W * H) / 4500) * (q < 1 ? 0.7 : 1));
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
    const Th = this.Th, gy = this.gy, cx = this.cx;
    const hwT = Th * 0.36;

    // 家
    const palette = [
      { a: '#7a2633', b: '#521824' }, { a: '#2c4a7a', b: '#1d3157' }, { a: '#2f6250', b: '#1e4236' },
      { a: '#8a6a3c', b: '#5e4525' }, { a: '#5d3a6e', b: '#3d264a' },
    ];
    let pi = 0;
    const mkHouse = (x, w, h, scale, back) => {
      const col = palette[(pi++ * 3 + Math.floor(R() * 2)) % palette.length];
      const roofH = h * (0.55 + R() * 0.25);
      const cols = w > 80 * U * scale ? 3 : 2;
      const windows = [];
      const ww = w * 0.16, wh = h * 0.26;
      for (let c = 0; c < cols; c++) {
        const wx = x + (w * (c + 1)) / (cols + 1) - ww / 2;
        if (!back && cols === 3 && c === 1) continue;
        windows.push({ x: wx, y: -h * 0.72, w: ww, h: wh, on: T.win + R() * 1.7 });
      }
      if (h > 60 * U * scale) windows.push({ x: x + w / 2 - ww * 0.6, y: -h - roofH * 0.45, w: ww * 1.2, h: wh * 0.75, on: T.win + R() * 1.7, round: true });
      return {
        x, w, h, roofH, col, back, scale, windows,
        chim: x + w * (R() < 0.5 ? 0.28 : 0.7), door: !back && R() < 0.85, wreath: R() < 0.7,
        lightsOn: T.roof + R() * 0.4, seed: R() * 100,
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
    let xl = cx - hwT - 16 * U;
    while (xl > -60 * U) {
      const w = (66 + R() * 28) * U, h = (52 + R() * 22) * U;
      this.housesFront.push(mkHouse(xl - w, w, h, 1, false));
      xl -= w + (14 + R() * 18) * U;
    }
    let xr = cx + hwT + 16 * U;
    while (xr < W + 60 * U) {
      const w = (66 + R() * 28) * U, h = (52 + R() * 22) * U;
      this.housesFront.push(mkHouse(xr, w, h, 1, false));
      xr += w + (14 + R() * 18) * U;
    }
    this.farPines = [];
    for (let x = -10; x < W + 20; x += (14 + R() * 26) * U) this.farPines.push({ x, h: (16 + R() * 22) * U });

    // ツリー
    this.treeLights = [];
    const NL = Math.round(70 * (q < 1 ? 0.7 : 1));
    const sd = T.spark[1] - T.spark[0];
    for (let i = 0; i < NL; i++) {
      const u = 0.06 + (i / (NL - 1)) * 0.86;
      const p = this.spiral(u);
      this.treeLights.push({ ...p, col: BULBS[i % BULBS.length], on: T.spark[0] + ((0.92 - u) / 0.86) * sd, ph: R() * TAU });
    }
    this.ornaments = [];
    const ornCols = [['#ff5a6e', '#a8102a'], ['#ffe08a', '#b8860b'], ['#8ec5ff', '#1f5fae'], ['#f2f2f2', '#9aa3b5']];
    const top = gy - Th;
    for (let i = 0; i < 18; i++) {
      const u = 0.18 + R() * 0.72;
      const y = top + u * Th * 0.88;
      const hw = this.treeHalfW(y) * 0.8;
      this.ornaments.push({ x: cx + (R() * 2 - 1) * hw, y, r: Th * (0.018 + R() * 0.01), c: ornCols[i % 4] });
    }

    // プレゼント
    const giftCols = [['#e8344e', '#ffd34d'], ['#2e9c5e', '#ffffff'], ['#3d6fd6', '#ffd34d'], ['#f3c13a', '#d0213a'], ['#b04ad6', '#ffffff'], ['#ffffff', '#e8344e']];
    const gtx = [-0.36, 0.34, -0.2, 0.2, 0.5, -0.52, 0.66, -0.68, 0.08, -0.08];
    this.gifts = gtx.map((ox, i) => ({
      tx: cx + ox * Th, ty: gy + (6 + R() * 12) * U, w: (18 + R() * 12) * U, h: (14 + R() * 12) * U,
      c: giftCols[i % giftCols.length], ts: i < 2 ? null : T.gift + (i - 2) * 0.33, spin: (R() * 2 - 1) * 6, launch: null,
    }));

    // ソリの周回ルート
    const yc = gy - Th * 0.58, rx = Math.min(Th * 0.82, W * 0.42), ry = Th * 0.17;
    this.orbit = [
      [T.orbit, -0.3 * W, H * 0.08, 0.35],
      [T.orbit + 0.7, cx - rx * 0.5, yc - Th * 0.42, 0.42],
      [T.orbit + 1.4, cx + rx, yc - ry * 0.3, 0.55],
      [T.orbit + 2.1, cx + rx * 0.15, yc + ry, 0.95],
      [T.orbit + 2.8, cx - rx, yc, 0.55],
      [T.orbit + 3.5, cx - rx * 0.1, yc - ry * 1.2, 0.1],
      [T.orbit + 4.2, cx + rx * 0.9, yc - Th * 0.25, 0.5],
      [T.orbit + 4.9, cx + rx * 0.2, gy - Th * 1.25, 0.8],
      [T.orbit + 5.6, cx - W * 0.35, -H * 0.35, 1.5],
    ].map(([t, x, y, z]) => ({ t, x, y, z }));

    // 粒子
    const nd = Math.round(240 * (q < 1 ? 0.55 : 1));
    this.dust = [];
    for (let i = 0; i < nd; i++) {
      this.dust.push({ a0: R() * TAU, r0: (0.16 + R() * 0.5) * maxD, sp: 2 + R() * 3, delay: R() * 1.4, col: R() < 0.65 ? 'gold' : R() < 0.5 ? 'white' : 'pink', s: (5 + R() * 9) * U });
    }
    const pm = q < 1 ? 0.6 : 1;
    this.flashParts = makeParts(R, Math.round(100 * pm), 'peony', ['gold', 'white', 'warm', 'pink']);
    this.starParts = makeParts(R, Math.round(70 * pm), 'peony', ['gold', 'white', 'warm']);
    this.boxParts = makeParts(R, Math.round(90 * pm), 'cone', ['gold', 'white', 'pink', 'warm', 'green']);

    // 花火
    const fw = [
      [21.6, 0.22, 0.15, 'peony', ['gold', 'white']], [22.2, 0.78, 0.1, 'ring', ['red', 'gold']],
      [22.8, 0.5, 0.08, 'heart', ['pink', 'red']], [23.4, 0.16, 0.24, 'willow', ['gold']],
      [24.0, 0.84, 0.2, 'star', ['gold', 'white']], [24.7, 0.36, 0.09, 'peony', ['green', 'gold']],
      [25.3, 0.66, 0.13, 'ring', ['blue', 'white']], [26.4, 0.2, 0.12, 'heart', ['red', 'pink']],
      [26.9, 0.8, 0.12, 'peony', ['gold', 'red']], [27.5, 0.5, 0.06, 'star', ['white', 'gold']],
      [28.1, 0.26, 0.2, 'willow', ['gold']], [28.7, 0.74, 0.18, 'peony', ['pink', 'white']],
      [29.3, 0.15, 0.18, 'peony', ['gold', 'white']], [29.35, 0.85, 0.16, 'peony', ['red', 'gold']],
      [29.42, 0.5, 0.1, 'ring', ['white', 'gold']], [29.5, 0.3, 0.27, 'star', ['pink', 'white']],
      [29.55, 0.7, 0.27, 'heart', ['red', 'pink']], [29.95, 0.24, 0.08, 'willow', ['gold']], [30.0, 0.76, 0.08, 'willow', ['gold']],
    ];
    this.fireworks = fw.map(([t, x, y, shape, cols]) => ({
      t, x: x * W, y: y * H, shape, parts: makeParts(R, Math.round((shape === 'peony' ? 64 : 56) * pm), shape, cols),
      life: shape === 'willow' ? 3.2 : 2.3,
    }));

    // 巨大プレゼント
    const bw = Math.min(W * 0.44, 175 * U, H * 0.25);
    this.big = { x: cx, yb: gy + H * 0.07, w: bw, h: bw * 0.74 };
    this.puffs = [];
    for (let i = 0; i < 22; i++) this.puffs.push({ dir: R() < 0.5 ? -1 : 1, sp: 0.3 + R() * 0.9, up: R() * 0.6, s: (14 + R() * 18) * U });

    // 紙吹雪
    const nc = Math.round(80 * pm);
    this.confBurst = [];
    for (let i = 0; i < nc; i++) {
      const a = -Math.PI / 2 + (R() * 2 - 1) * 1.05, sp = 0.5 + R() * 0.75;
      this.confBurst.push({ vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ci: i % CONFETTI.length, w: (5 + R() * 5) * U, h: (3 + R() * 3) * U, ph: R() * TAU, spin: 2 + R() * 6, flip: 4 + R() * 8, sway: (6 + R() * 16) * U });
    }
    this.confRain = [];
    for (let i = 0; i < Math.round(90 * pm); i++) {
      this.confRain.push({ x0: R() * W, delay: R() * 5, vy: (0.1 + R() * 0.1) * H, ci: i % CONFETTI.length, w: (5 + R() * 5) * U, h: (3 + R() * 3) * U, ph: R() * TAU, spin: 1 + R() * 4, flip: 3 + R() * 7, sway: (10 + R() * 24) * U, f: 0.6 + R() * 1.4 });
    }

    // 吊りオーナメント
    const hang = this.portrait
      ? [[0.08, 0.13, 0], [0.24, 0.07, 1], [0.76, 0.08, 2], [0.92, 0.15, 3]]
      : [[0.06, 0.16, 0], [0.16, 0.09, 1], [0.28, 0.05, 2], [0.72, 0.06, 3], [0.84, 0.1, 0], [0.94, 0.17, 1]];
    this.hanging = hang.map(([x, l, c], i) => ({ x: x * W, L: l * H, r: (15 + R() * 6) * U, c: ornCols[c], t: T.hang + i * 0.2, ph: R() * TAU }));

    this.warp = [];
    for (let i = 0; i < Math.round(170 * pm); i++) this.warp.push({ a: R() * TAU, z0: R(), sp: 0.5 + R() * 0.9, gold: R() < 0.35 });
    this.lanterns = [];
    for (let i = 0; i < 16; i++) this.lanterns.push({ x: R() * W, delay: R() * 9, vy: (14 + R() * 14) * U, sway: (6 + R() * 10) * U, ph: R() * TAU, s: 1.1 + R() * 0.8 });
    this.glitter = [];
    for (let i = 0; i < Math.round(80 * pm); i++) this.glitter.push({ x0: R() * W, delay: R() * 4.5, vy: (30 + R() * 40) * U, sway: (6 + R() * 14) * U, ph: R() * TAU, f: 1 + R() * 2, c: R() < 0.7 ? 'gold' : 'white', s: (4 + R() * 5) * U });
    this.confCannon = [];
    for (let i = 0; i < Math.round(90 * pm); i++) {
      const side = i % 2;
      const a = (side ? -2.09 : -1.05) + (R() * 2 - 1) * 0.28, sp = 0.75 + R() * 0.55;
      this.confCannon.push({ ox: side ? W + 10 : -10, oy: H + 10, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ci: i % CONFETTI.length, w: (5 + R() * 5) * U, h: (3 + R() * 3) * U, ph: R() * TAU, spin: 2 + R() * 6, flip: 4 + R() * 8, sway: (6 + R() * 16) * U });
    }
    this.titleSparks = [];
    for (let i = 0; i < 10; i++) this.titleSparks.push({ x: R() * 2 - 1, y: R() * 2 - 1, ph: R() * TAU, s: 0.6 + R() * 0.8 });

    this.bokeh = [];
    for (let i = 0; i < 22; i++) {
      this.bokeh.push({ x: R() * W, y: R() * H, r: (24 + R() * 56) * U, col: ['gold', 'warm', 'red', 'green', 'gold'][i % 5], a: 0.07 + R() * 0.12, sp: (4 + R() * 8) * U, ph: R() * TAU });
    }

    this.snow = [];
    const nsnow = Math.round(clamp((W * H) / 2600, 120, 380) * (q < 1 ? 0.6 : 1));
    for (let i = 0; i < nsnow; i++) this.snow.push(this.newFlake(R, true));
    this.glints = [];
    for (let i = 0; i < 40; i++) this.glints.push({ x: R() * W, y: gy + R() * (H - gy), ph: R() * TAU, sp: 1 + R() * 2 });
    if (!this.lite) this.buildLayers();
  }

  newFlake(R = Math.random, anywhere = false) {
    const { W, H, U } = this;
    const p = R();
    const z = p < 0.5 ? 0 : p < 0.9 ? 1 : 2;
    const conf = [[0.7, 0.8, 16, 12, 0.55], [1.3, 1.2, 30, 18, 0.85], [2.6, 2.4, 52, 26, 0.9]][z];
    return {
      x: R() * W, y: anywhere ? R() * H : -10 * U, z,
      r: (conf[0] + R() * conf[1]) * U, vy: (conf[2] + R() * conf[3]) * U,
      sw: 0.6 + R() * 1.4, ph: R() * TAU, drift: (8 + R() * 18) * U * (z + 1) * 0.5,
    };
  }

  treeHalfW(y) {
    const top = this.gy - this.Th;
    const u = clamp((y - top) / (this.Th * 0.9));
    return this.Th * (0.05 + u * 0.31);
  }
  spiral(u) {
    const ang = u * TAU * 4.2;
    const y = this.gy - this.Th + u * this.Th * 0.9;
    const hw = this.treeHalfW(y) * 0.86;
    return { x: this.cx + Math.sin(ang) * hw, y: y + Math.cos(ang) * 3 * this.U, front: Math.cos(ang) };
  }

  pathAt(t) {
    const P = this.orbit, L = P.length - 1;
    if (t <= P[0].t) return { ...P[0] };
    if (t >= P[L].t) return { ...P[L] };
    let i = 0;
    while (i < L - 1 && t >= P[i + 1].t) i++;
    const u = (t - P[i].t) / (P[i + 1].t - P[i].t);
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(L, i + 2)];
    const cr = (k) => 0.5 * (2 * b[k] + (-a[k] + c[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * u * u * u);
    return { x: cr('x'), y: cr('y'), z: clamp(cr('z'), 0, 1.6) };
  }

  // ---------- メインループ ----------
  _loop(now) {
    if (this.paused) { this.last = now; requestAnimationFrame(this._loop); return; }
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.clock += dt;
    if (this.mode === 'intro') {
      this.t = (now - this.t0) / 1000;
      // かくつき対策：重いときは軽量モードへ
      this.avgDt = this.avgDt * 0.92 + dt * 0.08;
      if (this.q > 0.4 && this.t > 1) {
        this.slowFor = this.avgDt > 0.027 ? this.slowFor + dt : Math.max(0, this.slowFor - dt);
        if (this.slowFor > 1.2) { this.q = this.q === 1 ? 0.6 : 0.4; this.slowFor = -1; this.resize(); }
      }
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
    if (this.trail.length > 500) this.trail.splice(0, this.trail.length - 500);
  }

  emit(x, y, n, spread, col = 'gold') {
    const U = this.U;
    n = Math.max(1, Math.round(n * this.q));
    for (let i = 0; i < n; i++) {
      this.trail.push({
        x: x + (Math.random() - 0.5) * spread, y: y + (Math.random() - 0.5) * spread,
        vx: (Math.random() - 0.5) * 22 * U, vy: (Math.random() - 0.3) * 14 * U,
        life: 0.8 + Math.random() * 1.0, max: 1.8, s: (3 + Math.random() * 7) * U, col: Math.random() < 0.25 ? 'white' : col,
      });
    }
  }

  glow(name, x, y, s, a = 1) {
    const ctx = this.ctx;
    ctx.globalAlpha = a;
    ctx.drawImage(this.sprites[name], x - s / 2, y - s / 2, s, s);
  }

  burst(parts, cx, cy, tau, BR, life, grav, size, drag = 2.6) {
    if (tau < 0 || tau > life) return;
    const { ctx } = this;
    const spread = (1 - Math.exp(-drag * tau)) / drag;
    const fall = 0.5 * grav * tau * tau;
    const fade = 1 - tau / life;
    ctx.globalCompositeOperation = 'lighter';
    for (const p of parts) {
      const a = Math.pow(fade, 1.3) * (0.6 + 0.4 * Math.sin(tau * 26 + p.tw));
      if (a < 0.02) continue;
      const s = size * p.s * (0.5 + 0.5 * fade);
      this.glow(p.c, cx + p.dx * BR * spread, cy + p.dy * BR * spread + fall, s, a);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // ---------- 描画 ----------
  draw() {
    const { ctx, W, H } = this;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    if (this.mode === 'intro') {
      const t = this.t;
      this.drawIntro(t);
      let amb = seg(t, T.end[0], T.end[1]);
      if (this.skipAt !== null) amb = Math.max(amb, seg(t, this.skipAt, this.skipAt + 0.8));
      if (amb > 0) { ctx.globalAlpha = easeInOut(amb); this.drawAmbient(); ctx.globalAlpha = 1; }
      this.drawSnow(seg(t, 2.9, 4.5));
      this.drawOverlays(t);
    } else {
      this.drawAmbient();
      this.drawSnow(1);
    }
  }

  drawIntro(t) {
    const { ctx, W, H, U } = this;
    const cam = easeInOut(seg(t, T.descend[0], T.descend[1]));

    // カメラ（ズームと揺れ）
    const z = 1 + 0.14 * (1 - easeOut(seg(t, T.flash, 9.5))) + 0.05 * bump(t, T.star) + 0.06 * bump(t, T.open) + 0.025 * bump(t, T.big[1], 6);
    const shA = 7 * U * (t > T.big[1] ? Math.exp(-8 * (t - T.big[1])) : 0) + 4 * U * (t > T.open ? Math.exp(-7 * (t - T.open)) : 0);
    ctx.save();
    ctx.translate(W / 2 + Math.sin(t * 70) * shA, H / 2 + Math.cos(t * 55) * shA);
    ctx.scale(z, z);
    ctx.translate(-W / 2, -H / 2);

    // 空
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#040820');
    sky.addColorStop(0.55, lerpColor('#0d1a46', '#16205a', cam));
    sky.addColorStop(1, lerpColor('#24346f', '#3d3a7c', cam));
    ctx.fillStyle = sky;
    ctx.fillRect(-W * 0.1, -H * 0.1, W * 1.2, H * 1.2);

    this.drawStars(-cam * H * 0.18, 1);
    this.drawAurora(t, seg(t, T.flash, T.flash + 2.5) * lerp(1, 0.65, cam) * (1 + 0.8 * seg(t, T.open, T.open + 1)), -cam * H * 0.12);
    for (const [s0, x0, y0] of [[3.3, 0.1, 0.1], [4.2, 0.5, 0.05], [4.9, 0.2, 0.22], [5.6, 0.62, 0.12], [8.6, 0.05, 0.16], [9.5, 0.4, 0.04], [15.4, 0.7, 0.06], [20.6, 0.1, 0.1]]) {
      this.drawShootingStar(t, s0, x0, y0);
    }

    const mx = lerp(this.moon0.x, this.moon1.x, cam);
    const my = lerp(this.moon0.y, this.moon1.y, cam);
    this.drawMoon(mx, my, this.moonR * lerp(1, 0.62, cam));

    this.drawOpeningText(t);

    if (t > T.pass1[0] - 0.2 && t < T.pass1[1] + 0.6) this.drawPass1(t, cam);

    this.drawFireworks(t);

    const off = (1 - cam) * H * 0.95;
    if (off < H) this.drawVillage(t, off);

    this.drawOrbit(t, 'front');
    this.drawGifts(t, true);
    this.drawBigGift(t);
    this.drawTrail();
    this.drawConfetti(t);
    this.drawGlitter(t);
    this.drawHanging(t);
    const bk = seg(t, 21, 24);
    if (bk > 0) this.drawBokeh(bk * 0.8);
    this.drawFinale(t);
    // レンズフレア
    const fo = 1 - seg(t, T.end[0], T.end[0] + 0.8);
    this.flare(mx, my, 0.35 * seg(t, T.flash, T.flash + 2) * (1 - cam));
    if (t > T.star) this.flare(this.cx, this.gy - this.Th, (1.1 * Math.exp(-1.2 * (t - T.star)) + 0.12) * fo * (t > T.open ? 0.4 : 1));
    if (t > T.open) this.flare(this.big.x, this.big.yb - this.big.h * 0.78, (1.3 * Math.exp(-1.5 * (t - T.open)) + 0.3) * fo);
    ctx.restore();

    ctx.drawImage(this.vignette, 0, 0, W, H);
  }

  // フラッシュ・はじまりの光の粒など（カメラの外側）
  drawOverlays(t) {
    const { ctx, W, H, U } = this;
    if (t < T.flash) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
    }
    if (t < T.flash + 0.2) this.drawDust(t);
    if (t > T.flash - 0.1 && t < T.flash + 1.4) {
      const tau = t - T.flash;
      const fa = tau < 0 ? (tau + 0.1) / 0.1 : Math.pow(1 - seg(tau, 0, 1.3), 2);
      ctx.fillStyle = `rgba(255,246,225,${0.95 * fa})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (t > T.flash && t < T.flash + 2.2) {
      const tau = t - T.flash;
      const cx = W / 2, cy = H * 0.45, maxD = Math.max(W, H);
      for (let k = 0; k < 2; k++) {
        const p = seg(tau, k * 0.15, 1.1 + k * 0.15);
        if (p <= 0 || p >= 1) continue;
        ctx.strokeStyle = `rgba(255,214,120,${(1 - p) * 0.85})`;
        ctx.lineWidth = 12 * U * (1 - p) + 1;
        ctx.beginPath(); ctx.arc(cx, cy, easeOut(p) * maxD * 0.8, 0, TAU); ctx.stroke();
      }
      this.burst(this.flashParts, cx, cy, tau, maxD * 0.85, 2.1, 30 * U, 16 * U, 2.2);
    }
    if (t > T.flash && t < T.flash + 1.8) this.drawWarp(t - T.flash);
    // 星の点灯フラッシュ
    if (t > T.star && t < T.star + 0.7) {
      ctx.fillStyle = `rgba(255,240,200,${0.4 * (1 - seg(t, T.star, T.star + 0.7))})`;
      ctx.fillRect(0, 0, W, H);
    }
    // 箱が開くフラッシュ
    if (t > T.open && t < T.open + 0.7) {
      ctx.fillStyle = `rgba(255,245,220,${0.6 * Math.pow(1 - seg(t, T.open, T.open + 0.7), 2)})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  drawDust(t) {
    const { ctx, W, H, U } = this;
    const cx = W / 2, cy = H * 0.45;
    const end = T.flash - 0.15;
    ctx.globalCompositeOperation = 'lighter';
    for (const d of this.dust) {
      const p = seg(t, d.delay, end);
      if (p <= 0) continue;
      const e = easeIn(p);
      const r = d.r0 * (1 - e);
      const ang = d.a0 + e * d.sp + t * 0.5;
      const a = clamp(p * 5) * (t > end ? 0 : 1) * (0.6 + 0.4 * Math.sin(t * 20 + d.a0 * 7));
      this.glow(d.col, cx + Math.cos(ang) * r, cy + Math.sin(ang) * r * 0.85, d.s * (1 + e), a);
    }
    const g = easeIn(seg(t, 0.3, end));
    const pulse = 1 + Math.sin(t * 14) * 0.08;
    this.glow('gold', cx, cy, (30 + 260 * g) * U * pulse, 0.9);
    this.glow('white', cx, cy, (12 + 110 * g) * U * pulse, 1);
    // 光の筋
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.8);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.globalAlpha = 0.5 * g;
      ctx.drawImage(this.sprites.white, -160 * U * g, -2 * U, 320 * U * g, 4 * U);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  drawStars(dy, alpha) {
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

  drawAurora(t, alpha, dy) {
    if (alpha <= 0) return;
    const { ctx, W, H } = this;
    // 台形をつないで描く（どのブラウザでも段差が出ない）
    const cols = ['80,255,170', '70,200,255', '200,110,255'];
    const N = this.q < 1 ? 90 : 160;
    const x0 = -W * 0.05, x1 = W * 1.05;
    ctx.globalCompositeOperation = 'lighter';
    for (let b = 0; b < 3; b++) {
      const c = cols[b];
      const base = (u) => H * (0.24 + b * 0.06 + Math.sin(u * 4.2 + t * 0.35 + b * 2) * 0.05 + Math.sin(u * 9.7 - t * 0.6 + b) * 0.015) + dy;
      const hgt = (u) => H * (0.16 + 0.08 * Math.sin(u * 3.1 + t * 0.5 + b * 1.7));
      const amp = (u) => (0.35 + 0.3 * Math.sin(u * 6 + t * 1.1 + b * 3)) * (b === 2 ? 0.7 : 1);
      let pu = 0, pb = base(0), ph = hgt(0), pa = amp(0);
      for (let i = 1; i <= N; i++) {
        const u = i / N;
        const nb = base(u), nh = hgt(u), na = amp(u);
        const xa = x0 + (x1 - x0) * pu, xb = x0 + (x1 - x0) * u;
        const a = (pa + na) / 2;
        if (a > 0.01) {
          const yb = (pb + nb) / 2, yt = yb - (ph + nh) / 2;
          const g = ctx.createLinearGradient(0, yt, 0, yb + 4);
          g.addColorStop(0, `rgba(${c},0)`);
          g.addColorStop(0.55, `rgba(${c},0.28)`);
          g.addColorStop(0.88, `rgba(${c},0.85)`);
          g.addColorStop(1, `rgba(${c},0)`);
          ctx.globalAlpha = alpha * a;
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(xa, pb - ph);
          ctx.lineTo(xb, nb - nh);
          ctx.lineTo(xb, nb + 4);
          ctx.lineTo(xa, pb + 4);
          ctx.closePath();
          ctx.fill();
        }
        pu = u; pb = nb; ph = nh; pa = na;
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  drawShootingStar(t, t0, x0, y0) {
    const p = seg(t, t0, t0 + 0.9);
    if (p <= 0 || p >= 1) return;
    const { ctx, W, H, U } = this;
    const sx = W * x0 + p * W * 0.45, sy = H * y0 + p * H * 0.16;
    const len = 110 * U;
    const g = ctx.createLinearGradient(sx, sy, sx - len, sy - len * 0.36);
    const a = Math.sin(p * Math.PI);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 2.2 * U;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - len, sy - len * 0.36); ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    this.glow('white', sx, sy, 16 * U, a);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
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
    g.addColorStop(0, '#fffdf2'); g.addColorStop(0.7, '#fbefc8'); g.addColorStop(1, '#ecd9a4');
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
    if (t < T.text[0] - 0.2 || t > T.text[1] + 1) return;
    const { ctx, W, H, U } = this;
    const text = 'Once upon a Christmas night';
    const fam = '"Great Vibes", cursive';
    const fs = this.fitFont(text, fam, W * 0.86, 52 * U);
    ctx.font = `${fs}px ${fam}`;
    const tw = ctx.measureText(text).width;
    const reveal = easeInOut(seg(t, T.text[0], T.text[0] + 2.4));
    const out = seg(t, T.text[1], T.text[1] + 1);
    const y = H * (this.portrait ? 0.2 : 0.18) - out * 24 * U;
    const x0 = W / 2 - tw / 2;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.3 * reveal * (1 - out);
    ctx.drawImage(this.sprites.gold, W / 2 - tw * 0.65, y - fs, tw * 1.3, fs * 2);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0 - 10 * U, y - fs, (tw + 20 * U) * reveal, fs * 1.8);
    ctx.clip();
    ctx.globalAlpha = 1 - out;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = goldGradient(ctx, x0, tw, (this.clock * 0.35) % 1.6 - 0.3);
    ctx.fillText(text, W / 2, y);
    ctx.restore();
    if (reveal > 0 && reveal < 1) {
      const px = x0 + tw * reveal;
      ctx.globalCompositeOperation = 'lighter';
      this.glow('white', px, y, 26 * U, 0.9);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      this.emit(px, y + (Math.random() - 0.5) * fs * 0.6, 3, 8 * U);
    }
  }

  teamLength(k) { return (4 * 46 + 76) * k; }

  // サンタ1回目（月の前をシルエットで横切る）
  drawPass1(t, cam) {
    const { W, H, U } = this;
    const k = U * 0.66;
    const teamLen = this.teamLength(k);
    const m0 = this.moon0, R0 = this.moonR;
    const camLift = cam * H * 0.18;
    const headAt = (tt) => lerp(W + 30 * U, -teamLen - 60 * U, seg(tt, T.pass1[0], T.pass1[1]));
    const pathY = (x) => m0.y - R0 * 0.12 - (m0.x - x) * 0.2 + Math.sin(x / W * Math.PI * 2) * 6 * U - camLift;
    // 金色の光のリボン
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'lighter';
    for (let tau = 0; tau < 1.5; tau += 0.04) {
      const sx = headAt(t - tau) + teamLen;
      const a = Math.pow(1 - tau / 1.5, 1.6);
      const y = pathY(sx) + 10 * k + Math.sin((t - tau) * 9) * 3 * U;
      this.glow('gold', sx + 26 * k, y, (16 + 8 * Math.sin(tau * 30)) * U * (1 - tau / 2), a * 0.7);
      if (((tau * 25) | 0) % 3 === 0) this.glow('white', sx + 26 * k, y, 6 * U, a);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    this.drawTeam(t, headAt(t), pathY, -1, k, true);
  }

  drawTeam(t, headX, pathY, dir, k, sil) {
    const { ctx } = this;
    const N = 5, gap = 46 * k;
    const slope = (x) => (pathY(x + 2) - pathY(x - 2)) / 4;
    const pts = [];
    for (let i = 0; i < N; i++) {
      const x = headX - dir * i * gap;
      pts.push({ x, y: pathY(x) + Math.sin(t * 7 - i * 0.9) * 2.2 * k, a: Math.atan(slope(x)) });
    }
    const xs = headX - dir * ((N - 1) * gap + 76 * k);
    const ys = pathY(xs) + Math.sin(t * 7 - N * 0.9) * 1.6 * k;
    const as = Math.atan(slope(xs));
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
    place(xs, ys, as); this.drawSleigh(t, sil); ctx.restore();
    for (let i = N - 1; i >= 0; i--) {
      place(pts[i].x, pts[i].y, pts[i].a);
      this.drawReindeer(t * 9 - i * 1.1, sil, i === 0);
      ctx.restore();
    }
    this.drawNose(pts[0].x + dir * 31 * k, pts[0].y - 15 * k, k, t);
    this.emit(xs - dir * 30 * k, ys + 10 * k, 2, 10 * k);
  }

  drawNose(nx, ny, k, t) {
    const { ctx } = this;
    ctx.globalCompositeOperation = 'lighter';
    const ns = (18 + Math.sin(t * 6) * 4) * k;
    ctx.drawImage(this.sprites.red, nx - ns, ny - ns, ns * 2, ns * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#ff3b3b';
    ctx.beginPath(); ctx.arc(nx, ny, 2.4 * k, 0, TAU); ctx.fill();
  }

  // サンタ2回目（ツリーのまわりを一周）
  orbitItems(t) {
    const base = this.U * 0.85 * (this.portrait ? 1 : 1.1);
    const dg = 0.085, sd = 5 * dg + 0.06;
    const items = [];
    const mk = (d, kind, i) => {
      const p = this.pathAt(t - d);
      const p0 = this.pathAt(t - d - 0.02), p1 = this.pathAt(t - d + 0.02);
      const vx = p1.x - p0.x, vy = p1.y - p0.y;
      const sp = Math.hypot(vx, vy) + 1e-6;
      const sx = clamp(vx / (sp * 0.35), -1, 1) || 1;
      const a = clamp(Math.atan2(vy, Math.abs(vx)), -0.6, 0.6);
      const k = base * (0.5 + 0.85 * p.z);
      items.push({ ...p, kind, i, sx, a, k, bob: Math.sin(t * 7 - i * 0.9) * 2.2 * k });
    };
    for (let i = 0; i < 5; i++) mk(i * dg, 'deer', i);
    mk(sd, 'sleigh', 5);
    return { items, sd };
  }

  drawOrbit(t, layer) {
    if (this.mode !== 'intro' || t < T.orbit || t > T.orbit + 6) return;
    const { ctx, U } = this;
    const front = layer === 'front';
    const { items, sd } = this.orbitItems(t);
    // 光のリボン
    ctx.globalCompositeOperation = 'lighter';
    for (let tau = 0; tau < 1.6; tau += 0.035) {
      const p = this.pathAt(t - sd - tau);
      if ((p.z >= 0.5) !== front) continue;
      const kk = 0.5 + 0.85 * p.z;
      const a = Math.pow(1 - tau / 1.6, 1.5);
      this.glow('gold', p.x, p.y + 10 * U * kk, (18 + 8 * Math.sin(tau * 40)) * U * kk, a * 0.75);
      if (((tau * 28) | 0) % 3 === 0) this.glow('white', p.x, p.y + 10 * U * kk, 7 * U * kk, a);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    // 手綱
    ctx.strokeStyle = '#c8a24a';
    for (let j = 5; j > 0; j--) {
      const A = items[j], B = items[j - 1];
      if ((A.z >= 0.5) !== front || (B.z >= 0.5) !== front) continue;
      ctx.lineWidth = Math.max(1, 1.3 * A.k);
      const ax = A.x + (A.kind === 'sleigh' ? 19 : 14) * A.k * A.sx, ay = A.y + A.bob - (A.kind === 'sleigh' ? 26 : 5) * A.k;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(B.x + 14 * B.k * B.sx, B.y + B.bob - 5 * B.k); ctx.stroke();
    }
    for (let j = 5; j >= 0; j--) {
      const it = items[j];
      if ((it.z >= 0.5) !== front) continue;
      ctx.save();
      ctx.translate(it.x, it.y + it.bob);
      ctx.rotate(Math.sign(it.sx) * it.a);
      ctx.scale(it.sx * it.k, it.k);
      if (it.kind === 'sleigh') this.drawSleigh(t, false);
      else this.drawReindeer(t * 9 - it.i * 1.1, false, it.i === 0);
      ctx.restore();
      if (it.kind === 'deer' && it.i === 0) {
        const c = Math.cos(Math.sign(it.sx) * it.a), s = Math.sin(Math.sign(it.sx) * it.a);
        const lx = 31 * it.sx * it.k, ly = -15 * it.k;
        this.drawNose(it.x + lx * c - ly * s, it.y + it.bob + lx * s + ly * c, it.k, t);
      }
      if (it.kind === 'sleigh') this.emit(it.x - 30 * it.k * Math.sign(it.sx), it.y + 10 * it.k, 2, 12 * it.k);
    }
    // Ho Ho Ho!
    if (front) {
      const sl = items[5];
      const p = seg(t, T.orbit + 2.4, T.orbit + 2.8), o = seg(t, T.orbit + 3.4, T.orbit + 3.8);
      if (p > 0 && o < 1) {
        const fs = 34 * U;
        ctx.save();
        ctx.translate(clamp(sl.x, this.W * 0.22, this.W * 0.78), sl.y - 70 * sl.k);
        const sc = easeOutBack(p) * (1 - o * 0.3);
        ctx.scale(sc, sc);
        ctx.rotate(-0.08);
        ctx.font = `${fs}px "Great Vibes", cursive`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = 1 - o;
        ctx.lineWidth = 5 * U;
        ctx.strokeStyle = 'rgba(120,10,30,0.6)';
        ctx.strokeText('Ho Ho Ho!', 0, 0);
        ctx.fillStyle = '#fff3c4';
        ctx.fillText('Ho Ho Ho!', 0, 0);
        ctx.restore();
      }
    }
  }

  drawReindeer(ph, sil, rudolph) {
    const { ctx } = this;
    const C = sil
      ? { body: '#0b1233', belly: '#0b1233', leg: '#0b1233', ant: '#0b1233', dark: '#0b1233' }
      : { body: '#8a5a2e', belly: '#d2a571', leg: '#5c3a1b', ant: '#e3cc92', dark: '#2b1a0c' };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const leg = (x, y, a1, a2) => {
      const kx = x + Math.sin(a1) * 9, ky = y + Math.cos(a1) * 9;
      const fx = kx + Math.sin(a1 + a2) * 8, fy = ky + Math.cos(a1 + a2) * 8;
      ctx.strokeStyle = C.leg;
      ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
      ctx.fillStyle = C.dark;
      ctx.beginPath(); ctx.arc(fx, fy, 1.8, 0, TAU); ctx.fill();
    };
    const s = Math.sin(ph);
    leg(10, 3, 1.1 + s * 0.5, -1.5 - s * 0.4);
    leg(-12, 3, -1.0 - s * 0.5, 1.2 + s * 0.3);
    ctx.fillStyle = sil ? C.body : '#f4ead8';
    ctx.beginPath(); ctx.ellipse(-18, -4, 4, 2.6, -0.5, 0, TAU); ctx.fill();
    ctx.fillStyle = C.body;
    ctx.beginPath(); ctx.ellipse(0, 0, 17, 8.5, -0.05, 0, TAU); ctx.fill();
    if (!sil) {
      ctx.fillStyle = C.belly;
      ctx.beginPath(); ctx.ellipse(1, 4, 13, 4, 0, 0, Math.PI); ctx.fill();
    }
    ctx.fillStyle = C.body;
    ctx.beginPath();
    ctx.moveTo(8, -6); ctx.quadraticCurveTo(15, -10, 18, -19); ctx.lineTo(25, -17);
    ctx.quadraticCurveTo(22, -7, 14, 4); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(24, -18, 7.5, 4.6, 0.32, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(29.5, -15.5, 3.2, 2.6, 0.3, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(19, -22, 3.5, 1.6, -0.7, 0, TAU); ctx.fill();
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
    leg(13, 4, 0.8 + s * 0.6, -1.7 - s * 0.3);
    leg(-9, 4, -0.7 - s * 0.6, 1.4 + s * 0.4);
  }

  drawSleigh(t, sil) {
    const { ctx } = this;
    const S = sil ? '#0b1233' : null;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.fillStyle = S || '#7a4a24';
    ctx.beginPath(); ctx.ellipse(-24, -22, 13, 15, -0.25, 0, TAU); ctx.fill();
    if (!sil) {
      ctx.fillStyle = '#2e9c5e'; ctx.fillRect(-32, -42, 9, 9);
      ctx.fillStyle = '#e8344e'; ctx.fillRect(-23, -40, 8, 8);
      ctx.fillStyle = '#ffd34d'; ctx.fillRect(-28.5, -42, 2, 9);
      ctx.fillStyle = '#5a3418';
      ctx.beginPath(); ctx.ellipse(-24, -33, 9, 3, -0.2, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = S || '#c8102e';
    ctx.beginPath(); ctx.ellipse(2, -24, 12, 13, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = S || '#c8102e';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(6, -28); ctx.lineTo(17, -26); ctx.stroke();
    ctx.fillStyle = S || '#2a2a2a';
    ctx.beginPath(); ctx.arc(19, -26, 3, 0, TAU); ctx.fill();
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
    ctx.fillStyle = S || '#f3c9a4';
    ctx.beginPath(); ctx.arc(6, -41, 6.5, 0, TAU); ctx.fill();
    ctx.fillStyle = S || '#ffffff';
    ctx.beginPath(); ctx.moveTo(0, -41); ctx.quadraticCurveTo(4, -28, 13, -38); ctx.quadraticCurveTo(10, -36, 6, -38); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(6, -34, 7, 5.5, 0, 0, TAU); ctx.fill();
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
    ctx.fillStyle = S || '#b3122b';
    ctx.beginPath();
    ctx.moveTo(-42, -28); ctx.quadraticCurveTo(-44, 0, -26, 6); ctx.lineTo(24, 6);
    ctx.quadraticCurveTo(36, 4, 38, -10); ctx.lineTo(30, -12); ctx.quadraticCurveTo(10, -10, -12, -12);
    ctx.quadraticCurveTo(-24, -14, -30, -28); ctx.closePath(); ctx.fill();
    if (!sil) {
      ctx.strokeStyle = '#f2c14e';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-36, -4); ctx.quadraticCurveTo(0, -2, 30, -6); ctx.stroke();
    }
    ctx.strokeStyle = S || '#f2c14e';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-34, 6); ctx.lineTo(-30, 14); ctx.moveTo(18, 6); ctx.lineTo(16, 14);
    ctx.moveTo(-42, 14); ctx.lineTo(34, 14); ctx.quadraticCurveTo(46, 14, 46, 4); ctx.quadraticCurveTo(46, -2, 40, 0);
    ctx.stroke();
  }

  drawFireworks(t) {
    const { ctx, W, H, U } = this;
    const BR = Math.min(W, H) * 0.8;
    for (const f of this.fireworks) {
      const tr = t - (f.t - 0.75);
      if (tr < 0 || t - f.t > f.life) continue;
      if (t < f.t) {
        const p = easeOut(tr / 0.75);
        const y = lerp(H * 0.95, f.y, p);
        ctx.globalCompositeOperation = 'lighter';
        this.glow('gold', f.x, y, 12 * U, 0.95);
        for (let i = 1; i < 7; i++) this.glow('warm', f.x + Math.sin(tr * 30 + i) * U, y + i * 8 * U, 6 * U, 0.5 * (1 - i / 7));
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        continue;
      }
      const tau = t - f.t;
      if (tau < 0.18) {
        ctx.globalCompositeOperation = 'lighter';
        this.glow('white', f.x, f.y, 180 * U, 1 - tau / 0.18);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
      const willow = f.shape === 'willow';
      const br = f.shape === 'heart' || f.shape === 'star' ? BR * 0.85 : BR;
      this.burst(f.parts, f.x, f.y, tau, br, f.life, (willow ? 75 : 40) * U, (willow ? 10 : 13) * U, willow ? 1.8 : 2.6);
      if (willow) this.burst(f.parts, f.x, f.y, Math.max(0, tau - 0.12), br, f.life, 75 * U, 6 * U, 1.8);
    }
  }

  // 動かない部分を画像として一度だけ描いておく（軽量化）
  buildLayers() {
    const { W, H } = this;
    const mx = W * 0.08, my = H * 0.08;
    this.layerMargin = { mx, my };
    const make = (fn) => {
      const c = document.createElement('canvas');
      c.width = Math.round((W + mx * 2) * this.dpr);
      c.height = Math.round((H + my * 2) * this.dpr);
      const g = c.getContext('2d');
      g.setTransform(this.dpr, 0, 0, this.dpr, mx * this.dpr, my * this.dpr);
      const saved = this.ctx;
      this.ctx = g;
      try { fn(); } finally { this.ctx = saved; }
      return c;
    };
    this.layers = {
      village: make(() => this.drawVillageBase()),
      tree: make(() => this.drawTreeBody()),
      front: make(() => this.drawForeground()),
    };
    // ビネット
    const v = document.createElement('canvas');
    v.width = 160; v.height = Math.round(160 * H / W);
    const vg = v.getContext('2d');
    const gr = vg.createRadialGradient(v.width / 2, v.height / 2, Math.min(v.width, v.height) * 0.35, v.width / 2, v.height / 2, Math.max(v.width, v.height) * 0.8);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(0,0,10,0.55)');
    vg.fillStyle = gr;
    vg.fillRect(0, 0, v.width, v.height);
    this.vignette = v;
  }

  blit(name, off) {
    const { mx, my } = this.layerMargin;
    this.ctx.drawImage(this.layers[name], -mx, off - my, this.W + mx * 2, this.H + my * 2);
  }

  drawVillageBase() {
    const { ctx, W, H, U } = this;
    const gy = this.gy;
    const mh = (x) => gy - H * 0.05 + Math.sin(x / W * 2.3 + 2) * H * 0.018;
    let g = ctx.createLinearGradient(0, gy - H * 0.08, 0, gy);
    g.addColorStop(0, '#7d8fc8'); g.addColorStop(1, '#5a6aa6');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-W * 0.1, H * 1.2);
    for (let x = -W * 0.1; x <= W * 1.1 + 8; x += 8) ctx.lineTo(x, mh(x));
    ctx.lineTo(W * 1.1, H * 1.2); ctx.closePath(); ctx.fill();
    for (const h of this.housesBack) this.drawHouseStatic(h, gy - 16 * U);
    g = ctx.createLinearGradient(0, gy - 8 * U, 0, H);
    g.addColorStop(0, '#dfe8fb'); g.addColorStop(1, '#a9b9e2');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-W * 0.1, H * 1.2);
    for (let x = -W * 0.1; x <= W * 1.1 + 8; x += 8) ctx.lineTo(x, gy - 4 * U + Math.sin(x / W * 5 + 1) * 3 * U);
    ctx.lineTo(W * 1.1, H * 1.2); ctx.closePath(); ctx.fill();
    for (const h of this.housesFront) this.drawHouseStatic(h, gy);
  }

  drawForeground() {
    const { ctx, W, H, U } = this;
    const gy = this.gy;
    const g = ctx.createLinearGradient(0, gy + H * 0.05, 0, H);
    g.addColorStop(0, '#f6f9ff'); g.addColorStop(1, '#c9d7f3');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-W * 0.1, H * 1.2);
    const fy = (x) => gy + H * 0.075 + Math.sin(x / W * 4 + 0.5) * 7 * U + Math.pow((x - W / 2) / (W / 2), 2) * -10 * U;
    for (let x = -W * 0.1; x <= W * 1.1 + 8; x += 8) ctx.lineTo(x, fy(x));
    ctx.lineTo(W * 1.1, H * 1.2); ctx.closePath(); ctx.fill();
    for (const p of this.fgPines()) this.drawPineBody(p.x, p.by, p.h);
  }

  fgPines() {
    const { W, H, U } = this;
    return [
      { x: -W * 0.01, by: H + 6 * U, h: Math.min(H * 0.27, W * 0.4), seed: 1 },
      { x: W * 1.01, by: H + 6 * U, h: Math.min(H * 0.32, W * 0.46), seed: 2 },
    ];
  }

  drawVillage(t, off) {
    const { ctx, W, H, U } = this;
    const gy = this.gy;
    // 遠い丘（少しゆっくり動く）
    ctx.save();
    ctx.translate(0, off * 0.75);
    const fh = (x) => gy - H * 0.15 + Math.sin(x / W * 3.1 + 1) * H * 0.025 + Math.sin(x / W * 7.3) * H * 0.01;
    const g = ctx.createLinearGradient(0, gy - H * 0.2, 0, gy);
    g.addColorStop(0, '#3b4c88'); g.addColorStop(1, '#1f2a5a');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-W * 0.1, H * 1.2);
    for (let x = -W * 0.1; x <= W * 1.1 + 8; x += 12) ctx.lineTo(x, fh(x));
    ctx.lineTo(W * 1.1, H * 1.2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#18224a';
    ctx.beginPath();
    for (const p of this.farPines) {
      const y = fh(p.x) + 3 * U;
      ctx.moveTo(p.x, y - p.h); ctx.lineTo(p.x - p.h * 0.32, y); ctx.lineTo(p.x + p.h * 0.32, y); ctx.closePath();
    }
    ctx.fill();
    ctx.fillStyle = 'rgba(220,232,255,0.55)';
    ctx.beginPath();
    for (const p of this.farPines) {
      const y = fh(p.x) + 3 * U;
      ctx.moveTo(p.x, y - p.h); ctx.lineTo(p.x - p.h * 0.12, y - p.h * 0.62); ctx.lineTo(p.x + p.h * 0.12, y - p.h * 0.62); ctx.closePath();
    }
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(0, off);
    this.drawSearch(t);
    this.drawLanterns(t);
    this.blit('village', 0);
    for (const h of this.housesFront) this.drawHouseDyn(h, t, gy);

    const lit = this.mode === 'intro' ? seg(t, T.spark[0], T.star + 0.6) : 1;
    if (lit > 0) {
      ctx.globalCompositeOperation = 'lighter';
      this.glow('warm', this.cx, gy - this.Th * 0.5, this.Th * 1.7, 0.35 * lit);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    if (off < 1) this.drawOrbit(t, 'back');
    const gs = this.mode === 'intro' ? easeOutBack(seg(t, T.grow[0], T.grow[1])) : 1;
    if (gs > 0.002) {
      ctx.save();
      ctx.translate(this.cx, gy);
      ctx.scale(gs, gs);
      ctx.translate(-this.cx, -gy);
      this.blit('tree', 0);
      this.drawTreeDyn(t);
      ctx.restore();
    }
    if (this.mode === 'intro') this.drawSwirl(t, gs);
    this.drawGifts(t, false);
    this.drawSnowman(t);

    ctx.fillStyle = '#ffffff';
    for (const s of this.glints) {
      const a = Math.max(0, Math.sin(this.clock * s.sp + s.ph));
      if (a < 0.7) continue;
      ctx.globalAlpha = (a - 0.7) / 0.3;
      ctx.fillRect(s.x - 1.5 * U, s.y, 3 * U, 0.8);
      ctx.fillRect(s.x - 0.4, s.y - 1.5 * U, 0.8, 3 * U);
    }
    ctx.globalAlpha = 1;
    this.blit('front', 0);
    if (this.mode !== 'intro' || t > T.roof + 0.4) {
      ctx.globalCompositeOperation = 'lighter';
      for (const p of this.fgPines()) {
        for (let i = 0; i < 16; i++) {
          const u = 0.1 + (i / 15) * 0.8;
          const yy = p.by - p.h + u * p.h;
          const xx = p.x + Math.sin(u * 22 + p.seed) * p.h * (0.04 + u * 0.3);
          this.glow(BULBS[(i + p.seed) % BULBS.length], xx, yy, p.h * 0.07, 0.55 + 0.45 * Math.sin(this.clock * 3 + i * 1.7 + p.seed));
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }

  drawPineBody(x, by, h) {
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
  }

  houseGeom(h, by) {
    const U = this.U, s = h.scale;
    const top = by - h.h;
    const ov = 6 * U * s;
    const cxh = h.x + h.w / 2;
    const roofY = (px) => top - h.roofH * (1 - Math.abs(px - cxh) / (h.w / 2 + ov));
    return { s, top, ov, cxh, peakY: top - h.roofH, roofY };
  }

  drawHouseStatic(h, by) {
    const { ctx, U } = this;
    const { s, top, ov, cxh, peakY, roofY } = this.houseGeom(h, by);
    const { x, w } = h, hh = h.h;
    const chW = 10 * U * s;
    const chTop = roofY(h.chim) - 16 * U * s;
    ctx.fillStyle = h.back ? '#3c2230' : '#6b2f33';
    ctx.fillRect(h.chim - chW / 2, chTop, chW, roofY(h.chim) - chTop + 6 * U * s);
    const g = ctx.createLinearGradient(0, top, 0, by);
    g.addColorStop(0, h.back ? shade(h.col.a, -0.35) : h.col.a);
    g.addColorStop(1, h.back ? shade(h.col.b, -0.35) : h.col.b);
    ctx.fillStyle = g;
    ctx.fillRect(x, top, w, hh);
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(cxh, peakY + 2); ctx.lineTo(x + w, top); ctx.closePath(); ctx.fill();
    ctx.fillStyle = h.back ? '#1f1a2e' : '#2d2238';
    ctx.beginPath();
    ctx.moveTo(x - ov, top + 2 * s); ctx.lineTo(cxh, peakY - 2 * U * s); ctx.lineTo(x + w + ov, top + 2 * s);
    ctx.lineTo(x + w + ov - 4 * U * s, top + 2 * s); ctx.lineTo(cxh, peakY + 6 * U * s); ctx.lineTo(x - ov + 4 * U * s, top + 2 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = h.back ? '#c9d4ef' : '#f1f6ff';
    ctx.beginPath();
    const th = 6 * U * s;
    ctx.moveTo(x - ov - 2 * U * s, top + 2 * s);
    ctx.lineTo(cxh, peakY - th);
    ctx.lineTo(x + w + ov + 2 * U * s, top + 2 * s);
    for (let i = 10; i >= 0; i--) {
      const px = x - ov + ((w + 2 * ov) * i) / 10;
      ctx.lineTo(px, roofY(px) + th * 0.35 + (i % 2 === 0 ? 3.5 * U * s : 0));
    }
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(h.chim, chTop, chW * 0.75, 3 * U * s, 0, 0, TAU); ctx.fill();
    for (const wi of h.windows) {
      const wy = by + wi.y;
      ctx.fillStyle = h.back ? '#141a3a' : '#1b2350';
      if (wi.round) { ctx.beginPath(); ctx.arc(wi.x + wi.w / 2, wy + wi.h / 2, wi.w / 2, 0, TAU); ctx.fill(); }
      else ctx.fillRect(wi.x, wy, wi.w, wi.h);
      if (h.back) this.litWindow(h, wi, wy, 1);
      if (!wi.round) {
        this.windowFrame(h, wi, wy);
        ctx.fillStyle = h.back ? '#c9d4ef' : '#eef4ff';
        ctx.fillRect(wi.x - 1.5 * U * s, wy + wi.h, wi.w + 3 * U * s, 2.5 * U * s);
      }
    }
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
  }

  windowFrame(h, wi, wy) {
    const { ctx, U } = this;
    ctx.strokeStyle = h.back ? '#1a1428' : '#2b2238';
    ctx.lineWidth = 1.4 * U * h.scale;
    ctx.strokeRect(wi.x, wy, wi.w, wi.h);
    ctx.beginPath();
    ctx.moveTo(wi.x + wi.w / 2, wy); ctx.lineTo(wi.x + wi.w / 2, wy + wi.h);
    ctx.moveTo(wi.x, wy + wi.h / 2); ctx.lineTo(wi.x + wi.w, wy + wi.h / 2);
    ctx.stroke();
  }

  litWindow(h, wi, wy, lit, pop = 1) {
    const { ctx } = this;
    const wg = ctx.createLinearGradient(0, wy, 0, wy + wi.h);
    wg.addColorStop(0, '#ffe7a3'); wg.addColorStop(1, '#ff9b3d');
    ctx.globalAlpha = lit * (h.back ? 0.75 : 1);
    ctx.fillStyle = wg;
    if (wi.round) { ctx.beginPath(); ctx.arc(wi.x + wi.w / 2, wy + wi.h / 2, wi.w / 2, 0, TAU); ctx.fill(); }
    else ctx.fillRect(wi.x, wy, wi.w, wi.h);
    ctx.globalCompositeOperation = 'lighter';
    this.glow('warm', wi.x + wi.w / 2, wy + wi.h / 2, wi.w * 4 * pop, lit * 0.55);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  drawHouseDyn(h, t, by) {
    const { ctx, U } = this;
    const { s, ov, roofY } = this.houseGeom(h, by);
    const intro = this.mode === 'intro';
    const chTop = roofY(h.chim) - 16 * U * s;
    for (let k = 0; k < 5; k++) {
      const tau = (this.clock * 0.6 + k / 5 + h.seed) % 1;
      ctx.fillStyle = `rgba(210,220,245,${0.22 * (1 - tau)})`;
      ctx.beginPath();
      ctx.arc(h.chim + Math.sin(tau * 5 + h.seed) * 6 * U + tau * 10 * U, chTop - tau * 40 * U, (3 + tau * 8) * U, 0, TAU);
      ctx.fill();
    }
    for (const wi of h.windows) {
      const lit = intro ? seg(t, wi.on, wi.on + 0.35) : 1;
      if (lit <= 0) continue;
      const wy = by + wi.y;
      const pop = intro ? 1 + 1.5 * (1 - seg(t, wi.on, wi.on + 0.6)) : 1;
      this.litWindow(h, wi, wy, lit, pop);
      if (!wi.round) this.windowFrame(h, wi, wy);
    }
    if (!intro || t > h.lightsOn) {
      const n = 12;
      const chase = intro ? seg(t, h.lightsOn, h.lightsOn + 0.6) : 1;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i <= n; i++) {
        if (i / n > chase) break;
        const px = h.x - ov + ((h.w + 2 * ov) * i) / n;
        const py = roofY(px) + 5 * U + Math.sin((i / n) * Math.PI * 6) * 1.5 * U;
        const col = BULBS[(i + Math.floor(this.clock * 3)) % BULBS.length];
        this.glow(col, px, py, 13 * U, 0.6 + 0.4 * Math.sin(this.clock * 5 + i));
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  drawTreeBody() {
    const { ctx } = this;
    const Th = this.Th, cx = this.cx, gy = this.gy;
    const top = gy - Th;
    ctx.fillStyle = '#4b2e1c';
    ctx.fillRect(cx - Th * 0.045, gy - Th * 0.12, Th * 0.09, Th * 0.12);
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
      const ga = yt + (yb - yt) * 0.35, gb = yb - (yb - yt) * 0.12;
      ctx.fillStyle = '#f2c14e';
      for (let i = 0; i <= 14; i++) {
        const u = i / 14;
        const gx = lerp(cx - this.treeHalfW(ga) * 0.9, cx + this.treeHalfW(gb) * 0.9, u);
        const gyy = lerp(ga, gb, u) + Math.sin(u * Math.PI) * Th * 0.03;
        ctx.beginPath(); ctx.arc(gx, gyy, Th * 0.006, 0, TAU); ctx.fill();
      }
    }
    for (const o of this.ornaments) {
      const g = ctx.createRadialGradient(o.x - o.r * 0.35, o.y - o.r * 0.35, o.r * 0.1, o.x, o.y, o.r);
      g.addColorStop(0, o.c[0]); g.addColorStop(1, o.c[1]);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.arc(o.x - o.r * 0.35, o.y - o.r * 0.35, o.r * 0.22, 0, TAU); ctx.fill();
    }
  }

  drawTreeDyn(t) {
    const { ctx, U } = this;
    const Th = this.Th, cx = this.cx;
    const top = this.gy - Th;
    const intro = this.mode === 'intro';
    ctx.globalCompositeOperation = 'lighter';
    for (const L of this.treeLights) {
      if (intro && t < L.on) continue;
      const pop = intro ? 1 + 1.4 * (1 - easeOut(seg(t, L.on, L.on + 0.45))) : 1;
      const depth = 0.45 + 0.55 * (L.front * 0.5 + 0.5);
      const tw = 0.65 + 0.35 * Math.sin(this.clock * 3.2 + L.ph);
      this.glow(L.col, L.x, L.y, Th * 0.075 * (0.7 + 0.3 * depth) * pop, depth * tw);
    }
    if (intro && t > T.spark[0] && t < T.spark[1]) {
      const p = seg(t, T.spark[0], T.spark[1]);
      for (let k = 0; k < 10; k++) {
        const s = this.spiral(0.92 - 0.86 * clamp(p - k * 0.012));
        const a = (1 - k / 10) * (0.5 + 0.5 * (s.front * 0.5 + 0.5));
        this.glow(k === 0 ? 'white' : 'gold', s.x, s.y, Th * (k === 0 ? 0.16 : 0.09) * (1 - k / 14), a);
      }
      const s0 = this.spiral(0.92 - 0.86 * p);
      this.emit(s0.x, s0.y, 2, 6 * U);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    for (const L of this.treeLights) {
      if ((intro && t < L.on) || L.front < -0.2) continue;
      ctx.fillStyle = BULB_CORE[L.col];
      ctx.fillRect(L.x - Th * 0.005, L.y - Th * 0.005, Th * 0.01, Th * 0.01);
    }
    const sp = intro ? seg(t, T.star, T.star + 0.8) : 1;
    if (sp <= 0) return;
    const R = Th * 0.07 * easeOutBack(sp);
    const sx = cx, sy = top - R * 0.15;
    const boost = intro ? 1 + 2.2 * Math.exp(-2.5 * Math.max(0, t - T.star)) : 1;
    ctx.globalCompositeOperation = 'lighter';
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(this.clock * 0.25);
    for (let i = 0; i < 12; i++) {
      ctx.rotate(TAU / 12);
      const rl = R * (i % 2 ? 3.2 : 4.6) * (0.85 + 0.15 * Math.sin(this.clock * 3 + i)) * boost;
      const rg = ctx.createLinearGradient(0, 0, rl, 0);
      rg.addColorStop(0, 'rgba(255,230,150,0.55)'); rg.addColorStop(1, 'rgba(255,230,150,0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.moveTo(0, -R * 0.12); ctx.lineTo(rl, 0); ctx.lineTo(0, R * 0.12); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    this.glow('gold', sx, sy, R * (6 + Math.sin(this.clock * 4) * 0.6) * Math.sqrt(boost), 1);
    ctx.globalAlpha = 1;
    if (intro && t > T.star && t < T.star + 1.6) {
      const p = seg(t - T.star, 0, 1.0);
      ctx.strokeStyle = `rgba(255,220,140,${(1 - p) * 0.8})`;
      ctx.lineWidth = 8 * U * (1 - p) + 1;
      ctx.beginPath(); ctx.arc(sx, sy, easeOut(p) * this.W * 0.7, 0, TAU); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    if (intro) this.burst(this.starParts, sx, sy, t - T.star, Math.min(this.W, this.H) * 0.55, 1.9, 50 * U, 12 * U, 2.4);
    const g = ctx.createLinearGradient(sx, sy - R, sx, sy + R);
    g.addColorStop(0, '#fff6c8'); g.addColorStop(0.5, '#ffd24a'); g.addColorStop(1, '#d99a1b');
    ctx.fillStyle = g;
    starPath(ctx, sx, sy, R, R * 0.45, 5);
    ctx.fill();
    ctx.strokeStyle = '#fff3c0';
    ctx.lineWidth = 1 * U;
    ctx.stroke();
  }

  drawSnowman(t) {
    const { ctx, U, W } = this;
    const intro = this.mode === 'intro';
    const pop = intro ? easeOutBack(seg(t, 13.4, 14.2)) : 1;
    if (pop <= 0) return;
    let sx = this.cx + this.Th * 0.4 + 20 * U;
    sx = Math.min(sx, W - 64 * U);
    const sy = this.gy + 16 * U;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(pop, pop);
    const hop = intro && t > T.open ? Math.abs(Math.sin((t - T.open) * 7)) * 6 * U * Math.exp(-0.6 * (t - T.open)) : 0;
    ctx.translate(0, -hop);
    const bob = Math.sin(this.clock * 2) * 1 * U;
    ctx.fillStyle = 'rgba(40,60,120,0.25)';
    ctx.beginPath(); ctx.ellipse(0, hop, 30 * U, 6 * U, 0, 0, TAU); ctx.fill();
    const ball = (y, r) => {
      const g = ctx.createRadialGradient(-r * 0.35, y - r * 0.35, r * 0.1, 0, y, r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#c4d2f0');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, y, r, 0, TAU); ctx.fill();
    };
    ball(-22 * U, 24 * U);
    ball(-58 * U + bob * 0.5, 17 * U);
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
    ctx.fillStyle = '#d6233c';
    ctx.beginPath(); ctx.ellipse(0, -74 * U + bob, 14 * U, 4.5 * U, 0, 0, TAU); ctx.fill();
    ctx.save();
    ctx.translate(6 * U, -72 * U + bob);
    ctx.rotate(0.25 + Math.sin(this.clock * 5) * 0.12);
    ctx.fillRect(0, 0, 6 * U, 18 * U);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 6 * U, 6 * U, 2 * U);
    ctx.restore();
    ctx.fillStyle = '#1a1a22';
    ctx.beginPath(); ctx.arc(-4.5 * U, -89 * U + bob, 1.6 * U, 0, TAU); ctx.arc(4.5 * U, -89 * U + bob, 1.6 * U, 0, TAU); ctx.fill();
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * (0.2 + i * 0.15);
      ctx.beginPath(); ctx.arc(Math.cos(a) * 6 * U, -86 * U + bob + Math.sin(a) * 5 * U, 0.9 * U, 0, TAU); ctx.fill();
    }
    ctx.beginPath(); ctx.arc(0, -46 * U, 1.8 * U, 0, TAU); ctx.arc(0, -30 * U, 2 * U, 0, TAU); ctx.arc(0, -18 * U, 2 * U, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f08a24';
    ctx.beginPath(); ctx.moveTo(0, -87 * U + bob); ctx.lineTo(13 * U, -85 * U + bob); ctx.lineTo(0, -84 * U + bob); ctx.closePath(); ctx.fill();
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
    const intro = this.mode === 'intro';
    if (gf.ts === null || !intro) return { x: gf.tx, y: gf.ty, rot: 0, show: !intro || t > 13.2 };
    if (t < gf.ts) return { show: false };
    if (!gf.launch) {
      const p = this.pathAt(gf.ts - (5 * 0.085 + 0.06));
      gf.launch = { x: p.x, y: Math.min(p.y + 10 * this.U, gf.ty - 30 * this.U) };
    }
    const g = 400 * this.U;
    const x0 = gf.launch.x, y0 = gf.launch.y;
    const Tf = Math.sqrt((2 * Math.max(10, gf.ty - y0)) / g);
    const tau = t - gf.ts;
    if (tau < Tf) return { x: lerp(x0, gf.tx, tau / Tf), y: y0 + 0.5 * g * tau * tau, rot: gf.spin * tau, show: true, falling: true };
    const b = (tau - Tf) / 0.4;
    const bh = b < 1 ? 4 * b * (1 - b) * 14 * this.U : 0;
    return { x: gf.tx, y: gf.ty - bh, rot: gf.spin * Tf * (1 - easeOut(clamp(b))), show: true };
  }

  drawGifts(t, fallingOnly) {
    const { ctx } = this;
    for (const gf of this.gifts) {
      const s = this.giftState(gf, t);
      if (!s.show || fallingOnly !== !!s.falling) continue;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      drawBox(ctx, gf.w, gf.h, gf.c[0], gf.c[1]);
      ctx.restore();
      if (s.falling) {
        ctx.globalCompositeOperation = 'lighter';
        this.glow('gold', s.x, s.y - gf.h / 2, gf.w * 1.6, 0.35);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
    }
  }

  // 巨大プレゼント
  drawBigGift(t) {
    if (this.mode !== 'intro' || t < T.big[0]) return;
    const { ctx, U, H } = this;
    const B = this.big;
    const land = T.big[1];
    let y = B.yb;
    if (t < land) y = B.yb - (1 - Math.pow(seg(t, T.big[0], land), 2)) * H * 1.1;
    const tl = t - land;
    let sqx = 1, sqy = 1, rot = 0;
    if (tl > 0) {
      const sq = Math.exp(-6 * tl) * Math.sin(tl * 18) * 0.2;
      sqx = 1 + sq * 0.8; sqy = 1 - sq;
    }
    for (const [a, b] of [[T.shake[0], T.shake[0] + 0.4], [T.shake[1] - 0.45, T.shake[1]]]) {
      if (t > a && t < b) rot = Math.sin((t - a) * 48) * 0.07 * Math.sin(seg(t, a, b) * Math.PI);
    }
    const hop = t > T.shake[0] && t < T.shake[1] ? Math.abs(Math.sin((t - T.shake[0]) * 9)) * 5 * U : 0;
    // 影
    const sh = t < land ? seg(t, T.big[0], land) : 1;
    ctx.fillStyle = `rgba(30,40,90,${0.3 * sh})`;
    ctx.beginPath(); ctx.ellipse(B.x, B.yb + 2 * U, B.w * 0.62 * sh, 8 * U * sh, 0, 0, TAU); ctx.fill();
    // 雪けむり
    if (tl > 0 && tl < 1.2) {
      ctx.globalCompositeOperation = 'lighter';
      for (const p of this.puffs) {
        const d = (1 - Math.exp(-3 * tl)) * p.sp * B.w * 0.9;
        this.glow('white', B.x + p.dir * (B.w * 0.4 + d), B.yb - p.up * d * 0.5 - 6 * U, p.s * (1 + tl * 1.5), 0.45 * (1 - tl / 1.2));
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    const open = t > T.open;
    const to = t - T.open;
    const boxTop = y - B.h * sqy - hop;
    // 開いたあとの光
    if (open) {
      const I = (to < 0.3 ? to / 0.3 : 1) * (0.32 + 0.68 * Math.exp(-1.2 * Math.max(0, to - 0.3)));
      ctx.globalCompositeOperation = 'lighter';
      ctx.save();
      ctx.translate(B.x, boxTop);
      ctx.rotate(Math.sin(this.clock * 0.7) * 0.04);
      const L = H * 0.85;
      ctx.globalAlpha = 0.6 * I;
      ctx.drawImage(this.beamImg, -L, -L, L * 2, L);
      ctx.restore();
      this.glow('gold', B.x, boxTop, B.w * 2.6, I);
      this.glow('white', B.x, boxTop, B.w * 1.1, I);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    // 箱
    ctx.save();
    ctx.translate(B.x, y);
    ctx.rotate(rot);
    ctx.scale(sqx, sqy);
    ctx.translate(0, -hop);
    const w = B.w, h = B.h * 0.78, lh = B.h * 0.24;
    let g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    g.addColorStop(0, '#e8344e'); g.addColorStop(0.5, '#c8102e'); g.addColorStop(1, '#8e0c22');
    ctx.fillStyle = g;
    ctx.fillRect(-w / 2, -h, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(-w * 0.35 + i * w * 0.18, -h * 0.35 - (i % 2) * h * 0.25, w * 0.025, 0, TAU); ctx.fill(); }
    g = ctx.createLinearGradient(-w * 0.07, 0, w * 0.07, 0);
    g.addColorStop(0, '#f6cf5a'); g.addColorStop(0.5, '#fff0b0'); g.addColorStop(1, '#c8952a');
    ctx.fillStyle = g;
    ctx.fillRect(-w * 0.07, -h, w * 0.14, h);
    // すき間の光
    if (t > T.shake[0] && !open) {
      const a = seg(t, T.shake[0], T.open);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255,230,150,${a})`;
      ctx.fillRect(-w / 2, -h - 2 * U, w, 3 * U);
      this.glow('gold', 0, -h, w * 1.2 * a, a * 0.8);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    // ふた
    let lidY = -h, lidR = 0, lidA = 1, lidX = 0;
    if (open) {
      const p = seg(to, 0, 1.1);
      lidY = -h - easeOut(p) * H * 0.3;
      lidX = -easeOut(p) * w * 0.55;
      lidR = -easeOut(p) * 1.0;
      lidA = 1 - seg(to, 0.25, 0.75);
    }
    if (lidA > 0) {
      ctx.save();
      ctx.globalAlpha = lidA;
      ctx.translate(lidX, lidY);
      ctx.rotate(lidR);
      g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
      g.addColorStop(0, '#f0485f'); g.addColorStop(0.5, '#d41a36'); g.addColorStop(1, '#9c0f26');
      ctx.fillStyle = g;
      ctx.fillRect(-w * 0.54, -lh, w * 1.08, lh);
      ctx.fillStyle = '#f6cf5a';
      ctx.fillRect(-w * 0.07, -lh, w * 0.14, lh);
      // リボン
      ctx.fillStyle = '#f6cf5a';
      ctx.beginPath(); ctx.ellipse(-w * 0.15, -lh - w * 0.06, w * 0.17, w * 0.085, -0.45, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(w * 0.15, -lh - w * 0.06, w * 0.17, w * 0.085, 0.45, 0, TAU); ctx.fill();
      ctx.fillStyle = '#c8952a';
      ctx.beginPath(); ctx.ellipse(-w * 0.15, -lh - w * 0.06, w * 0.08, w * 0.035, -0.45, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(w * 0.15, -lh - w * 0.06, w * 0.08, w * 0.035, 0.45, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffe28a';
      ctx.beginPath(); ctx.arc(0, -lh - w * 0.05, w * 0.05, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    if (open) this.burst(this.boxParts, B.x, boxTop, to, H * 0.8, 2.6, 0.55 * H, 15 * U, 1.6);
  }

  confettiPos(c, t, kind) {
    if (kind !== 'rain') {
      const tau = t - T.open - (kind === 'cannon' ? 0.05 : 0);
      if (tau < 0 || tau > 6) return null;
      const B = this.big, H = this.H;
      const sp = (1 - Math.exp(-1.8 * tau)) / 1.8;
      const vt = 0.14 * H, kd = 1.4;
      const fall = vt * tau - (vt / kd) * (1 - Math.exp(-kd * tau));
      const ox = kind === 'cannon' ? c.ox : B.x, oy = kind === 'cannon' ? c.oy : B.yb - B.h;
      const k = kind === 'cannon' ? 1.5 : 1.1;
      return { x: ox + c.vx * H * k * sp + Math.sin(tau * 3 + c.ph) * c.sway * clamp(tau), y: oy + c.vy * H * k * sp + fall, tau };
    }
    const tau = t - T.open - 0.4 - c.delay;
    if (tau < 0) return null;
    const y = -10 * this.U + tau * c.vy;
    if (y > this.H + 20) return null;
    return { x: c.x0 + Math.sin(tau * c.f + c.ph) * c.sway, y, tau };
  }

  drawConfetti(t) {
    if (this.mode !== 'intro' || t < T.open) return;
    const { ctx } = this;
    const paths = CONFETTI.map(() => new Path2D());
    const add = (c, p) => {
      const a = c.ph + p.tau * c.spin;
      const f = Math.cos(p.tau * c.flip + c.ph);
      const hw = (c.w / 2) * f, hh = c.h / 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const path = paths[c.ci];
      path.moveTo(p.x + -hw * ca - -hh * sa, p.y + -hw * sa + -hh * ca);
      path.lineTo(p.x + hw * ca - -hh * sa, p.y + hw * sa + -hh * ca);
      path.lineTo(p.x + hw * ca - hh * sa, p.y + hw * sa + hh * ca);
      path.lineTo(p.x + -hw * ca - hh * sa, p.y + -hw * sa + hh * ca);
      path.closePath();
    };
    for (const c of this.confBurst) { const p = this.confettiPos(c, t, 'box'); if (p) add(c, p); }
    for (const c of this.confCannon) { const p = this.confettiPos(c, t, 'cannon'); if (p) add(c, p); }
    for (const c of this.confRain) { const p = this.confettiPos(c, t, 'rain'); if (p) add(c, p); }
    CONFETTI.forEach((col, i) => { ctx.fillStyle = col; ctx.fill(paths[i]); });
  }

  drawTrail() {
    const { ctx } = this;
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.trail) {
      ctx.globalAlpha = clamp(p.life / p.max) * (0.6 + 0.4 * Math.sin(p.life * 30));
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
    const p = seg(t, T.title, T.title + 1.0);
    if (p <= 0) return;
    const { ctx, W, H, U } = this;
    const out = seg(t, T.end[0], T.end[0] + 0.8);
    const ty = H * (this.portrait ? 0.25 : 0.28);
    const B = this.big;
    const fam = '"Great Vibes", cursive';
    const text = 'Merry Christmas';
    const fs = this.fitFont(text, fam, W * 0.9, 98 * U);
    ctx.font = `${fs}px ${fam}`;
    const tw = ctx.measureText(text).width;
    const e = easeOutBack(p);
    const x = W / 2;
    const y = lerp(B.yb - B.h, ty, easeOut(p)) + Math.sin(this.clock * 1.2) * 3 * U * p;
    const sc = lerp(0.2, 1, e);
    const A = clamp(p * 2) * (1 - out);

    // 暗幕＋光線
    const D = Math.max(W, H);
    ctx.globalAlpha = 0.5 * A;
    ctx.drawImage(this.darkGlow, x - D * 0.6, ty - D * 0.6, D * 1.2, D * 1.2);
    ctx.globalCompositeOperation = 'lighter';
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.clock * 0.12);
    const RL = D * 0.75;
    ctx.globalAlpha = 0.16 * A;
    ctx.drawImage(this.rayImg, -RL, -RL, RL * 2, RL * 2);
    ctx.restore();
    ctx.globalAlpha = 0.45 * A;
    ctx.drawImage(this.sprites.gold, x - tw * 0.7 * sc, y - fs * sc, tw * 1.4 * sc, fs * 2 * sc);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.globalAlpha = A;
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3 * U;
    ctx.strokeStyle = 'rgba(90,50,0,0.45)';
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = goldGradient(ctx, -tw / 2, tw, ((t - T.title - 0.6) % 3) / 1.5 - 0.3);
    ctx.fillText(text, 0, 0);
    ctx.restore();

    // キラキラ
    if (p >= 1) {
      ctx.globalCompositeOperation = 'lighter';
      for (const s of this.titleSparks) {
        const a = Math.max(0, Math.sin(this.clock * 2.2 + s.ph)) * (1 - out);
        if (a < 0.05) continue;
        const sx = x + s.x * tw * 0.55, sy = ty + s.y * fs * 0.55;
        this.glow('white', sx, sy, 22 * U * s.s * a, a);
        ctx.fillStyle = `rgba(255,250,220,${a})`;
        sparkle(ctx, sx, sy, 9 * U * s.s * a);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    } else if (Math.random() < 0.9) {
      this.emit(x + (Math.random() - 0.5) * tw * sc, y + (Math.random() - 0.5) * fs * 0.5 * sc, 3, 4 * U);
    }

    if (t > T.title + 0.9 && t < T.title + 2.1) {
      const pr = seg(t, T.title + 0.9, T.title + 2.1);
      ctx.strokeStyle = `rgba(255,225,150,${(1 - pr) * 0.8})`;
      ctx.lineWidth = 6 * U * (1 - pr) + 1;
      ctx.beginPath(); ctx.ellipse(x, ty, easeOut(pr) * W * 0.85, easeOut(pr) * W * 0.4, 0, 0, TAU); ctx.stroke();
    }
    // 名前（1文字ずつポン）
    const p2 = seg(t, T.name, T.name + 2);
    if (p2 > 0) {
      const line = this.name ? `${this.name}へ` : 'Happy Holidays';
      const fam2 = this.name ? '"Zen Maru Gothic", sans-serif' : fam;
      const wt = this.name ? '700' : '';
      const fs2 = this.fitFont(line, fam2, W * 0.8, this.name ? 32 * U : 46 * U, wt);
      ctx.font = `${wt} ${fs2}px ${fam2}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const chars = Array.from(line);
      const widths = chars.map((c) => ctx.measureText(c).width);
      const total = widths.reduce((a, b) => a + b, 0);
      let cx = W / 2 - total / 2;
      const ny = ty + fs * 0.8;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.35 * clamp(p2 * 3) * (1 - out);
      ctx.drawImage(this.sprites.white, W / 2 - total * 0.7, ny - fs2 * 1.1, total * 1.4, fs2 * 2.2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      const step = Math.min(0.09, 1.2 / chars.length);
      chars.forEach((c, i) => {
        const cp = seg(t, T.name + i * step, T.name + i * step + 0.45);
        if (cp > 0) {
          ctx.save();
          ctx.translate(cx + widths[i] / 2, ny + (1 - easeOut(cp)) * -16 * U);
          const s = easeOutBack(cp);
          ctx.scale(s, s);
          ctx.globalAlpha = clamp(cp * 2) * (1 - out);
          ctx.fillStyle = '#fffaf0';
          ctx.textAlign = 'center';
          ctx.fillText(c, 0, 0);
          ctx.restore();
        }
        cx += widths[i];
      });
    }
  }

  drawWarp(tau) {
    const { ctx, W, H, U } = this;
    const cx = W / 2, cy = H * 0.45, D = Math.max(W, H) * 0.85;
    const A = Math.pow(1 - tau / 1.8, 1.5);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.2 * U;
    for (const gold of [false, true]) {
      ctx.strokeStyle = gold ? `rgba(255,210,120,${0.85 * A})` : `rgba(215,232,255,${0.85 * A})`;
      ctx.beginPath();
      for (const s of this.warp) {
        if (s.gold !== gold) continue;
        const z = (s.z0 + tau * s.sp) % 1;
        const r = Math.pow(z, 2.2) * D + 10 * U;
        const len = (6 + z * z * 120) * U;
        const c = Math.cos(s.a), sn = Math.sin(s.a);
        ctx.moveTo(cx + c * r, cy + sn * r);
        ctx.lineTo(cx + c * (r + len), cy + sn * (r + len));
      }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  drawSearch(t) {
    if (this.mode !== 'intro') return;
    const a0 = seg(t, T.search, T.search + 1.5) * (1 - seg(t, T.end[0], T.end[0] + 0.8));
    if (a0 <= 0) return;
    const { ctx, W, H, U } = this;
    const L = H * 1.05, wB = L * 0.34;
    ctx.globalCompositeOperation = 'lighter';
    (this.q < 1 ? [0.18, 0.82] : [0.1, 0.36, 0.64, 0.9]).forEach((px, i) => {
      ctx.save();
      ctx.translate(px * W, this.gy - 10 * U);
      ctx.rotate(Math.sin(this.clock * 0.9 + i * 1.9) * 0.5 + (i < 2 ? 0.12 : -0.12));
      ctx.globalAlpha = 0.3 * a0;
      ctx.drawImage(this.searchImg[i % 3], -wB / 2, -L, wB, L);
      ctx.restore();
    });
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  drawLanterns(t) {
    if (this.mode !== 'intro' || t < T.lantern) return;
    const { ctx, U } = this;
    for (const l of this.lanterns) {
      const tau = t - T.lantern - l.delay;
      if (tau < 0) continue;
      const y = this.gy - 12 * U - tau * l.vy;
      if (y < -30 * U) continue;
      const x = l.x + Math.sin(tau * 0.8 + l.ph) * l.sway;
      const a = clamp(tau) * (0.8 + 0.2 * Math.sin(tau * 9 + l.ph));
      ctx.globalCompositeOperation = 'lighter';
      this.glow('warm', x, y, 36 * U * l.s, 0.6 * a);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = a;
      const w = 7 * U * l.s, h = 10 * U * l.s;
      ctx.fillStyle = '#ff9f43';
      ctx.beginPath(); ctx.moveTo(x - w * 0.4, y - h / 2); ctx.lineTo(x + w * 0.4, y - h / 2); ctx.lineTo(x + w / 2, y + h / 2); ctx.lineTo(x - w / 2, y + h / 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff1c1';
      ctx.fillRect(x - w * 0.3, y + h * 0.15, w * 0.6, h * 0.3);
      ctx.globalAlpha = 1;
    }
  }

  drawSwirl(t, gs) {
    const tau = t - T.grow[0];
    const dur = T.grow[1] - T.grow[0] + 0.8;
    if (tau < 0 || tau > dur) return;
    const { ctx, U } = this;
    const A = Math.sin((tau / dur) * Math.PI);
    ctx.globalCompositeOperation = 'lighter';
    const n = Math.round(54 * (this.q < 1 ? 0.6 : 1));
    for (let i = 0; i < n; i++) {
      const u = (i / n + tau * 0.7) % 1;
      const ang = u * TAU * 3 + tau * 5 + i;
      const y = this.gy - u * this.Th * Math.max(gs, 0.3);
      const r = this.Th * 0.45 * (1 - u * 0.7) * Math.max(gs, 0.3) + 6 * U;
      const front = Math.cos(ang);
      this.glow(i % 3 === 0 ? 'white' : i % 3 === 1 ? 'gold' : 'green', this.cx + Math.sin(ang) * r, y, (10 + 6 * front) * U, A * (0.55 + 0.45 * front));
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (tau < dur * 0.7) this.emit(this.cx + (Math.random() - 0.5) * this.Th * 0.6, this.gy - Math.random() * this.Th * gs, 2, 8 * U);
  }

  drawGlitter(t) {
    if (this.mode !== 'intro' || t < T.open) return;
    const { ctx, U, H } = this;
    ctx.globalCompositeOperation = 'lighter';
    for (const g of this.glitter) {
      const tau = t - T.open - g.delay;
      if (tau < 0) continue;
      const y = -10 * U + tau * g.vy;
      if (y > H + 10) continue;
      this.glow(g.c, g.x0 + Math.sin(tau * g.f + g.ph) * g.sway, y, g.s * 2, 0.5 + 0.5 * Math.sin(tau * 12 + g.ph));
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  flare(x, y, I) {
    if (I <= 0.01) return;
    const { ctx, W, H, U } = this;
    const dx = W / 2 - x, dy = H / 2 - y;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, 0.55 * I);
    ctx.drawImage(this.sprites.white, x - W * 0.6, y - 3 * U, W * 1.2, 6 * U);
    ctx.globalAlpha = Math.min(1, 0.3 * I);
    ctx.drawImage(this.sprites.blue, x - W * 0.45, y - 12 * U, W * 0.9, 24 * U);
    for (const [k, c, sz] of [[0.35, 'blue', 40], [0.6, 'pink', 22], [0.85, 'gold', 60], [1.15, 'green', 30], [1.45, 'blue', 90], [1.8, 'pink', 46]]) {
      this.glow(c, x + dx * k, y + dy * k, sz * U, Math.min(0.5, 0.22 * I));
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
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
    this.drawStars(0, 0.6 * a);
    this.drawAurora(this.clock, 0.4 * a, -H * 0.05);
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
function makeRays(n, w) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.translate(256, 256);
  const gr = g.createLinearGradient(0, 0, 256, 0);
  gr.addColorStop(0, 'rgba(255,220,140,1)');
  gr.addColorStop(1, 'rgba(255,220,140,0)');
  g.fillStyle = gr;
  for (let i = 0; i < n; i++) {
    g.rotate(TAU / n);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(256, -256 * w); g.lineTo(256, 256 * w); g.closePath(); g.fill();
  }
  return c;
}
function makeSearch(rgb) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 512;
  const g = c.getContext('2d');
  for (const [w0, w1, a] of [[10, 128, 0.35], [7, 84, 0.5], [4, 44, 0.7]]) {
    const gr = g.createLinearGradient(0, 512, 0, 0);
    gr.addColorStop(0, `rgba(${rgb},${a})`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(64 - w0 / 2, 512); g.lineTo(64 + w0 / 2, 512); g.lineTo(64 + w1 / 2, 0); g.lineTo(64 - w1 / 2, 0); g.closePath(); g.fill();
  }
  return c;
}
function makeBeams() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.translate(256, 256);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) {
    g.save();
    g.rotate(-Math.PI / 2 + (i - 4) * 0.22);
    const len = 256 * (0.8 + (i % 3) * 0.1);
    const wd = 0.05 + (i % 3) * 0.02;
    const gr = g.createLinearGradient(0, 0, len, 0);
    gr.addColorStop(0, 'rgba(255,236,170,0.9)');
    gr.addColorStop(1, 'rgba(255,236,170,0)');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, -10); g.lineTo(len, -len * wd); g.lineTo(len, len * wd); g.lineTo(0, 10); g.closePath(); g.fill();
    g.restore();
  }
  return c;
}

function drawBox(ctx, w, h, c0, c1) {
  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  g.addColorStop(0, shade(c0, 0.12)); g.addColorStop(1, shade(c0, -0.2));
  ctx.fillStyle = g;
  ctx.fillRect(-w / 2, -h, w, h);
  ctx.fillStyle = shade(c0, 0.05);
  ctx.fillRect(-w / 2 - w * 0.06, -h, w * 1.12, h * 0.24);
  ctx.fillStyle = c1;
  ctx.fillRect(-w * 0.08, -h, w * 0.16, h);
  ctx.fillRect(-w / 2 - w * 0.06, -h * 0.9, w * 1.12, h * 0.1);
  ctx.beginPath(); ctx.ellipse(-w * 0.16, -h - h * 0.08, w * 0.17, h * 0.12, -0.5, 0, TAU); ctx.ellipse(w * 0.16, -h - h * 0.08, w * 0.17, h * 0.12, 0.5, 0, TAU); ctx.fill();
}

function starPath(ctx, x, y, R, r, n) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const rr = i % 2 ? r : R;
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

function sparkle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

function goldGradient(ctx, x0, w, shine) {
  const g = ctx.createLinearGradient(x0, 0, x0 + w, 0);
  for (const [o, c] of [[0, '#c8902a'], [0.3, '#f6d27a'], [0.6, '#d9a441'], [1, '#f8dc8c']]) g.addColorStop(o, c);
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
