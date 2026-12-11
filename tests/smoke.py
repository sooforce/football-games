"""Plays every Football Legacy game in a real browser before a release.

Serves web/ locally, fakes the online database, opens each game, makes moves, and
checks the main pages. Fails (exit code 1) on any JavaScript error or missing screen.
Run: pip install playwright && playwright install chromium && python tests/smoke.py
"""
import asyncio
import functools
import http.server
import json
import os
import sys
import threading
from pathlib import Path

from playwright.async_api import async_playwright

WEB = Path(__file__).resolve().parent.parent / "web"
PORT = 8799
BASE = f"http://localhost:{PORT}/"
SHOTS = os.environ.get("SHOTS")  # folder for screenshots, optional
CHROME = os.environ.get("CHROME")  # use an installed Chrome instead of Playwright's

failures = []
IS_ADMIN = {"v": True}
INBOX_READ = {"v": False}


def check(ok, what):
    print(("  ok   " if ok else "  FAIL ") + what)
    if not ok:
        failures.append(what)


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    handler = functools.partial(Quiet, directory=str(WEB))
    srv = http.server.ThreadingHTTPServer(("localhost", PORT), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


async def fake_db(route):
    req = route.request
    u = req.url
    if "/auth/v1/otp" in u:
        if "test-token" not in (req.post_data or ""):
            return await route.fulfill(status=400, body=json.dumps({"msg": "captcha missing"}), headers={"content-type": "application/json"})
        return await route.fulfill(status=200, body="{}", headers={"content-type": "application/json"})
    if "/auth/v1/verify" in u:
        body = {"access_token": "t", "refresh_token": "r", "expires_in": 3600, "user": {"id": "00000000-0000-0000-0000-000000000001", "email": "fan@example.com"}}
        return await route.fulfill(status=200, body=json.dumps(body), headers={"content-type": "application/json"})
    if "rpc/inbox_register" in u:
        return await route.fulfill(status=200, body=json.dumps("tok123"), headers={"content-type": "application/json"})
    if "rpc/inbox_fetch" in u:
        items = [{"id": 7, "title": "Marios took your Spectrum", "body": "Marios scored 260 out of 500.", "link": "#/spectrum/ABC123", "at": "2026-12-11T10:00:00Z"}] if not INBOX_READ["v"] else []
        return await route.fulfill(status=200, body=json.dumps(items), headers={"content-type": "application/json"})
    if "rpc/inbox_read" in u:
        INBOX_READ["v"] = True
        return await route.fulfill(status=200, body="", headers={"content-type": "application/json"})
    if "rpc/spectrum_send" in u:
        return await route.fulfill(status=200, body="true", headers={"content-type": "application/json"})
    if "rpc/spectrum_create" in u:
        return await route.fulfill(status=200, body=json.dumps("ABC123"), headers={"content-type": "application/json"})
    if "rpc/spectrum_get" in u:
        game = {"nick": "Marios", "device": "other-device-1", "rounds": [{"cat": i, "player": 8198} for i in range(5)]}
        return await route.fulfill(status=200, body=json.dumps(game), headers={"content-type": "application/json"})
    if "rpc/spectrum_submit" in u:
        g = json.loads(req.post_data)["p_guesses"]
        t = [45, 90, 120, 10, 170]
        sc = [100 if abs(a - b) <= 3 else 60 if abs(a - b) <= 8 else 30 if abs(a - b) <= 15 else 0 for a, b in zip(t, g)]
        return await route.fulfill(status=200, body=json.dumps({"targets": t, "guesses": g, "scores": sc, "total": sum(sc)}), headers={"content-type": "application/json"})
    if "rpc/spectrum_rematch" in u:
        return await route.fulfill(status=200, body="null", headers={"content-type": "application/json"})
    if "rpc/claim_nick" in u:
        nick = json.loads(req.post_data or "{}").get("p_nick", "")
        if nick == "TakenName":
            return await route.fulfill(status=400, body=json.dumps({"message": "taken"}), headers={"content-type": "application/json"})
        return await route.fulfill(status=200, body=json.dumps(nick), headers={"content-type": "application/json"})
    if "rpc/admin_opened" in u:
        body = {"admin": True, "ip_ok": True} if IS_ADMIN["v"] == True else {"admin": True, "ip_ok": False} if IS_ADMIN["v"] == "ip" else {"admin": False}
        return await route.fulfill(status=200, body=json.dumps(body), headers={"content-type": "application/json"})
    if req.method in ("POST", "DELETE"):
        return await route.fulfill(status=201, body="")
    body = []
    if "leagues?select=code" in u:
        body = [{"code": "ABCDE", "name": "Office League", "created_at": "2026-12-06T10:00:00Z", "league_members": [{"count": 2}]}, {"code": "FGHIJ", "name": "sh1t league", "created_at": "2026-12-06T10:00:00Z", "league_members": [{"count": 1}]}]
    elif "usage_daily" in u:
        body = [{"day": 6, "visitors": 12, "app_visitors": 4, "opens": 30, "finishes": 22}]
    elif "leagues?code=eq" in u:
        body = [{"code": "ABCDE", "name": "Office League", "owner": "x"}]
    elif "league_members?code=eq" in u:
        body = [{"device": "dev1", "nick": "Andreas"}, {"device": "dev2", "nick": "Marios"}]
    elif "daily_board" in u:
        body = [{"day": 6, "device": "dev1", "nick": "Andreas", "total": 420, "games": 6}]
    elif "progress?select" in u:
        body = [{"data": {"coins": 999, "badges": {"first_win": 3}, "device": "synced-device-1"}}]
    elif "feedback?select" in u:
        body = [{"id": 1, "created_at": "2026-12-06T10:00:00Z", "message": "Wrong answer", "page": "#/top10", "day": 6, "nick": "A", "platform": "web"},
                {"id": 2, "created_at": "2026-12-06T11:00:00Z", "message": "Same here", "page": "#/top10", "day": 6, "nick": "B", "platform": "android"}]
    await route.fulfill(status=200, body=json.dumps(body), headers={"content-type": "application/json"})


async def main():
    srv = serve()
    async with async_playwright() as p:
        browser = await p.chromium.launch(**({"executable_path": CHROME} if CHROME else {}))
        ctx = await browser.new_context(viewport={"width": 390, "height": 844})
        await ctx.route("**/*supabase.co/**", fake_db)
        await ctx.route("**/api.github.com/**", lambda r: r.fulfill(status=404, body=""))
        # Fake bot check: calls back straight away with a test token.
        await ctx.route("**/challenges.cloudflare.com/**", lambda r: r.fulfill(status=200, content_type="application/javascript",
            body="window.turnstile={render:function(el,o){setTimeout(function(){o.callback('test-token')},10)}};"))
        pg = await ctx.new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append(f"{pg.url}: {e}"))
        pg.on("console", lambda m: errors.append(f"{pg.url}: {m.text}") if m.type == "error" and "Failed to load resource" not in m.text else None)

        async def shot(name):
            if SHOTS:
                await pg.wait_for_timeout(300)
                await pg.screenshot(path=f"{SHOTS}/{name}.png")

        async def guess(name):
            box = pg.locator(".search input:visible").first
            if not await box.count():
                return
            try:  # the box can be replaced while the game re-draws; that's not a failure
                await box.fill(name, timeout=3000)
            except Exception:
                return
            await pg.wait_for_timeout(120)
            await pg.keyboard.press("Enter")
            await pg.wait_for_timeout(150)

        print("Home")
        await pg.goto(BASE + "#/")
        await pg.wait_for_selector(".fixtures", timeout=15000)
        check(await pg.locator(".fixture").count() >= 8 and await pg.locator(".fixture[href*='draft']").count() == 0, "home lists the daily games, without Draft")
        check(await pg.locator(".appcard a[href$='FootballLegacy.apk']").count() == 1, "website offers the Android app")
        await shot("home")

        print("Notifications")
        await pg.wait_for_selector("#inbox .inbox-item", timeout=5000)
        check("Marios took your Spectrum" in await pg.inner_text("#inbox"), "home shows a new notification")
        await shot("inbox")
        await pg.click("#inbox .inbox-item .close")
        await pg.wait_for_timeout(300)
        check(await pg.locator("#inbox").count() == 0 and INBOX_READ["v"], "dismissing marks it read")
        print("Tutorial")
        await pg.goto(BASE + "#/top10")
        check(await pg.wait_for_selector(".howto-step", timeout=5000) is not None, "first visit shows how to play")
        await pg.evaluate("store.data.seen = Object.fromEntries(Object.keys(GAMES).map(k => [k, true])); store.data.nick = 'Tester'; store.data.coins = 300; store.save()")

        print("Games")
        await pg.goto(BASE + "#/")
        await pg.goto(BASE + "#/top10")
        await pg.wait_for_selector(".table")
        await pg.click("text=Reveal an answer")
        await guess("Pepe Reina")
        check(await pg.locator(".table .found").count() >= 1, "top10: reveal fills an answer")
        for g in ["lineup", "legends", "missing", "timeline", "hotcold", "career", "grid", "whoami", "transfer", "kits", "weekly", "higherlower", "speed"]:
            await pg.goto(BASE + "#/" + g)
            await pg.wait_for_selector(".question, .final", timeout=10000)
            if g == "lineup":
                await pg.click(".pl >> nth=4")
                await pg.wait_for_selector(".sheet")
                await pg.evaluate("window._sheet = document.querySelector('#modal .sheet')")
                for k in "ABC":
                    await pg.keyboard.press(k)
                check(await pg.evaluate("document.querySelector('#modal .sheet') === window._sheet && document.querySelectorAll('#modal .tile.f').length === 3"), "line-up: typing updates the same sheet (no jump)")
                await pg.click(".sheet .close")
            elif g in ("hotcold", "career", "whoami", "transfer", "grid"):
                for n in ["Modric", "Kroos", "Kane"]:
                    await guess(n)
            elif g == "missing":
                await pg.fill(".guessform input", "Nobody")
                await pg.click(".guessform button")
                check(await pg.locator(".mclues li").count() == 2, "missing: a wrong guess adds a clue")
            elif g == "timeline":
                for _ in range(5):
                    await pg.click(".tl-card >> nth=0")
                await pg.click("text=Check order")
                check(await pg.locator(".tl-slots li").count() == 5, "timeline: five slots after checking")
            elif g == "legends":
                await pg.click("text=Reveal an answer")
                check(await pg.locator(".table .found").count() >= 1, "legends: reveal fills an answer")
            elif g == "kits":
                await pg.click(".option >> nth=0")
                await pg.wait_for_timeout(1400)
            elif g == "speed":
                await pg.click("text=Start the clock")
                await guess("Kane")
            elif g == "higherlower":
                btn = pg.locator(".hl button").first
                if await btn.count():
                    await btn.click()
            check(await pg.locator("#app h1, #app .question").count() > 0, f"{g}: screen renders")
            await shot(g)

        print("Spectrum")
        await pg.goto(BASE + "#/")
        await pg.goto(BASE + "#/spectrum/new")
        await pg.wait_for_selector(".dial svg")
        for r in range(5):
            await pg.evaluate("document.getElementById('toast').hidden = true")
            await pg.fill(".search input", "Ronaldo")
            await pg.wait_for_timeout(150)
            await pg.click(".search .results button >> nth=0")
            await pg.click("#app .actions .btn.primary")
            await pg.wait_for_timeout(200)
        await pg.wait_for_selector("text=Send it to your friends", timeout=5000)
        check(await pg.evaluate("!!store.data.spectrum && !!store.data.spectrum.ABC123"), "spectrum: setter creates a challenge")
        await pg.fill(".sendform input", "Marios")
        await pg.click(".sendform button")
        await pg.wait_for_timeout(300)
        check("Sent to Marios" in await pg.inner_text("#toast"), "spectrum: send the challenge to a friend's nickname")
        await shot("spectrum-setter-done")
        await pg.goto(BASE + "#/spectrum/QWE123")
        await pg.wait_for_selector(".dial input[type=range]")
        await shot("spectrum-guess")
        vals = [44, 80, 135, 10, 100]
        for v in vals:
            await pg.evaluate(f"(() => {{ const r = document.querySelector('.dial input[type=range]'); r.value = {v}; r.dispatchEvent(new Event('input')); }})()")
            await pg.click("#app .actions .btn.primary")
            await pg.wait_for_timeout(200)
        await pg.wait_for_selector(".spec-round", timeout=5000)
        check(await pg.locator(".spec-round").count() == 5 and "260" in await pg.inner_text("#app .final"), "spectrum: friend's guesses are scored in bands")
        await shot("spectrum-reveal")
        print("Support")
        await pg.goto(BASE + "#/about")
        await pg.wait_for_selector(".support-slot .btn")
        await pg.evaluate("window._opened = null; window.open = (u) => { window._opened = u; }")
        await pg.click(".support-slot .btn")
        await pg.click("#modal [data-go]")
        check("paypal.me/footballlegacy" in (await pg.evaluate("window._opened") or ""), "support button opens PayPal")
        check(await pg.locator(".foot-support .btn").count() == 1, "footer has the support button")
        print("Give up")
        for g in ["top10", "legends", "lineup", "missing", "timeline", "hotcold", "career", "grid", "whoami", "transfer"]:
            await pg.goto(BASE + "#/")
            await pg.goto(BASE + f"#/{g}/practice")
            await pg.wait_for_selector(".question", timeout=10000)
            await pg.wait_for_timeout(300)
            btn = pg.locator("#app button:has-text('Give up')").first
            if not await btn.count():
                check(False, f"{g}: has a Give up button")
                continue
            await btn.click()
            await pg.wait_for_selector("#modal [data-yes]", timeout=3000)
            await pg.click("#modal [data-yes]")
            await pg.wait_for_timeout(400)
            check(await pg.locator("#app .final").count() == 1, f"{g}: Give up ends the game")
        print("Pages")
        for r in ["profile", "badges", "leaderboard", "leagues", "leagues/ABCDE", "halloffame", "h2h", "about", "privacy", "terms"]:
            await pg.goto(BASE + "#/" + r)
            await pg.wait_for_timeout(600)
            check(await pg.locator("#app h1").count() > 0, f"{r}: page renders")
            await shot(r.replace("/", "-"))

        await pg.goto(BASE + "#/usage")
        await pg.wait_for_timeout(500)
        check(await pg.locator(".ubars").count() == 0, "usage stats are not public")
        print("Stats, theme, login coins")
        await pg.goto(BASE + "#/mystats")
        await pg.wait_for_selector("#app h1")
        check("My stats" in await pg.inner_text("#app h1"), "my stats page renders")
        await shot("mystats")
        await pg.goto(BASE + "#/profile")
        await pg.click(".themepick button[data-theme=light]")
        check(await pg.evaluate("document.documentElement.dataset.theme") == "light", "light theme applies")
        await pg.goto(BASE + "#/")
        await pg.wait_for_selector(".fixtures")
        await shot("home-light")
        await pg.goto(BASE + "#/top10")
        await pg.wait_for_timeout(500)
        await shot("top10-light")
        await pg.goto(BASE + "#/profile")
        await pg.click(".themepick button[data-theme=dark]")
        check(await pg.evaluate("store.data.login && store.data.login.run >= 1"), "daily visit coins recorded")
        print("Guest identity")
        await pg.goto(BASE + "#/leaderboard")
        await pg.wait_for_selector(".banner.identity", timeout=5000)
        guest = await pg.evaluate("guestName(store.data.device)")
        check(guest in await pg.inner_text(".banner.identity"), "guests see their guest name on boards")
        await pg.goto(BASE + "#/profile")
        await pg.wait_for_selector(".profile-hero", timeout=5000)
        check(guest in await pg.inner_text(".profile-hero h1"), "profile shows the guest name")

        print("Sign in and sync")
        await pg.fill(".account input[type=email]", "fan@example.com")
        await pg.click(".account button[type=submit]")
        await pg.wait_for_selector(".account input[inputmode=numeric]")
        await pg.fill(".account input[inputmode=numeric]", "123456")
        await pg.click(".account button[type=submit]")
        await pg.wait_for_timeout(800)
        check(await pg.evaluate("store.data.coins") == 999, "progress merges from the account")
        check(await pg.evaluate("store.data.claimedNick") == "Tester", "the nickname used before is claimed on sign-in")
        check(await pg.evaluate("playerKey()") == "00000000-0000-0000-0000-000000000001", "signed-in scores use the account")
        await pg.fill(".nickclaim input", "sh1tface")
        await pg.click(".nickclaim button")
        await pg.wait_for_timeout(300)
        check(await pg.evaluate("store.data.claimedNick") == "Tester", "offensive nickname is refused")
        await pg.fill(".nickclaim input", "TakenName")
        await pg.click(".nickclaim button")
        await pg.wait_for_timeout(500)
        check(await pg.evaluate("store.data.claimedNick") == "Tester" and "taken" in await pg.inner_text("#toast"), "a nickname someone else owns is refused")
        await shot("profile-signed-in")

        print("Admin")
        await pg.goto(BASE + "#/admin")
        await pg.wait_for_selector(".admin-item", timeout=5000)
        check(await pg.locator(".admin-item.flagged").count() == 1, "puzzle reported twice is flagged")
        await shot("admin")
        for t in ["puzzles", "suspicious", "usage", "leagues", "feedback", "players", "errors"]:
            await pg.click(f".seg button[data-t={t}]")
            await pg.wait_for_timeout(500)
            check(await pg.locator(".admin-box .skel-list").count() == 0, f"admin {t} tab loads")
            if t == "leagues":
                check(await pg.locator(".admin-item.flagged").count() == 1, "league with a bad name is flagged")
            await shot("admin-" + t)
        await pg.evaluate("localStorage.setItem('football-legacy:admin-active', String(Date.now() - 6 * 60 * 1000))")
        await pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        await pg.wait_for_timeout(600)
        check(await pg.evaluate("location.hash") == "#/" and await pg.evaluate("ACCOUNT.user()") is None, "admin session ends after 5 idle minutes")
        await pg.goto(BASE + "#/profile")
        await pg.fill(".account input[type=email]", "fan@example.com")
        await pg.click(".account button[type=submit]")
        await pg.wait_for_selector(".account input[inputmode=numeric]")
        await pg.fill(".account input[inputmode=numeric]", "123456")
        await pg.click(".account button[type=submit]")
        await pg.wait_for_timeout(800)
        IS_ADMIN["v"] = "ip"
        await pg.goto(BASE + "#/")
        await pg.goto(BASE + "#/admin")
        await pg.wait_for_timeout(800)
        check("Access not granted" in await pg.inner_text("#app") and await pg.locator(".admin-item").count() == 0, "admin on an unapproved network sees no admin data")
        await shot("admin-network")
        IS_ADMIN["v"] = False
        await pg.goto(BASE + "#/")
        await pg.goto(BASE + "#/admin")
        await pg.wait_for_timeout(800)
        check(await pg.evaluate("location.hash") == "#/" and await pg.locator(".fixtures").count() >= 1, "non-admins are sent home without hints")
        p2 = await ctx.new_page()
        loaded = []
        p2.on("request", lambda r: loaded.append(r.url) if "admin.js" in r.url else None)
        await p2.goto(BASE + "#/admin")
        await p2.wait_for_timeout(1200)
        check(not loaded and await p2.evaluate("typeof window.ADMIN") == "undefined", "admin tools are never downloaded for non-admins")
        await p2.close()

        print("What's new and offline notice")
        await pg.evaluate("store.data.lastVersion = '0.1'; store.save()")
        await pg.goto(BASE + "#/")
        await pg.reload()
        await pg.wait_for_selector(".whatsnew", timeout=5000)
        check(True, "what's new shows after an update")
        await ctx.set_offline(True)
        await pg.wait_for_timeout(300)
        check(await pg.locator("#offline").is_visible(), "offline notice appears")
        await ctx.set_offline(False)
        await pg.wait_for_timeout(300)
        check(not await pg.locator("#offline").is_visible(), "offline notice hides when back online")

        for e in errors:
            failures.append("JS error: " + e)
            print("  FAIL JS error:", e)
        await browser.close()
    srv.shutdown()
    print(f"\n{len(failures)} problem(s)" if failures else "\nAll checks passed")
    sys.exit(1 if failures else 0)


asyncio.run(main())
