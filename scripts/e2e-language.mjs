// Run after npm run build and npm run dev:worker. Only creates a local test room.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium, request } from "playwright-core";

const baseURL = "http://127.0.0.1:8787";
const bank = file => JSON.parse(readFileSync(new URL("../packages/shared/src/questions/" + file, import.meta.url), "utf8"));
const sv = bank("bank.sv.json");
const en = bank("text.en.json");
const client = await request.newContext({ baseURL });
const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"] });
const headers = { "X-WhosWiser-Client": "android", "X-Question-Language": "sv" };
async function post(path, data) {
  const response = await client.post("/api/" + path, { data, headers });
  assert.equal(response.status(), 200, path);
  return response.json();
}
const errors = [];
async function screen(width, height) {
  // Both devices prefer English, but the TV follows the Swedish host.
  const page = await browser.newPage({ baseURL, locale: "en-GB", viewport: { width, height }, reducedMotion: "reduce" });
  page.on("pageerror", e => errors.push(e.message));
  page.setDefaultTimeout(10_000);
  return page;
}
const prompt = ".sofa-question h1";
async function check(page, language, question) {
  await page.locator(prompt).waitFor();
  assert.equal(await page.locator("html").getAttribute("lang"), language);
  assert.equal(await page.locator(prompt).textContent(), question);
}
try {
  const { token } = await post("users", { name: "Alva" });
  headers.Authorization = "Bearer " + token;
  const { code, game, index } = await post("rooms", { play: false });
  const [tv, phone] = await Promise.all([screen(1280, 720), screen(390, 844)]);
  await Promise.all([tv.goto("/tv/" + code), phone.goto("/play/" + code)]);
  assert.equal(await phone.getByRole("combobox").inputValue(), "en");
  await phone.getByPlaceholder("Your name").fill("Amy");
  await phone.getByRole("button", { name: "Join quiz" }).click();
  await phone.getByText(/Welcome, Amy/).waitFor();
  await tv.getByText("Amy", { exact: true }).waitFor();

  const { question } = await post("rooms/" + code + "/next", { game, index });
  const row = sv.find(q => q.question === question.question && q.topic === question.topic &&
    q.options.every(value => question.options.includes(value)));
  assert.ok(row && en[row.id] && en[row.id][4] !== false, "Expected an international question on both screens");
  const [, english, options] = en[row.id];
  await Promise.all([tv, phone].map(page => page.locator('[data-started="true"] ' + prompt).waitFor()));
  await check(tv, "sv", row.question);
  await check(phone, "en", english);
  const order = question.options.map(value => row.options.indexOf(value));
  assert.deepEqual(await tv.locator(".sofa-option > span").allTextContents(), question.options);
  assert.deepEqual(await phone.locator(".sofa-option > span").allTextContents(), order.map(i => options[i]));
  await phone.locator(".sofa-option").nth(order.indexOf(row.answer)).click();
  await Promise.all([tv, phone].map(page => page.locator('[data-phase="reveal"] .sofa-option.right').waitFor()));
  await phone.locator(".sofa-option.chosen.right").waitFor();
  await check(tv, "sv", row.question);
  await phone.reload();
  await phone.locator(".sofa-option.chosen.right").waitFor();
  await check(phone, "en", english);
  assert.deepEqual(errors, []);
  console.log("Swedish TV, English phone, shared correct answer and reconnect passed", row.id);
} finally {
  await browser.close();
  await client.dispose();
}
