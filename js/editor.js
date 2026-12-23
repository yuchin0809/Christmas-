// 思い出メーカー（管理用ページ）
import {
  randBytes, randId, b64urlEncode, b64urlDecode, bytesToBase64, importKey, passKey,
  encryptBytes, decryptBytes, encryptJSON, decryptJSON,
} from './common.js';
import { makeQRCard } from './qrcard.js';

const $ = (s) => document.querySelector(s);
const LS_KEY = 'xmas-editor-v1';

// ---------- GitHub ----------
function b64Decode(t) {
  const bin = atob(t);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}
class GitHub {
  constructor(token, owner, repo, branch) {
    Object.assign(this, { token, owner, repo, branch });
  }
  async req(method, path, body, raw) {
    const r = await fetch(`https://api.github.com/repos/${this.owner}/${this.repo}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: raw ? 'application/vnd.github.raw' : 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
    if (!r.ok) {
      let msg = '';
      try { msg = (await r.json()).message; } catch {}
      const e = new Error(msg || `HTTP ${r.status}`);
      e.status = r.status;
      throw e;
    }
    if (raw) return new Uint8Array(await r.arrayBuffer());
    return r.status === 204 ? null : r.json();
  }
  // ファイルの中身を取り出す。スマホによって中身がうまく届かないことがあるので、
  // 大きさを確かめて、合わなければ別の取り出し方（git の blob）で取り直す
  async raw(path) {
    let meta;
    try { meta = await this.req('GET', `/contents/${path}?ref=${encodeURIComponent(this.branch)}`); }
    catch (e) { if (e.status === 404) return null; throw e; }
    if (meta.encoding === 'base64' && meta.content) {
      const u = b64Decode(meta.content.replace(/\s/g, ''));
      if (u.length === meta.size) return u;
    }
    const blob = await this.req('GET', `/git/blobs/${meta.sha}`);
    const u = b64Decode(blob.content.replace(/\s/g, ''));
    if (u.length !== meta.size) throw new Error(`データを正しく受け取れませんでした（${u.length}/${meta.size}）`);
    return u;
  }
  async list(path) {
    try { return await this.req('GET', `/contents/${path}?ref=${encodeURIComponent(this.branch)}`); }
    catch (e) { if (e.status === 404) return []; throw e; }
  }
  async commit(files, message, onProgress) {
    const ref = await this.req('GET', `/git/ref/heads/${this.branch}`);
    const base = ref.object.sha;
    const cm = await this.req('GET', `/git/commits/${base}`);
    const tree = [];
    let i = 0;
    for (const f of files) {
      i++;
      if (onProgress) onProgress(i, files.length);
      if (f.delete) { tree.push({ path: f.path, mode: '100644', type: 'blob', sha: null }); continue; }
      const b = await this.req('POST', '/git/blobs', { content: bytesToBase64(f.bytes), encoding: 'base64' });
      tree.push({ path: f.path, mode: '100644', type: 'blob', sha: b.sha });
    }
    const t = await this.req('POST', '/git/trees', { base_tree: cm.tree.sha, tree });
    const c = await this.req('POST', '/git/commits', { message, tree: t.sha, parents: [base] });
    await this.req('PATCH', `/git/refs/heads/${this.branch}`, { sha: c.sha });
  }
}

// ---------- 状態 ----------
let settings = {};
try { settings = JSON.parse(localStorage.getItem(LS_KEY) || '{}'); } catch {}
let gh = null, pkey = null, index = null, cur = null, dirty = false;
let pendingMusic = null, musicUrlCache = null, replaceTarget = null;
let pendingGate = null; // { blob, name } ＝新しい音 / false ＝消す

function saveSettings() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(settings)); } catch {}
}

// ---------- UI ヘルパー ----------
function view(name) {
  for (const v of document.querySelectorAll('.view')) v.classList.toggle('on', v.id === name);
  $('#bar').classList.toggle('on', name === 'vEdit');
  $('#btnLogout').style.display = name === 'vSetup' ? 'none' : '';
  window.scrollTo(0, 0);
}
function busy(msg) {
  $('#busyMsg').textContent = msg || '';
  $('#busy').classList.toggle('on', !!msg);
}
let toastT;
function toast(msg, ms = 3200) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('on'), ms);
}
function errMsg(e) {
  if (e.status === 401) return 'トークンが正しくないか、期限切れです。';
  if (e.status === 403) return 'トークンに書き込みの権限がないみたいです（Contents を Read and write に）。';
  if (e.status === 404) return 'リポジトリが見つかりません。ユーザー名・リポジトリ名・トークンの対象を確認してね。';
  if (e.status === 409 || e.status === 422) return '保存先の状態が変わっていました。もう一度押してみてね。';
  if (e.message === 'Failed to fetch') return 'ネットにつながっていないみたいです。';
  return e.message || String(e);
}
function siteBase() {
  return `https://${settings.owner.toLowerCase()}.github.io/${settings.repo}/`;
}
function setDirty(v = true) {
  dirty = v;
  updateBar();
}
function updateBar() {
  const saved = cur && index.memories.some((m) => m.id === cur.id);
  $('#btnQR').disabled = !saved || dirty;
  $('#btnSave').textContent = dirty || !saved ? '保存する' : '保存済み ✓';
}
window.addEventListener('beforeunload', (e) => {
  if (dirty) { e.preventDefault(); e.returnValue = ''; }
});

// ---------- 接続 ----------
function guessRepo() {
  if (location.hostname.endsWith('.github.io')) {
    return { owner: location.hostname.split('.')[0], repo: location.pathname.split('/')[1] || '' };
  }
  return { owner: 'yuchin0809', repo: 'Christmas-' };
}

async function connect(silent) {
  const token = silent ? settings.token : $('#inToken').value.trim();
  let pass = silent ? settings.pass : $('#inPass').value;
  const owner = silent ? settings.owner : $('#inOwner').value.trim();
  const repo = silent ? settings.repo : $('#inRepo').value.trim();
  if (!token || !pass || !owner || !repo) { $('#setupMsg').textContent = 'すべて入力してね。'; return; }
  if (!silent && pass.length < 6) { $('#setupMsg').textContent = '合言葉は6文字以上にしてね。'; return; }
  $('#setupMsg').textContent = '';
  busy('接続中…');
  try {
    gh = new GitHub(token, owner, repo, '');
    const info = await gh.req('GET', '');
    if (info.permissions && !info.permissions.push) throw Object.assign(new Error(''), { status: 403 });
    gh.owner = info.owner.login;
    gh.repo = info.name;
    gh.branch = info.default_branch;
    busy('データを読み込み中…');
    const salt = `xmas:${gh.owner.toLowerCase()}/${gh.repo.toLowerCase()}`;
    pkey = await passKey(pass, salt);
    const raw = await gh.raw('admin/index.bin');
    if (raw) {
      // 全角で入力された・前後に空白が入った・小文字で入力された、も試す
      const n = pass.normalize('NFKC').trim();
      const tries = [...new Set([pass, n, n.toUpperCase(), n.toLowerCase()])];
      index = null;
      for (const p of tries) {
        const k = p === pass ? pkey : await passKey(p, salt);
        try { index = await decryptJSON(k, raw); pkey = k; pass = p; break; } catch {}
      }
      if (!index) throw new Error(`合言葉が違うみたいです。（確認用：${gh.owner}/${gh.repo}・${gh.branch}・${raw.length}）`);
    } else {
      busy('');
      if (!confirm('まだ保存データがありません。\nこの合言葉で新しく始めますか？')) { view('vSetup'); return; }
      index = { v: 1, siteKey: b64urlEncode(randBytes(16)), config: { from: '', musicStart: 0 }, memories: [] };
    }
    settings = { token, pass, owner: gh.owner, repo: gh.repo };
    saveSettings();
    renderHome();
    view('vHome');
  } catch (e) {
    console.error(e);
    view('vSetup');
    $('#inToken').value = token;
    $('#inOwner').value = owner;
    $('#inRepo').value = repo;
    $('#setupMsg').textContent = errMsg(e);
  } finally {
    busy('');
  }
}

// ---------- ホーム ----------
function renderHome() {
  const c = index.config || {};
  $('#inFrom').value = c.from || '';
  $('#inStart').value = c.musicStart || 0;
  $('#musicName').textContent = pendingMusic ? `${pendingMusic.name}（未保存）` : c.music ? (c.musicName || '設定済み') + ' ✓' : '未設定';
  const gOn = pendingGate ? true : pendingGate === false ? false : !!c.gate;
  $('#gateName').textContent = pendingGate ? `${pendingGate.name}（未保存）` : pendingGate === false ? '消す（未保存）' : c.gate ? (c.gateName || '設定済み') + ' ✓' : '未設定';
  $('#btnGateDel').style.display = gOn ? '' : 'none';
  $('#siteUrl').textContent = siteBase();
  const box = $('#people');
  box.innerHTML = '';
  if (!index.memories.length) {
    box.innerHTML = '<div class="empty">まだ誰もいません。<br>下のボタンから追加してね。</div>';
    return;
  }
  for (const m of index.memories) {
    const row = document.createElement('div');
    row.className = 'person';
    row.innerHTML = `<div class="av"></div><div class="info"><div class="nm"></div><div class="muted"></div></div>
      <button class="btn ghost small" data-a="edit">編集</button><button class="btn gold small" data-a="qr">QR</button>`;
    row.querySelector('.av').textContent = Array.from(m.to || '?')[0];
    row.querySelector('.nm').textContent = `${m.to}へ`;
    row.querySelector('.muted').textContent = `思い出 ${m.count}件・${new Date(m.updated).toLocaleDateString('ja-JP')}`;
    row.querySelector('[data-a=edit]').onclick = () => openEditor(m);
    row.querySelector('[data-a=qr]').onclick = () => showQR(m, 'vHome');
    box.appendChild(row);
  }
}

$('#btnMusic').onclick = () => $('#fileMusic').click();
// 大きい曲は、見る人の読み込みが速くなるように軽くする（モノラル・32kHz）
async function compressAudio(file) {
  const buf = await file.arrayBuffer();
  const AC = window.AudioContext || window.webkitAudioContext;
  const ac = new AC();
  const audio = await new Promise((res, rej) => {
    const p = ac.decodeAudioData(buf, res, rej);
    if (p && p.then) p.then(res, rej);
  });
  try { ac.close(); } catch {}
  const rate = 32000;
  const sec = Math.min(audio.duration, 600);
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const off = new OAC(1, Math.ceil(sec * rate), rate);
  const src = off.createBufferSource();
  src.buffer = audio;
  src.connect(off.destination);
  src.start(0);
  const out = await new Promise((res, rej) => {
    off.oncomplete = (e) => res(e.renderedBuffer);
    const p = off.startRendering();
    if (p && p.then) p.then(res, rej);
  });
  const data = out.getChannelData(0);
  // 音量を整える（割れないように）
  let peak = 0;
  for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  const gain = peak > 0 ? Math.min(1.0 / peak, 1.5) * 0.98 : 1;
  const wav = new DataView(new ArrayBuffer(44 + data.length * 2));
  const w = (o, str) => { for (let i = 0; i < str.length; i++) wav.setUint8(o + i, str.charCodeAt(i)); };
  w(0, 'RIFF'); wav.setUint32(4, 36 + data.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true);
  wav.setUint32(24, rate, true); wav.setUint32(28, rate * 2, true); wav.setUint16(32, 2, true); wav.setUint16(34, 16, true);
  w(36, 'data'); wav.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i++) {
    const v = Math.max(-1, Math.min(1, data[i] * gain));
    wav.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  return new Blob([wav.buffer], { type: 'audio/wav' });
}

$('#fileMusic').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  const MB = 1024 * 1024;
  if (f.size > 120 * MB) { toast('ファイルが大きすぎます（120MBまで）'); return; }
  let file = f;
  if (f.size > 15 * MB) {
    busy('曲を軽くしています…（少し時間がかかります）');
    try {
      const blob = await compressAudio(f);
      file = new File([blob], f.name.replace(/\.[^.]+$/, '') + '.wav', { type: 'audio/wav' });
    } catch (err) {
      console.error(err);
      busy('');
      toast('この曲ファイルは読み込めませんでした。mp3 か m4a で試してね');
      return;
    }
    busy('');
    if (file.size > 45 * MB) { toast('曲が長すぎます（10分くらいまで）'); return; }
  }
  pendingMusic = file;
  musicUrlCache = null;
  const sz = (file.size / MB).toFixed(1);
  $('#musicName').textContent = `${f.name}（${sz}MB・未保存）`;
  toast('「設定を保存」を押すと保存されます');
};

$('#btnSaveCfg').onclick = async () => {
  busy('設定を保存中…');
  try {
    const sk = await importKey(b64urlDecode(index.siteKey));
    const cfg = { ...index.config, from: $('#inFrom').value.trim(), musicStart: Math.max(0, parseFloat($('#inStart').value) || 0) };
    const files = [];
    if (pendingMusic) {
      busy('曲を暗号化中…');
      const name = `music-${randId(8)}.bin`;
      files.push({ path: `assets/${name}`, bytes: await encryptBytes(sk, new Uint8Array(await pendingMusic.arrayBuffer())) });
      if (cfg.music) files.push({ path: `assets/${cfg.music}`, delete: true });
      cfg.music = name;
      cfg.musicType = pendingMusic.type || 'audio/mpeg';
      cfg.musicName = pendingMusic.name;
    }
    if (pendingGate) {
      const name = `gate-${randId(8)}.bin`;
      files.push({ path: `assets/${name}`, bytes: await encryptBytes(sk, new Uint8Array(await pendingGate.blob.arrayBuffer())) });
      if (cfg.gate) files.push({ path: `assets/${cfg.gate}`, delete: true });
      cfg.gate = name;
      cfg.gateType = 'audio/mpeg';
      cfg.gateName = pendingGate.name;
    } else if (pendingGate === false && cfg.gate) {
      files.push({ path: `assets/${cfg.gate}`, delete: true });
      delete cfg.gate; delete cfg.gateType; delete cfg.gateName;
    }
    files.push({ path: 'assets/config.bin', bytes: await encryptJSON(sk, cfg) });
    const next = { ...index, config: cfg, configSaved: true };
    files.push({ path: 'admin/index.bin', bytes: await encryptJSON(pkey, next) });
    busy('アップロード中…');
    await gh.commit(files, 'Update settings', (i, n) => busy(`アップロード中… ${i}/${n}`));
    index = next;
    pendingMusic = null;
    pendingGate = null;
    renderHome();
    toast('設定を保存しました 🎄');
  } catch (e) {
    console.error(e);
    alert('保存できませんでした。\n' + errMsg(e));
  } finally {
    busy('');
  }
};

$('#btnAdd').onclick = () => openEditor(null);
$('#btnLogout').onclick = () => {
  if (dirty && !confirm('保存していない変更があります。移動しますか？')) return;
  if (!confirm('接続設定を開きますか？（この端末に記憶したトークンと合言葉を消します）')) return;
  setDirty(false);
  settings = { owner: settings.owner, repo: settings.repo };
  saveSettings();
  location.reload();
};

// ---------- 編集 ----------
async function openEditor(m) {
  if (!m) {
    cur = { id: randId(10), key: b64urlEncode(randBytes(16)), to: '', password: '', hint: '', opening: '', ending: '', slides: [], origImgs: [] };
  } else {
    busy('読み込み中…');
    try {
      const key = await importKey(b64urlDecode(m.key));
      const raw = await gh.raw(`memories/${m.id}/data.bin`);
      if (!raw) throw new Error('データが見つかりません');
      const d = await decryptJSON(key, raw);
      let done = 0;
      const slides = await Promise.all((d.slides || []).map(async (s) => {
        let url = null;
        if (s.img) {
          const b = await gh.raw(`memories/${m.id}/${s.img}`);
          if (b) url = URL.createObjectURL(new Blob([await decryptBytes(key, b)], { type: 'image/jpeg' }));
          busy(`写真を読み込み中… ${++done}`);
        }
        return { text: s.text || '', img: s.img || null, blob: null, url };
      }));
      cur = { id: m.id, key: m.key, to: d.to || '', password: d.password || '', hint: d.hint || '', opening: d.opening || '', ending: d.ending || '', slides, origImgs: slides.map((s) => s.img).filter(Boolean) };
    } catch (e) {
      console.error(e);
      alert('読み込めませんでした。\n' + errMsg(e));
      return;
    } finally {
      busy('');
    }
  }
  $('#inTo').value = cur.to;
  $('#inOpening').value = cur.opening;
  $('#inEnding').value = cur.ending;
  renderSlides();
  setDirty(false);
  view('vEdit');
}

for (const [id, k] of [['#inTo', 'to'], ['#inOpening', 'opening'], ['#inEnding', 'ending']]) {
  $(id).addEventListener('input', (e) => { cur[k] = e.target.value; setDirty(); });
}

function renderSlides() {
  const box = $('#slides');
  box.innerHTML = '';
  if (!cur.slides.length) {
    box.innerHTML = '<div class="empty" style="padding-bottom:14px">「＋ 写真を追加」から思い出の写真を選んでね。</div>';
  }
  cur.slides.forEach((s, i) => {
    const el = document.createElement('div');
    el.className = 'slide-card';
    el.innerHTML = `<div class="top"><div class="thumb"></div><div style="flex:1;min-width:0">
      <div class="num">${i + 1}枚目</div><textarea placeholder="${s.url ? 'この写真の思い出を書いてね' : 'メッセージを書いてね'}"></textarea></div></div>
      <div class="tools"><button class="btn ghost small" data-a="up">↑</button><button class="btn ghost small" data-a="down">↓</button>
      <button class="btn ghost small" data-a="photo">${s.url ? '写真を変更' : '写真を付ける'}</button><button class="btn ghost small" data-a="del" style="color:var(--red)">削除</button></div>`;
    const th = el.querySelector('.thumb');
    if (s.url) th.style.backgroundImage = `url("${s.url}")`;
    else th.textContent = '文字だけ';
    th.onclick = () => pickReplace(i);
    const ta = el.querySelector('textarea');
    ta.value = s.text;
    ta.addEventListener('input', () => { s.text = ta.value; setDirty(); });
    el.querySelector('[data-a=up]').onclick = () => move(i, -1);
    el.querySelector('[data-a=down]').onclick = () => move(i, 1);
    el.querySelector('[data-a=photo]').onclick = () => pickReplace(i);
    el.querySelector('[data-a=del]').onclick = () => {
      if ((s.text || s.url) && !confirm(`${i + 1}枚目を削除しますか？`)) return;
      cur.slides.splice(i, 1);
      renderSlides();
      setDirty();
    };
    box.appendChild(el);
  });
}

function move(i, d) {
  const j = i + d;
  if (j < 0 || j >= cur.slides.length) return;
  [cur.slides[i], cur.slides[j]] = [cur.slides[j], cur.slides[i]];
  renderSlides();
  setDirty();
}

function pickReplace(i) {
  replaceTarget = i;
  $('#fileReplace').click();
}

async function compressImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const max = 1440;
    const sc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * sc), h = Math.round(img.naturalHeight * sc);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.84));
    if (!blob) throw new Error('画像を変換できませんでした');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

$('#btnAddPhotos').onclick = () => $('#filePhotos').click();
$('#filePhotos').onchange = async (e) => {
  const files = Array.from(e.target.files || []);
  e.target.value = '';
  if (!files.length) return;
  let n = 0;
  for (const f of files) {
    busy(`写真を準備中… ${++n}/${files.length}`);
    try {
      const blob = await compressImage(f);
      cur.slides.push({ text: '', img: null, blob, url: URL.createObjectURL(blob) });
    } catch (err) {
      console.error(err);
      toast(`${f.name} は読み込めませんでした`);
    }
  }
  busy('');
  renderSlides();
  setDirty();
};
$('#fileReplace').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f || replaceTarget === null) return;
  busy('写真を準備中…');
  try {
    const blob = await compressImage(f);
    const s = cur.slides[replaceTarget];
    s.blob = blob;
    s.img = null;
    s.url = URL.createObjectURL(blob);
    renderSlides();
    setDirty();
  } catch (err) {
    toast('この写真は読み込めませんでした');
  } finally {
    busy('');
  }
};
$('#btnAddText').onclick = () => {
  cur.slides.push({ text: '', img: null, blob: null, url: null });
  renderSlides();
  setDirty();
  const tas = document.querySelectorAll('#slides textarea');
  tas[tas.length - 1]?.focus();
};

$('#btnBack').onclick = () => {
  if (dirty && !confirm('保存していない変更があります。一覧に戻りますか？')) return;
  setDirty(false);
  renderHome();
  view('vHome');
};

$('#btnSave').onclick = saveMemory;

async function saveMemory() {
  if (!cur.to.trim()) { toast('相手の名前を入れてね'); $('#inTo').focus(); return; }
  busy('保存の準備中…');
  try {
    const key = await importKey(b64urlDecode(cur.key));
    const files = [];
    const newNames = new Map();
    for (const s of cur.slides) {
      if (s.blob) {
        const name = `p-${randId(8)}.bin`;
        newNames.set(s, name);
        files.push({ path: `memories/${cur.id}/${name}`, bytes: await encryptBytes(key, new Uint8Array(await s.blob.arrayBuffer())) });
      }
    }
    const slidesOut = cur.slides.map((s) => ({ text: s.text.trim(), img: newNames.get(s) || s.img || null }));
    const keep = new Set(slidesOut.map((s) => s.img).filter(Boolean));
    for (const old of cur.origImgs) if (!keep.has(old)) files.push({ path: `memories/${cur.id}/${old}`, delete: true });
    const data = {
      v: 1, to: cur.to.trim(), opening: cur.opening.trim(), ending: cur.ending.trim(), slides: slidesOut,
      siteKey: index.siteKey, from: index.config?.from || '',
    };
    files.push({ path: `memories/${cur.id}/data.bin`, bytes: await encryptJSON(key, data) });
    const entry = { id: cur.id, key: cur.key, to: data.to, count: slidesOut.length, updated: Date.now() };
    const mems = index.memories.filter((m) => m.id !== cur.id);
    const pos = index.memories.findIndex((m) => m.id === cur.id);
    if (pos >= 0) mems.splice(pos, 0, entry); else mems.push(entry);
    const next = { ...index, memories: mems };
    if (!index.configSaved) {
      const sk = await importKey(b64urlDecode(index.siteKey));
      files.push({ path: 'assets/config.bin', bytes: await encryptJSON(sk, index.config || {}) });
      next.configSaved = true;
    }
    files.push({ path: 'admin/index.bin', bytes: await encryptJSON(pkey, next) });
    await gh.commit(files, 'Update memories', (i, n) => busy(`アップロード中… ${i}/${n}`));
    // 成功したら反映
    for (const s of cur.slides) {
      if (newNames.has(s)) { s.img = newNames.get(s); s.blob = null; }
    }
    cur.origImgs = [...keep];
    index = next;
    setDirty(false);
    toast('保存しました！「QRコードを作る」が押せるようになりました 🎁', 4200);
  } catch (e) {
    console.error(e);
    alert('保存できませんでした。\n' + errMsg(e));
  } finally {
    busy('');
  }
}

$('#btnDelete').onclick = async () => {
  const saved = index.memories.some((m) => m.id === cur.id);
  if (!confirm(`「${cur.to || '名前なし'}」を削除しますか？\n（元に戻せません）`)) return;
  if (!saved) { setDirty(false); renderHome(); view('vHome'); return; }
  busy('削除中…');
  try {
    const list = await gh.list(`memories/${cur.id}`);
    const files = (Array.isArray(list) ? list : []).map((f) => ({ path: f.path, delete: true }));
    const next = { ...index, memories: index.memories.filter((m) => m.id !== cur.id) };
    files.push({ path: 'admin/index.bin', bytes: await encryptJSON(pkey, next) });
    await gh.commit(files, 'Remove memory');
    index = next;
    setDirty(false);
    renderHome();
    view('vHome');
    toast('削除しました');
  } catch (e) {
    alert('削除できませんでした。\n' + errMsg(e));
  } finally {
    busy('');
  }
};

// ---------- プレビュー ----------
async function getMusicUrl() {
  if (pendingMusic) return URL.createObjectURL(pendingMusic);
  if (musicUrlCache) return musicUrlCache;
  const c = index.config || {};
  if (!c.music) return null;
  const raw = await gh.raw(`assets/${c.music}`);
  if (!raw) return null;
  const sk = await importKey(b64urlDecode(index.siteKey));
  musicUrlCache = URL.createObjectURL(new Blob([await decryptBytes(sk, raw)], { type: c.musicType || 'audio/mpeg' }));
  return musicUrlCache;
}

$('#btnPreview').onclick = async () => {
  busy('プレビューを準備中…');
  let musicUrl = null;
  try { musicUrl = await getMusicUrl(); } catch (e) { console.warn(e); }
  busy('');
  const photos = {};
  const slides = cur.slides.map((s, i) => {
    if (s.url) photos[`s${i}`] = s.url;
    return { text: s.text, img: s.url ? `s${i}` : null };
  });
  const payload = {
    type: 'xmas-preview',
    data: { to: cur.to || '（名前）', opening: cur.opening, ending: cur.ending, slides },
    cfg: { from: $('#inFrom').value.trim() || index.config?.from || '', musicStart: index.config?.musicStart || 0 },
    musicUrl, photos,
  };
  const onMsg = (e) => {
    if (e.origin !== location.origin || e.data?.type !== 'xmas-ready') return;
    e.source.postMessage(payload, location.origin);
  };
  window.addEventListener('message', onMsg);
  $('#pv').classList.add('on');
  // 古いページが残らないよう、毎回ちがうURLで開く
  $('#pvFrame').src = 'index.html?pv=' + Date.now() + '#preview';
  $('#btnPvClose').onclick = () => {
    window.removeEventListener('message', onMsg);
    $('#pvFrame').src = 'about:blank';
    $('#pv').classList.remove('on');
  };
};

// ---------- QR ----------
let qrCanvas = null, qrBack = 'vHome', qrEntry = null;

$('#btnQR').onclick = () => {
  const m = index.memories.find((x) => x.id === cur.id);
  if (m) showQR(m, 'vEdit');
};

async function showQR(m, back) {
  qrBack = back;
  qrEntry = m;
  busy('QRコードを作成中…');
  try {
    const url = `${siteBase()}#${m.id}.${m.key}`;
    qrCanvas = await makeQRCard(url, m.to);
    $('#qrImg').src = qrCanvas.toDataURL('image/png');
    $('#qrTitle').textContent = `${m.to}へのQRコード`;
    $('#qrUrl').textContent = url;
    $('#btnShare').style.display = navigator.canShare ? '' : 'none';
    view('vQR');
  } catch (e) {
    console.error(e);
    alert('QRコードを作れませんでした。\n' + (e.message || e));
  } finally {
    busy('');
  }
}

$('#btnQrBack').onclick = () => {
  if (qrBack === 'vHome') renderHome();
  view(qrBack);
};
$('#btnDl').onclick = () => {
  const a = document.createElement('a');
  a.href = qrCanvas.toDataURL('image/png');
  a.download = `QR_${qrEntry.to}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
};
$('#btnShare').onclick = async () => {
  try {
    const blob = await new Promise((r) => qrCanvas.toBlob(r, 'image/png'));
    const file = new File([blob], `QR_${qrEntry.to}.png`, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] });
    else toast('この端末では共有できません。「画像を保存」を使ってね');
  } catch (e) {
    if (e.name !== 'AbortError') toast('共有できませんでした');
  }
};
$('#btnCopy').onclick = async () => {
  try { await navigator.clipboard.writeText($('#qrUrl').textContent); toast('コピーしました'); }
  catch { toast('コピーできませんでした'); }
};
$('#btnOpen').onclick = () => window.open($('#qrUrl').textContent, '_blank', 'noopener');

// ---------- 起動 ----------
$('#btnConnect').onclick = () => connect(false);
(function init() {
  const g = guessRepo();
  $('#inOwner').value = settings.owner || g.owner;
  $('#inRepo').value = settings.repo || g.repo;
  if (settings.token && settings.pass && settings.owner && settings.repo) connect(true);
  else view('vSetup');
})();

// 合言葉を表示する
$('#showPass').onchange = (e) => { $('#inPass').type = e.target.checked ? 'text' : 'password'; };

// ---------- YUVANT の音（動画からでも音だけ取り出して、軽いMP3にする） ----------
let lameP = null;
function loadLame() {
  if (!lameP) {
    lameP = new Promise((res, rej) => {
      const sc = document.createElement('script');
      sc.src = 'js/vendor/lamejs/lame.min.js';
      sc.onload = () => res(window.lamejs);
      sc.onerror = () => { lameP = null; rej(new Error('変換の部品を読み込めませんでした')); };
      document.head.appendChild(sc);
    });
  }
  return lameP;
}

async function extractToMp3(file, onProgress) {
  const lame = await loadLame();
  const buf = await file.arrayBuffer();
  const AC = window.AudioContext || window.webkitAudioContext;
  const ac = new AC();
  let audio;
  try {
    audio = await new Promise((res, rej) => {
      const p = ac.decodeAudioData(buf, res, rej);
      if (p && p.then) p.then(res, rej);
    });
  } finally { try { ac.close(); } catch {} }
  // モノラル・32kHz にまとめる（最大10分）
  const rate = 32000;
  const sec = Math.min(audio.duration, 600);
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const off = new OAC(1, Math.ceil(sec * rate), rate);
  const src = off.createBufferSource();
  src.buffer = audio;
  src.connect(off.destination);
  src.start(0);
  const out = await new Promise((res, rej) => {
    off.oncomplete = (e) => res(e.renderedBuffer);
    const p = off.startRendering();
    if (p && p.then) p.then(res, rej);
  });
  let data = out.getChannelData(0);
  // 前後の無音を切る（ループのつなぎ目に間ができないように）
  const TH = 0.004;
  let a = 0, b = data.length;
  while (a < b && Math.abs(data[a]) < TH) a++;
  while (b > a && Math.abs(data[b - 1]) < TH) b--;
  if (b - a < rate) throw new Error('音が入っていないみたいです');
  data = data.subarray(a, b);
  // 音量をそろえる（割れないように）
  let peak = 0;
  for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  const gain = peak > 0 ? Math.min(1 / peak, 2) * 0.97 : 1;
  const pcm = new Int16Array(data.length);
  for (let i = 0; i < data.length; i++) {
    const v = Math.max(-1, Math.min(1, data[i] * gain));
    pcm[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
  }
  // つなぎ目のプツッという音を防ぐため、最初と最後をごく短くなじませる
  const F = Math.min(Math.floor(rate * 0.03), pcm.length >> 2);
  for (let i = 0; i < F; i++) { const k = i / F; pcm[i] *= k; pcm[pcm.length - 1 - i] *= k; }
  const enc = new lame.Mp3Encoder(1, rate, 96);
  const parts = [];
  const STEP = 1152 * 40;
  for (let i = 0; i < pcm.length; i += STEP) {
    const m = enc.encodeBuffer(pcm.subarray(i, i + STEP));
    if (m.length) parts.push(new Uint8Array(m));
    onProgress && onProgress(i / pcm.length);
    await new Promise((r) => setTimeout(r, 0));
  }
  const end = enc.flush();
  if (end.length) parts.push(new Uint8Array(end));
  return { blob: new Blob(parts, { type: 'audio/mpeg' }), sec: data.length / rate };
}

$('#btnGate').onclick = () => $('#fileGate').click();
$('#fileGate').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  const MB = 1024 * 1024;
  const HOWTO = '\n\n【かんたんな方法】\n「ショートカット」アプリで動画を音声（m4a）にしてから、その m4a を選んでね。';
  // iPhoneは大きい動画を丸ごと読み込むとページが落ちてしまうので、先に止める
  const isVideo = /^video\//.test(f.type) || /\.(mov|mp4|m4v)$/i.test(f.name || '');
  if (isVideo && f.size > 60 * MB) { alert(`動画が大きすぎて、スマホでは音を取り出せません（${(f.size / MB).toFixed(0)}MB）。` + HOWTO); return; }
  if (f.size > 200 * MB) { toast('ファイルが大きすぎます（200MBまで）'); return; }
  busy('音だけを取り出しています…');
  try {
    const job = extractToMp3(f, (v) => busy(`音を軽くしています… ${Math.round(v * 100)}%`));
    const limit = new Promise((_, rej) => setTimeout(() => rej(new Error('時間がかかりすぎました')), 120000));
    const { blob, sec } = await Promise.race([job, limit]);
    const base = (f.name || 'sound').replace(/\.[^.]+$/, '');
    pendingGate = { blob, name: `${base}.mp3（${Math.round(sec)}秒・${(blob.size / MB).toFixed(1)}MB）` };
    renderHome();
    toast('「設定を保存」を押すと保存されます');
  } catch (err) {
    console.error(err);
    alert('音を取り出せませんでした。' + (err.message ? `（${err.message}）` : '') + HOWTO);
  } finally {
    busy('');
  }
};
$('#btnGateDel').onclick = () => {
  if (!confirm('YUVANTの音を消しますか？（「設定を保存」で確定します）')) return;
  pendingGate = index.config?.gate ? false : null;
  renderHome();
};
