# あそび箱59 Android アプリ

`web/pc-firebase/` をそのままアプリに入れて動かす。ゲーム・画面・規則のコードは、ここには無い。

- **Web 版を直したら**: もう一度ビルドするだけ。`app/build.gradle.kts` の `copyWeb` が、ビルドのたびに写す。版の番号も `js/version.js` から取る(配る時は `versionCode` を 1 上げる)。
- **開き方**: Android Studio でこの `android` フォルダを開く(Android SDK 35・JDK 17 以上)。コマンドなら `./gradlew assembleDebug`。
- **対応**: Android 8.0 以上。`web/` の隣に置いたまま使う(`../web/pc-firebase` を読む)。

| ファイル | 中身 |
|---|---|
| `MainActivity.kt` | 画面(WebView)、戻る、全画面、写真を選ぶ、時刻・戻るの帯の色 |
| `WebFiles.kt` | 入れたファイルを、公開ページと同じ住所で返す(通信対戦を Web 版と同じ条件で動かすため) |
| `ThemeStore.kt` | 設定のテーマを起動画面にも使う(Android 12 から。11 までの起動画面は端末の明るさ) |
| `BarsLayout.kt` | 帯・カメラの穴・キーボードの分を空けて、そこを塗る |
| `app/src/web/android.js` | アプリの時だけ足す js。Web 版のファイルは変えない |

ルールの動画(`assets/rule-steps/*.mp4`、約 320MB)は入れていない。見る時に公開ページから読む(ネットが要る)。ほかはネットなしで動く(通信対戦は除く)。
