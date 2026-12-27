# 実物の資料と、合わせた所

| 合わせた所 | 資料 |
|---|---|
| 運行表示盤(黒い地・駅名の白い札・PRC の緑の帯・先発/次発/次々発の表・列車番号の枠・在線の赤・進路の黄) | 日立評論 つくばエクスプレス・ATOS(写真) https://www.hitachihyoron.com/jp/archive/2020s/2022/01/10/index.html |
| 下の 2 画面(詳細在線・手動進路制御の発点/着点/信号機名称・実績ダイヤ) | 日立評論 沖縄都市モノレール(写真) https://www.hitachihyoron.com/jp/archive/2020s/2020/01/10/index.html |
| 番線の枠(左に番線の番号・中に列車番号・出口の角に信号の灯) | ABCテレビニュース「【メディア初潜入】鉄道運行の"心臓部"JR西日本の指令所」 https://www.youtube.com/watch?v=w9rclAGDthc の公式の画像 4 枚(動画の本編は見ていない) |
| 列車無線の呼出音(2400 Hz 1 秒 → 1960 Hz 1 秒) | 「三菱デジタル列車無線 標準喚起音」 https://www.youtube.com/watch?v=xfJMYWfQegQ をユーザーが録音した物を `tools/tone.py` で測った |
| JR神戸線の盤の描き方(白い縁の管を区切って塗る・緑=進路・桃色=在線・分岐の無い駅の黄色い枠・列車の枠の斜めの側が進む側・番号の後の黄色い数字=遅延時分・ホームの白い板・立体の交差の印・手前の窓) | 利用者から渡された、JR西日本の指令所の盤が写った画面の写真 6 枚(ABCテレビの報道の画面。橙の丸と太い赤枠は番組の編集で、盤には無い)。黄色い数字の意味は利用者の説明による。写真そのものは置いていない |
| JR神戸線の配線 | 配線略図.net「東海道本線(米原～神戸)」「山陽本線(神戸～岡山)」 https://www.haisenryakuzu.net/documents/jr/west/tokaido/ ・ https://www.haisenryakuzu.net/documents/jr/west/sanyo_1/ (Kitamato、CC BY 4.0) |
| JR神戸線の番線の番号・キロ程 | Wikipedia「JR神戸線」と各駅の記事 |
| 運転整理の項目(番線変更・順序変更・抑止・折返し変更・運休など)とダイヤの上のメニュー | 日立評論 東京メトロ https://www.hitachihyoron.com/jp/archive/2010s/2018/01/08/index.html 、ATOS の刷新 https://www.hitachihyoron.com/jp/pdf/2014/06/2014_06_05.pdf |
| 各駅の配線の形 | 配線略図.net 神戸線(作者 Kitamato、**CC BY 4.0**。大阪梅田—十三 2020 年 1 月、十三—神戸三宮 2018 年 2 月の調べ) https://www.haisenryakuzu.net/documents/pr/hankyu/kobe/ 。傾きを 1 種類に整え、一部の線を略した |
| 始めの画面の地図 | 地形: 国土交通省 国土数値情報(行政区域)を加工した smartnews-smri/japan-topography https://github.com/smartnews-smri/japan-topography 。線路と駅の位置: Seo-4d696b75/station_database(**CC BY 4.0**。国土数値情報・鉄道など) https://github.com/Seo-4d696b75/station_database 。`tools/build_map.py` で間引いて `js/map-kansai.js` に入れた。画面の右下に出典を出している |
| 駅・キロ程・停車駅・種別・運転間隔・主な所要時間・番線の使い方 | Wikipedia「阪急神戸本線」と各駅の項 |
| 連動(進路の順序・てっ査・接近/保留鎖錠・時素) | 保原光雄「鉄道信号の制御(1) 継電連動装置」(1958) https://www.jstage.jst.go.jp/article/sicejl1954/5/2/5_2_84/_pdf/-char/ja 、JIS E 3013:2001 https://kikakurui.com/e/E3013-2001-01.html 、「鉄道信号入門: 連動表作成の基礎」(2020) https://mc.yukigaya-8.net/extra/files/tptk/2001handout.pdf |
| 開通方向の確認もれは連動装置が守らない | 鉄道重大インシデント調査報告書 2002-2(京都駅) https://jtsb.mlit.go.jp/railway/rep-inci/2002-2-1.pdf |

阪急の盤の色(濃い緑の地・水色がかった白い線・線の間の青紫のホーム・黄緑の進路・赤の在線・橙の時計・黒い地のダイヤ)は、ユーザーが送った阪急の指令所の写真(2026-12-27)に合わせた。写真は小さく、札の文字とダイヤの線の色分けは読めない(ダイヤの線の色は推測)。先発/次発の表や下の 2 画面の作りは、上の他社の写真のまま。

## 推測で置いた値(資料で確かめていない)
- 秒単位の時刻、列車番号、信号機・転てつ器・軌道回路の番号、閉塞の割り方(約 600m ごと)、駅構内の長さ。
- 現示の速度(警戒 25・注意 45・減速 75km/h)、分岐・曲線の制限、加速・ブレーキ、停車時間。
- 神崎川橋りょうの風の規制値(20m/s で 45km/h)、保守・手回し・人身事故にかかる時間、障害の起きやすさ。
- PRC・伝送断の時の細かい動き。

## 略した所
園田・西宮北口の留置線、伊丹線・甲陽線・今津線の列車(線の絵だけ。朝の準急は今津北線から入る)、西宮車庫の中、宝塚線・京都線、神戸三宮から先の神戸高速線(出入りだけ)。
