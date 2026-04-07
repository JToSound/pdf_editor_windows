const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  openPdf: async () => {
    return ipcRenderer.invoke('dialog:openPdf');
  },
  savePdf: async (defaultPath, dataBase64) => {
    return ipcRenderer.invoke('dialog:savePdf', { defaultPath, dataBase64 });
  }
});
