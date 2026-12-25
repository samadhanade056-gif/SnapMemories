const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('uploader', {
  getState: () => ipcRenderer.invoke('uploader:get-state'),
  connectToken: (payload) => ipcRenderer.invoke('uploader:connect-token', payload),
  disconnect: () => ipcRenderer.invoke('uploader:disconnect'),
  pickFolder: () => ipcRenderer.invoke('uploader:pick-folder'),
  setPaused: (paused) => ipcRenderer.invoke('uploader:set-paused', paused),
  setResize: (options) => ipcRenderer.invoke('uploader:set-resize', options),
  retryAll: () => ipcRenderer.invoke('uploader:retry-all'),
  clearCompleted: () => ipcRenderer.invoke('uploader:clear-completed'),
  onStateUpdate: (callback) => {
    const listener = (_event, snapshot) => callback(snapshot);
    ipcRenderer.on('uploader:state', listener);
    return () => ipcRenderer.removeListener('uploader:state', listener);
  },
});
