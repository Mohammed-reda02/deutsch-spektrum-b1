"""Browser check: dashboard settings and messages apply without a reload.
Run from the repo root:  python3 scripts/check-admin-config.py   (needs playwright + chromium)"""
import functools, http.server, json, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}/"

config = {"flags": {"liveEdit": True, "questionImport": True, "darkMode": True}, "views": {}, "chapters": {}}
reads = []
def route(r):
    url = r.request.url
    if url.startswith(base): return r.continue_()
    if "/api/content/site-config" in url:
        return r.fulfill(json=config, headers={"Access-Control-Allow-Origin": "*"})
    if url.endswith("/api/content/message"):
        if r.request.method == "POST": reads.append(r.request.post_data_json)
        return r.fulfill(json={"ok": True}, headers={"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type"})
    return r.abort()

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_context(service_workers="block").new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", route)
    page.clock.install()
    page.goto(base)
    page.wait_for_function("typeof bookData !== 'undefined' && bookData.length > 0")
    button = page.locator("[onclick*=\"switchViewMode('dialogues'\"]").first
    shown = lambda: button.evaluate("e => getComputedStyle(e).display") != "none"
    def poll():
        with page.expect_response("**/site-config*"):
            page.clock.run_for(31000)
        page.wait_for_timeout(100)

    assert shown(), "dialogues should start visible"
    page.evaluate("switchViewMode('dialogues')")
    config["views"] = {"dialogues": "soon"}; poll()
    assert page.locator("#contentViewport[data-admin-soon]").count() == 1, "soon not applied"
    config["views"] = {"dialogues": "hidden"}; poll()
    assert not shown() and page.evaluate("currentViewMode") == "home", "hidden not applied"
    config["views"] = {}; poll()
    assert shown(), "unhide not applied"
    assert page.locator("#contentViewport[data-admin-soon]").count() == 0

    box = page.locator("#adminMessage")
    def reload():
        with page.expect_response("**/site-config*"):
            page.reload()
        page.wait_for_timeout(200)

    config["message"] = {"id": "once1", "text": "<img src=x> درس جديد", "repeat": "once"}; poll()
    assert box.locator("p").inner_text() == "<img src=x> درس جديد", "message not shown as plain text"
    assert box.locator("img").count() == 0
    box.get_by_role("button", name="read").click(); poll()
    assert box.count() == 0, "once: came back after read"
    reload()
    assert box.count() == 0, "once: came back after reload"
    assert reads == [{"op": "read", "project": "B1", "id": "once1"}], reads

    config["message"] = {"id": "always1", "text": "تنبيه", "repeat": "always"}; poll()
    box.get_by_role("button", name="read").click(); poll()
    assert box.count() == 0, "always: came back in the same visit"
    reload()
    assert box.count() == 1, "always: missing on the next visit"
    box.get_by_role("button", name="read").click(); page.wait_for_timeout(200)
    assert [item["id"] for item in reads] == ["once1", "always1"], "read counted twice"

    config["message"] = {"id": "once2", "text": "إغلاق", "repeat": "once"}; poll()
    box.get_by_role("button", name="إغلاق").click(); reload()
    assert box.count() == 0 and len(reads) == 2, "close must hide without counting"

    config["message"] = {"id": "stop1", "text": "رسالة قديمة", "repeat": "always"}; poll()
    config["message"] = {"id": "stop2", "text": "رسالة أحدث في موقع B1 عن إضافة درس جديد", "repeat": "always"}; poll()
    assert box.count() == 1 and box.get_attribute("data-id") == "stop2", "not replaced"
    page.set_viewport_size({"width": 390, "height": 760})
    page.screenshot(path="/tmp/t/light.png")
    page.evaluate("document.documentElement.classList.add('dark')")
    page.screenshot(path="/tmp/t/dark.png")
    config["message"] = None; poll()
    assert box.count() == 0, "stopped message still shown"
    assert not errors, errors
    browser.close()
server.shutdown()
print("OK: settings and messages")
