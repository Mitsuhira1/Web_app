# 発電所シミュレータ 制御盤の刷新の見本(2026-12-07)

ユーザーに見せた見本(画像・動画)の元。本番の `web/power-sim/` には入れていない(公開されないように、ここに置く)。

見るとき:
```
cp tools/power_sim_sample/smp.html web/power-sim/
cp tools/power_sim_sample/smp.css web/power-sim/css/
cp tools/power_sim_sample/smp.js web/power-sim/js/
python3 -m http.server 8411 -d web   # → http://localhost:8411/power-sim/smp.html
```
- `?m=1` 従来型の盤(既定)・`?m=2` タイル式の盤・`?m=3` タッチ操作の画面。`?legend` 弁の四角の見え方の表(A 案/B 案)、`?cursor` 動画用のマウスの矢印。
- 見終わったら 3 つのファイルを `web/power-sim/` から消す(コミットしない)。
- 中身: 配管操作のタブ(主循環系)・弁の四角(タップで開閉・ピッ)・調節弁(押している間だけ動く)・流量計(丸い計器と 7 セグ)・AZ-5 のカバー・Windows 7 風の設定とマニュアルのウィンドウ・上の帯から模擬速度を外した形。
- 確かめ方(scratchpad で使った物と同じ考え): 配管図の名札・7 セグ・運転の窓が、配管・弁の四角・ほかの窓から 1px 以上離れているか / 7 セグの数字が枠の内側から 1px 以上離れているか / AZ-5 のカバーを開いた時に箱の外へ出ないか / 主操作盤のほかの部品の位置が変わらないか。
