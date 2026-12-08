// The guided demo: try Access Day with no AI key.
//
// Open any Access Day page with ?demo=1. This module then answers the runtime's model
// requests in the browser with the rule-based stand-in in guided-model.js, instead of
// sending them to an AI provider. Everything else is real: the runtime, the agent
// networks, the venue networks called as partners, their tools and the site actions.
// Nothing is sent anywhere, and no key or saved AI setup is read or changed.
import { GuidedModel } from "./guided-model.js";

/**
 * The demo's router address. It is never contacted: the page answers it itself.
 */
export const DEMO_ORIGIN = "https://guided-demo.access-day.invalid";
export const DEMO_ROUTER = `${DEMO_ORIGIN}/v1`;
export const DEMO_MODEL = "access-day-guided-demo";

/**
 * Switch the guided demo on and off, and serve its model.
 */
export class DemoMode {
  /**
   * Whether this page was opened in demo mode.
   */
  static active() {
    return typeof location !== "undefined" && new URLSearchParams(location.search).get("demo") === "1";
  }

  /**
   * The settings to pass to the runtime's boot(): the demo router, model and a stand-in
   * key, so the runtime starts without a real one. Empty when the demo is off.
   */
  static bootOptions() {
    if (!DemoMode.active()) {
      return {};
    }
    DemoMode.install();
    return { byokKey: "guided-demo-no-key", router: DEMO_ROUTER, model: DEMO_MODEL };
  }

  /**
   * Answer requests to the demo router in the page. Every other request goes out as
   * usual.
   */
  static install() {
    if (DemoMode.installed) {
      return;
    }
    DemoMode.installed = true;
    const realFetch = globalThis.fetch.bind(globalThis);
    globalThis.fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input?.url || String(input);
      if (!url.startsWith(DEMO_ORIGIN)) {
        return realFetch(input, init);
      }
      // The runtime looks for a site manifest at the router's origin. There is none.
      if (!url.startsWith(DEMO_ROUTER)) {
        return new Response("Not found", { status: 404 });
      }
      if (!url.endsWith("/chat/completions")) {
        return new Response(JSON.stringify({ data: [{ id: DEMO_MODEL }] }), { headers: { "content-type": "application/json" } });
      }
      const body = JSON.parse(init?.body || "{}");
      // A short pause, so each step shows in "Agents working for you".
      await new Promise((resolve) => setTimeout(resolve, 350));
      return new Response(DemoMode.stream(GuidedModel.reply(body)), { headers: { "content-type": "text/event-stream" } });
    };
    DemoMode.showBanner();
  }

  /**
   * Turn one reply into the OpenAI-style event stream the runtime reads.
   */
  static stream(reply) {
    const events = [];
    if (reply.tool) {
      const id = `demo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      events.push({ model: DEMO_MODEL, choices: [{ index: 0, delta: { role: "assistant", tool_calls: [{ index: 0, id: id, type: "function", function: { name: reply.tool, arguments: JSON.stringify(reply.args) } }] } }] });
      events.push({ model: DEMO_MODEL, choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }] });
    } else {
      events.push({ model: DEMO_MODEL, choices: [{ index: 0, delta: { role: "assistant", content: reply.text } }] });
      events.push({ model: DEMO_MODEL, choices: [{ index: 0, delta: {}, finish_reason: "stop" }] });
    }
    return events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("") + "data: [DONE]\n\n";
  }

  /**
   * Say plainly, above the chat, that no AI runs in the demo, and how to leave it.
   */
  static showBanner() {
    const host = document.querySelector("#assistant-status");
    if (!host || document.querySelector(".demo-banner")) {
      return;
    }
    const banner = document.createElement("div");
    banner.className = "demo-banner";
    const title = document.createElement("strong");
    title.textContent = "Guided demo, no AI key needed. ";
    const words = document.createElement("span");
    words.textContent = "A simple rule-based stand-in replaces the AI model, so keep requests simple. The agent networks, the venue calls, every tool and every fact are real. ";
    const leave = document.createElement("a");
    const url = new URL(location.href);
    url.searchParams.delete("demo");
    leave.href = url.href;
    leave.textContent = "Leave the demo and use your own AI model";
    banner.append(title, words, leave);
    host.before(banner);
  }

  /**
   * A link to this page in demo mode.
   */
  static demoHref() {
    const url = new URL(location.href);
    url.searchParams.set("demo", "1");
    url.hash = "assistant";
    return url.href;
  }
}

DemoMode.installed = false;
