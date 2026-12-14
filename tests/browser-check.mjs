// End-to-end browser check for Access Day, with a scripted stand-in for the AI provider.
//
// It needs a local copy running (node scripts/serve-local.mjs ...) and Playwright with
// Chrome. No real AI key is used: requests to the default router are answered by a small
// scripted model in this file, which follows the same steps a real model would.
//
// Usage: node tests/browser-check.mjs [http://127.0.0.1:8080/access-day/]
import assert from "node:assert/strict";
import { chromium } from "playwright";

const BASE = process.argv[2] || "http://127.0.0.1:8080/access-day/";
const ROUTER = "https://api.otari.ai/api/v1";
const MUSEUM_TOOL = "access_day_venues_tidemark_museum_tidemark_museum";

/**
 * Turn one scripted reply into the OpenAI-style event stream the runtime reads.
 */
function sse(reply) {
  const events = [];
  if (reply.tool) {
    events.push({ choices: [{ index: 0, delta: { role: "assistant", tool_calls: [{ index: 0, id: `call_${Date.now()}`, type: "function", function: { name: reply.tool, arguments: JSON.stringify(reply.args) } }] } }] });
    events.push({ choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }] });
  } else {
    events.push({ choices: [{ index: 0, delta: { role: "assistant", content: reply.text } }] });
    events.push({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] });
  }
  return events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("") + "data: [DONE]\n\n";
}

/**
 * The scripted model. It looks at which tools it was offered to know which agent is
 * running, and at the tool results so far to pick its next step.
 */
function scriptedReply(body, log) {
  const tools = (body.tools || []).map((tool) => tool.function?.name);
  const results = body.messages.filter((message) => message.role === "tool");
  const last = results[results.length - 1]?.content || "";
  if (tools.includes("website_get_venue_access")) {
    log.push("venue");
    if (!results.length) {
      return { tool: "website_get_venue_access", args: {} };
    }
    const facts = JSON.parse(last);
    const state = facts.result || facts;
    return { text: `Met for wheelchair users. ${state.access.entrance.facts[0]} Barrier: ${state.known_barriers[0]} Open Tuesday ${state.venue.opening_hours.tuesday.open} to ${state.venue.opening_hours.tuesday.close}.` };
  }
  const system = body.messages.find((message) => message.role === "system")?.content || "";
  if (/You check a draft day/.test(system)) {
    log.push("checker");
    if (!results.length) {
      return { tool: "website_check_day", args: { stops: [{ venueId: "tidemark_museum", start: "10:00", end: "11:30" }] } };
    }
    const check = JSON.parse(last);
    return { text: `Tidemark Museum 10:00-11:30: wheelchair met. fits: ${(check.result || check).fits ? "yes" : "no"}` };
  }
  if (tools.includes("barrier_checker")) {
    log.push("planner");
    const steps = [
      { tool: "website_get_plan", args: {} },
      { tool: "website_set_visit", args: { day: "tuesday", needs: ["wheelchair", "sensory"] } },
      { tool: MUSEUM_TOOL, args: { request: "Tuesday visit. Wheelchair user; noise is hard. Met? Barriers? Hours? Visit length?" } },
    ];
    if (results.length < steps.length) {
      return steps[results.length];
    }
    // The museum's answer is the third tool result.
    let answer = results[2].content;
    try {
      answer = JSON.parse(answer).text || answer;
    } catch {
      // A plain-text reply is used as it is.
    }
    answer = answer.slice(0, 380);
    const later = [
      { tool: "barrier_checker", args: { request: "Needs: wheelchair, quiet. STOP tidemark_museum 10:00-11:30. Museum said: step-free entrance." } },
      { tool: "website_add_stop", args: { venueId: "tidemark_museum", start: "10:00", end: "11:30", accessSummary: answer } },
      { tool: "website_set_display", args: { text: "large", contrast: "high" } },
    ];
    if (results.length < steps.length + later.length) {
      return later[results.length - steps.length];
    }
    return { text: "Your Tuesday starts at Tidemark Museum from 10:00 to 11:30, during its relaxed opening. I made the text larger with high contrast." };
  }
  return { text: "No script for this agent." };
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const context = await browser.newContext();
const errors = [];
const modelLog = [];
await context.route(`${ROUTER}/**`, async (route) => {
  const request = route.request();
  if (!request.url().endsWith("/chat/completions")) {
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [{ id: "alibaba/qwen3.8-flash" }] }) });
  }
  const reply = scriptedReply(JSON.parse(request.postData()), modelLog);
  return route.fulfill({ status: 200, contentType: "text/event-stream", headers: { "access-control-allow-origin": "*" }, body: sse(reply) });
});
await context.addInitScript(() => {
  localStorage.setItem("nsweb-byok-profiles-v1", JSON.stringify({
    version: 1,
    selectedId: "test",
    updatedAt: new Date().toISOString(),
    profiles: [{ id: "test", name: "Test", key: "otk_test_only", model: "alibaba/qwen3.8-flash", router: "https://api.otari.ai/api/v1", runner: false, updatedAt: new Date().toISOString() }],
  }));
});

// 1. Each venue page renders its facts, and a topic button opens its section.
for (const slug of ["tidemark-museum", "kettlewick-cafe", "fernbrook-gardens"]) {
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${slug}: ${error.message}`));
  await page.goto(`${BASE}venues/${slug}/`);
  await page.waitForSelector("#access-topics details");
  assert.equal(await page.locator("#access-topics details").count(), 9, `${slug} shows 9 topics`);
  assert.ok(await page.locator("#barrier-list li").count() > 0, `${slug} lists barriers`);
  await page.click("[data-topic-link=toilets]");
  assert.equal(await page.locator("#topic-toilets").getAttribute("open"), "", `${slug} opens the toilets topic`);
  await page.waitForFunction(() => document.querySelector("#assistant-status").textContent.includes("connected"), null, { timeout: 15000 });
  console.log(`ok venue page ${slug}`);
  await page.close();
}

// 2. The planner's own forms work.
const planner = await context.newPage();
planner.on("pageerror", (error) => errors.push(`planner: ${error.message}`));
planner.on("console", (message) => { if (message.type() === "error") errors.push(`planner console: ${message.text()}`); });
await planner.goto(BASE);
await planner.waitForFunction(() => document.querySelector("#assistant-status").textContent.includes("connected"), null, { timeout: 15000 });
console.log("ok planner assistant connected");
assert.deepEqual(await planner.evaluate(() => {
  const list = document.querySelector("#ns-msgs");
  return [list.getAttribute("tabindex"), list.getAttribute("role"), list.getAttribute("aria-label")];
}), ["0", "log", "Conversation"], "the chat list is a named log keyboard users can scroll");

// 3. Ask the planner. It saves the visit, asks the museum's own network (which reads the
// museum's facts through the museum's bridge), and adds a stop with the museum's answer.
await planner.fill("#ns-input", "I use a wheelchair and noise is hard for me. Plan a Tuesday at the museum.");
await planner.keyboard.press("Enter");
await planner.waitForSelector("#itinerary .stop", { timeout: 60000 });
const stop = await planner.locator("#itinerary .stop").first().innerText();
assert.match(stop, /10:00 – 11:30/);
assert.match(stop, /Tidemark Museum/);
assert.match(stop, /automatic doors/, "the stop carries a fact the museum's network read from the museum's own data");
assert.match(await planner.locator("#plan-summary").innerText(), /Tuesday/);
await planner.waitForFunction(() => document.querySelector("#ns-msgs").innerText.includes("relaxed opening"), null, { timeout: 30000 });
assert.ok(modelLog.includes("venue"), "the museum's agent ran in this browser");
assert.ok(modelLog.includes("checker"), "the planner's barrier checker ran");
console.log("ok planner asked the museum network and added the stop");
const display = await planner.evaluate(() => ({ text: document.documentElement.dataset.text, contrast: document.documentElement.dataset.contrast }));
assert.deepEqual(display, { text: "large", contrast: "high" }, "the assistant changed the page's display");
console.log("ok planner changed the display for the visitor");

// 4. The plan can leave the page: a calendar file and a print view.
assert.ok(await planner.locator("#plan-actions").isVisible(), "export buttons show once there is a stop");
const [download] = await Promise.all([planner.waitForEvent("download"), planner.click("#download-plan")]);
assert.match(download.suggestedFilename(), /^access-day-tuesday\.ics$/);
const ics = await (await download.createReadStream()).toArray();
assert.match(Buffer.concat(ics).toString(), /SUMMARY:Tidemark Museum/);
await planner.emulateMedia({ media: "print" });
assert.equal(await planner.locator("#assistant").isVisible(), false, "print shows only the plan");
await planner.emulateMedia({ media: "screen" });
console.log("ok plan exports as a calendar file and prints on its own");

// 5. The Display menu works by keyboard-free clicks too, and resets.
await planner.click(".display-menu summary");
await planner.click("text=Back to standard");
assert.equal(await planner.evaluate(() => document.documentElement.dataset.text), "standard");
console.log("ok display menu resets to standard");
console.log(`  stop: ${stop.replace(/\s+/g, " ")}`);

// 6. The guided demo runs the whole flow with no AI key and no request to any provider.
const demoContext = await browser.newContext();
const outside = [];
demoContext.on("request", (request) => {
  if (!request.url().startsWith(new URL(BASE).origin)) {
    outside.push(request.url());
  }
});
const demo = await demoContext.newPage();
demo.on("pageerror", (error) => errors.push(`demo: ${error.message}`));
await demo.goto(`${BASE}?demo=1`);
await demo.waitForFunction(() => document.querySelector("#assistant-status").textContent.includes("guided demo"), null, { timeout: 15000 });
assert.ok(await demo.locator(".demo-banner").isVisible(), "the demo says plainly that no AI runs");
await demo.fill("#ns-input", "I use a wheelchair and noise is hard for me. Plan a Tuesday with lunch.");
await demo.keyboard.press("Enter");
await demo.waitForFunction(() => document.querySelector("#ns-msgs").innerText.includes("add them"), null, { timeout: 60000 });
const proposal = await demo.locator("#ns-msgs").innerText();
assert.match(proposal, /automatic doors/, "the demo's answer carries the museum's own facts");
assert.match(proposal, /Barrier check:.*fits: yes/s);
await demo.fill("#ns-input", "Yes, add them");
await demo.keyboard.press("Enter");
await demo.waitForFunction(() => document.querySelectorAll("#itinerary .stop").length === 3, null, { timeout: 60000 });
assert.deepEqual(outside, [], "the demo sends nothing off the site");
console.log("ok guided demo planned and added a day with no AI key");
await demoContext.close();

await planner.screenshot({ path: process.env.SCREENSHOT || "/tmp/access-day-planner.png", fullPage: true });
await browser.close();
const real = errors.filter((text) => !/favicon/.test(text));
assert.deepEqual(real, [], `no page errors:\n${real.join("\n")}`);
console.log("All browser checks passed.");
