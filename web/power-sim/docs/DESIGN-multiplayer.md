# 発電所シミュレータ マルチプレイ基盤 設計書

対象: 統合版 `unified/index.html`（RBMK、本格エンジン `core/engine.js` 相当を内蔵し結線済み）
実装: `unified/multiplayer.js`（分離モジュール。統合版本体への差分はフック追加のみ）
**最終的な組み込み先は Web アプリ版**（あそび箱と同じ GitHub Web アプリ形式。§12）。統合版は同期ロジックとカーソル表示を実証するためのプロトタイプであり、成果物はすべて Web アプリ版へそのまま移せる分離モジュールとして残す。
参考: あそび箱 pc-firebase 版 `js/net.js` / `js/online.js` の方式（読み取りのみ参照。本書の方式はそれを発電所向けに再構成したもの）

---

## 1. 基本方針

- **ホスト権威型**。ホストのブラウザだけが本格エンジンを回し、状態スナップショットを定期配信する。ゲストは物理を一切回さない（各クライアントで物理を回す方式は、積分刻み・乱数・浮動小数点の差で必ずずれるため採らない）。
- ゲストの操作はすべて「コマンド」としてホストへ送り、ホストが検証してエンジン／UI状態へ適用する。結果は次のスナップショットで全員に返る。
- 倍率・一時停止・初期条件の変更は当直長（またはホスト）の権限。
- あそび箱と同じ Firebase プロジェクト（クライアントコード内に公開されている Web 設定）を使い、データは `powersim/` 配下に分離する。あそび箱の `rooms/` には触れない。

## 2. トランスポート（2系統）

`multiplayer.js` はトランスポート層を差し替え可能にし、2実装を持つ。

| 方式 | 用途 | 備考 |
|---|---|---|
| Firebase (RTDB) | 本命 | あそび箱と同一プロジェクト。パスは `powersim/rooms/{code}` |
| Local (BroadcastChannel + localStorage) | フォールバック／検証用 | 同一ブラウザの別タブ・別ウィンドウ間で動作。Firebase がプロジェクト側制約（Rules 等）で使えない場合でも同期ロジックを実証できる |

画面上部の接続表示で、どちらのトランスポートで接続中かを明示する（ごまかさない）。

## 3. Firebase データ構造

```
powersim/publicRooms/{code}      公開ルーム一覧の最小サマリ（isPublic=true の部屋のみホストが同期）
  roomId, hostUid, hostName, count, phase, createdAt, updatedAt
powersim/rooms/{code}            code は4桁数字（crypto.getRandomValues 生成・rooms ルート読取不可）
  roomId, hostUid, createdAt, isPublic
  state/
    phase          "lobby" | "playing"
    ic             初期条件ID（開始時にホストが確定）
    hostOffline    ホスト切断フラグ（onDisconnect で立つ）
    snap/          ホスト配信スナップショット（§5）
  players/{uid}/
    uid, name, slot, role, color, joinedAt, offline, offlineAt
  actions/{pushId}/   ゲスト→ホストのコマンド（ホストが消費して削除）
    kind, ... , uid
  cursors/{uid}/      { x, y, view, style, active, name, color, at }
  chat/{pushId}/      { uid, name, text, stamp, at }
  oplog/{pushId}/     { uid, name, text, simt, at }  操作ログ（書き込みはホストのみ）
  note/               { text, by, at }               引き継ぎメモ（単一文書）
  kicked/{uid}        キック記録（将来用に予約）
```

- 認証はあそび箱と同じ匿名認証（signInAnonymously）。SDK は gstatic CDN の 11.0.1 を動的 import する（あそび箱と同方式）。
- 公開一覧は `powersim/publicRooms` のみ参照し、`powersim/rooms` ルートの `.read` を閉じる（非公開部屋・チャット・メモの覗き見を遮断。あそび箱 `database.rules.json` と同水準）。本番用ルールは `web/power-sim/database-rules.json` に配置。
- ルームの掃除: 作成から3時間で期限切れ（あそび箱方式）。ホスト解散時は部屋と `publicRooms` を即削除する。

## 4. ルームとロビー

入口はあそび箱の承認済み構成を踏襲し、3カードのみ置く。

1. 部屋を作る（名前入力 → 作成者がホスト）
2. コードで参加（4桁コード入力）
3. 公開ルーム（isPublic の部屋一覧から参加）

ロビー:

- メンバー枠は最大6、入室前後で同じ固定サイズ、空き枠も表示する。
- 各メンバーが役割を選ぶ（§6）。当直長は1名のみ（先着、他者が選ぶと外れる）。
- 設定変更はロビー側で行う（初期条件 IC-01/IC-02、公開/非公開）。盤面側の設定（スタイル・言語）は各自のローカル設定のまま。
- 開始ボタンはホスト（当直長）のみ。「運転開始」で phase=playing となり全員が盤面へ移る。
- 「部屋を出る」「部屋を解散する」は同サイズで隣り合わせ。解散はホストのみ有効、それ以外はグレーアウト。

## 5. 状態同期（スナップショット）

ホストは 200ms 間隔（5Hz）でスナップショットを `state/snap` に書く。操作コマンド適用直後にも即時配信する。

```
snap = {
  seq,                       // 連番（欠落・古い配信の検出用）
  state: sim.getState(),     // エンジン状態（そのまま JSON 化）
  ui: {                      // エンジン外のUI側状態（render が依存するもの全部）
    pumps[8], rodAuto, rodGroup, msivOpen, eccIn, scramEn, coverOpen,
    demandMW, timeScale, feedAuto, feedValve, azActive, turbineTripped
  },
  events: sim.events の末尾12件,
  almLog: 警報履歴の末尾14件,
  acked: { alarmId: 1 }, ackedBy: { alarmId: { name, t } }
}
```

- ゲスト側は「シャドウ sim」に差し替える。`getState()` が最新スナップショットを返し、`step()` と全ての変更メソッドは no-op。統合版の描画ループ・render は無改造でそのまま動く（履歴 hist はゲスト側でもスナップショットの時刻から同じ規則で自前蓄積し、トレンドを描く）。
- ゲストのローカル操作は捕捉フェーズで横取りしてコマンド化し、ローカルでは実行しない（楽観的反映もしない。反映はスナップショット経由のみ＝表示が常にホストの真実と一致する）。

### コマンド一覧（actions）

| kind | 内容 | 実行 |
|---|---|---|
| act | `act` 名（doAct の体系をそのまま使う） | ホストの doAct |
| pump | `idx`, `on` | pumps[idx] 更新 → setPumpsRunning |
| scale | `value`（0/1/5/20） | timeScale 変更（当直長/ホストのみ） |
| ic | `ic`（rated/low_power_test） | エンジン再生成（当直長/ホストのみ） |
| slider | `value`（棒スライダ 0..100） | commandRods |
| ack | `id`（警報ID） | acked/ackedBy 更新 |
| fault | トラブル注入（別ラインのトラブル基盤用に予約） | 将来 PPSHooks.execFault |

## 6. 役割と権限

| 役割 | 操作できる範囲 |
|---|---|
| 当直長 chief | 全操作 ＋ 倍率・一時停止 ＋ 初期条件 ＋ トラブル承認（将来） |
| 原子炉操作員 reactor | 制御棒（引抜/挿入/保持/自動/群）、主循環ポンプ、AZ-5・復帰、給水は不可、ECCS・自動スクラム切替 |
| タービン操作員 turbine | タービン発電機（停止/復帰、主蒸気弁、タービン弁）、送電指令、給水（自動/手動・弁） |
| インストラクター instructor | 盤面操作はしない。トラブル注入・評価（将来のトラブル基盤が使う） |
| 見学 observer | 表示のみ（チャット・メモも読み取りのみ） |

- 役割外のコントロールは**消さずにグレーアウト**する（共通ルール）。グレーアウトは見た目だけに頼らず、(1) ゲスト側のコマンド送信前チェック、(2) ホスト側の受信時検証、の二重で守る。ホスト本人のUIにも自分の役割のグレーアウトを適用する（ホストは技術的権限として当直長を兼務できるが、既定は役割どおり）。
- ホスト（エンジン実行者）は技術的属性であり、役割とは別。作成者は初期役割＝当直長。

## 7. カーソル共有

- 自分のポインタ位置を `#app` の矩形で正規化した相対座標（0..1）で送る。送信は 100ms スロットル＋変化時のみ（あそび箱の POINTER_INTERVAL_MS=100 と同方式）。
- 送信内容: `{ x, y, view, style, active, name, color }`。view/style を含めるので、受信側は相手が見ている画面をラベルで判別できる。
- 受信側は相手カーソルを、色付き矢印＋名前タグ（色ドット＝プレイヤーアイコン代わりの色丸＋頭文字）で盤面上に表示し、requestAnimationFrame で線形補間して滑らかに追随させる。自分のカーソルは通常表示のまま（自カーソルは描かない）。
- 主操作盤・系統図・補助の全タブで同じ仕組み（座標は #app 基準なのでタブに依らない）。
- 切断時は onDisconnect でカーソルを消す。再接続・UID再発行で残るゴーストは、players に存在しない uid のカーソルを表示しないことで防ぐ。

## 8. 共同作業の要素

- **警報の確認**: 確認はコマンド化し、ホストが `ackedBy` に「誰が・いつ」を記録してスナップショットで配信する。確認した人の名前は操作ログと MP パネルの警報確認欄に表示される。
- **操作ログ**: ホストが一元書き込みする（順序が一意になる）。ホスト自身の操作も同じログに残る。表示は MP パネルに時系列で出す。
- **引き継ぎメモ**: `note` に単一文書として保持。全員（見学除く）が編集でき、保存はデバウンスで自動。最終編集者名と時刻を表示する。
- **チャット**: テキスト送信に加え、あそび箱のスタンプ方式の考え方を流用した定型スタンプ（「了解」「確認」「注意」「待機」「異常」「交代」）のチップを置く。画像スタンプ資産は流用せず、盤面様式に合わせた文字チップとする。

## 9. 切断・再接続・ホスト退出

- 切断検出は `.info/connected` ＋ onDisconnect（あそび箱方式）。切断したプレイヤーは席を残したまま `offline` 表示になり、戻れば同じ席・役割に復帰する。
- **ホスト退出＝セッション終了**（明示仕様）。ホストが「部屋を解散する」を押すと部屋データを削除し、ゲスト全員に「ホストが解散しました。セッションを終了します」の画面を出す。
- ホストの異常切断（タブを閉じる等）では onDisconnect が `state/hostOffline=true` と自分の offline を立てる。ゲストは「ホスト切断 — 再接続待ち」バナーを表示する。ホストが戻れば（同一ルームに再入室）スナップショット配信が再開し、バナーは消える。ホスト移譲（エンジンの引き継ぎ）はしない。エンジン内部状態の注入ができないため、別ブラウザへの無停止移譲は本設計の対象外とする。
- ゲストの退出は自分の players/cursors を削除するだけ（セッションは継続）。

## 10. 統合版への差分（最小限）

`unified/index.html` への変更は次の3点のみとし、先行変更（7セグメント、目盛、単位欄、言語切替）を壊さない。

1. UI の IIFE 末尾に `window.PPSHooks` を追加（getSnapshot / applySnapshot / execCommand / ゲスト用シャドウ sim の差し替え）。
2. 操作ログ用に、クリックハンドラの各分岐と doAct 末尾へ通知呼び出しを数行追加。
3. `</body>` 直前に `<script src="multiplayer.js"></script>` を追加。

MP のUI（入口・ロビー・MPパネル・カーソル・バナー）はすべて multiplayer.js が動的に構築し、盤面様式（鋼板グレー・直角・タグ plate）に合わせる。

## 11. Firebase Rules について（実測結果あり）

- 本実装はプロジェクト自体を変更しない。`powersim/` パスへの書き込み可否は本番 Rules に依存する。
- **実測（2026-12-05）**: 匿名認証トークンの取得は成功したが、そのトークンでの `powersim/` への読み書きは RTDB Rules により **Permission denied** だった。現行 Rules は `rooms/`（あそび箱）側にのみ許可がある構成と判断される。
- そのため Firebase 方式で実際に遊ぶには、Firebase コンソールで Rules に `powersim/rooms` の節を追加する必要がある（あそび箱の rooms と同等の検証: 本人の players ノード更新、本人の uid を持つ actions の作成、ホストの state 更新、等）。Rules の変更はユーザーの判断で行うものとし、本実装では行わない。
- 同期ロジックの実証は Local トランスポート（BroadcastChannel）で完了している。Rules が通れば、トランスポートを Firebase に切り替えるだけで同じフローが動く設計。
- なお、この VM の検証用 Chromium からは gstatic の SDK を直接取得できない（egress プロキシ認証のため）。これは利用者側ブラウザの制約ではない。

## 12. Web アプリ版への配置（最終組み込み先）

実装形式は、あそび箱と同じ **GitHub Web アプリ形式**（Web_app リポジトリにフォルダを置いて GitHub Pages で公開、ビルドなし・複数ファイル構成）とする。フォルダ構成はあそび箱 pc-firebase の流儀（`index.html` が `js/` 以下のファイルを読み込む）に合わせる。

想定配置（フォルダ名は Web アプリ版の制作時に確定）:

```
web/powersim/                     （例。あそび箱の web/pc-firebase と同格）
  index.html                      盤面の器。js/ 以下を読み込む
  js/
    engine.js                     本格エンジン（core/engine.js と同一物）
    engine-pwr.js / engine-bwr.js / engine-steam.js / engine-gtcc.js / engine-hydro.js
    sim-ui.js                     盤面メイン（sim を保持するモジュール）
      └ 末尾に pps-hooks.js のブロックを組み込む（window.PPSHooks）
    multiplayer.js                本実装（unified/multiplayer.js をそのまま配置）
    trouble.js                    トラブル基盤（別ライン。PPSHooks と同居可）
  css/                            盤面・MP のスタイル
  DESIGN-multiplayer.md           本書
```

移行時の作業は次の3点だけで済むようにしてある。

1. `multiplayer.js` をそのまま `js/` に置く。本体への依存は `window.PPSHooks` と下記の DOM 契約のみで、ファイルパスや単体 HTML 構造には依存しない。
2. `pps-hooks.js`（フックの正本。プロトタイプでは `apply-mp-hooks.py` が unified/index.html の IIFE 末尾へ差し込んでいる）を、Web アプリ版では盤面メインモジュールの末尾に組み込む。
3. `index.html` から `<script src="js/multiplayer.js"></script>` を読み込む。

### multiplayer.js の組み込み契約

- API: `window.PPSHooks`（getSnapshot / applySnapshot / execCommand / noteAck / noteAckAll / setGuestMode / isGuest）と、操作ログ通知 `window.PPSOpLog`（盤面側の操作分岐から呼ぶ）。
- DOM: `#app`（盤面ルート。カーソル層の基準矩形）、`#gearBtn`（ヘッダ。MP ボタンをその直前に挿入する）、`#tabs [data-view]`（自カーソルの画面名の追跡）、操作要素の属性体系（`data-act` / `data-pump` / `data-ackone` / `data-fpact` / `data-ic` / `#tabs [data-scale]` / `#fpTitle` / `#fpPanel`）。
- 盤面側の状態はエンジン `getState()` と UI 状態（pumps 配列、rodAuto、demandMW、timeScale、acked 等）をスナップショットに含めること（§5）。

なお Web_app リポジトリへの書き込みは従来どおり許可制であり、本設計・実装の段階ではリポジトリへは一切触れない。組み込みは引き継ぎ ZIP＋メモで行う。

## 14. 2〜6号機への広げ方(2026-12-07〜。`js/mp-plant.js`)
- 2〜6号機は `js/mp-plant.js` が `window.PPSHooks` を作る(号機の計算 `engine-*.js` の直後に読む。`firebase-config.js` も読む。`multiplayer.js` はページの終わり)。
- **送る物**: 計算(Simulator)の中身を JSON の**文字列**にして `state.snap.sim` に入れる(Firebase のキーに使えない字・空の配列が消える問題を避ける)。出来事の記録 `events` は新しい 20 件だけ。画面の変数(警報の確認・カバーの開閉・模擬速度など。号機ごとの表 `CFG.vars`)を `vars`、盤のボタンの点灯(on/sel)を `cls`(0〜3 の並び)で送る。1 回 3〜6 KB。
- **ゲスト**: 計算の `step` は進めず、今の状態を返すだけ(画面はいつもどおり描く・音も鳴る)。受け取った中身は、自分の計算に元からある名前で、型が同じ物だけ入れる(`__proto__` などは入れない)。初期条件が違えば、画面の初期条件の関数(`resetSim`/`initSim`)で読み直してから入れる。
- **操作**: ゲストが盤のボタンを押す・離す・クリックすると `{kind:"ev", ev:"pd"|"pu"|"pl"|"pc"|"click", path:"#id" または "#親のid>子の番号…", d:クリックの回数}` を送り、ホストの画面で同じボタンに同じ操作の出来事を起こす(長押しで続けて動く制御棒もそのまま届く)。道すじは決まった形だけ受け付け、盤の中のボタンだけにする。
- **各自の画面だけの物**(送らない): タブ・記録計のデータ・盤の照明・ランプ試験・記録計の送り/消去・言語・号機の切り替え。
- **役割**: 盤の欄の見出しで分ける(`CFG.R`=1 人目の操作員、`CFG.T`=2 人目、`CFG.A`=警報=見学以外の全員、トリップ=操作員なら誰でも、初期条件・模擬速度・初期状態=当直長)。役割の名前も号機ごと(汽力: ボイラ/タービン、GTCC: GT/ST・HRSG、水力: 水車/系統)。役割の id は 1号機と同じ(Rules の決まりのまま)。
- **権限外のボタン**は薄くしない(発電所の決まり「効かないボタンも薄くしない」)。押すと上に「その操作は … の権限外です」の帯が出て、何も起きない。
- 部屋の `state.plant` に号機を入れる。別の号機の部屋に参加しようとしたら、その号機の画面へ移って入り直す。メニューの「マルチ」も全号機で選べる。
- 訓練(シナリオ)はホストが始める。ゲストの「始める」は押せない(ホストの計算の変化は見える。進み具合の窓はホストだけ)。

## 13. 割り切り（今回の範囲外）

- 他プラント（PWR 等の見本）への展開は統合版で実証してから。
- トラブル注入そのものは別ライン（トラブル基盤）の担当。本書ではコマンド種別 `fault` とインストラクター役割の受け口だけを用意する。
- ホスト移譲、観戦者の途中参加時の履歴再生、oplog の間引き（上限は表示側で最新60件。DB側の pruning は将来課題）。
- 公開ルーム一覧は Firebase 方式でのみ提供（Local 方式はコード参加のみ）。
