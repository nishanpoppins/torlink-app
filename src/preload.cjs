// Safe bridge between the window and the torrent engine in main.js.
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('torlink', {
  addMagnet: input => ipcRenderer.invoke('add-magnet', input),
  addTorrentUrl: url => ipcRenderer.invoke('add-torrent-url', url),
  openTorrentDialog: () => ipcRenderer.invoke('open-torrent-dialog'),
  addTorrentPaths: paths => ipcRenderer.invoke('add-torrent-paths', paths),
  seedDialog: () => ipcRenderer.invoke('seed-dialog'),
  pause: infoHash => ipcRenderer.invoke('pause', infoHash),
  resume: infoHash => ipcRenderer.invoke('resume', infoHash),
  remove: (infoHash, deleteFiles) => ipcRenderer.invoke('remove', infoHash, deleteFiles),
  reveal: filePath => ipcRenderer.invoke('reveal', filePath),
  openDownloads: () => ipcRenderer.invoke('open-downloads'),
  copy: text => ipcRenderer.invoke('copy', text),
  getState: () => ipcRenderer.invoke('get-state'),
  pathForFile: file => webUtils.getPathForFile(file),
  onState: cb => ipcRenderer.on('state', (_e, state) => cb(state)),
  onNotice: cb => ipcRenderer.on('notice', (_e, msg) => cb(msg)),
});
