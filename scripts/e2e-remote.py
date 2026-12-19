#!/usr/bin/env python3
"""Two browsers play the first two rounds of a duel against a running Worker.

    npm run build -w @klokduell/web && npm run dev:worker   # in another shell
    python3 scripts/e2e-remote.py [http://127.0.0.1:8787]

Checks the invite link, the guest sign-up, live updates over the WebSocket, the
profile, reporting a question, the admin review list and category sets, and that no response
carries an answer before the player has answered.
"""
import asyncio, os, sys
from pathlib import Path
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8787"
OUT = Path(__file__).resolve().parent.parent / "screens"


async def play_round(page):
    for _ in range(3):
        await page.wait_for_selector(".answer:not([disabled])", timeout=20000)
        await page.locator(".answer").first.click()
        await page.wait_for_selector(".after .btn", timeout=20000)
        await page.wait_for_timeout(500)
        await page.click(".after .btn")
    await page.wait_for_selector(".summary", timeout=10000)
    await page.wait_for_timeout(600)


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        problems, leaks = [], []

        async def player(name):
            context = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
            page = await context.new_page()
            page.on("pageerror", lambda e: problems.append(f"{name}: pageerror {e}"))
            page.on("console", lambda m: m.type == "error" and problems.append(f"{name}: {m.text}"))

            async def inspect(response):
                if response.url.endswith("/reveal"):
                    body = await response.text()
                    if '"answer"' in body or "explanation" in body or "evidence" in body:
                        leaks.append(body[:120])

            page.on("response", lambda r: asyncio.ensure_future(inspect(r)))
            return page

        anna, bo = await player("Anna"), await player("Bo")

        await anna.goto(BASE)
        await anna.fill("#name", "Anna")
        await anna.get_by_text("Börja spela").click()
        await anna.click(".tile--sun")
        await anna.wait_for_selector(".code-tile")
        code = "".join(await anna.locator(".code-tile").all_inner_texts())
        print("invite code", code)
        await anna.wait_for_timeout(900)
        await anna.get_by_text("Klar").click()
        await anna.wait_for_timeout(400)
        await anna.get_by_text("Välj kategori").click()
        await anna.locator(".category-card").first.click()
        await play_round(anna)
        await anna.click(".duel-action .btn")
        await anna.wait_for_selector("text=Väntar på att din vän går med")

        await bo.goto(f"{BASE}/#/j/{code}")
        await bo.wait_for_selector("text=Anna utmanar dig.")
        await bo.wait_for_timeout(1200)
        await bo.screenshot(path=str(OUT / "remote-1-invited-friend.png"))
        await bo.fill("#name", "Bo")
        await bo.get_by_text("Anta utmaningen").click()
        await bo.wait_for_selector("text=Spela rond 1")

        # Anna's open duel screen hears about Bo over the WebSocket, without reloading.
        await anna.wait_for_selector("text=Bos tur", timeout=5000)
        print("Anna saw Bo join live")

        await bo.click(".duel-action .btn")
        await play_round(bo)
        await bo.screenshot(path=str(OUT / "remote-2-friend-round-summary.png"))
        await bo.get_by_text("Välj nästa kategori").click()
        await bo.locator(".category-card").first.click()
        await play_round(bo)
        await bo.click(".duel-action .btn")

        await anna.wait_for_selector("text=Spela rond 2", timeout=5000)
        await anna.wait_for_timeout(900)
        await anna.screenshot(path=str(OUT / "remote-3-host-sees-turn-live.png"))
        print("Anna got her turn live")

        # Bo reports the question he just answered; the reviewer list shows it.
        await bo.wait_for_selector(".duel")
        report = await bo.evaluate("""async () => {
          const headers = { Authorization: 'Bearer ' + localStorage.getItem('klokduell:token'), 'Content-Type': 'application/json' };
          const profile = await (await fetch('/api/profile', { headers })).json();
          return { answered: profile.answered, categories: profile.categories.filter((c) => c.answered).length };
        }""")
        print("Bo's profile:", report)
        assert report["answered"] == 6, report

        await anna.click(".duel-action .btn")
        await anna.wait_for_selector(".answer:not([disabled])", timeout=20000)
        await anna.locator(".answer").first.click()
        await anna.wait_for_selector(".flag", timeout=20000)
        stat = await anna.inner_text(".stat")
        print("Anna's reveal says:", " | ".join(stat.split("\n")))
        await anna.wait_for_timeout(600)
        await anna.click(".flag")
        await anna.wait_for_timeout(800)
        await anna.locator(".report-reason").nth(2).click()
        await anna.fill(".report-note", "E2E: testar rapportering")
        await anna.get_by_text("Skicka rapport").click()
        await anna.wait_for_selector("text=Tack! Rapporten är skickad.")
        await anna.wait_for_timeout(500)
        await anna.screenshot(path=str(OUT / "remote-4-report-sent.png"))
        review = await anna.evaluate("""async () => {
          const response = await fetch('/api/admin/questions', { headers: { Authorization: 'Bearer dev-only-admin-token' } });
          return { rows: await response.json() };
        }""")
        review["closedStatus"] = (await anna.request.get(f"{BASE}/api/admin/questions")).status
        noted = [row for row in review["rows"] if any(n["note"].startswith("E2E") for n in row["notes"])]
        print("admin list rows:", len(review["rows"]), "with our note:", len(noted), "| without token:", review["closedStatus"])
        assert noted and review["closedStatus"] == 401

        # Category sets: Bo plays one question of a Geografi set through the UI; the picker shows real progress.
        await bo.goto(f"{BASE}/#/pool")
        await bo.wait_for_selector(".pool-tile")
        await bo.wait_for_timeout(1500)
        await bo.screenshot(path=str(OUT / "remote-5-pool-picker.png"))
        await bo.locator(".pool-tile", has_text="Geografi").click()
        await bo.wait_for_selector(".answer:not([disabled])", timeout=20000)
        await bo.locator(".answer").first.click()
        await bo.wait_for_selector(".after .btn", timeout=20000)
        pool = await bo.evaluate("""async () => {
          const headers = { Authorization: 'Bearer ' + localStorage.getItem('klokduell:token'), 'Content-Type': 'application/json' };
          const post = async (body) => (await fetch('/api/pool/next', { method: 'POST', headers, body: JSON.stringify(body) })).json();
          return { category: await post({ category: 'Geografi' }), mixed: await post({}) };
        }""")
        print("Bo's Geografi set:", pool["category"]["ticket"], "| mixed:", pool["mixed"]["ticket"]["setId"])
        assert pool["category"]["ticket"]["category"] == "Geografi" and pool["category"]["ticket"]["answered"] == 1
        assert pool["mixed"]["ticket"]["category"] is None and pool["mixed"]["ticket"]["setId"] != pool["category"]["ticket"]["setId"]

        await anna.goto(BASE)
        await anna.wait_for_selector(".duel-row .pill")
        print("Home lists the duel as Anna's turn")
        print("answer leaks before answering:", leaks or "none")
        print("problems:", problems or "none")
        await browser.close()
        sys.exit(1 if leaks or problems else 0)


asyncio.run(main())
