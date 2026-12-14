// Accessibility check for every Access Day page, with axe-core and Playwright.
//
// An access planner has to be accessible itself, so this fails on any WCAG 2.2 A or AA
// violation axe can find. It checks each page in the states a visitor sees:
//   1. first visit, with no AI key (the settings panel is open);
//   2. with a key set and every section opened (the chat is showing);
//   3. on a 320 px wide screen, where nothing may scroll sideways (WCAG 1.4.10 Reflow);
//   4. the planner with a planned and replanned day (badges, evidence, rest breaks, what
//      changed), with every section open, in standard and high contrast, and at 320 px.
//
// It needs a local copy running (node scripts/serve-local.mjs ...). No real AI key is used.
//
// Usage: node tests/a11y-check.mjs [http://127.0.0.1:8080/access-day/]
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const BASE = process.argv[2] || "http://127.0.0.1:8080/access-day/";
const PAGES = {
  planner: "",
  "tidemark-museum": "venues/tidemark-museum/",
  "kettlewick-cafe": "venues/kettlewick-cafe/",
  "fernbrook-gardens": "venues/fernbrook-gardens/",
  "venue onboarding studio": "join.html",
};
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const TEST_PROFILE = {
  version: 1,
  selectedId: "test",
  updatedAt: "2026-01-01T00:00:00.000Z",
  profiles: [{ id: "test", name: "Test", key: "otk_test_only", model: "alibaba/qwen3.8-flash", router: "https://api.otari.ai/api/v1", runner: false, updatedAt: "2026-01-01T00:00:00.000Z" }],
};

/**
 * Run axe on the page and return one line per violation.
 */
async function axe(page, label) {
  const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return result.violations.map((violation) => {
    const where = violation.nodes.slice(0, 3).map((node) => node.target.join(" ")).join(" | ");
    return `${label}: ${violation.id} (${violation.impact}, ${violation.nodes.length} element${violation.nodes.length === 1 ? "" : "s"}) ${violation.help}. At: ${where}`;
  });
}

/**
 * Open a page and wait for the assistant to finish booting.
 */
async function open(context, path) {
  const page = await context.newPage();
  await page.goto(`${BASE}${path}`);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(500);
  return page;
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const problems = [];

// 1. First visit: no key.
const fresh = await browser.newContext();
for (const [name, path] of Object.entries(PAGES)) {
  const page = await open(fresh, path);
  problems.push(...await axe(page, `${name}, no key`));
  await page.close();
}
await fresh.close();

// 2. With a key, every <details> open.
const keyed = await browser.newContext({ reducedMotion: "reduce" });
await keyed.route("https://api.otari.ai/**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [{ id: "alibaba/qwen3.8-flash" }] }) }));
await keyed.addInitScript((profile) => localStorage.setItem("nsweb-byok-profiles-v1", JSON.stringify(profile)), TEST_PROFILE);
for (const [name, path] of Object.entries(PAGES)) {
  const page = await open(keyed, path);
  await page.evaluate(() => document.querySelectorAll("details").forEach((details) => { details.open = true; }));
  problems.push(...await axe(page, `${name}, with key, all sections open`));
  await page.close();
}
await keyed.close();

// 3. Reflow at 320 CSS pixels.
const narrow = await browser.newContext({ viewport: { width: 320, height: 640 } });
for (const [name, path] of Object.entries(PAGES)) {
  const page = await open(narrow, path);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 1) {
    problems.push(`${name}, 320 px wide: the page scrolls sideways by ${overflow} px (WCAG 1.4.10 Reflow).`);
  }
  problems.push(...await axe(page, `${name}, 320 px wide`));
  await page.close();
}
await narrow.close();

/**
 * Plan a day on the planner page with its own controls, then replan it with a break.
 */
async function planned(context) {
  const page = await open(context, "");
  await page.click("#visit-details summary");
  await page.selectOption("#visit-day", "tuesday");
  for (const need of ["wheelchair", "sensory", "needs_rest", "changing_room"]) {
    await page.check(`input[name=need][value=${need}]`);
  }
  await page.click("#visit-form button[type=submit]");
  await page.waitForFunction(() => document.querySelector("#matrix table"));
  await page.click("#plan-day");
  await page.waitForSelector("#itinerary .stop");
  await page.click("#during-day summary");
  await page.fill("#now-time", "11:00");
  await page.click("#break-now");
  await page.evaluate(() => document.querySelectorAll("details").forEach((details) => { details.open = true; }));
  return page;
}

// 4. A planned day, in standard and high contrast, and at 320 px.
const planning = await browser.newContext({ reducedMotion: "reduce" });
const plannedPage = await planned(planning);
problems.push(...await axe(plannedPage, "planner, planned day, all sections open"));
await plannedPage.evaluate(() => { document.documentElement.dataset.contrast = "high"; });
problems.push(...await axe(plannedPage, "planner, planned day, high contrast"));
await planning.close();
const planningNarrow = await browser.newContext({ viewport: { width: 320, height: 640 }, reducedMotion: "reduce" });
const narrowPlanned = await planned(planningNarrow);
const narrowOverflow = await narrowPlanned.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
if (narrowOverflow > 1) {
  problems.push(`planner, planned day, 320 px wide: the page scrolls sideways by ${narrowOverflow} px (WCAG 1.4.10 Reflow).`);
}
problems.push(...await axe(narrowPlanned, "planner, planned day, 320 px wide"));
await planningNarrow.close();
await browser.close();

if (problems.length) {
  console.log(problems.join("\n"));
  console.log(`\nAccessibility check FAILED with ${problems.length} problem(s).`);
  process.exit(1);
}
console.log(`Accessibility check passed: ${Object.keys(PAGES).length} pages in 3 states each, plus a planned day in 3 more, WCAG 2.2 A and AA rules.`);
