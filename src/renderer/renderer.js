'use strict';
/* torlink — terminal-feel UI: splash, sidebar, rows, keys.
   Mouse works everywhere too; keys mirror the original TUI. */
const $ = sel => document.querySelector(sel);
const api = window.torlink;

let view = 'splash';           // splash | browse | downloads | seeding | share
let category = '';             // '' | movies | audio | texts | software
let results = [];
let selResult = 0;
const marked = new Set();      // archive identifiers marked with space
let torrents = [];
let selTorrent = null;         // infoHash
let lastQuery = '';

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add('hidden'), 3600);
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function fmtBytes(n) {
  if (!n) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(u.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${(n / 1024 ** i).toFixed(i ? 1 : 0)} ${u[i]}`;
}
function fmtSpeed(n) { return `${fmtBytes(n)}/s`; }
function fmtEta(ms) {
  if (ms == null || !Number.isFinite(ms)) return '—';
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}
function blocks(progress, done) {
  const total = 28;
  const filled = Math.round(Math.min(1, Math.max(0, progress || 0)) * total);
  return `<span class="blocks ${done ? 'done' : ''}"><span class="filled">${'█'.repeat(filled)}</span><span class="empty">${'░'.repeat(total - filled)}</span></span>`;
}
const isMagnetLike = s => /^magnet:\?/i.test(s) || /^[a-f0-9]{40}$/i.test(s) || /^[a-z2-7]{32}$/i.test(s);

// ---------- views / key bar ----------
const KEYBARS = {
  splash: '<b>↵</b> search&nbsp;&nbsp;<b>⇥</b> browse&nbsp;&nbsp;<b>?</b> keys',
  browse: '<b>↑↓</b> Move&nbsp;&nbsp;<b>d</b> Download&nbsp;&nbsp;<b>space</b> Mark&nbsp;&nbsp;<b>y</b> Copy&nbsp;&nbsp;<b>/</b> Search&nbsp;&nbsp;<b>tab</b> Switch&nbsp;&nbsp;<b>?</b> Keys',
  downloads: '<b>p</b> Pause&nbsp;&nbsp;<b>c</b> Cancel&nbsp;&nbsp;<b>e</b> Folder&nbsp;&nbsp;<b>y</b> Copy&nbsp;&nbsp;<b>tab</b> Switch&nbsp;&nbsp;<b>?</b> Keys',
  seeding: '<b>p</b> Pause/Resume&nbsp;&nbsp;<b>y</b> Copy&nbsp;&nbsp;<b>tab</b> Switch&nbsp;&nbsp;<b>?</b> Keys',
  share: '<b>s</b> Share files&nbsp;&nbsp;<b>tab</b> Switch&nbsp;&nbsp;<b>?</b> Keys',
};
function showView(next) {
  view = next;
  $('#splash').classList.toggle('hidden', next !== 'splash');
  $('#app').classList.toggle('hidden', next === 'splash');
  for (const v of ['browse', 'downloads', 'seeding', 'share']) {
    $(`#view-${v}`).classList.toggle('hidden', v !== next);
  }
  document.querySelectorAll('#sideNav .nav-item').forEach(item => {
    const nav = item.dataset.nav;
    const active =
      (next === 'browse' && (nav === (category || 'all'))) ||
      nav === next;
    item.classList.toggle('active', active);
  });
  $('#keybar').innerHTML = KEYBARS[next] || '';
}

// ---------- search (Internet Archive: free / public-domain) ----------
async function search(query) {
  lastQuery = query.trim();
  const label = $('#resultsLabel');
  const empty = $('#resultsEmpty');
  label.textContent = lastQuery ? 'Results' : 'Latest';
  empty.textContent = '· searching…';
  empty.classList.remove('hidden');
  $('#results').innerHTML = '';
  let archiveQuery = lastQuery
    ? `(${lastQuery})`
    : 'title:(sintel OR "big buck bunny" OR "tears of steel" OR "elephants dream" OR "sita sings the blues" OR "night of the living dead")';
  if (category) archiveQuery += ` AND mediatype:${category}`;
  else if (!lastQuery) archiveQuery += ' AND mediatype:movies';
  const params = new URLSearchParams({ q: archiveQuery, rows: '30', page: '1', output: 'json' });
  params.append('sort[]', 'downloads desc');
  ['identifier', 'title', 'creator', 'downloads', 'item_size', 'mediatype', 'year']
    .forEach(f => params.append('fl[]', f));
  try {
    const res = await fetch(`https://archive.org/advancedsearch.php?${params}`);
    if (!res.ok) throw new Error(`search failed (${res.status})`);
    const data = await res.json();
    results = data?.response?.docs || [];
    selResult = 0;
    marked.clear();
    label.textContent = `${lastQuery ? 'Results' : 'Latest'} (${results.length})`;
    empty.textContent = results.length ? '' : '· no results — try another search';
    empty.classList.toggle('hidden', results.length > 0);
    renderResults();
  } catch (err) {
    empty.textContent = `✗ ${err.message || err} — check your connection and press ↵ again`;
  }
}

function srcTag(doc) {
  return { movies: 'MOV', audio: 'AUD', texts: 'TXT', software: 'SW' }[doc.mediatype] || 'IA';
}
function renderResults() {
  $('#results').innerHTML = results.map((doc, i) => `
    <div class="trow row-grid ${i === selResult ? 'selected' : ''}" data-i="${i}" title="${esc(doc.title || doc.identifier)}">
      <span class="pointer">❯</span>
      <span class="num"><span class="mark">${marked.has(doc.identifier) ? '✓ ' : ''}</span>${i + 1}</span>
      <span class="name">${esc(doc.title || doc.identifier)}</span>
      <span class="size r">${doc.item_size ? fmtBytes(doc.item_size) : '—'}</span>
      <span class="dls r">${doc.downloads ? Number(doc.downloads).toLocaleString() : '—'}</span>
      <span class="src">${srcTag(doc)}</span>
    </div>`).join('');
  document.querySelectorAll('#results .trow').forEach(row => {
    row.addEventListener('click', () => { selResult = Number(row.dataset.i); renderResults(); });
    row.addEventListener('dblclick', () => downloadResults([results[Number(row.dataset.i)]]));
  });
  const sel = document.querySelector('#results .trow.selected');
  if (sel) sel.scrollIntoView({ block: 'nearest' });
}

async function downloadResults(docs) {
  const list = docs.filter(Boolean);
  if (!list.length) return;
  toast(list.length > 1 ? `adding ${list.length} downloads…` : 'adding download…');
  let ok = 0;
  for (const doc of list) {
    try {
      await api.addTorrentUrl(
        `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${encodeURIComponent(doc.identifier)}_archive.torrent`);
      ok++;
    } catch (err) {
      toast(`✗ ${doc.title || doc.identifier}: ${err.message || err}`);
    }
  }
  if (ok) {
    marked.clear();
    renderResults();
    showView('downloads');
    toast(`↓ downloading — saved to ~/Downloads/torlink`);
  }
}

// ---------- unified search / magnet box ----------
async function submitQuery(raw) {
  const q = raw.trim();
  if (q && isMagnetLike(q)) {
    toast('adding torrent…');
    try {
      await api.addMagnet(q);
      $('#searchInput').value = '';
      $('#splashInput').value = '';
      showView('downloads');
      toast('↓ downloading — saved to ~/Downloads/torlink');
    } catch (err) { toast(`✗ ${err.message || err}`); }
    return;
  }
  showView('browse');
  $('#searchInput').value = q;
  search(q);
}
function hideKeyboard(input) {
  if (!input) return;
  input.setAttribute('readonly', 'readonly');
  input.blur();
  document.body.focus();
  setTimeout(() => input.removeAttribute('readonly'), 300);
}
for (const id of ['#splashInput', '#searchInput']) {
  $(id).addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); hideKeyboard($(id)); submitQuery($(id).value); }
  });
}
$('#splashForm').addEventListener('submit', e => { e.preventDefault(); hideKeyboard($('#splashInput')); submitQuery($('#splashInput').value); });
$('#searchForm').addEventListener('submit', e => { e.preventDefault(); hideKeyboard($('#searchInput')); submitQuery($('#searchInput').value); });
$('#browseBtn').addEventListener('click', () => { showView('browse'); if (!results.length) search(''); });

// ---------- sidebar ----------
document.querySelectorAll('#sideNav .nav-item').forEach(item => {
  item.addEventListener('click', () => {
    const nav = item.dataset.nav;
    if (['all', 'movies', 'audio', 'texts', 'software'].includes(nav)) {
      category = nav === 'all' ? '' : nav;
      showView('browse');
      search(lastQuery);
    } else {
      showView(nav);
    }
  });
});

// ---------- downloads / seeding ----------
function torrentRow(t, { recent = false } = {}) {
  const pct = Math.round((t.progress || 0) * 100);
  const state = t.paused ? '<span class="state paused">⏸</span>'
    : t.done ? '<span class="state done">✓</span>'
    : '<span class="state">↓</span>';
  const detail = recent
    ? `<div class="bar-line"><span>${fmtBytes(t.length)} · seeding ↑ ${fmtSpeed(t.uploadSpeed)} · •${t.numPeers}</span></div>`
    : `<div class="bar-line">${blocks(t.progress, t.done)}<span>${pct}%&nbsp;&nbsp;${t.paused ? 'paused' : (!t.numPeers && !t.done ? 'finding peers…' : fmtSpeed(t.downloadSpeed))}&nbsp;&nbsp;•${t.numPeers}&nbsp;&nbsp;${t.done ? 'done' : fmtEta(t.timeRemaining)}</span></div>`;
  return `
  <div class="drow ${t.infoHash === selTorrent ? 'selected' : ''}" data-hash="${t.infoHash}">
    <div class="drow-top">
      <span class="pointer">❯</span>${state}
      <span class="name" title="${esc(t.name)}">${esc(t.name)}</span>
      <span class="size">${t.length ? fmtBytes(t.length) : '…'}</span>
      <span class="src">IA</span>
    </div>
    ${detail}
    <div class="row-actions">
      ${t.files.map((f, i) => /\.(mp4|mkv|webm|mov|m4v|avi)$/i.test(f.name)
        ? `<button class="textbtn play-btn" data-act="play" data-hash="${t.infoHash}" data-file="${i}">▶ play while downloading</button>` : '').join('')}
      <button class="textbtn" data-act="pause" data-hash="${t.infoHash}">[p] ${t.paused ? 'resume' : 'pause'}</button>
      <button class="textbtn" data-act="reveal" data-path="${esc(t.files[0] ? `${t.path}/${t.files[0].path}` : t.path)}">[e] folder</button>
      <button class="textbtn" data-act="copy" data-magnet="${esc(t.magnetURI)}">[y] copy magnet</button>
      <button class="textbtn danger" data-act="remove" data-hash="${t.infoHash}">[c] cancel</button>
    </div>
  </div>`;
}

function bindTorrentRows(scope) {
  document.querySelectorAll(`${scope} .drow`).forEach(row => {
    row.addEventListener('click', e => {
      if (e.target.closest('[data-act]')) return;
      selTorrent = row.dataset.hash;
      renderDownloads();
    });
  });
  document.querySelectorAll(`${scope} [data-act]`).forEach(btn => {
    btn.addEventListener('click', () => torrentAction(btn.dataset.act, btn.dataset));
  });
}

async function torrentAction(act, data = {}) {
  const hash = data.hash || selTorrent;
  const t = torrents.find(x => x.infoHash === hash);
  try {
    if (act === 'play') {
      const url = await api.playVideo(hash, Number(data.file || 0));
      showPlayer(url, t ? t.name : 'video');
    }
    if (act === 'pause' && t) await (t.paused ? api.resume(hash) : api.pause(hash));
    if (act === 'reveal') await api.reveal(data.path || (t && t.path));
    if (act === 'copy') { await api.copy(data.magnet || (t && t.magnetURI)); toast('✓ magnet copied'); }
    if (act === 'remove' && t) {
      if (confirm(`Cancel “${t.name}” and delete its downloaded files?`)) {
        await api.remove(hash, true);
        toast('✗ cancelled');
      }
    }
  } catch (err) { toast(`✗ ${err.message || err}`); }
}

function renderDownloads() {
  const active = torrents.filter(t => !t.done);
  const done = torrents.filter(t => t.done);
  $('#totalDown').textContent = fmtSpeed(torrents.reduce((a, t) => a + (t.downloadSpeed || 0), 0));
  $('#totalUp').textContent = fmtSpeed(torrents.reduce((a, t) => a + (t.uploadSpeed || 0), 0));
  $('#dlCount').textContent = active.length ? `(${active.length})` : '';
  $('#seedCount').textContent = done.length ? `(${done.length})` : '';
  if (!selTorrent && torrents.length) selTorrent = (active[0] || done[0]).infoHash;

  $('#downloadsLabel').textContent = `Downloads (${active.length})`;
  $('#downloadsList').innerHTML = active.map(t => torrentRow(t)).join('');
  $('#downloadsEmpty').classList.toggle('hidden', active.length > 0);
  $('#recentWrap').classList.toggle('hidden', done.length === 0);
  $('#recentList').innerHTML = done.map(t => torrentRow(t, { recent: true })).join('');
  bindTorrentRows('#view-downloads');

  $('#seedingLabel').textContent = `Seeding (${done.length})`;
  $('#seedingList').innerHTML = done.map(t => torrentRow(t, { recent: true })).join('');
  $('#seedingEmpty').classList.toggle('hidden', done.length > 0);
  bindTorrentRows('#view-seeding');
}

$('#openFolderBtn').addEventListener('click', () => api.openDownloads());

// ---------- share ----------
async function shareFiles() {
  try {
    const t = await api.seedDialog();
    if (!t) return;
    $('#seedOutput').innerHTML = `
      <p class="dim">✓ seeding <b>${esc(t.name)}</b> — send this magnet to anyone:</p>
      <div class="magnet-out">
        <input type="text" readonly value="${esc(t.magnetURI)}">
        <button class="textbtn" id="copySeedBtn">[y] copy</button>
      </div>`;
    $('#copySeedBtn').addEventListener('click', async () => {
      await api.copy(t.magnetURI);
      toast('✓ magnet copied');
    });
    toast('↑ seeding — keep torlink open while people download');
  } catch (err) { toast(`✗ ${err.message || err}`); }
}
$('#seedBtn').addEventListener('click', shareFiles);

// ---------- drag & drop .torrent ----------
let dragDepth = 0;
window.addEventListener('dragenter', e => { e.preventDefault(); dragDepth++; $('#dropOverlay').classList.remove('hidden'); });
window.addEventListener('dragleave', e => { e.preventDefault(); if (--dragDepth <= 0) { dragDepth = 0; $('#dropOverlay').classList.add('hidden'); } });
window.addEventListener('dragover', e => e.preventDefault());
async function handleDroppedPaths(paths) {
  if (!paths.length) { toast('· drop a .torrent file to add it'); return; }
  try {
    await api.addTorrentPaths(paths);
    showView('downloads');
    toast('↓ downloading');
  } catch (err) { toast(`✗ ${err.message || err}`); }
}
window.addEventListener('drop', e => {
  e.preventDefault();
  dragDepth = 0;
  $('#dropOverlay').classList.add('hidden');
  const paths = [...e.dataTransfer.files]
    .filter(f => f.name.toLowerCase().endsWith('.torrent'))
    .map(f => api.pathForFile(f))
    .filter(Boolean);
  handleDroppedPaths(paths);
});
// Tauri native drag & drop delivers real file paths.
if (api.onDropPaths) api.onDropPaths(handleDroppedPaths);

// ---------- keyboard, like the TUI ----------
document.addEventListener('keydown', e => {
  const typing = /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '');
  if (e.key === '?' && !typing) { $('#helpOverlay').classList.toggle('hidden'); return; }
  if (e.key === 'Escape') {
    if (!$('#helpOverlay').classList.contains('hidden')) { $('#helpOverlay').classList.add('hidden'); return; }
    if (typing) { document.activeElement.blur(); return; }
    if (view !== 'splash') showView('splash');
    return;
  }
  if (view === 'splash') {
    if (e.key === 'Tab') { e.preventDefault(); showView('browse'); if (!results.length) search(''); }
    return;
  }
  if (e.key === '/' && !typing) { e.preventDefault(); $('#searchInput').focus(); $('#searchInput').select(); return; }
  if (typing) return;

  if (view === 'browse') {
    if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); selResult = Math.min(results.length - 1, selResult + 1); renderResults(); }
    if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); selResult = Math.max(0, selResult - 1); renderResults(); }
    if (e.key === ' ') {
      e.preventDefault();
      const doc = results[selResult];
      if (doc) { marked.has(doc.identifier) ? marked.delete(doc.identifier) : marked.add(doc.identifier); renderResults(); }
    }
    if (e.key === 'd' || e.key === 'Enter') {
      const docs = marked.size ? results.filter(r => marked.has(r.identifier)) : [results[selResult]];
      downloadResults(docs);
    }
    if (e.key === 'y' && results[selResult]) {
      api.copy(`https://archive.org/details/${results[selResult].identifier}`);
      toast('✓ link copied');
    }
  }
  if (view === 'downloads' || view === 'seeding') {
    const list = view === 'downloads' ? torrents.filter(t => !t.done).concat(torrents.filter(t => t.done)) : torrents.filter(t => t.done);
    const idx = list.findIndex(t => t.infoHash === selTorrent);
    if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); if (list[idx + 1]) { selTorrent = list[idx + 1].infoHash; renderDownloads(); } }
    if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); if (list[idx - 1]) { selTorrent = list[idx - 1].infoHash; renderDownloads(); } }
    if (e.key === 'p') torrentAction('pause');
    if (e.key === 'c') torrentAction('remove');
    if (e.key === 'e') torrentAction('reveal');
    if (e.key === 'y') torrentAction('copy');
  }
  if (e.key === 's' && view === 'share') shareFiles();
  if (e.key === 'Tab') {
    e.preventDefault();
    const order = ['browse', 'downloads', 'seeding', 'share'];
    showView(order[(order.indexOf(view) + 1) % order.length]);
  }
});

// ---------- live state ----------
api.onState(state => { torrents = state.torrents || []; renderDownloads(); });
api.onNotice(msg => toast(`⚠ ${msg}`));
api.getState().then(state => { torrents = state.torrents || []; renderDownloads(); }).catch(() => {});

showView('splash');
search(''); // preload Latest so browse is instant

// ---------- video player (stream while downloading) ----------
function showPlayer(url, title) {
  document.querySelector('#playerOverlay')?.remove();
  const ov = document.createElement('div');
  ov.id = 'playerOverlay';
  ov.className = 'overlay player-overlay';
  ov.innerHTML = `<div class="player-box">
    <div class="player-head"><span>${esc(title)}</span><button class="textbtn" id="playerClose">✕ close</button></div>
    <video controls autoplay playsinline src="${url}"></video>
    <p class="dim">streaming while downloading — seeking may buffer until pieces arrive</p></div>`;
  document.body.appendChild(ov);
  ov.querySelector('#playerClose').onclick = () => { ov.querySelector('video').pause(); ov.remove(); };
}
