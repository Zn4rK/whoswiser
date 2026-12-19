#!/usr/bin/env python3
"""Plays the whole game in headless Chrome and saves the key frames.

    python3 scripts/screens.py [url] [outdir]

Defaults to the offline demo build and ./screens. Needs `pip install playwright`
and a Chrome at /usr/bin/google-chrome (or set CHROME).
"""
import asyncio, json, os, random, sys
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
URL = sys.argv[1] if len(sys.argv) > 1 else f"file://{ROOT}/apps/web/dist-demo/index.html"
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / "screens")
BANK = {q["question"]: q for q in json.loads((ROOT / "packages/shared/src/questions/bank.sv.json").read_text())}
rng = random.Random(7)


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        context = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
        page = await context.new_page()
        problems = []
        page.on("pageerror", lambda e: problems.append(f"pageerror {e}"))
        page.on("console", lambda m: m.type in ("error", "warning") and problems.append(f"{m.type} {m.text}"))
        page.on("requestfailed", lambda r: problems.append(f"requestfailed {r.url[:120]}"))

        async def shot(name):
            await page.screenshot(path=str(OUT / f"{name}.png"))

        async def pause(ms):
            await page.wait_for_timeout(ms)

        async def question(right, frames=None, keep_open=False):
            """Answers the question on screen. `frames` maps a phase to a screenshot name."""
            frames = frames or {}
            await page.wait_for_selector(".topic--big", timeout=20000)
            if "topic" in frames:
                await pause(750)
                await shot(frames["topic"])
            if "settle" in frames:
                await page.wait_for_selector(".question", timeout=5000)
                await pause(1050 if "topic" in frames else 1800)
                await shot(frames["settle"])
            await page.wait_for_selector(".answer:not([disabled])", timeout=20000)
            await pause(900 + rng.randint(0, 2500))
            if "question" in frames:
                await shot(frames["question"])
            text = await page.inner_text(".question")
            entry = BANK[text]
            correct = entry["options"][entry["answer"]]
            options = await page.locator(".answer > span:first-child").all_inner_texts()
            wanted = correct if right else next(o for o in options if o != correct)
            await page.locator(".answer").nth(options.index(wanted)).click()
            if "tap" in frames:
                await pause(260)
                await shot(frames["tap"])
            await page.wait_for_selector(".after .btn", timeout=20000)
            await pause(800)
            if "outcome" in frames:
                await shot(frames["outcome"])
            if "report" in frames:
                await page.click(".flag")
                await pause(900)
                await page.locator(".report-reason").nth(2).click()
                await page.fill(".report-note", "Uppgiften verkar inte stämma längre.")
                await pause(300)
                await shot(frames["report"])
                await page.get_by_text("Skicka rapport").click()
                await pause(650)
                await shot(frames["report"] + "-sent")
                await pause(1600)
            if not keep_open:
                await page.click(".after .btn")
            return entry

        await page.goto(URL)
        await pause(1500)
        await shot("01-onboarding")
        await page.fill("#name", "Alex")
        await page.get_by_text("Börja spela").click()
        await pause(1300)
        await shot("02-home-first-visit")

        # Duel: create, invite, round 1.
        await page.click(".tile--sun")
        await pause(1700)
        await shot("03-invite-sheet")
        await page.get_by_text("Klar").click()
        await pause(500)
        await page.get_by_text("Välj kategori").click()
        await pause(1000)
        await shot("04-pick-category")
        await page.locator(".category-card").nth(1).click()
        await pause(260)
        await shot("05-category-flood")
        await question(True, {"topic": "06-topic-reveal", "settle": "07-topic-settles", "question": "08-question", "tap": "09-right-answer", "outcome": "10-right-outcome"})
        await question(False, {"tap": "11-wrong-answer", "outcome": "12-wrong-outcome", "report": "12b-report-sheet"})
        await question(True)
        await pause(700)
        await shot("13-round-summary")
        await page.click(".duel-action .btn")
        await pause(900)
        await shot("14-duel-waiting-for-friend")

        # The simulated friend joins and plays; then keep taking turns until the duel ends.
        STATE = """() => {
          const has = (selector) => !!document.querySelector(selector);
          const action = document.querySelector('.duel-action .btn')?.textContent ?? '';
          if (has('.play')) return 'play';
          if (has('.category-card')) return 'pick';
          if (has('.summary')) return 'summary';
          if (has('.duel')) return action.includes('Revansch') ? 'done' : action.includes('Bjud') || !action ? 'waiting' : 'duel';
          return 'other';
        }"""
        taken = set()

        async def once(name):
            if name not in taken:
                taken.add(name)
                await shot(name)

        answered = 0
        for _ in range(400):
            state = await page.evaluate(STATE)
            if os.environ.get("TRACE"): print(state, flush=True)
            if state == "done":
                break
            if state == "play":
                first_reply = answered == 0
                await question(rng.random() < 0.7, {"outcome": "16-friend-answered-too"} if first_reply else None)
                answered += 1
            elif state == "pick":
                await pause(900)
                if answered >= 9:
                    await once("17b-pick-with-your-record")
                await page.locator(".category-card").first.click()
                await page.wait_for_selector(".play", timeout=10000)
            elif state == "summary":
                await pause(1300)
                await once("17-round-summary-both")
                await page.click(".duel-action .btn")
                await page.wait_for_selector(".summary", state="detached", timeout=10000)
            elif state == "duel":
                await pause(900)
                await once("15-duel-your-turn")
                await page.click(".duel-action .btn")
                await page.wait_for_selector(".play, .category-card", timeout=10000)
            await pause(400)
        await pause(600)
        await shot("18-duel-result")
        await page.get_by_text("Till startsidan").click()
        await pause(1200)
        await shot("19-home-with-duels")

        # "Mot alla": the picker, one category set, its result.
        await page.click(".tile--pool")
        await pause(380)
        await shot("20-pool-picker-animating")
        await pause(1700)
        await shot("21-pool-picker")
        await page.locator(".pool-tile", has_text="Geografi").click()
        for i in range(10):
            await question(i not in (2, 6, 7), {"topic": "22-category-topic-reveal", "question": "23-category-question"} if i == 3 else None)
        await pause(900)
        await shot("24-category-result-animating")
        await pause(2200)
        await shot("25-category-result")
        await page.evaluate("document.querySelector('.pool-result').scrollTo(0, 99999)")
        await pause(400)
        await shot("26-category-result-questions")
        await page.get_by_text("Byt ämne").click()
        await pause(2000)
        await shot("27-pool-picker-with-progress")
        await page.click(".icon-btn")

        # The profile, built from everything answered above.
        await pause(1200)
        await shot("28-home-with-profile")
        await page.click(".profile-strip")
        await pause(550)
        await shot("29-profile-animating")
        await pause(2000)
        await shot("30-profile")
        await page.evaluate("document.querySelector('.profile').scrollTo(0, 99999)")
        await pause(400)
        await shot("31-profile-all-categories")
        await page.locator(".skill-row").first.click()
        await pause(1000)
        await shot("32-profile-play-category")

        print("\n".join(problems) or "no console errors or failed requests")
        await browser.close()


asyncio.run(main())
