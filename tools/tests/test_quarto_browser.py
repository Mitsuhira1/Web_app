"""Play the Firebase Quarto UI in Chromium, replacing only its network transport.

Serve web/ locally, then run this file with QUARTO_URL set to the pc-firebase URL.
Optional arguments select individual cases. PNGs are saved under QUARTO_ART.
"""
import argparse
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[2]
URL = os.environ.get("QUARTO_URL", "http://127.0.0.1:8950/pc-firebase/")
ART = Path(os.environ.get("QUARTO_ART", "/tmp/quarto-production"))
LIVE = ".stage.t3on"  # 立体の盤(js/boards/table3d.mjs)。canvas は .stage の一番後ろの 1 枚を使い回す
ACTIVE = "#boardwrap button[data-m]:enabled"


def wait(page, condition, arg=None):
    page.wait_for_function(condition, arg=arg, polling=80, timeout=45000)


def load(context, errors, name="あなた"):
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(URL)
    wait(page, "typeof gInfo==='function' && gInfo('quarto') && typeof mainCore!=='undefined'")
    page.evaluate("""name => Object.assign(S.set, {
        name, cutin:false, hover:false, bgm:false, sound:false, reduce:false
    })""", name)
    return page


def enter_local(page, mode, reduced=False):
    page.evaluate("v=>{S.set.reduce=v}", reduced)
    page.locator("[data-tile=quarto]").click()
    page.locator("[data-next]:visible").click()
    page.locator(f'[data-seg="c:mode"] [data-v="{mode}"]').click()
    page.locator("[data-start]").click()
    wait(page, "view?.board.kind==='quarto' && view.human")


def move(page, value, method="click"):
    before = page.evaluate("view.moves")
    button = page.locator(f'#boardwrap button[data-m="{value}"]:enabled')
    wait(page, "!document.querySelector('#ld.on') && !busy && !cutOn() && animUntil <= performance.now()")  # 読み込み画面が消えるまで、盤は押せない
    expect(button).to_have_count(1)
    if method == "key":
        button.focus()
        button.press("Enter")
    else:
        # 立体の盤では、透明なボタンは押しを受けず、盤が場所から駒・マスを決める。ふつうの盤と同じく真ん中を押す
        box = button.bounding_box()
        x, y = box["x"]+box["width"]/2, box["y"]+box["height"]/2
        if method == "touch":
            page.touchscreen.tap(x, y)
        else:
            page.mouse.click(x, y)
    wait(page, "n=>view.moves>n", before)


def check_targets(page):
    # 指せる手のすべてに、画面の中の押せる場所がある
    wait(page, "!busy && !cutOn() && animUntil <= performance.now()")
    check, legal = page.evaluate("""selector => [[...document.querySelectorAll(selector)].map(node => {
        const r=node.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2;
        return [Number(node.dataset.m),r.width,r.height,x>0 && y>0 && x<innerWidth && y<innerHeight];
    }),view.legal]""", ACTIVE)
    assert sorted(item[0] for item in check) == sorted(legal), check
    assert all(w > 0 and h > 0 and inside for _, w, h, inside in check), check


def local(context, errors, mobile):
    page = load(context, errors)
    enter_local(page, "pass", reduced=mobile)
    page.wait_for_selector(LIVE+" canvas")
    before = page.locator(LIVE+" canvas").element_handle()
    check_targets(page)
    method = "touch" if mobile else "key"
    for piece, cell in ((0, 0), (9, 2), (6, 5), (3, 8), (12, 10), (5, 13)):
        move(page, piece, method)
        assert page.evaluate("view.board.chosenPiece") == piece
        if cell == 0:
            check_targets(page)
        move(page, cell, "touch" if mobile else "click")
        assert page.evaluate("i=>view.board.board[i]", cell) == piece
    move(page, 14, method)
    wait(page, "animUntil <= performance.now()")
    assert page.evaluate("canvas=>canvas===document.querySelector('.stage.t3on canvas')", before)
    page.mouse.move(0, 0)
    page.screenshot(path=str(ART/("mobile.png" if mobile else "pc.png")))
    if mobile:
        move(page, 7, "touch")
    else:
        # 渡された駒を、盤のマスまで運んで置く
        a = page.locator("[data-quarto-chosen]").bounding_box()
        b = page.locator('#boardwrap button[data-m="7"]').bounding_box()
        page.mouse.move(a["x"]+a["width"]/2, a["y"]+a["height"]/2)
        page.mouse.down()
        page.mouse.move(b["x"]+b["width"]/2, b["y"]+b["height"]/2, steps=8)
        page.mouse.up()
        wait(page, "view.board.board[7] === 14")
    assert page.evaluate("view.board.board[7]") == 14
    page.close()


def cpu(context, errors):
    page = load(context, errors)
    enter_local(page, "cpu", reduced=True)
    page.wait_for_selector(LIVE+" canvas")
    move(page, 14)
    wait(page, "view.moves===3 && view.human && !busy")
    state = page.evaluate("view.board")
    assert 14 in state["board"] and state["chosenPiece"] != 14
    page.locator(".side [data-undo]").click()
    wait(page, "view.moves < 3 && view.human")
    assert page.evaluate("view.board.phase") == "pick"
    check_targets(page)
    page.close()


def fallback(context, errors):
    # Exercise the real application with WebGL unavailable, including an actual move.
    context.add_init_script("""const get=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(type,...args){
          return /(webgl)/.test(type) ? null : get.call(this,type,...args);
        }""")
    page = load(context, errors)
    enter_local(page, "pass", reduced=True)
    page.wait_for_selector(".qtray .qpool")
    move(page, 14)
    move(page, 7)
    assert page.evaluate("view.board.board[7]") == 14
    assert page.locator(LIVE+" canvas").count() == 0
    page.close()


def network(context, errors):
    host, guest = (load(context, errors, name) for name in ("ホスト", "ゲスト"))
    host.evaluate("go('room');createFirebaseRoom()")
    wait(host, "!!fbState.roomId")
    room = host.evaluate("String(fbState.roomId)")
    guest.evaluate("code=>{go('room');joinFirebaseRoom(code)}", room)
    wait(guest, "ost && ost.mySlot===1")
    wait(host, "ost && ost.members.length===2")
    host.evaluate("go('menu')")
    host.locator("[data-tile=quarto]").click()
    host.locator("[data-next]:visible").click()
    host.locator("[data-start]").click()
    for pg in (host, guest):
        wait(pg, "S.screen==='play' && view?.board.kind==='quarto'")
        pg.wait_for_selector(LIVE+" canvas")
    first = host if host.evaluate("view.human") else guest
    move(first, 14)
    observer = load(context, errors, "観戦者")
    observer.evaluate("code=>{go('room');joinFirebaseRoom(code)}", room)
    wait(observer, "S.screen==='play' && view?.mine===-1 && view.moves===1")
    observer.wait_for_selector(LIVE+" canvas")
    for count, value in enumerate((7, 9, 3), start=1):
        pages = (host, guest, observer)
        for pg in pages:
            wait(pg, "n=>view.moves===n", count)
        actor = host if host.evaluate("view.human") else guest
        actor.bring_to_front()
        move(actor, value)
        for pg in pages:
            wait(pg, "n=>view.moves===n", count+1)
        states = [pg.evaluate("({board,phase,chosenPiece,turn})=>[board,phase,chosenPiece,turn]", pg.evaluate("view.board")) for pg in pages]
        assert states[0] == states[1] == states[2], states
        assert observer.locator(ACTIVE).count() == 0
    assert host.evaluate("view.board.board[7]===14 && view.board.board[3]===9")
    for pg in pages:
        pg.close()


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cases", nargs="*")
    args = parser.parse_args()
    cases = args.cases or ["desktop", "mobile", "cpu", "fallback", "network"]
    ART.mkdir(parents=True, exist_ok=True)
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"), headless=True,
            args=["--no-sandbox", "--enable-unsafe-swiftshader", "--disable-background-timer-throttling",
                  "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows"])
        for case in cases:
            mobile = case == "mobile"
            context = browser.new_context(viewport={"width":390 if mobile else 1440,
                    "height":844 if mobile else 900}, has_touch=mobile, service_workers="block", bypass_csp=True)  # 待つ条件を文字で渡すため。CSP そのものは test_security_hardening.py で確かめる
            context.route("**/js/net.js", lambda route: route.fulfill(
                path=ROOT/"tools/tests/firebase-memory-net.js", content_type="text/javascript"))
            context.add_init_script("localStorage.setItem('asobi30pc', JSON.stringify({firstDone:true}))")
            print("START", case, flush=True)
            if case in ("desktop", "mobile"):
                local(context, errors, mobile)
            else:
                {"fallback":fallback, "cpu":cpu, "network":network}[case](context, errors)
            context.close()
            print("PASS", case, flush=True)
        browser.close()
    assert not errors, errors


if __name__ == "__main__":
    run()
