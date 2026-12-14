// The guided demo's stand-in for an AI model. No AI runs in the demo.
//
// It answers the runtime's chat completion requests with fixed rules, so a visitor or a
// judge with no AI key can see the whole open agentic web flow work: the planner's
// network runs in the browser, it calls each venue's own network, the venue reads its
// published facts through its own tools, the barrier checker checks the day, and the
// planner acts on the page. Every fact it shows comes from a tool result. It writes no
// fact of its own, and it understands only simple requests.
//
// It is stateless: each reply is chosen from the request the runtime sends, the same way
// a real model sees it.

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

/**
 * Words in the visitor's message that point to each access need.
 */
const NEED_WORDS = {
  wheelchair: /wheelchair|scooter|step-?free|rollator/i,
  limited_walking: /can'?t walk|cannot walk|short walk|walk(ing)? (far|long)|limited walking|walking is hard/i,
  needs_rest: /\brest\b|sit down|seating|get tired|tire easily|fatigue|chronic/i,
  changing_room: /changing (room|place)|hoist|changing bench/i,
  low_vision: /blind|low vision|sight|visually|partially sighted/i,
  deaf_hoh: /\bdeaf\b|hard of hearing|hearing loop|\bbsl\b|sign language|hearing aid/i,
  sensory: /noise|noisy|loud|quiet|crowd|autis|sensory|flashing|overwhelm|adhd/i,
  assistance_dog: /\bdog\b|guide dog|assistance animal/i,
  food_needs: /allerg|gluten|coeliac|celiac|vegan|vegetarian|dairy|\bnut|diet/i,
};

/**
 * The venue page topics that answer each access need, most useful first.
 */
const NEED_TOPICS = {
  wheelchair: ["entrance", "getting_around", "toilets"],
  limited_walking: ["arrival", "getting_around", "seating_and_rest"],
  needs_rest: ["seating_and_rest"],
  changing_room: ["toilets"],
  low_vision: ["sight"],
  deaf_hoh: ["hearing"],
  sensory: ["sensory"],
  assistance_dog: ["assistance"],
  food_needs: [],
};

/**
 * Words in a venue's barriers that matter for each access need.
 */
const BARRIER_WORDS = {
  wheelchair: /step|stair|gravel|steep|narrow|slope|wheelchair|lift/i,
  limited_walking: /step|stair|gravel|steep|long|distance|walk|hill/i,
  needs_rest: /seat|bench|rest|stand/i,
  changing_room: /changing|hoist/i,
  low_vision: /dark|dim|print|sight|visual|tactile/i,
  deaf_hoh: /hearing|loop|caption|bsl|audio/i,
  sensory: /loud|noise|noisy|flashing|busy|crowd|music|bright/i,
  assistance_dog: /dog|animal/i,
  food_needs: /allergen|gluten|nut|dairy|vegan|menu|kitchen/i,
};

/**
 * Words in a venue's facts that answer each access need.
 */
const FACT_WORDS = {
  wheelchair: /step-free|level|lift|ramp|wheelchair|accessible toilet|lowered/i,
  limited_walking: /metres|bench|seat|stool|buggy|wheelchair|drop-off|level/i,
  needs_rest: /bench|seat|stool|rest|quiet room/i,
  changing_room: /changing/i,
  low_vision: /large.print|audio|tactile|braille|guide|contrast|sight/i,
  deaf_hoh: /loop|bsl|caption|subtitle|hearing|sign|written/i,
  sensory: /quiet|sound|noise|ear defender|lights? (lower|dim)|sensory|calm|crowd|relaxed/i,
  assistance_dog: /dog|water bowl/i,
  food_needs: /allergen|gluten|vegan|vegetarian|dairy|nut|menu|diet/i,
};

const NEED_NAMES = {
  wheelchair: "wheelchair",
  limited_walking: "short walks",
  needs_rest: "rest",
  changing_room: "changing room",
  low_vision: "low vision",
  deaf_hoh: "hearing",
  sensory: "quiet",
  assistance_dog: "assistance dog",
  food_needs: "food needs",
};

/**
 * The rule-based stand-in model.
 */
export class GuidedModel {
  static TIRED = /\b(tired|exhausted|worn out|wiped|fatigue|need (a )?(break|rest)|sit down|running low|low energy|sore)\b/i;

  /**
   * Choose the next step for one chat completion request.
   *
   * :param body: The OpenAI-style request body: messages and tools.
   * :param now: The date "today" means.
   * :return: {tool, args} to call a tool, or {text} to answer.
   */
  static reply(body, now = new Date()) {
    const tools = (body.tools || []).map((tool) => tool.function?.name);
    const system = body.messages.find((message) => message.role === "system")?.content || "";
    const turn = GuidedModel.currentTurn(body.messages);
    if (tools.includes("website_get_venue_access")) {
      return GuidedModel.venueReply(turn, now);
    }
    if (/You check a draft day/.test(system)) {
      return GuidedModel.checkerReply(turn);
    }
    if (tools.includes("barrier_checker") || tools.includes("website_get_plan")) {
      return GuidedModel.plannerReply(turn, tools, body.messages, now);
    }
    return { text: "The guided demo has no script for this assistant. Add an AI key in AI model settings to try it with a real model." };
  }

  /**
   * The visitor's (or calling agent's) last message and the tool calls since it.
   *
   * :return: {text, results: [{name, args, content, data}]}.
   */
  static currentTurn(messages) {
    let start = 0;
    messages.forEach((message, index) => {
      if (message.role === "user") {
        start = index;
      }
    });
    const text = typeof messages[start]?.content === "string"
      ? messages[start].content
      : (messages[start]?.content || []).map((part) => part.text || "").join(" ");
    const calls = new Map();
    const results = [];
    for (const message of messages.slice(start + 1)) {
      for (const call of message.tool_calls || []) {
        calls.set(call.id, { name: call.function.name, args: GuidedModel.parse(call.function.arguments) });
      }
      if (message.role === "tool") {
        const call = calls.get(message.tool_call_id) || { name: message.name, args: {} };
        results.push({ name: call.name || message.name, args: call.args, content: message.content, data: GuidedModel.toolData(message.content) });
      }
    }
    return { text: text, results: results };
  }

  static parse(text) {
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }

  /**
   * A website tool's result, unwrapped from the runtime's envelope when it has one.
   */
  static toolData(content) {
    const parsed = GuidedModel.parse(content);
    if (parsed && typeof parsed === "object") {
      return parsed.result ?? parsed;
    }
    return null;
  }

  /**
   * A partner network's answer as text.
   */
  static partnerText(result) {
    const parsed = GuidedModel.parse(result.content);
    return (parsed && typeof parsed.text === "string" ? parsed.text : result.content) || "";
  }

  static needsIn(text) {
    return Object.keys(NEED_WORDS).filter((need) => NEED_WORDS[need].test(text));
  }

  static dayIn(text, now) {
    const lower = text.toLowerCase();
    const named = DAYS.find((day) => lower.includes(day));
    if (named) {
      return named;
    }
    const today = (now.getDay() + 6) % 7;
    if (/\btomorrow\b/.test(lower)) {
      return DAYS[(today + 1) % 7];
    }
    if (/\btoday\b/.test(lower)) {
      return DAYS[today];
    }
    if (/weekend/.test(lower)) {
      return "saturday";
    }
    return null;
  }

  static minutes(time) {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  }

  static time(minutes) {
    const rounded = Math.ceil(minutes / 5) * 5;
    return `${String(Math.floor(rounded / 60)).padStart(2, "0")}:${String(rounded % 60).padStart(2, "0")}`;
  }

  // --- A venue's assistant --------------------------------------------------------

  /**
   * A venue's assistant: read the venue's own facts, then answer for the needs and day
   * in the request.
   */
  static venueReply(turn, now) {
    const read = turn.results.find((result) => result.name === "website_get_venue_access");
    if (!read) {
      return { tool: "website_get_venue_access", args: {} };
    }
    const state = read.data;
    if (!state?.venue) {
      return { text: "I could not read this venue's access facts just now. Please check the venue's page." };
    }
    const needs = GuidedModel.needsIn(turn.text);
    const day = GuidedModel.dayIn(turn.text, now);
    const facts = Object.values(state.access || {}).flatMap((topic) => topic.facts || []);
    // Facts from the topics that answer the need, the matching ones first. With no
    // such topic, facts from anywhere that match the need's words.
    const factsFor = (need) => {
      const topical = NEED_TOPICS[need].flatMap((topic) => state.access?.[topic]?.facts || []);
      const matching = (topical.length ? topical : facts).filter((fact) => FACT_WORDS[need].test(fact));
      if (need === "changing_room" || need === "assistance_dog" || !topical.length) {
        return matching.slice(0, 2);
      }
      return [...new Set([...matching, ...topical])].slice(0, 2);
    };
    const lines = [`${state.venue.name} (from its published access facts, last checked ${state.venue.facts_last_checked}):`];
    if (day) {
      const hours = state.venue.opening_hours?.[day];
      lines.push(hours ? `Hours on ${GuidedModel.dayName(day)}: ${hours.open} to ${hours.close}.` : `Hours on ${GuidedModel.dayName(day)}: closed.`);
    }
    if (state.venue.quiet_times) {
      lines.push(`Quiet times: ${state.venue.quiet_times}`);
    }
    lines.push(`Typical visit: ${state.venue.typical_visit_minutes} minutes.`);
    const asked = needs.length ? needs : ["wheelchair"];
    for (const need of asked) {
      const found = factsFor(need);
      lines.push(found.length
        ? `For ${NEED_NAMES[need]}: ${found.join(" ")}`
        : `For ${NEED_NAMES[need]}: the venue publishes nothing on this. Ask the venue before you go.`);
    }
    const all = state.known_barriers || [];
    const barriers = all.filter((barrier) => asked.some((need) => BARRIER_WORDS[need].test(barrier)));
    for (const barrier of barriers) {
      lines.push(`Barrier: ${barrier}`);
    }
    if (all.length > barriers.length) {
      lines.push(`Other barriers listed on its page: ${all.length - barriers.length}.`);
    }
    lines.push(`Page: ${state.venue.page}`);
    return { text: lines.join("\n") };
  }

  // --- The barrier checker ----------------------------------------------------------

  /**
   * The planner's barrier checker: check the timing with website_check_day, then list
   * per stop what each venue said it meets and its barriers.
   */
  static checkerReply(turn) {
    const stops = [...turn.text.matchAll(/STOP (\w+) (\d\d:\d\d)-(\d\d:\d\d)/g)].map((match) => ({ venueId: match[1], start: match[2], end: match[3] }));
    const check = turn.results.find((result) => result.name === "website_check_day");
    if (!check && stops.length) {
      return { tool: "website_check_day", args: { stops: stops } };
    }
    const day = turn.text.match(/^Day: (\w+)/m)?.[1];
    const needIds = (turn.text.match(/^NeedIds: (.*)$/m)?.[1] || "").split(",").map((item) => item.trim()).filter(Boolean);
    const assess = turn.results.find((result) => result.name === "website_assess_venues");
    if (!assess && day) {
      return { tool: "website_assess_venues", args: { day: day, needs: needIds } };
    }
    const result = check?.data || {};
    const lines = [];
    const statusOf = new Map((assess?.data?.venues || []).map((venue) => [venue.venueId, venue]));
    for (const stop of stops) {
      const venue = statusOf.get(stop.venueId);
      if (venue) {
        const perNeed = Object.entries(venue.needs || {}).map(([need, verdict]) => `${NEED_NAMES[need] || need} ${verdict.label}`).join(", ");
        lines.push(`${venue.name}, ${stop.start}-${stop.end}: published status ${venue.label}${perNeed ? ` (${perNeed})` : ""}.`);
      }
    }
    for (const block of turn.text.split(/\n(?=VENUE )/).slice(1)) {
      const name = block.match(/^VENUE ([^\n]+)/)?.[1] || "Venue";
      const unmet = (block.match(/publishes nothing on this/g) || []).length;
      const barriers = (block.match(/^Barrier: .*/gm) || []).length;
      const closed = /: closed\./.test(block);
      lines.push(`${name}: ${closed ? "closed that day" : unmet ? `${unmet} need(s) not answered by the venue` : "every need has a published answer"}; ${barriers} barrier(s) to name.`);
    }
    for (const problem of result.problems || []) {
      lines.push(`Problem: ${problem}`);
    }
    for (const warning of result.warnings || []) {
      lines.push(`Travel: ${warning}`);
    }
    const unsuitable = [...statusOf.values()].filter((venue) => venue.status === "unsuitable" && stops.some((stop) => stop.venueId === venue.venueId));
    for (const venue of unsuitable) {
      lines.push(`Problem: ${venue.name} is Unsuitable from its published facts.`);
    }
    lines.push(result.fits && !unsuitable.length ? "fits: yes" : "fits: no, change the stops above");
    return { text: lines.join("\n") };
  }

  // --- The planner ----------------------------------------------------------------

  /**
   * The planner's front agent.
   */
  static plannerReply(turn, tools, messages, now) {
    const text = turn.text;
    const done = (name) => turn.results.find((result) => result.name === name);
    const onPage = tools.includes("website_get_plan");

    // Display changes.
    const display = GuidedModel.displayChange(text);
    if (display && onPage) {
      const result = done("website_set_display");
      if (!result) {
        return { tool: "website_set_display", args: display };
      }
      return { text: result.data?.ok ? `Done. The page now uses: ${Object.entries(result.data.display).map(([key, value]) => `${key} ${value}`).join(", ")}. You can change it back with the Display menu at the top.` : `The page refused: ${result.data?.reason || "unknown reason"}.` };
    }

    // Read the plan (or the directory, when another site called) first.
    const readName = onPage ? "website_get_plan" : "website_get_directory";
    const read = done(readName);
    if (!read) {
      return { tool: readName, args: {} };
    }
    const state = read.data || {};

    // Start again.
    if (onPage && /\b(clear|start (again|over)|empty)\b/i.test(text)) {
      return done("website_clear_plan") ? { text: "Your itinerary is empty again. Your day and needs are still saved." } : { tool: "website_clear_plan", args: {} };
    }

    // Add the stops proposed in the last reply.
    if (onPage && /\b(add (them|these|it|those|the stops)|yes|sounds good|go ahead|book it in|put (them|it) in)\b/i.test(text)) {
      return GuidedModel.addProposed(turn, messages, state);
    }

    // Tired, or needs a break: replan the rest of the day.
    if (onPage && (state.itinerary || []).length && GuidedModel.TIRED.test(text)) {
      const replanned = done("website_replan_day");
      if (!replanned && !GuidedModel.timeIn(text)) {
        // Without the time, a replan would throw away the part of the day already done.
        return { text: "Sorry to hear that. What time is it now? Say, for example, **It's 13:00 and I'm tired**, and I'll add a break and lighten the rest of the day from then. You can also use **I'm tired now** under Your plan." };
      }
      if (!replanned) {
        const energy = /exhausted|worn out|wiped|no energy|very tired|really tired|running low/i.test(text) || state.comfort?.energy !== "full" ? "low" : "some";
        const args = { energy: energy, break_now: /break|rest|sit down|pause/i.test(text) || /tired|exhausted/i.test(text) };
        const at = GuidedModel.timeIn(text);
        if (at) args.from = at;
        return { tool: "website_replan_day", args: args };
      }
      return { text: GuidedModel.replanReply(replanned.data, "I've lightened the rest of your day.") };
    }

    // Plan a day.
    const day = GuidedModel.dayIn(text, now) || state.visit?.day || null;
    const needs = [...new Set([...GuidedModel.needsIn(text), ...(state.visit?.needs || [])])];
    if (!day) {
      return { text: "Which day would you like to go, and what access needs should I plan around? For example: \"I use a wheelchair and noise is hard for me. Plan a Tuesday with lunch.\"\n\nThis is the guided demo: it follows fixed rules, so keep requests simple. Add an AI key in AI model settings for free-form chat." };
    }
    const visitChanged = day !== state.visit?.day || needs.some((need) => !(state.visit?.needs || []).includes(need));
    if (onPage && visitChanged && !done("website_set_visit")) {
      return { tool: "website_set_visit", args: { day: day, needs: needs } };
    }
    // Needs changed with a day already planned: the page replanned it.
    const saved = done("website_set_visit");
    if (onPage && saved?.data?.replanned && !/\bplan\b/i.test(text)) {
      return { text: GuidedModel.replanReply(saved.data.replanned, `Your needs are saved: ${needs.map((need) => NEED_NAMES[need]).join(", ")}. I replanned the day around them.`) };
    }
    if (!done("website_assess_venues") && tools.includes("website_assess_venues")) {
      return { tool: "website_assess_venues", args: { day: day, needs: needs } };
    }
    const venues = state.venues || [];
    const wanted = GuidedModel.wantedVenues(text, venues);
    for (const venue of wanted) {
      if (!done(venue.ask_with_tool)) {
        const labels = (needs.length ? needs : ["wheelchair"]).map((need) => NEED_NAMES[need]).join(", ");
        return { tool: venue.ask_with_tool, args: { request: `${GuidedModel.dayName(day)} visit. Needs: ${labels}. Met or not, barriers, hours that day, visit length?` } };
      }
    }
    const answers = wanted.map((venue) => ({ venue: venue, text: GuidedModel.partnerText(done(venue.ask_with_tool)) }));
    if (onPage && tools.includes("website_replan_day")) {
      const replanned = done("website_replan_day");
      if (!replanned && !GuidedModel.timeIn(text)) {
        // Without the time, a replan would throw away the part of the day already done.
        return { text: "Sorry to hear that. What time is it now? Say, for example, **It's 13:00 and I'm tired**, and I'll add a break and lighten the rest of the day from then. You can also use **I'm tired now** under Your plan." };
      }
      if (!replanned) {
        const named = wanted.length < venues.length ? { venues: wanted.map((venue) => venue.id) } : {};
        return { tool: "website_replan_day", args: { lunch: !/no lunch/i.test(text), ...named } };
      }
      const planned = replanned.data?.itinerary || [];
      if (!done("barrier_checker") && planned.length && tools.includes("barrier_checker")) {
        return { tool: "barrier_checker", args: { request: [
          `Day: ${day}`,
          `NeedIds: ${needs.join(",")}`,
          `Needs: ${needs.map((need) => NEED_NAMES[need]).join(", ") || "none given"}`,
          ...planned.map((stop) => `STOP ${stop.venueId} ${stop.start}-${stop.end}`),
          ...answers.map((answer) => `VENUE ${answer.venue.name}\n${answer.text}`),
        ].join("\n") } };
      }
      return { text: GuidedModel.dayReply(day, needs, replanned.data, done("website_assess_venues")?.data, answers, done("barrier_checker")) };
    }
    const stops = GuidedModel.schedule(answers, day, state.step_free_routes || []);
    if (!done("barrier_checker") && stops.length && tools.includes("barrier_checker")) {
      const request = [
        `Needs: ${needs.map((need) => NEED_NAMES[need]).join(", ") || "none given"}`,
        ...stops.map((stop) => `STOP ${stop.venue.id} ${stop.start}-${stop.end}`),
        ...answers.map((answer) => `VENUE ${answer.venue.name}\n${answer.text}`),
      ].join("\n");
      return { tool: "barrier_checker", args: { request: request } };
    }
    return { text: GuidedModel.proposal(day, needs, answers, stops, done("barrier_checker"), onPage, state) };
  }

  /**
   * A time of day in the visitor's words, such as "it's 11:30" or "at 2pm".
   */
  static timeIn(text) {
    const match = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i.exec(text.replace(/\b\d+\s*(minutes?|mins?|hours?)\b/gi, ""));
    if (!match || (!match[2] && !match[3])) return null;
    let hours = Number(match[1]);
    if (/pm/i.test(match[3] || "") && hours < 12) hours += 12;
    if (hours > 23) return null;
    return `${String(hours).padStart(2, "0")}:${match[2] || "00"}`;
  }

  /**
   * What a replan changed, for the visitor.
   */
  static replanReply(result, opening) {
    const lines = [opening, ""];
    for (const change of result?.changes || []) lines.push(`- ${typeof change === "string" ? change : change.text}`);
    const said = (result?.changes || []).map((change) => (typeof change === "string" ? change : change.text)).join(" ");
    for (const item of result?.skipped || []) {
      if (!said.includes(item.venueName)) lines.push(`- Left out ${item.venueName}: ${item.reason}`);
    }
    if (!(result?.changes || []).length) lines.push("- Nothing needed to change: the day already fits.");
    lines.push("", "Every rest break is at a place the venue publishes. See **What changed, and why** under Your plan, where you can also undo it.");
    return lines.join("\n");
  }

  /**
   * The planned day, with each venue's published status, barriers and rest breaks.
   */
  static dayReply(day, needs, result, assessed, answers, checker) {
    const statusOf = new Map((assessed?.venues || []).map((venue) => [venue.venueId, venue]));
    const lines = [`**${GuidedModel.dayName(day)} in Larkhaven**, planned around: ${needs.map((need) => NEED_NAMES[need]).join(", ") || "no needs given yet"}. Energy: ${result?.energy || "full"}.`, ""];
    const stops = result?.itinerary || [];
    if (!stops.length) {
      lines.push("No venue fits this day for these needs. Try another day.");
    } else {
      lines.push("| Time | Venue | Status | Barriers and rest |", "| --- | --- | --- | --- |");
      for (const stop of stops) {
        const venue = statusOf.get(stop.venueId);
        const answer = answers.find((item) => item.venue.id === stop.venueId)?.text || "";
        const barriers = (answer.match(/^Barrier: (.*)/gm) || []).map((line) => line.replace(/^Barrier: /, ""));
        const rests = (stop.breaks || []).map((rest) => `Rest ${rest.start}–${rest.end}`);
        const page = (assessed?.venues || []).length ? "" : "";
        lines.push(`| ${stop.start}–${stop.end} | ${stop.venueName}${page} | ${venue ? venue.label : "Unknown"} | ${[...barriers, ...rests].join(" · ").replace(/\|/g, "/") || "None listed"} |`);
      }
    }
    for (const item of result?.skipped || []) {
      lines.push("", `Left out **${item.venueName}**: ${item.reason}`);
    }
    if (checker) {
      lines.push("", `**Barrier check:** ${GuidedModel.partnerText(checker).replace(/\n/g, " · ")}`);
    }
    lines.push("", "It's on your plan now, with the evidence for every rating. Say **It's 13:00 and I'm tired** or **I need a break at 11:30** and I'll replan the rest from that time.");
    return lines.join("\n");
  }

  static displayChange(text) {
    const change = {};
    if (/(bigger|larger|large|increase).{0,20}(text|font|letters)|(text|font).{0,20}(bigger|larger)/i.test(text)) {
      change.text = /much|even|larger|largest/i.test(text) ? "larger" : "large";
    }
    if (/(smaller|normal|standard).{0,12}(text|font)/i.test(text)) {
      change.text = "standard";
    }
    if (/high contrast|more contrast|contrast/i.test(text)) {
      change.contrast = /(no|less|normal|standard).{0,8}contrast/i.test(text) ? "standard" : "high";
    }
    if (/motion|animation|moving/i.test(text)) {
      change.motion = "reduced";
    }
    if (/spacing|dyslexi|space between/i.test(text)) {
      change.spacing = "wide";
    }
    return Object.keys(change).length ? change : null;
  }

  /**
   * The venues to ask: the ones the visitor names, or all of them, in a sensible order.
   */
  static wantedVenues(text, venues) {
    const lower = text.toLowerCase();
    const named = venues.filter((venue) => lower.includes(venue.name.toLowerCase().split(" ")[0]) || lower.includes(venue.id.split("_")[1]));
    const wantsFood = /lunch|café|cafe|coffee|eat|food|cake/.test(lower);
    let chosen = named.length ? named : venues;
    if (named.length && wantsFood && !named.some((venue) => venue.id === "kettlewick_cafe")) {
      chosen = [...named, ...venues.filter((venue) => venue.id === "kettlewick_cafe")];
    }
    const order = ["tidemark_museum", "kettlewick_cafe", "fernbrook_gardens"];
    return [...chosen].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  }

  /**
   * Fit the venues into the day: open venues only, inside their hours, each for its
   * typical visit, with the step-free travel time and 10 minutes spare between them.
   */
  static schedule(answers, day, routes) {
    const stops = [];
    let clock = GuidedModel.minutes("10:00");
    let previous = null;
    for (const answer of answers) {
      const hours = answer.text.match(/Hours on \w+: (\d\d:\d\d) to (\d\d:\d\d)/);
      if (!hours) {
        continue;
      }
      const length = Number(answer.text.match(/Typical visit: (\d+) minutes/)?.[1] || 60);
      if (previous) {
        const route = routes.find((item) => item.between.includes(previous) && item.between.includes(answer.venue.id));
        clock += (route?.minutes || 15) + 10;
      }
      // Lunch at the café starts at noon at the earliest.
      if (answer.venue.id === "kettlewick_cafe") {
        clock = Math.max(clock, GuidedModel.minutes("12:00"));
      }
      const start = Math.max(clock, GuidedModel.minutes(hours[1]));
      const end = Math.min(start + length, GuidedModel.minutes(hours[2]));
      if (end - start < 30) {
        continue;
      }
      stops.push({ venue: answer.venue, start: GuidedModel.time(start), end: GuidedModel.time(end), answer: answer.text });
      clock = GuidedModel.minutes(GuidedModel.time(end));
      previous = answer.venue.id;
    }
    return stops;
  }

  static proposal(day, needs, answers, stops, checker, onPage, state) {
    const lines = [`**${GuidedModel.dayName(day)} in Larkhaven**, planned around: ${needs.map((need) => NEED_NAMES[need]).join(", ") || "no needs given yet"}.`, ""];
    const closed = answers.filter((answer) => /: closed\./.test(answer.text)).map((answer) => answer.venue.name);
    if (!stops.length) {
      lines.push("None of the venues you asked about is open long enough that day. Try another day.");
      return lines.join("\n");
    }
    lines.push("| Time | Venue | What the venue says | Barriers |", "| --- | --- | --- | --- |");
    for (const stop of stops) {
      const met = (stop.answer.match(/^For [^:]+: .*/gm) || []).map((line) => line.replace(/\|/g, "/")).join(" ");
      const barriers = (stop.answer.match(/^Barrier: (.*)/gm) || []).map((line) => line.replace(/^Barrier: /, "").replace(/\|/g, "/")).join(" ");
      lines.push(`| ${stop.start}–${stop.end} | [${stop.venue.name}](${stop.venue.page}) | ${met} | ${barriers || "None listed"} |`);
    }
    if (closed.length) {
      lines.push("", `Closed that day: ${closed.join(", ")}.`);
    }
    if (checker) {
      lines.push("", `**Barrier check:** ${GuidedModel.partnerText(checker).replace(/\n/g, " · ")}`);
    }
    lines.push("", onPage
      ? "Say **add them** to put these stops in your plan. You can then add it to your calendar or print it."
      : `You can save and print this plan at ${state.planner_page || "the Access Day planner"}.`);
    return lines.join("\n");
  }

  /**
   * Add the stops from the planner's last proposal table, one per step.
   */
  static addProposed(turn, messages, state) {
    const lastProposal = [...messages].reverse().find((message) => message.role === "assistant" && /\| Time \| Venue \|/.test(message.content || ""));
    if (!lastProposal) {
      return { text: "There is no proposed day to add yet. Tell me the day and your needs first." };
    }
    const rows = [...lastProposal.content.matchAll(/^\| (\d\d:\d\d)–(\d\d:\d\d) \| \[([^\]]+)\]\([^)]*\) \| ([^|]*) \| ([^|]*) \|$/gm)];
    const added = turn.results.filter((result) => result.name === "website_add_stop");
    const existing = new Set((state.itinerary || []).map((stop) => `${stop.venueId}|${stop.start}`));
    for (const row of rows) {
      const venue = (state.venues || []).find((item) => item.name === row[3]);
      if (!venue || existing.has(`${venue.id}|${row[1]}`) || added.some((result) => result.args?.venueId === venue.id && result.args?.start === row[1])) {
        continue;
      }
      const barrier = row[5].trim() === "None listed" ? "" : `Barrier: ${row[5].trim()} `;
      let summary = `${barrier}${row[4].trim()}`;
      if (summary.length > 400) {
        summary = `${summary.slice(0, 399).replace(/\s+\S*$/, "")}…`;
      }
      return { tool: "website_add_stop", args: { venueId: venue.id, start: row[1], end: row[2], accessSummary: summary } };
    }
    const refused = added.filter((result) => result.data && result.data.ok === false);
    return { text: refused.length
      ? `I added what I could. The page refused: ${refused.map((result) => result.data.reason).join(" ")}`
      : "Added to your plan. Use **Add to calendar**, **Copy as text** or **Print** under Your plan." };
  }

  static dayName(day) {
    return `${day[0].toUpperCase()}${day.slice(1)}`;
  }
}
