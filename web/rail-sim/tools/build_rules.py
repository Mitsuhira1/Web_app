"""Firebase の規則を作る。python3 tools/build_rules.py
運転指令は、発電所シミュレータとは別の、鉄道だけの Firebase プロジェクトを使う(2026-12-28 ユーザーが決めた)。規則も railsim の節だけ。
部屋を作る・消す・ホストの引き継ぎ・公開一覧の式は、発電所の規則(../power-sim/database-rules.json。読むだけ)から写す。
鉄道のプロジェクトのコンソールに、database-rules.json の全文を貼る。発電所のプロジェクトには貼らない(発電所の規則が消える)"""
import json, os
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
top = json.load(open(here + '/../power-sim/database-rules.json', encoding='utf-8')); pw = top['rules']['powersim']
old = json.loads(json.dumps(pw).replace("'powersim'", "'railsim'"))   # 部屋を作る・消す・ホストの引き継ぎ・公開一覧の決まりは発電所と同じ式
room = old['rooms']['$roomId']; pub = old['publicRooms']['$roomId']; no = {'.validate': False}
v = lambda s: {'.validate': s}
line = "newData.isString() && newData.val().matches(/^[a-z]{2,12}$/)"; integer = lambda a, b: v("newData.isNumber() && newData.val() >= %d && newData.val() <= %d && newData.val() %% 1 === 0" % (a, b))
host = "auth != null && data.parent().child('hostUid').val() === auth.uid"; host2 = "auth != null && data.parent().parent().child('hostUid').val() === auth.uid"
me = "data.parent().parent().child('players').child(auth.uid)"
pub['line'] = v(line); pub['.validate'] = pub['.validate'].replace("'phase', ", "'phase', 'line', ")
new = {k: room[k] for k in ('.read', '.write', '.validate', 'roomId', 'hostUid', 'createdAt', 'isPublic', 'aliveAt')}
new['set'] = {'.write': host, '.validate': "newData.hasChildren(['line', 'hour', 'fault', 'phase'])", 'line': v(line), 'hour': integer(0, 23), 'fault': integer(0, 2), 'phase': v("newData.val() === 'lobby' || newData.val() === 'playing'"),
    'seed': integer(1, 16777215), 'speed': integer(0, 10), 'no': integer(0, 100000), 'off': v("newData.isString() && newData.val().length <= 80"), '$other': no}
new['run'] = {'.write': host, 't': integer(0, 1000000), 'c': integer(0, 1000000), 'h': v("newData.isString() && newData.val().length <= 24"), '$other': no}
new['cmd'] = {'.write': host, '$c': {'.validate': "$c.matches(/^c[0-9]{6}$/) && newData.hasChildren(['n', 'u', 'c', 'a'])", 'n': integer(0, 1000000), 'u': v("newData.isString() && newData.val().length <= 128"), 'c': v("newData.isString() && newData.val().length <= 16"), 'a': v("newData.isString() && newData.val().length <= 200"), 'i': v("newData.isString() && newData.val().length <= 16"), '$other': no}}
pl = room['players']['$uid']
new['players'] = {'$uid': {'.write': pl['.write'], '.validate': "$uid.matches(/^[A-Za-z0-9_-]{1,128}$/) && newData.hasChildren(['uid', 'name', 'role', 'color', 'joinedAt'])", 'uid': pl['uid'], 'name': v("newData.isString() && newData.val().length >= 1 && newData.val().length <= 16"),
    'role': v("newData.isString() && newData.val().matches(/^(lead|train|route|gear|watch)$/)"), 'color': pl['color'], 'joinedAt': pl['joinedAt'], 'offline': pl['offline'], 'offlineAt': pl['offlineAt'], 'v': v("newData.isString() && newData.val().length <= 32"), '$other': no}}
new['req'] = {'.write': host + ' && !newData.exists()', '$r': {'.write': "auth != null && ((!data.exists() && newData.exists() && %s.exists() && %s.child('role').val() !== 'watch' && newData.child('u').val() === auth.uid) || (data.exists() && !newData.exists() && data.parent().parent().child('hostUid').val() === auth.uid))" % (me, me),
    '.validate': "newData.hasChildren(['u', 'c', 'a', 'i'])", 'u': v("newData.val() === auth.uid"), 'c': new['cmd']['$c']['c'], 'a': new['cmd']['$c']['a'], 'i': new['cmd']['$c']['i'], '$other': no}}
cu = room['cursors']['$uid']
new['cursors'] = {'$uid': {'.write': cu['.write'], '.validate': "newData.hasChildren(['v', 'x', 'y'])", 'v': v("newData.isString() && newData.val().length <= 16"), 'x': cu['x'], 'y': cu['y'], '$other': no}}
# チャットは見学の人も書ける(操作はできない)
new['chat'] = {'$c': {'.write': "auth != null && ((!data.exists() && newData.exists() && %s.exists() && newData.child('u').val() === auth.uid) || (data.exists() && !newData.exists() && data.parent().parent().child('hostUid').val() === auth.uid))" % me,
    '.validate': "newData.hasChildren(['u', 'n', 's', 'at'])", 'u': v("newData.val() === auth.uid"), 'n': new['players']['$uid']['name'], 's': v("newData.isString() && newData.val().length >= 1 && newData.val().length <= 100"), 'at': v("newData.isNumber() && newData.val() <= now + 60000"), '$other': no}}
new['memo'] = {'.write': "auth != null && data.parent().child('players').child(auth.uid).exists() && data.parent().child('players').child(auth.uid).child('role').val() !== 'watch'", '.validate': "newData.hasChildren(['s', 'n', 'at'])", 's': v("newData.isString() && newData.val().length <= 1000"), 'n': new['players']['$uid']['name'], 'at': v("newData.isNumber()"), '$other': no}
new['$other'] = no
top = {'rules': {'.read': False, '.write': False}}; top['rules']['railsim'] = {'publicRooms': {'.read': old['publicRooms']['.read'], '.write': False, '$roomId': pub}, 'rooms': {'.read': False, '.write': False, '$roomId': new}}
open(here + '/database-rules.json', 'w', encoding='utf-8').write(json.dumps(top, ensure_ascii=False, indent=2) + '\n'); print('OK')
