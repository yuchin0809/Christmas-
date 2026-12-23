// QR を読み取った人が見るページ
import { b64urlDecode, importKey, decryptBytes, decryptJSON, wait } from './common.js?v=20261129c';
import { ChristmasScene } from './intro.js?v=20261129c';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const scene = new ChristmasScene($('#scene'));
window.__scene = scene;
// 3D演出（読み込めない端末では2Dの演出を使う）
let s3d = null;

// ---------- 読み込み画面（パーセンテージ） ----------
const PR = {
  parts: { data: [0.05, 0], music: [0.25, 0], three: [0.25, 0], fonts: [0.05, 0], build: [0.05, 0], warm: [0.35, 0] },
  shown: 0,
  set(k, v) { this.parts[k][1] = Math.max(this.parts[k][1], Math.min(1, v)); },
  target() { let w = 0, v = 0; for (const k in this.parts) { w += this.parts[k][0]; v += this.parts[k][0] * this.parts[k][1]; } return v / w; },
};
const LD_MSG = ['サンタさんがソリを準備中…', 'トナカイにごはんをあげています…', 'ツリーに電飾をつけています…', 'プレゼントを包んでいます…', '準備ができたよ！'];
(function ldLoop() {
  const el = $('#loading');
  if (!el || el.classList.contains('done')) return;
  const tg = PR.target();
  PR.shown += (tg - PR.shown) * 0.12;
  if (tg - PR.shown < 0.002) PR.shown = tg;
  const p = PR.shown;
  const pct = Math.floor(p * 100);
  $('#ldFill').style.width = `${(p * 100).toFixed(1)}%`;
  $('#ldPct').textContent = `${pct}%`;
  $('#ldMsg').textContent = LD_MSG[p >= 0.999 ? 4 : Math.min(3, Math.floor(p * 4))];
  document.querySelectorAll('#ldTree .lt').forEach((c, i, all) => c.classList.toggle('on', p >= (i + 1) / (all.length + 1)));
  $('#ldTree').classList.toggle('full', p >= 0.999);
  requestAnimationFrame(ldLoop);
})();

async function fetchProgress(url, onP, opts) {
  const r = await fetch(url, opts);
  if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
  const total = parseInt(r.headers.get('content-length') || '0', 10);
  if (!r.body || !r.body.getReader) { const b = new Uint8Array(await r.arrayBuffer()); onP(1); return b; }
  const reader = r.body.getReader();
  const chunks = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    onP(total ? got / total : Math.min(0.95, got / 3000000));
  }
  const out = new Uint8Array(got);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  onP(1);
  return out;
}

async function load3D() {
  const doneAll = () => { PR.set('three', 1); PR.set('build', 1); PR.set('warm', 1); };
  if (params.has('2d')) { doneAll(); return; }
  try {
    await fetchProgress('js/vendor/three.module.min.js', (v) => PR.set('three', v * 0.95));
    const m = await import('./intro3d.js?v=20261129c');
    PR.set('three', 1);
    await new Promise((r) => requestAnimationFrame(r));
    s3d = new m.Christmas3D($('#scene3d'), $('#ovl'));
    window.__s3d = s3d;
    scene.freeLayers();
    PR.set('build', 1);
    await s3d.warmup((v) => PR.set('warm', v));
  } catch (e) {
    console.warn('3D unavailable', e);
    s3d = null;
  }
  doneAll();
}

const ICON_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>';
const ICON_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="m23 9-6 6M17 9l6 6"/></svg>';

const S = { data: null, cfg: {}, photos: {}, audio: null, opened: false };

// ---------- YUVANT の音（最初の画面から封筒を開けるまで・全員共通） ----------
// iPhoneはタップでしか音を出し始められないので、最初のタップで無音を鳴らしておき、
// 音の準備ができたら同じ入れ物に差し替えて鳴らす。
const GATE = { el: null, url: null, started: false, stopped: false };
const SILENT = 'data:audio/wav;base64,UklGRmQGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YUAGAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA';
function gateEl() {
  if (!GATE.el) {
    GATE.el = new Audio();
    GATE.el.loop = true;
    GATE.el.preload = 'auto';
    GATE.el.src = SILENT;
  }
  return GATE.el;
}
function gatePlay() {
  if (GATE.stopped) return;
  const a = gateEl();
  if (GATE.url && a.src !== GATE.url) { a.src = GATE.url; a.loop = true; }
  a.muted = false;
  const pr = a.play();
  if (pr && pr.catch) pr.catch(() => {});
}
// 最初のタップ（YUVANT）から始める
function gateStart() {
  if (GATE.started) return;
  GATE.started = true;
  gatePlay();
  // まだ鳴っていなければ、パズルなどでタップするたびにもう一度試す
  const retry = () => {
    if (GATE.stopped) return;
    if (GATE.url && (GATE.el.paused || GATE.el.src !== GATE.url)) gatePlay();
  };
  GATE.retry = retry;
  document.addEventListener('touchend', retry, true);
  document.addEventListener('click', retry, true);
}
function gateSetUrl(url) {
  GATE.url = url;
  if (GATE.started && !GATE.stopped) gatePlay();
}
// 封筒を開けたら止める（少しずつ小さくしてから止める）
function gateStop() {
  if (GATE.stopped) return;
  GATE.stopped = true;
  if (GATE.retry) {
    document.removeEventListener('touchend', GATE.retry, true);
    document.removeEventListener('click', GATE.retry, true);
  }
  const a = GATE.el;
  if (!a || a.paused) return;
  let v = a.volume;
  const t = setInterval(() => {
    v -= 0.08;
    if (v <= 0) { clearInterval(t); a.pause(); }
    else try { a.volume = v; } catch {}
  }, 50);
  setTimeout(() => { clearInterval(t); a.pause(); }, 900);
}

async function fetchBin(path, fresh) {
  const r = await fetch(path + (fresh ? `?t=${Date.now()}` : ''), { cache: fresh ? 'no-store' : 'default' });
  if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
  return new Uint8Array(await r.arrayBuffer());
}

function waitPreview() {
  return new Promise((resolve) => {
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'xmas-preview') return;
      const { data, cfg, musicUrl, photos } = e.data;
      const ph = {};
      for (const k in photos) ph[k] = Promise.resolve(photos[k]);
      resolve({ data, cfg: cfg || {}, musicUrl, photos: ph });
    });
    parent.postMessage({ type: 'xmas-ready' }, location.origin);
  });
}

async function load() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h === 'preview') return waitPreview();
  const m = h.match(/^([a-z0-9]{6,16})\.([A-Za-z0-9_-]{16,})$/);
  if (!m) return { data: null, cfg: {}, photos: {} };
  const id = m[1];
  const key = await importKey(b64urlDecode(m[2]));
  const data = await decryptJSON(key, await fetchBin(`memories/${id}/data.bin`, true));
  PR.set('data', 1);
  let cfg = {}, musicUrl = null;
  if (data.siteKey) {
    const sk = await importKey(b64urlDecode(data.siteKey));
    try { cfg = await decryptJSON(sk, await fetchBin('assets/config.bin', true)); } catch (e) { console.warn('config', e); }
    if (cfg.gate) {
      fetchBin(`assets/${cfg.gate}`)
        .then((b) => decryptBytes(sk, b))
        .then((b) => gateSetUrl(URL.createObjectURL(new Blob([b], { type: cfg.gateType || 'audio/mpeg' }))))
        .catch((e) => console.warn('gate', e));
    }
    if (cfg.music) {
      try {
        const mb = await decryptBytes(sk, await fetchProgress(`assets/${cfg.music}`, (v) => PR.set('music', v * 0.97)));
        musicUrl = URL.createObjectURL(new Blob([mb], { type: cfg.musicType || 'audio/mpeg' }));
      } catch (e) { console.warn('music', e); }
    }
  }
  const photos = {};
  for (const s of data.slides || []) {
    if (!s.img) continue;
    photos[s.img] = fetchBin(`memories/${id}/${s.img}`)
      .then((b) => decryptBytes(key, b))
      .then((b) => URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })));
    photos[s.img].catch(() => {});
  }
  return { data, cfg, musicUrl, photos };
}

function loadFonts(name) {
  const list = [
    '48px "Great Vibes"',
    '600 20px "Klee One"',
  ];
  const ps = list.map((f) => document.fonts.load(f));
  ps.push(document.fonts.load('700 30px "Zen Maru Gothic"', (name || '') + 'へ'));
  return Promise.race([Promise.all(ps), wait(4000)]).catch(() => {});
}

function prepareAudio(url, start) {
  if (!url) return Promise.resolve(null);
  const a = new Audio();
  a.src = url;
  a.loop = true;
  a.preload = 'auto';
  a.volume = 0.9;
  return new Promise((resolve) => {
    let done = false;
    const ok = () => { if (done) return; done = true; resolve(a); };
    a.addEventListener('canplaythrough', ok, { once: true });
    a.addEventListener('loadedmetadata', () => { try { a.currentTime = start || 0; } catch {} }, { once: true });
    a.addEventListener('error', () => { if (!done) { done = true; resolve(null); } }, { once: true });
    setTimeout(ok, 7000);
    a.load();
  });
}

function hideLoading() {
  const el = $('#loading');
  el.classList.add('done');
  $('#envScreen').classList.remove('wait');
  setTimeout(() => el.remove(), 900);
}

function showHint(html, pulse) {
  const el = $('#hint');
  el.innerHTML = html;
  el.classList.toggle('pulse', !!pulse);
}

function showError(msg) {
  $('#envelope').style.display = 'none';
  showHint('');
  const d = document.createElement('div');
  d.className = 'err';
  d.innerHTML = `<div>${msg}</div><button class="pill">もう一度読み込む</button>`;
  d.querySelector('button').onclick = () => location.reload();
  $('#envScreen').appendChild(d);
}

// ---------- 起動 ----------
// ---------- 謎解き（パズル → アクセス中 → パスワード → 認証中） ----------
let dataReadyResolve;
S.dataReady = new Promise((r) => { dataReadyResolve = r; });

// アルファベットと番号の組み合わせ（全員同じ）
// 1:底 2:正面 3:背面 4:左 5:右 6〜10:中の板 11:フタ
const PUZZLE = [['R', 4], ['A', 2], ['M', 5], ['C', 8], ['G', 7], ['F', 10], ['D', 1], ['J', 11], ['P', 9], ['Q', 3], ['Z', 6]];
const PASSWORD = 'YUVANT';

async function runGate() {
  const gate = $('#gate');
  gate.classList.remove('hidden');
  const rain = startCodeRain($('#codeBg'));
  const stopRain = rain.stop;
  $('#pzTop').style.visibility = 'hidden';
  try {
    // LOADING画面（パズルの準備をしながら）
    const ld = loadingGate();
    const m = await import('./puzzle3d.js?v=20261224a');
    await ld;
    showGate(null);
    $('#pzTop').style.visibility = '';
    await buildPuzzle(m, rain);
  } catch (e) { console.warn('puzzle', e); showGate(null); }
  $('#pzTop').style.display = 'none';
  $('#pzCanvas').style.display = 'none';
  $('#pzComplete').style.display = 'none';
  await accessScreen();
  await passwordScreen(PASSWORD, '');
  await authScreen();
  gateStop(); // 封筒の画面は音なし。封筒を開けた瞬間にクリスマスの曲が始まる
  gate.classList.add('gone');
  setTimeout(() => { stopRain(); gate.remove(); }, 900);
}

async function loadingGate() {
  showGate('gLoad');
  const el = $('#gLoadLines');
  const lines = [
    '> BOOTING <b>YUVANT</b> SYSTEM ...',
    '> LOADING CUBE MODULE ............ OK',
    '> CALIBRATING 11 PARTS ........... OK',
    '> SCANNING ALPHABET KEYS ......... OK',
    '> <b>READY</b>',
  ];
  el.innerHTML = '';
  const bar = animBar($('#gLoadBar'), $('#gLoadPct'), 2800);
  for (const l of lines) { el.innerHTML += `${l}\n`; await wait(520); }
  await bar;
  await wait(300);
}

function showToast(main, sub) {
  const t = $('#pzToast');
  t.innerHTML = `${main}<small>${sub}</small>`;
  t.classList.remove('on');
  void t.offsetWidth;
  t.classList.add('on');
}

function buildPuzzle(m, rain) {
  return new Promise((resolve) => {
    const pz = new m.BoxPuzzle($('#pzCanvas'));
    const tileBg = `url(${m.stoneCanvas(128, 31).toDataURL()})`;
    const tiles = $('#pzTiles');
    const status = $('#pzStatus');
    const picker = $('#picker');
    const grid = $('#pkGrid');
    const msg = $('#pkMsg');
    let current = null;
    let queue = Promise.resolve();
    let finished = false;
    let misses = 0, resetting = false;
    const updateStatus = () => { status.innerHTML = `板をタップして、番号を選んでね（<b>${pz.placedCount()}</b>/11）`; };
    PUZZLE.forEach(([letter, num]) => {
      const b = document.createElement('button');
      b.className = 'pz-tile';
      b.textContent = letter;
      b.style.backgroundImage = tileBg;
      b.onclick = () => {
        current = { letter, num, el: b };
        $('#pkLetter').textContent = letter;
        $('#pkLetter').style.backgroundImage = tileBg;
        msg.textContent = '';
        msg.className = 'pk-msg';
        picker.classList.remove('hidden');
      };
      tiles.appendChild(b);
    });
    for (let n = 1; n <= 11; n++) {
      const nb = document.createElement('button');
      nb.textContent = n;
      nb.onclick = async () => {
        if (!current || resetting) return;
        primeAudio();
        if (n !== current.num) {
          misses++;
          grid.classList.remove('shake');
          void grid.offsetWidth;
          grid.classList.add('shake');
          msg.className = 'pk-msg';
          if (misses < 3) {
            msg.textContent = `ちがうみたい…（あと${3 - misses}回まちがえると最初から）`;
            return;
          }
          // 3回まちがえたら、最初からやり直し
          resetting = true;
          msg.textContent = '3回まちがえた…最初からやり直し！';
          await wait(1100);
          picker.classList.add('hidden');
          current = null;
          if (rain) rain.alert(1600);
          showToast('ACCESS DENIED', 'RESET — 最初からやり直し');
          await queue;
          await pz.reset();
          tiles.querySelectorAll('.pz-tile').forEach((t) => t.classList.remove('done'));
          misses = 0;
          resetting = false;
          updateStatus();
          return;
        }
        if (n === 11 && pz.placedCount() < 10) {
          msg.className = 'pk-msg ok';
          msg.textContent = '正解！でもフタは最後に閉めよう';
          return;
        }
        picker.classList.add('hidden');
        current.el.classList.add('done');
        current = null;
        // 前のパーツがはまり終わってから次を置く
        const names = { 1: 'BOTTOM', 2: 'FRONT', 3: 'BACK', 4: 'LEFT', 5: 'RIGHT', 11: 'LID' };
        const label = names[n] || `PLATE ${n - 5}`;
        queue = queue.then(() => pz.place(n)).then(() => { updateStatus(); showToast(`${label} — LOCKED`, `PART ${String(n).padStart(2, '0')} / 11`); });
        await queue;
        if (pz.placedCount() === 11 && !finished) {
          finished = true;
          pz.onBurst = () => {
            $('#pzFlash').classList.add('on');
            if (rain) rain.alert(2600);
            $('#pzComplete').classList.add('on');
          };
          await pz.complete();
          await wait(1200);
          pz.dispose();
          resolve();
        }
      };
      grid.appendChild(nb);
    }
    $('#pkCancel').onclick = () => { picker.classList.add('hidden'); current = null; };
  });
}

// 背景に流れるコマンド
function startCodeRain(cv) {
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, lines = [], running = true, last = performance.now();
  const hex = (n) => Array.from({ length: n }, () => '0123456789ABCDEF'[Math.floor(Math.random() * 16)]).join('');
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const templates = [
    () => `$ sudo ./yuvant --decrypt film_${String(Math.floor(Math.random() * 99)).padStart(2, '0')}.bin`,
    () => `0x${hex(8)}  ${hex(2)} ${hex(2)} ${hex(2)} ${hex(2)} ${hex(2)} ${hex(2)} ${hex(2)} ${hex(2)}  |${hex(4)}..${hex(2)}|`,
    () => `[  OK  ] Mounted /dev/cube${Math.floor(Math.random() * 11)} on /mnt/yuvant`,
    () => `ssh agent@10.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)} -p ${pick([22, 2222, 8022])}`,
    () => `for (let i = 0; i < 11; i++) assemble(piece[i]);`,
    () => `AUTH TOKEN: ${hex(32).toLowerCase()}`,
    () => `GET /api/v2/node/${hex(6).toLowerCase()} ${pick(['200 OK', '200 OK', '403 FORBIDDEN', '301'])}`,
    () => `sha256: ${hex(40).toLowerCase()}`,
    () => `> trace route ${pick(['TOKYO', 'BALKA', 'MORS', 'UNKNOWN'])} ... ${Math.floor(Math.random() * 300)}ms`,
    () => `if (key === undefined) throw new AccessDenied("${hex(6)}");`,
    () => `compile cube.module ... ${Math.floor(Math.random() * 100)}%`,
    () => `WARN: signal ${hex(4)} intercepted on port ${Math.floor(Math.random() * 9000) + 1000}`,
    () => `>>> decrypt(film[${Math.floor(Math.random() * 8)}]) -> ${hex(12)}`,
    () => `kernel: [${(Math.random() * 9999).toFixed(6)}] yuvant: handshake ok`,
  ];
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lines = [];
    for (let y = -10; y < H + 14; y += 14) lines.push(newLine(y));
  };
  let alertUntil = 0;
  const newLine = (y) => {
    const r = Math.random();
    return { y, text: pick(templates)(), x: 6 + Math.random() * 40, col: r < 0.08 ? 'rgba(255,80,70,.75)' : r < 0.45 ? 'rgba(175,25,25,.42)' : 'rgba(200,205,215,.2)', speed: 1 };
  };
  window.addEventListener('resize', resize);
  resize();
  const loop = (now) => {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, W, H);
    ctx.font = '11px ui-monospace, Menlo, monospace';
    const alert = now < alertUntil;
    const v = (alert ? 1300 : 420) * dt;
    if (alert) { ctx.fillStyle = `rgba(120,0,0,${0.18 + 0.1 * Math.sin(now / 60)})`; ctx.fillRect(0, 0, W, H); }
    for (const l of lines) {
      l.y -= v;
      ctx.fillStyle = alert ? 'rgba(255,70,60,.8)' : l.col;
      ctx.fillText(l.text, l.x, l.y);
      if (W > 600) ctx.fillText(l.text, l.x + W / 2, l.y + 7);
    }
    while (lines.length && lines[0].y < -14) lines.shift();
    while (!lines.length || lines[lines.length - 1].y < H + 14) lines.push(newLine((lines.length ? lines[lines.length - 1].y : H) + 14));
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return {
    stop: () => { running = false; window.removeEventListener('resize', resize); },
    alert: (ms) => { alertUntil = performance.now() + ms; },
  };
}

function showGate(id) {
  document.querySelectorAll('.gate-screen').forEach((el) => el.classList.toggle('on', !!id && el.id === id));
}

function animBar(bar, pct, ms) {
  return new Promise((resolve) => {
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / ms);
      const e = p < 0.85 ? p / 0.85 * 0.92 : 0.92 + (p - 0.85) / 0.15 * 0.08;
      bar.style.width = `${(e * 100).toFixed(1)}%`;
      if (pct) pct.textContent = `${Math.floor(e * 100)}%`;
      if (p < 1) requestAnimationFrame(step); else resolve();
    };
    requestAnimationFrame(step);
  });
}

async function accessScreen() {
  showGate('gAccess');
  const log = $('#gLog');
  const hex = () => Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0').toUpperCase();
  const lines = [
    '> CONNECTING TO <b>YUVANT</b> NETWORK ...',
    `> NODE ${hex()}-${hex()} ........ OK`,
    '> READING CUBE STRUCTURE ......... OK',
    '> FILM 01-08 SIGNATURE ........... <b>VERIFIED</b>',
    `> DECRYPT KEY ${hex()}${hex()} ... OK`,
    '> ROUTE: TOKYO / BALKA / ????',
    '> ESTABLISHING SECURE CHANNEL ...',
    '> <b>ACCESS POINT FOUND</b>',
  ];
  log.innerHTML = '';
  const bar = animBar($('#gBar'), $('#gPct'), 3200);
  for (const l of lines) {
    log.innerHTML += `${l}\n`;
    log.scrollTop = log.scrollHeight;
    await wait(360);
  }
  await bar;
  await wait(400);
}

function passwordScreen(pw, hint) {
  return new Promise((resolve) => {
    showGate('gPass');
    const input = $('#gInput');
    const err = $('#gErr');
    $('#gHint').textContent = hint ? `ヒント：${hint}` : '';
    const norm = (s) => (s || '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, '');
    const check = () => {
      primeAudio();
      if (norm(input.value) === norm(pw)) {
        input.blur();
        resolve();
      } else {
        err.textContent = 'パスワードが違います';
        input.classList.remove('shake');
        void input.offsetWidth;
        input.classList.add('shake');
      }
    };
    $('#gOk').onclick = check;
    input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); check(); } };
    input.oninput = () => { err.textContent = ''; };
  });
}

async function authScreen() {
  showGate('gAuth');
  $('#gGrant').classList.remove('on');
  await animBar($('#gBar2'), null, 2200);
  $('#gAuthHead').textContent = '認証完了';
  $('#gGrant').classList.add('on');
  await wait(1300);
}

// ---------- YUVANT（タイトル画面） ----------
(function titleScreen() {
  const yv = $('#yv');
  if (!yv) return;
  // ?auto のときと、編集画面のプレビューのときは YUVANT の演出を飛ばす
  if (params.has('auto') || location.hash === '#preview') { yv.remove(); return; }
  const start = () => {
    yv.classList.add('play');
    setTimeout(() => {
      yv.classList.add('ready');
      const go = (e) => {
        e.preventDefault();
        yv.removeEventListener('click', go);
        gateStart();
        yv.classList.add('gone');
        setTimeout(() => yv.remove(), 1000);
        runGate();
      };
      yv.addEventListener('click', go);
    }, 3000);
  };
  // 文字の形が崩れないよう、フォントの読み込みを少し待つ
  Promise.race([document.fonts.load('900 100px "Archivo"', 'YUVANT'), wait(1500)]).catch(() => {}).then(start);
})();

(async function init() {
  let res;
  const threeP = load3D();
  try {
    res = await load();
    PR.set('data', 1);
    PR.set('music', 1);
  } catch (e) {
    dataReadyResolve();
    PR.set('data', 1); PR.set('music', 1);
    await threeP;
    hideLoading();
    console.error(e);
    if (e.status === 404) showError('まだ準備中みたいです。<br>少し時間をおいてから、もう一度開いてね。');
    else if (e.name === 'OperationError') showError('QRコードの読み取りがうまくいかなかったみたい。<br>もう一度読み取ってみてね。');
    else showError('読み込みに失敗しました。<br>電波のいいところでもう一度開いてね。');
    return;
  }
  S.data = res.data;
  S.cfg = res.cfg || {};
  dataReadyResolve();
  S.photos = res.photos || {};
  const to = S.data?.to || '';
  $('#envTo').textContent = to ? `${to}へ` : 'あなたへ';
  scene.setName(to);
  const [audio] = await Promise.all([
    prepareAudio(res.musicUrl, S.cfg.musicStart),
    loadFonts(to).then(() => PR.set('fonts', 1)),
    threeP,
  ]);
  S.audio = audio;
  for (const k in PR.parts) PR.set(k, 1);
  await wait(700);
  hideLoading();
  showHint('<div class="swipe"><div class="chevs"><i></i><i></i><i></i></div><span>上にスライドして開けてね</span></div>');
  setupSwipe();
  if (params.has('auto')) open();
})();

// ---------- 上にスライドして開ける ----------
function setupSwipe() {
  const scr = $('#envScreen'), env = $('#envelope');
  const card = env.querySelector('.card'), flap = env.querySelector('.flap'), seal = env.querySelector('.seal');
  let startY = null, lastY = 0, lastT = 0, vel = 0, p = 0;
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const render = (pp) => {
    p = pp;
    const f = clamp01(pp / 0.35);
    flap.style.transform = `rotateX(${f * 180}deg)`;
    flap.style.zIndex = f > 0.5 ? 0 : 3;
    seal.style.opacity = String(1 - f * 2);
    const c = clamp01((pp - 0.18) / 0.82);
    card.style.transform = `translateY(${-c * 120}%)`;
  };
  S.renderEnv = render;
  const begin = (y) => {
    if (S.opened) return;
    primeAudio();
    startY = y; lastY = y; lastT = performance.now(); vel = 0;
    env.classList.add('drag');
  };
  const move = (y) => {
    if (startY === null) return;
    const now = performance.now();
    vel = 0.7 * vel + 0.3 * ((lastY - y) / Math.max(1, now - lastT));
    lastY = y; lastT = now;
    render(clamp01((startY - y) / (env.offsetHeight * 1.4)));
  };
  const finish = () => {
    if (startY === null) return;
    const moved = startY - lastY;
    startY = null;
    env.classList.remove('drag');
    if (p > 0.4 || (vel > 0.5 && p > 0.06)) open();
    else {
      render(0);
      if (Math.abs(moved) < 10) nudge();
    }
  };
  scr.addEventListener('pointerdown', (e) => { begin(e.clientY); });
  scr.addEventListener('pointermove', (e) => { move(e.clientY); });
  // iPhone で音を鳴らすため、指の場合は touchend で開ける
  scr.addEventListener('pointerup', (e) => { if (e.pointerType !== 'touch') finish(); });
  scr.addEventListener('touchmove', (e) => { if (e.touches[0]) move(e.touches[0].clientY); e.preventDefault(); }, { passive: false });
  scr.addEventListener('touchend', () => finish());
  scr.addEventListener('pointercancel', () => { if (startY !== null) { startY = null; env.classList.remove('drag'); render(0); } });
}

function nudge() {
  const h = $('#hint');
  h.classList.remove('bump');
  void h.offsetWidth;
  h.classList.add('bump');
}

function setupSound() {
  const b = $('#sound');
  if (!S.audio) return;
  b.classList.remove('hidden');
  const render = () => { b.innerHTML = S.audio.muted || S.audio.paused ? ICON_OFF : ICON_ON; };
  if (!S.soundEv) { S.soundEv = true; for (const ev of ['play', 'pause', 'volumechange']) S.audio.addEventListener(ev, render); }
  render();
  b.onclick = (e) => {
    e.stopPropagation();
    if (S.audio.paused) { S.audio.muted = false; S.audio.play().catch(() => {}); const t = $('#tapSound'); if (t) t.remove(); }
    else S.audio.muted = !S.audio.muted;
    S.userMuted = S.audio.muted;
    render();
  };
}

// iPhoneは「タップ」でしか音を鳴らし始められないので、指がふれた瞬間に音を消して再生しておく
function primeAudio() {
  if (!S.audio || S.primed) return;
  S.primed = true;
  try {
    S.audio.muted = true;
    const pr = S.audio.play();
    if (pr && pr.catch) pr.catch(() => { S.primed = false; });
  } catch { S.primed = false; }
}

// それでも鳴らなかったときは、タップで音楽をつけるボタンを出す
function showTapForSound() {
  if (!S.audio || !S.audio.paused || $('#tapSound')) return;
  const b = document.createElement('button');
  b.id = 'tapSound';
  b.className = 'pill';
  b.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#3a2400" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px;margin-right:6px"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>タップで音楽をつける';
  b.style.cssText = 'position:fixed;left:50%;top:calc(14px + env(safe-area-inset-top));transform:translateX(-50%);z-index:45;animation:pulse 1.6s ease-in-out infinite';
  document.body.appendChild(b);
  const go = () => {
    if (!S.audio) return;
    S.audio.muted = false;
    S.userMuted = false;
    const pr = S.audio.play();
    const done = () => { b.remove(); document.removeEventListener('click', go, true); document.removeEventListener('touchend', go, true); setupSound(); };
    if (pr && pr.then) pr.then(done, () => {}); else done();
  };
  document.addEventListener('click', go, true);
  document.addEventListener('touchend', go, true);
}

async function open() {
  if (S.opened) return;
  S.opened = true;
  gateStop();
  if (S.audio) {
    try { S.audio.currentTime = S.cfg.musicStart || 0; } catch {}
    S.audio.muted = false;
    const pr = S.audio.play();
    if (pr && pr.catch) pr.catch(() => showTapForSound());
    setupSound();
    setTimeout(() => { if (S.audio && S.audio.paused && !S.userMuted) showTapForSound(); }, 900);
  }
  showHint('');
  const env = $('#envelope');
  if (S.renderEnv) S.renderEnv(1);
  env.classList.add('fly');
  env.querySelector('.card').style.transform = 'translateY(-480%) rotate(-4deg) scale(1.15)';
  setTimeout(() => $('#envWrap').classList.add('fly'), 200);
  await wait(params.has('auto') ? 0 : 1000);
  $('#envScreen').classList.add('gone');
  playIntro(parseFloat(params.get('seek')) || 0);
}

function playIntro(offset = 0) {
  const skip = $('#skip');
  const eng = s3d || scene;
  if (s3d) {
    s3d.setName(S.data?.to || '');
    scene.paused = true;
  }
  eng.start(offset);
  if (s3d) {
    // 3Dが止められたら、その場から2Dの演出で続ける
    s3d.onLost = (t, reason) => {
      s3d = null;
      const d = document.createElement('div');
      d.textContent = `2Dで再生中（${reason || '?'}）`;
      d.style.cssText = 'position:fixed;left:8px;bottom:calc(8px + env(safe-area-inset-bottom));z-index:40;font:11px sans-serif;color:rgba(255,255,255,.6);pointer-events:none';
      document.body.appendChild(d);
      scene.paused = false;
      try { scene.restoreLayers(); } catch (e) { console.warn(e); }
      scene.start(Math.min(t, scene.duration - 1));
      skip.onclick = () => { skip.classList.remove('show'); scene.skip(); };
      scene.onEnd = () => { skip.classList.remove('show'); startMemories(); };
    };
  }
  const st = setTimeout(() => { if (eng.mode === 'intro') skip.classList.add('show'); }, 2500);
  skip.onclick = () => { skip.classList.remove('show'); eng.skip(); };
  eng.onEnd = () => {
    clearTimeout(st);
    skip.classList.remove('show');
    scene.paused = false;
    startMemories();
  };
}

// ---------- 思い出（縦にスクロール） ----------
function typed(el, text, delay = 0) {
  const chars = Array.from(text || '');
  const step = Math.min(0.045, 2.4 / Math.max(1, chars.length));
  chars.forEach((c, i) => {
    if (c === '\n') { el.appendChild(document.createElement('br')); return; }
    const sp = document.createElement('span');
    sp.textContent = c;
    sp.style.animationDelay = `${delay + i * step}s`;
    el.appendChild(sp);
  });
}

let memObserver = null;

function startMemories() {
  const mem = $('#mem');
  mem.innerHTML = '';
  mem.scrollTop = 0;
  const d = S.data;
  const add = (cls, html) => {
    const sec = document.createElement('section');
    sec.className = `m-sec ${cls}`;
    sec.innerHTML = html;
    mem.appendChild(sec);
    return sec;
  };
  if (d) {
    const hero = add('m-hero', '<div class="deco">✦ ✦ ✦</div><h1 class="to"></h1><p class="msg"></p><div class="scroll-hint"><div class="chevs"><i></i><i></i><i></i></div><span>下にスクロールしてね</span></div>');
    hero.querySelector('.to').textContent = `${d.to || ''}へ`;
    typed(hero.querySelector('.msg'), d.opening || '', 0.6);
    let n = 0;
    (d.slides || []).forEach((s, i) => {
      if (!s.img && !(s.text || '').trim()) return;
      n++;
      const sep = document.createElement('div');
      sep.className = 'm-sep';
      sep.textContent = '❄ ✦ ❄';
      mem.appendChild(sep);
      if (s.img) {
        const tilt = ((i % 2 ? 1 : -1) * (1 + Math.random() * 1.8)).toFixed(2);
        const sec = add('m-photo', `<div class="m-num">No.${n}</div><div class="polaroid" style="--tilt:${tilt}deg;--from:${i % 2 ? 70 : -70}px"><div class="ph"><span class="spinner"></span></div></div><p class="msg"></p>`);
        typed(sec.querySelector('.msg'), s.text || '', 0.7);
        loadPhoto(sec.querySelector('.ph'), s.img);
      } else {
        const sec = add('m-text', `<div class="m-num">No.${n}</div><div class="note"><p class="msg"></p></div>`);
        typed(sec.querySelector('.msg'), s.text || '', 0.5);
      }
    });
  }
  const end = add('m-end', '<div class="end-title">Merry Christmas</div><p class="msg"></p><p class="from"></p><div class="btns"><button class="pill" id="again">もう一度見る</button><button class="pill ghost" id="toTop">思い出の最初へ</button></div>');
  typed(end.querySelector('.msg'), d?.ending || '', 1.0);
  const from = S.cfg.from || d?.from || '';
  end.querySelector('.from').textContent = from ? `from ${from}` : '';
  end.querySelector('#again').onclick = replayAll;
  end.querySelector('#toTop').onclick = () => mem.scrollTo({ top: 0, behavior: 'smooth' });
  // 画面に入ったら表示する
  if (memObserver) memObserver.disconnect();
  memObserver = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) e.target.classList.add('in');
  }, { root: mem, threshold: 0.3 });
  mem.querySelectorAll('.m-sec').forEach((s) => memObserver.observe(s));
  mem.classList.remove('hidden');
  requestAnimationFrame(() => mem.classList.add('show'));
}

async function loadPhoto(ph, name) {
  let url = null;
  try { url = await S.photos[name]; } catch {}
  ph.innerHTML = '';
  if (!url) return;
  const img = new Image();
  img.src = url;
  try { await img.decode(); } catch {}
  const ar = Math.max(0.72, Math.min(1.4, (img.naturalWidth || 1) / (img.naturalHeight || 1)));
  ph.style.setProperty('--ar', ar.toFixed(3));
  ph.appendChild(img);
  ph.parentElement.onclick = () => {
    const z = $('#zoom');
    z.querySelector('img').src = url;
    z.classList.add('on');
  };
}

$('#zoom').addEventListener('click', () => $('#zoom').classList.remove('on'));

function replayAll() {
  const mem = $('#mem');
  mem.classList.remove('show');
  setTimeout(() => {
    mem.classList.add('hidden');
    mem.innerHTML = '';
    playIntro(0);
  }, 900);
}
