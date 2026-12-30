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
  onOverlaySnapshot: (cb) => {
    const handler = (_event, payload) => cb(payload);
    ipcRenderer.on('overlay:snapshot', handler);
    return () => ipcRenderer.removeListener('overlay:snapshot', handler);
  },
  onOverlayClear: (cb) => {
    const handler = () => cb();
    ipcRenderer.on('overlay:clear', handler);
    return () => ipcRenderer.removeListener('overlay:clear', handler);
  },
  getHomeState: () => ipcRenderer.invoke('cat:get-home-state'),
  toggleParkInHome: () => ipcRenderer.send('cat:toggle-park'),
  resetHomePosition: () => ipcRenderer.send('cat:reset-home-pos'),
  onHomeStateChanged: (cb) => {
    const handler = (_event, inHome) => cb(inHome);
    ipcRenderer.on('cat:home-state', handler);
    return () => ipcRenderer.removeListener('cat:home-state', handler);
  },
  quitApp: () => ipcRenderer.send('app:quit')
});
