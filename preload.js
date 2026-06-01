// preload.js — 在隔离环境里,向两个渲染窗口暴露一组安全的 IPC 方法。
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // 速记窗口
  capture: (text) => ipcRenderer.invoke('capture:add', text),
  hideCapture: () => ipcRenderer.invoke('capture:hide'),
  onCaptureShow: (cb) => ipcRenderer.on('capture:show', () => cb()),

  // 今日面板
  getState: () => ipcRenderer.invoke('state:get'),
  moveToToday: (id) => ipcRenderer.invoke('inbox:moveToToday', id),
  complete: (id) => ipcRenderer.invoke('today:complete', id),
  removeToday: (id) => ipcRenderer.invoke('today:remove', id),
  deleteInbox: (id) => ipcRenderer.invoke('inbox:delete', id),
  addUnderTheme: (text, theme) => ipcRenderer.invoke('inbox:add', { text, theme }),
  setTheme: (id, theme) => ipcRenderer.invoke('inbox:setTheme', { id, theme }),
  createTheme: (name) => ipcRenderer.invoke('theme:create', name),
  deleteTheme: (name) => ipcRenderer.invoke('theme:delete', name),
  clearDone: () => ipcRenderer.invoke('done:clear'),
  getConfig: () => ipcRenderer.invoke('config:get'),
  hideToday: () => ipcRenderer.invoke('today:hide'),
  quit: () => ipcRenderer.invoke('app:quit'),
  onUpdate: (cb) => ipcRenderer.on('store:updated', () => cb()),
});
