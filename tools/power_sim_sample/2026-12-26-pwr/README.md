# 見本: 2号機の系統図・水位計・縦形の調節計(2026-12-26)
ユーザーに見せた見本。調節計は B 案に決まり、3 つとも `web/power-sim/` に入れた(2026-12-26)。ここの物は、入れる前のファイルの写しに手を入れて作るので、今のファイルにはそのままは当たらない。
```
python3 -m http.server 8400 -d web &
cd tools/power_sim_sample/2026-12-26-pwr
cp ../../../web/power-sim/js/{mimic,pwr-sysdiag}.js . && python3 patch_dia.py . && python3 patch_main.py .
node shot.js /tmp/a.png 0 0 2 rated index.html mastation.js mastation.css mimic.js pwr-sysdiag.js   # 出力 タブ 図だけ 倍率 初期条件 差し込むファイル。LOOK=led で調節計の B 案
```
- 【1】系統図 `patch_dia.py` / 【2】水位計 `pwrlevel.js` / 【3】調節計 `patch_main.py`(A 案 = 白い目盛板、B 案 = LED の棒)。`insp.js` は調節計のはみ出しと押した時の動きを見る。
- 手本(公開の静止画だけを見た): https://www.youtube.com/watch?v=AzghK6rrGxg 、https://www.youtube.com/watch?v=A-4i0vkSlM4
- できた写し(index.html・*.js・*.css)はコミットしない。
