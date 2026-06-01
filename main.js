// main.js — Electron 主进程:全局热键、两个窗口、本地存储。
const { app, BrowserWindow, globalShortcut, ipcMain, screen } = require('electron');
const path = require('node:path');
const store = require('./store');

// ===== 可改的全局热键(刻意避开输入法常用的 Ctrl+Space)=====
const CAPTURE_HOTKEY = 'CommandOrControl+Shift+Space'; // 速记:随时随地倒一条
const TODAY_HOTKEY = 'CommandOrControl+Shift+T';        // 显隐今日面板

// 把 accelerator 转成给人看的提示文字(Windows → Ctrl;macOS → Cmd)
function fmtAccel(accel) {
  const mod = process.platform === 'darwin' ? 'Cmd' : 'Ctrl';
  return accel.replace('CommandOrControl', mod).replace('Control', 'Ctrl').split('+').join(' + ');
}

const dataPath = () => path.join(app.getPath('userData'), 'clearcache-data.json');

let state = store.emptyState();
let captureWin = null;
let todayWin = null;

function persist() { store.save(dataPath(), state); }
function broadcast() {
  if (todayWin && !todayWin.isDestroyed()) todayWin.webContents.send('store:updated');
}

// ---- 速记小框:全局热键唤出,失焦即隐藏(瞬时、不打断)----
function createCaptureWindow() {
  captureWin = new BrowserWindow({
    width: 560, height: 88, show: false, frame: false, transparent: true,
    resizable: false, alwaysOnTop: true, skipTaskbar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false,
    },
  });
  captureWin.loadFile('capture.html');
  captureWin.on('blur', () => { if (captureWin.isVisible()) captureWin.hide(); });
}

function showCapture() {
  const disp = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const { x, y, width, height } = disp.workArea;
  const [w] = captureWin.getSize();
  captureWin.setPosition(Math.round(x + (width - w) / 2), Math.round(y + height * 0.30));
  captureWin.show();
  captureWin.focus();
  captureWin.webContents.send('capture:show');
}

function toggleCapture() {
  if (captureWin.isVisible()) captureWin.hide(); else showCapture();
}

// ---- 今日面板:角落常驻、置顶、像便利贴 ----
function createTodayWindow() {
  const { x, y, width, height } = screen.getPrimaryDisplay().workArea;
  const w = 330, h = 480;
  todayWin = new BrowserWindow({
    width: w, height: h,
    x: Math.round(x + width - w - 18), y: Math.round(y + height - h - 18),
    frame: false, resizable: true, alwaysOnTop: true, skipTaskbar: false,
    backgroundColor: '#fbf8f2',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false,
    },
  });
  todayWin.loadFile('today.html');
}

function toggleToday() {
  if (!todayWin || todayWin.isDestroyed()) { createTodayWindow(); return; }
  if (todayWin.isVisible()) todayWin.hide(); else todayWin.show();
}

// ===== IPC =====
ipcMain.handle('capture:add', (_e, text) => {
  state = store.addToInbox(state, text); persist(); broadcast();
  captureWin.hide();
  return { ok: true };
});
ipcMain.handle('capture:hide', () => captureWin.hide());
ipcMain.handle('state:get', () => state);
ipcMain.handle('inbox:moveToToday', (_e, id) => {
  const r = store.moveToToday(state, id);
  if (r.ok) { state = r.state; persist(); broadcast(); }
  return { ok: r.ok, reason: r.reason };
});
ipcMain.handle('today:complete', (_e, id) => {
  state = store.completeToday(state, id); persist(); broadcast(); return { ok: true };
});
ipcMain.handle('today:remove', (_e, id) => {
  state = store.removeToday(state, id); persist(); broadcast(); return { ok: true };
});
ipcMain.handle('inbox:delete', (_e, id) => {
  state = store.deleteInbox(state, id); persist(); broadcast(); return { ok: true };
});
ipcMain.handle('inbox:add', (_e, { text, theme }) => {
  state = store.addToInbox(state, text, theme); persist(); broadcast(); return { ok: true };
});
ipcMain.handle('inbox:setTheme', (_e, { id, theme }) => {
  state = store.setTheme(state, id, theme); persist(); broadcast(); return { ok: true };
});
ipcMain.handle('theme:create', (_e, name) => {
  state = store.createTheme(state, name); persist(); broadcast(); return { ok: true };
});
ipcMain.handle('theme:delete', (_e, name) => {
  state = store.deleteTheme(state, name); persist(); broadcast(); return { ok: true };
});
ipcMain.handle('done:clear', () => {
  state = store.clearDone(state); persist(); broadcast(); return { ok: true };
});
ipcMain.handle('config:get', () => ({
  captureHotkey: fmtAccel(CAPTURE_HOTKEY),
  todayHotkey: fmtAccel(TODAY_HOTKEY),
}));
ipcMain.handle('today:hide', () => { if (todayWin) todayWin.hide(); });
ipcMain.handle('app:quit', () => app.quit());

// 单实例锁:已经开着就别再开第二个 —— 第二次启动只把面板亮出来
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (todayWin && !todayWin.isDestroyed()) {
      if (!todayWin.isVisible()) todayWin.show();
      todayWin.focus();
    }
  });

  app.whenReady().then(() => {
    state = store.load(dataPath());
    createCaptureWindow();
    createTodayWindow();

    const okCap = globalShortcut.register(CAPTURE_HOTKEY, toggleCapture);
    const okToday = globalShortcut.register(TODAY_HOTKEY, toggleToday);
    console.log('[清缓存] 启动完成。');
    console.log(`  速记热键   ${CAPTURE_HOTKEY}  ${okCap ? 'OK' : '注册失败(被占用)'}`);
    console.log(`  今日面板   ${TODAY_HOTKEY}  ${okToday ? 'OK' : '注册失败(被占用)'}`);
    if (!okCap) console.error('  → 速记热键被占用,请改 main.js 顶部的 CAPTURE_HOTKEY 后重启。');
  });
}

app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => app.quit());
