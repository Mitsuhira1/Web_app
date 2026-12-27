# 銘板フォント Power Panel Meiban(パワーパネル銘板)

1号機 RBMK の主操作盤の銘板・短い設備名・照光押ボタンの文字だけに使う、自作の細い丸ゴシック。
本文や 7 セグの数値には使わない(`css/panel-c.css`)。

- Web 用: `../../fonts/PowerPanelMeiban-Regular-v1.woff2`(`css/font.css` で読む)
- ライセンス: SIL OFL 1.1(`../../fonts/OFL-PowerPanelMeiban.txt`)。下書きは Noto Sans JP Light(OFL)。

## ファイル
| ファイル | 中身 |
|---|---|
| `src/PowerPanelMeiban-Regular.ufoz` | 編集できる原本(UFO を zip にしたもの。FontForge・Glyphs・fontTools でそのまま開ける) |
| `src/PowerPanelMeiban-Regular.otf` | OTF(CFF) |
| `src/chars.txt` | フォントに入れた文字(1115 字: 発電所シミュレータの画面で使う全部の文字・ひらがな/カタカナ全部・ASCII) |
| `src/panel-chars.md` | 主操作盤で実際に使う文字の洗い出し(漢字・カナ・英数・記号) |
| `build_meiban.py` | 作る道具(下の「作り方」) |
| `preview.py` | 字を並べた拡大見本(下書きを薄い赤で下に敷ける) |
| `zoom_crossings.py` | 漢字の交差部・線端を 1 em = 3000px で切り出した拡大見本 |
| `specimen.html`・`shoot_specimen.js` | 字形とボタンの見本のページと、その画像を撮る道具 |

## 字の形の決め方
写真の銘板「動力制御盤」「中継端子箱 2」に寄せる: 線は細く太さがほぼ一定、漢字の字面は正方形に近く、
横線・縦線はまっすぐ、曲線と払いはなめらか。外角・線が合う内角・線端・止め/払いの先をすべて丸め、
とがった角を残さない。ただし丸くしすぎない(線端の丸みは線幅の 3 割ほど)。数字は細く素直な形。

## 作り方
`build_meiban.py` の中の説明のとおり、下書きの書体を 1 字ずつ 1000 px/em で描き、
1. 少し太らせる(`GROW`)→ 外角と線端を丸める(半径 `ROUND` の円で opening)
2. 内角を丸める(半径 `FILLET` の円で closing)。埋まる所を 1 つずつ見て、線がくっつく・囲みができる・すき間が `GAP_MIN` より狭くなる所は埋めない
3. 全体を少しぼかして半分の濃さで切る(`SMOOTH`)。鈍い角度の内角や、下書きの斜めの線端の小さな折れもならす(これも 1 か所ずつ確かめる)
4. potrace で曲線にして(`ALPHA` で角を作りにくくする)、OTF・WOFF2・UFO にする

```bash
pip install fonttools brotli numpy scipy pillow ufoLib2
```

```bash
apt-get install -y potrace
```

```bash
python3 build_meiban.py --src NotoSansJP-Light.otf --fallback PowerPanelMaru-Regular.otf --chars src/chars.txt --out out/
```

- 下書き: https://github.com/notofonts/noto-cjk の `Sans/SubsetOTF/JP/NotoSansJP-Light.otf`
- 予備(下書きに無い ⁻ ⚙): `src/PowerPanelMaru-Regular-v2.woff2`(盤面フォントの元。画面では `split_maru.py` で 2 つに分けた物を使う)を OTF に戻したもの
- 作った後: `out/PowerPanelMeiban-Regular-v1.woff2` を `../../fonts/` に、OTF と UFO(zip にして `.ufoz`)を `src/` に置く。
  字の形を変えたら、ファイル名の `-v1` を上げ、`css/font.css` の名前も直す(古いキャッシュを使わせないため)。
- 1 字ずつの結果(内角の埋めをやめた所の数など)は `out/report.json`。

## 見本の画像
```bash
python3 -m http.server -d web 8411
```

```bash
node web/power-sim/tools/font/shoot_specimen.js 出力先
```

漢字の交差部・線端の拡大(1 em = 3000px。下書きを薄い赤で下に敷く。赤が見える所は下書きの角を削った所):

```bash
python3 zoom_crossings.py --font src/PowerPanelMeiban-Regular.otf --ref NotoSansJP-Light.otf --out zoom.png
```

字を並べた拡大見本:

```bash
python3 preview.py src/PowerPanelMeiban-Regular.otf "動力制御盤中継端子箱2" out.png --size 300 --ref NotoSansJP-Light.otf
```

## 見本の画像(`specimen/`)
| 画像 | 中身 |
|---|---|
| `glyphs.png` | 字形の見本(60px)と、12px・15px で並べたもの |
| `glyphs-large.png` | 見本の字を 1 字ずつ 200px で |
| `zoom-crossings.png` | 漢字の交差部・線端を 1 em = 3000px で切り出したもの(薄い赤は下書き) |
| `buttons-12px.png`・`buttons-15px.png` | 照光押ボタンの消灯・点灯・押している間と、状態の窓(3 倍で撮影) |
| `main-panel.png`・`main-panel-states.png` | 主操作盤(定格)と、故障・始動中・運転・停止が出ている所 |

## 盤面フォント(Power Panel Maru)を 2 つに分ける(2026-12-12)
元の `src/PowerPanelMaru-{Regular,Bold}-v3.woff2`を、画面に出る字の「主」(`-core`、合わせて 1.3MB)と
「残り」(`-rest`、名前などで出た時だけ読まれる)に分けて `../../fonts/` に置く。字の形は元のまま。`css/font.css` の `@font-face` も作る。
画面の文を足して新しい字が増えたら、`python3 tools/font/split_maru.py`(web/power-sim で。fonttools・brotli が要る)を動かし直す。
ロシア文字は 2026-12-22 に `add_cyrillic.py` で足した(v2。作り方と使い方はファイルの頭)。
v3(2026-12-27)は、v2 の漢字・かなの内角の丸めを小さくした物(`open_inner.py`。「束」の下などが黒くつぶれるため)。
