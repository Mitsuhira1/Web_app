/* 画面の側(src/page.js)から、本体(src/main.js)に頼める事。ここに書いた物だけ */
'use strict';
const { contextBridge, ipcRenderer } = require('electron');
if (process.isMainFrame) {
  contextBridge.exposeInMainWorld('asobiShell', {
    call: (name, value) => ipcRenderer.invoke('asobi', name, value),
    onClose: (fn) => ipcRenderer.on('asobi-close', () => fn())
  });
}
