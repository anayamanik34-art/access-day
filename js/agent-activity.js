// "Agents at work": a live view of the agents collaborating on the visitor's day.
//
// It listens to the official runtime's trace bus (every agent start, model call, tool
// call, partner call and answer) and shows, in plain words, which agent is doing what,
// who asked whom, and what each answered or decided. It only reads the trace: it never
// changes what the agents do. The step list is the accessible equivalent of the picture.

/**
 * Plain names for the agents the planner works with. Venue agents are keyed by their
 * network name, because each venue publishes its own network.
 */
const AGENTS = {
  access_day_planner: { name: "Access Day planner", role: "Front agent: plans your day and talks to you", front: true },
  barrier_checker: { name: "Barrier checker", role: "Planner's own agent: checks times, travel and every need" },
  tidemark_museum: { name: "Tidemark Museum", role: "The museum's own agent network", venue: true },
  kettlewick_cafe: { name: "Kettlewick Café", role: "The café's own agent network", venue: true },
  fernbrook_gardens: { name: "Fernbrook Gardens", role: "The garden's own agent network", venue: true },
};

/**
 * What each website action means, as a step in the log.
 */
const ACTIONS = {
  website_get_plan: "read your plan on the page",
  website_set_visit: "saved your day and access needs",
  website_replan_day: "replanned the day",
  website_assess_venues: "checked each venue's published access facts",
  website_add_stop: "added a stop to your plan",
  website_remove_stop: "removed a stop",
  website_clear_plan: "cleared the itinerary",
  website_get_directory: "read the planner's public directory",
  website_check_day: "checked the times and step-free travel",
  website_set_display: "changed the page display for you",
  website_get_venue_access: "read its own published access facts",
  website_show_access_topic: "opened an access topic on its page",
};

const clip = (text, length = 160) => {
  const flat = String(text || "").replace(/\s+/g, " ").trim();
  return flat.length > length ? `${flat.slice(0, length - 1)}…` : flat;
};

/**
 * The live view. One per page.
 */
export class AgentActivity {
  /**
   * :param trace: The runtime's trace bus (an EventTarget with "event" events).
   * :param options.venueTools: Map of partner tool name to venue network name.
   */
  constructor(trace, { venueTools = {} } = {}) {
    this.graph = document.querySelector("#activity-graph");
    this.log = document.querySelector("#activity-log");
    this.summary = document.querySelector("#activity-summary");
    this.live = document.querySelector("#activity-live");
    this.countEl = document.querySelector("#activity-count");
    this.venueTools = venueTools;
    this.spans = new Map(); // agent span id -> agent key
    this.toolTarget = new Map(); // tool span id -> agent key it calls
    this.nodes = new Map();
    this.steps = 0;
    this.startedAt = null;
    this.stats = { tools: 0, models: 0, answers: 0, agents: new Set() };
    for (const [key, info] of Object.entries(AGENTS)) {
      this.nodes.set(key, this.makeNode(key, info));
    }
    this.graph.replaceChildren(...this.nodes.values());
    trace.addEventListener("event", (event) => {
      try {
        this.handle(event.detail);
      } catch (error) {
        console.error("Agents at work could not show a step", error);
      }
    });
  }

  makeNode(key, info) {
    const node = document.createElement("li");
    node.className = `agent-node${info.front ? " agent-node-front" : ""}${info.venue ? " agent-node-venue" : ""}`;
    node.dataset.agent = key;
    node.dataset.state = "idle";
    const name = document.createElement("p");
    name.className = "agent-name";
    const dot = document.createElement("span");
    dot.className = "agent-dot";
    dot.setAttribute("aria-hidden", "true");
    name.append(dot, info.name);
    const role = document.createElement("p");
    role.className = "agent-role";
    role.textContent = info.role;
    const state = document.createElement("span");
    state.className = "agent-state";
    state.textContent = "Idle";
    const doing = document.createElement("p");
    doing.className = "agent-doing";
    doing.textContent = "Waiting to be asked.";
    const count = document.createElement("p");
    count.className = "agent-count";
    count.dataset.tools = "0";
    count.textContent = "";
    const box = document.createElement("div");
    box.append(name, role);
    node.append(box, state, doing, count);
    return node;
  }

  /**
   * Set an agent's state and what it is doing.
   */
  setNode(key, state, doing) {
    const node = this.nodes.get(key);
    if (!node) return;
    node.dataset.state = state;
    node.querySelector(".agent-state").textContent = { idle: "Idle", working: "Working", waiting: "Waiting for you", done: "Done", error: "Problem" }[state] || state;
    if (doing) node.querySelector(".agent-doing").textContent = doing;
  }

  bump(key) {
    const count = this.nodes.get(key)?.querySelector(".agent-count");
    if (!count) return;
    const tools = Number(count.dataset.tools) + 1;
    count.dataset.tools = String(tools);
    count.textContent = `${tools} action${tools === 1 ? "" : "s"} this turn`;
  }

  /**
   * Which agent a trace event belongs to.
   */
  agentKey(event) {
    if (event.kind === "agent") {
      return event.network && event.network !== "access_day_planner" ? event.network : event.agent;
    }
    return this.spans.get(event.parent) || null;
  }

  name(key) {
    return AGENTS[key]?.name || key;
  }

  /**
   * Add one step to the log, and announce the important ones.
   */
  addStep(kind, actor, text, detail = "", announce = false) {
    this.steps += 1;
    const item = document.createElement("li");
    item.className = `log-${kind}`;
    const time = document.createElement("span");
    time.className = "log-time";
    const seconds = this.startedAt ? ((performance.now() - this.startedAt) / 1000).toFixed(1) : "0.0";
    time.textContent = `+${seconds}s`;
    const who = document.createElement("span");
    who.className = "log-actor";
    who.textContent = actor;
    item.append(time, who, ` ${text}`);
    if (detail) {
      const extra = document.createElement("span");
      extra.className = "log-detail";
      extra.textContent = detail;
      item.append(extra);
    }
    this.log.append(item);
    this.log.scrollTop = this.log.scrollHeight;
    this.countEl.textContent = `(${this.steps} step${this.steps === 1 ? "" : "s"})`;
    if (announce) {
      this.say(`${actor} ${text}`);
    }
  }

  say(text) {
    if (this.live.textContent !== text) {
      this.live.textContent = text;
    }
    this.summary.textContent = text;
  }

  handle(event) {
    const phase = event.phase;
    if (event.kind === "run" && phase === "start") {
      for (const key of this.nodes.keys()) {
        this.setNode(key, "idle", "Waiting to be asked.");
        const count = this.nodes.get(key).querySelector(".agent-count");
        count.dataset.tools = "0";
        count.textContent = "";
      }
      this.startedAt = performance.now();
      this.stats = { tools: 0, models: 0, answers: 0, agents: new Set() };
      this.addStep("you", "You", "asked the planner.", clip(event.input, 200), false);
      this.say("The planner is working on your message.");
      return;
    }
    if (event.kind === "run" && phase === "end") {
      for (const [key, node] of this.nodes) {
        if (node.dataset.state === "working" || node.dataset.state === "waiting") this.setNode(key, "done");
      }
      const seconds = this.startedAt ? ((performance.now() - this.startedAt) / 1000).toFixed(1) : "?";
      const text = `Done in ${seconds}s: ${this.stats.agents.size} agent${this.stats.agents.size === 1 ? "" : "s"} worked together, with ${this.stats.tools} action${this.stats.tools === 1 ? "" : "s"} and ${this.stats.answers} answer${this.stats.answers === 1 ? "" : "s"} between agents.`;
      this.addStep("decision", "Planner", event.status === "error" ? "stopped with a problem." : "finished.", text);
      this.say(text);
      return;
    }
    if (event.kind === "agent") {
      const key = this.agentKey(event);
      if (phase === "start") {
        this.spans.set(event.id, key);
        this.stats.agents.add(key);
        this.setNode(key, "working", "Thinking…");
        if (AGENTS[key]?.venue) this.say(`${this.name(key)}'s own agent is answering.`);
      } else if (phase === "end") {
        const doing = this.nodes.get(key)?.querySelector(".agent-doing");
        const idle = doing && /…$/.test(doing.textContent);
        this.setNode(key, event.status === "error" ? "error" : "done", event.status === "error" ? `Stopped: ${clip(event.error, 120)}` : idle ? "Finished its part." : undefined);
      }
      return;
    }
    if (event.kind === "model_call") {
      const key = this.agentKey(event);
      if (phase === "start") {
        this.stats.models += 1;
        this.setNode(key, "working", "Thinking…");
      } else if (phase === "end" && event.status === "error") {
        this.setNode(key, "error", `The AI model call failed: ${clip(event.error, 120)}`);
        this.addStep("error", this.name(key), "could not reach the AI model.", clip(event.error, 200), true);
      }
      return;
    }
    if (event.kind === "tool" && phase === "start") {
      const key = this.agentKey(event);
      this.stats.tools += 1;
      this.bump(key);
      const tool = event.tool || "";
      const venue = this.venueTools[tool];
      if (venue) {
        this.toolTarget.set(event.id, venue);
        this.setNode(key, "working", `Asking ${this.name(venue)}…`);
        this.setNode(venue, "waiting", "Loading its published network…");
        this.addStep("venue", this.name(key), `asked ${this.name(venue)}'s own agent:`, clip(event.args?.request, 200), true);
      } else if (tool === "barrier_checker") {
        this.toolTarget.set(event.id, "barrier_checker");
        this.setNode(key, "working", "Asking the barrier checker…");
        this.addStep("decision", this.name(key), "asked the barrier checker to check the draft day.", clip(event.args?.request, 200), true);
      } else if (ACTIONS[tool]) {
        this.setNode(key, "working", `${ACTIONS[tool][0].toUpperCase()}${ACTIONS[tool].slice(1)}…`);
        const args = event.args && Object.keys(event.args).length ? clip(JSON.stringify(event.args), 160) : "";
        const decision = ["website_replan_day", "website_add_stop", "website_set_visit"].includes(tool);
        this.addStep(decision ? "decision" : "tool", this.name(key), `${ACTIONS[tool]}.`, args, decision);
      } else if (tool !== "render_cruse") {
        this.addStep("tool", this.name(key), `used ${tool}.`);
      }
      return;
    }
    if (event.kind === "tool" && phase === "end" && event.status === "error") {
      this.addStep("error", this.name(this.agentKey(event)), `could not finish ${event.tool}.`, clip(event.error, 200), true);
      return;
    }
    if (event.kind === "remote_fetch" && phase === "end") {
      const venue = event.network;
      if (AGENTS[venue]) {
        this.setNode(venue, "working", "Network loaded. Running in your browser…");
        this.addStep("venue", this.name(venue), "network loaded from the venue's own site and started in your browser.", event.url || "");
      }
      return;
    }
    if (event.kind === "consent") {
      if (event.decision === "declined") {
        this.addStep("error", "You", "declined a call to another site.", event.peerOrigin || "");
      }
      return;
    }
    if (event.kind === "agent_result") {
      const key = event.network && event.network !== "access_day_planner" ? event.network : event.agent;
      if (key === "access_day_planner") {
        this.addStep("decision", "Planner", "replied to you.", clip(event.text, 200));
        return;
      }
      this.stats.answers += 1;
      if (key === "barrier_checker") {
        const fits = /fits:\s*(yes|no)/i.exec(event.text || "");
        const verdict = fits ? `Verdict: the day ${fits[1].toLowerCase() === "yes" ? "fits" : "needs changes"}.` : "Sent its check.";
        this.setNode(key, "done", verdict);
        this.addStep("decision", "Barrier checker", verdict, clip(event.text, 240), true);
      } else {
        const short = String(event.text || "").replace(/^[^\n:]*\(from its published[^)]*\):\s*/i, "");
        this.setNode(key, "done", `Answered from its own facts: ${clip(short, 70)}`);
        this.addStep("venue", this.name(key), "answered from its published facts:", clip(event.text, 240), true);
      }
    }
  }
}
