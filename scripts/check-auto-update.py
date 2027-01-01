# Run: python3 scripts/check-auto-update.py  (needs playwright + chromium)
from pathlib import Path
from playwright.sync_api import sync_playwright
js = (Path(__file__).resolve().parent.parent / "assets/auto-update-check.min.js").read_text()
with sync_playwright() as p:
    b = p.chromium.launch(); page = b.new_page(); state = {"sha": "a", "loads": 0}
    def route(r):
        if r.request.url.endswith("/api/version"): return r.fulfill(json={"sha": state["sha"]})
        state["loads"] += 1
        r.fulfill(content_type="text/html", body="<div id=v></div><script>" + js + "</script>")
    page.route("**/*", route)
    def poke():
        page.evaluate("dispatchEvent(new Event('focus'))"); page.wait_for_timeout(600)
    page.goto("https://x.vercel.app/"); page.wait_for_timeout(600)
    poke(); assert state["loads"] == 1, "reloaded without a new deploy"
    page.evaluate("v.innerHTML='<div class=lese-quiz-question></div>'"); state["sha"] = "b"
    poke(); assert state["loads"] == 1, "reloaded during a quiz"
    page.evaluate("v.innerHTML=''"); poke()
    assert state["loads"] == 2, "did not reload after a new deploy"
    poke(); assert state["loads"] == 2, "reload loop"
    b.close()
print("ok")
