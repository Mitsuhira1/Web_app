/* =====================================================================
 * power-sim 号機別 運転マニュアルデータ＆ビューア (manuals.js)
 * - 全10機（1号機 RBMK-1000 〜 7号機 GTHTR300）を配列 LIST で管理。
 * - 将来 号機を追加する場合は LIST 末尾に 1 エントリ追加するだけで、
 *   メニューの「運転マニュアル」タブと全プラント #simbar モーダルへ自動反映される。
 * - 表示言語 (ja / en) に即時追従、Escape閉鎖・Tabトラップ・フォーカス復帰に対応。
 * ===================================================================== */
(function () {
  'use strict';

  var BASE_PREFIX = (function () {
    var s = document.currentScript ? (document.currentScript.getAttribute('src') || '') : '';
    return s.indexOf('../') === 0 ? '../' : '';
  })();

  var LIST = [
    {
      unitNo: 1,
      id: 'rbmk',
      code: 'NUC-01',
      url: 'rbmk.html',
      pdf: 'docs/manual-rbmk.pdf',
      catJa: '原子力発電',
      catEn: 'NUCLEAR',
      shortJa: 'RBMK-1000',
      shortEn: 'RBMK-1000',
      subJa: '黒鉛減速沸騰軽水圧力管型 1000MWe',
      subEn: 'Graphite-Moderated Channel-Type Reactor (LWGR) (1000 MWe)',
      ja: {
        overview: '黒鉛を減速材、軽水を冷却材とする圧力管型沸騰水炉です。ボイド（蒸気泡）増加で反応度が上がる「正のボイド係数」、制御棒先端の黒鉛ディスプレーサによる「正のスクラム効果」、低出力時の Xe-135 蓄積、運転反応度余裕（ORM）15本基準など、RBMK 特有の動特性を模擬しています。',
        specs: [
          ['定格熱出力 / 電気出力', '3,200 MWt / 1,000 MWe'],
          ['気水分離器圧力 / 温度', '7.00 MPa / 約 286 ℃'],
          ['主循環ポンプ（MCP）', '8台（定格6台運転・2台待機）'],
          ['制御棒総数 / ORM下限', '211本 / 運転反応度余裕 15本以上'],
          ['対応機能', '系統図・トラブル対応・マルチプレイ・燃料と補機・保存']
        ],
        ics: [
          ['IC-01', '定格運転中', '3,200 MWt / 1,000 MWe・MCP 6台運転・定常状態'],
          ['IC-02', '低出力・Xe蓄積', '約 200 MWt / 62 MWe・キセノン蓄積大・ORM低下状態（1986年試験開始相当）'],
          ['IC-03', '高温待機 (停止後 約2日)', '約 40 MWt (崩壊熱)・6.4 MPa / 280 ℃・全制御棒挿入・MCP 4台運転・Xe 減りかけ・TGターニング・真空あり'],
          ['IC-04', '冷態停止 (起動前)', '0 MWt / 0 MWe・35 ℃ / 0.101 MPa・全制御棒挿入・MCP全停止・TGトリップ']
        ],
        controls: [
          ['主循環ポンプ (MCP-1〜8)', '各台の起動/停止で炉心冷却流量を調整。定格は6台運転、低出力〜昇温時は2〜4台から段階起動します。'],
          ['中性子計 (11-05・主操作盤)', 'LOG FLUX（対数アナログ指示計 -7〜+1 dec およびデジタル値）、起動チャンネル計数率（cps）、中性子束（%）、6群遅発中性子 inhour 式による安定周期 T（s）・倍加時間（s）・起動率 SUR（dpm）、総反応度と内訳（制御棒・Xe・ボイド・燃料温度・冷却材温度・黒鉛先端）を同一画面で監視できます。冷態停止（出力 1e-6）から臨界・4% 到達まで途切れなく指示されます。計数率は起動レンジ、中性子束は出力レンジ（使えない所は中間レンジ）、LOG FLUX は中間レンジの検出器の値です（核計装タブ）。周期・倍加時間・起動率は反応度から求めた安定周期で、検出器の値ではありません。記録計（42-11）でも LOG FLUX・周期・棒位置を選んで傾向を追えます。'],
          ['核計装 (核計装タブ)', '中性子の検出器は 3 つのレンジに分かれます。起動レンジ SR-A/B（計数率 1〜10⁵ cps、炉の出力 10⁻⁹〜10⁻³）、中間レンジ IR-A/B（10⁻⁸〜125% を対数 dec で。周期 s も）、出力レンジ PR-A/B/C（1〜125% を直線で）。隣のレンジとは重なる区間があり、そこでは両方の指示が合います。レンジの上を超えると針は上で止まり「超過」が点きます（定格では起動レンジは超過のままで正常）。使っているレンジは「使用レンジ」の灯で分かります。'],
          ['起動レンジの計数時間 (核計装タブ 1 / 10 / 100 s)', '起動レンジは中性子を 1 個ずつ数えるので、数が少ないと指示がばらつきます（計数の統計）。計数時間を長くするとばらつきは小さくなりますが、指示が変わるのが遅れます。目安: 6 cps で 1 s なら ±40%、100 s なら ±3%。'],
          ['検出器の灯 (故障・偏差・超過)', '「故障」は検出器が自分で分かる故障（信号が 0 か最大に張り付く）。「偏差」は同じレンジのほかのチャンネルと大きく食い違う（張り付き・感度の低下など、自分では分からない故障）。故障・偏差のチャンネルは指示に使わず、健全なチャンネルで運転を続けます。使っているレンジで信用できるチャンネルが 1 本も無くなると、制御棒の引抜が止まります。'],
          ['引抜阻止 (34-01・核計装タブ 11-51)', '次の時は制御棒を引き抜けません（押しても動かず、引いている途中なら止まる）。挿入と保持はいつでもできます。周期 短（中間レンジ 周期 < 20 s）・起動率 高（起動レンジを使っている時 > 1 dpm）・中性子束 高（出力レンジ > 105%、出力レンジが使えない時は中間レンジ > 10%）・検出器 異常（使っているレンジに信用できるチャンネルが無い）・ORM 不足（< 15 本）・流量 不足（主循環流量 < 30%）。どれで止まっているかは核計装タブの灯で分かります。AZ-5 の作動中は AZ-5 が優先します。'],
          ['制御棒 (34-01: 自動/手動・駆動速度 遅/中/速・棒群 全棒/中心/A群/B群・引抜/挿入/保持)', '「手動」で棒群と駆動速度を選び、現在位置の微分価値（pcm/cm）と次の 1 操作の予測反応度変化（予測 Δρ）を確認しながら慎重に引抜・挿入します。臨界近接〜4% までは「中心」群＋「遅」速度で周期 T と起動率 SUR を見ながら操作し、棒位置セルシン 4 連（中心・A群・B群・全棒）で各群の位置を確認します。'],
          ['給水 (自動/手動・＋/－)', '通常は「自動」で気水分離器水位（LIC）を 0 mm 付近に維持します。'],
          ['タービン発電機 (TG 停止/復帰・主蒸気弁 開/閉・弁 ＋/－・負荷設定)', '蒸気圧力 7.0 MPa 前後を見ながらタービン弁と負荷設定（500/750/1000 MWe）を調整します。'],
          ['系統図タブ', '発電所全体の配管の盤です。弁(四角いランプ: 赤=開・緑=閉・両方=途中・点滅=動いている)・ポンプ(赤=運転・緑=停止・点滅=回り上がり/惰性)・各系統の流量・水位・圧力を、計器ごとに見られます。同じ量を測る計器(4 つの分離器など)は少しずつ違う値を出します。弁の操作は配管操作タブ・主操作盤などで行います。'],
          ['配管操作タブ', '配管の盤の弁を直接動かすタブです(上のボタンで 主循環 / 主蒸気・タービン / 復水・給水 / ECCS・停止時冷却 の 4 枚)。弁の四角を押すと「ピッ」と鳴り、弁が動き出します。電動の仕切弁は決まった時間をかけて全開 ⇔ 全閉します(模擬の時間で 主循環ポンプ 40 秒・給水ポンプ 25 秒・停止時冷却と脱塩器 20 秒・真空破壊弁 10 秒)。動いている間は行き先の色が点滅し、途中で押すと逆に動きます。調節弁(給水・水位調整・加熱蒸気・補給・ダンプ)は四角では動かず、右の「開」「閉」を押している間だけ動きます(全開 ⇔ 全閉 30 秒。押すと手動になります)。右上の丸い計器と 7 セグで流量を見られます。'],
          ['主循環ポンプ 弁 (給水・復水タブ)', 'ポンプは出口弁を閉めてから起動し、回り始めたら出口弁を開けます。出口弁を開けたまま起動すると止まり、閉めたまま回し続けると壊れます。入口弁を閉めて回すとすぐ壊れます。給水ポンプも同じです。'],
          ['給水・復水 (給水・復水タブ)', '純水製造 → 純水タンク →（補給ポンプ）→ 復水貯蔵タンク → ホットウェル → 復水ポンプ → 脱気器 → 給水ポンプ → 気水分離器の順に水が流れます。純水製造は 80 t/h で純水タンクを満たします。樹脂は約 3 万 t で尽き、残り 1 割を切ると導電率が上がり、尽きると止まるので「再生」（1 時間・費用あり）を押します。純水タンクが空だと補給ポンプは送れません。分離器の水位は 1 要素（水位だけ）か 3 要素（水位＋蒸気・給水流量）で調整し、低い出力では起動弁、出力を上げたら主弁を使います。'],
          ['炉心・燃料 (炉心・燃料タブ)', '燃料は運転中に減ります（燃焼度）。格子のチャンネルを押すか測定子を運んで選び、燃料交換機で「接続 → 抜取 → 装荷 → 離脱」と交換します。燃焼度の高い燃料を替えると反応度が戻ります。出力設定・熱出力補正・停止時冷却・炉ドレンもここです。'],
          ['インターロック (局所出力タブ 65-01)', '保護の仕組み 12 個の使用/除外の切替スイッチです。除外にすると、その保護は止めなくなります(主蒸気ダンプが真空の低い復水器へ開く、水の無いポンプが回る、回転中にターニングが入る、など)。止めなかった結果は物理どおりに出て、機器が壊れます。自動 AZ もここです。'],
          ['タービン・復水器 (タービン・復水器タブ)', '潤滑油・制御油・ドレン・所内蒸気・グランド蒸気・ターニング・循環水・真空ポンプで準備し、昇速制御で止める所（750/1500/2250/3000 rpm）と上げる速さを選んで回します。同期検定器の針が真上付近の時に遮断器を投入します。復水器の真空と主蒸気ダンプもここです。'],
          ['ECCS (主操作盤)', '電動ポンプ 2 台とディーゼルで水を分離器に入れます。ディーゼルは起動から約 10 秒で発電機の遮断器が入り、それから注水します。注入弁は自動にしておくと水位が大きく下がった時に開きます。熱い炉に入れると燃料チャンネルが壊れることがあります。'],
          ['記録・保守 (記録・保守タブ)', '記録計の値を選べます。現場報告の故障は、報告の行を押して選び（選ばなければ一番新しい報告）、表の上の「直営 修理」（自社の保修班。安いが時間がかかり、失敗もある）か「請負 修理」（業者に出す。高いが速い）で直します。収支・HEPA フィルタ・カバーガスもここです。カバーガス（黒鉛ブロックを満たすヘリウムと窒素）は、ヘリウムを増やすと黒鉛の熱がよく逃げて冷え、減らしたり循環機を止めたりすると熱くなります。黒鉛温度は 700 ℃で警報、750 ℃を 10 分超えると燃料チャンネルが傷みます。湿分が上がったら燃料チャンネルの漏れを疑います。'],
          ['保存・読込 (上の帯)', '5 つの枠とファイルに運転の状態を保存・読込できます。下の「巻き戻し」には模擬時間 5 分ごとの状態が直近 1 時間ぶん自動で残り、「戻る」でその時点からやり直せます。'],
          ['AZ-5 (カバー開 → AZ-5 → 復帰)', '緊急停止（全制御棒急速挿入）。誤操作防止のため、AZ-5 のボタンには赤い透明なカバーがかぶさっています。カバーを押すと持ち上がって開き、その後で AZ-5 を押せます(閉じている間は押せません)。開いたカバーをもう一度押すと閉じます。']
        ],
        startup: [
          '初期条件で「IC-04 冷態停止」を選びます。冷態ではほとんどの機器が止まっています（模擬速度は補機起動中は ×20、臨界近接時は ×1〜×5 を推奨）。',
          '給水・復水タブ: 冷態ではホットウェルと脱気器の水位が低くなっています。補給弁（自動）が復水貯蔵タンクからホットウェルを張るのを待ち（約 2 分）、復水ポンプ 1 台を起動します。脱気器が張れたら（約 15 分、水位 1.5 m 以上）給水ポンプ 1 台を（出口弁が閉のまま）起動し、出口弁を開けます。真空ポンプは復水ポンプを回してから入れます（抽気器の冷却に復水が要るため）。',
          '主循環ポンプを左右のループから 1 台ずつ起動し、それぞれ出口弁を開けます（主操作盤で起動 → 給水・復水タブで出口弁 開）。',
          'タービン・復水器タブ: 循環水ポンプ 1 台・潤滑油・制御油・ドレン 開・ターニング 入・所内蒸気 開・グランド蒸気・真空破壊弁 閉・真空ポンプ を入れ、真空を作ります。グランド蒸気と真空ポンプ（蒸気噴射式の空気抽出器）は所内蒸気（発電所共通の母管、1.3 MPa）で動くので、所内蒸気が閉だと入れられず、運転中に閉めると真空が落ちます。',
          '主操作盤の中性子計（11-05）と記録計（LOG FLUX・周期・棒位置）を見ながら、制御棒「手動」で臨界へ近づけます。未臨界域では全棒で反応度 -500 pcm 付近まで引き抜き、その後は棒群「中心」・駆動速度「遅」に切り替えて予測 Δρ を確認しながら少しずつ引き抜き、周期 T を +40〜+80 秒程度に保って中性子束 4% 付近まで上昇させます。3% を超えたら少しずつ挿入して反応度を 0 pcm 付近に落ち着かせ、その後 10〜12% で冷却材を温めて分離器圧力を 6.5〜7.0 MPa まで上げます（1〜2 時間）。',
          '「TG 復帰」→ 昇速制御を「自動」・止める所 750・上げる速さ 中にして回し、750 rpm で暖機します。車室が温まって伸び差が落ち着くまで（冷態で約 30 分）、上の止める所には上げられません。温まったら止める所を 3000 にします。ターニングを 5 分以上回していないと軸が曲がって振動します。3000 rpm 付近で同期検定器の針が真上に来たら遮断器を「投入」します。',
          'タービンの弁を主弁に、分離器の水位制御を主弁・3 要素にし、ドレンを閉めます。給水ポンプ・復水ポンプ・循環水ポンプ・主循環ポンプを足しながら、出力設定を 10% ずつ上げて定格へ持っていきます。'
        ],
        protections: [
          ['ORM 低（警報）', 'ORM < 15本', '反応度余裕不足。直ちに出力低下または制御棒挿入で余裕を確保'],
          ['原子炉出力高（警報 / 自動AZ）', '> 110% / > 125%', '自動AZ-5 が作動し全制御棒挿入'],
          ['燃料温度高（警報 / 自動AZ / 損傷）', '> 1,050 ℃ / > 1,150 ℃ / > 1,200 ℃', '1,200 ℃超または熱出力 260%超で炉心損傷'],
          ['気水分離器圧力高（警報 / 自動AZ）', '> 7.5 MPa / > 7.9 MPa', '逃し弁作動後に自動AZ-5'],
          ['気水分離器水位低（警報）', '見かけ水位 < -55 mm (-5.5 cm)', '給水流量と蒸気流量のバランスを確認'],
          ['再循環流量低（警報）', '流量 < 45%（熱出力 > 25%時）', 'MCP の運転台数を確保'],
          ['キセノン蓄積高（警報）', 'Xe > 1.6', '急激な制御棒引抜は出力暴走の危険'],
          ['周期 短 / 起動率 高 / 中性子束 高（警報 / 引抜阻止）', '中間レンジ 周期 < 20 s・起動レンジ > 1 dpm・出力レンジ > 105%', '制御棒の引抜が止まる。挿入・保持で出力の上がり方を抑える'],
          ['検出器 故障 / 検出器 偏差（警報）', '自分で分かる故障・同じレンジの中で大きな食い違い', '健全なチャンネルで運転を続ける。使っているレンジの全チャンネルが信用できない時は引抜阻止'],
          ['引抜阻止（警報）', '上の 4 つ・ORM < 15 本・主循環流量 < 30%', '引抜だけが止まる（挿入・保持はできる）。核計装タブで原因を確かめる'],
          ['タービン トリップ', '振動 > 7.1 mm/s・伸び差 > 3 mm・軸受 > 110 ℃・真空 < 60 kPa（500 rpm 以上）・3300 rpm 超・潤滑油/制御油 停止', 'タービンと発電機が止まる。原因を直してから「TG 復帰」'],
          ['給水ポンプ トリップ', '脱気器 水位 < 0.5 m または 圧力 < 0.2 MPa', '脱気器の水位調整弁・加熱蒸気を確認'],
          ['復水ポンプ トリップ', 'ホットウェル 水位 < -300 mm', '補給弁・復水貯蔵タンクを確認'],
          ['復水器 破裂板', '循環水なしで蒸気を復水器に送る', '真空が無くなる。修理するまで主蒸気ダンプも使えない']
        ],
        emergency: [
          '出力急上昇・圧力異常・燃料温度上昇時は、赤いカバーを押して開け →「AZ-5」で緊急停止します。',
          '「ブザー止」は警報音のみを停止します（未確認警報の点滅は残ります）。状態を確認したら「確認」で点滅を止めます。',
          'AZ-5 後の「復帰」は、出力・圧力・燃料温度が安全域まで低下してから有効になります。復帰後は給水・MCP を確認してから再起動します。'
        ],
        tips: [
          'RBMK はボイド増加で反応度が上がるため、低出力・高 Xe 状態から急激に流量を落とす／出力を上げると正のフィードバックで急暴走します。',
          'ORM が 15 本を下回る状態での AZ-5 は先端効果による一時的な正反応度スパイクを生じます。常に ORM 15 本以上を意識してください。',
          'トップメニューの「起動設定」でトラブル発生モード（ランダム／シナリオ）と難易度を選んでから起動すると、運転中に前兆付き故障が発生する訓練が可能です（盤面内にトラブル表示は出ません）。',
          '運転中、ときどき機器が壊れ、現場から報告が来ます（模擬時間で 2 時間に 1 回ほど）。記録・保守の画面で「直営 修理」か「請負 修理」を選びます。設定（歯車）で燃料の減りと機器の故障を止めることもできます。'
        ]
      },
      en: {
        overview: 'Graphite-moderated, boiling-light-water pressure-tube reactor (1000 MWe). Models signature RBMK physics including positive void coefficient, graphite-tip positive scram effect, Xe-135 poisoning at low power, and the 15-rod Operational Reactivity Margin (ORM) limit.',
        specs: [
          ['Rated Thermal / Electric', '3,200 MWt / 1,000 MWe'],
          ['Drum Separator Press / Temp', '7.00 MPa / ~286 °C'],
          ['Main Circ Pumps (MCP)', '8 pumps (6 running, 2 standby at rated)'],
          ['Control Rods / Min ORM', '211 rods / ORM ≥ 15 equivalent rods'],
          ['Features', 'System Diagram, Trouble Drills, Multiplayer, Fuel / BOP / Save']
        ],
        ics: [
          ['IC-01', 'Rated Power', '3,200 MWt / 1,000 MWe, 6 MCPs running, steady state'],
          ['IC-02', 'Low Power / Xe', '~200 MWt / 62 MWe, high Xe buildup, reduced ORM (1986 test start)'],
          ['IC-03', 'Hot Standby (2 days after shutdown)', '~40 MWt decay heat, 6.4 MPa / 280 °C, all rods in, 4 MCPs running, Xe decaying, TG on turning gear, vacuum up'],
          ['IC-04', 'Cold Shutdown', '0 MWt / 0 MWe, 35 °C / 0.101 MPa, all rods in, MCPs off, TG tripped']
        ],
        controls: [
          ['Main Circ Pumps (MCP-1..8)', 'Start/stop individual pumps. Rated uses 6 pumps; start 2–4 pumps during cold heat-up.'],
          ['Neutron Monitor (11-05, Main Panel)', 'Displays LOG FLUX (analog strip -7..+1 dec + digital), startup count rate (cps), neutron flux (%), 6-group inhour stable period T (s), doubling time (s), startup rate SUR (dpm), and total reactivity with breakdown (control rods, Xe, void, fuel temp, coolant temp, graphite tip). Active from cold shutdown (1e-6) through rated power. Count rate comes from the source range, flux from the power range (intermediate range where the power range cannot be used), and LOG FLUX from the intermediate range detectors (NUCLEAR INSTR tab). Period, doubling time and SUR are the stable period computed from reactivity, not detector readings. Recorder 42-11 also supports LOG FLUX, PERIOD, and ROD POS pens.'],
          ['Nuclear Instrumentation (NUCLEAR INSTR tab)', 'Neutron detectors are split into 3 ranges: source range SR-A/B (count rate 1..10⁵ cps, power 10⁻⁹..10⁻³), intermediate range IR-A/B (10⁻⁸..125% on a log scale in dec, with period in s) and power range PR-A/B/C (1..125%, linear). Neighbouring ranges overlap and agree there. Above its top a channel pegs high and OVER lights (at rated power the source range staying over-range is normal). RANGE IN USE shows which ranges are in use.'],
          ['Source Range Count Time (NUCLEAR INSTR tab, 1 / 10 / 100 s)', 'The source range counts single neutrons, so at low counts the reading scatters (counting statistics). A longer count time reduces the scatter but delays the reading. Example: at 6 cps, about ±40% with 1 s and ±3% with 100 s.'],
          ['Detector Lamps (FAIL / DEV / OVER)', 'FAIL is a failure the detector detects itself (signal stuck at zero or full scale). DEV means the channel disagrees strongly with the other channels of its range (stuck or low-sensitivity detectors that cannot detect their own failure). FAIL and DEV channels are dropped and the healthy channels keep the indication. If a range in use has no trusted channel left, rod withdrawal is blocked.'],
          ['Rod Block (34-01, NUCLEAR INSTR tab 11-51)', 'Rods cannot be withdrawn (pressing does nothing, and a withdrawal in progress stops) when: PERIOD SHORT (intermediate range period < 20 s), SUR HIGH (> 1 dpm while the source range is in use), FLUX HIGH (power range > 105%, or intermediate range > 10% when the power range cannot be used), DET FAULT (no trusted channel in a range in use), ORM LOW (< 15 rods), FLOW LOW (main circulation flow < 30%). Insert and hold always work. The NUCLEAR INSTR tab lamps show which condition is active. AZ-5 takes priority while it is active.'],
          ['Control Rods (34-01: AUTO/MAN, ROD SPD SLOW/MED/FAST, GROUP ALL/CTR/GR A/GR B, OUT/IN/HOLD)', 'Use MAN with bank and speed selection while checking differential rod worth (pcm/cm) and predicted Δρ for the next step. Use CTR bank + SLOW speed near criticality and monitor the 4 selsyn dials (CTR, GR A, GR B, ALL).'],
          ['Feedwater (AUTO/MAN, +/-)', 'Keep in AUTO to hold drum separator water level near 0 mm.'],
          ['Turbine Generator (TG STOP/RESET, MSV, VLV +/-, LOAD)', 'Coordinate turbine valve and dispatch setpoint (500/750/1000 MWe) at ~7.0 MPa.'],
          ['System Diagram', 'A mimic of the whole plant piping. Valves (square lamps: red = open, green = closed, both = midway, blinking = moving), pumps (red = running, green = stopped, blinking = speeding up / coasting) and the flow, level and pressure of each system, instrument by instrument. Instruments measuring the same quantity (the four separators etc.) read slightly differently. Operate valves from the Piping, Main Panel and other tabs.'],
          ['Piping', 'Operate valves directly on the piping mimic (four boards: Main circulation / Steam & turbine / Condensate & feed / ECCS & shutdown cooling). Tap a valve square: it beeps and the valve starts to move. Motor-operated gate valves take a fixed time to go fully open / closed (sim time: MCP 40 s, feed pumps 25 s, shutdown cooling and polishers 20 s, vacuum breaker 10 s). The destination colour blinks while moving; tapping again reverses it. Control valves (feed, DA level, heating steam, makeup, dump) do not move on tap: they move only while OPEN / CLOSE on the right is held (30 s full stroke; holding switches the controller to manual). Dials and 7-segment windows show the flows.'],
          ['MCP Valves (FEED / CONDENSATE tab)', 'Start a pump with its outlet valve closed, then open the outlet. Starting with the outlet open trips it; running against a closed outlet breaks it; running with the inlet closed breaks it at once. Feed pumps work the same way.'],
          ['Feed / Condensate (FEED / CONDENSATE tab)', 'Water flows: demineralized water plant → DM water tank → (makeup pumps) → condensate storage → hotwell → condensate pumps → deaerator → feed pumps → separators. Separator level runs in 1-element (level only) or 3-element (level + steam/feed flow); use the startup valve at low power and the main valve above it. The DM plant makes 80 t/h; its resin runs out after about 30,000 t (conductivity rises in the last 10%), then press REGEN (1 h, costs money). With the DM tank empty the makeup pumps deliver nothing.'],
          ['Core / Fuel (CORE / FUEL tab)', 'Fuel burns while running. Pick a channel on the grid (click it or drag the probe) and use the refueling machine: CONNECT → EXTRACT → LOAD FUEL → DETACH. Power setpoint, thermal correction, shutdown cooling and reactor drain are here too.'],
          ['Interlocks (LOCAL POWER tab 65-01)', 'IN SVC / BYPASS switches for 12 protections. A bypassed protection no longer stops you (dump opens into a condenser without vacuum, pumps run dry, turning gear engages while rotating, etc.). The result follows the physics, and equipment breaks. Auto AZ is here too.'],
          ['Turbine / Condenser (TURBINE / CONDENSER tab)', 'Prepare lube oil, control oil, drains, aux steam, gland steam, turning gear, circulating water and the vacuum pump. Pick the hold speed (750/1500/2250/3000 rpm) and ramp rate, then close the breaker when the synchroscope needle is near the top. Condenser vacuum and steam dump are here too.'],
          ['ECCS (main panel)', 'Two motor pumps and a diesel inject water into the separators. The diesel generator breaker closes about 10 s after start; injection begins then. In AUTO the injection valve opens on very low level. Cold water into a hot core can break a fuel channel.'],
          ['Records / Maintenance (RECORDS / MAINT tab)', 'Choose the recorder pens. Fix field reports yourself (cheap, slow, can fail) or hire a contractor (costly, fast). Budget, HEPA filter and cover gas are here too. More helium in the graphite cover gas cools the graphite; less helium or a stopped circulator heats it (alarm 700 °C; above 750 °C for 10 min damages a fuel channel). Rising gas moisture points to a fuel channel leak.'],
          ['Save / Load (top bar)', 'Save and load the plant state in 5 slots or to a file. Below, BACKTRACK keeps an automatic snapshot every 5 simulated minutes for the last hour; GO BACK restarts from that point.'],
          ['AZ-5 (COVER OPEN → AZ-5 → RESET)', 'Emergency scram inserting all control rods. A red transparent cover sits over the button: click the cover to lift it open, then press AZ-5 (it cannot be pressed while closed). Click the open cover again to close it.']
        ],
        startup: [
          'Select IC-04 Cold Shutdown (use ×20 for auxiliary lineup, then ×1–×5 when approaching criticality).',
          'FEED / CONDENSATE tab: from cold, the hotwell and deaerator levels are low. Wait for the makeup valve (AUTO) to fill the hotwell from the CST (about 2 min), then start one condensate pump. When the deaerator is filled (about 15 min, level 1.5 m or more), start one feed pump (outlet closed), then open its outlet. Start the vacuum pump only after a condensate pump is running (the ejector cooler needs condensate).',
          'Start one main circulation pump on each loop and open each outlet valve (start on the main panel, open the outlet on the FEED / CONDENSATE tab).',
          'TURBINE / CONDENSER tab: start one circulating water pump, lube oil, control oil, open drains, turning gear ON, open aux steam, gland steam, close the vacuum breaker, start the vacuum pump. Gland steam and the vacuum pump (a steam-jet air ejector) run on aux steam (the station header, 1.3 MPa): they cannot start with aux steam closed, and closing it in service loses vacuum.',
          'Monitoring NEUTRON MON (11-05) and RECORDER (LOG FLUX / PERIOD / ROD POS), withdraw ALL rods in MAN to roughly -500 pcm, then switch to CTR bank + SLOW speed. Watch PRED Δρ, keep period T around +40 to +80 s up to 4% flux, and begin inserting gently above 3% to level off near 0 pcm without overshoot. Then hold 10–12% to heat up and raise separator pressure to 6.5–7.0 MPa (1–2 h).',
          'TG RESET → speed control AUTO, hold 750, ramp MED, and warm the turbine at 750 rpm. The higher holds are refused until the casing is warm and the differential expansion settles (about 30 min from cold); then set hold 3000. Without 5 min of turning gear the rotor bows and vibrates. Near 3000 rpm, close the breaker when the synchroscope needle is near the top.',
          'Switch the turbine to the main valve and separator level control to main valve / 3-element, close the drains. Add feed, condensate, circulating water and main circulation pumps while raising power 10% at a time to rated.'
        ],
        protections: [
          ['ORM LOW (Alarm)', 'ORM < 15 rods', 'Insufficient reactivity margin; insert rods / reduce power'],
          ['POWER HI (Alarm / Auto AZ)', '> 110% / > 125%', 'Auto AZ-5 inserts all rods'],
          ['FUEL TEMP HI (Alarm / Auto AZ / Damage)', '> 1,050 °C / > 1,150 °C / > 1,200 °C', 'Core damage above 1,200 °C or 260% thermal power'],
          ['PRESS HI (Alarm / Auto AZ)', '> 7.5 MPa / > 7.9 MPa', 'Auto AZ-5 after pressure relief'],
          ['LEVEL LO (Alarm)', 'Indicated < -55 mm (-5.5 cm)', 'Check feedwater vs steam flow balance'],
          ['FLOW LO (Alarm)', '< 45% (at > 25% power)', 'Ensure sufficient MCPs running'],
          ['XE BUILDUP (Alarm)', 'Xe > 1.6', 'Avoid abrupt rod withdrawal'],
          ['PERIOD SHORT / SUR HIGH / FLUX HIGH (Alarm / Rod Block)', 'Intermediate range period < 20 s, source range > 1 dpm, power range > 105%', 'Rod withdrawal stops; insert or hold to slow the power rise'],
          ['DET FAIL / DET DEV (Alarm)', 'Self-detected failure / large disagreement within a range', 'Keep operating on the healthy channels; rod block if no channel of a range in use can be trusted'],
          ['ROD BLOCK (Alarm)', 'Any of the above 4, ORM < 15 rods, main circulation flow < 30%', 'Only withdrawal stops (insert and hold still work); check the cause on the NUCLEAR INSTR tab'],
          ['Turbine Trip', 'Vibration > 7.1 mm/s, diff. expansion > 3 mm, bearing > 110 °C, vacuum < 60 kPa (above 500 rpm), > 3300 rpm, lube/control oil off', 'Turbine and generator stop. Fix the cause, then TG RESET'],
          ['Feed Pump Trip', 'Deaerator level < 0.5 m or pressure < 0.2 MPa', 'Check deaerator level valve and heating steam'],
          ['Condensate Pump Trip', 'Hotwell level < -300 mm', 'Check makeup valve and condensate storage'],
          ['Condenser Rupture Disk', 'Steam to condenser with no circulating water', 'Vacuum is lost; steam dump unavailable until repaired']
        ],
        emergency: [
          'On rapid excursion or overpressure, click the red cover to open it → AZ-5 immediately.',
          'BUZZER STOP only silences sound (unacknowledged alarms stay blinking); click ACK to acknowledge.',
          'AZ RESET unlocks once power, pressure, and fuel temperature drop into the safe zone.'
        ],
        tips: [
          'Because void reactivity is positive, dropping flow or pulling rods aggressively at low power / high Xe can trigger a runaway excursion.',
          'Keep ORM ≥ 15 rods at all times to avoid a positive scram spike.',
          'Select Trouble mode (RANDOM / SCENARIO) and difficulty in the Menu Launch Settings before starting to practice precursor faults (no trouble UI appears on the control panel).',
          'Equipment occasionally fails during operation and the field reports it (about once per 2 hours of sim time). On the RECORDS / MAINT screen, click a report row (or leave it to take the newest) and press IN-HOUSE or CONTRACT above the table. Fuel burnup and failures can be turned off in Settings (gear).'
        ]
      }
    },
    {
      unitNo: 2,
      id: 'pwr',
      code: 'NUC-02',
      url: 'pwr/',
      pdf: 'docs/manual-pwr.pdf',
      catJa: '原子力発電',
      catEn: 'NUCLEAR',
      shortJa: 'PWR 412型',
      shortEn: 'PWR Model 412',
      subJa: '加圧水型原子炉 1150MWe級',
      subEn: 'Pressurized Water Reactor (1150 MWe)',
      ja: {
        overview: '一次冷却材を約 15.51 MPa の高圧で非沸騰状態に保ち、4基の蒸気発生器（SG）を介して二次側で蒸気を発生させる加圧水型原子炉です。負の減速材温度係数による自己安定性と、ホウ酸濃度（CVCS）＋制御棒（228 step）を組み合わせた反応度制御が特徴です。',
        specs: [
          ['定格熱出力 / 電気出力', '3,411 MWt / 1,150 MWe'],
          ['一次系圧力 / 平均温度 Tavg', '15.51 MPa / 約 304.5 ℃'],
          ['二次系 SG 圧力 / 蒸気流量', '6.89 MPa / 約 6,812 t/h'],
          ['一次冷却材ポンプ（RCP）', '4台（4ループ）'],
          ['制御棒 / 初期ホウ素濃度', '0〜228 step / 定格約 1,000 ppm']
        ],
        ics: [
          ['IC-01 定格', '定格運転中', '3,411 MWt / 1,150 MWe・一次圧 15.51 MPa・RCP 4台運転'],
          ['IC-02 高温零出力', '臨界待機状態', '0 MWe・高温加圧状態（約 291 ℃ / 15.51 MPa）・制御棒引抜で出力上昇可'],
          ['IC-03 低温停止', '冷態起動前', '0 MWe・約 60 ℃ / 2.5 MPa・未臨界・RCP 停止・TG トリップ']
        ],
        controls: [
          ['一次冷却材ポンプ (RCP-1〜4 起動/停止)', '一次系の循環流量を制御。起動前に 4 台起動して除熱を確保します。'],
          ['制御棒 (引抜/挿入・長押し連続移動)', '短押しで 1 step ずつ、長押しで連続移動します。出力と周期 T を調整します。'],
          ['化学体積制御 CVCS (濃縮 / 希釈 / 停止)', '「希釈」でホウ素濃度を下げ正反応度を投入（起動・Xe補償）、「濃縮」でホウ素濃度を上げ反応度を下げます。'],
          ['給水 (給水弁 自動 / 手動・＋/－)', '通常は「給水弁 自動」で SG 水位（100%）を維持します。'],
          ['タービン発電機 (TG-1 起動/停止・遮断器・ガバナ弁)', 'SG 昇圧後に TG-1「起動」でタービンを定格 1,800 rpm まで昇速します（約 3 分）。定格回転に達したら遮断器の開閉器を右（入）へ回して並列し、ガバナ弁開度（0〜100%）で負荷を取ります。負荷を持ったまま遮断器を左（切）へ回すと、発電機の保護でタービンがトリップします。'],
          ['原子炉トリップ (カバー開 → トリップ → 復帰)', '緊急停止と安全域回復後のトリップ復帰を行います。トリップのボタンには赤い透明なカバーがかぶさっていて、カバーを押して開けた時だけ押せます。（灰色の安全系・補助弁ボタンは表示専用です）']
        ],
        startup: [
          '初期条件で「IC-03 低温停止」を選び、模擬速度を ×5 または ×20 にします。',
          'RCP-1〜4 をすべて「起動」して一次系循環流量 100% を確立します。',
          'CVCS の「希釈」または制御棒「引抜」（長押し可）で臨界点へ近づけ、出力 2〜10% で一次系をゆっくり昇温します（温度上昇に連動して一次圧力は 2.5 MPa → 15.51 MPa へ自動昇圧されます）。',
          'ホウ素希釈を止めたいときは CVCS「停止」を押します。Tavg が 290 ℃付近に達し SG 圧力が立ち上がったら、TG-1「起動」を押して昇速し、回転数が 1,800 rpm になったら遮断器を「入」へ回して並列、ガバナ弁を開けて負荷を取ります。',
          '制御棒引抜とガバナ弁「＋」を交互に段階上昇させ、Tavg 304 ℃前後・一次圧 15.5 MPa・SG 水位 100% を保ちながら定格出力へ到達します。'
        ],
        protections: [
          ['一次圧力高（警報 / 自動トリップ）', '> 16.2 MPa / > 16.9 MPa', '16.9 MPa 超で自動原子炉トリップ'],
          ['一次圧力低（警報）', '< 14.8 MPa（高温域）', '低温停止・昇温初期（Tavg ≤ 270 ℃）は自動バイパス'],
          ['SG 圧力高（警報 / 自動トリップ）', '> 7.6 MPa / > 8.3 MPa', '8.3 MPa 超で自動原子炉トリップ'],
          ['SG 水位低（警報 / 危険）', '< 75% / < 50%', '給水自動の確認、手動時は「＋」で補給'],
          ['出力高（警報 / 自動トリップ）', '> 110% / > 118%', '118% 超で自動原子炉トリップ'],
          ['燃料温度高（警報 / 損傷）', '> 1,100 ℃ / > 1,600 ℃', '1,600 ℃超で炉心損傷'],
          ['タービントリップ連動', '出力 > 10% で TG トリップ', '自動的に原子炉トリップが作動']
        ],
        emergency: [
          '緊急時は左下の赤いカバーを押して開け →「トリップ」で全制御棒を挿入します。',
          '「ブザー止」は消音のみ、「確認」で警報点滅および「警報発生」表示を解除します。',
          '「復帰」ボタンは 一次圧 < 16.9 MPa・出力 < 118%・SG 圧力 < 8.3 MPa の条件が揃うと押せるようになります。'
        ],
        tips: [
          'PWR は負の減速材温度係数を持つため、ガバナ弁を開けて二次側の熱消費を増やすと Tavg が下がり、自然に原子炉出力も追従します。',
          '長時間の出力変更では CVCS の「希釈 / 濃縮」でホウ素濃度を調整し、制御棒を極端に引き抜きすぎない位置に保つのが実機流です。'
        ]
      },
      en: {
        overview: '4-loop Pressurized Water Reactor keeping primary coolant subcooled at ~15.51 MPa while generating steam in 4 Steam Generators (SGs). Features strong negative moderator temperature feedback and dual reactivity control via CVCS boron concentration and 228-step control rods.',
        specs: [
          ['Rated Thermal / Electric', '3,411 MWt / 1,150 MWe'],
          ['Primary Press / Tavg', '15.51 MPa / ~304.5 °C'],
          ['SG Press / Steam Flow', '6.89 MPa / ~6,812 t/h'],
          ['Reactor Coolant Pumps (RCP)', '4 pumps (4 loops)'],
          ['Control Rods / Rated Boron', '0–228 steps / ~1,000 ppm']
        ],
        ics: [
          ['IC-01 RATED', 'Rated Power', '3,411 MWt / 1,150 MWe, 15.51 MPa, 4 RCPs running'],
          ['IC-02 HZP', 'Hot Zero Power', '0 MWe, hot pressurized (~291 °C / 15.51 MPa), ready to pull rods'],
          ['IC-03 COLD SD', 'Cold Shutdown', '0 MWe, ~60 °C / 2.5 MPa, subcritical, RCPs stopped, TG tripped']
        ],
        controls: [
          ['RCP-1..4 (START / STOP)', 'Primary loop circulation. Start all 4 pumps before heating up.'],
          ['Control Rods (WITHDRAW / INSERT)', 'Click for 1-step jog, hold for continuous rod motion.'],
          ['CVCS (BORATION / DILUTION / STOP)', 'DILUTION lowers boron (adds positive reactivity); BORATION increases boron.'],
          ['Feedwater (FEED VLV AUTO / MANUAL, +/-)', 'Keep AUTO to hold SG level at 100%.'],
          ['Turbine Generator (TG-1 START/STOP, BREAKER, GOV VLV)', 'Once SG pressure builds, TG-1 START rolls the turbine up to 1,800 rpm (about 3 min). At rated speed turn the breaker switch right (CLOSE) to synchronize, then open GOV VLV to take load. Opening the breaker (left) while loaded trips the turbine by generator protection.'],
          ['Reactor Trip (COVER OPEN → TRIP → RESET)', 'Emergency scram and reset. The TRIP button sits under a red cover: click the cover to open it first. (Grayed safety/aux buttons are display-only.)']
        ],
        startup: [
          'Select IC-03 COLD SD and set SIM RATE to ×5 or ×20.',
          'START all 4 RCPs (RCP-1..4) for 100% RCS flow.',
          'Use CVCS DILUTION and/or WITHDRAW rods to reach criticality and warm up at 2–10% power (primary pressure tracks P-T schedule from 2.5 to 15.51 MPa).',
          'Set CVCS to STOP once target boron is reached. Near Tavg 290 °C with SG pressure established, click TG-1 START; at 1,800 rpm turn the breaker switch to CLOSE and open GOV VLV to take load.',
          'Raise rods and GOV VLV stepwise toward rated power while maintaining ~304 °C Tavg, 15.5 MPa RCS, and 100% SG level.'
        ],
        protections: [
          ['RCS PRESS HI (Alarm / Auto Trip)', '> 16.2 MPa / > 16.9 MPa', 'Auto reactor trip above 16.9 MPa'],
          ['RCS PRESS LO (Alarm)', '< 14.8 MPa (at hot temp)', 'Bypassed during cold heat-up (Tavg ≤ 270 °C)'],
          ['SG PRESS HI (Alarm / Auto Trip)', '> 7.6 MPa / > 8.3 MPa', 'Auto reactor trip above 8.3 MPa'],
          ['SG LEVEL LO (Alarm / Crit)', '< 75% / < 50%', 'Verify feedwater AUTO or increase manual feed'],
          ['POWER HI (Alarm / Auto Trip)', '> 110% / > 118%', 'Auto reactor trip above 118%'],
          ['FUEL TEMP HI (Alarm / Damage)', '> 1,100 °C / > 1,600 °C', 'Core damage above 1,600 °C'],
          ['Turbine Trip Interlock', 'TG trip at > 10% power', 'Triggers automatic reactor trip']
        ],
        emergency: [
          'Click the red cover (bottom left) to open it → TRIP to scram the reactor.',
          'BUZZER STOP silences sound only; ACK clears alarm blink and ALARM ACTIVE lamp.',
          'RESET activates once RCS < 16.9 MPa, power < 118%, and SG press < 8.3 MPa.'
        ],
        tips: [
          'Thanks to negative moderator temperature feedback, opening GOV VLV cools Tavg slightly and naturally draws reactor power up.',
          'Use CVCS boron adjustment for slow reactivity trimming while keeping control rods near their normal operating band.'
        ]
      }
    },
    {
      unitNo: 3,
      id: 'bwr',
      code: 'NUC-03',
      url: 'bwr/',
      pdf: 'docs/manual-bwr.pdf',
      catJa: '原子力発電',
      catEn: 'NUCLEAR',
      shortJa: 'BWR-5',
      shortEn: 'BWR-5',
      subJa: '沸騰水型原子炉 1,098MWe級',
      subEn: 'Boiling Water Reactor (1,098 MWe)',
      ja: {
        overview: '原子炉圧力容器内で直接沸騰させた蒸気をタービンへ送る沸騰水型原子炉です。負のボイド係数により、再循環ポンプ（RCP-A/B）の速度を上げるだけでボイドが掃き出され出力が上昇する「流量による出力制御」が最大の特徴です。',
        specs: [
          ['定格熱出力 / 電気出力', '3,293 MWt / 1,098 MWe'],
          ['原子炉圧力 / 冷却材温度', '7.07 MPa / 約 287 ℃'],
          ['炉心流量 / 定格ボイド率', '13,417 kg/s / 約 36.9 %'],
          ['制御棒ノッチ', '0〜48 ノッチ（全棒平均セルシン表示）'],
          ['再循環ポンプ（RCP）', '2系統（速度指令 0〜115%）']
        ],
        ics: [
          ['IC-01 定格運転中', '100% 定格', '3,293 MWt / 1,098 MWe・圧力 7.07 MPa・炉心流量 100%'],
          ['IC-02 低出力 (25%)', '25% 運転', '約 275 MWe・流量制御や出力上昇練習に最適'],
          ['IC-03 高温ゼロ出力', '臨界待機', '0 MWe・高温加圧済み・制御棒引抜で出力上昇'],
          ['IC-04 冷態停止 (起動前)', '完全冷態停止', '0 MWe・35 ℃ / 0.101 MPa・全棒挿入・RCP 停止・TG トリップ']
        ],
        controls: [
          ['再循環 (RCP-A/B 起動/停止・速度 ＋/－)', '炉心流量を変えるとボイド率が変化し、制御棒を動かさずに迅速に出力調整できます（上限 115%）。'],
          ['再循環の速度切替 A/B (低速 / 高速)', 'ポンプは起動するといつも低速（低周波 MG・25%。速度指令によらず一定）で回ります。給水流量が 20% を超えたら「高速」を押すと、速度指令の回転まで回り上がります。'],
          ['制御棒 (引抜 / 挿入 / 保持)', '1回クリックで 5% 刻みの目標指令。「保持」で現在位置に停止します。'],
          ['給水 (自動 / 手動・＋/－)', '通常は「自動」で原子炉水位を 0 mm 付近に維持します。'],
          ['タービン (TG-1 起動/停止・遮断器・圧力設定・負荷設定)', 'TG-1「起動」でタービンを定格 1,500 rpm まで昇速し（約 3 分。その間の蒸気はバイパスへ）、定格回転で遮断器の開閉器を右（入）へ回して並列します。並列すると圧力制御がバイパスの蒸気をタービンへ移します。圧力設定（5.50〜7.60 MPa）と負荷指令を調整します。圧力設定を下げると一時的に蒸気流量が増えます。負荷を持ったまま遮断器を左（切）へ回すと、発電機の保護でタービンがトリップします。'],
          ['スクラム (カバー開 → スクラム → リセット)', '緊急停止と安全域回復後のスクラムリセットを行います。スクラムのボタンには赤い透明なカバーがかぶさっていて、カバーを押して開けた時だけ押せます。（灰色の非常系・FCV等は表示専用です）']
        ],
        startup: [
          '初期条件で「IC-04 冷態停止」を選び、模擬速度を ×5 または ×20 にします。',
          '再循環の「RCP-A」または「RCP-B」の「起動」を押し、炉心循環流量を確保します（起動は低速 25%）。',
          '制御棒「引抜」を数回押して臨界・出力上昇（APRM 5〜15%）へ導き、冷却材を昇温・沸騰加圧させます。',
          '原子炉圧力が 6.5〜7.0 MPa に達したら、下部タービン枠の「TG-1 起動」を押してタービンを昇速し、1,500 rpm になったら遮断器を「入」へ回して並列します。',
          '制御棒を引いて給水流量が 20% を超えたら、速度切替 A・B の「高速」を押して再循環ポンプを高速に切り替えます。そのあと制御棒の引抜と再循環ポンプ速度「＋」（45% → 100%）を組み合わせ、圧力 7.07 MPa・水位 0 mm 付近を保ちながら定格 1,098 MWe へ到達します。'
        ],
        protections: [
          ['APRM 高（警報 / 自動スクラム）', '> 110% / > 118%', '118% 超で自動スクラム'],
          ['圧力 高 / 高高（警報 / 自動スクラム）', '> 7.50 MPa / > 7.85 MPa', '7.85 MPa 超で自動スクラム（逃し弁はそれより先に開作動）'],
          ['水位 低 / 高（警報）', '< -800 mm / > +800 mm', '見かけ水位（ボイド膨脹込み）を監視'],
          ['流量 低（警報）', '炉心流量 < 45%（熱出力 > 25%時）', 'RCP の速度・運転を確認'],
          ['周期 短（警報）', '0 < T < 60 s（APRM > 1%）', '制御棒「保持」または「挿入」で抑制'],
          ['Xe 蓄積（注意）', 'Xe > 1.6', '出力低下後の再上昇時に反応度不足へ注意']
        ],
        emergency: [
          '異常時は右下の赤いカバーを押して開け →「スクラム」で全制御棒を急速挿入します。',
          '「ブザー止」は消音のみ。警報タイルの確認済み（減光）切替は「確認」を押します。',
          'スクラム後の「リセット」は APRM < 20% かつ 原子炉圧力 ≤ 7.85 MPa で有効になります。'
        ],
        tips: [
          'BWR は負のボイド係数が強いため、再循環ポンプ速度「＋/－」だけで 50〜100% 帯の負荷追従を滑らかに行えます。',
          '圧力設定を急激に下げるとボイドが増えて出力が下がり、見かけ水位が膨脹（スウェル）します。設定変更は 0.05 MPa ずつ丁寧に行うのがコツです。'
        ]
      },
      en: {
        overview: 'Direct-cycle Boiling Water Reactor (1,098 MWe) sending vessel steam directly to the turbine. Strong negative void feedback enables fast power maneuvering simply by varying Recirculation Pump (RCP) speed without moving control rods.',
        specs: [
          ['Rated Thermal / Electric', '3,293 MWt / 1,098 MWe'],
          ['Reactor Press / Coolant Temp', '7.07 MPa / ~287 °C'],
          ['Core Flow / Rated Void', '13,417 kg/s / ~36.9 %'],
          ['Control Rod Notches', '0–48 notches (All-Rods average selsyn)'],
          ['Recirculation Pumps (RCP)', '2 loops (0–115% speed command)']
        ],
        ics: [
          ['IC-01 RATED', '100% Rated', '3,293 MWt / 1,098 MWe, 7.07 MPa, 100% core flow'],
          ['IC-02 LOW PWR 25%', '25% Power', '~275 MWe, ideal for flow-control & power-rise practice'],
          ['IC-03 HOT ZERO', 'Hot Zero Power', '0 MWe, hot & pressurized, ready for rod withdrawal'],
          ['IC-04 COLD SHUTDOWN', 'Cold Shutdown', '0 MWe, 35 °C / 0.101 MPa, all rods in, RCPs off, TG tripped']
        ],
        controls: [
          ['Recirculation (RCP START/STOP, +/-)', 'Changing core flow sweeps voids and rapidly adjusts reactor power (up to 115%).'],
          ['Recirc SPD SEL A/B (SLOW / FAST)', 'A pump always starts at slow speed (low-frequency MG set, 25%, regardless of the speed demand). Once feed flow exceeds 20%, press FAST to accelerate it to the demanded speed.'],
          ['Control Rods (WITHDRAW / INSERT / HOLD)', 'Moves target by 5% per click; HOLD stops at current position.'],
          ['Feedwater (AUTO / MANUAL, +/-)', 'Keep AUTO to hold indicated reactor water level near 0 mm.'],
          ['Turbine (TG-1 START/STOP, BREAKER, PRESS SETPOINT, LOAD)', 'TG-1 START rolls the turbine up to 1,500 rpm (about 3 min; steam goes to the bypass meanwhile). At rated speed turn the breaker switch right (CLOSE) to synchronize; pressure control then moves the bypass steam to the turbine. Adjust pressure setpoint (5.50–7.60 MPa) and grid demand. Opening the breaker while loaded trips the turbine.'],
          ['SCRAM (COVER OPEN → SCRAM → RESET)', 'Emergency scram and reset. The SCRAM button sits under a red cover: click the cover to open it first. (Grayed ECCS/FCV buttons are display-only.)']
        ],
        startup: [
          'Select IC-04 COLD SHUTDOWN and set SIM RATE to ×5 or ×20.',
          'START RCP-A or RCP-B to establish core recirculation flow (pumps start at 25% slow speed).',
          'WITHDRAW control rods stepwise to reach criticality and heat up at 5–15% APRM.',
          'Once reactor pressure reaches 6.5–7.0 MPa, click TG-1 START to roll the turbine; at 1,500 rpm turn the breaker switch to CLOSE to synchronize.',
          'When feed flow exceeds 20% after rod withdrawal, press FAST on SPD SEL A and B to shift the recirc pumps to fast speed. Then combine rod withdrawal and RCP speed + (45% → 100%) to reach 1,098 MWe while holding 7.07 MPa and ~0 mm level.'
        ],
        protections: [
          ['APRM HI (Alarm / Auto SCRAM)', '> 110% / > 118%', 'Auto SCRAM above 118%'],
          ['PRESS HI / HI-HI (Alarm / Auto SCRAM)', '> 7.50 MPa / > 7.85 MPa', 'Auto SCRAM above 7.85 MPa (SRVs open earlier)'],
          ['LEVEL LO / HI (Alarm)', '< -800 mm / > +800 mm', 'Monitors swell-affected indicated water level'],
          ['FLOW LO (Alarm)', '< 45% (at > 25% thermal)', 'Check RCP running state & speed'],
          ['PERIOD SHORT (Alarm)', '0 < T < 60 s (APRM > 1%)', 'HOLD or INSERT control rods'],
          ['XE BUILDUP', 'Xe > 1.6', 'Watch reactivity margin after power reductions']
        ],
        emergency: [
          'Click the red cover (bottom right) to open it → SCRAM for rapid full rod insertion.',
          'BUZZER STOP silences sound only; ACK acknowledges and dims active tiles.',
          'RESET unlocks when APRM < 20% and reactor pressure ≤ 7.85 MPa.'
        ],
        tips: [
          'Use RCP speed +/- for smooth load changes across 50–100% power without touching control rods.',
          'Adjust pressure setpoint gradually (0.05 MPa steps) to avoid large void/level swell transients.'
        ]
      }
    },
    {
      unitNo: 8,
      id: 'steam',
      code: 'THM-01',
      url: 'steam/',
      pdf: 'docs/manual-steam.pdf',
      catJa: '火力発電',
      catEn: 'THERMAL',
      shortJa: 'N600-16.7/538/538',
      shortEn: 'N600-16.7/538/538',
      subJa: 'ドラム型ボイラ＋再熱蒸気タービン',
      subEn: 'Drum Boiler & Reheat Steam Turbine (600 MW)',
      ja: {
        overview: '微粉炭焚き自然循環ドラム型ボイラと再熱蒸気タービン（600 MW）で構成された火力発電所です。蒸気発生時の気泡体積変化によって見かけのドラム水位が一時的に逆方向へ動く「膨脹・収縮（シュリンク＆スウェル）」や、3要素給水制御、パージ→点火→昇温昇圧→タービン起動→並列の本格起動シーケンスを模擬しています。',
        specs: [
          ['定格電気出力 / 熱効率', '600 MW / 約 39.3 %'],
          ['ドラム圧力 / 主蒸気圧力', '約 18.6 MPa / 17.2 MPa'],
          ['主蒸気温度 / 再熱蒸気温度', '538 ℃ / 538 ℃'],
          ['バーナ / ミル構成', '20基（A〜E ミル × 4本）'],
          ['定格回転数', '3,000 rpm（50Hz 同期機）']
        ],
        ics: [
          ['IC-1 定格', '定格運転中', '600 MW・20/20 点火・並列負荷運転中'],
          ['IC-2 80%負荷', '部分負荷運転', '480 MW・負荷追従・水位挙動の確認に最適'],
          ['IC-3 冷態停止', '冷態起動前', '0 MW・送風機停止・未パージ・完全停止状態']
        ],
        controls: [
          ['起動シーケンス (パージ開始 → 点火)', '押込送風機（FDF-A）起動後にパージを完了させ、低圧状態（ドラム圧 ≤ 1.0 MPa）で点火します。'],
          ['燃焼 (FDF-A 起動・ボイラマスタ AUTO・燃料 ＋/－)', '点火後〜並列前または手動時は燃料「＋/－」で昇温昇圧を制御。並列後は「ボイラマスタ AUTO」で指令に自動追従します。'],
          ['給水 (3要素 / 1要素 / 手動・給水調節弁 ＋/－)', '通常は「3要素」自動制御で蒸気流量と水位を同時補償します（1要素との挙動比較も可能）。'],
          ['タービン (タービン起動 → 並列・負荷設定 ＋/－・指令切替・ガバナ AUTO)', '主蒸気温度 ≥ 420 ℃・ドラム圧 ≥ 8.0 MPa・復水器真空 ≤ 12 kPa で「タービン起動」可能。2,970〜3,030 rpm で「並列」します。'],
          ['MFT ／ タービントリップ・復帰', '主燃料遮断（Master Fuel Trip）およびトリップ復帰。']
        ],
        startup: [
          '初期条件で「IC-3 冷態停止」を選び、模擬速度を ×5 または ×20 にします。',
          '燃焼枠の「FDF-A 起動」を押して押込送風機を起動します。',
          '起動枠の「パージ 開始」を押し、炉内パージが完了するまで待ちます（「点火」ボタンが有効になります）。',
          '「点火」を押してバーナを着火し、燃料「＋」を数回押して昇温昇圧を進めます（給水は「3要素」自動のまま確認）。',
          '主蒸気温度 ≥ 420 ℃・ドラム圧 ≥ 8.0 MPa・復水器真空 ≤ 12 kPa に達すると「タービン 起動」が有効になるので押して昇速します。',
          '回転数が 2,970〜3,030 rpm に達したら発電機 遮断器の開閉器を右（並列）に回し、「ボイラマスタ AUTO」＆「ガバナ AUTO」で負荷設定を 600 MW まで上げて定格へ到達します。'
        ],
        protections: [
          ['ドラム水位 高高 / 低低（警報 / 自動MFT）', '±200 mm（警報）/ ±280 mm（MFT）', '+300 mm 超で給水トリップも作動'],
          ['ドラム圧力 高（警報 / 自動MFT）', '> 19.6 MPa / > 20.6 MPa', '20.6 MPa 超でボイラートリップ（MFT）'],
          ['主蒸気温度 高 / 再熱温度 高（警報）', '> 552 ℃', '燃料流量を絞って過熱を防止'],
          ['過熱器管壁温 高（警報）', '> 600 ℃', '昇温初期の急激な燃料投入に注意'],
          ['復水器真空 低（警報）', '> 12 kPa abs', 'タービン起動条件を満たさなくなります'],
          ['排ガス O2 高（警報）', '> 6.0 %（燃焼中）', '燃焼空気比の過剰を示します']
        ],
        emergency: [
          '異常時は右下の「MFT ／ タービントリップ」で即座に燃料遮断・タービン停止を行います。',
          '「ブザー止」は消音のみ、「警報 確認」で点滅表示を解除します。',
          'MFT 後の再起動は「復帰」を押した後、安全のため「パージ 開始」→「点火」から手順を踏みます。'
        ],
        tips: [
          '記録計の赤線（指示水位）と青線（保有水位）の差に注目すると、負荷急変時の「膨脹・収縮」現象を視覚的に観察できます。',
          '「3要素」給水制御は蒸気流量を先行反映するため、「1要素」より大幅にドラム水位の揺れを抑えられます。'
        ]
      },
      en: {
        overview: '600 MW drum-type coal-fired thermal unit with reheat steam turbine. Models realistic drum shrink/swell (indicated vs true inventory water level), 3-element vs 1-element feedwater control, and full purge → ignite → warm-up → roll → synchronize startup.',
        specs: [
          ['Rated Output / Gross Eff', '600 MW / ~39.3 %'],
          ['Drum Press / Main Steam Press', '~18.6 MPa / 17.2 MPa'],
          ['Main Steam / Reheat Temp', '538 °C / 538 °C'],
          ['Burners / Mills', '20 burners (Mills A–E × 4)'],
          ['Rated Speed', '3,000 rpm (50 Hz synchronous)']
        ],
        ics: [
          ['IC-1 RATED', 'Rated Load', '600 MW, 20/20 burners lit, synchronized on load'],
          ['IC-2 80% LOAD', 'Partial Load', '480 MW, great for load ramp & drum level tests'],
          ['IC-3 COLD STOP', 'Cold Standby', '0 MW, fans off, unpurged, cold shutdown']
        ],
        controls: [
          ['Startup (PURGE START → IGNITION)', 'Start FDF-A fan, complete furnace purge, then ignite at drum press ≤ 1.0 MPa.'],
          ['Combustion (FDF-A START, BOILER MASTER AUTO, FUEL +/-)', 'Adjust fuel manually during warm-up; engage AUTO on load for demand tracking.'],
          ['Feedwater (3-ELEMENT / 1-ELEMENT / MANUAL, VLV +/-)', 'Use 3-ELEMENT AUTO to compensate for steam-flow swell/shrink.'],
          ['Turbine (TB START → SYNCHRONIZE, LOAD SETPOINT, GOV AUTO)', 'TB START unlocks at MS ≥ 420 °C, drum ≥ 8.0 MPa, cond ≤ 12 kPa; SYNC at 2,970–3,030 rpm.'],
          ['MFT / TURBINE TRIP & RESET', 'Master Fuel Trip and post-trip reset.']
        ],
        startup: [
          'Select IC-3 COLD STOP and set SIM RATE to ×5 or ×20.',
          'Click FDF-A START to run the forced draft fan.',
          'Click PURGE START and wait until furnace purge completes (IGNITION unlocks).',
          'Click IGNITION, then raise FUEL + gradually to warm and pressurize the boiler (keep 3-ELEMENT feedwater AUTO).',
          'When MS temp ≥ 420 °C, drum press ≥ 8.0 MPa, and condenser ≤ 12 kPa, click TB START to roll up.',
          'Between 2,970 and 3,030 rpm turn the generator breaker switch right (SYNC), then enable BOILER MASTER AUTO & GOV AUTO and raise load toward 600 MW.'
        ],
        protections: [
          ['DRUM LEVEL HI-HI / LO-LO (Alarm / MFT)', '±200 mm (Alarm) / ±280 mm (MFT)', 'Feed trip also actuates above +300 mm'],
          ['DRUM PRESS HI (Alarm / MFT)', '> 19.6 MPa / > 20.6 MPa', 'Auto boiler MFT above 20.6 MPa'],
          ['MAIN / REHEAT TEMP HI (Alarm)', '> 552 °C', 'Trim fuel to prevent overheating'],
          ['SH TUBE TEMP HI (Alarm)', '> 600 °C', 'Avoid excessive firing during warm-up'],
          ['COND VACUUM LO (Alarm)', '> 12 kPa abs', 'Blocks turbine roll permissive'],
          ['FLUE GAS O2 HI (Alarm)', '> 6.0 % (firing)', 'Indicates excess combustion air']
        ],
        emergency: [
          'Click MFT / TURBINE TRIP to immediately cut fuel and trip the turbine.',
          'BUZZER STOP silences sound only; ALARM ACK clears blinking tiles.',
          'After MFT, click RESET then repeat PURGE START → IGNITION.'
        ],
        tips: [
          'Watch the red (indicated) vs blue (true) traces on the recorder to observe drum shrink & swell during load ramps.',
          'Compare 3-ELEMENT vs 1-ELEMENT feedwater control during a 600→450 MW step to see the stabilizing benefit.'
        ]
      }
    },
    {
      unitNo: 9,
      id: 'gtcc',
      code: 'THM-02',
      url: 'gtcc/',
      pdf: 'docs/manual-gtcc.pdf',
      catJa: '火力発電',
      catEn: 'THERMAL',
      shortJa: 'GTCC M701JAC',
      shortEn: 'GTCC M701JAC',
      subJa: '1軸 1-on-1 三重圧再熱コンバインドサイクル 840MW',
      subEn: 'Single-Shaft 1-on-1 Triple-Pressure Reheat CC (840 MW)',
      ja: {
        overview: '最新鋭 J クラスガスタービン（M701JAC 級）の高温排ガスを三重圧再熱排熱回収ボイラ（HRSG）へ導き、蒸気タービン（ST）と同一軸で発電する高効率コンバインドサイクル発電所（総合効率約 64%）です。外気温（5〜35 ℃）による吸気密度・最大出力の変化や、パージ→点火→昇速→定格回転→並列→ST立上がりの一連のシーケンスを模擬します。',
        specs: [
          ['定格合計出力 / 総合効率', '840 MW（GT＋ST）/ 約 64.0 %'],
          ['タービン入口温度（TIT）', '1,650 ℃ 級'],
          ['圧縮機圧力比 / 定格回転数', '25.0 / 3,000 rpm'],
          ['HRSG HP蒸気条件', '約 16.1 MPa / 600 ℃'],
          ['吸気温設定レンジ', '5 ℃ / 15 ℃（ISO標準）/ 25 ℃ / 35 ℃']
        ],
        ics: [
          ['IC-01 定格', '100% 負荷運転中', '840 MW・GT＋ST 並列運転中・気温 15 ℃'],
          ['IC-02 70%負荷', '部分負荷運転', '588 MW・高効率部分負荷運転'],
          ['IC-03 50%負荷', '低負荷運転', '420 MW・負荷上昇試験に好適'],
          ['IC-04 冷態停止', '停止中 (起動前)', '0 MW・0 rpm・パージ前から起動可能']
        ],
        controls: [
          ['GT操作 (起動 / 停止・負荷設定 ±10 MW / 手動 ±1 kg/s・AUTO/MAN・指令変更)', '停止状態から「起動」を押すと送風・パージ→自動点火→昇速→定格回転（3,000 rpm FSNL）まで進行します。'],
          ['ST・発電機 (遮断器 入・ST ロール / 停止)', '定格回転（FSNL・99〜101% 速度帯）に達すると「遮断器 入」が有効になり系統並列できます。ST は HRSG 蒸気発生に伴い自動で立上がります。'],
          ['吸気・気温設定 (5 / 15 / 25 / 35 ℃)', '外気温を変更すると空気密度変化により GT 最大出力・排ガス温度・効率がリアルタイムに変化します。'],
          ['GTトリップ (丸型赤 TRIP ボタン・復帰)', '緊急燃料遮断と停止後の復帰。'],
          ['盤操作 (盤照明 切替)', '盤の照明を切り替えます。（灰色の潤滑油・HRSG弁等は表示専用です）']
        ],
        startup: [
          '初期条件で「冷態停止」を選び、模擬速度を ×5 または ×20 にします。',
          'GT操作の「起動」を押します（パージ → 12〜35% 速度帯で自動点火 → 昇速が自動進行します）。',
          '回転数が 3,000 rpm に達し、起動シーケンスの「定格回転（FSNL）」が点灯するまで待ちます。',
          'ST・発電機枠の「遮断器 入」を押して系統並列します。',
          '指令変更ボタン（420 / 588 / 840 MW）または負荷設定「＋10」で目標出力へ上げます。GT 排ガス温度の上昇に追従して HRSG から蒸気が発生し、ST 出力が自動的に加算されて定格 840 MW に到達します。'
        ],
        protections: [
          ['排ガス温度 高 / 高高（警報 / 温度制限）', '> 780 ℃ / 制限作動', '高温時は燃料上限が自動制限されます'],
          ['TIT 高（警報 / 温度制限）', '上限 -5 ℃ 到達（燃焼中）', 'タービン翼保護のため温度制限が作動'],
          ['過速度（警報 / 自動 GT トリップ）', '> 110% (3,300 rpm) / > 112%', '112% 超で自動 GT トリップ'],
          ['復水器真空 低（警報）', '> 12 kPa abs', 'ST 出力・効率低下の要因'],
          ['GT / ST トリップ', '手動または保護作動', 'GT トリップ時は遮断器開放・減速停止']
        ],
        emergency: [
          '異常時は右下の丸型赤「TRIP」ボタンで GT を緊急停止します。',
          '「ブザー止」は消音のみ、「確認」で警報タイルの点滅を解除します。',
          'GT トリップ後は「復帰」を押してから「起動」で再パージ・再起動できます。ST のみ停止した場合は負荷運転中に「ST ロール」で復帰できます。'
        ],
        tips: [
          '夏場（35 ℃）は吸気密度低下により最大出力が落ち、冬場（5 ℃）は出力が増加するガスタービン特有の気温依存性を「気温設定」ボタンで体験できます。',
          '並列直後は GT のみが先に出力を担い、HRSG が温まるにつれて数分遅れて ST 出力が立ち上がる「コンバインドの応答差」が記録計の 3 本線ではっきり見えます。'
        ]
      },
      en: {
        overview: 'High-efficiency (~64%) single-shaft 1-on-1 Gas Turbine Combined Cycle (M701JAC class, 840 MW) coupling a J-class GT, triple-pressure reheat HRSG, and Steam Turbine (ST). Models ambient-temperature output sensitivity (5–35 °C) and full purge → fire → accel → FSNL → sync → ST ramp dynamics.',
        specs: [
          ['Rated Total Output / CC Eff', '840 MW (GT + ST) / ~64.0 %'],
          ['Turbine Inlet Temp (TIT)', '1,650 °C class'],
          ['Compressor PR / Rated Speed', '25.0 / 3,000 rpm'],
          ['HRSG HP Steam', '~16.1 MPa / 600 °C'],
          ['Ambient Temp Presets', '5 °C / 15 °C (ISO) / 25 °C / 35 °C']
        ],
        ics: [
          ['RATED', '100% Load', '840 MW, GT + ST synchronized on load, 15 °C ambient'],
          ['70% LOAD', 'Part Load', '588 MW, high-efficiency part-load state'],
          ['50% LOAD', 'Low Load', '420 MW, good for loading tests'],
          ['COLD STOP', 'Stopped', '0 MW, 0 rpm, ready for full startup sequence']
        ],
        controls: [
          ['GT Control (START / STOP, LOAD +/-10 MW or MAN +/-1 kg/s, AUTO/MAN, DEMAND SET)', 'Pressing START runs fan, purge, auto-ignition, and acceleration to 3,000 rpm (FSNL).'],
          ['ST / Generator (BREAKER ON, ST ROLL / STOP)', 'BREAKER ON unlocks at FSNL (99–101% speed). ST ramps automatically as HRSG steam builds.'],
          ['Ambient Set (5 / 15 / 25 / 35 °C)', 'Observe real-time air density impact on GT capacity, EGT, and efficiency.'],
          ['GT Trip (Red round TRIP button / RESET)', 'Emergency fuel cutoff and reset.'],
          ['Panel (CHART FEED / PANEL LIGHT)', 'CHART FEED shifts the oldest 30 trend points forward. (Grayed lube/HRSG buttons are display-only.)']
        ],
        startup: [
          'Select COLD STOP and set SIM RATE to ×5 or ×20.',
          'Click GT START (purge → auto-ignition at 12–35% speed → acceleration runs automatically).',
          'Wait until speed reaches 3,000 rpm and the FSNL sequence tile lights up.',
          'Click BREAKER ON in the ST / GENERATOR section to synchronize.',
          'Choose a demand preset (420 / 588 / 840 MW) or click +10; ST power rises automatically behind GT exhaust heating toward 840 MW.'
        ],
        protections: [
          ['EGT HI / HI-HI (Alarm / Temp Limit)', '> 780 °C / Limit active', 'Fuel ceiling automatically limits exhaust temperature'],
          ['TIT HI (Alarm / Temp Limit)', 'Within 5 °C of limit (fired)', 'Automatic firing temperature limiter'],
          ['OVERSPEED (Alarm / Auto GT Trip)', '> 110% (3,300 rpm) / > 112%', 'Auto GT trip above 112% speed'],
          ['COND VACUUM LO (Alarm)', '> 12 kPa abs', 'Degrades ST output and efficiency'],
          ['GT / ST TRIP', 'Manual or protective', 'GT trip opens breaker and coasts down']
        ],
        emergency: [
          'Press the round red TRIP button to cut GT fuel immediately.',
          'BUZZER STOP silences sound only; ACK clears blinking alarm tiles.',
          'After GT trip, click RESET then START to re-purge and restart. If only ST tripped, click ST ROLL while GT is loaded.'
        ],
        tips: [
          'Toggle AMBIENT SET between 5 °C and 35 °C to observe classic gas-turbine hot-day derating.',
          'Watch the 3-pen recorder during startup to see GT respond fast while ST lags behind HRSG thermal inertia.'
        ]
      }
    },
    {
      unitNo: 10,
      id: 'hydro',
      code: 'HYD-01',
      url: 'hydro/',
      pdf: 'docs/manual-hydro.pdf',
      catJa: '水力・揚水発電',
      catEn: 'HYDRO / PUMPED',
      shortJa: '奥多々良木型 1932MW',
      shortEn: 'Okutataragi Type 1932MW',
      subJa: '立軸フランシス形ポンプ水車 6台（奥多々良木級）',
      subEn: '6-Unit Vertical Francis Pump-Turbine (1932 MW)',
      ja: {
        overview: '上池と下池の落差（約 387.5 m）を利用し、6台の可逆ポンプ水車（3条×2台）で発電（最大 +1,932 MW）と揚水（約 -1,850 MW）を切り替えられる大容量揚水発電所です。ガイドベーン（GV）急閉鎖による水撃圧力上昇（ウォーターハンマー）、負荷遮断時の過速度上昇、部分負荷のラフ運転領域（脈動・振動）とキャビテーションを模擬しています。',
        specs: [
          ['定格発電出力 / 揚水入力', '+1,932 MW / 約 -1,850 MW'],
          ['総落差 / 定格全流量', '約 387.5 m / 594 m³/s'],
          ['ポンプ水車構成 / 定格回転数', '6台（No.1-2 / 3-4 / 5-6 の3系統）/ 360 rpm'],
          ['水圧鉄管長 / 圧力波往復時間', '650 m / Tr 約 1.1〜1.3 秒'],
          ['ラフ運転領域（脈動帯）', '1系統あたり約 290〜420 MW（斜線帯）']
        ],
        ics: [
          ['IC-01 定格発電', '6台 定格発電中', '+1,932 MW・上池 75%・AFC 自動追従中'],
          ['IC-02 50%発電', '部分負荷発電', '+966 MW・ラフ領域回避や台数制御の練習に最適'],
          ['IC-03 定格揚水', '6台 揚水運転中', '約 -1,850 MW・下池から上池へ汲み上げ中'],
          ['IC-04 待機', '両池中位・停止', '0 MW・0 rpm・発電または揚水へ即起動可能']
        ],
        controls: [
          ['各系統ポンプ水車 (No.1-2 / 3-4 / 5-6: 発電起動 / 揚水起動 / 停止 / 自動・手動 / GV ±5)', '各系統2台単位で発電・揚水・停止を切替。手動時は GV 開度を ±5% ずつ調整します。'],
          ['負荷配分 (運転台数 ＋/－)', '並列中の合計運転台数（1〜6台）を調整。部分負荷時は台数を減らすことでラフ領域（斜線帯）を避け高効率運転ができます。'],
          ['下部デスク 指令 (指令 ±50 / AFC 入・切 / 遮断器 開放・投入)', 'AFC 入で出力指令に自動追従。遮断器の開閉器を左（開放）に回すと負荷遮断（緊急遮断試験）、右（投入）に回すと同期回転帯（360 rpm ±2%）復帰後に再並列します。'],
          ['GV 開閉時間 (12 秒 / 6 秒 / 3.6 秒)', 'ガイドベーンが全開から全閉まで(全閉から全開まで)動く時間を設定。短いほど過速度を抑えられますが水撃圧（鉄管圧）が急上昇します。']
        ],
        startup: [
          '初期条件で「待機」を選び、模擬速度を ×1 または ×5 にします（応答が非常に速いため ×1〜×5 が扱いやすいです）。',
          '発電する場合：No.1-2〜5-6 の「発電 起動」を押します（初回起動時は 50% 負荷指令へ自動設定されます）。',
          '「AFC 入」を確認し、「指令 ＋50」または「運転台数 ＋」で目標出力（最大 1,932 MW）へ調整します。各系統バーが斜線帯（ラフ領域）に留まらないよう運転台数を最適化します。',
          '揚水する場合：「揚水 起動」を押すと下池から上池への汲み上げ運転（負出力 MW・負流量）に切り替わります（上池水位 97% 未満を維持してください）。'
        ],
        protections: [
          ['鉄管圧 高（警報）', '水撃サージ > 0.35 × 総落差', 'GV 閉鎖速度が速すぎると急上昇（赤帯 5.0 MPa 以上に注意）'],
          ['過速度（赤警報）', '> 403.2 rpm（定格の 112%）', '負荷遮断時に発生。GV 閉鎖で回転低下を待つ'],
          ['ラフ領域（警報）', '発電中・脈動指標 ≥ 50%', '1台あたり中負荷域。運転台数を絞ると高効率帯へ移せる'],
          ['キャビ指標（警報）', 'キャビテーション余裕 < 1.0', '過大な流量・低落差域で発生'],
          ['上池 低水位 / 高水位（警報）', '貯水率 < 3% / > 97%', '空転域（発電不可）や越流域（揚水停止）を警告']
        ],
        emergency: [
          '系統事故模擬・緊急時は「負荷遮断」を押します（GV 閉鎖速度に応じて水撃圧と過速度ピークが変化します）。',
          '「ブザー止」は消音のみ、「確認」で警報点滅を解除します。',
          '負荷遮断・孤立後は回転数が 360 rpm ±2%（約 353〜367 rpm）の同期帯へ収束すると遮断器の開閉器を右（投入）に回して再投入できます。'
        ],
        tips: [
          'GV 開閉時間を「12 秒」「6 秒」「3.6 秒」に変えて「負荷遮断」を比べると、水撃圧（鉄管圧ピーク）と過速度のトレードオフが記録計にくっきり現れます。',
          '50% 発電時は 6 台のまま運転すると斜線帯（ラフ領域）に入りやすいですが、運転台数を 3〜4 台に絞ると効率が上がり脈動も消えます。'
        ]
      },
      en: {
        overview: '1,932 MW pumped-storage hydro plant (Okutataragi class) with 6 reversible Francis pump-turbines (3 twin-unit trains) operating across ~387.5 m head. Models water-hammer penstock pressure surges on rapid guide-vane closure, load-rejection overspeed, rough-zone pulsation, and cavitation margin.',
        specs: [
          ['Rated Gen / Pump Power', '+1,932 MW / ~-1,850 MW'],
          ['Gross Head / Rated Flow', '~387.5 m / 594 m³/s'],
          ['Units / Rated Speed', '6 units (No.1-2 / 3-4 / 5-6) / 360 rpm'],
          ['Penstock Length / Wave 2L/a', '650 m / ~1.1–1.3 s'],
          ['Rough Zone (Hatched)', '~290–420 MW per twin train']
        ],
        ics: [
          ['RATED GEN', '6 Units Generating', '+1,932 MW, upper reservoir 75%, AFC ON'],
          ['50% GEN', 'Part-Load Gen', '+966 MW, ideal for rough-zone avoidance & unit count tuning'],
          ['RATED PUMP', '6 Units Pumping', '~-1,850 MW, pumping lower → upper reservoir'],
          ['STANDBY', 'Standby (Mid-Level)', '0 MW, 0 rpm, ready for fast gen or pump start']
        ],
        controls: [
          ['Unit Trains (No.1-2 / 3-4 / 5-6: GEN START / PUMP START / STOP / AUTO-MAN / GV ±5)', 'Start generation or pumping per twin train; adjust guide vanes ±5% in MANUAL.'],
          ['Load Sharing (UNITS +/-)', 'Adjust online unit count (1–6) to keep active units out of the hatched rough zone.'],
          ['Dispatch Desk (CMD ±50 / AFC ON-OFF / BREAKER OPEN-CLOSE)', 'AFC tracks power demand; turning the breaker switch left (OPEN) triggers load rejection; turning it right (CLOSE) resynchronizes inside 360 rpm ±2%.'],
          ['GV Gate Timing (12 s / 6 s / 3.6 s)', 'Full-stroke time of the guide vanes. A shorter time curbs overspeed but produces a higher water-hammer penstock pressure peak.'],
          ['Recorder (CLEAR TREND / INITIAL STATE)', 'CLEAR TREND empties recorder history; INITIAL STATE resets IC while keeping current SIM RATE.']
        ],
        startup: [
          'Select STANDBY and set SIM RATE to ×1 or ×5 (hydro responds very quickly).',
          'To generate: click GEN START on unit trains (initial demand auto-sets to 50% if zero).',
          'Ensure AFC ON, adjust CMD +50 and UNITS +/- up to 1,932 MW while keeping bars clear of the hatched rough zone.',
          'To pump: click PUMP START to reverse flow from lower to upper reservoir (keep upper storage < 97%).'
        ],
        protections: [
          ['PENSTOCK PRESS HI (Alarm)', 'Water-hammer surge > 0.35 × gross head', 'Watch red zone ≥ 5.0 MPa during fast GV closure'],
          ['OVERSPEED (Red Alarm)', '> 403.2 rpm (112% rated)', 'Occurs on load rejection; wait for GV closure to slow shaft'],
          ['ROUGH ZONE (Alarm)', 'Pulsation index ≥ 50% (gen)', 'Reduce online unit count to shift load into best-efficiency zone'],
          ['CAVITATION (Alarm)', 'Cavitation margin < 1.0', 'Occurs at high flow / low head'],
          ['UPR RES LVL LO / HI (Alarm)', '< 3% / > 97% storage', 'Prevents dry-out on gen or overflow on pump']
        ],
        emergency: [
          'Click LOAD REJ to simulate sudden grid disconnection and watch surge vs overspeed response.',
          'BUZZER STOP silences sound only; ACK clears blinking alarm tiles.',
          'Once speed settles within 360 rpm ±2% (~353–367 rpm), turn the breaker switch right (CLOSE) to resynchronize.'
        ],
        tips: [
          'Compare LOAD REJ at 12 s vs 3.6 s gate timing on the recorder to see the classic water-hammer vs overspeed trade-off.',
          'At 50% plant load, reducing online units from 6 to 3–4 lifts efficiency and eliminates rough-zone vibration.'
        ]
      }
    }
    ,
    {
      unitNo: 4, id: 'bn800', code: 'NUC-04', url: 'bn800/', pdf: 'docs/manual-bn800.pdf',
      catJa: '原子力発電', catEn: 'NUCLEAR', shortJa: 'BN-800', shortEn: 'BN-800',
      subJa: 'ナトリウム冷却高速増殖炉 タンク型 3ループ 880MWe', subEn: 'Sodium-Cooled Fast Breeder Reactor, Pool Type (880 MWe)',
      ja: {
        overview: '炉心・1次主循環ポンプ・中間熱交換器（IHX）を炉容器の Na プールに沈めたタンク型の高速炉です。熱は 1次 Na → 2次 Na → 水・蒸気の 3 段で運ばれます。減速材とホウ素はなく、КС・РС・АЗ 棒と水力浮遊棒 ПАЗ で反応度を制御します。Na の凍結（98 ℃）、SG の水漏えい（水素計）、ГЦН 停止時の自動出力降下 АП を模擬しています。',
        specs: [
          ['熱出力 / 電気出力', '2,100 MWt / 880 MWe'],
          ['1次 Na 入口 / 出口', '354 ℃ / 547 ℃'],
          ['2次 Na 高温 / 低温', '505 ℃ / 309 ℃'],
          ['主蒸気', '13.7 MPa / 490 ℃'],
          ['ГЦН-1 / ГЦН-2', '各 3 台（定格 970 / 1,000 rpm）']
        ],
        ics: [
          ['IC-01', '定格運転中', '2,100 MWt / 880 MWe'],
          ['IC-02', '高温待機', '零出力・未臨界'],
          ['IC-03', '停止', 'Na 250 ℃ 保温・ГЦН 停止']
        ],
        controls: [
          ['制御棒 13-11', 'КС 挿入／引抜／停止と速度、РС 自動／手動。РС 自動（АРМ）は出力 17% 以上で入ります。'],
          ['ГЦН-1 31-01・ГЦН-2 32-01', '1次・2次主循環ポンプの起動／停止。回転数設定は 1次系・IHX タブ 31-31〜33 と 2次系・SG タブです。Na 200 ℃ 未満では起動できません。'],
          ['給水・蒸気 37-01', '給水ポンプ・БРУ-К・循環水・負荷設定。'],
          ['タービン発電機 51-01', 'TG 復帰・遮断器。'],
          ['緊急停止 АЗ A3-1', 'カバーを開けて АЗ。復帰は КС 全挿入・1次流量 20% 以上で。'],
          ['崩壊熱除去 AHX 62-01', '空気冷却器 2 系統の起動とダンパ。']
        ],
        startup: [
          '初期条件で「IC-03 停止」を選びます（全体で模擬約 4 時間）。',
          'ГЦН-1・ГЦН-2 を 20 秒おきに 6 台起動し、定格回転数まで上げます（ПАЗ が浮き上がります）。',
          '1次流量 20% 以上を確かめて АЗ 復帰します。',
          'КС を引き抜いて臨界にします。周期は 150 s 以上を保ちます。',
          '出力 8% で Na を 390 ℃ まで温めます。',
          'TG を回して並列し、負荷を約 850 MWe まで上げます。'
        ],
        protections: [
          ['核出力', '> 105% 引抜阻止 / > 110% АЗ', 'КС を挿入'],
          ['周期', '< 20 s 引抜阻止 / < 10 s АЗ', 'КС を挿入または停止'],
          ['炉出口 Na', '> 560 ℃ 警報 / > 575 ℃ АЗ', 'ГЦН 回転数・2次側除熱を確認'],
          ['出力／流量', '流量 < 出力 ×60% で АЗ', 'АП の動作を確認'],
          ['Na 液位（差）', '−150 mm 警報 / −300 mm АЗ', '漏えい監視で場所を確認'],
          ['SG 水素', '0.3 警報 / 1.5 АЗ・隔離', 'その SG を隔離し出力を 2/3 以下に']
        ],
        emergency: [
          '即時停止は カバー → АЗ。АЗ 棒が約 1.2 秒で落下し、TG も連動してトリップします。',
          'АЗ 後は ГЦН と給水を保って崩壊熱を運び、長く止めるときは AHX-1/2 を起動します。',
          'АП（60% / 30% への自動出力降下）と БРУ-К の自動開は正常な保護動作です。'
        ],
        tips: [
          'Na を 150 ℃ 未満にすると Na凍結注意が点きます。停止中も予熱で 200 ℃ 以上に保ちます。',
          '臨界の前に 1次・2次の ГЦН を定格回転数にしておきます。'
        ]
      },
      en: {
        overview: 'Pool-type sodium-cooled fast reactor with core, primary pumps and IHX submerged in one sodium pool. Heat goes primary Na → secondary Na → steam. No moderator or boron; reactivity by КС/РС/АЗ rods and hydraulic floating rods ПАЗ. Models Na freezing, SG water leaks (hydrogen meters) and automatic power reduction АП.',
        specs: [['Thermal / Electric', '2,100 MWt / 880 MWe'], ['Primary Na In / Out', '354 °C / 547 °C'], ['Secondary Na Hot / Cold', '505 °C / 309 °C'], ['Main Steam', '13.7 MPa / 490 °C'], ['Primary / Secondary Pumps', '3 each (970 / 1,000 rpm)']],
        ics: [['IC-01', 'Rated Power', '880 MWe'], ['IC-02', 'Hot Standby', 'Zero power, subcritical'], ['IC-03', 'Shutdown', 'Na kept at 250 °C, pumps stopped']],
        controls: [['Rods 13-11', 'КС insert/withdraw/stop and speed; РС auto/manual (auto from 17%).'], ['Pumps 31-01 / 32-01', 'Start/stop primary and secondary pumps; not below Na 200 °C.'], ['Feed / Steam 37-01', 'Feed pumps, БРУ-К dump, circulating water, load set.'], ['TG 51-01', 'Reset and breaker.'], ['АЗ A3-1', 'Open cover, press АЗ. Reset needs КС fully in and flow ≥20%.'], ['AHX 62-01', 'Decay heat air coolers and dampers.']],
        startup: ['Select IC-03 Shutdown (about 4 h simulated).', 'Start the 6 pumps 20 s apart and raise to rated speed.', 'Reset АЗ with flow ≥20%.', 'Withdraw КС to critical, period ≥150 s.', 'Heat Na to 390 °C at 8% power.', 'Roll and sync the TG, load to about 850 MWe.'],
        protections: [['Power', '> 105% rod block / > 110% АЗ', 'Insert КС'], ['Period', '< 20 s rod block / < 10 s АЗ', 'Insert or stop КС'], ['Core Outlet Na', '> 560 °C alarm / > 575 °C АЗ', 'Check pump speed and heat sink'], ['Power / Flow', 'Flow < 60% of power → АЗ', 'Check АП'], ['Na Level (dev.)', '−150 mm alarm / −300 mm АЗ', 'Locate the leak'], ['SG Hydrogen', '0.3 alarm / 1.5 АЗ + isolate', 'Isolate that SG']],
        emergency: ['Manual trip: cover → АЗ. Rods drop in about 1.2 s, TG trips.', 'Keep pumps and feed running to remove decay heat; start AHX for long shutdowns.', 'АП and automatic БРУ-К opening are normal protective actions.'],
        tips: ['Keep sodium above 200 °C with trace heating while shut down.', 'Bring all pumps to rated speed before approaching criticality.']
      }
    },
    {
      unitNo: 5, id: 'candu6', code: 'NUC-05', url: 'candu6/', pdf: 'docs/manual-candu6.pdf',
      catJa: '原子力発電', catEn: 'NUCLEAR', shortJa: 'CANDU 6', shortEn: 'CANDU 6',
      subJa: '加圧重水炉 横置きカランドリア 728MWe', subEn: 'Pressurized Heavy Water Reactor (728 MWe)',
      ja: {
        overview: '重水で減速・冷却する圧力管型の炉です。横置きのカランドリアに燃料チャネル 380 本が通り、天然ウランを使います。原子炉出力調整系 RRS（液体ゾーン制御 LZC・調整棒・MCA）、2 つの独立した停止系 SDS1（停止棒）と SDS2（毒物注入）、セットバック・ステップバック、Xe・I の動特性を模擬しています。',
        specs: [
          ['熱出力 / 電気出力', '2,064 MWt / 728 MWe'],
          ['1次 入口 / 出口', '266 ℃ / 310 ℃'],
          ['出口ヘッダ圧', '9.9 MPa'],
          ['主蒸気', '4.8 MPa 飽和'],
          ['燃料チャネル', '380 本']
        ],
        ics: [
          ['IC-01', '定格運転中（Xe 平衡）', '728 MWe'],
          ['IC-02', '高温待機', '零出力'],
          ['IC-03', '停止（GSS）', '冷態・保証停止']
        ],
        controls: [
          ['RRS 13-11', '運転モード・RRS 自動／手動・変化率・出力目標 13-12。'],
          ['HTP 31-01', '1次冷却材ポンプの起動／停止。'],
          ['給水・蒸気 37-01', '給水ポンプ・CSDV・循環水・負荷設定 51-21。'],
          ['TG 51-01・SDC 34-01', 'TG 復帰・速度目標・遮断器、停止時冷却。'],
          ['停止系 63-1', 'SDS1・SDS2 の手動トリップと復帰。']
        ],
        startup: [
          '初期条件で「IC-02 高温待機」を選びます（模擬約 2 時間）。冷態（IC-03）からも起動できます（約 4 時間 15 分）。',
          'HTP 4 台の運転を確かめます。',
          'RRS 自動で出力目標を 1% にします。',
          '5% へ上げ、蒸気は CSDV で復水器へ逃がします。',
          'TG を 1,800 rpm まで回し、真空 80 kPa を確かめます。',
          '並列して通常モードにし、負荷を約 727 MWe まで上げます。'
        ],
        protections: [
          ['中性子出力', '104% セットバック / 108% ステップバック / > 122% SDS1', '出力目標を下げる'],
          ['対数率', '> 10 %/s SDS1 / > 15 %/s SDS2', '出力目標を下げる'],
          ['1次圧', '< 8.6・> 10.7 MPa SDS1', '加圧器 自動を確認'],
          ['1次流量', '< 70% SDS1', 'ステップバックを確認'],
          ['SG 水位', '< −1.2 m SDS1 / < −1.6 m SDS2', '給水ポンプを追加'],
          ['主蒸気圧', '> 5.3 MPa 安全弁', 'CSDV・ASDV を確認']
        ],
        emergency: [
          '即時停止は カバー → SDS1。停止棒 28 本が約 1.5 秒で落下し、TG も連動してトリップします。',
          'SDS 後は HTP と給水を保って崩壊熱を運びます。',
          'セットバック・ステップバック、CSDV・ASDV の自動開は正常な保護動作です。'
        ],
        tips: [
          '負荷を急に上げるとセットバックが入ることがあります。変化率を守って上げます。',
          'Xe のない起動では、減速材のホウ素が自動で浄化されて余剰反応度を打ち消します。'
        ]
      },
      en: {
        overview: 'Heavy-water moderated and cooled pressure-tube reactor with 380 horizontal channels and natural uranium fuel. Models the RRS (liquid zone control, adjusters, MCA), two independent shutdown systems SDS1 (rods) and SDS2 (poison injection), setback/stepback and Xe/I dynamics.',
        specs: [['Thermal / Electric', '2,064 MWt / 728 MWe'], ['Coolant In / Out', '266 °C / 310 °C'], ['Outlet Header', '9.9 MPa'], ['Main Steam', '4.8 MPa saturated'], ['Fuel Channels', '380']],
        ics: [['IC-01', 'Rated Power (Xe eq.)', '728 MWe'], ['IC-02', 'Hot Standby', 'Zero power'], ['IC-03', 'Shutdown (GSS)', 'Cold, guaranteed shutdown']],
        controls: [['RRS 13-11', 'Mode, auto/manual, rate, power target 13-12.'], ['HTP 31-01', 'Primary pumps start/stop.'], ['Feed / Steam 37-01', 'Feed pumps, CSDV, circulating water, load set 51-21.'], ['TG 51-01 / SDC 34-01', 'Reset, speed target, breaker; shutdown cooling.'], ['Shutdown 63-1', 'Manual SDS1/SDS2 trip and reset.']],
        startup: ['Select IC-02 Hot Standby (about 2 h). Cold IC-03 also works (about 4 h 15 min).', 'Confirm 4 HTPs running.', 'RRS auto, power target 1%.', 'Raise to 5% with steam to CSDV.', 'Roll TG to 1,800 rpm, vacuum 80 kPa.', 'Sync, normal mode, load to about 727 MWe.'],
        protections: [['Neutron Power', '104% setback / 108% stepback / > 122% SDS1', 'Lower target'], ['Log Rate', '> 10 %/s SDS1 / > 15 %/s SDS2', 'Lower target'], ['Primary Pressure', '< 8.6 or > 10.7 MPa SDS1', 'Check pressurizer auto'], ['Primary Flow', '< 70% SDS1', 'Check stepback'], ['SG Level', '< −1.2 m SDS1 / < −1.6 m SDS2', 'Add feed pump'], ['Main Steam', '> 5.3 MPa safety valves', 'Check CSDV/ASDV']],
        emergency: ['Manual trip: cover → SDS1. 28 rods drop in about 1.5 s, TG trips.', 'Keep HTPs and feed running for decay heat.', 'Setback, stepback and CSDV/ASDV opening are normal protective actions.'],
        tips: ['Fast load ramps can cause a setback; respect the rate.', 'On a Xe-free start, moderator boron is purified automatically.']
      }
    },
    {
      unitNo: 6, id: 'vver1200', code: 'NUC-06', url: 'vver1200/', pdf: 'docs/manual-vver1200.pdf',
      catJa: '原子力発電', catEn: 'NUCLEAR', shortJa: 'VVER-1200', shortEn: 'VVER-1200',
      subJa: '加圧水型原子炉 AES-2006 4ループ 1200MWe', subEn: 'Pressurized Water Reactor AES-2006 (1200 MWe)',
      ja: {
        overview: 'ロシア型の加圧水型炉（AES-2006）です。六角燃料集合体 163 体、4 ループ、横置き SG を持ちます。制御棒 12 群（第 10 群が出力自動調整器 АРМ）、ホウ酸の補給・希釈 ТК、保護 АЗ・ПЗ-1・ПЗ-2・УПЗ、БРУ-К／БРУ-А を模擬しています。',
        specs: [
          ['熱出力 / 電気出力', '3,212 MWt / 1,200 MWe'],
          ['炉入口 / 出口', '298 ℃ / 329 ℃'],
          ['1次圧', '16.2 MPa'],
          ['主蒸気', '7.0 MPa 飽和'],
          ['燃料集合体', '163 体']
        ],
        ics: [
          ['IC-01', '定格運転中（Xe 平衡）', '1,200 MWe'],
          ['IC-02', '高温零出力', '未臨界'],
          ['IC-03', '冷態停止', 'ГЦН の入熱で約 50 ℃/h 昇温できます']
        ],
        controls: [
          ['АРМ・制御棒 13-11', 'АРМ 切／入・モード N／T・変化率・第 10 群・補給 ТК・出力目標 13-12。'],
          ['ГЦН 31-01', '主循環ポンプ 4 台の起動／停止。'],
          ['給水・蒸気 37-01', '給水ポンプ・БРУ-К・循環水・負荷設定 51-21。'],
          ['TG 51-01', '復帰・昇速・遮断器。'],
          ['緊急停止 63-1', 'АЗ・УПЗ・復帰。']
        ],
        startup: [
          '初期条件で「IC-02 高温零出力」を選びます（模擬約 3 時間）。冷態（IC-03）からは約 4.8 時間で 290 ℃ まで昇温できます。',
          'ГЦН 4 台の運転を確かめます。',
          '制御棒を順送りで引き抜きます。',
          '希釈で臨界にし、周期は 300 s 程度にします。',
          'АРМ N で 5% にし、第 10 群の位置を確かめます。',
          'TG を 3,000 rpm にして並列し、АРМ T にして約 1,190 MWe まで上げます。'
        ],
        protections: [
          ['中性子出力', '102% ПЗ-2 / 104% ПЗ-1 / > 107% АЗ', '希釈を止め出力目標を下げる'],
          ['周期（10% 未満）', '< 20 s ПЗ-2 / < 10 s АЗ', '希釈を止める'],
          ['1次圧', '> 17.7・< 13.7 MPa АЗ', '加圧器 自動を確認'],
          ['加圧器水位', '< 20% АЗ', '充てんを確認'],
          ['サブクール', '< 5 ℃ АЗ', '出力を下げる'],
          ['SG 水位', '< −0.8 m АЗ', '給水ポンプを追加']
        ],
        emergency: [
          '即時停止は カバー → АЗ。制御棒 121 本が約 3.5 秒で落下し、TG も連動してトリップします。',
          'АЗ 後は ГЦН と給水を保って崩壊熱を運びます。',
          'ПЗ-1・ПЗ-2・УПЗ と БРУ-К・БРУ-А の自動開は正常な保護動作です。'
        ],
        tips: [
          'Xe が増えると第 10 群が下がります。補給 希釈で第 10 群を戻します。',
          'ГЦН が 1 台止まると УПЗ で第 7 群が落ち、出力は約 50% になります。'
        ]
      },
      en: {
        overview: 'Russian PWR (AES-2006) with 163 hexagonal assemblies, 4 loops and horizontal SGs. Models 12 rod groups (group 10 is the АРМ power controller), boron makeup/dilution, protections АЗ / ПЗ-1 / ПЗ-2 / УПЗ and БРУ-К / БРУ-А dumps.',
        specs: [['Thermal / Electric', '3,212 MWt / 1,200 MWe'], ['Core In / Out', '298 °C / 329 °C'], ['RCS Pressure', '16.2 MPa'], ['Main Steam', '7.0 MPa saturated'], ['Fuel Assemblies', '163']],
        ics: [['IC-01', 'Rated Power (Xe eq.)', '1,200 MWe'], ['IC-02', 'Hot Zero Power', 'Subcritical'], ['IC-03', 'Cold Shutdown', 'Heat-up by pumps about 50 °C/h']],
        controls: [['АРМ / Rods 13-11', 'АРМ off/on, N/T mode, rate, group 10, boron, power target 13-12.'], ['Pumps 31-01', '4 main coolant pumps.'], ['Feed / Steam 37-01', 'Feed pumps, БРУ-К, circulating water, load set 51-21.'], ['TG 51-01', 'Reset, run-up, breaker.'], ['Trip 63-1', 'АЗ, УПЗ, reset.']],
        startup: ['Select IC-02 Hot Zero Power (about 3 h). From IC-03 cold, heat-up to 290 °C takes about 4.8 h.', 'Confirm 4 pumps running.', 'Withdraw rod groups in sequence.', 'Dilute to critical, period about 300 s.', 'АРМ N to 5%, check group 10.', 'TG to 3,000 rpm, sync, АРМ T, load to about 1,190 MWe.'],
        protections: [['Neutron Power', '102% ПЗ-2 / 104% ПЗ-1 / > 107% АЗ', 'Stop dilution'], ['Period (< 10%)', '< 20 s ПЗ-2 / < 10 s АЗ', 'Stop dilution'], ['RCS Pressure', '> 17.7 or < 13.7 MPa АЗ', 'Check pressurizer auto'], ['PZR Level', '< 20% АЗ', 'Check charging'], ['Subcooling', '< 5 °C АЗ', 'Reduce power'], ['SG Level', '< −0.8 m АЗ', 'Add feed pump']],
        emergency: ['Manual trip: cover → АЗ. 121 rods drop in about 3.5 s, TG trips.', 'Keep pumps and feed running for decay heat.', 'ПЗ / УПЗ and БРУ-К / БРУ-А opening are normal protective actions.'],
        tips: ['As Xe builds, group 10 goes down; dilute to bring it back.', 'One pump trip drops group 7 via УПЗ to about 50% power.']
      }
    },
    {
      unitNo: 7, id: 'gthtr300', code: 'NUC-07', url: 'gthtr300/', pdf: 'docs/manual-gthtr300.pdf',
      catJa: '原子力発電', catEn: 'NUCLEAR', shortJa: 'GTHTR300', shortEn: 'GTHTR300',
      subJa: '高温ガス炉 ガスタービン直接サイクル 275MWe', subEn: 'HTGR with Direct Gas Turbine Cycle (275 MWe)',
      ja: {
        overview: 'ヘリウムで冷却する黒鉛減速の高温ガス炉で、炉から出た 850 ℃ のヘリウムで直接ガスタービンを回します。六角ブロック型燃料 90 カラム、再生器・前置冷却器、インベントリ（在庫量）制御とバイパス弁による出力・回転数の制御、スクラムと後備停止系 RSS を模擬しています。',
        specs: [
          ['熱出力 / 電気出力', '600 MWt / 275 MWe'],
          ['炉入口 / 出口', '590 ℃ / 850 ℃'],
          ['ヘリウム', '7.0 MPa / 444 kg/s'],
          ['回転数', '3,600 rpm'],
          ['燃料', '六角ブロック 90 カラム']
        ],
        ics: [
          ['IC-01', '定格運転中', '275 MWe'],
          ['IC-02', '高温待機', '未臨界・GT 停止'],
          ['IC-03', '冷態停止', '制御棒 全挿入']
        ],
        controls: [
          ['制御棒 13-11', '手動／自動・炉心側／反射体側の挿入・停止・引抜・炉出口温度 設定 13-12（400〜860 ℃）。'],
          ['インベントリ・バイパス 22-01', '在庫量とバイパス弁の手動／自動。'],
          ['ガスタービン発電機 51-01', 'GT 復帰・SFC・遮断器・負荷設定 51-21・負荷変化率 51-22。'],
          ['前置冷却器・停止時冷却 25-01', '送風機・SCS。'],
          ['スクラム・後備停止 63-1', '停止・RSS・スクラム復帰。']
        ],
        startup: [
          '初期条件で「IC-02 高温待機」を選びます（模擬約 3 時間）。冷態（IC-03）からは約 8.8 時間です。',
          'GT 停止のままスクラム復帰します。',
          '制御棒を引き抜きます。周期は 100 s 程度にします。',
          '臨界にして SFC を入れます（約 40〜50 分）。',
          '自動にして炉出口 850 ℃ まで温めます。',
          '正味出力が 0 以上になったら並列し、在庫量 100% で約 274 MWe にします。'
        ],
        protections: [
          ['中性子出力', '105% 警報・引抜阻止 / > 110% スクラム', '挿入する'],
          ['周期（10% 未満）', '< 33 s 引抜阻止 / < 10 s スクラム', '引抜を止め挿入する'],
          ['炉出口温度', '> 870 ℃ 引抜阻止 / > 900 ℃ スクラム', 'セットバックを確認'],
          ['燃料最高温度', '> 1,400 ℃ スクラム', '出力を下げる'],
          ['He 流量', '< 30% スクラム', 'GT・SFC を確認'],
          ['回転数', '> 3,780 rpm 警報 / > 3,960 rpm GT トリップ', 'バイパス弁を確認']
        ],
        emergency: [
          '即時停止は カバー → 停止。制御棒 30 対が約 8 秒で落下し、GT も連動してトリップ、バイパス弁が全開になります。止まらなければ RSS。',
          'He 圧力が下がったら SCS を入れて除熱します。',
          '負荷遮断ではスクラムせずにセットバックします。引抜阻止、バイパス弁の自動開、在庫量の出し入れは正常な動作です。'
        ],
        tips: [
          'He 圧力低の設定は在庫量と回転数に合わせて変わります。',
          '炉心が冷えると反応度が上がります。高温待機からの臨界接近は周期を見ながらゆっくり行います。'
        ]
      },
      en: {
        overview: 'Helium-cooled, graphite-moderated HTGR driving a gas turbine directly with 850 °C helium. Models 90 hexagonal block fuel columns, recuperator and precooler, inventory and bypass-valve control of power and speed, scram and reserve shutdown system RSS.',
        specs: [['Thermal / Electric', '600 MWt / 275 MWe'], ['Core In / Out', '590 °C / 850 °C'], ['Helium', '7.0 MPa / 444 kg/s'], ['Speed', '3,600 rpm'], ['Fuel', '90 hexagonal block columns']],
        ics: [['IC-01', 'Rated Power', '275 MWe'], ['IC-02', 'Hot Standby', 'Subcritical, GT stopped'], ['IC-03', 'Cold Shutdown', 'All rods in']],
        controls: [['Rods 13-11', 'Manual/auto, core/reflector rods, outlet temperature set 13-12 (400–860 °C).'], ['Inventory / Bypass 22-01', 'Inventory and bypass valve manual/auto.'], ['GT Generator 51-01', 'Reset, SFC, breaker, load set 51-21, rate 51-22.'], ['Precooler / SCS 25-01', 'Fans and shutdown cooling.'], ['Scram / RSS 63-1', 'Trip, RSS, reset.']],
        startup: ['Select IC-02 Hot Standby (about 3 h). From IC-03 cold, about 8.8 h.', 'Reset scram with GT stopped.', 'Withdraw rods, period about 100 s.', 'Reach criticality and start SFC (about 40–50 min).', 'Switch to auto and heat to 850 °C outlet.', 'Sync once net output ≥0, inventory 100%, about 274 MWe.'],
        protections: [['Neutron Power', '105% rod block / > 110% scram', 'Insert rods'], ['Period (< 10%)', '< 33 s rod block / < 10 s scram', 'Stop withdrawal'], ['Core Outlet', '> 870 °C rod block / > 900 °C scram', 'Check setback'], ['Fuel Max', '> 1,400 °C scram', 'Reduce power'], ['He Flow', '< 30% scram', 'Check GT / SFC'], ['Speed', '> 3,780 rpm alarm / > 3,960 rpm GT trip', 'Check bypass valve']],
        emergency: ['Manual trip: cover → trip. 30 rod pairs drop in about 8 s, GT trips, bypass opens fully. Use RSS if not shut down.', 'Start SCS if helium pressure falls.', 'Load rejection gives a setback, not a scram.'],
        tips: ['The He low-pressure setpoint follows inventory and speed.', 'Cooling the core adds reactivity; approach criticality slowly from hot standby.']
      }
    }

  ];
  LIST.sort(function (a, b) { return a.unitNo - b.unitNo; });   // 号機の番号順 (一覧・タブ・矢印キー)

  var COMMON = {
    ja: {
      title: '全号機 共通操作（上部シミュレータ帯・キーボード）',
      items: [
        ['模擬速度（停止 / ×1 / ×5 / ×20）', '上の帯の「設定」で開くウィンドウで進行速度を切替できます。プラント切替・水力「初期状態」でも選択中の速度が引き継がれます。'],
        ['主操作盤 / 系統図タブ', 'タブ切替や初期条件変更は URL に同期され、再読込しても状態を保ちます。'],
        ['ブザー止 / 確認', '「ブザー止」は消音のみ（未確認点滅を維持）、「確認」で警報の点滅を止めます。'],
        ['スマホ・狭幅表示', '画面幅 860px 以下では縦積み拡大モードになり、右上の「全体盤面 / 拡大表示」で 1 タップ切替できます。']
      ]
    },
    en: {
      title: 'Common Simulator Controls (Top Bar & Keyboard)',
      items: [
        ['SIM RATE (PAUSE / ×1 / ×5 / ×20)', 'Set in the Settings window (top bar); preserved across plant switches and Hydro reset.'],
        ['MAIN CONTROL / DIAGRAM Tabs', 'Active tab, IC, and rate sync to the URL so reloading keeps your current view.'],
        ['Recorder DATA Button', 'Units 2–6 provide a DATA popover table next to the recorder header (press Escape to close).'],
        ['BUZZER STOP vs ACK', 'BUZZER STOP silences audio only (blinking remains); ACK acknowledges and stops blinking.'],
        ['Mobile / Narrow View', 'Below 860 px width, panels stack at readable size with a 1-tap FULL BOARD / FOCUS VIEW toggle.']
      ]
    }
  };

  var UI = {
    ja: {
      manualTitle: '運転マニュアル',
      fleetBadge: function () { return '全' + LIST.length + '機'; },
      unitPrefix: function (n) { return n + '号機'; },
      secOverview: '1. 概要・定格仕様',
      secIcs: '2. 初期条件（IC）一覧',
      secControls: '3. 主要操作パネルの見方',
      secStartup: '4. 冷態停止／待機からの立ち上げ手順',
      secProt: '5. 警報・自動トリップ設定値',
      secEmerg: '6. 緊急時対応・復帰手順',
      secTips: '7. 運転のポイント・コツ',
      thItem: '項目', thSpec: '仕様', thIc: 'IC', thCond: '運転状態', thDetail: '内容',
      thCtrl: '操作項目', thDesc: '役割・操作方法',
      thAlarm: '警報 / 保護', thThresh: '作動基準', thAction: '挙動・対処',
      doc_overview: '概要', doc_manual: '運転マニュアル', doc_quickstart: 'クイックスタート', doc_emergency: '緊急時対応手順書',
      proc_emergency: '非常時運転手順書', proc_alarm: '警報処置手順書', proc_quickstart: '起動・停止手順書', proc_manual: '運転技術規程', proc_guide: '操作説明',
      btnPdf: '運転技術規程 PDF（全12頁・図解版）',
      pdfTitle: '図版・断面図・実波形入りの完全版 PDF（全12頁）を新しいタブで開く',
      btnQs: 'クイックスタート PDF（2頁）',
      qsTitle: '冷態からの起動手順を2頁にまとめた PDF を新しいタブで開く',
      btnEop: '緊急時対応手順書 PDF（4頁）',
      eopTitle: '警報・トリップ時の対応手順 PDF（4頁）を新しいタブで開く',
      btnLaunch: 'この号機を起動',
      btnClose: 'マニュアルを閉じる',
      modalHint: '号機切替（全' + LIST.length + '機）'
    },
    en: {
      manualTitle: 'OPERATIONS MANUAL',
      fleetBadge: function () { return LIST.length + ' UNITS'; },
      unitPrefix: function (n) { return 'Unit ' + n; },
      secOverview: '1. Overview & Rated Specs',
      secIcs: '2. Initial Conditions (IC)',
      secControls: '3. Main Panel Controls',
      secStartup: '4. Cold-Start / Startup Procedure',
      secProt: '5. Alarms & Automatic Trip Setpoints',
      secEmerg: '6. Emergency Response & Reset',
      secTips: '7. Operating Tips',
      thItem: 'Parameter', thSpec: 'Specification', thIc: 'IC', thCond: 'State', thDetail: 'Description',
      thCtrl: 'Control', thDesc: 'Function & Usage',
      thAlarm: 'Alarm / Protection', thThresh: 'Threshold', thAction: 'Action / Response',
      doc_overview: 'Overview', doc_manual: 'Operating Manual', doc_quickstart: 'Quick Start', doc_emergency: 'Emergency Procedures',
      proc_emergency: 'Emergency Procedures', proc_alarm: 'Alarm Response', proc_quickstart: 'Startup / Shutdown', proc_manual: 'Operating Standards', proc_guide: 'Simulator Guide',
      btnPdf: 'FULL PDF MANUAL (12p Illustrated)',
      pdfTitle: 'Open full 12-page illustrated PDF technical regulation in a new tab',
      btnQs: 'QUICK START PDF (2p)',
      qsTitle: 'Open the 2-page cold-start quick start PDF in a new tab',
      btnEop: 'EMERGENCY PROCEDURES PDF (4p)',
      eopTitle: 'Open the 4-page emergency response PDF in a new tab',
      btnLaunch: 'LAUNCH THIS UNIT',
      btnClose: 'Close manual',
      modalHint: 'Select Unit (' + LIST.length + ' Units)'
    }
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function curLang(lang) {
    if (lang === 'en' || lang === 'ja') return lang;
    var dl = (document.documentElement.lang || '').toLowerCase();
    return dl.indexOf('ja') === 0 ? 'ja' : 'en';
  }

  function findUnit(id) {
    for (var i = 0; i < LIST.length; i++) if (LIST[i].id === id) return LIST[i];
    return LIST[0];
  }

  function unitLabel(u, lang) {
    var l = curLang(lang);
    return l === 'en' ? ('Unit ' + u.unitNo + ' ' + u.shortEn) : (u.unitNo + '号機 ' + u.shortJa);
  }

  function totalLabel(lang) {
    var l = curLang(lang);
    return l === 'en' ? (LIST.length + ' UNITS') : ('全' + LIST.length + '機');
  }

  function renderUnitHTML(plantId, lang, opts) {
    opts = opts || {};
    var l = curLang(lang);
    var t = UI[l];
    var u = findUnit(plantId);
    var d = u[l];
    var c = COMMON[l];
    var title = unitLabel(u, l);
    var sub = l === 'en' ? u.subEn : u.subJa;
    var cat = l === 'en' ? u.catEn : u.catJa;

    // 運転マニュアル・クイックスタート・緊急時対応手順書を画面内で表示 (docs/html/*.html)
    var pdfKey = u.pdf ? /manual-([a-z0-9]+)\.pdf$/.exec(u.pdf) : null;
    var docSel = opts.doc || 'overview';
    var pdfBtn = pdfKey
      ? docKinds(pdfKey[1]).map(function (k) {
          var on = k === docSel;
          return '<button type="button" class="man-docbtn' + (on ? ' on' : '') + '" aria-pressed="' + (on ? 'true' : 'false') + '" data-man-doc="' + k + '" data-man-key="' + esc(pdfKey[1]) + '">' + esc(t[(PROC_KEYS[pdfKey[1]] && t['proc_' + k]) ? 'proc_' + k : 'doc_' + k]) + '</button>';
        }).join('')
      : '';
    var launchBtn = opts.showLaunch
      ? '<button type="button" class="man-launch" data-man-launch="' + esc(u.id) + '">' + esc(t.btnLaunch) + '</button>'
      : '';
    var actions = (pdfBtn || launchBtn)
      ? '<div class="man-actions">' + pdfBtn + launchBtn + '</div>'
      : '';

    return '' +
      '<article class="man-doc" data-unit="' + esc(u.id) + '">' +
        '<header class="man-head">' +
          '<div class="man-head-l">' +
            '<div class="man-badges">' +
              '<span class="man-unitno">' + esc(t.unitPrefix(u.unitNo)) + '</span>' +
              '<span class="man-code">' + esc(u.code) + '</span>' +
              '<span class="man-cat">' + esc(cat) + '</span>' +
            '</div>' +
            '<h2 class="man-title">' + esc(title) + '</h2>' +
            '<p class="man-sub">' + esc(sub) + '</p>' +
          '</div>' +
          actions +
        '</header>' +
        '<div class="man-body">' + (docSel !== 'overview' && pdfKey ? docFrame(pdfKey[1], docSel) : overviewHTML(d, c, t)) + '</div>' +
      '</article>';
  }

  // 新しい書式の手順書(tools/manual/)がある号機は 5 冊
  var PROC_KEYS = { pwr: true, bwr: true, rbmk: true, vver1200: true, gthtr300: true, candu6: true, bn800: true, steam: true, gtcc: true };
  function docKinds(key) {
    return PROC_KEYS[key] ? ['overview', 'emergency', 'alarm', 'quickstart', 'manual', 'guide'] : ['overview', 'manual', 'quickstart', 'emergency'];
  }

  function docFrame(key, doc) {
    return '<iframe class="man-frame" src="' + esc(BASE_PREFIX + 'docs/html/' + doc + '-' + key + '.html') + '" title="' + esc(doc) + '"></iframe>';
  }

  function overviewHTML(d, c, t) {
    return '' +
        '<section class="man-sec">' +
          '<h3>' + esc(t.secOverview) + '</h3>' +
          '<p class="man-lead">' + esc(d.overview) + '</p>' +
          '<table class="man-tbl"><thead><tr><th>' + esc(t.thItem) + '</th><th>' + esc(t.thSpec) + '</th></tr></thead><tbody>' +
            d.specs.map(function (r) { return '<tr><td class="man-k">' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td></tr>'; }).join('') +
          '</tbody></table>' +
        '</section>' +

        '<section class="man-sec">' +
          '<h3>' + esc(t.secIcs) + '</h3>' +
          '<table class="man-tbl"><thead><tr><th>' + esc(t.thIc) + '</th><th>' + esc(t.thCond) + '</th><th>' + esc(t.thDetail) + '</th></tr></thead><tbody>' +
            d.ics.map(function (r) { return '<tr><td class="man-k">' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td></tr>'; }).join('') +
          '</tbody></table>' +
        '</section>' +

        '<section class="man-sec">' +
          '<h3>' + esc(t.secControls) + '</h3>' +
          '<table class="man-tbl"><thead><tr><th>' + esc(t.thCtrl) + '</th><th>' + esc(t.thDesc) + '</th></tr></thead><tbody>' +
            d.controls.map(function (r) { return '<tr><td class="man-k">' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td></tr>'; }).join('') +
          '</tbody></table>' +
        '</section>' +

        '<section class="man-sec">' +
          '<h3>' + esc(t.secStartup) + '</h3>' +
          '<ol class="man-steps">' +
            d.startup.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') +
          '</ol>' +
        '</section>' +

        '<section class="man-sec">' +
          '<h3>' + esc(t.secProt) + '</h3>' +
          '<table class="man-tbl"><thead><tr><th>' + esc(t.thAlarm) + '</th><th>' + esc(t.thThresh) + '</th><th>' + esc(t.thAction) + '</th></tr></thead><tbody>' +
            d.protections.map(function (r) { return '<tr><td class="man-k">' + esc(r[0]) + '</td><td class="man-mono">' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td></tr>'; }).join('') +
          '</tbody></table>' +
        '</section>' +

        '<section class="man-sec">' +
          '<h3>' + esc(t.secEmerg) + '</h3>' +
          '<ul class="man-list">' +
            d.emergency.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') +
          '</ul>' +
        '</section>' +

        '<section class="man-sec">' +
          '<h3>' + esc(t.secTips) + '</h3>' +
          '<ul class="man-list man-tips">' +
            d.tips.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') +
          '</ul>' +
        '</section>' +

        '<section class="man-sec man-common">' +
          '<h3>' + esc(c.title) + '</h3>' +
          '<table class="man-tbl"><tbody>' +
            c.items.map(function (r) { return '<tr><td class="man-k">' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td></tr>'; }).join('') +
          '</tbody></table>' +
        '</section>';
  }

  // 文書切替（概要／運転マニュアル／クイックスタート／緊急時対応）
  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-man-doc]') : null;
    if (!b) return;
    var art = b.closest('.man-doc');
    if (!art) return;
    var doc = b.getAttribute('data-man-doc');
    var u = findUnit(art.getAttribute('data-unit'));
    var l = curLang();
    var body = art.querySelector('.man-body');
    body.innerHTML = doc === 'overview' ? overviewHTML(u[l], COMMON[l], UI[l]) : docFrame(b.getAttribute('data-man-key'), doc);
    art.querySelectorAll('[data-man-doc]').forEach(function (x) {
      var on = x === b;
      x.classList.toggle('on', on);
      x.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  });

  /* ---------- プラント画面用モーダルビューア ---------- */
  var modalEl = null;
  var modalUnitId = 'rbmk';
  var modalReturnFocus = null;

  function ensureModal() {
    if (modalEl) return modalEl;
    modalEl = document.createElement('div');
    modalEl.id = 'manModal';
    modalEl.className = 'man-overlay';
    modalEl.setAttribute('data-nolang', '');
    modalEl.hidden = true;
    modalEl.innerHTML =
      '<div class="man-dialog" role="dialog" aria-modal="true" aria-labelledby="manDialogTitle" tabindex="-1">' +
        '<div class="man-dlg-bar">' +
          '<span class="man-dlg-ttl" id="manDialogTitle"></span>' +
          '<span class="man-dlg-cnt" id="manDialogCnt"></span>' +
          '<button type="button" class="man-dlg-close" id="manDialogClose">×</button>' +
        '</div>' +
        '<nav class="man-dlg-tabs" id="manDialogTabs" role="tablist"></nav>' +
        '<div class="man-dlg-body" id="manDialogBody" tabindex="0"></div>' +
      '</div>';
    document.body.appendChild(modalEl);

    modalEl.addEventListener('click', function (ev) {
      if (ev.target === modalEl) closeModal(true);
    });
    modalEl.querySelector('#manDialogClose').addEventListener('click', function () {
      closeModal(true);
    });
    document.addEventListener('keydown', function (ev) {
      if (!modalEl || modalEl.hidden) return;
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        closeModal(true);
        return;
      }
      if (ev.key === 'Tab') {
        var dlg = modalEl.querySelector('.man-dialog');
        var f = dlg.querySelectorAll('a[href],button:not(:disabled),[tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (ev.shiftKey) {
          if (document.activeElement === first || !dlg.contains(document.activeElement)) { ev.preventDefault(); last.focus(); }
        } else {
          if (document.activeElement === last || !dlg.contains(document.activeElement)) { ev.preventDefault(); first.focus(); }
        }
      }
    });
    new MutationObserver(function () {
      if (modalEl && !modalEl.hidden) renderModal();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    return modalEl;
  }

  function renderModal() {
    if (!modalEl) return;
    var l = curLang();
    var t = UI[l];
    var ttl = modalEl.querySelector('#manDialogTitle');
    var cnt = modalEl.querySelector('#manDialogCnt');
    var closeBtn = modalEl.querySelector('#manDialogClose');
    var tabs = modalEl.querySelector('#manDialogTabs');
    var body = modalEl.querySelector('#manDialogBody');

    ttl.textContent = t.manualTitle;
    cnt.textContent = totalLabel(l);
    closeBtn.setAttribute('aria-label', t.btnClose);
    tabs.setAttribute('aria-label', t.modalHint);

    tabs.innerHTML = LIST.map(function (u) {
      var on = u.id === modalUnitId;
      return '<button type="button" class="man-tab' + (on ? ' on' : '') + '" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" data-man-unit="' + esc(u.id) + '">' + esc(unitLabel(u, l)) + '</button>';
    }).join('');
    tabs.querySelectorAll('[data-man-unit]').forEach(function (b) {
      b.addEventListener('click', function () {
        modalUnitId = b.dataset.manUnit;
        renderModal();
        body.scrollTop = 0;
        var activeTab = tabs.querySelector('[data-man-unit="' + modalUnitId + '"]');
        if (activeTab) activeTab.focus();
      });
    });
    body.innerHTML = renderUnitHTML(modalUnitId, l, { showLaunch: false });
  }

  function openModal(plantId, triggerEl) {
    ensureModal();
    modalUnitId = findUnit(plantId).id;
    modalReturnFocus = triggerEl || document.activeElement;
    renderModal();
    modalEl.hidden = false;
    var body = modalEl.querySelector('#manDialogBody');
    if (body) body.scrollTop = 0;
    var closeBtn = modalEl.querySelector('#manDialogClose');
    if (closeBtn) closeBtn.focus();
  }

  function closeModal(restoreFocus) {
    if (!modalEl || modalEl.hidden) return;
    modalEl.hidden = true;
    if (restoreFocus && modalReturnFocus && typeof modalReturnFocus.focus === 'function') {
      modalReturnFocus.focus();
    }
    modalReturnFocus = null;
  }

  window.PPSManuals = {
    LIST: LIST,
    findUnit: findUnit,
    unitLabel: unitLabel,
    totalLabel: totalLabel,
    renderUnitHTML: renderUnitHTML,
    openModal: openModal,
    closeModal: closeModal
  };
})();
