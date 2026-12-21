'use strict';
/* Tauri bridge: exposes the window.torlink API to the UI,
   backed by Rust commands (src-tauri/src/lib.rs). */
(function () {
  const invoke = window.__TAURI__.core.invoke;
  const listen = window.__TAURI__.event.listen;
  const dropHandlers = [];

  window.torlink = {
    addMagnet: input => invoke('add_magnet', { input }),
    addTorrentUrl: url => invoke('add_torrent_url', { url }),
    openTorrentDialog: () => invoke('open_torrent_dialog'),
    addTorrentPaths: paths => invoke('add_torrent_paths', { paths }),
    seedDialog: () => invoke('seed_dialog'),
    playVideo: (infoHash, fileId) => invoke('play_video', { infoHash, fileId }),
    pause: infoHash => invoke('pause', { infoHash }),
    resume: infoHash => invoke('resume', { infoHash }),
    remove: (infoHash, deleteFiles) => invoke('remove', { infoHash, deleteFiles }),
    reveal: filePath => invoke('reveal', { filePath: filePath || null }),
    openDownloads: () => invoke('open_downloads'),
    copy: text => invoke('copy', { text }),
    getState: () => invoke('get_state'),
    pathForFile: () => null, // Tauri gives real paths via drag-drop events instead
    onState: cb => { listen('state', e => cb(e.payload)); },
    onNotice: cb => { listen('notice', e => cb(e.payload)); },
    onDropPaths: cb => dropHandlers.push(cb),
  };

  // Native drag & drop: Tauri intercepts file drops and reports real paths.
  const overlay = () => document.querySelector('#dropOverlay');
  listen('tauri://drag-enter', () => overlay()?.classList.remove('hidden'));
  listen('tauri://drag-over', () => overlay()?.classList.remove('hidden'));
  listen('tauri://drag-leave', () => overlay()?.classList.add('hidden'));
  listen('tauri://drag-drop', e => {
    overlay()?.classList.add('hidden');
    const paths = (e.payload?.paths || []).filter(p => p.toLowerCase().endsWith('.torrent'));
    dropHandlers.forEach(cb => cb(paths));
  });
})();
