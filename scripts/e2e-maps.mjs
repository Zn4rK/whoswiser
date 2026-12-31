/** Run against npm run dev:worker with the built web app. Never touches live rooms. */
import assert from "node:assert/strict";
import { chromium, request } from "playwright-core";

const baseURL = "http://localhost:" + Number(process.argv[2] ?? "8787");
const client = await request.newContext({ baseURL });
const browser = await chromium.launch({channel: "chrome"});
const failures = [];
const captures = process.env.SOFFQUIZ_SCREENSHOTS;
const shot = async (page, name) => captures && page.screenshot({path: captures + "/" + name + ".png", fullPage: true});
try {
  const headers = { "X-WhosWiser-Client": "android" };
  const post = async (path, data) => {
    const response = await client.post("/api/" + path, {headers, data});
    assert.ok(response.ok(), await response.text());
    return response.json();
  };
  const {token} = await post("users", {name: "Alma"});
  headers.Authorization = "Bearer " + token;
  const {code} = await post("rooms", {play:true});
  const move = (path, data) => post("rooms/" + code + "/" + path, {game:1, ...data});
  await move("vote", {categories:[], count:1});
  await move("maps", {enabled:true});
  const phone = await browser.newPage({baseURL, viewport:{width:375,height:760}, hasTouch:true});
  const tv = await browser.newPage({baseURL, viewport:{width:1280,height:720}});
  for (const page of [phone,tv]) {
    page.setDefaultTimeout(9000);
    page.on("pageerror", error => failures.push(error.message));
  }
  await tv.goto("/tv/" + code + "?lang=sv");
  await phone.goto("/play/" + code + "?lang=en");
  await phone.getByRole("textbox").fill("Kim");
  await phone.getByRole("button", {name:"Join quiz"}).click();
  await phone.getByRole("button", {name: "Vote on the quiz"}).waitFor();
  const question = await move("next", {index:-1});
  assert.equal(question.question.options.length, 0);
  await phone.locator(".leaflet-control-zoom-in").waitFor();
  await phone.locator(".leaflet-control-zoom-in").click();
  const map = phone.locator(".sofa-map-canvas");
  await map.tap({position:{x:140,y:145}});
  await phone.locator(".quiz-pin").waitFor();
  await map.tap({position:{x:220,y:170}});
  await shot(phone, "phone-pin");
  await phone.locator(".sofa-map-play .sofa-cta").click();
  await phone.locator("[data-locked=true]").waitFor();
  await phone.reload();
  await phone.locator("[data-locked=true]").waitFor();
  await phone.locator(".quiz-pin").waitFor();
  assert.equal(await phone.locator(".quiz-pin").count(), 1);
  await tv.locator(".leaflet-container").waitFor();
  assert.equal(await tv.locator(".quiz-pin").count(), 0);
  await shot(tv, "tv-playing");
  const result = await move("pin", {index:0, x:.52, y:.28});
  assert.equal(result.phase,"reveal");
  for (const [page, name] of [[phone,"phone"], [tv,"tv"]]) {
    await page.locator(".sofa-map-rank").nth(1).waitFor();
    await page.locator(".quiz-pin").nth(2).waitFor();
    assert.equal(await page.locator(".sofa-map-name").first().innerText(), result.map.guesses[0].name);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.waitForTimeout(500);
    await shot(page, name + "-result");
  }
  assert.deepEqual(failures, []);
  console.log("Map vote, zoom, pin, lock, reload, private TV, reveal and ranking passed", question.map.region);
} finally {
  await browser.close();
  await client.dispose();
}
