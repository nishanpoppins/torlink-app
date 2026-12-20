// torlink for Mac — main process.
// Owns the real torrent engine (WebTorrent over TCP/UDP, like a desktop
// client) and exposes a small, safe API to the window via preload.cjs.
import { app, BrowserWindow, dialog, ipcMain, shell, clipboard, Menu } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import WebTorrent from 'webtorrent';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let win = null;
const client = new WebTorrent();
const downloadDir = () => {
  const dir = path.join(app.getPath('downloads'), 'torlink');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};

// Remember added magnets so downloads come back after a restart.
const stateFile = () => path.join(app.getPath('userData'), 'torrents.json');
function loadSaved() {
  try { return JSON.parse(fs.readFileSync(stateFile(), 'utf8')); } catch { return []; }
}
function saveState() {
  const magnets = client.torrents.map(t => t.magnetURI).filter(Boolean);
  try { fs.writeFileSync(stateFile(), JSON.stringify(magnets)); } catch { /* non-fatal */ }
}

function serialize(t) {
  return {
    infoHash: t.infoHash,
    name: t.name || 'Fetching details…',
    magnetURI: t.magnetURI,
    progress: t.progress || 0,
    downloaded: t.downloaded || 0,
    uploaded: t.uploaded || 0,
    length: t.length || 0,
    downloadSpeed: t.downloadSpeed || 0,
    uploadSpeed: t.uploadSpeed || 0,
    numPeers: t.numPeers || 0,
    timeRemaining: Number.isFinite(t.timeRemaining) ? t.timeRemaining : null,
    done: !!t.done,
    paused: !!t.paused,
    seeding: !!t.done && !t.paused,
    path: t.path || downloadDir(),
    files: (t.files || []).map(f => ({ name: f.name, path: f.path, length: f.length, progress: f.progress || 0 })),
  };
}

function pushState() {
  if (!win || win.isDestroyed()) return;
  win.webContents.send('state', {
    torrents: client.torrents.map(serialize),
    downloadSpeed: client.downloadSpeed || 0,
    uploadSpeed: client.uploadSpeed || 0,
    downloadDir: downloadDir(),
  });
}

function wireTorrent(t) {
  t.on('ready', () => { pushState(); saveState(); });
  t.on('done', () => { pushState(); saveState(); });
  t.on('error', err => {
    if (win && !win.isDestroyed()) win.webContents.send('notice', `Torrent problem: ${err.message || err}`);
    pushState();
  });
  pushState();
}

function addTorrentId(id) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const t = client.add(id, { path: downloadDir() }, torrent => {
      if (!settled) { settled = true; resolve(serialize(torrent)); }
    });
    wireTorrent(t);
    t.on('error', err => { if (!settled) { settled = true; reject(err); } });
    // Metadata can take a while with few peers; don't block the UI forever.
    setTimeout(() => { if (!settled) { settled = true; resolve(serialize(t)); } }, 8000);
  });
}

const TRACKERS = [
  'udp://tracker.opentrackr.org:1337/announce',
  'udp://open.stealth.si:80/announce',
  'udp://tracker.torrent.eu.org:451/announce',
];

function normalizeMagnet(input) {
  const s = String(input || '').trim();
  if (s.startsWith('magnet:?')) return s;
  if (/^[a-fA-F0-9]{40}$/.test(s) || /^[a-zA-Z2-7]{32}$/.test(s)) {
    const tr = TRACKERS.map(t => `&tr=${encodeURIComponent(t)}`).join('');
    return `magnet:?xt=urn:btih:${s}${tr}`;
  }
  return null;
}

function createWindow() {
  win = new BrowserWindow({
    width: 1120,
    height: 780,
    minWidth: 860,
    minHeight: 600,
    title: 'torlink',
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#0a0810',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu' },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
  ]));
  createWindow();
  // Restore previous downloads (they resume where they left off).
  for (const magnet of loadSaved()) {
    try { wireTorrent(client.add(magnet, { path: downloadDir() })); } catch { /* skip bad entry */ }
  }
  setInterval(pushState, 1000);
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => { saveState(); client.destroy(); });

// ---- IPC API used by the window ----
ipcMain.handle('add-magnet', async (_e, input) => {
  const magnet = normalizeMagnet(input);
  if (!magnet) throw new Error('That does not look like a magnet link or infohash.');
  return addTorrentId(magnet);
});

ipcMain.handle('add-torrent-url', async (_e, url) => {
  if (!/^https:\/\//.test(String(url))) throw new Error('Only https torrent links are supported.');
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not fetch the .torrent file (${res.status}).`);
  const buf = Buffer.from(await res.arrayBuffer());
  return addTorrentId(buf);
});

ipcMain.handle('open-torrent-dialog', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: 'Open .torrent files',
    filters: [{ name: 'Torrent files', extensions: ['torrent'] }],
    properties: ['openFile', 'multiSelections'],
  });
  if (canceled) return [];
  const out = [];
  for (const p of filePaths) out.push(await addTorrentId(fs.readFileSync(p)));
  return out;
});

ipcMain.handle('add-torrent-paths', async (_e, paths) => {
  const out = [];
  for (const p of paths || []) {
    if (String(p).toLowerCase().endsWith('.torrent')) out.push(await addTorrentId(fs.readFileSync(p)));
  }
  return out;
});

ipcMain.handle('seed-dialog', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: 'Choose files to share',
    properties: ['openFile', 'multiSelections'],
  });
  if (canceled || !filePaths.length) return null;
  return new Promise((resolve, reject) => {
    const t = client.seed(filePaths, torrent => resolve(serialize(torrent)));
    wireTorrent(t);
    t.on('error', reject);
  });
});

function findTorrent(infoHash) {
  return client.torrents.find(t => t.infoHash === infoHash);
}

ipcMain.handle('pause', (_e, infoHash) => { findTorrent(infoHash)?.pause(); pushState(); });
ipcMain.handle('resume', (_e, infoHash) => { findTorrent(infoHash)?.resume(); pushState(); });
ipcMain.handle('remove', async (_e, infoHash, deleteFiles) => {
  const t = findTorrent(infoHash);
  if (!t) return;
  const files = (t.files || []).map(f => path.join(t.path || downloadDir(), f.path));
  await new Promise(resolve => client.remove(t, resolve));
  if (deleteFiles) {
    for (const f of files) { try { fs.rmSync(f, { force: true }); } catch { /* ignore */ } }
  }
  saveState();
  pushState();
});
ipcMain.handle('reveal', (_e, filePath) => {
  const target = filePath && fs.existsSync(filePath) ? filePath : downloadDir();
  shell.showItemInFolder(target);
});
ipcMain.handle('open-downloads', () => shell.openPath(downloadDir()));
ipcMain.handle('copy', (_e, text) => clipboard.writeText(String(text || '')));
ipcMain.handle('get-state', () => ({
  torrents: client.torrents.map(serialize),
  downloadSpeed: client.downloadSpeed || 0,
  uploadSpeed: client.uploadSpeed || 0,
  downloadDir: downloadDir(),
}));
