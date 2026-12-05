# あそび箱59 (`web/pc-firebase/`) セキュリティ診断・修正報告書 & Firebase設定手順書

- **作成日**: 2026-12-03
- **対象範囲**: `web/pc-firebase/`（あそび箱59 / PC・Web・Firebase 通信版）
- **対象外（無変更）**: `web/pc/`、`web/lite/`、`web/spi-app/`、他リポジトリ、ゲーム規則 (`core/*.mjs`)、CSS・レイアウト・アニメーション・演出・効果音
- **関連ファイル**:
  - セキュリティルール定義: [`web/pc-firebase/database.rules.json`](../web/pc-firebase/database.rules.json)
  - ブラウザ自動回帰試験: [`tools/tests/test_security_hardening.py`](../tools/tests/test_security_hardening.py)
  - `net.js` 単体試験: [`tools/tests/test_net_security.mjs`](../tools/tests/test_net_security.mjs)

---

## 1. 概要（エグゼクティブサマリ）

`web/pc-firebase/` の全画面・通信クライアント・盤面描画・Service Worker・CSP を対象にセキュリティ診断を実施し、**ゲームの見た目・アニメーション・効果音・ゲーム規則を一切変更せず**、コード側の脆弱性および防御上の弱点をすべて修正しました。あわせて、Firebase Realtime Database に適用する本番用セキュリティルール（`web/pc-firebase/database.rules.json`）を作成しました。

### 診断・修正サマリ一覧

| ID | 重要度 | 分類 | 対象箇所 | 状態 | 対応内容 |
|---|---|---|---|---|---|
| **C-1** | 致命的 | 格納型/通信 XSS（プレイヤー名） | `js/boards/games1.js`, `js/boards/basic.js` | **コード修正済** | 13ゲーム（リバーシ・将棋・5五将棋・四つ並べ・五目ならべ・ヘックス・マンカラ・モリス・チェッカー・チェス・バックギャモン・ドット・碁）の盤側名札で未エスケープだった名前・注記・数値を HTML エスケープ。`online.js` / `net.js` 側でも制御文字除去と文字数制限を実施 |
| **C-2** | 致命的 | Firebase RTDB の権限不足（公開/非公開部屋の全件読み取り・なりすまし書き込みリスク） | `js/net.js`, `database.rules.json` | **コード修正済＋Firebase設定で完了** | 公開ルーム一覧用の最小サマリ `/publicRooms/{roomId}` を分離し、`/rooms` ルートの `.read` / `.write` を完全遮断する `database.rules.json` を作成。旧 Rules 環境でも動作を壊さない後方互換フォールバック付き |
| **C-3** | 致命的 | キック/BAN の再入室制御（キック＝一時退出、BAN＝再入室不可の分離と DB 側強制） | `js/net.js`, `js/online.js`, `database.rules.json`, `tools/tests/firebase-memory-net.js` | **コード修正済＋Firebase設定で完了** | **キック**（一時退出・再入室可能：`kicked/{uid}`）と **BAN**（確認画面で OK 押下後に実行・再入室不可：`banned/{uid}`）を明確に分離。`banned/{uid}` はホスト専用書込とし、BAN 済み UID の再入室をクライアント・RTDB Rules 双方で完全拒否 |
| **H-1** | 高 | ゲスト制御値による XSS（スライドパズル手数） | `js/slide.js`, `js/net.js` | **コード修正済** | `players/{uid}/slide` の `moves`・`elapsedMs`・`slot` を安全な整数へ強制変換し、`players()` でも整数型を必須化 |
| **H-2** | 高 | リモート状態値の未検証 HTML 埋め込み | `js/mines.js`, `js/mine-versus.js`, `js/poet-cards.js`, `js/munage.js`, `js/falling-match.js` | **コード修正済** | マインスイーパーのセルコード、対戦マインスイーパー進捗/点数/コスト、坊主めくり枚数/得点、胸毛絶体絶命ボタン数/残数/当たり番号、落ち物スコア/先取数をすべて安全な範囲の数値へ検証・変換 |
| **H-3** | 高 | ルーム作成時の `/rooms` 全件スキャン・`Math.random()` によるルームコード生成・カーソル更新による帯域増幅 | `js/net.js`, `database.rules.json` | **コード修正済＋Firebase設定で完了** | `crypto.getRandomValues`（棄却サンプリング）による 4 桁ルームコード生成へ変更。`/rooms` ルート全件スキャンを廃止し候補コード単位の個別確認へ変更。公開一覧を `/publicRooms` に分離し、カーソル更新で一覧が書き換わらない設計に変更 |
| **H-4** | 高 | 人狼（`wolf.js`）ホスト交代後の投票暗号化先不整合・鍵差し替え制限・チャット無効化バイパス | `js/wolf.js` | **コード修正済** | `state.wolf.hostUid` を保持し、投票暗号化先を固定 `slot === 0` ではなく実ホスト UID の公開鍵へ修正。公開鍵形式検証と対局中再登録回数の上限（3回）を追加。部屋のチャット無効時に人狼チャットも拒否するよう `canSpeak` を強化 |
| **M-1** | 中 | リモートカーソル UID の DOM `id` 注入 | `js/online.js`, `js/app.js` | **コード修正済** | UID 形式を `^[A-Za-z0-9_-]{1,128}$` で検証し、`rcurHtml()` の `id` エスケープおよび `color` 形式検証を追加 |
| **M-2** | 中 | ワイヤプロトコル区切り文字注入（`\|`, `,`, `:`, `;`, `^`, `~`）およびゲスト `HELLO\|` 偽装 | `js/online.js` | **コード修正済** | `applyRemoteStateOnGuest()` / `syncHostPlayers()` で全トークン・数値を無害化。`handleGuestActionOnHost()` で長さ上限（2048字）・改行/NUL 除去・ゲスト発の `HELLO\|` 拒否を追加 |
| **M-4** | 中 | CSP 未設定とインライン `<script>` | `index.html`, `diag.html`, `js/boot.js`, `js/nine-core-loader.mjs`, `js/diag.js`, `sw.js` | **コード修正済** | インライン `<script>` を外部ファイルへ分離し、`script-src 'self' https://www.gstatic.com`（`'unsafe-inline'`・`'unsafe-eval'` なし）の厳格な CSP を `index.html` / `diag.html` に設定 |
| **L-1** | 低 | ローカル保存写真データ URL の形式検証・未使用プレビュー関数のエスケープ・`esc()` 強化 | `js/art.js`, `js/app.js`, `js/boards/games2.js` | **コード修正済** | `esc()` にシングルクォート (`'`) 追加。`art.js` と `cropModal()` で `data:image/(jpeg\|png\|webp);base64,...` 形式を検証。`cutin` / `fxRun` / `cardsRender` をエスケープ |
| **L-2** | 低 | Service Worker のクエリ付き URL キャッシュ混入防止 | `sw.js` | **コード修正済** | 新規外部スクリプトを `FILES` へ追加し、`CACHE` を `asobipcfb-20261205-security-ban-1` へ更新。クエリ付き URL（`?diag` 等）を Cache API に保存しないよう制限 |
| **R-1** | 情報（設計） | GitHub Pages 同一オリジン共有・既存ゲーム共通シード (`state/seed`)・4 桁ルームコード | 全体設計 | **残存（仕様上の考慮事項）** | 下記「4. 設計上の残存事項と今後の検討ポイント」に記載 |

---

## 2. コード修正の詳細（見た目・アニメーション不変）

本修正では **CSS ファイル・画像/音声アセット・アニメーション制御・ゲーム規則 (`core/*.mjs`) には一切手を触れていません**。変更は以下の防御処理と管理操作（BAN 追加）のみに限定しています。

1. **HTML エスケープと型検証（XSS 対策）**
   - `web/pc-firebase/js/boards/games1.js` (`pair`), `web/pc-firebase/js/boards/basic.js` (`shogi`), `web/pc-firebase/js/boards/games2.js` (`cardsRender`): プレイヤー名・注記・表示文字列をローカル `escH()` でエスケープ。
   - `web/pc-firebase/js/app.js`: グローバル `esc()` に `'` → `&#39;` を追加。`rcurHtml()` で `id` エスケープと CSS 色形式検証を追加。`cropModal()` で画像データ URL と拡大率を検証。
   - `web/pc-firebase/js/art.js`: `safeLocalPhoto()` で `S.set.photo` のデータ URL 形式を検証。`cutin()` / `fxRun()` をエスケープ。
   - `web/pc-firebase/js/slide.js`, `mines.js`, `mine-versus.js`, `poet-cards.js`, `munage.js`, `falling-match.js`: 通信経由の数値・セルコード・枚数・ボタン数・得点を描画前に有限整数へ検証・変換。
2. **通信プロトコルと人狼暗号の堅牢化・キック/BAN 分離**
   - `web/pc-firebase/js/online.js`: `SAFE_UID_RE` による UID 検証、`sanitizeDisplayName()` による制御文字除去と 12 文字制限、ワイヤプロトコル区切り文字サニタイズ、ゲストからの `HELLO|` 拒否を追加。さらにホストのプレイヤー管理メニュー・参加メンバー一覧に **「BAN」ボタン** を追加（押下時に「〇〇をBANしますか」確認ダイアログを表示し、**「OK」** 押下で実行。**「キック」** は一時退出・再入室可能、**「BAN」** は再入室不可）。
   - `web/pc-firebase/js/wolf.js`: `host.state.hostUid` の記録、ゲスト投票暗号化先の実ホスト解決、`isValidWolfKey()` と鍵更新回数上限（3回）の追加、`canSpeak()` での部屋チャット設定連動。
3. **Firebase クライアントとセキュリティルール対応**
   - `web/pc-firebase/js/net.js`:
     - `crypto.getRandomValues` + 棄却サンプリングによる `randomRoomCode()`。
     - 公開ルーム一覧用ノード `/publicRooms/{roomId}` の自動同期（公開設定 ON のホストのみ、最小メタデータのみ書き込み、カーソル更新では一切発火しない）。単独ホスト切断時は `onDisconnect` で `/publicRooms/{roomId}` を自動削除し、再接続 (`restorePresence`) で再登録。
     - **ゼロダウンタイム後方互換**: 新 Rules 未適用時に `/publicRooms` の読み取りが `PERMISSION_DENIED` となった場合のみ従来の `/rooms` 読み取りへフォールバック。`/publicRooms` 書き込み失敗も非致命扱いとし、アプリ更新と Firebase Console 設定のタイミング差で停止しない設計。
     - `createRoom()` から `/rooms` ルート全件読み取りを撤廃し、候補コードごとの個別存在確認へ変更。
     - `banPlayer()` を新設し、`rooms/{roomId}/banned/{uid}` に記録。`joinRoom()` では **BAN 済みユーザーを拒否** し、**キック済みユーザー（未 BAN）は再入室可能** として `kicked/{uid}` をクリアする。
   - `web/pc-firebase/database.rules.json`: 本番適用用の Realtime Database Security Rules（詳細は次節）。
4. **厳格な Content Security Policy (CSP) と外部スクリプト化**
   - `web/pc-firebase/index.html`, `diag.html`: インライン `<script>` を `js/boot.js`, `js/nine-core-loader.mjs`, `js/diag.js` へ分離し、`script-src 'self' https://www.gstatic.com`（`'unsafe-inline'` / `'unsafe-eval'` なし）を設定。Firebase Auth / RTDB / App Check・Web Worker / Blob Worker・Tauri IPC (`ipc:`, `tauri:`)・ローカル画像/動画 (`data:`, `blob:`) をすべて許可。
   - `web/pc-firebase/sw.js`: 新規外部 JS を `FILES` へ追加し、`CACHE` を `asobipcfb-20261205-security-ban-1` へ更新。クエリ付き URL のキャッシュ保存を除外。

---

## 3. Firebase / Google Cloud コンソール設定手順書

コード修正だけでは、悪意あるクライアントが Firebase Realtime Database へ直接 REST API や SDK で接続した場合の防御が完了しません。**以下の手順を順番に実施することで、データベース側まで含めた防御が完成します。**

> **適用の推奨順序（無停止移行）**
> 1. 先に本修正のコード（PR マージ等）を GitHub Pages に反映します。
> 2. その後、以下の **手順 1（Realtime Database ルール公開）** を Firebase コンソールで実施します。
>    ※ 新クライアントは新旧どちらのルールでも動作しますが、旧キャッシュのクライアントは新ルール適用後に公開ルーム一覧の取得ができなくなるため、Service Worker 更新（再読み込み）が必要になります。

---

### 手順 1（最優先・必須）: Realtime Database セキュリティルールの適用

本リポジトリに追加した [`web/pc-firebase/database.rules.json`](../web/pc-firebase/database.rules.json) を Firebase コンソールへ反映します。

#### 操作手順
1. [Firebase コンソール](https://console.firebase.google.com/) を開き、プロジェクト **`asobi-box`** を選択します。
2. 左メニューの **「構築 (Build)」→「Realtime Database」** を開きます。
3. 上部タブから **「ルール (Rules)」** を選択します。
4. 現在のルールをバックアップとしてメモしておきます（万一の切り戻し用）。
5. [`web/pc-firebase/database.rules.json`](../web/pc-firebase/database.rules.json) の中身を**全文コピー**し、エディタの内容をすべて置き換えます。
6. （任意・推奨）画面内の **「ルール プレイグラウンド (Rules Playground)」** で以下をテストします：
   - 未認証 (`Authenticated: オフ`) で `/rooms/1234` 読み取り → **拒否 (Denied)**
   - 認証済み (`Authenticated: オン`) で `/rooms` ルート読み取り → **拒否 (Denied)**
   - 認証済み (`Authenticated: オン`) で `/publicRooms` 読み取り → **許可 (Allowed)**
7. 右上の **「公開 (Publish)」** ボタンを押します（数秒で反映されます）。

#### このルールで守られること
- `/rooms` ルートの `.read: false` / `.write: false` により、**非公開部屋・チャット・写真アイコン・人狼暗号データ・他部屋の盤面の一括取得を完全遮断**。
- `/publicRooms/{roomId}` には公開設定 ON の部屋の最小サマリ（部屋番号・人数・ゲームID・雰囲気など）のみ配置され、チャットや写真は含まれません。
- `rooms/{roomId}/state`・`settings`・`banned` は **現在のホスト (`hostUid === auth.uid`) のみ書き込み可**（BAN された本人は `banned/{uid}` を消せない）。
- `rooms/{roomId}/players/{uid}` は本人のみ書き込み可。ロック中または **BAN 済み** の部屋への再入室は DB 側でも完全拒否（一方、**キックのみ** の場合は再入室可能）。
- `rooms/{roomId}/actions/{aid}` は**部屋に実在する参加者のみ作成可**、かつ `uid === auth.uid` を強制（他者へのなりすまし着手・チャット送信・人狼投票を遮断）。
- ホスト交代（`transferHost`）と 45 秒切断後の自動引き継ぎ（`assumeHost`、`offlineAt` から 40 秒以上経過後のみ許可）に対応。

---

### 手順 2（強く推奨）: Google Cloud Console での API キー制限

`firebaseConfig.apiKey` はブラウザアプリの仕様上クライアントコードに公開されますが、**API キーにリファラー制限と利用 API 制限を設定する**ことで、第三者の無関係なサイトや不要な GCP API での悪用を防げます。

> **⚠️ Windows (`.exe` / Tauri) 版・Android 版・`file://` 利用時の重要な注意点**
> - HTTP リファラー制限を付けると、リファラーが付かない環境（`file://` やネイティブアプリ）からのリクエストは拒否されます。
> - **Web 版（GitHub Pages）だけで使う場合**はそのまま下記リファラー制限を設定して問題ありません。
> - **Windows `.exe`（Tauri WebView2）や Android 版と共用している場合**は、以下のいずれかを選んでください：
>   - **推奨**: Web 版と `.exe` / Android 版で **API キーを分ける**（Web 用キーには HTTP リファラー制限、Android 用キーには Android パッケージ名＋SHA-1 制限、`.exe` 用には API 制限のみ＋App Check 等）。
>   - **同一キーのままにする場合**: まずは **「API の制限」だけ先に設定**し、リファラー制限は Tauri のオリジン（`http://tauri.localhost/*`, `https://tauri.localhost/*`）を含めて `.exe` 実機で動作確認してから適用してください。

#### 操作手順
1. [Google Cloud Console の「API とサービス → 認証情報」](https://console.cloud.google.com/apis/credentials) を開き、プロジェクト **`asobi-box`** を選択します。
2. 「API キー」一覧から、`js/net.js` に記載されているキー（`Browser key (auto created by Firebase)` 等）をクリックします。
3. **「API の制限 (API restrictions)」** で **「キーを制限 (Restrict key)」** を選択し、Firebase Web アプリに必要な以下の API のみをチェックします：
   - **Identity Toolkit API**（匿名ログイン・Firebase Auth に必須）
   - **Token Service API**（認証トークン更新に必須）
   - **Firebase Installations API**（Firebase SDK / App Check 連携）
   - **Firebase App Check API**（App Check を使う場合）
   - **Firebase Management API** 等、不要な管理 API や課金系 API（Maps / Cloud AI など）は含めないこと。
   ※ Realtime Database の通信自体は Auth トークン＋Database Rules で保護されます。
4. （Web 専用キー、または Tauri オリジンを含める場合）**「アプリケーションの制限 (Application restrictions)」** で **「ウェブサイト (Websites)」** を選び、許可するリファラーを追加します：
   - `https://mitsuhira1.github.io/*`
   - `https://asobi-box.firebaseapp.com/*`
   - `https://asobi-box.web.app/*`（Firebase Hosting を使う場合）
   - 開発・テスト用: `http://localhost:*/*`、`http://127.0.0.1:*/*`
   - Tauri `.exe` 共用時（要実機確認）: `http://tauri.localhost/*`、`https://tauri.localhost/*`
5. **「保存 (Save)」** をクリックします（反映まで最大 5 分ほどかかります）。
6. 反映後、公開 URL (`https://mitsuhira1.github.io/Web_app/pc-firebase/`) で匿名ログイン・部屋作成・参加がエラーなく動くことを確認してください。

---

### 手順 3（推奨）: Firebase Authentication の設定確認

1. Firebase コンソール → **「Authentication」→「Sign-in method」** を開きます。
   - **「匿名 (Anonymous)」** のみが有効になっていること（不要なプロバイダが意図せず有効になっていないこと）を確認します。
2. **「Authentication」→「設定 (Settings)」→「承認済みドメイン (Authorized domains)」** を開きます。
   - `mitsuhira1.github.io`、`asobi-box.firebaseapp.com`、`asobi-box.web.app`、`localhost` など**実際に使うドメインだけ**が登録されているか確認し、使っていないテスト用ドメインがあれば削除します。

---

### 手順 4（任意・中長期推奨）: Firebase App Check の導入（自動 Bot 対策）

手順 1〜3 を実施すれば一般攻撃や他部屋覗き見・なりすましは防げますが、自動スクリプトによる大量の匿名ログインや部屋枠埋め（DoS）までさらに抑えたい場合は **Firebase App Check** が有効です。

1. Google Cloud / reCAPTCHA コンソールで **reCAPTCHA v3** サイトキーを発行（対象ドメイン: `mitsuhira1.github.io`, `localhost`）。
2. Firebase コンソール → **「構築」→「App Check」→「アプリ」** で Web アプリを登録し、reCAPTCHA v3 を紐付けます。
3. クライアント（`js/net.js`）に `firebase-app-check.js` の初期化を追加します（本 PR の CSP ではすでに `https://content-firebaseappcheck.googleapis.com` を許可済み。reCAPTCHA v3 導入時は CSP の `script-src` / `frame-src` に `https://www.google.com https://www.gstatic.com` の追加が必要になります）。
4. **重要**: 最初は「強制 (Enforce)」を **OFF（モニタリングのみ）** にして、Web・スマホ・`.exe` からのリクエスト検証率を確認してから強制化してください（`file://` やカスタムスキームの Tauri 環境では reCAPTCHA v3 が通らない場合があるため）。

---

### 手順 5（推奨）: 予算アラート・クォータ監視

- **Spark プラン（無料枠）** のまま運用している場合、Realtime Database の同時接続数（100）や月間ダウンロード上限（10GB）に達すると自動で遮断され、課金は発生しません。ただし異常アクセスに早く気付けるよう、Firebase コンソール → **「使用状況と請求額 (Usage and billing)」** を定期的に確認してください。
- **Blaze プラン（従量課金）** を利用している場合は、Google Cloud Console → **「お支払い」→「予算とアラート」** で月額上限アラート（例: 500円 / 1,000円）を必ず設定してください。

---

## 4. 設計上の残存事項と今後の検討ポイント

以下はコードの局所修正だけでは解消できないアーキテクチャ上の前提であり、今後の運用・改修時の参考として記録します。

1. **GitHub Pages 同一オリジン（`https://mitsuhira1.github.io`）の共有**
   - `web/pc-firebase/` と同一オリジン上に旧版 `web/pc/`、`web/lite/`、`web/spi-app/` が公開されています。同一オリジン上の別ページに XSS が存在すると、`localStorage`（`asobi30pc`）や IndexedDB（Firebase 匿名認証セッション）へ理論上アクセス可能です。将来的に旧版のアーカイブ・縮小や、旧版側への同様の XSS/CSP 対策横展開を検討してください（`docs/PORTING_TODO.md` に記録済み）。
2. **対戦ゲームの共通シード (`state/seed`) の性質**
   - コアエンジン（`asobi-pc-core.mjs`）による通信対戦は、ホスト・ゲスト間で乱数シードと手順配列を共有して同一局面を再現する設計です。そのため、麻雀・トランプ系など非公開情報を持つゲームでは、開発者ツールでメモリや通信を解析する高度な不正者による手札・山札の覗き見をクライアント側だけで完全に防ぐことはできません（人狼 `wolf.js` はホスト保持＋WebCrypto RSA-OAEP 暗号化で秘匿済み、坊主めくり・対戦マインスイーパー・胸毛絶体絶命も秘密情報をホストのメモリ内に限定済み）。完全なチート防止が必要になった場合は Cloud Functions / 専用サーバー権威型への移行が必要です。
3. **4 桁ルームコード（9,000 通り）の仕様上のエントロピー**
   - 遊びやすさ優先の 4 桁数字コード仕様のため、ルールで `/rooms` 一覧取得を塞いだ後も、認証済みユーザーが個別の 4 桁番号を総当たり試行する可能性自体は残ります。知らない人の入室を防ぎたい場合は、参加者が揃った時点で既存の **「部屋をロック」** 機能を使う運用が有効です（今回の Rules によりロック中部屋への新規参加は DB 側でも強制拒否されます）。

---

## 5. 検証結果

### 実施・合格した自動検証
1. **構文・JSON 検証**: 変更・追加および最新本流統合後の全 JS/MJS ファイルの `node --check`、[`web/pc-firebase/database.rules.json`](../web/pc-firebase/database.rules.json) の JSON 構文検証、`node tools/sync_app_name.cjs --check` — **全合格**。
2. **既存 Node 回帰テスト一式**: `tools/tests/test_*.mjs`, `test_*.cjs`, `check_*.cjs`（全ゲームコア規則、マンカラ石移動、胸毛・チンチロ軌道・音声、カーソル送信、transient audio）— **全合格**。
3. **`net.js` 単体セキュリティ検証** (`node tools/tests/test_net_security.mjs`):
   - 新 Rules モード（`/rooms` ルート読取拒否・`/publicRooms` 許可）: `createRoom` の `/rooms` ルート非読取・CSPRNG 4桁コード生成・`publicRooms` サマリ同期・カーソル更新時の非書き込み・公開/非公開切替・**キック後の再入室成功**・**BAN 後の再入室拒否（`banned/{uid}` 保護）**・`slide.moves` 無害化・ホスト交代後の `hostUid` 更新・解散時の両ノード削除 — **合格**。
   - 旧 Rules モード（`/publicRooms` 拒否・`/rooms` 許可）: ゼロダウンタイム後方互換フォールバック — **合格**。
4. **ヘッドレス Chrome (Playwright) 実ブラウザ検証** (`python3 tools/tests/test_security_hardening.py`):
   - 厳格な CSP 下での `index.html`・`diag.html`・外部化モジュール (`boot.js`, `nine-core-loader.mjs`, `diag.js`)・代表ゲーム（リバーシ・将棋・**コネクトフォー木製盤・マンカラ木製盤・クアルト 3D (Three.js)**・バトルシップ・スライド・マインスイーパー＋Worker・坊主めくり・胸毛・人狼＋WebCrypto・ぶにょぶにょ＋Blob Worker）の起動・描画で **CSP 違反 0 件・ページエラー 0 件・コンソールエラー 0 件**。
   - 2 クライアント通信対戦での XSS 入力（HTML タグ・引用符を含む名前、不正な `slide.moves`、不正なマインスイーパーコード、不正なカーソル UID/色）の無害化・エスケープ表示を確認 — **合格**。
   - ワイヤプロトコル区切り文字（`|`, `,`, `:`, `;`, `^`, `~`）を含む名前でのロビー同期継続 — **合格**。
   - 人狼ホスト交代後（slot 1 がホスト）の暗号化投票復号成功と、チャット無効時の人狼チャット拒否 — **合格**。
   - キック後の再入室成功、BAN 押下時の確認ダイアログ（キャンセル時は維持／OK 押下で BAN 実行）、BAN 済みゲストの再入室拒否 — **合格**。

### 未検証（実機・本番環境で確認が必要な事項）
- 本番 Firebase プロジェクト (`asobi-box`) への `database.rules.json` 公開後の 2 端末以上の実通信（公開ルーム一覧・非公開部屋・ロック・キック再入室・BAN 確認＆再入室拒否・ホスト交代・45 秒切断自動引き継ぎ・写真アイコン・人狼・マインスイーパー・スライドパズル）。
- Windows 実機（Edge / Tauri `.exe`）および実スマホ（Android / iOS）での CSP・Service Worker 更新・API キー制限適用後の動作確認。
- 上記確認項目は `docs/CHECKLIST_PENDING.md` の先頭に追加済みです。
