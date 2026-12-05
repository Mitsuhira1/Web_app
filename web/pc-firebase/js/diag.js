// アプリの部品は読み込まない(アプリが固まっていても開けるように)。記録は localStorage の 'asobi-diag'。
function show() {
  var raw = null; try { raw = localStorage.getItem('asobi-diag'); } catch (e) {}
  if (!raw) return;
  var d = JSON.parse(raw), sec = Math.round((Date.now() - d.at) / 1000);
  document.getElementById('age').textContent = sec <= 2 ? 'あそび箱は動いています(最後の記録は ' + sec + ' 秒前)' : 'あそび箱は ' + sec + ' 秒前から記録が止まっています(固まっている可能性があります)';
  document.getElementById('out').textContent = 'ブラウザ: ' + d.ua + '\n\n' + d.log.join('\n');
  var deep = null; try { deep = localStorage.getItem('asobi-diag-deep'); } catch (e) {}
  if (deep) { document.getElementById('deepH').hidden = false; var el = document.getElementById('deep'); el.hidden = false; el.textContent = deep.split('\n').slice(-120).join('\n'); }
}
show(); setInterval(show, 1000);
document.getElementById('copy').onclick = function () {
  var text = document.getElementById('age').textContent + '\n' + document.getElementById('out').textContent + '\n\n' + document.getElementById('deep').textContent;
  (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { document.getElementById('copy').textContent = 'コピーしました'; }, function () {
    var r = document.createRange(); r.selectNodeContents(document.getElementById('out')); var s = getSelection(); s.removeAllRanges(); s.addRange(r);
    document.getElementById('copy').textContent = '選んだ所を Ctrl+C でコピーしてください';
  });
};
