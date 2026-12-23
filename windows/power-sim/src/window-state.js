/* 窓の大きさ・位置・最大化を覚える(前に閉じた時の形で開く) */
'use strict';
const path = require('path');
const fs = require('fs');
const { app, screen } = require('electron');

const DEFAULT = { width: 1440, height: 900 };
const file = () => path.join(app.getPath('userData'), 'window.json');

function load() {
  let s;
  try { s = JSON.parse(fs.readFileSync(file(), 'utf8')); } catch (e) { return DEFAULT; }
  if (!s || ![s.x, s.y, s.width, s.height].every(Number.isFinite)) return DEFAULT;
  // 前の画面(外付けのディスプレイなど)がもう無い時は、位置を捨てる
  const seen = screen.getAllDisplays().some(({ workArea: a }) =>
    s.x < a.x + a.width - 80 && s.x + s.width > a.x + 80 && s.y >= a.y - 10 && s.y < a.y + a.height - 40);
  return seen ? s : { width: s.width, height: s.height, maximized: s.maximized };
}

function track(win) {
  win.on('close', () => {
    const s = Object.assign({}, win.getNormalBounds(), { maximized: win.isMaximized() });
    try { fs.writeFileSync(file(), JSON.stringify(s)); } catch (e) { console.error('窓の大きさを保存できませんでした:', e); }
  });
}

module.exports = { load, track };
