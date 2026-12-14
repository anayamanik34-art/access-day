// Real-AI check: runs the live site with a real model, through the visitor's own key.
//
// The key comes from the OPENROUTER_API_KEY environment variable (a GitHub Actions
// secret). It is put in the page's own tab storage, exactly where "Connect with
// OpenRouter" would put it, and is never printed. Use a key with a credit limit of 0,
// so only free models can run and nothing can be charged.
//
// Usage: OPENROUTER_API_KEY=... node tests/live-ai-check.mjs [site URL] [model]
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const SITE = process.argv[2] || "https://anayamanik34-art.github.io/access-day/";
const MODEL = process.argv[3] || process.env.AI_MODEL || "google/gemma-4-31b-it:free";
const KEY = process.env.OPENROUTER_API_KEY || "";
const OUT = process.env.AI_CHECK_OUT || "ai-check";
const ROUTER = "https://openrouter.ai/api/v1";

if (!KEY) {
  console.log("No OPENROUTER_API_KEY is set, so the real-AI check was skipped.");
  process.exit(0);
}
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await context.addInitScript(({ key, router, model }) => {
  sessionStorage.setItem("nsweb-byok-tab-key", key);
  sessionStorage.setItem("nsweb-byok-model", model);
  sessionStorage.setItem("nsweb-byok-router", router);
}, { key: KEY, router: ROUTER, model: MODEL });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
// Never let the key reach a log: record only where model calls go and their status.
const calls = [];
page.on("response", (response) => {
  if (response.url().startsWith(ROUTER)) calls.push({ path: new URL(response.url()).pathname, status: response.status() });
});

const report = { site: SITE, model: MODEL, turns: [] };
const save = () => writeFileSync(`${OUT}/report.json`, JSON.stringify({ ...report, modelCalls: calls, pageErrors: errors }, null, 2));

/**
 * Sends one message and waits for the planner's run to end. Returns what the visitor saw.
 */
async function ask(text, timeout = 300000) {
  const before = await page.locator("#activity-log li").count();
  await page.fill("#ns-input", text);
  await page.keyboard.press("Enter");
  const started = Date.now();
  await page.waitForFunction((count) => {
    const steps = [...document.querySelectorAll("#activity-log li")].slice(count);
    return steps.some((step) => /Planner/.test(step.textContent) && /(finished|stopped with a problem)/.test(step.textContent));
  }, before, { timeout });
  await page.waitForTimeout(1500);
  const messages = await page.locator("#ns-msgs").innerText();
  const steps = await page.locator("#activity-log li").evaluateAll((items, count) => items.slice(count).map((item) => item.textContent.replace(/\s+/g, " ").trim()), before);
  const turn = {
    request: text,
    seconds: Math.round((Date.now() - started) / 1000),
    summary: await page.locator("#activity-summary").innerText(),
    steps,
    reply: messages.slice(messages.lastIndexOf(text) + text.length).trim(),
    stops: await page.locator("#itinerary .stop").count(),
  };
  report.turns.push(turn);
  save();
  console.log(`\n=== ${text}\n${turn.summary}\n--- reply\n${turn.reply}\n--- steps\n${steps.join("\n")}`);
  return turn;
}

await page.goto(`${SITE}#assistant`);
await page.waitForFunction(() => /live|real|model/i.test(document.querySelector("#ai-mode")?.textContent || ""), null, { timeout: 30000 }).catch(() => {});
report.aiMode = await page.locator("#ai-mode").innerText();
console.log(`AI mode badge: ${report.aiMode}`);

const plan = await ask("I use a wheelchair and noise is hard for me. Plan a Tuesday with lunch.");
await page.screenshot({ path: `${OUT}/1-planned.png`, fullPage: false });
await page.locator("#activity").screenshot({ path: `${OUT}/2-agents.png` }).catch(() => {});

const tired = await ask("It's 11:30 and I'm really tired, I need a break.");
await page.locator("#plan").screenshot({ path: `${OUT}/3-replanned.png` }).catch(() => {});
save();
await browser.close();

// What a judge needs to see from a real model.
assert.match(report.aiMode, new RegExp(MODEL.split("/").pop().split(":")[0], "i"), "the badge names the real model");
assert.ok(calls.some((call) => call.status === 200), "the real model answered");
assert.ok(plan.steps.some((step) => /Tidemark|Kettlewick|Fernbrook/.test(step)), "the planner asked the venues' own agents");
assert.ok(plan.stops > 0 || /Tidemark|Kettlewick|Fernbrook/.test(plan.reply), "the planner proposed a day");
assert.ok(tired.steps.some((step) => /replan/i.test(step)) || /break/i.test(tired.reply), "tiredness led to a replan or a break");
assert.deepEqual(errors, [], "no page errors");
console.log("\nReal-AI check passed.");
