#!/usr/bin/env python3
"""Security hardening & CSP regression test suite for web/pc-firebase (あそび箱59).

Verifies:
1. Strict CSP (no 'unsafe-inline'/'unsafe-eval' in script-src) with 0 CSP violations
   and 0 page errors across index.html, diag.html, menu, settings, and representative games.
2. HTML-injection / XSS resistance in Reversi (games1.js), Shogi (basic.js),
   Slide Puzzle (slide.js), Minesweeper (mines.js), and remote cursor (app.js / online.js).
3. Wire protocol delimiter sanitization (|, :, ,, ;, ^, ~ in player names).
4. Kick ban enforcement on rejoin.
5. Werewolf (wolf.js) ballot recipient resolution after host transfer (slot != 0)
   and room chat-disabled enforcement.
6. database.rules.json structural security invariants.

Usage:
  python3 -m http.server -d . 8041
  python3 tools/tests/test_security_hardening.py http://127.0.0.1:8041
"""
import json
import os
import shutil
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8041"
ROOT = Path(__file__).resolve().parents[2]
MOCK_NET = (ROOT / "tools" / "tests" / "firebase-memory-net.js").read_text(encoding="utf-8")


def find_browser_executable():
    for path in (os.environ.get("CHROMIUM", ""), "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"):
        if os.path.exists(path):
            return path
    return shutil.which("google-chrome") or shutil.which("chromium")


def setup_mock_net(context):
    context.route(
        "**/web/pc-firebase/js/net.js*",
        lambda route: route.fulfill(
            status=200,
            content_type="application/javascript; charset=utf-8",
            body=MOCK_NET,
        ),
    )


def attach_error_collectors(page):
    csp_errors = []
    page_errors = []
    console_errors = []

    def on_console(msg):
        txt = msg.text
        if "Content Security Policy" in txt or "Content-Security-Policy" in txt:
            csp_errors.append(txt)
        elif msg.type == "error":
            # Ignore expected offline/mock network warnings if any
            if "favicon" not in txt.lower():
                console_errors.append(txt)

    page.on("console", on_console)
    page.on("pageerror", lambda err: page_errors.append(str(err)))
    return csp_errors, page_errors, console_errors


def init_profile(page, name="テスター"):
    payload = {"firstDone": True, "set": {"name": name, "sound": False, "bgm": False, "hover": False, "cutin": False}}
    page.add_init_script(f"localStorage.setItem('asobi30pc', JSON.stringify({json.dumps(payload, ensure_ascii=False)}));")


def test_database_rules_invariants():
    rules_path = ROOT / "web" / "pc-firebase" / "database.rules.json"
    data = json.loads(rules_path.read_text(encoding="utf-8"))
    rules = data["rules"]
    assert rules[".read"] is False, "root .read must be false"
    assert rules[".write"] is False, "root .write must be false"
    assert rules["rooms"][".read"] is False, "/rooms root .read must be false"
    assert rules["rooms"][".write"] is False, "/rooms root .write must be false"
    assert rules["publicRooms"][".read"] == "auth != null", "/publicRooms must require auth"
    assert rules["publicRooms"][".write"] is False, "/publicRooms root .write must be false"
    room = rules["rooms"]["$roomId"]
    assert "auth != null" in room[".read"]
    assert "hostUid" in room["state"][".write"]
    assert "hostUid" in room["settings"][".write"]
    assert "hostUid" in room["kicked"]["$uid"][".write"]
    assert "hostUid" in room["banned"]["$uid"][".write"]
    assert "auth.uid" not in room["banned"]["$uid"][".write"].replace("=== auth.uid", ""), "banned/$uid must be host-only"
    assert "banned" in room["players"]["$uid"][".write"]
    assert "locked" in room["players"]["$uid"][".write"]
    assert "newData.child('uid').val() === auth.uid" in room["actions"]["$aid"][".write"]
    assert "data.parent().parent().child('players').child(auth.uid).exists()" in room["actions"]["$aid"][".write"]
    print("PASS: database.rules.json structural invariants")


def test_csp_and_games(browser):
    ctx = browser.new_context(viewport={"width": 1280, "height": 800}, service_workers="block")
    setup_mock_net(ctx)
    page = ctx.new_page()
    init_profile(page, "テスター")
    csp_errs, page_errs, console_errs = attach_error_collectors(page)

    # 1. Verify diag.html under strict CSP
    page.goto(f"{BASE}/web/pc-firebase/diag.html", wait_until="load")
    page.wait_for_timeout(300)
    diag_csp = page.eval_on_selector('meta[http-equiv="Content-Security-Policy"]', "el => el.content")
    assert "script-src 'self'" in diag_csp and "'unsafe-inline'" not in diag_csp.split("script-src")[1].split(";")[0]

    # 2. Load main app index.html under strict CSP
    page.goto(f"{BASE}/web/pc-firebase/index.html", wait_until="load")
    page.wait_for_function("() => typeof mainCore !== 'undefined' && typeof gInfo === 'function' && !!gInfo('reversi')", timeout=15000)
    page.wait_for_timeout(500)

    main_csp = page.eval_on_selector('meta[http-equiv="Content-Security-Policy"]', "el => el.content")
    script_src = main_csp.split("script-src")[1].split(";")[0]
    assert "'unsafe-inline'" not in script_src, f"unsafe-inline in script-src: {script_src}"
    assert "'unsafe-eval'" not in script_src, f"unsafe-eval in script-src: {script_src}"

    # Verify externalized nine-core-loader.mjs loaded window.__nineCore
    nine_loaded = page.evaluate("() => !!(window.__nineCore && window.__nineCore.blokus && window.__nineCore.battleship)")
    assert nine_loaded, "window.__nineCore did not load under CSP"

    # 3. Verify games render cleanly without CSP or page errors
    # Core board games including newly updated Connect 4, Mancala, Quarto 3D (Three.js), Battleship
    for gid in ("reversi", "shogi", "connect4", "mancala", "quarto", "battleship"):
        page.evaluate(f"() => {{ S.setup = {{ id: '{gid}', online: false }}; startGame(); }}")
        page.wait_for_selector("#boardwrap", timeout=10000)
        if gid == "connect4":
            page.wait_for_selector("#boardwrap .c4", timeout=5000)
            page.wait_for_timeout(300)
        elif gid == "mancala":
            page.wait_for_selector("#boardwrap canvas, #boardwrap svg", timeout=5000)
            page.wait_for_timeout(400)
        elif gid == "quarto":
            # 立体の盤(t3-ui.js から table3d.mjs + three.module.js を読む)が、厳しい CSP の下でも動くこと
            page.wait_for_timeout(900)
            quarto_ok = page.evaluate("() => !!document.querySelector('#boardwrap .t3view, #boardwrap svg')")
            assert quarto_ok, "Quarto board did not render under strict CSP"
        else:
            page.wait_for_timeout(250)

    # Extra games (Slide, Minesweeper + Worker, Bozu, Munage, Wolf + WebCrypto, Bunyo/Pakuris + Blob Worker)
    page.evaluate("() => { slideGame.setup(false); }")
    page.wait_for_timeout(150)
    page.evaluate("() => { slideGame.start(); }")
    page.wait_for_selector(".slide-board", timeout=5000)
    page.wait_for_timeout(200)
    page.evaluate("() => { slideGame.stop(); }")

    page.evaluate("() => { minesGame.setup(false); }")
    page.wait_for_timeout(150)
    page.evaluate("() => { minesGame.start(); }")
    page.wait_for_selector(".mine-board", timeout=5000)
    page.wait_for_timeout(300)
    page.evaluate("() => { minesGame.stop(); }")

    page.evaluate("() => { poetCards.setup('bozu', false); }")
    page.wait_for_timeout(150)
    page.evaluate("() => { boardMatch.start('bozu', false, {cpu: 1}); }")
    page.wait_for_selector("#poetTable", timeout=5000)
    page.wait_for_timeout(200)
    page.evaluate("() => { boardMatch.reset(); }")

    page.evaluate("() => { munageGame.setup('munage', false); }")
    page.wait_for_timeout(150)
    page.evaluate("() => { munageGame.start(false); }")
    page.wait_for_selector("#mnTable", timeout=5000)
    page.wait_for_timeout(200)
    page.evaluate("() => { boardMatch.reset(); }")

    page.evaluate("() => { wolfGame.setup(false); }")
    page.wait_for_timeout(150)
    page.evaluate("() => { wolfGame.start(); }")
    page.wait_for_selector("#wolfLog", timeout=5000)
    page.wait_for_timeout(200)
    page.evaluate("() => { wolfGame.reset(); }")

    page.evaluate("() => { bunyoGame.setup(false); }")
    page.wait_for_timeout(150)
    page.evaluate("() => { bunyoGame.start(); }")
    page.wait_for_selector(".farena", timeout=5000)
    page.wait_for_timeout(250)
    page.evaluate("() => { fallingMatch.leave(); }")

    # 4. Direct unit checks for Minesweeper cellHtml/paint & rcurHtml sanitization
    mine_ok = page.evaluate("""() => {
      const host = document.createElement('div');
      minesGame.paint(host, ['9"><b id="inj">x</b>', 1, 20], {attr:'data-mine', cols:3, fog:false, disabled:false, sound:false});
      const inj = host.querySelector('#inj');
      const firstCode = host.children[0] && host.children[0].getAttribute('data-code');
      return !inj && firstCode === '9';
    }""")
    assert mine_ok, "minesGame.paint failed to coerce malicious code string"

    rcur_ok = page.evaluate("""() => {
      const html = rcurHtml('rc_a"><b id="rcinj">x</b>', '<b>nm</b>', 'red;background:url(x)', true);
      const box = document.createElement('div');
      box.innerHTML = html;
      return !box.querySelector('#rcinj') && !box.querySelector('.tag b') && box.firstElementChild.getAttribute('style') === '--cc:#3F78C4';
    }""")
    assert rcur_ok, "rcurHtml failed to escape id/name or reject invalid color"

    assert not csp_errs, f"CSP violations detected: {csp_errs}"
    assert not page_errs, f"Page errors detected: {page_errs}"
    assert not console_errs, f"Console errors detected: {console_errs}"
    ctx.close()
    print("PASS: Strict CSP & representative games + direct sanitizer checks (0 errors)")


def test_multiplayer_xss_wire_kick_wolf(browser):
    ctx = browser.new_context(viewport={"width": 1280, "height": 800}, service_workers="block")
    setup_mock_net(ctx)
    host = ctx.new_page()
    guest = ctx.new_page()
    # Guest name contains HTML tags + quotes (<=12 chars)
    xss_name = '<b>"X&Y"</b>'
    init_profile(host, "ホスト太郎")
    init_profile(guest, xss_name)
    h_csp, h_perr, h_cerr = attach_error_collectors(host)
    g_csp, g_perr, g_cerr = attach_error_collectors(guest)

    host.goto(f"{BASE}/web/pc-firebase/index.html", wait_until="load")
    guest.goto(f"{BASE}/web/pc-firebase/index.html", wait_until="load")
    host.wait_for_function("() => typeof mainCore !== 'undefined' && typeof gInfo === 'function' && !!gInfo('reversi')", timeout=15000)
    guest.wait_for_function("() => typeof mainCore !== 'undefined' && typeof gInfo === 'function' && !!gInfo('reversi')", timeout=15000)
    host.wait_for_timeout(400)
    guest.wait_for_timeout(400)

    # Host creates room, guest joins
    host.evaluate("() => createFirebaseRoom()")
    host.wait_for_function("() => !!(fbState && fbState.roomId)", timeout=10000)
    room_code = host.evaluate("() => fbState.roomId")
    guest.evaluate(f"() => joinFirebaseRoom({json.dumps(room_code)})")
    host.wait_for_function("() => Object.keys(fbState.players || {}).length === 2", timeout=10000)
    guest.wait_for_function("() => Object.keys(fbState.players || {}).length === 2", timeout=10000)
    host.wait_for_timeout(400)

    # 1. Start Reversi and verify guest's HTML-tag name is escaped in BOARDKIT.pair (games1.js)
    host.evaluate("() => { S.setup = { id: 'reversi', online: true }; startGame(); }")
    host.wait_for_selector("#strip .nm", timeout=10000)
    guest.wait_for_selector("#strip .nm", timeout=10000)
    host.wait_for_timeout(300)

    rev_check = host.evaluate(f"""() => {{
      const nms = [...document.querySelectorAll('#strip .nm')].map(e => e.textContent);
      const injectedB = document.querySelector('#strip .nm b');
      return {{ nms, injected: !!injectedB }};
    }}""")
    assert not rev_check["injected"], f"XSS HTML element injected in Reversi strip: {rev_check}"
    assert xss_name in rev_check["nms"], f"Expected escaped name in Reversi strip: {rev_check}"

    # 2. Switch to Shogi and verify basic.js escapes guest name
    host.evaluate("() => { mainCore.onlineBackToLobby(); scheduleHostSync(); }")
    host.wait_for_timeout(300)
    host.evaluate("() => { S.setup = { id: 'shogi', online: true }; startGame(); }")
    host.wait_for_selector(".stage.t3on, .sboard", timeout=10000)
    host.wait_for_timeout(300)

    shogi_check = host.evaluate("""() => ({
      nms: [...document.querySelectorAll('#strip .nm')].map(e => e.textContent),
      injected: !!document.querySelector('#strip .nm b')
    })""")
    assert not shogi_check["injected"], f"XSS HTML element injected in Shogi strip: {shogi_check}"
    assert xss_name in shogi_check["nms"], f"Expected escaped name in Shogi strip: {shogi_check}"
    print("PASS: Reversi (games1.js) & Shogi (basic.js) multiplayer XSS escaping verified")

    # 3. Slide Puzzle: inject malicious string into guest's slide.moves and verify host coerces to integer
    host.evaluate("() => { mainCore.onlineBackToLobby(); scheduleHostSync(); }")
    host.wait_for_timeout(300)
    host.evaluate("() => { slideGame.setup(true); slideGame.start(); }")
    host.wait_for_selector("#slidePlayers", timeout=5000)
    guest.wait_for_selector("#slidePlayers", timeout=5000)
    host.wait_for_timeout(300)
    guest_uid = guest.evaluate("() => netApi.uid")
    host.evaluate(f"""() => {{
      const ps = JSON.parse(localStorage.getItem('test-players'));
      const g = ps[{json.dumps(guest_uid)}];
      const st = JSON.parse(localStorage.getItem('test-state'));
      g.slide = {{ id: st.slide.id, moves: '<b id="slideinj">99</b>', tiles: [], done: false, elapsedMs: null }};
      localStorage.setItem('test-players', JSON.stringify(ps));
    }}""")
    host.wait_for_timeout(300)
    slide_ok = host.evaluate("""() => ({
      inj: !!document.querySelector('#slideinj'),
      text: document.querySelector('#slidePlayers')?.textContent || ''
    })""")
    assert not slide_ok["inj"] and "0手" in slide_ok["text"], f"Slide XSS check failed: {slide_ok}"
    host.evaluate("() => { slideGame.stop(); }")
    host.wait_for_timeout(200)
    print("PASS: Slide Puzzle (slide.js) guest-controlled moves XSS coercion verified")

    # 4. Wire protocol delimiter injection: change guest name to contain |,:;^~
    delim_name = "A|B,1:C;^~D"
    guest.evaluate(f"""() => {{
      S.set.name = {json.dumps(delim_name)};
      netApi.setPlayerFlags({{ name: {json.dumps(delim_name)} }});
    }}""")
    host.wait_for_timeout(350)
    host.evaluate("() => { scheduleHostSync(); }")
    guest.wait_for_timeout(350)
    wire_ok = guest.evaluate("() => !!(ost && Array.isArray(ost.members) && ost.members.length === 2)")
    assert wire_ok, "Wire protocol delimiter name broke guest ROSTER sync"
    print("PASS: Wire protocol delimiter sanitization verified")

    # 5. Werewolf: transfer host to guest (slot 1), start Wolf with chatEnabled=false, verify ballot & chat block
    host.evaluate("() => netApi.updateRoomSettings({ chatEnabled: false })")
    host.wait_for_timeout(250)
    host.evaluate(f"() => transferHostToPlayer({json.dumps(guest_uid)})")
    guest.wait_for_function("() => netApi && netApi.role === 'host'", timeout=10000)
    host.wait_for_function("() => netApi && netApi.role === 'guest'", timeout=10000)
    guest.wait_for_timeout(300)

    # New host (slot 1) starts Wolf
    guest.evaluate("() => { wolfGame.setup(true); }")
    guest.wait_for_timeout(150)
    guest.evaluate("() => { wolfGame.start(); }")
    guest.wait_for_selector("#wolfLog", timeout=10000)
    host.wait_for_selector("#wolfLog", timeout=10000)
    host.wait_for_timeout(400)

    # Check that hostUid in wolf state is guest_uid (slot 1, NOT slot 0)
    wolf_host_uid = host.evaluate("() => fbState.roomState && fbState.roomState.wolf && fbState.roomState.wolf.hostUid")
    assert wolf_host_uid == guest_uid, f"Expected wolf.hostUid={guest_uid}, got {wolf_host_uid}"

    # Verify chat is blocked when room chatEnabled is false
    chat_before = guest.evaluate("() => (fbState.roomState.wolf.chat || []).length")
    host.evaluate("() => wolfGame.send('chat', { text: 'chat should be blocked' })")
    guest.wait_for_timeout(300)
    chat_after = guest.evaluate("() => (fbState.roomState.wolf.chat || []).length")
    assert chat_after == chat_before, f"Wolf chat was NOT blocked when chatEnabled=false ({chat_before} -> {chat_after})"

    # Advance to vote phase and send encrypted ballot from old host (now guest at slot 0) -> new host (slot 1)
    guest.evaluate("() => wolfGame.act()")
    host.evaluate("() => wolfGame.act()")
    guest.wait_for_function("() => fbState.roomState?.wolf?.phase === 'vote'", timeout=10000)
    host.wait_for_function("() => fbState.roomState?.wolf?.phase === 'vote'", timeout=10000)
    host.wait_for_timeout(250)

    # Guest (slot 0) votes for target; must encrypt to slot 1's key and be accepted by slot 1 host
    target_id = host.evaluate("""() => {
      const st = fbState.roomState.wolf;
      const other = st.players.find(p => p.alive && p.id !== netApi.uid);
      return other ? other.id : null;
    }""")
    assert target_id, "No alive vote target found"
    host_uid = host.evaluate("() => netApi.uid")
    host.evaluate(f"() => {{ wolfGame.chooseTarget({json.dumps(target_id)}); wolfGame.act(); }}")
    guest.wait_for_function(
        f"() => Array.isArray(fbState.roomState?.wolf?.done) && fbState.roomState.wolf.done.includes({json.dumps(host_uid)})",
        timeout=10000,
    )
    print("PASS: Werewolf ballot after host transfer (slot 1 host) & chatEnabled=false enforcement verified")

    # End wolf match
    guest.evaluate("() => { wolfGame.reset(); netApi.writeState({wolf: null}); }")
    host.wait_for_timeout(250)

    # 6. Kick (rejoinable) + BAN (confirm dialog -> OK -> permanent ban)
    # 6a. Kick: current host (guest page) kicks host page -> kicked user CAN rejoin
    guest.evaluate(f"() => kickPlayerFromRoom({json.dumps(host_uid)})")
    host.wait_for_function("() => !fbState.roomId", timeout=10000)
    host.evaluate(f"() => joinFirebaseRoom({json.dumps(room_code)})")
    host.wait_for_function("() => !!(fbState && fbState.roomId)", timeout=10000)
    guest.wait_for_function("() => Object.keys(fbState.players || {}).length === 2", timeout=10000)
    print("PASS: Kick -> rejoin succeeds cleanly")

    # 6b. BAN UI confirmation: open action sheet -> click BAN -> confirm sheet appears with Cancel & OK
    guest.evaluate(f"() => openPlayerActionSheet({json.dumps(host_uid)})")
    guest.wait_for_selector("#pmBan", timeout=5000)
    guest.click("#pmBan")
    guest.wait_for_selector("#pmBanOk", timeout=5000)
    ok_label = guest.locator("#pmBanOk").inner_text().strip()
    assert ok_label == "OK", f"Expected BAN confirm button label 'OK', got {ok_label!r}"
    # Clicking Cancel closes sheet without banning
    guest.click("#sheet [data-sheetback]")
    guest.wait_for_timeout(200)
    assert host.evaluate("() => !!(fbState && fbState.roomId)"), "Player should NOT be banned after cancelling"

    # Open member sheet -> click BAN -> click OK -> player is banned and CANNOT rejoin
    guest.evaluate("() => openMemberSheet()")
    guest.wait_for_selector(f'[data-pm-ban="{host_uid}"]', timeout=5000)
    guest.click(f'[data-pm-ban="{host_uid}"]')
    guest.wait_for_selector("#pmBanOk", timeout=5000)
    guest.click("#pmBanOk")
    host.wait_for_function("() => !fbState.roomId", timeout=10000)

    rejoin_err = host.evaluate(f"""async () => {{
      try {{
        await netApi.joinRoom({json.dumps(room_code)}, {{ name: '再入室テスト', proto: 2 }}, {{}});
        return null;
      }} catch (e) {{
        return e.message || String(e);
      }}
    }}""")
    assert rejoin_err and "BANされている" in rejoin_err, f"Banned user was able to rejoin! err={rejoin_err}"
    print("PASS: BAN confirmation dialog (Cancel / OK) & permanent ban rejoin rejection verified")

    assert not h_csp and not g_csp, f"CSP errors in multiplayer test: host={h_csp}, guest={g_csp}"
    assert not h_perr and not g_perr, f"Page errors in multiplayer test: host={h_perr}, guest={g_perr}"
    assert not h_cerr and not g_cerr, f"Console errors in multiplayer test: host={h_cerr}, guest={g_cerr}"
    ctx.close()


def main():
    test_database_rules_invariants()
    exe = find_browser_executable()
    with sync_playwright() as p:
        launch_args = {"headless": True}
        if exe:
            launch_args["executable_path"] = exe
        browser = p.chromium.launch(**launch_args)
        try:
            test_csp_and_games(browser)
            test_multiplayer_xss_wire_kick_wolf(browser)
        finally:
            browser.close()
    print("ALL SECURITY HARDENING CHECKS PASSED")


if __name__ == "__main__":
    main()
