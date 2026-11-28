// クリスマス仕様の QR カード画像を作る（1080 x 1440）
/* global qrcode */

const TAU = Math.PI * 2;

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function snowflake(ctx, x, y, r, lw) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.rotate(TAU / 6);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, -r);
    ctx.moveTo(0, -r * 0.55); ctx.lineTo(-r * 0.22, -r * 0.75);
    ctx.moveTo(0, -r * 0.55); ctx.lineTo(r * 0.22, -r * 0.75);
    ctx.stroke();
  }
  ctx.restore();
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

function leaf(ctx, len, wid) {
  // ヒイラギの葉（トゲトゲ）
  ctx.beginPath();
  ctx.moveTo(0, 0);
  const n = 4;
  for (let i = 1; i <= n; i++) {
    const x = (len * i) / n;
    const xm = (len * (i - 0.5)) / n;
    const w = wid * Math.sin((Math.PI * i) / (n + 0.3));
    const wm = wid * Math.sin((Math.PI * (i - 0.5)) / (n + 0.3)) * 0.62;
    ctx.quadraticCurveTo(xm, -wm, x, i === n ? 0 : -w);
  }
  for (let i = n - 1; i >= 0; i--) {
    const x = (len * i) / n;
    const xm = (len * (i + 0.5)) / n;
    const w = wid * Math.sin((Math.PI * i) / (n + 0.3));
    const wm = wid * Math.sin((Math.PI * (i + 0.5)) / (n + 0.3)) * 0.62;
    ctx.quadraticCurveTo(xm, wm, x, i === 0 ? 0 : w);
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -wid, 0, wid);
  g.addColorStop(0, '#2f9a58'); g.addColorStop(1, '#0f5130');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(200,255,210,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(len - 6, 0); ctx.stroke();
}

function holly(ctx, x, y, s, rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);
  ctx.save(); ctx.rotate(-0.5); leaf(ctx, 120, 34); ctx.restore();
  ctx.save(); ctx.rotate(0.55); leaf(ctx, 112, 32); ctx.restore();
  ctx.save(); ctx.rotate(1.6); leaf(ctx, 95, 28); ctx.restore();
  for (const [bx, by, br] of [[6, -8, 15], [-12, 10, 14], [14, 14, 13]]) {
    const g = ctx.createRadialGradient(bx - br * 0.35, by - br * 0.35, br * 0.1, bx, by, br);
    g.addColorStop(0, '#ff6b6b'); g.addColorStop(1, '#a30d1f');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.arc(bx - br * 0.35, by - br * 0.35, br * 0.25, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function pine(ctx, x, by, h) {
  for (let k = 2; k >= 0; k--) {
    const yt = by - h + h * [0, 0.25, 0.48][k];
    const yb = by - h + h * [0.45, 0.72, 0.95][k];
    const hw = h * [0.2, 0.29, 0.38][k];
    ctx.fillStyle = '#0d4a2c';
    ctx.beginPath(); ctx.moveTo(x, yt); ctx.lineTo(x - hw, yb); ctx.lineTo(x + hw, yb); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f5f8ff';
    ctx.beginPath(); ctx.moveTo(x - hw, yb); ctx.lineTo(x + hw, yb); ctx.lineTo(x + hw * 0.7, yb - h * 0.04); ctx.lineTo(x - hw * 0.7, yb - h * 0.04); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#ffd34d';
  sparkle(ctx, x, by - h - 6, 12);
}

export async function makeQRCard(url, name) {
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('150px "Great Vibes"'),
        document.fonts.load('700 64px "Zen Maru Gothic"', (name || '') + 'へスマホのカメラで読み取ってね'),
      ]),
      new Promise((r) => setTimeout(r, 4000)),
    ]);
  } catch {}

  const W = 1080, H = 1440;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const R = rng(1225);

  // 背景
  let g = ctx.createRadialGradient(W / 2, H * 0.42, 100, W / 2, H * 0.5, H * 0.75);
  g.addColorStop(0, '#b8182f'); g.addColorStop(1, '#5a0714');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  for (let i = 0; i < 46; i++) snowflake(ctx, R() * W, R() * H, 14 + R() * 30, 3);

  // 枠
  ctx.strokeStyle = '#e8bf5f';
  ctx.lineWidth = 7;
  roundRect(ctx, 36, 36, W - 72, H - 72, 34);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(232,191,95,0.6)';
  ctx.lineWidth = 2;
  roundRect(ctx, 56, 56, W - 112, H - 112, 24);
  ctx.stroke();

  // 電飾のガーランド
  const bulbs = ['#ff5a6e', '#ffd34d', '#5fe08c', '#79b4ff', '#ff8ad8'];
  ctx.strokeStyle = '#1d5a37';
  ctx.lineWidth = 5;
  const gl = (x) => 92 + Math.abs(Math.sin((x / W) * Math.PI * 4)) * 42;
  ctx.beginPath();
  for (let x = 70; x <= W - 70; x += 6) ctx.lineTo(x, gl(x));
  ctx.stroke();
  for (let i = 0; i < 17; i++) {
    const x = 100 + (i * (W - 200)) / 16;
    const y = gl(x) + 14;
    const col = bulbs[i % bulbs.length];
    const rg = ctx.createRadialGradient(x, y, 0, x, y, 30);
    rg.addColorStop(0, col + 'aa'); rg.addColorStop(1, col + '00');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(x, y, 30, 0, TAU); ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.ellipse(x, y, 8, 12, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#c9a24a';
    ctx.fillRect(x - 5, y - 17, 10, 7);
  }

  // タイトル
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '150px "Great Vibes", cursive';
  g = ctx.createLinearGradient(200, 0, 880, 0);
  g.addColorStop(0, '#d39a2f'); g.addColorStop(0.35, '#fff1b8'); g.addColorStop(0.6, '#e2ac45'); g.addColorStop(1, '#ffe08a');
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = g;
  ctx.fillText('Merry Christmas', W / 2, 250);
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // QR パネル
  const P = 600, px = (W - P) / 2, py = 370;
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 16;
  ctx.fillStyle = '#fffdf6';
  roundRect(ctx, px, py, P, P, 36);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = '#e8bf5f';
  ctx.lineWidth = 8;
  roundRect(ctx, px, py, P, P, 36);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(179,18,43,0.35)';
  ctx.lineWidth = 2;
  roundRect(ctx, px + 16, py + 16, P - 32, P - 32, 24);
  ctx.stroke();

  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  const n = qr.getModuleCount();
  const quiet = 3;
  const area = P - 70;
  const cell = Math.floor(area / (n + quiet * 2));
  const qsize = cell * n;
  const qx = Math.round(W / 2 - qsize / 2), qy = Math.round(py + P / 2 - qsize / 2);
  ctx.fillStyle = '#0d2a1c';
  for (let r = 0; r < n; r++) {
    for (let col = 0; col < n; col++) {
      if (qr.isDark(r, col)) ctx.fillRect(qx + col * cell, qy + r * cell, cell + 0.5, cell + 0.5);
    }
  }

  // ヒイラギ
  holly(ctx, px + 4, py + 4, 0.78, -2.1);
  holly(ctx, px + P - 4, py + P - 4, 0.78, 1.05);

  // キラキラ
  ctx.fillStyle = '#ffe08a';
  for (const [x, y, r] of [[150, 420, 18], [930, 450, 22], [170, 860, 14], [915, 780, 16], [120, 640, 10], [960, 620, 11], [300, 340, 10], [800, 1010, 12]]) sparkle(ctx, x, y, r);

  // 雪の丘と木
  ctx.save();
  roundRect(ctx, 56, 56, W - 112, H - 112, 24);
  ctx.clip();
  g = ctx.createLinearGradient(0, H - 210, 0, H);
  g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#cfdcf5');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 10) ctx.lineTo(x, H - 150 - Math.sin((x / W) * Math.PI * 2.2 + 0.6) * 26 - Math.sin((x / W) * Math.PI) * 18);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
  pine(ctx, 130, H - 140, 150);
  pine(ctx, 215, H - 125, 100);
  pine(ctx, W - 140, H - 140, 160);
  pine(ctx, W - 230, H - 128, 96);
  ctx.restore();

  // 名前と説明
  const toText = name ? `${name}へ` : 'あなたへ';
  let fs = 70;
  ctx.font = `700 ${fs}px "Zen Maru Gothic", sans-serif`;
  const tw = ctx.measureText(toText).width;
  if (tw > 760) fs = (fs * 760) / tw;
  ctx.font = `700 ${fs}px "Zen Maru Gothic", sans-serif`;
  ctx.fillStyle = '#fffaf0';
  ctx.shadowColor = 'rgba(0,0,0,0.3)';
  ctx.shadowBlur = 8;
  ctx.fillText(toText, W / 2, 1066);
  ctx.shadowBlur = 0;
  ctx.font = '500 34px "Zen Maru Gothic", sans-serif';
  ctx.fillStyle = '#ffe08a';
  ctx.fillText('スマホのカメラで読み取ってね', W / 2, 1140);
  ctx.fillStyle = '#7a1020';
  ctx.font = '500 26px "Zen Maru Gothic", sans-serif';
  ctx.fillText('♪ 音が出るよ', W / 2, H - 80);

  return c;
}
