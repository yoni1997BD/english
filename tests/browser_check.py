"""Browser check with Playwright + system Edge: the three modes, audio, reload, offline, report, export/import, and the
upgrade path (data written by this version survives the next one, through "Check for updates").
Run from the repo root:  python tests/browser_check.py [screenshot-folder]
"""
import functools, http.server, json, re, shutil, sys, tempfile, threading
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(sys.argv[1]) if len(sys.argv) > 1 else None
PORT = 8932
URL = f"http://127.0.0.1:{PORT}/"
serve_from = {"dir": ROOT}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


server = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), lambda *a, **k: Quiet(*a, directory=str(serve_from["dir"]), **k))
threading.Thread(target=server.serve_forever, daemon=True).start()

NO_SHARE = "delete Navigator.prototype.canShare; delete Navigator.prototype.share;"  # desktop: plain download, no share dialog
RECORD_PLAY = """{ const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { const i = (window.__played ??= []).push('pending') - 1;
    return play.call(this).then(() => { window.__played[i] = 'played'; }, (e) => { window.__played[i] = 'failed ' + e.name; throw e; }); }; }"""
failures = []


def check(cond, what):
    print(("  ok  " if cond else "  FAIL ") + what)
    if not cond: failures.append(what)


def layout_ok(page, label):
    m = page.evaluate("""() => ({
      scroll: document.documentElement.scrollWidth - innerWidth,
      en: [...document.querySelectorAll('.en')].every(e => getComputedStyle(e).direction === 'ltr'),
      he: [...document.querySelectorAll('.he')].every(e => getComputedStyle(e).direction === 'rtl') })""")
    check(m["scroll"] <= 0, f"{label}: no horizontal scroll ({m['scroll']})")
    check(m["en"] and m["he"], f"{label}: English is LTR, Hebrew is RTL")


def menu_counts(page):
    page.get_by_role("button", name="תפריט").click()
    text = page.locator("dialog .meta").first.inner_text()
    page.get_by_role("button", name="סגירה").click()
    reviews, reports = map(int, re.findall(r"(\d+) (?:חזרות|דיווחים)", text))
    return reviews, reports


def shot(page, name):
    if SHOTS:
        page.wait_for_timeout(250)  # let the fade finish
        page.screenshot(path=str(SHOTS / f"{name}.png"))


def answer_card(page, content, seen):
    mode = page.locator(".top .mode").inner_text()
    first = mode not in seen
    if first: shot(page, f"{len(seen)}-front")
    if mode == "הבנת ביטוי":
        page.evaluate("window.__played = []")
        page.locator(".card .play").first.click()
        page.wait_for_function("window.__played.length && window.__played[0] !== 'pending'")
        check(page.evaluate("window.__played[0]") == "played", "meaning: the expression's clip plays")
        page.get_by_role("button", name="הצג פירוש").click()
        expect(page.locator(".meaning")).to_be_visible()
    elif mode == "שליפה פעילה":
        he = page.locator(".prompt").inner_text()
        expr = next(e for e in content if e["he"] == he)
        page.locator("input.answer").fill(expr["en"].replace("'", "’").upper() + ".")
        page.keyboard.press("Enter")
        check(page.locator(".badge.ok").count() == 1, "recall: curly/caps/period answer counts as exact")
    else:
        page.locator("textarea.answer").fill("Honestly, nothing comes to mind")
        page.get_by_role("button", name="בדיקה").click()
        check(page.locator(".badge.no").count() == 1, "situation: reply without the expression is marked")
        page.get_by_label("התשובה שלי גם נכונה").check()
    expect(page.locator(".ratings")).to_be_visible()
    if first: shot(page, f"{len(seen)}-back")
    seen.add(mode)
    page.locator("button.rate.g3").click()
    expect(page.locator(".ratings")).to_have_count(0)  # the next card (or the finished screen) is on screen


with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge")

    # 1. Layout at phone and desktop widths
    for w, hgt in [(375, 667), (390, 844), (1280, 800)]:
        ctx = browser.new_context(viewport={"width": w, "height": hgt})
        page = ctx.new_page()
        page.goto(URL)
        expect(page.locator(".top .mode")).to_have_text("הבנת ביטוי")
        layout_ok(page, f"{w}px front")
        page.get_by_role("button", name="הצג פירוש").click()
        layout_ok(page, f"{w}px answer")
        box = page.locator(".ratings").bounding_box()
        check(box["y"] + box["height"] <= hgt + 1, f"{w}px: rating bar inside the screen")
        if SHOTS: SHOTS.mkdir(exist_ok=True); page.screenshot(path=str(SHOTS / f"meaning-{w}.png"))
        ctx.close()

    ctx = browser.new_context(viewport={"width": 390, "height": 844}, accept_downloads=True)
    ctx.add_init_script(NO_SHARE + RECORD_PLAY)
    page = ctx.new_page()
    page.goto(URL)
    content = page.evaluate("async () => (await import('./content.js')).EXPRESSIONS")

    # 2. Seed two earlier days through import, so all three modes are due today
    now_ms = page.evaluate("Date.now()")
    day = 86_400_000
    reviews = []
    for i, e in enumerate(content[:4]):
        reviews.append({"id": f"seed_m{i}", "card": f"{e['id']}:meaning", "expr": e["id"], "rating": 4,
                        "ratedAt": page.evaluate(f"new Date({now_ms - 3 * day - i * 60000}).toISOString()")})
    for i, e in enumerate(content[:2]):
        reviews.append({"id": f"seed_r{i}", "card": f"{e['id']}:recall", "expr": e["id"], "rating": 4,
                        "ratedAt": page.evaluate(f"new Date({now_ms - 1.5 * day - i * 60000}).toISOString()")})
    seed = Path(tempfile.mkdtemp()) / "seed.json"
    seed.write_text(json.dumps({"format": "english-iphone-study" + "/export", "formatVersion": 1, "reviews": reviews, "reports": []}), encoding="utf-8")
    page.get_by_role("button", name="תפריט").click()
    page.locator("dialog input[type=file]").set_input_files(str(seed))
    expect(page.locator("dialog .status").first).to_contain_text("נוספו 6 חזרות")
    page.get_by_role("button", name="סגירה").click()

    # 3. Answer cards until all three modes were seen
    seen = set()
    for _ in range(12):
        if seen == {"הבנת ביטוי", "שליפה פעילה", "תרגול מצבים"}: break
        answer_card(page, content, seen)
    check(len(seen) == 3, f"all three modes reached ({len(seen)})")
    if SHOTS: page.screenshot(path=str(SHOTS / "after-modes-390.png"))

    # 4. Reload keeps progress; a report is saved
    before = menu_counts(page)
    page.reload()
    expect(page.locator(".top")).to_be_visible()
    check(menu_counts(page) == before, f"reload keeps {before[0]} reviews")
    page.get_by_role("button", name="דיווח על בעיה בכרטיס").click()
    page.get_by_label("בעיה בשמע").check()
    page.locator("dialog textarea").fill("בדיקה: test comment")
    page.get_by_role("button", name="שמירה").click()
    check(menu_counts(page)[1] == 1, "report saved")

    # 5. Export, then import the same file twice: nothing duplicated
    page.get_by_role("button", name="תפריט").click()
    with page.expect_download() as dl:
        page.get_by_role("button", name="ייצוא נתונים").click()
    exported = Path(tempfile.mkdtemp()) / dl.value.suggested_filename
    dl.value.save_as(exported)
    data = json.loads(exported.read_text(encoding="utf-8"))
    check(len(data["reviews"]) == before[0] and len(data["reports"]) == 1, "export has every review and the report")
    check(data["reports"][0]["kinds"] == ["audio"] and all(r["sched"]["due"] and "audio" in r and "activeMs" in r
        for r in data["reviews"] if not r["id"].startswith("seed_")), "export records are complete")
    check(re.fullmatch(r"english-study-\d{4}-\d\d-\d\d\.json", exported.name) is not None, f"export file name {exported.name}")
    for _ in range(2):
        page.locator("dialog input[type=file]").set_input_files(str(exported))
        expect(page.locator("dialog .status").first).to_contain_text("נוספו 0 חזרות")
    page.get_by_role("button", name="סגירה").click()
    check(menu_counts(page) == (before[0], 1), "import twice adds nothing")
    shutil.rmtree(exported.parent); shutil.rmtree(seed.parent)

    # 6. Offline: after the service worker is ready, the app and audio work without network
    page.evaluate("navigator.serviceWorker.ready")
    page.reload()
    page.wait_for_function("navigator.serviceWorker.controller !== null")
    ctx.set_offline(True)
    page.reload()
    expect(page.locator(".top")).to_be_visible()
    check(page.locator(".card, .done").count() == 1, "offline reload shows the app")
    ok = page.evaluate("async () => (await fetch('audio/exp-0007.r1.ex2.m4a')).ok")
    check(ok, "offline: audio served from the cache")
    page.get_by_role("button", name="תפריט").click()
    page.get_by_role("button", name="בדיקת עדכונים").click()
    expect(page.locator("dialog .status").nth(1)).to_have_text("אין חיבור לרשת")
    page.get_by_role("button", name="סגירה").click()
    ctx.set_offline(False)

    # 7. Check for updates: up to date, then a new version (same origin) with the same data
    page.get_by_role("button", name="תפריט").click()
    page.get_by_role("button", name="בדיקת עדכונים").click()
    expect(page.locator("dialog .status").nth(1)).to_have_text("הגרסה עדכנית")
    page.get_by_role("button", name="סגירה").click()
    states_before = page.evaluate("async () => { const d = await import('./deck.js'); const db = await import('./db.js');"
                                  " return JSON.stringify([...d.replay(await db.all('reviews'))].map(([k, s]) => [k, +s.card.dueAt])); }")
    nxt = Path(tempfile.mkdtemp()) / "next"
    shutil.copytree(ROOT, nxt, ignore=shutil.ignore_patterns(".git", "__pycache__"))
    for f in ["sw.js", "app.js"]:
        t = (nxt / f).read_text(encoding="utf-8")
        (nxt / f).write_text(re.sub(r'const VERSION = "[^"]+"', 'const VERSION = "9.9.9"', t, count=1), encoding="utf-8")
    serve_from["dir"] = nxt
    page.get_by_role("button", name="תפריט").click()
    page.get_by_role("button", name="בדיקת עדכונים").click()
    expect(page.locator("dialog .status").nth(1)).to_have_text("גרסה חדשה מוכנה", timeout=20000)
    with page.expect_navigation():
        page.get_by_role("button", name="הפעלה מחדש לעדכון").click()
    page.get_by_role("button", name="תפריט").click()
    expect(page.locator("dialog .version")).to_have_text("גרסה 9.9.9")
    page.get_by_role("button", name="סגירה").click()
    check(menu_counts(page) == (before[0], 1), "update keeps every review and report")
    states_after = page.evaluate("async () => { const d = await import('./deck.js'); const db = await import('./db.js');"
                                 " return JSON.stringify([...d.replay(await db.all('reviews'))].map(([k, s]) => [k, +s.card.dueAt])); }")
    check(states_after == states_before, "update keeps the same card states")
    serve_from["dir"] = ROOT
    shutil.rmtree(nxt.parent)
    ctx.close()
    browser.close()

server.shutdown()
print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'all browser checks passed'}")
sys.exit(1 if failures else 0)
