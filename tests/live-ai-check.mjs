// Real-AI check: runs the live site with a real model, through the visitor's own key.
//
// The key comes from a GitHub Actions secret: OTARI_API_KEY (the site's published default
// router and model, run on free hackathon credit) or OPENROUTER_API_KEY (a free model;
// use a key with a credit limit of 0 so nothing can be charged). It is put in the page's
// own tab storage, exactly where "Connect with Otari/OpenRouter" would put it, and is
// never printed.
//
// Usage: OTARI_API_KEY=... node tests/live-ai-check.mjs [site URL] [model]
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const SITE = process.argv[2] || "https://anayamanik34-art.github.io/access-day/";
const OTARI = Boolean(process.env.OTARI_API_KEY);
const KEY = process.env.OTARI_API_KEY || process.env.OPENROUTER_API_KEY || "";
const ROUTER = OTARI ? "https://api.otari.ai/api/v1" : "https://openrouter.ai/api/v1";
let MODEL = process.argv[3] || process.env.AI_MODEL || (OTARI ? "alibaba/qwen3.8-flash" : "");
const OUT = process.env.AI_CHECK_OUT || "ai-check";

if (!KEY) {
  console.log("No OTARI_API_KEY or OPENROUTER_API_KEY is set, so the real-AI check was skipped.");
  process.exit(0);
}

// Free only. On OpenRouter, refuse any model that is not a free variant, and refuse to run
// when the key's account has paid credit it could spend. Nothing here prints the key.
const KEY_URL = "https://openrouter.ai/api/v1/key";
async function keyInfo() {
  const response = await fetch(KEY_URL, { headers: { Authorization: `Bearer ${KEY}` } });
  if (!response.ok) throw new Error(`OpenRouter key check failed: HTTP ${response.status}`);
  const { data } = await response.json();
  return { usage: data.usage ?? null, limit: data.limit ?? null, limit_remaining: data.limit_remaining ?? null, is_free_tier: data.is_free_tier ?? null };
}
/**
 * Find a free OpenRouter model that makes tool calls and answers right now. Free models
 * are often busy (HTTP 429), so try a few, best families first, with a one-token probe
 * that offers one tool. Free models cost nothing, so probes cost nothing.
 */
async function pickFreeModel() {
  const response = await fetch("https://openrouter.ai/api/v1/models");
  const { data } = await response.json();
  const free = data.filter((model) => /:free$/.test(model.id)
    && Number(model.pricing?.prompt) === 0 && Number(model.pricing?.completion) === 0
    && (model.supported_parameters || []).includes("tools"));
  const PREFER = [/gemma-4/, /qwen3/, /gpt-oss/, /llama-3\.3-70b|llama-4/, /glm/, /kimi/, /deepseek/, /mistral/];
  const rank = (id) => { const at = PREFER.findIndex((pattern) => pattern.test(id)); return at < 0 ? PREFER.length : at; };
  free.sort((a, b) => rank(a.id) - rank(b.id) || (b.context_length || 0) - (a.context_length || 0));
  console.log(`Free tool-calling models: ${free.length}. Trying: ${free.slice(0, 6).map((model) => model.id).join(", ")}`);
  for (const model of free.slice(0, 6)) {
    const probe = await fetch(`${ROUTER}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: model.id, max_tokens: 16,
        messages: [{ role: "user", content: "Call the ping tool." }],
        tools: [{ type: "function", function: { name: "ping", description: "Ping.", parameters: { type: "object", properties: {} } } }],
      }),
    });
    console.log(`  ${model.id}: HTTP ${probe.status}`);
    if (probe.ok) return model.id;
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  return "";
}

let usageBefore = null;
if (!OTARI) {
  const info = await keyInfo();
  console.log(`OpenRouter key: free tier ${info.is_free_tier}, limit ${info.limit}, usage $${info.usage}`);
  if (info.is_free_tier === false && !(info.limit === 0 || info.limit_remaining === 0)) {
    console.error("Refusing to run: this key's account has paid credit and the key has no $0 limit. Set the key's credit limit to 0.");
    process.exit(1);
  }
  usageBefore = info.usage;
  if (MODEL && !/:free$/.test(MODEL)) {
    console.error(`Refusing to run ${MODEL}: only free OpenRouter models (ending in :free) are allowed.`);
    process.exit(1);
  }
  if (!MODEL) MODEL = await pickFreeModel();
  if (!MODEL) {
    console.error("No free tool-calling model answered just now. Try again later.");
    process.exit(1);
  }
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

const report = { site: SITE, router: ROUTER, model: MODEL, turns: [] };
console.log(`Router: ${ROUTER}\nModel: ${MODEL}`);
const save = () => writeFileSync(`${OUT}/report.json`, JSON.stringify({ ...report, modelCalls: calls, pageErrors: errors }, null, 2));

/**
 * Sends one message and waits for the planner's run to end. Returns what the visitor saw.
 */
async function ask(text, timeout = 300000) {
  const before = await page.locator("#activity-log li").count();
  await page.fill("#ns-input", text);
  await page.keyboard.press("Enter");
  const started = Date.now();
  // Kettlewick Café is on its own origin: allow the consent card when it appears, and note it.
  const consents = [];
  const allow = setInterval(async () => {
    const card = page.locator('#ns-msgs .ns-consent:has(button[data-d="allow"])').first();
    if (await card.count().catch(() => 0)) {
      consents.push((await card.innerText().catch(() => "")).split("\n")[0]);
      await card.locator('button[data-d="allow"]').click().catch(() => {});
    }
  }, 500);
  await page.waitForFunction((count) => {
    const steps = [...document.querySelectorAll("#activity-log li")].slice(count);
    return steps.some((step) => /Planner/.test(step.textContent) && /(finished|stopped with a problem)/.test(step.textContent));
  }, before, { timeout }).finally(() => clearInterval(allow));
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
    consents,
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

/**
 * Ask, and once more after a minute if the free model was busy (HTTP 429).
 */
async function askPatiently(text) {
  const first = await ask(text);
  if (!/HTTP 429/.test(first.reply)) return first;
  console.log("The free model was busy (HTTP 429). Trying once more in 65 seconds.");
  await page.waitForTimeout(65000);
  return ask(text);
}

const plan = await askPatiently("I use a wheelchair and noise is hard for me. Plan a Tuesday with lunch.");
report.aiModeAfter = await page.locator("#ai-mode").innerText();
console.log(`AI mode badge after the first answer: ${report.aiModeAfter}`);
await page.screenshot({ path: `${OUT}/1-planned.png`, fullPage: false });
await page.locator("#activity").screenshot({ path: `${OUT}/2-agents.png` }).catch(() => {});

const tired = await askPatiently("It's 11:30 and I'm really tired, I need a break.");
await page.locator("#plan").screenshot({ path: `${OUT}/3-replanned.png` }).catch(() => {});
save();
await browser.close();

if (!OTARI) {
  const after = await keyInfo();
  report.usage = { before: usageBefore, after: after.usage };
  save();
  console.log(`OpenRouter usage before $${usageBefore}, after $${after.usage}`);
  assert.equal(after.usage, usageBefore, "the run cost nothing");
}

// What a judge needs to see from a real model.
assert.match(report.aiModeAfter, new RegExp(MODEL.split("/").pop().split(":")[0], "i"), "the badge names the real model");
assert.ok(calls.some((call) => call.status === 200), "the real model answered");
assert.ok(plan.steps.some((step) => /Tidemark|Kettlewick|Fernbrook/.test(step)), "the planner asked the venues' own agents");
assert.ok(plan.stops > 0 || /Tidemark|Kettlewick|Fernbrook/.test(plan.reply), "the planner proposed a day");
assert.ok(tired.steps.some((step) => /replan/i.test(step)) || /break/i.test(tired.reply), "tiredness led to a replan or a break");
assert.deepEqual(errors, [], "no page errors");
console.log("\nReal-AI check passed.");
