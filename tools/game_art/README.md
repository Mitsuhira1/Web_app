# メニューのアイコン(60)とスタンプ(28)の作り方

アイコンは、盤と同じ立体の駒・札(`js/boards/table3d.mjs` ほか)を、同じ光・似た角度で撮った絵。

- `shoot_items.cjs` … 駒や札を並べて撮る 45 個。並べ方は `scenes.js`・`scenes2.js`、札の絵は `art2.js`
- `shoot_boards.cjs` … 対局中の盤そのものを撮る 13 個。手数と見る位置は `cams.js`
- `drawn/build.cjs` … 立体で撮らない絵。ぶにょぶにょ・パクリスのアイコン(ゲーム中と同じ平らな駒。立体はユーザーが「気持ち悪い」と却下した)と、読み込み画面の箱(`assets/loading/box.webp`。手描き。線と塗りは `drawn/draw.js`)
- `wood.py` … アイコンの木目(年輪が山形に流れる板目)。`wood/` に作る。縦の線を並べただけの木目は、ユーザーが「縦線にひいてるだけ」と却下した
- `stamps.js` … スタンプ。筆の線を計算して描く。`build_stamps.cjs` で PNG にする(名前・順番は `js/art.js` の `STAMPS` と同じ)
- `pack.py` … できた PNG を `assets/game-icons/`(320px)と `assets/stamps/`(288px)の WebP にする

```
python3 -m http.server -d web 8400 &
npm pack @fontsource/yuji-boku @fontsource/potta-one   # 展開して fonts/yuji-boku, fonts/potta-one に置く(どちらも OFL。アプリには入れない)
cd tools/game_art
python3 wood.py                          # numpy・scipy・Pillow が要る
SZ=640 node shoot_items.cjs [id,id]      # playwright が要る。遅い機械では 3〜6 個ずつ
SZ=640 node shoot_boards.cjs [id,id]
Z=288 EACH=stamps_out node build_stamps.cjs
python3 pack.py
```

絵を変えたら `sw.js` の CACHE の名前も変える。
