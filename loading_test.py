from playwright.sync_api import sync_playwright
from pathlib import Path

with sync_playwright() as pw:
    b = pw.chromium.launch()
    for hold in [
        "stellar.js",
        "jakarta.woff2",
        "editor.js",
        "resume",
        "join",
        "broken",
    ]:
        p = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        p.set_default_timeout(5000)
        pending = []

        def serve(r):
            f = r.request.url.split("/")[-1] or "index.html"
            if f == hold or f in ("resume", "join"):
                pending.append((r, f))
                return
            if hold == "broken" and f == "app.js":
                r.abort()
                return
            r.fulfill(path=Path("public", f))

        p.route("https://local.test/**", serve)
        if hold == "resume":
            p.add_init_script(
                "sessionStorage.setItem('absentee.active.v1','offline-test')"
            )
        p.goto(
            "https://local.test/" + ("#join=offline-test" if hold == "join" else ""),
            wait_until="commit",
        )
        p.wait_for_selector("#skeleton:visible")
        assert not p.is_visible("#mainWrap") and not p.is_visible("#guest")
        if hold == "broken":
            p.wait_for_selector("#bootError:visible")
        else:
            for _ in range(80):
                if pending:
                    break
                p.wait_for_timeout(50)
            assert pending, hold
            assert (
                p.is_visible("#skeleton")
                and not p.is_visible("#mainWrap")
                and not p.is_visible("#guest")
            )
            r, f = pending[0]
            if f in ("resume", "join"):
                r.abort()
            else:
                r.fulfill(path=Path("public", f))
            p.wait_for_selector("#skeleton", state="hidden")
            p.wait_for_selector(
                {"resume": "#notice", "join": "#signError"}.get(hold, ".person")
            )
        print("passed", hold)
        p.close()
