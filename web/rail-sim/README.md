# rail-sim — 鉄道の運転指令シミュレータ(阪急神戸本線・JR神戸線・山陽新幹線)

指令所の仕事だけを再現する。列車の絵・3D は作らない(ユーザーの指示 2026-12-24)。見た目は今(2014〜2021 年)の指令所の画面。古いてこ・モザイク盤にはしない。駅名と路線の形は関西の実物(大阪梅田—神戸三宮 16 駅)。

## 動かす
`python3 -m http.server -d web 8400` → http://localhost:8400/rail-sim/ 。`python3 tools/build_single.py 出力.html` で 1 ファイルにもなる。画面は横 1920 の卓を、窓の大きさに合わせて縮める。**パソコン専用。スマホでの動作は考えない**(2026-12-25 ユーザーの指示)。

公開: https://mitsuhira1.github.io/Web_app/rail-sim/ (`ccr-efc07031-6exjqs` へプッシュすると出る)

## 作り
| ファイル | 中身 |
|---|---|
| `js/layout.js` | 駅の配線(横・段のます目)・信号機・転てつ器・軌道回路。**線区を直す時はここだけ** |
| `js/track.js` | 配線から、つながり・全進路・接近鎖錠の範囲と時素を計算 |
| `js/interlock.js` | 連動装置と閉塞。軌道回路の落下・扛上だけで動く |
| `js/train.js` | 列車の速度・ブレーキ・運転士の判断 |
| `js/plan.js` | 1 日の基本ダイヤ(種別・待避・番線・折返し・車庫の出入り)を作る |
| `js/ops.js` | 運転整理(番線・順序・抑止・折返し・途中打切り・運休・臨時) |
| `js/net-jr.js`・`plan-jr.js`・`board-jr.js`・`yard-jr.js` | JR神戸線の配線・ダイヤ・盤・在線と進路(在線と進路は山陽新幹線も使う) |
| `js/net-sanyo.js`・`plan-sanyo.js`・`board-sanyo.js` | 山陽新幹線(新大阪—岡山)の配線とき電区分・ダイヤ・総合表示盤 |
| `js/lines.js` | 路線の一覧。始めの画面の説明・色・札の位置 |
| `js/world.js` | 時計(0.25 秒きざみ)・PRC・障害・保守・無線・警報・事故の判定 |
| `js/cmd.js` | 指令員の操作の表。操作は全部ここを通して計算へ入れる(担当・確かめ・記録の文) |
| `js/net.js`・`mp.js`・`mp-ui.js`・`firebase-config.js` | マルチプレイ。通信・中身(時計と操作を配り、全員が同じ計算をする)・画面 |
| `database-rules.json` | Firebase の規則(railsim の節だけ)。`python3 tools/build_rules.py` で作る。**鉄道のプロジェクトのコンソールに全文を貼る。発電所のプロジェクトには貼らない** |
| `js/draw.js`・`board.js`・`yard.js`・`dia.js`・`desk.js` | 画面: 共通・運行表示盤・在線と手動進路制御・ダイヤ・ほか |
| `docs/*.pdf`・`docs/html/` | 取扱書 5 冊(規程 OM・駅構内 ST・手順 OP・警報 ARP・異常時 EOP)。**手で直さない**。原稿は `tools/manual/*.js` |
| `js/sound.js`・`js/main.js` | 音(列車無線は標準喚起音、操作は「ピッ」、電話・防災情報・警報・室内の音、ブラウザの声での読み上げ)・起動と時計(現実と同じ速さ。止める・速める操作は無い) |

`layout`〜`world` は画面(DOM)に触らず、Node でもそのまま動く。

- 斜めの線は、ます目で横 1・段 1。画面では一定の倍率で写すので、傾きは必ずそろう。
- PRC は、信号機ごとに一番近い列車だけの進路を取る。ダイヤの順序(`ord`)の前の列車を待つ。

- 表示盤の拡大は `D.zoom`(`draw.js`)。左の画面の上の「表示盤 - 倍率 +」(数字を押すと等倍)か、ホイールで。JR神戸線の盤はホイールが横送りなので Ctrl とホイール。引くと送れる。JR は 3 倍、ほかは 4 倍まで。時計・風速などの帯は動かさない。

### 山陽新幹線だけの仕組み
- `L.atc`: 地上信号機の無い車内信号。`signals` は進路の始まりと閉塞の境で、列車はその先が開いているかだけを受け取り、停止限界の 15 m 手前で止まる速度まで下げる。確認扱い・運転再開は 30 km/h。
- `L.feed`・`L.feedOf`: き電区分。停電した区分の列車は非常ブレーキ。`w.quake`(地震)・`w.trip1`(遮断)・`w.inspect`(点検手配)・`w.powerOn`・`w.powerOff`・`w.resumeAll`(一斉 運転再開)。地震のあった駅間は、初列車が通るまで `w.slow1` に残る。
- `L.rule` の `tsr`(徐行の速さ)・`limp`・`wind`・`site`(駅間の支障の名前と文)で、文と値を路線ごとに変える。

## 試験
```
sh tools/test_all.sh                          # 計算の検査 63 件(約 1 分半)。NG だけ表示
node tools/test_manual.js body 9 5            # 取扱書(異常時)の手順を、そのとおりに操作して通す。最後に none で放置と比べる
node tools/test_ui.js 1920 1080               # 画面の操作(8400 番で web/ を出しておく)
node tools/check_layout.js 1920 1080 7         # はみ出し・見切れ・重なりを約 60 画面で調べる(幅 高さ 時)
node tools/shot.js 出力.png 1920 1080 7 9 yard dia 1 1 7   # 撮影と、はみ出し・重なり(最後の数字は駅 0〜15)
sh tools/test_all_sanyo.sh                    # 山陽新幹線の計算の検査 45 件。JR神戸線は test_all_jr.sh
node tools/test_zoom.js 1920 1080               # 表示盤の拡大(3 路線)
node tools/test_misc.js                          # 細かい操作(Esc・読み直し・警報の「他」・見出しと欄の見切れ・名前)
node tools/test_crank.js 0 24                    # 手回し+単独+停止信号越えで割出しが出ないか(路線 種の数)
node tools/test_noexit.js 4                      # 折返し専用の番線に入れた列車
node tools/test_chatter.js 0 7 0 3               # 警報が短い間に付いたり消えたりしないか(路線 時 分 種)
node tools/test_sound.js                         # 警報と呼出音が重ならないか
node tools/test_mp_same.js 0 30 5                # 操作を入れても、別々の計算が同じになるか
RAIL_FB=フォルダ node tools/test_mp.js room       # マルチの通し(room play host cut late rules)。準備は tools/mp_env.js の頭。見た目は test_mp_look.js
node tools/voice_script.js                       # 運転士の声の台本(docs/voice/。operator.txt は AI Studio を操作する AI に渡す文)を作り直す
node tools/check_wall.js                         # JRの盤の線の途切れを探す
node tools/test_ui_sanyo.js 1920 1080         # 山陽新幹線の画面で、地震から運転再開まで操作する。はみ出しは LINE=2 check_layout.js
```
画面の字を足したら `python3 tools/build_font.py 元のフォルダ`(fonttools・brotli)。`―` と `→` は字体に無いので `—` と `›` を使う。

## 取扱書
画面の「取扱」で綴りを選んで読む。警報の欄を押すと、その警報の処置(`RS.arpOf`)が開く。PDF は着任の画面から。
```
node tools/manual/shots.js          # 画面の見た目を変えた時: 写真の撮り直し(8400 番で web/ を出しておく)
node tools/manual/build.js om st    # 組む(綴りを省くと 5 冊)。はみ出し・無い文書番号があると止まる。--jr は JR神戸線、--sanyo は山陽新幹線(shots.js・play_shots.js も同じ)
```
- 要る物: Noto Serif CJK JP(`apt-get install -y fonts-noto-cjk`)、fonttools・brotli。
- 配線図・進路表・競合表は `facts.js` が連動装置の計算から作る。配線を変えたら組み直すだけでよい。時素・速度など文に書いた数字は、`js/` を変えたら原稿も直す。
- 手順は計算の中で障害を入れて通してから書く。文書番号は変えない(ゲームと原稿が番号でつながる)。

## まだ無い物
始業 6 時前後(始発時の車両の並びが粗い)、代用閉塞、列車無線の会話、在来線のき電区分・停電・地震、新幹線の夜の保守間合いと確認車、乗務員の運用、振替輸送と案内、保存/再開、複数人での分担、Windows 版。
