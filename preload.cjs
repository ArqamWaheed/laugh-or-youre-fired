const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('laptop', {
  apiKey: () => ipcRenderer.invoke('api-key'),
  startLog: () => ipcRenderer.invoke('log-start'),
  log: (lines) => ipcRenderer.send('log', lines),
});
