"""Browser check: dashboard settings apply without a reload.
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
def route(r):
    url = r.request.url
    if url.startswith(base): return r.continue_()
    if "/api/content/site-config" in url:
        return r.fulfill(json=config, headers={"Access-Control-Allow-Origin": "*"})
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
    assert not errors, errors
    browser.close()
server.shutdown()
print("OK: soon, hidden and unhide applied without reload")
