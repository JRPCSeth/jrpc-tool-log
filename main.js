const { app, BrowserWindow, ipcMain, dialog, protocol, net, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { pathToFileURL } = require('url');
const { Store } = require('./store');

protocol.registerSchemesAsPrivileged([
  { scheme: 'photo', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

if (!app.requestSingleInstanceLock()) app.quit();

const cfgFile = () => path.join(app.getPath('userData'), 'settings.json');
let cfg = {};
let store = null;
let win = null;

function loadCfg() {
  try { cfg = JSON.parse(fs.readFileSync(cfgFile(), 'utf8')); } catch { cfg = {}; }
  if (!cfg.name) cfg.name = os.userInfo().username;
}
function saveCfg() {
  fs.mkdirSync(path.dirname(cfgFile()), { recursive: true });
  fs.writeFileSync(cfgFile(), JSON.stringify(cfg, null, 2));
}
async function useDir(dir) {
  const s = new Store(dir);
  await s.ensure();
  store = s;
  cfg.dataDir = dir;
  saveCfg();
}
const need = () => { if (!store) throw new Error('Choose a data folder first'); return store; };
const info = () => ({ dataDir: cfg.dataDir || '', name: cfg.name, version: app.getVersion(), defaultDir: path.join(app.getPath('documents'), 'JRPC Tool Log') });

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 380, minHeight: 500,
    title: 'JRPC Tool Log', backgroundColor: '#1b5b3f', show: false,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  loadCfg();
  if (cfg.dataDir) { try { await useDir(cfg.dataDir); } catch { store = new Store(cfg.dataDir); } }

  protocol.handle('photo', (req) => {
    const name = decodeURIComponent(new URL(req.url).pathname.slice(1));
    const file = store && store.photoPath(name);
    if (!file) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });

  ipcMain.handle('init', () => info());
  ipcMain.handle('load', () => need().load());
  ipcMain.handle('saveTool', (_e, id, obj) => need().saveTool(id, obj));
  ipcMain.handle('deleteTool', (_e, id) => need().deleteTool(id));
  ipcMain.handle('addLog', (_e, obj) => need().addLog(obj));
  ipcMain.handle('savePhoto', (_e, buf, mime) => need().savePhoto(buf, mime));
  ipcMain.handle('setName', (_e, name) => { cfg.name = String(name || '').trim().slice(0, 80) || os.userInfo().username; saveCfg(); return info(); });
  ipcMain.handle('useDefaultDir', async () => { await useDir(info().defaultDir); return info(); });
  ipcMain.handle('chooseDir', async () => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Choose the shared JRPC Tool Log folder',
      buttonLabel: 'Use this folder',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    await useDir(r.filePaths[0]);
    return info();
  });
  ipcMain.handle('openDir', () => cfg.dataDir && shell.openPath(cfg.dataDir));
  ipcMain.handle('exportCsv', async (_e, text) => {
    const d = new Date();
    const r = await dialog.showSaveDialog(win, {
      title: 'Export activity log',
      defaultPath: path.join(app.getPath('documents'), `JRPC tool log ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.csv`),
      filters: [{ name: 'CSV (Excel)', extensions: ['csv'] }],
    });
    if (r.canceled || !r.filePath) return null;
    await fs.promises.writeFile(r.filePath, '﻿' + text, 'utf8');
    return r.filePath;
  });

  createWindow();

  if (app.isPackaged && !process.env.PORTABLE_EXECUTABLE_DIR) {
    try { require('electron-updater').autoUpdater.checkForUpdatesAndNotify(); } catch { /* offline */ }
  }
});

app.on('window-all-closed', () => app.quit());
