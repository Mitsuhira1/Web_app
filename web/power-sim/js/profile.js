/* 運転員プロフィール(表示名とアイコン)。全号機とメニュー共通。2026-12-12 ユーザーの指示:
 * - 自分の表示名とアイコンを付けられる。初回起動時に設定画面を出す(スキップ可)。Windows 7 風。
 * - あとから［設定］の「プロフィール」で変えられる。
 * - アイコンは自分で画像を選び、位置・拡大・回転して切り抜ける。初期アイコン(仕事用 6 種・かわいい系 2 種。仕事用の 1 つは Teams の既定と同じ、名前の頭文字)も選べる。
 * - 変えたら、マルチプレイ中でも自分と相手の画面にすぐ反映する(js/multiplayer.js が "pps-profile-change" を受ける)。
 * 保存: localStorage "pps-profile" = { name, icon, done }。icon は "d:<初期アイコン名>" か、96px の JPEG の data URL。 */
(function () {
  "use strict";
  var KEY = "pps-profile", MAXN = 16, MAXIC = 15000;
  var SVG = {
    hat: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\"><defs><linearGradient id=\"hBg\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#3a4f68\"/><stop offset=\"1\" stop-color=\"#1a2636\"/></linearGradient><linearGradient id=\"hSh\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ffffff\"/><stop offset=\".55\" stop-color=\"#e9ecef\"/><stop offset=\"1\" stop-color=\"#b7bec6\"/></linearGradient><linearGradient id=\"hSd\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0\" stop-color=\"#000\" stop-opacity=\"0\"/><stop offset=\"1\" stop-color=\"#000\" stop-opacity=\".18\"/></linearGradient><linearGradient id=\"hVz\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#f2f4f6\"/><stop offset=\"1\" stop-color=\"#a9b1ba\"/></linearGradient></defs><rect width=\"100\" height=\"100\" fill=\"url(#hBg)\"/><ellipse cx=\"52\" cy=\"76\" rx=\"36\" ry=\"4\" fill=\"#0c121a\" opacity=\".45\"/><path d=\"M24 68 C22 44 36 28 56 28 C74 28 84 42 83 64 L83 68Z\" fill=\"url(#hSh)\"/><path d=\"M24 68 C22 44 36 28 56 28 C74 28 84 42 83 64 L83 68Z\" fill=\"url(#hSd)\"/><path d=\"M52 28.3 C44 34 40 48 40 68 L47 68 C47 50 50 36 58 28.4 C56 28.1 54 28.1 52 28.3Z\" fill=\"#ffffff\"/><path d=\"M58 28.4 C50 36 47 50 47 68\" stroke=\"#c8ced5\" stroke-width=\".9\" fill=\"none\"/><path d=\"M13 70 C15 66 20 64.5 26 65 L24 70Z\" fill=\"url(#hVz)\"/><path d=\"M12 70.5 C12 67 18 66 26 66.5 L86 66.5 C88 66.5 89 67.5 89 69 L89 70 C89 71.5 88 72.3 86 72.3 L18 72.3 C14 72.3 12 71.8 12 70.5Z\" fill=\"url(#hVz)\"/><path d=\"M12.5 69.4 C13 67.4 18 66.8 26 67.2 L86 67.2\" stroke=\"#fff\" stroke-width=\".8\" fill=\"none\"/><g transform=\"translate(66 50)\"><rect x=\"-7\" y=\"-7\" width=\"14\" height=\"14\" rx=\"1\" fill=\"#fff\" stroke=\"#c4cad1\" stroke-width=\".5\"/><path d=\"M-2 -5.6 H2 V-2 H5.6 V2 H2 V5.6 H-2 V2 H-5.6 V-2 H-2Z\" fill=\"#139a4d\"/></g><path d=\"M33 40 C37 34 43 31 48 30\" stroke=\"#fff\" stroke-width=\"2.6\" fill=\"none\" stroke-linecap=\"round\" opacity=\".9\"/></svg>",
    ctrl: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\"><defs><linearGradient id=\"cPn\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#9fb3a6\"/><stop offset=\"1\" stop-color=\"#7c9084\"/></linearGradient><linearGradient id=\"cDk\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#6d7f74\"/><stop offset=\"1\" stop-color=\"#3c4842\"/></linearGradient><linearGradient id=\"cCe\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#1b2024\"/><stop offset=\"1\" stop-color=\"#3a4248\"/></linearGradient><linearGradient id=\"cFl\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#565d63\"/><stop offset=\"1\" stop-color=\"#2a2e32\"/></linearGradient></defs><rect width=\"100\" height=\"100\" fill=\"url(#cCe)\"/><rect x=\"0\" y=\"6\" width=\"100\" height=\"3\" fill=\"#e8f0ff\" opacity=\".35\"/><rect x=\"0\" y=\"14\" width=\"100\" height=\"56\" fill=\"url(#cPn)\"/><g fill=\"#2f3a33\" opacity=\".55\"><rect x=\"0\" y=\"14\" width=\"100\" height=\"1\"/><rect x=\"33\" y=\"14\" width=\".8\" height=\"56\"/><rect x=\"66\" y=\"14\" width=\".8\" height=\"56\"/></g><g><rect x=\"4\" y=\"18\" width=\"4\" height=\"3\" fill=\"#f0c040\"/><rect x=\"9\" y=\"18\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"14\" y=\"18\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"19\" y=\"18\" width=\"4\" height=\"3\" fill=\"#e04a3a\"/><rect x=\"24\" y=\"18\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"4\" y=\"22\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"9\" y=\"22\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"14\" y=\"22\" width=\"4\" height=\"3\" fill=\"#f0c040\"/><rect x=\"19\" y=\"22\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"24\" y=\"22\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"38\" y=\"18\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"43\" y=\"18\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"48\" y=\"18\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"53\" y=\"18\" width=\"4\" height=\"3\" fill=\"#f0c040\"/><rect x=\"58\" y=\"18\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"38\" y=\"22\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"43\" y=\"22\" width=\"4\" height=\"3\" fill=\"#e04a3a\"/><rect x=\"48\" y=\"22\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"53\" y=\"22\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"58\" y=\"22\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"71\" y=\"18\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"76\" y=\"18\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"81\" y=\"18\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"86\" y=\"18\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"91\" y=\"18\" width=\"4\" height=\"3\" fill=\"#f0c040\"/><rect x=\"71\" y=\"22\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"76\" y=\"22\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"81\" y=\"22\" width=\"4\" height=\"3\" fill=\"#f0c040\"/><rect x=\"86\" y=\"22\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/><rect x=\"91\" y=\"22\" width=\"4\" height=\"3\" fill=\"#e9e4cf\"/></g><g fill=\"#f3f0e6\" stroke=\"#2a2f2c\" stroke-width=\".4\"><rect x=\"4\" y=\"29\" width=\"5\" height=\"12\"/><rect x=\"11\" y=\"29\" width=\"5\" height=\"12\"/><rect x=\"18\" y=\"29\" width=\"5\" height=\"12\"/><rect x=\"25\" y=\"29\" width=\"5\" height=\"12\"/><rect x=\"37\" y=\"29\" width=\"5\" height=\"12\"/><rect x=\"44\" y=\"29\" width=\"5\" height=\"12\"/><rect x=\"51\" y=\"29\" width=\"5\" height=\"12\"/><rect x=\"58\" y=\"29\" width=\"5\" height=\"12\"/><rect x=\"70\" y=\"29\" width=\"5\" height=\"12\"/><rect x=\"77\" y=\"29\" width=\"5\" height=\"12\"/><rect x=\"84\" y=\"29\" width=\"5\" height=\"12\"/><rect x=\"91\" y=\"29\" width=\"5\" height=\"12\"/></g><g fill=\"#c0392b\"><rect x=\"4.6\" y=\"35\" width=\"3.8\" height=\".8\"/><rect x=\"11.6\" y=\"33\" width=\"3.8\" height=\".8\"/><rect x=\"18.6\" y=\"36\" width=\"3.8\" height=\".8\"/><rect x=\"25.6\" y=\"34\" width=\"3.8\" height=\".8\"/><rect x=\"37.6\" y=\"33\" width=\"3.8\" height=\".8\"/><rect x=\"44.6\" y=\"35\" width=\"3.8\" height=\".8\"/><rect x=\"51.6\" y=\"34\" width=\"3.8\" height=\".8\"/><rect x=\"58.6\" y=\"36\" width=\"3.8\" height=\".8\"/><rect x=\"70.6\" y=\"34\" width=\"3.8\" height=\".8\"/><rect x=\"77.6\" y=\"33\" width=\"3.8\" height=\".8\"/><rect x=\"84.6\" y=\"35\" width=\"3.8\" height=\".8\"/><rect x=\"91.6\" y=\"34\" width=\"3.8\" height=\".8\"/></g><g stroke=\"#1e5a2a\" stroke-width=\"1.1\" fill=\"none\"><path d=\"M4 50 H30 M17 50 V58 M37 50 H63 M50 50 V58 M70 50 H96 M83 50 V58\"/></g><g><circle cx=\"10\" cy=\"58\" r=\"2\" fill=\"#d23a2c\"/><circle cx=\"24\" cy=\"58\" r=\"2\" fill=\"#2f9a4a\"/><circle cx=\"43\" cy=\"58\" r=\"2\" fill=\"#2f9a4a\"/><circle cx=\"57\" cy=\"58\" r=\"2\" fill=\"#d23a2c\"/><circle cx=\"76\" cy=\"58\" r=\"2\" fill=\"#2f9a4a\"/><circle cx=\"90\" cy=\"58\" r=\"2\" fill=\"#2f9a4a\"/></g><path d=\"M0 70 L100 70 L100 78 L0 78Z\" fill=\"url(#cDk)\"/><path d=\"M-4 100 L8 76 L92 76 L104 100Z\" fill=\"url(#cFl)\"/><path d=\"M8 76 L92 76\" stroke=\"#a9b4ad\" stroke-width=\".8\"/><g fill=\"#1a1e21\"><rect x=\"14\" y=\"79\" width=\"16\" height=\"3\" rx=\"1\"/><rect x=\"42\" y=\"79\" width=\"16\" height=\"3\" rx=\"1\"/><rect x=\"70\" y=\"79\" width=\"16\" height=\"3\" rx=\"1\"/></g></svg>",
    ctwr: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\"><defs><linearGradient id=\"tSky\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#1d2f4d\"/><stop offset=\".55\" stop-color=\"#6c6f88\"/><stop offset=\".82\" stop-color=\"#d79a6c\"/><stop offset=\"1\" stop-color=\"#f2c79a\"/></linearGradient><linearGradient id=\"tCc\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0\" stop-color=\"#c9c3ba\"/><stop offset=\".35\" stop-color=\"#a8a39b\"/><stop offset=\".75\" stop-color=\"#6f6c68\"/><stop offset=\"1\" stop-color=\"#4c4a48\"/></linearGradient><radialGradient id=\"tSt\" cx=\".5\" cy=\".6\" r=\".5\"><stop offset=\"0\" stop-color=\"#f4efe9\" stop-opacity=\".95\"/><stop offset=\".6\" stop-color=\"#e6ddd4\" stop-opacity=\".7\"/><stop offset=\"1\" stop-color=\"#d9cfc6\" stop-opacity=\"0\"/></radialGradient><linearGradient id=\"tGd\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#2a2c31\"/><stop offset=\"1\" stop-color=\"#121317\"/></linearGradient></defs><rect width=\"100\" height=\"100\" fill=\"url(#tSky)\"/><ellipse cx=\"34\" cy=\"26\" rx=\"22\" ry=\"16\" fill=\"url(#tSt)\"/><ellipse cx=\"46\" cy=\"14\" rx=\"20\" ry=\"13\" fill=\"url(#tSt)\"/><ellipse cx=\"70\" cy=\"32\" rx=\"18\" ry=\"13\" fill=\"url(#tSt)\"/><ellipse cx=\"78\" cy=\"20\" rx=\"17\" ry=\"11\" fill=\"url(#tSt)\"/><path d=\"M14 86 C19 70 21 56 18 40 L46 40 C43 56 45 70 50 86Z\" fill=\"url(#tCc)\"/><path d=\"M18 40 L46 40\" stroke=\"#5b5955\" stroke-width=\"1\"/><path d=\"M14 86 L50 86\" stroke=\"#3a3836\" stroke-width=\"1.4\"/><path d=\"M58 86 C62 72 64 61 62 48 L84 48 C82 61 84 72 88 86Z\" fill=\"url(#tCc)\"/><path d=\"M62 48 L84 48\" stroke=\"#5b5955\" stroke-width=\"1\"/><g stroke=\"#585652\" stroke-width=\".4\" opacity=\".6\"><path d=\"M15.5 82 L48.5 82 M58.8 82 L87.2 82\"/></g><rect x=\"0\" y=\"86\" width=\"100\" height=\"14\" fill=\"url(#tGd)\"/><rect x=\"0\" y=\"80\" width=\"13\" height=\"6\" fill=\"#2c2e33\"/><rect x=\"88\" y=\"78\" width=\"12\" height=\"8\" fill=\"#2c2e33\"/><rect x=\"52\" y=\"76\" width=\"5\" height=\"10\" fill=\"#33353a\"/><g fill=\"#ffcf7a\"><rect x=\"3\" y=\"82\" width=\"1.4\" height=\"1\"/><rect x=\"8\" y=\"82\" width=\"1.4\" height=\"1\"/><rect x=\"91\" y=\"81\" width=\"1.4\" height=\"1\"/><rect x=\"95\" y=\"83\" width=\"1.4\" height=\"1\"/><rect x=\"54\" y=\"79\" width=\"1\" height=\"1\"/></g><circle cx=\"54.5\" cy=\"75.5\" r=\".8\" fill=\"#ff4a3a\"/></svg>",
    pylon: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\"><defs><linearGradient id=\"pSky\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#3c6ea8\"/><stop offset=\".7\" stop-color=\"#9fc0de\"/><stop offset=\"1\" stop-color=\"#dfe9f2\"/></linearGradient><linearGradient id=\"pHl\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#5d7a56\"/><stop offset=\"1\" stop-color=\"#34472f\"/></linearGradient></defs><rect width=\"100\" height=\"100\" fill=\"url(#pSky)\"/><path d=\"M0 86 C20 78 34 82 52 79 C70 76 84 80 100 77 L100 100 L0 100Z\" fill=\"#7d9a8e\" opacity=\".55\"/><path d=\"M0 92 C24 86 44 90 62 87 C78 85 90 88 100 86 L100 100 L0 100Z\" fill=\"url(#pHl)\"/><g stroke=\"#3a3f45\" fill=\"none\" stroke-width=\".55\"><path d=\"M0 30 Q14 36 22 33 M0 46 Q11 51 19 48 M0 62 Q12 66 21 64 M78 33 Q88 37 100 31 M81 48 Q90 52 100 47 M79 64 Q89 67 100 63\"/></g><g stroke=\"#2b3036\" fill=\"none\"><path d=\"M41 95 L47 10 M59 95 L53 10\" stroke-width=\"1.3\"/><path d=\"M47 10 L53 10 L50 5Z\" stroke-width=\"1\"/><path d=\"M22 33 L78 33 M19 48 L81 48 M21 64 L79 64\" stroke-width=\"1.2\"/><path d=\"M45.4 33 L22 36.5 L45 38 M54.6 33 L78 36.5 L55 38 M44.3 48 L19 51.5 L44 53 M55.7 48 L81 51.5 L56 53 M43 64 L21 67.5 L43 69 M57 64 L79 67.5 L57 69\" stroke-width=\".7\"/><path d=\"M47 14 L52.7 22 L46.4 28 L54 33 L45.7 39 L54.8 44 L45 50 L55.4 56 L44.2 62 L56 68 L43.4 75 L57 81 L42.4 88 L58 95 M53 14 L47.3 22 L53.6 28 L46 33 L54.3 39 L45.2 44 L55 50 L44.6 56 L55.8 62 L44 68 L56.6 75 L43 81 L57.6 88 L42 95\" stroke-width=\".5\"/></g><g stroke=\"#cfd6dc\" stroke-width=\"1.6\"><path d=\"M22 33 V38 M78 33 V38 M19 48 V53 M81 48 V53 M21 64 V69 M79 64 V69\"/></g><g fill=\"#2b3036\"><rect x=\"21.3\" y=\"37.6\" width=\"1.4\" height=\"1.2\"/><rect x=\"77.3\" y=\"37.6\" width=\"1.4\" height=\"1.2\"/><rect x=\"18.3\" y=\"52.6\" width=\"1.4\" height=\"1.2\"/><rect x=\"80.3\" y=\"52.6\" width=\"1.4\" height=\"1.2\"/><rect x=\"20.3\" y=\"68.6\" width=\"1.4\" height=\"1.2\"/><rect x=\"78.3\" y=\"68.6\" width=\"1.4\" height=\"1.2\"/></g><g stroke=\"#2b3036\" stroke-width=\".7\" fill=\"none\"><path d=\"M0 40 Q11 45 22 38.5 M78 38.5 Q90 45 100 39 M0 55 Q9 59 19 53.5 M81 53.5 Q91 59 100 54 M0 71 Q10 75 21 69.5 M79 69.5 Q90 75 100 70\"/></g></svg>",
    dam: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\"><defs><linearGradient id=\"dSky\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#4a86c0\"/><stop offset=\"1\" stop-color=\"#cfe2f1\"/></linearGradient><linearGradient id=\"dMtL\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0\" stop-color=\"#2f5a35\"/><stop offset=\"1\" stop-color=\"#3f7244\"/></linearGradient><linearGradient id=\"dMtR\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0\" stop-color=\"#2c5232\"/><stop offset=\"1\" stop-color=\"#244428\"/></linearGradient><linearGradient id=\"dCn\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0\" stop-color=\"#a7a49d\"/><stop offset=\".45\" stop-color=\"#d9d6cf\"/><stop offset=\"1\" stop-color=\"#8f8c86\"/></linearGradient><linearGradient id=\"dFl\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ffffff\"/><stop offset=\"1\" stop-color=\"#d4e8f4\"/></linearGradient><linearGradient id=\"dRv\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#4f8aa6\"/><stop offset=\"1\" stop-color=\"#2c5870\"/></linearGradient></defs><rect width=\"100\" height=\"100\" fill=\"url(#dSky)\"/><path d=\"M0 46 L14 32 L26 40 L38 28 L52 36 L66 26 L80 34 L100 24 L100 60 L0 60Z\" fill=\"#6f9a86\"/><path d=\"M0 48 C10 40 18 42 24 46 L32 100 L0 100Z\" fill=\"url(#dMtL)\"/><path d=\"M100 46 C90 40 82 42 76 46 L68 100 L100 100Z\" fill=\"url(#dMtR)\"/><path d=\"M22 46 Q50 38 78 46 L72 90 Q50 84 28 90Z\" fill=\"url(#dCn)\"/><path d=\"M22 46 Q50 38 78 46\" stroke=\"#f3f1ec\" stroke-width=\"2\" fill=\"none\"/><path d=\"M22 46 Q50 38 78 46 L77.6 48.4 Q50 40.6 22.4 48.4Z\" fill=\"#7e7b74\" opacity=\".5\"/><g fill=\"#5f5c56\"><rect x=\"40\" y=\"40.2\" width=\"2.6\" height=\"3.2\"/><rect x=\"45.8\" y=\"39.6\" width=\"2.6\" height=\"3.2\"/><rect x=\"51.6\" y=\"39.6\" width=\"2.6\" height=\"3.2\"/><rect x=\"57.4\" y=\"40.2\" width=\"2.6\" height=\"3.2\"/></g><path d=\"M43 43 L57 43 C58 60 59 76 61 88 L39 88 C41 76 42 60 43 43Z\" fill=\"url(#dFl)\"/><g stroke=\"#bcd6e6\" stroke-width=\".5\"><path d=\"M46 45 C45.5 60 44.5 76 43 88 M50 44.6 V88 M54 45 C54.5 60 55.5 76 57 88\"/></g><path d=\"M28 90 Q50 84 72 90 L74 100 L26 100Z\" fill=\"url(#dRv)\"/><path d=\"M34 90 C40 86 46 87 50 85 C54 87 60 86 66 90 C60 93 40 93 34 90Z\" fill=\"#fff\"/></svg>",
    shiba: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\"><rect width=\"100\" height=\"100\" fill=\"#dfe7ee\"/><path d=\"M24 44 L28 18 L44 34Z\" fill=\"#c98a4b\"/><path d=\"M76 44 L72 18 L56 34Z\" fill=\"#c98a4b\"/><path d=\"M28.5 38 L30 24 L39 33Z M71.5 38 L70 24 L61 33Z\" fill=\"#f1d9bd\"/><ellipse cx=\"50\" cy=\"56\" rx=\"29\" ry=\"26\" fill=\"#d39556\"/><path d=\"M50 50 C38 50 28 60 30 72 C34 82 44 84 50 84 C56 84 66 82 70 72 C72 60 62 50 50 50Z\" fill=\"#f6ead9\"/><ellipse cx=\"38\" cy=\"54\" rx=\"3.2\" ry=\"3.6\" fill=\"#1d1712\"/><ellipse cx=\"62\" cy=\"54\" rx=\"3.2\" ry=\"3.6\" fill=\"#1d1712\"/><circle cx=\"39\" cy=\"53\" r=\"1\" fill=\"#fff\"/><circle cx=\"63\" cy=\"53\" r=\"1\" fill=\"#fff\"/><ellipse cx=\"50\" cy=\"64\" rx=\"4.4\" ry=\"3.2\" fill=\"#1d1712\"/><path d=\"M50 67 V71 M50 71 Q46 75 42 72 M50 71 Q54 75 58 72\" stroke=\"#1d1712\" stroke-width=\"1.4\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M24 40 C24 20 76 20 76 40Z\" fill=\"#f4f5f6\"/><path d=\"M24 40 C26 30 40 24 50 24\" stroke=\"#fff\" stroke-width=\"2\" fill=\"none\"/><rect x=\"18\" y=\"38\" width=\"64\" height=\"6\" rx=\"3\" fill=\"#d5d9dd\"/><rect x=\"46\" y=\"22\" width=\"8\" height=\"17\" rx=\"3\" fill=\"#e4e7ea\"/><g transform=\"translate(36 32)\"><rect x=\"-3.5\" y=\"-3.5\" width=\"7\" height=\"7\" fill=\"#fff\" stroke=\"#c9ced3\" stroke-width=\".4\"/><path d=\"M-1 -2.8 H1 V-1 H2.8 V1 H1 V2.8 H-1 V1 H-2.8 V-1 H-1Z\" fill=\"#169c4a\"/></g></svg>",
    cat: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\"><rect width=\"100\" height=\"100\" fill=\"#dfe7ee\"/><path d=\"M23 48 L25 16 L45 34Z\" fill=\"#8e9298\"/><path d=\"M77 48 L75 16 L55 34Z\" fill=\"#8e9298\"/><path d=\"M27.5 40 L28.5 24 L39 33Z M72.5 40 L71.5 24 L61 33Z\" fill=\"#efc9c4\"/><ellipse cx=\"50\" cy=\"57\" rx=\"29\" ry=\"25\" fill=\"#9a9ea4\"/><path d=\"M50 56 C40 56 32 63 33 72 C36 80 44 82 50 82 C56 82 64 80 67 72 C68 63 60 56 50 56Z\" fill=\"#f6f4f0\"/><ellipse cx=\"38\" cy=\"54\" rx=\"3.2\" ry=\"3.6\" fill=\"#1d1712\"/><ellipse cx=\"62\" cy=\"54\" rx=\"3.2\" ry=\"3.6\" fill=\"#1d1712\"/><circle cx=\"39\" cy=\"53\" r=\"1\" fill=\"#fff\"/><circle cx=\"63\" cy=\"53\" r=\"1\" fill=\"#fff\"/><path d=\"M47.6 62.5 L52.4 62.5 L50 65.2Z\" fill=\"#d9828c\"/><path d=\"M50 65.2 V67.5 M50 67.5 Q47 70.5 44 68.5 M50 67.5 Q53 70.5 56 68.5\" stroke=\"#1d1712\" stroke-width=\"1.4\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M32 64 L21 62.5 M32 67 L21 68.5 M68 64 L79 62.5 M68 67 L79 68.5\" stroke=\"#6b6f74\" stroke-width=\".8\" stroke-linecap=\"round\"/><path d=\"M40 37 L41.5 44 M50 35 V42 M60 37 L58.5 44\" stroke=\"#7c8086\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><path d=\"M24 40 C24 20 76 20 76 40Z\" fill=\"#f4f5f6\"/><path d=\"M24 40 C26 30 40 24 50 24\" stroke=\"#fff\" stroke-width=\"2\" fill=\"none\"/><rect x=\"18\" y=\"38\" width=\"64\" height=\"6\" rx=\"3\" fill=\"#d5d9dd\"/><rect x=\"46\" y=\"22\" width=\"8\" height=\"17\" rx=\"3\" fill=\"#e4e7ea\"/><g transform=\"translate(36 32)\"><rect x=\"-3.5\" y=\"-3.5\" width=\"7\" height=\"7\" fill=\"#fff\" stroke=\"#c9ced3\" stroke-width=\".4\"/><path d=\"M-1 -2.8 H1 V-1 H2.8 V1 H1 V2.8 H-1 V1 H-2.8 V-1 H-1Z\" fill=\"#169c4a\"/></g></svg>"
  };
  var WORK = ["init", "hat", "ctrl", "ctwr", "pylon", "dam"], CUTE = ["shiba", "cat"];
  var NAMES = {
    init: ["頭文字", "Initials", "Инициалы"], hat: ["保安帽", "Hard hat", "Каска"], ctrl: ["中央制御室", "Control room", "БЩУ"],
    ctwr: ["冷却塔", "Cooling tower", "Градирня"], pylon: ["送電鉄塔", "Pylon", "Опора ЛЭП"], dam: ["ダム", "Dam", "Плотина"],
    shiba: ["柴犬", "Shiba", "Сиба"], cat: ["猫", "Cat", "Кошка"]
  };
  // 前の版の初期アイコンは近い物へ読み替える(保存済み・相手から届いた分)
  var OLD = { plant: "ctwr", tower: "pylon", helmet: "hat", worker: "init", meter: "ctrl", atom: "ctrl", bolt: "init", ctower: "ctwr" };
  var COL = ["#4f6b8a", "#5b6f5a", "#7a5c4f", "#5d5a7a", "#466d78", "#7a6a45", "#6b5068", "#3f5f7f"];
  function initials(nm) {
    var w = String(nm || "").trim().split(/[\s\u3000]+/).filter(Boolean);
    if (!w.length) return "?";
    var c = function (x) { return Array.from(x); };
    if (w.length > 1) return (c(w[0])[0] + c(w[w.length - 1])[0]).toUpperCase();
    var a = c(w[0]);
    return /^[A-Za-z0-9]/.test(a[0]) ? a[0].toUpperCase() : a.slice(0, 2).join("");
  }
  function initSVG(nm) {
    var t = initials(nm), h = 0, i;
    for (i = 0; i < String(nm || "").length; i++) h = (h * 31 + String(nm).charCodeAt(i)) >>> 0;
    var fs = Array.from(t).length > 1 ? 36 : 44;
    t = t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="' + COL[h % COL.length] + '"/><text x="50" y="50" dy=".35em" text-anchor="middle" font-family="Segoe UI,Meiryo,Yu Gothic UI,sans-serif" font-size="' + fs + '" font-weight="600" fill="#fff">' + t + '</text></svg>';
  }
  var DEF_ICON = "d:init";
  var $ = function (q, r) { return (r || document).querySelector(q); };
  var lang = function () { return (document.documentElement.getAttribute("data-plang") || document.documentElement.lang || "ja").toLowerCase(); };
  var T = function (ja, en, ru) { var l = lang(); return l.indexOf("ja") === 0 ? ja : (l.indexOf("ru") === 0 && ru ? ru : en); };
  var defName = function () { return T("運転員", "Operator", "Оператор"); };

  function cleanName(s) { return String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, MAXN); }
  function validIcon(ic) {
    if (typeof ic !== "string") return false;
    var m = /^d:([a-z]{2,12})$/.exec(ic);
    if (m) return m[1] === "init" || !!SVG[m[1]] || !!OLD[m[1]];
    return ic.length <= MAXIC && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(ic);
  }
  function norm(ic) { var m = /^d:(\w+)$/.exec(ic); return m && OLD[m[1]] ? "d:" + OLD[m[1]] : ic; }
  function load() {
    var p = null;
    try { p = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) {}
    if (!p || typeof p !== "object") p = {};
    var nm = cleanName(p.name);
    if (!nm) { try { nm = cleanName(localStorage.getItem("pps-mp-name")); } catch (e) {} }
    return { name: nm, icon: validIcon(p.icon) ? norm(p.icon) : DEF_ICON, done: !!p.done };
  }
  var cur = load();
  function save(p, silent) {
    cur = { name: cleanName(p.name) || defName(), icon: validIcon(p.icon) ? p.icon : DEF_ICON, done: true };
    try { localStorage.setItem(KEY, JSON.stringify(cur)); localStorage.setItem("pps-mp-name", cur.name); } catch (e) {}
    if (!silent) { try { window.dispatchEvent(new CustomEvent("pps-profile-change", { detail: { name: cur.name, icon: cur.icon } })); } catch (e) {} }
    paintAll();
  }
  function iconSrc(ic, name) {
    if (!validIcon(ic)) ic = DEF_ICON;
    var m = /^d:(\w+)$/.exec(ic);
    if (!m) return ic;
    var k = OLD[m[1]] || m[1];
    var svg = k === "init" ? initSVG(name == null ? (cur.name || defName()) : name) : SVG[k];
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }
  /* アイコンの <img>。角丸の四角(Windows 7 のユーザー画像に合わせる) */
  function iconEl(ic, size, alt, name) {
    var im = document.createElement("img");
    im.className = "ppf-av"; im.src = iconSrc(ic, name); im.width = size; im.height = size; im.alt = alt || ""; im.draggable = false;
    im.style.width = im.style.height = size + "px"; im.style.borderRadius = Math.max(2, Math.round(size * 0.1)) + "px";
    return im;
  }
  function iconHTML(ic, size, alt, name) { var d = document.createElement("div"); d.appendChild(iconEl(ic, size, alt, name)); return d.innerHTML; }
  // 画面のあちこちに置いた [data-ppf-me] を今のプロフィールで描き直す
  function paintAll() {
    [].forEach.call(document.querySelectorAll("[data-ppf-me]"), function (el) {
      var sz = +el.getAttribute("data-ppf-me") || 24;
      if (el.tagName === "BUTTON") { var tl = T("プロフィール", "Profile", "Профиль"); el.title = tl; el.setAttribute("aria-label", tl + ": " + (cur.name || defName())); }
      el.innerHTML = ""; el.appendChild(iconEl(cur.icon, sz, ""));
      if (el.hasAttribute("data-ppf-name")) { var s = document.createElement("span"); s.textContent = cur.name || defName(); el.appendChild(s); }
    });
  }

  /* ---------- ウィンドウ ---------- */
  var IC_APP = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="5" r="3" fill="#dfe6ef" stroke="#3d4654" stroke-width=".8"/><path d="M2.5 15c.5-4 10.5-4 11 0z" fill="#dfe6ef" stroke="#3d4654" stroke-width=".8"/><path d="M4.8 4.6c0-3 6.4-3 6.4 0z" fill="#f2c230"/></svg>';
  function btn(txt, cls) { var b = document.createElement("button"); b.type = "button"; b.className = "ppf-b" + (cls ? " " + cls : ""); b.textContent = txt; return b; }
  function mkWin(title, wide) {
    var ov = document.createElement("div"); ov.className = "ppf-ov"; ov.setAttribute("data-nolang", "");
    var w = document.createElement("div"); w.className = "ppf-win" + (wide ? " ppf-wide" : ""); w.setAttribute("role", "dialog"); w.setAttribute("aria-modal", "true"); w.setAttribute("aria-label", title);
    w.innerHTML = '<i class="w7-g"></i><i class="w7-g"></i><i class="w7-g"></i><i class="w7-g"></i><div class="ppf-tb"><span class="ppf-ic">' + IC_APP + '</span><span class="ppf-tt"></span><span class="w7-cap"><button type="button" class="w7-cls ppf-x"><i></i></button></span></div><div class="ppf-cl"></div>';
    $(".ppf-tt", w).textContent = title;
    var x = $(".ppf-x", w); x.title = T("閉じる", "Close", "Закрыть"); x.setAttribute("aria-label", x.title);
    ov.appendChild(w); document.body.appendChild(ov);
    // タイトル帯で動かす
    $(".ppf-tb", w).addEventListener("pointerdown", function (e) {
      if (e.target.closest(".w7-cap") || e.button !== 0) return; e.preventDefault();
      var sx = e.clientX, sy = e.clientY, ox = parseFloat(w.style.left) || 0, oy = parseFloat(w.style.top) || 0;
      function mv(ev) { w.style.left = (ox + ev.clientX - sx) + "px"; w.style.top = (oy + ev.clientY - sy) + "px"; w.style.setProperty("--gx", -(ox + ev.clientX - sx) + "px"); w.style.setProperty("--gy", -(oy + ev.clientY - sy) + "px"); }   // ガラスの光の筋は画面に固定
      function up() { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); }
      window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
    });
    var me = { ov: ov, win: w, cl: $(".ppf-cl", w), x: x, onEsc: null };
    me.layer = { el: ov, isOpen: function () { return ov.isConnected; }, close: function () { if (me.onEsc) me.onEsc(); } };
    if (window.PPSWin && PPSWin.raiseLayer) PPSWin.raiseLayer(me.layer);
    else ov.style.zIndex = 9000;
    ov.style.zIndex = Math.max(9000, +ov.style.zIndex || 0);
    ov.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && me.onEsc) { e.preventDefault(); e.stopPropagation(); me.onEsc(); }
      if (e.key !== "Tab") return;
      var f = [].filter.call(w.querySelectorAll("button:not([disabled]),input:not([disabled]):not([type=file]),[tabindex='0']"), function (el) { return el.offsetParent !== null; });
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    me.close = function () { if (window.PPSWin && PPSWin.removeLayer) PPSWin.removeLayer(me.layer); ov.remove(); };
    return me;
  }

  /* ---------- プロフィールの窓(初回起動 / 設定) ---------- */
  var open1 = null;
  function openProfile(mode, opener) {
    if (open1) { try { $("input", open1.win).focus(); } catch (e) {} return; }
    var first = mode === "first";
    var W = mkWin(first ? T("発電所運転シミュレータ", "Power Plant Simulator", "Симулятор электростанции") : T("プロフィール", "Profile", "Профиль"), !first);
    open1 = W;
    var draft = { name: cur.name || "", icon: cur.icon }, srcImg = null, cropState = null;
    var cl = W.cl; cl.classList.add(first ? "ppf-wiz" : "ppf-set");
    var body = document.createElement("div"); body.className = "ppf-body";
    var h = document.createElement("h1"); h.className = "ppf-h"; h.textContent = first ? T("運転員プロフィールを設定してください", "Set up your operator profile", "Настройте профиль оператора") : T("プロフィール", "Profile", "Профиль");
    body.appendChild(h);
    var p = document.createElement("p"); p.className = "ppf-p";
    p.textContent = T("表示名とアイコンは、マルチプレイでほかの運転員の画面にも表示されます。あとから［設定］の［プロフィール］でいつでも変更できます。",
      "Your display name and icon are shown to other operators in multiplayer. You can change them any time in Settings > Profile.",
      "Имя и значок видны другим операторам в сетевой игре. Их можно изменить в Настройки > Профиль.");
    body.appendChild(p);
    var row = document.createElement("div"); row.className = "ppf-row"; body.appendChild(row);
    var left = document.createElement("div"); left.className = "ppf-left"; row.appendChild(left);
    var big = document.createElement("div"); big.className = "ppf-big"; left.appendChild(big);
    var fi = document.createElement("input"); fi.type = "file"; fi.accept = "image/*"; fi.hidden = true; left.appendChild(fi);
    var bPick = btn(T("画像を選択...", "Choose image...", "Выбрать...")); left.appendChild(bPick);
    var bCrop = btn(T("切り抜きを調整...", "Adjust crop...", "Обрезка...")); left.appendChild(bCrop);
    var right = document.createElement("div"); right.className = "ppf-right"; row.appendChild(right);
    var nid = "ppfName" + Date.now();
    right.insertAdjacentHTML("beforeend", '<label class="ppf-l" for="' + nid + '"></label><input class="ppf-tb2" type="text" id="' + nid + '" maxlength="' + MAXN + '" autocomplete="off"><span class="ppf-hint"></span>');
    $(".ppf-l", right).textContent = T("表示名", "Display name", "Имя");
    var nin = $("input", right); nin.value = draft.name; nin.placeholder = defName();
    $(".ppf-hint", right).textContent = T("16文字まで。ほかの運転員にはこの名前で表示されます。", "Up to 16 characters. Others will see you by this name.", "До 16 символов. Так вас увидят другие.");
    right.insertAdjacentHTML("beforeend", '<div class="ppf-sep"><span></span><i></i></div>');
    $(".ppf-sep span", right).textContent = T("アイコンを選ぶ", "Choose an icon", "Выберите значок");
    var grid = document.createElement("div"); grid.className = "ppf-grid"; grid.setAttribute("role", "radiogroup"); grid.setAttribute("aria-label", T("アイコン", "Icon", "Значок")); right.appendChild(grid);
    var tiles = [];
    WORK.concat(CUTE).forEach(function (k) {
      var t = btn("", "ppf-tile"); t.setAttribute("role", "radio"); var nm = NAMES[k]; t.title = T(nm[0], nm[1], nm[2]); t.setAttribute("aria-label", t.title);
      t.appendChild(iconEl("d:" + k, 52, "")); t.dataset.ic = "d:" + k;
      t.addEventListener("click", function () { draft.icon = "d:" + k; refresh(); });
      grid.appendChild(t); tiles.push(t);
    });
    var tImg = btn("", "ppf-tile ppf-tadd"); tImg.title = T("画像から作る", "From an image", "Из изображения"); tImg.setAttribute("aria-label", tImg.title);
    tImg.innerHTML = '<span class="ppf-addbox"><svg width="28" height="24" aria-hidden="true"><path d="M2 5 L10 5 L12 8 L26 8 L26 22 L2 22Z" fill="#f7d77a" stroke="#c9a23a"/><path d="M14 12 L14 19 M10.5 15.5 L17.5 15.5" stroke="#3a6ea5" stroke-width="2"/></svg></span>';
    grid.appendChild(tImg);
    cl.appendChild(body);
    var cmd = document.createElement("div"); cmd.className = "ppf-cmd"; cl.appendChild(cmd);
    var bOk, bCancel, bApply, bSkip;
    if (first) {
      var note = document.createElement("span"); note.className = "ppf-note";
      note.textContent = T("スキップすると「運転員」と既定のアイコンで始めます。", "If you skip, you start as \"Operator\" with the default icon.", "При пропуске будут имя «Оператор» и значок по умолчанию.");
      cmd.appendChild(note);
      bSkip = btn(T("スキップ", "Skip", "Пропустить")); cmd.appendChild(bSkip);
      bOk = btn(T("完了", "Finish", "Готово"), "ppf-def"); cmd.appendChild(bOk);
    } else {
      bOk = btn("OK", "ppf-def"); cmd.appendChild(bOk);
      bCancel = btn(T("キャンセル", "Cancel", "Отмена")); cmd.appendChild(bCancel);
      bApply = btn(T("適用", "Apply", "Применить")); cmd.appendChild(bApply);
    }
    function dirty() { return cleanName(nin.value) !== (cur.name || "") || draft.icon !== cur.icon; }
    function refresh() {
      var nmNow = cleanName(nin.value) || defName();
      big.innerHTML = ""; big.appendChild(iconEl(draft.icon, 104, T("今のアイコン", "Current icon", "Текущий значок"), nmNow));
      tiles.forEach(function (t) { if (t.dataset.ic === "d:init") { t.innerHTML = ""; t.appendChild(iconEl("d:init", 52, "", nmNow)); } });
      tiles.forEach(function (t) { var on = t.dataset.ic === draft.icon; t.classList.toggle("on", on); t.setAttribute("aria-checked", on ? "true" : "false"); });
      var custom = draft.icon.indexOf("data:") === 0;
      tImg.classList.toggle("on", custom); tImg.setAttribute("aria-checked", custom ? "true" : "false");
      bCrop.disabled = !srcImg;
      if (bApply) bApply.disabled = !dirty();
    }
    nin.addEventListener("input", refresh);
    function close() { W.close(); open1 = null; if (opener && opener.isConnected) { try { opener.focus(); } catch (e) {} } }
    function commit() { save({ name: nin.value, icon: draft.icon }); refresh(); }
    bOk.addEventListener("click", function () { commit(); close(); });
    if (bSkip) bSkip.addEventListener("click", function () { save({ name: defName(), icon: DEF_ICON }); close(); });
    if (bCancel) bCancel.addEventListener("click", close);
    if (bApply) bApply.addEventListener("click", function () { commit(); });
    W.x.addEventListener("click", function () { if (first) save({ name: cur.name || defName(), icon: cur.icon }); close(); });
    W.onEsc = function () { if (cropOpen) return; if (first) return; close(); };
    function pickFile() { fi.value = ""; fi.click(); }
    bPick.addEventListener("click", pickFile);
    tImg.addEventListener("click", function () { if (srcImg) openCrop(); else pickFile(); });
    bCrop.addEventListener("click", function () { if (srcImg) openCrop(); });
    fi.addEventListener("change", function () {
      var f = fi.files && fi.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var im = new Image();
        im.onload = function () { srcImg = im; cropState = null; openCrop(); };
        im.onerror = function () { alertBox(T("この画像は読み込めませんでした。JPEG・PNG などの画像を選んでください。", "This image could not be read. Please choose a JPEG or PNG image.", "Не удалось прочитать изображение. Выберите JPEG или PNG.")); };
        im.src = rd.result;
      };
      rd.readAsDataURL(f);
    });
    var cropOpen = false;
    function openCrop() {
      cropOpen = true;
      Crop(srcImg, cropState, function (res, st) {
        cropOpen = false; cropState = st;
        if (res) { draft.icon = res; }
        refresh();
        try { bPick.focus(); } catch (e) {}
      });
    }
    function alertBox(msg) {
      var A = mkWin(T("プロフィール", "Profile", "Профиль"));
      A.cl.innerHTML = '<div class="ppf-body ppf-al"><svg width="32" height="32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#2f6fc0"/><rect x="14.5" y="13" width="3" height="11" fill="#fff"/><rect x="14.5" y="7.5" width="3" height="3" fill="#fff"/></svg><p></p></div><div class="ppf-cmd"></div>';
      $("p", A.cl).textContent = msg;
      var ok = btn("OK", "ppf-def"); $(".ppf-cmd", A.cl).appendChild(ok);
      var done = function () { A.close(); try { bPick.focus(); } catch (e) {} };
      ok.addEventListener("click", done); A.x.addEventListener("click", done); A.onEsc = done; ok.focus();
    }
    refresh();
    setTimeout(function () { try { nin.focus(); nin.select(); } catch (e) {} }, 30);
  }

  /* ---------- 切り抜き(位置・拡大・回転) ---------- */
  var VIEW = 300, BOX = 220, OUT = 96;
  function Crop(img, st, done) {
    var W = mkWin(T("アイコンの切り抜き", "Crop icon", "Обрезка значка"), true);
    var s = st ? { z: st.z, r: st.r, x: st.x, y: st.y } : { z: 1, r: 0, x: 0, y: 0 };
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    var base = BOX / Math.min(iw, ih);
    W.cl.classList.add("ppf-crop");
    W.cl.innerHTML = '<div class="ppf-body ppf-crow"><div class="ppf-stage"><canvas width="' + VIEW + '" height="' + VIEW + '" tabindex="0"></canvas><span class="ppf-sh"></span></div>'
      + '<div class="ppf-ctl"><span class="ppf-l ppf-pvt"></span><div class="ppf-pvs"></div>'
      + '<label class="ppf-l ppf-zl"></label><div class="ppf-sl"><svg width="16" height="16" aria-hidden="true"><circle cx="6.5" cy="6.5" r="5" fill="none" stroke="#333" stroke-width="1.5"/><path d="M10 10 L15 15" stroke="#333" stroke-width="2"/><path d="M4 6.5 L9 6.5" stroke="#333" stroke-width="1.4"/></svg><input type="range" class="ppf-z" min="100" max="400" step="1"><svg width="16" height="16" aria-hidden="true"><circle cx="6.5" cy="6.5" r="5" fill="none" stroke="#333" stroke-width="1.5"/><path d="M10 10 L15 15" stroke="#333" stroke-width="2"/><path d="M4 6.5 L9 6.5 M6.5 4 L6.5 9" stroke="#333" stroke-width="1.4"/></svg><span class="ppf-v ppf-zv"></span></div>'
      + '<label class="ppf-l ppf-rl"></label><div class="ppf-sl"><input type="range" class="ppf-r" min="-180" max="180" step="1"><span class="ppf-v ppf-rv"></span></div>'
      + '<div class="ppf-rb"></div></div></div><div class="ppf-cmd"></div>';
    var cv = $("canvas", W.cl), cx = cv.getContext("2d");
    $(".ppf-sh", W.cl).textContent = T("ドラッグで位置、ホイールで拡大", "Drag to move, wheel to zoom", "Перетащите; колесо — масштаб");
    $(".ppf-pvt", W.cl).textContent = T("プレビュー", "Preview", "Просмотр");
    var zIn = $(".ppf-z", W.cl), rIn = $(".ppf-r", W.cl);
    var zl = $(".ppf-zl", W.cl), rl = $(".ppf-rl", W.cl);
    zIn.id = "ppfZ" + Date.now(); rIn.id = "ppfR" + Date.now();
    zl.setAttribute("for", zIn.id); rl.setAttribute("for", rIn.id);
    zl.textContent = T("拡大", "Zoom", "Масштаб"); rl.textContent = T("回転", "Rotate", "Поворот");
    cv.setAttribute("aria-label", T("切り抜く範囲。矢印キーで位置、＋/−で拡大", "Crop area. Arrow keys move, +/− zoom", "Область. Стрелки — сдвиг, +/− — масштаб"));
    var pvs = $(".ppf-pvs", W.cl), pcs = [96, 48, 24].map(function (n) { var c = document.createElement("canvas"); c.width = c.height = n; c.style.width = c.style.height = n + "px"; c.style.borderRadius = Math.round(n * 0.1) + "px"; c.className = "ppf-pc"; pvs.appendChild(c); return c; });
    var rb = $(".ppf-rb", W.cl);
    var bL = btn("", "ppf-sq"), bR = btn("", "ppf-sq"), bRe = btn(T("元に戻す", "Reset", "Сбросить"));
    bL.title = T("左に90°回転", "Rotate 90° left", "Повернуть влево"); bR.title = T("右に90°回転", "Rotate 90° right", "Повернуть вправо");
    bL.setAttribute("aria-label", bL.title); bR.setAttribute("aria-label", bR.title);
    bL.innerHTML = '<svg width="16" height="16" aria-hidden="true"><path d="M4 9 A5 5 0 1 0 6 4.5" fill="none" stroke="#1e3287" stroke-width="1.8"/><path d="M2 3 L7 3 L5 8Z" fill="#1e3287"/></svg>';
    bR.innerHTML = '<svg width="16" height="16" aria-hidden="true"><path d="M12 9 A5 5 0 1 1 10 4.5" fill="none" stroke="#1e3287" stroke-width="1.8"/><path d="M14 3 L9 3 L11 8Z" fill="#1e3287"/></svg>';
    bRe.classList.add("ppf-push"); rb.appendChild(bL); rb.appendChild(bR); rb.appendChild(bRe);
    var cmd = $(".ppf-cmd", W.cl), bOk = btn("OK", "ppf-def"), bCa = btn(T("キャンセル", "Cancel", "Отмена"));
    cmd.appendChild(bOk); cmd.appendChild(bCa);
    function wrapR(r) { r = ((r + 180) % 360 + 360) % 360 - 180; return Math.round(r); }
    function drawTo(c, size, cut) {
      // cut: 切り抜く四角の一辺を size に合わせる。表示用は窓全体(VIEW)に四角(BOX)を中央に置く
      var g = c.getContext("2d"), k = size / (cut ? BOX : VIEW);
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = "#3a3a3a"; g.fillRect(0, 0, size, size);
      g.save(); g.translate(size / 2 + s.x * k, size / 2 + s.y * k); g.rotate(s.r * Math.PI / 180);
      var sc = base * s.z * k; g.scale(sc, sc); g.imageSmoothingQuality = "high"; g.drawImage(img, -iw / 2, -ih / 2); g.restore();
    }
    function draw() {
      drawTo(cv, VIEW, false);
      var o = (VIEW - BOX) / 2, rr = 22;
      cx.save(); cx.fillStyle = "rgba(0,0,0,.55)"; cx.beginPath(); cx.rect(0, 0, VIEW, VIEW);
      cx.moveTo(o + rr, o); cx.arcTo(o + BOX, o, o + BOX, o + BOX, rr); cx.arcTo(o + BOX, o + BOX, o, o + BOX, rr); cx.arcTo(o, o + BOX, o, o, rr); cx.arcTo(o, o, o + BOX, o, rr); cx.closePath();
      cx.fill("evenodd");
      cx.strokeStyle = "#fff"; cx.lineWidth = 2; cx.beginPath();
      cx.moveTo(o + rr, o); cx.arcTo(o + BOX, o, o + BOX, o + BOX, rr); cx.arcTo(o + BOX, o + BOX, o, o + BOX, rr); cx.arcTo(o, o + BOX, o, o, rr); cx.arcTo(o, o, o + BOX, o, rr); cx.closePath(); cx.stroke();
      cx.strokeStyle = "rgba(255,255,255,.45)"; cx.lineWidth = 1; cx.beginPath();
      [1, 2].forEach(function (i) { var p = o + BOX * i / 3 + .5; cx.moveTo(p, o); cx.lineTo(p, o + BOX); cx.moveTo(o, p); cx.lineTo(o + BOX, p); });
      cx.stroke(); cx.restore();
      pcs.forEach(function (c) { drawTo(c, c.width, true); });
      zIn.value = Math.round(s.z * 100); rIn.value = s.r;
      $(".ppf-zv", W.cl).textContent = Math.round(s.z * 100) + "%"; $(".ppf-rv", W.cl).textContent = s.r + "°";
    }
    zIn.addEventListener("input", function () { s.z = (+zIn.value) / 100; draw(); });
    rIn.addEventListener("input", function () { s.r = +rIn.value; draw(); });
    bL.addEventListener("click", function () { s.r = wrapR(s.r - 90); draw(); });
    bR.addEventListener("click", function () { s.r = wrapR(s.r + 90); draw(); });
    bRe.addEventListener("click", function () { s = { z: 1, r: 0, x: 0, y: 0 }; draw(); });
    cv.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return; e.preventDefault(); cv.focus();
      var k = VIEW / (cv.getBoundingClientRect().width || VIEW), sx = e.clientX, sy = e.clientY, ox = s.x, oy = s.y;
      try { cv.setPointerCapture(e.pointerId); } catch (er) {}
      function mv(ev) { s.x = ox + (ev.clientX - sx) * k; s.y = oy + (ev.clientY - sy) * k; draw(); }
      function up() { cv.removeEventListener("pointermove", mv); cv.removeEventListener("pointerup", up); cv.removeEventListener("pointercancel", up); }
      cv.addEventListener("pointermove", mv); cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    });
    cv.addEventListener("wheel", function (e) { e.preventDefault(); s.z = Math.max(1, Math.min(4, s.z * Math.exp(-e.deltaY * 0.0015))); draw(); }, { passive: false });
    cv.addEventListener("keydown", function (e) {
      var d = e.shiftKey ? 10 : 2, hit = true;
      if (e.key === "ArrowLeft") s.x -= d; else if (e.key === "ArrowRight") s.x += d;
      else if (e.key === "ArrowUp") s.y -= d; else if (e.key === "ArrowDown") s.y += d;
      else if (e.key === "+" || e.key === "=") s.z = Math.min(4, s.z * 1.1); else if (e.key === "-") s.z = Math.max(1, s.z / 1.1);
      else hit = false;
      if (hit) { e.preventDefault(); draw(); }
    });
    function finish(ok) {
      var res = null;
      if (ok) {
        var c = document.createElement("canvas"); c.width = c.height = OUT; drawTo(c, OUT, true);
        var q = 0.88; res = c.toDataURL("image/jpeg", q);
        while (res.length > MAXIC && q > 0.3) { q -= 0.12; res = c.toDataURL("image/jpeg", q); }
        if (!validIcon(res)) res = null;
      }
      W.close(); done(res, { z: s.z, r: s.r, x: s.x, y: s.y });
    }
    bOk.addEventListener("click", function () { finish(true); });
    bCa.addEventListener("click", function () { finish(false); });
    W.x.addEventListener("click", function () { finish(false); });
    W.onEsc = function () { finish(false); };
    draw(); cv.focus();
  }

  /* ---------- 設定のウィンドウの「プロフィール」の行(2・3・8〜10号機・1号機) ---------- */
  function hookSettings() {
    if (!window.PPSWin || !PPSWin.addSettingsRow || hookSettings.done) return;
    hookSettings.done = true;
    PPSWin.addSettingsRow(function (T2) {
      var row = document.createElement("div"); row.className = "w7row ppf-srow";
      var me = document.createElement("span"); me.className = "ppf-sme"; me.setAttribute("data-ppf-me", "32"); me.setAttribute("data-ppf-name", "");
      row.appendChild(me);
      var b = document.createElement("button"); b.type = "button"; b.className = "w7b"; b.textContent = T2("変更...", "Change...", "Изменить...");
      b.setAttribute("data-w7key", "ppf:edit");
      b.addEventListener("click", function () { openProfile("settings", b); });
      row.appendChild(b);
      setTimeout(paintAll, 0);
      return { g: "prof", el: row, sync: paintAll };
    });
  }

  function start() {
    hookSettings();
    paintAll();
    window.addEventListener("storage", function (e) { if (e.key === KEY) { cur = load(); paintAll(); } });
    new MutationObserver(paintAll).observe(document.documentElement, { attributes: true, attributeFilter: ["lang", "data-plang"] });
    // メニューの中に置かれた盤(play-host.js)では聞かない。メニューが聞くので、両方で聞くと 2 回出る(2026-12-28)
    if (!cur.done && window.parent === window && !/[?&]noprofile=1/.test(location.search)) setTimeout(function () { openProfile("first"); }, 400);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();

  window.PPSProfile = {
    get: function () { return { name: cur.name || defName(), icon: cur.icon }; },
    open: function (opener) { openProfile("settings", opener); },
    setName: function (n) { var c = cleanName(n); if (c && c !== cur.name) save({ name: c, icon: cur.icon }); },
    openFirst: function () { openProfile("first"); },
    iconSrc: iconSrc, iconEl: iconEl, iconHTML: iconHTML, validIcon: validIcon, cleanName: cleanName,
    defaults: WORK.concat(CUTE), paint: paintAll
  };
})();
