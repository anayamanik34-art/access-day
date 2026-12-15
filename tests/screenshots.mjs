// Final competition screenshots, taken on the live site in the guided demo (no AI key),
// so every caption is reproducible by a judge. Usage:
//   node tests/screenshots.mjs <output folder> [planner URL] [café URL]
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
const out = process.argv[2] || "screenshots";
const BASE = process.argv[3] || "https://anayamanik34-art.github.io/access-day/";
const CAFE = process.argv[4] || "https://kettlewick-cafe.github.io/";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
p.on("pageerror", e => console.log("PAGEERR", e.message));
const unstick = (page) => page.locator("#plan").evaluate(el => { el.dataset.s = el.getAttribute("style") || ""; el.style.maxHeight = "none"; el.style.position = "static"; });
const restick = (page) => page.locator("#plan").evaluate(el => el.setAttribute("style", el.dataset.s));

// 1. Landing
await p.goto(BASE); await p.waitForTimeout(1500);
await p.screenshot({ path: `${out}/01-landing.png` });

// Demo flow
await p.goto(`${BASE}?demo=1#assistant`);
await p.waitForFunction(() => document.querySelector("#assistant-status")?.textContent.includes("guided demo"), null, { timeout: 15000 });
await p.fill("#ns-input", "I use a wheelchair and noise is hard for me. Plan a Tuesday with lunch.");
await p.keyboard.press("Enter");
const consent = p.locator("#ns-msgs .ns-consent").filter({ hasText: new URL(CAFE).host });
await consent.waitFor({ timeout: 60000 });
await p.waitForTimeout(500);
await consent.scrollIntoViewIfNeeded();
await p.locator("#assistant").screenshot({ path: `${out}/02-consent-card-second-origin.png` });
await consent.locator('button[data-d="allow"]').click();
await p.waitForFunction(() => document.querySelector("#ns-msgs").innerText.includes("I'm tired"), null, { timeout: 90000 });
await p.waitForTimeout(1000);
await p.evaluate(() => document.querySelector("#planner-root").scrollIntoView());
await p.screenshot({ path: `${out}/03-planned-day.png` });
await p.locator("#activity").screenshot({ path: `${out}/04-agents-at-work.png` });
await unstick(p);
await p.evaluate(() => { document.querySelector("#itinerary .why").open = true; });
await p.locator("#itinerary .stop").first().screenshot({ path: `${out}/05-rating-with-evidence.png` });
await restick(p);
await p.fill("#ns-input", "It's 11:30 and I'm really tired, I need a break.");
await p.keyboard.press("Enter");
await p.waitForFunction(() => !document.querySelector("#replan-changes").hidden && document.querySelector("#changes-list").innerText.includes("Rest break"), null, { timeout: 90000 });
await p.waitForTimeout(800);
await unstick(p);
await p.locator("#plan").screenshot({ path: `${out}/06-replanned-when-tired.png` });
await restick(p);
await p.evaluate(() => { document.querySelector("#venues").scrollIntoView(); document.querySelectorAll("#matrix details").forEach((d, i) => { if (i < 2) d.open = true; }); });
await p.waitForTimeout(400);
await p.screenshot({ path: `${out}/07-ratings-table.png` });

// Café on its own origin
const c = await ctx.newPage(); await c.goto(CAFE); await c.waitForTimeout(1500);
await c.screenshot({ path: `${out}/08-cafe-own-origin.png` });

// Studio
const j = await ctx.newPage(); await j.goto(`${BASE}join.html`); await j.waitForTimeout(1500);
await j.click("text=Kettlewick Café").catch(() => {}); await j.waitForTimeout(800);
await j.evaluate(() => document.querySelector("#studio").scrollIntoView()); await j.screenshot({ path: `${out}/09-onboarding-studio.png` });

// Accessible: high contrast + large text, mobile
const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true });
const mp = await m.newPage(); await mp.addInitScript(() => localStorage.setItem("access-day-display", JSON.stringify({ contrast: "high", text: "large" })));
await mp.goto(BASE); await mp.waitForTimeout(1500);
await mp.screenshot({ path: `${out}/10-mobile-high-contrast.png` });
await browser.close();
console.log("done");
