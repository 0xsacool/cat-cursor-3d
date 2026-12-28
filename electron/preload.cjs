const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('catCursorAPI', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (partial) => ipcRenderer.invoke('settings:update', partial),
  onSettingsChanged: (cb) => {
    const handler = (_event, settings) => cb(settings);
    ipcRenderer.on('settings:changed', handler);
    return () => ipcRenderer.removeListener('settings:changed', handler);
  },
  onPointerEvent: (cb) => {
    const handler = (_event, payload) => cb(payload);
    ipcRenderer.on('pointer:event', handler);
    return () => ipcRenderer.removeListener('pointer:event', handler);
  },
  openSettings: () => ipcRenderer.send('window:open-settings'),
  triggerDemoAction: (action) => ipcRenderer.send('cat:demo-action', action),
  onDemoAction: (cb) => {
    const handler = (_event, action) => cb(action);
    ipcRenderer.on('cat:demo-action', handler);
    return () => ipcRenderer.removeListener('cat:demo-action', handler);
  },
  quitApp: () => ipcRenderer.send('app:quit')
});
