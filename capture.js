// capture.js — 极小速记框。回车收下,Esc 关。
const box = document.getElementById('box');

function focusBox() { box.value = ''; box.focus(); }

window.api.onCaptureShow(focusBox);
window.addEventListener('DOMContentLoaded', focusBox);

box.addEventListener('keydown', async (e) => {
  if (e.key === 'Enter') {
    const text = box.value;
    box.value = '';
    if (text.trim()) await window.api.capture(text); // 主进程会随即隐藏窗口
  } else if (e.key === 'Escape') {
    box.value = '';
    window.api.hideCapture();
  }
});
