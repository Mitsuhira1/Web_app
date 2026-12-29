/* 人生すごろくの中身(2026-12-28 に最初から作り直した): マス・職業・家・思い出カード・おたすけカード。お金の単位は万円。
 * 規則(life.mjs)と画面(js/boards/life*.mjs・t3-life.mjs)の両方が、ここだけを読む。文は「画面のカードに出る文」。 */
export const START_MONEY = 500, LOAN = 500, INTEREST = 50, RAISE = 100, SPOUSE_PAY = 100, KID_END = 300, KID_GIFT = 30, HAND_MAX = 5, PRIZE = [1000, 700, 500, 300, 200, 100];

// ---- 職業。pool 0 = すぐ働く道 / 1 = 大学の道。perk: 特技
export const JOBS = [
  { id: 'baker', name: 'パン職人', pool: 0, pay: 380, perk: { k: 'num', nums: [1, 2], n: 100 }, text: 'だれかが 1 か 2 を出すたびに 100万円' },
  { id: 'carpenter', name: '大工', pool: 0, pay: 370, perk: { k: 'house', n: 250 }, text: 'だれかが家を買うたびに 250万円' },
  { id: 'fisher', name: '漁師', pool: 0, pay: 0, perk: { k: 'catch', n: 85 }, text: '大きい数を出した時ほど、給料が多い' },
  { id: 'singer', name: '歌手', pool: 0, pay: 320, perk: { k: 'num', nums: [10], n: 250 }, text: 'だれかが 10 を出すたびに 250万円' },
  { id: 'barber', name: '美容師', pool: 0, pay: 360, perk: { k: 'party', n: 200 }, text: 'だれかの結婚・赤ちゃんのたびに 200万円' },
  { id: 'driver', name: '電車の運転士', pool: 0, pay: 420, perk: { k: 'num', nums: [5], n: 150 }, text: 'だれかが 5 を出すたびに 150万円' },
  { id: 'farmer', name: '農家', pool: 0, pay: 390, perk: { k: 'num', nums: [3, 4], n: 90 }, text: 'だれかが 3 か 4 を出すたびに 90万円' },
  { id: 'doctor', name: '医者', pool: 1, pay: 550, perk: { k: 'doctor' }, text: 'だれかが体のことではらうお金を、もらえる' },
  { id: 'lawyer', name: '弁護士', pool: 1, pay: 590, perk: { k: 'half' }, text: '「はらう」マスのお金が半分になる' },
  { id: 'teacher', name: '学校の先生', pool: 1, pay: 450, perk: { k: 'birth', n: 200 }, text: 'だれかに子どもが生まれるたびに 200万円' },
  { id: 'scientist', name: '科学者', pool: 1, pay: 430, perk: { k: 'num', nums: [7], n: 200 }, text: 'だれかが 7 を出すたびに 200万円' },
  { id: 'coder', name: 'プログラマー', pool: 1, pay: 450, perk: { k: 'num', nums: [8, 9], n: 80 }, text: 'だれかが 8 か 9 を出すたびに 80万円' },
  { id: 'architect', name: '建築家', pool: 1, pay: 480, perk: { k: 'disc' }, text: '家を 2 割引きで買える' },
  { id: 'astro', name: '宇宙飛行士', pool: 1, pay: 550, perk: { k: 'raise' }, text: '昇給が 2 倍(1 回で 200万円)' },
];

// ---- 家(早い者勝ち)。最後にルーレットを回し、1〜3 は買った値段のまま、4〜7 は 1.3 倍、8〜10 は 1.8 倍で売れる
export const HOUSES = [
  { name: '小さな山小屋', price: 400 }, { name: '線路ぎわの長屋', price: 700 }, { name: '庭のある平屋', price: 1000 }, { name: 'かやぶきの古民家', price: 1300 },
  { name: 'れんがの二階建て', price: 1700 }, { name: '海の見える白い家', price: 2100 }, { name: '丘の上の洋館', price: 2600 },
];
export const houseRate = (n) => (n <= 3 ? 1 : n <= 7 ? 1.3 : 1.8);

// ---- 思い出カード。値打ちは、最後にめくるまで分からない
export const MEMORIES = [
  ['夜行バスで見た朝焼け', 300], ['雨の日の相合いがさ', 200], ['三日で終わった日記', 100], ['文化祭のギター', 300], ['満員の花火大会', 400], ['山頂のおにぎり', 500],
  ['迷子になった遊園地', 200], ['捨てねこを拾った夜', 600], ['海まで歩いた夏休み', 400], ['出せなかった手紙', 100], ['逆転のホームラン', 800], ['オーロラの下の乾杯', 1000],
  ['祖母の卵焼き', 700], ['始発を待った駅', 300], ['虹が二本出た日', 500], ['自分で見つけた星', 900], ['町じゅうの停電', 200], ['雪の日のラーメン', 400],
  ['知らない人の拍手', 600], ['約束の宝箱', 800], ['世界一長いすべり台', 300], ['負けて泣いた決勝戦', 500], ['十年ぶりの再会', 700], ['桜の下の昼寝', 400],
];

// ---- おたすけカード(回す前に 1 枚使える。お守りだけは自動)
export const CARDS = [
  { id: 'pick', name: '好きな数', text: '1〜10 の好きな数だけ進む' }, { id: 'bonus', name: 'ボーナス', text: '次の給料日にもらう給料が 2 倍' },
  { id: 'guard', name: 'お守り', text: '100万円以上はらうマスで、自動で身代わりになる' }, { id: 'again', name: 'もう1回', text: 'この番の後に、もう 1 回自分の番' },
  { id: 'beg', name: 'おねだり', text: 'いちばんお金を持っている人から 300万円もらう' },
];
const DECK = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4];
export const drawCard = (r) => DECK[Math.floor(r * DECK.length)];

// ---- マス。type: 出来事の種類、label: 盤に刷る字、icon: 絵、text: カードの文、n: 金額。stop = 必ず止まる、pass = 通るだけでも起きる
const T = [];
const seg = (name, list) => list.map((q, i) => { const id = T.length; T.push({ id, road: name, k: i, ...q, next: [id + 1] }); return id; });
const PAY = { type: 'payday', label: '給料日', icon: 'pay', pass: 1, text: '給料日。通り過ぎるだけでも給料が入る。' };
const BABY = { type: 'child', n: 1, label: '赤ちゃん', icon: 'baby', text: '元気な赤ちゃんを家族にむかえた。全員から 30万円ずつお祝いをもらう。' };
const S0 = seg('start', [{ type: 'start', label: 'スタート', icon: 'home', text: 'ふるさとの駅。ここから人生が始まる。' }]);
const A = seg('work', [ // すぐ働く道
  { type: 'job', pool: 0, stop: 1, label: '就職', icon: 'job', text: '3 つの職業から 1 つ選ぶ。' },
  { type: 'cash', n: -60, label: '-60', icon: 'fridge', title: 'ひとり暮らし', text: '初めてのひとり暮らし。冷蔵庫と洗たく機を買いそろえた。' },
  { type: 'mem', n: 1, cash: -30, label: '思い出', icon: 'dinner', title: '親にごちそう', text: '初めての給料で、親にごちそうした。' },
  { type: 'cash', n: 80, label: '+80', icon: 'medal', title: '皆勤賞', text: '一年間、一日も休まなかった。会社から手当が出た。' },
  { type: 'card', n: 1, label: 'カード', icon: 'friends', title: '先輩のコツ', text: '先輩が、仕事のコツをこっそり教えてくれた。' },
]);
const B = seg('college', [ // 大学の道
  { type: 'cash', n: -300, pass: 1, label: '-300', icon: 'school', title: '大学の学費', text: '大学に入学した。通り過ぎる時も、四年分の学費をはらう。' },
  { type: 'card', n: 1, label: 'カード', icon: 'friends', title: '一生の友だち', text: 'サークルで、一生の友だちができた。' },
  { type: 'spin', mul: 20, label: '×20', icon: 'beer', title: 'アルバイト', text: '夜の居酒屋で働いた。ルーレットの数×20万円もらう。' },
  { type: 'cash', n: -80, label: '-80', icon: 'license', title: '自動車学校', text: '仮免許に二回落ちた。追加の講習代をはらう。' },
  { type: 'back', n: 2, label: '2つ戻る', icon: 'alarm', title: '寝ぼう', text: '大事な試験の朝に寝ぼうした。2 マス戻る。' },
  { type: 'cash', n: 120, label: '+120', icon: 'stall', title: '学園祭', text: '焼きそばの屋台に、大行列ができた。' },
  { type: 'mem', n: 1, cash: -40, label: '思い出', icon: 'bus', title: '貧乏旅行', text: '夜行バスに乗って、朝の海を見に行った。' },
  { type: 'job', pool: 1, stop: 1, label: '就職', icon: 'job', text: '3 つの職業から 1 つ選ぶ。' },
  { type: 'cash', n: -50, label: '-50', icon: 'suit', title: 'スーツ', text: '初出勤のために、いいスーツを仕立てた。' },
]);
const M = seg('town', [ // 駅前の町
  PAY,
  { type: 'lottery', label: '宝くじ', icon: 'ticket', title: '宝くじ', text: 'ルーレットで 10 が出たら 1 等 2,000万円。7〜9 は 200万円、1〜6 ははずれ。' },
  { type: 'cash', n: -40, label: '-40', icon: 'phone', title: '水没', text: '歩きながら見ていたら、電話を池に落とした。' },
  { type: 'cash', n: 150, label: '+150', icon: 'magazine', title: '雑誌の取材', text: '「町のすごい人」として、雑誌の表紙になった。' },
  { type: 'card', n: 1, label: 'カード', icon: 'omikuji', title: '大吉', text: 'おみくじで大吉を引いた。' },
  { type: 'cash', n: -90, label: '-90', icon: 'envelope', title: 'ご祝儀', text: '友だちの結婚式が三か月続いた。ご祝儀をはらう。' },
  { type: 'wedding', stop: 1, label: '結婚', icon: 'ring', title: '人生の岐路', text: 'だれかと暮らすか、気ままに生きるか。' },
]);
const R = seg('coast', [ // 海べの町
  { type: 'mem', n: 1, cash: -100, label: '思い出', icon: 'ship', title: '船の旅', text: '船で南の島へ。甲板で朝日を見た。' },
  BABY, PAY,
  { type: 'cash', n: -100, label: '-100', icon: 'aircon', title: '猛暑', text: '真夏の夜に、エアコンがこわれた。' },
  { type: 'raise', label: '昇給', icon: 'up', title: '昇給', text: '大きな仕事をまとめた。給料が上がる。' },
  { type: 'child', n: 2, label: 'ふたご', icon: 'twins', title: 'ふたご', text: 'ふたごを家族にむかえた。全員から 60万円ずつお祝いをもらう。' },
  { type: 'house', stop: 1, label: 'わが家', icon: 'house', title: '家を買う', text: '気に入った家を 1 軒買える。家は早い者勝ち。' },
  { type: 'gift', n: 50, label: '+50', icon: 'cake', title: '誕生日', text: '誕生日の会を開いた。全員から 50万円ずつもらう。' },
  PAY,
  { type: 'fork', stop: 1, label: '分かれ道', icon: 'sign', title: '分かれ道', text: 'どちらの道へ進む?' },
]);
const O = seg('sea', [ // 海の道(大きく動く)
  { type: 'cash', n: 800, label: '+800', icon: 'chest', title: '沈没船', text: '沖の沈没船から、金貨の箱を引き上げた。' },
  { type: 'cash', n: -500, label: '-500', icon: 'storm', title: '台風', text: '大きな台風で、自まんの船が流された。' },
  PAY,
  { type: 'bet', opts: [0, 500, 1000], label: 'かける', icon: 'dice', title: 'カジノ船', text: 'かけるお金を決めてルーレットを回す。6 以上なら同じ額がもうかり、5 以下なら全部なくなる。' },
  { type: 'mem', n: 1, label: '思い出', icon: 'dolphin', title: 'イルカ', text: 'イルカの群れと、となり合って泳いだ。' },
  { type: 'spin', mul: 100, label: '×100', icon: 'fish', title: '大漁', text: 'マグロの大群に当たった。ルーレットの数×100万円もらう。' },
  { type: 'cash', n: -600, label: '-600', icon: 'island', title: 'まぼろしの島', text: '「必ずもうかる島」を買ったら、満潮で消えた。' },
  BABY,
  { type: 'startup', cost: 1000, mul: 260, label: '起業', icon: 'company', title: '会社をつくる', text: '1,000万円はらって会社をつくると、ルーレットの数×260万円もらえる。' },
  PAY,
  { type: 'duel', n: 500, label: '勝負', icon: 'duel', title: '腕ずもう大会', text: '相手を 1 人選んで勝負。ルーレットの数が大きい方が 500万円もらう。' },
]);
const I = seg('field', [ // 里の道(こつこつ)
  { type: 'cash', n: 150, label: '+150', icon: 'veg', title: '直売所', text: '曲がったきゅうりが、飛ぶように売れた。' },
  BABY, PAY,
  { type: 'mem', n: 1, label: '思い出', icon: 'onsen', title: '露天風呂', text: '湯につかって、満天の星を見上げた。' },
  { type: 'cash', n: 250, label: '+250', icon: 'plate', title: '蔵の皿', text: '蔵にあった皿が、名のある焼き物だった。' },
  { type: 'kids', n: 120, label: '子+120', icon: 'bug', title: '自由研究', text: '虫の研究が全国で入賞した。子ども 1 人につき 120万円もらう。' },
  PAY,
  { type: 'card', n: 1, cash: -50, label: 'カード', icon: 'lantern', title: '夏祭り', text: '祭りに寄付をしたら、神主さんにお礼をもらった。' },
  { type: 'cash', n: -80, label: '-80', icon: 'deer', title: 'シカ', text: '育てた野菜を、シカに全部食べられた。' },
]);
const L = seg('hill', [ // 働きざかり
  { type: 'jobchange', label: '転職', icon: 'briefcase', title: '転職', text: '新しい仕事に移ってもいい。昇給した分は、そのまま持っていける。' },
  { type: 'kids', n: -100, label: '子-100', icon: 'satchel', title: '入学', text: '制服とかばんをそろえた。子ども 1 人につき 100万円はらう。' },
  { type: 'duel', n: 300, label: '勝負', icon: 'shogi', title: '町内将棋大会', text: '相手を 1 人選んで勝負。ルーレットの数が大きい方が 300万円もらう。' },
  PAY,
  { type: 'cash', n: -250, body: 1, label: '-250', icon: 'back', title: 'ぎっくり腰', text: '落とした小銭を拾おうとして、腰をやった。治療代をはらう。' },
  { type: 'house', stop: 1, label: '住みかえ', icon: 'house', title: '家を買う・住みかえる', text: '家を買える。家のある人は、買った値段で売って住みかえられる。' },
  { type: 'raise', label: '昇給', icon: 'up', title: '昇給', text: '長年の働きが認められた。給料が上がる。' },
]);
const F = seg('sunset', [ // 夕日の丘
  PAY,
  { type: 'mem', n: 2, label: '思い出', icon: 'grand', title: '孫と散歩', text: '近所の子どもたちに「先生」と呼ばれるようになった。思い出カードを 2 枚もらう。' },
  { type: 'cash', n: 700, label: '+700', icon: 'book', title: '自伝', text: '自分の人生を書いた本が、まさかの大当たり。' },
  { type: 'stock', opts: [0, 500, 1000], label: '株', icon: 'chart', title: '株', text: '買う額を決めてルーレットを回す。1〜3 は紙くず、4〜6 はそのまま、7〜10 は 2.5 倍になる。' },
  { type: 'cash', n: -400, body: 1, label: '-400', icon: 'tooth', title: '歯医者', text: '奥歯が三本ぬけた。いい入れ歯をつくる。' },
  PAY,
  { type: 'mem', n: 1, cash: -50, label: '思い出', icon: 'glass', title: '同窓会', text: '五十年ぶりの同窓会。だれがだれか分からない。' },
  { type: 'goal', stop: 1, label: 'ゴール', icon: 'flag', title: 'ゴール', text: '夕日の灯台に着いた。早く着いた人ほど、お祝い金が多い。' },
]);
const last = (a) => a[a.length - 1];
T[S0[0]].next = [A[0], B[0]]; T[last(A)].next = [M[0]]; T[last(B)].next = [M[0]]; T[last(R)].next = [O[0], I[0]]; T[last(O)].next = [L[0]]; T[last(I)].next = [L[0]]; T[last(F)].next = [];
export const TILES = T, START = S0[0], GOAL = last(F), FORK = last(R);
export const ROADS = { [START]: [{ name: 'すぐ働く道', text: 'すぐに職業が決まる。給料はやや少なめ' }, { name: '大学の道', text: '学費 300万円。遠回りだが、給料の高い職業に就ける' }], [FORK]: [{ name: '海の道', text: '大金をつかむか、なくすか。11 マス' }, { name: '里の道', text: '大きな損がない、おだやかな道。9 マス' }] };
/** 今いるマスの次。roads = その人が選んだ道 */
export const nextOf = (id, p) => { const n = T[id].next; if (!n.length) return -1; return n.length === 1 ? n[0] : n[id === START ? Math.max(0, p.road1) : Math.max(0, p.road2)]; };
export const man = (n) => { const a = Math.abs(n), s = a >= 10000 ? `${Math.floor(a / 10000)}億${a % 10000 ? (a % 10000).toLocaleString('en-US') + '万' : ''}` : `${a.toLocaleString('en-US')}万`; return (n < 0 ? '-' : '') + s + '円'; };
