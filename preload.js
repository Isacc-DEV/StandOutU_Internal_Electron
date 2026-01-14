const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('smartwork', {
  isElectron: true,
  openJobWindow: (url) => ipcRenderer.invoke('open-job-window', url),
  setAppBadge: (count, badgeDataUrl) => ipcRenderer.invoke('set-app-badge', { count, badgeDataUrl }),
  showNotification: (title, body, options) => {
    return ipcRenderer.invoke('show-notification', {
      title,
      body,
      sound: options?.sound !== false,
      iconEffect: options?.iconEffect !== false,
    });
  },
});
