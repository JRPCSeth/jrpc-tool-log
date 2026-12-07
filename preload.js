const { contextBridge, ipcRenderer } = require('electron');

const call = (ch) => (...a) => ipcRenderer.invoke(ch, ...a);

contextBridge.exposeInMainWorld('api', {
  init: call('init'),
  load: call('load'),
  saveTool: call('saveTool'),
  deleteTool: call('deleteTool'),
  addLog: call('addLog'),
  savePhoto: call('savePhoto'),
  setName: call('setName'),
  useDefaultDir: call('useDefaultDir'),
  chooseDir: call('chooseDir'),
  openDir: call('openDir'),
  exportCsv: call('exportCsv'),
});
