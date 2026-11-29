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
(async function init() {
  let res;
  const threeP = load3D();
  try {
    res = await load();
    PR.set('data', 1);
    PR.set('music', 1);
  } catch (e) {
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
  const render = () => { b.innerHTML = S.audio.muted ? ICON_OFF : ICON_ON; };
  render();
  b.onclick = (e) => { e.stopPropagation(); S.audio.muted = !S.audio.muted; if (!S.audio.muted && S.audio.paused) S.audio.play().catch(() => {}); render(); };
}

async function open() {
  if (S.opened) return;
  S.opened = true;
  if (S.audio) {
    try { S.audio.currentTime = S.cfg.musicStart || 0; } catch {}
    S.audio.play().catch(() => {});
    setupSound();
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

// ---------- 思い出のスライド ----------
const M = { slides: [], i: 0, timer: null, remain: 0, started: 0, holdT: null, paused: false };

function buildSlides() {
  const d = S.data;
  const list = [];
  if (d) {
    list.push({ type: 'opening', text: d.opening || '' });
    for (const s of d.slides || []) {
      if (!s.img && !(s.text || '').trim()) continue;
      list.push({ type: s.img ? 'photo' : 'text', text: s.text || '', img: s.img });
    }
  }
  list.push({ type: 'ending', text: d?.ending || '' });
  return list;
}

function charLen(t) { return Array.from(t || '').length; }

function durationOf(s) {
  const n = charLen(s.text);
  if (s.type === 'opening') return Math.min(12000, 4200 + n * 90);
  if (s.type === 'photo') return Math.min(16000, 5200 + n * 110);
  if (s.type === 'text') return Math.min(16000, 3800 + n * 120);
  return 0;
}

function typed(el, text, delay = 0) {
  const chars = Array.from(text || '');
  const step = Math.min(0.055, 2.6 / Math.max(1, chars.length));
  chars.forEach((c, i) => {
    if (c === '\n') { el.appendChild(document.createElement('br')); return; }
    const sp = document.createElement('span');
    sp.textContent = c;
    sp.style.animationDelay = `${delay + i * step}s`;
    el.appendChild(sp);
  });
}

function startMemories() {
  M.slides = buildSlides();
  M.i = 0;
  const mem = $('#mem');
  mem.classList.remove('hidden');
  requestAnimationFrame(() => mem.classList.add('show'));
  const bars = $('#bars');
  bars.innerHTML = '';
  M.slides.forEach(() => { const b = document.createElement('div'); b.className = 'bar'; b.innerHTML = '<i></i>'; bars.appendChild(b); });
  bars.style.display = M.slides.length > 1 ? '' : 'none';
  show(0);
}

function setBars() {
  const bars = $('#bars').children;
  for (let k = 0; k < bars.length; k++) {
    bars[k].className = 'bar' + (k < M.i ? ' done' : k === M.i && M.slides[k].type !== 'ending' ? ' cur' : k === M.i ? ' done' : '');
  }
}

async function show(i) {
  clearTimeout(M.timer);
  M.i = i;
  M.paused = false;
  const mem = $('#mem');
  mem.classList.remove('paused');
  const s = M.slides[i];
  mem.classList.toggle('ending', s.type === 'ending');
  const stage = $('#stage');
  for (const old of stage.children) { old.classList.add('leave'); setTimeout(() => old.remove(), 700); }
  const el = document.createElement('div');
  el.className = `slide slide-${s.type}`;
  const dur = durationOf(s);
  const bg = $('#bgphoto');

  if (s.type === 'opening') {
    el.innerHTML = '<div class="deco">✦ ✦ ✦</div><h1 class="to"></h1><p class="msg"></p>';
    el.querySelector('.to').textContent = `${S.data.to || ''}へ`;
    typed(el.querySelector('.msg'), s.text, 0.9);
    bg.classList.remove('show');
  } else if (s.type === 'photo') {
    const tilt = (Math.random() * 5 - 2.5).toFixed(2);
    el.innerHTML = `<div class="polaroid" style="--tilt:${tilt}deg"><div class="ph"><span class="spinner"></span></div></div><p class="msg"></p>`;
    typed(el.querySelector('.msg'), s.text, 0.8);
  } else if (s.type === 'text') {
    el.innerHTML = '<div class="note"><p class="msg"></p></div>';
    typed(el.querySelector('.msg'), s.text, 0.5);
    bg.classList.remove('show');
  } else {
    el.innerHTML = '<div class="end-title">Merry Christmas</div><p class="msg"></p><p class="from"></p><div class="btns"><button class="pill" id="again">もう一度見る</button><button class="pill ghost" id="againMem">思い出だけ見る</button></div>';
    typed(el.querySelector('.msg'), s.text, 1.0);
    const from = S.cfg.from || S.data?.from || '';
    el.querySelector('.from').textContent = from ? `from ${from}` : '';
    el.querySelector('#again').onclick = replayAll;
    el.querySelector('#againMem').onclick = () => show(0);
    bg.classList.remove('show');
  }
  stage.appendChild(el);
  setBars();

  if (s.type === 'photo') {
    const ph = el.querySelector('.ph');
    let url = null;
    try { url = await S.photos[s.img]; } catch {}
    if (M.i !== i) return;
    if (url) {
      const img = new Image();
      img.src = url;
      try { await img.decode(); } catch {}
      if (M.i !== i) return;
      const ar = Math.max(0.75, Math.min(1.34, (img.naturalWidth || 1) / (img.naturalHeight || 1)));
      ph.style.setProperty('--ar', ar.toFixed(3));
      ph.style.setProperty('--dur', `${dur + 1500}ms`);
      ph.style.setProperty('--kx', `${(Math.random() * 6 - 3).toFixed(1)}%`);
      ph.style.setProperty('--ky', `${(Math.random() * 6 - 3).toFixed(1)}%`);
      ph.innerHTML = '';
      ph.appendChild(img);
      bg.style.backgroundImage = `url("${url}")`;
      bg.classList.add('show');
    } else {
      ph.innerHTML = '';
    }
  }
  if (dur > 0) {
    const bar = $('#bars').children[i];
    bar.style.setProperty('--d', `${dur}ms`);
    // アニメーションをリセット
    const fill = bar.firstElementChild;
    fill.style.animation = 'none';
    void fill.offsetWidth;
    fill.style.animation = '';
    M.remain = dur;
    M.started = performance.now();
    M.timer = setTimeout(next, dur);
  }
}

function next() { if (M.i < M.slides.length - 1) show(M.i + 1); }
function prev() { show(Math.max(0, M.i - 1)); }

function pause() {
  if (M.paused || !M.remain) return;
  M.paused = true;
  clearTimeout(M.timer);
  M.remain -= performance.now() - M.started;
  $('#mem').classList.add('paused');
}
function resume() {
  if (!M.paused) return;
  M.paused = false;
  $('#mem').classList.remove('paused');
  M.started = performance.now();
  M.timer = setTimeout(next, Math.max(200, M.remain));
}

for (const [id, fn] of [['#tapPrev', prev], ['#tapNext', next]]) {
  const z = $(id);
  let down = 0;
  z.addEventListener('pointerdown', () => { down = performance.now(); M.holdT = setTimeout(pause, 260); });
  z.addEventListener('pointerup', () => {
    clearTimeout(M.holdT);
    if (performance.now() - down < 260) fn();
    else resume();
  });
  z.addEventListener('pointercancel', () => { clearTimeout(M.holdT); resume(); });
  z.addEventListener('contextmenu', (e) => e.preventDefault());
}

function replayAll() {
  clearTimeout(M.timer);
  const mem = $('#mem');
  mem.classList.remove('show');
  setTimeout(() => {
    mem.classList.add('hidden');
    $('#stage').innerHTML = '';
    $('#bgphoto').classList.remove('show');
    playIntro(0);
  }, 900);
}
