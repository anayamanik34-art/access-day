// Node tests for the planner's own rules and the venue pages' actions.
// Run from the repository root: node --test "tests/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Planner } from "../js/planner.js";
import { VENUES } from "../js/planner-data.js";
import { VenuePage, TOPICS } from "../shared/venue-page.js";
import { VenueActions } from "../shared/venue-actions.js";

const VENUE_FOLDERS = {
  tidemark_museum: "tidemark-museum",
  kettlewick_cafe: "kettlewick-cafe",
  fernbrook_gardens: "fernbrook-gardens",
};

test("a stop needs a day first, and the plan refuses overlaps without changing", () => {
  const planner = new Planner();
  assert.equal(planner.addStop({ venueId: "tidemark_museum", start: "10:00", end: "11:00" }).field, "day");
  assert.equal(planner.setVisit({ day: "tuesday", needs: ["wheelchair"] }).ok, true);
  assert.equal(planner.addStop({ venueId: "tidemark_museum", start: "10:00", end: "11:00" }).ok, true);
  const version = planner.version;
  const clash = planner.addStop({ venueId: "kettlewick_cafe", start: "10:30", end: "11:30" });
  assert.equal(clash.ok, false);
  assert.match(clash.reason, /overlaps Tidemark Museum/);
  assert.equal(planner.version, version, "a refusal changes nothing");
  assert.equal(planner.stops.length, 1);
});

test("the plan refuses bad times, unknown venues and unknown needs", () => {
  const planner = new Planner();
  planner.setVisit({ day: "friday" });
  assert.equal(planner.addStop({ venueId: "nowhere", start: "10:00", end: "11:00" }).field, "venueId");
  assert.equal(planner.addStop({ venueId: "kettlewick_cafe", start: "9:00", end: "11:00" }).field, "start");
  assert.equal(planner.addStop({ venueId: "kettlewick_cafe", start: "11:00", end: "10:00" }).field, "end");
  assert.equal(planner.setVisit({ needs: ["flying"] }).field, "needs");
  assert.equal(planner.setVisit({ day: "someday" }).field, "day");
});

test("stops stay in time order and a short gap gets a step-free travel warning", () => {
  const planner = new Planner();
  planner.setVisit({ day: "saturday" });
  planner.addStop({ venueId: "fernbrook_gardens", start: "13:00", end: "15:00", accessSummary: "" });
  const result = planner.addStop({ venueId: "tidemark_museum", start: "10:00", end: "12:50", accessSummary: "" });
  assert.deepEqual(result.itinerary.map((stop) => stop.venueId), ["tidemark_museum", "fernbrook_gardens"]);
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /about 18 minutes/);
  assert.equal(planner.removeStop("stop-2").ok, true);
  assert.equal(planner.removeStop("stop-2").ok, false);
  assert.deepEqual(planner.clearStops().itinerary, []);
});

test("the plan state lists every venue with the partner tool the planner agent uses", () => {
  const state = new Planner().getState();
  const hocon = readFileSync(new URL("../access_day_planner.hocon", import.meta.url), "utf8");
  for (const venue of state.venues) {
    assert.ok(hocon.includes(venue.ask_with_tool), `${venue.ask_with_tool} is named in the planner's instructions`);
    const url = venue.id === "kettlewick_cafe"
      ? "https://kettlewick-cafe.github.io/kettlewick_cafe"
      : `https://anayamanik34-art.github.io/access-day/venues/${VENUE_FOLDERS[venue.id]}/${venue.id}`;
    assert.ok(hocon.includes(`"${url}"`), `${url} is a partner of the planner`);
  }
  assert.equal(state.venues.length, VENUES.length);
});

for (const [id, folder] of Object.entries(VENUE_FOLDERS)) {
  test(`${folder}: the read returns every topic, and the write opens one`, async () => {
    const { VENUE } = await import(`../venues/${folder}/js/venue-data.js`);
    assert.equal(VENUE.id, id);
    const page = new VenuePage(VENUE, "https://example.test/");
    const state = VenueActions.readAction(page).execute({});
    assert.deepEqual(Object.keys(state.access), TOPICS);
    for (const topic of TOPICS) {
      assert.ok(state.access[topic].facts.length > 0, `${topic} has facts`);
    }
    assert.ok(state.known_barriers.length > 0, "every venue names its barriers");
    const shown = VenueActions.showTopicAction(page).execute({ topic: "hearing" });
    assert.equal(shown.ok, true);
    assert.equal(page.getState().topic_on_show, "hearing");
    assert.equal(page.showTopic("parking").ok, false);
  });

  test(`${folder}: the bridge shares only the public read, with every site`, async () => {
    const registered = [];
    const { registerActions } = await import(`../venues/${folder}/bridge/bridge-actions.js`);
    registerActions({ register: (definition) => registered.push(definition) });
    assert.deepEqual(registered.map((action) => action.name), ["get_venue_access"]);
    assert.equal(registered[0].effect, "read");
    assert.deepEqual(registered[0].callerOrigins, ["*"]);
  });
}

test("check_day reports overlaps, unknown venues and tight travel without changing a plan", () => {
  const result = Planner.checkDay({ stops: [
    { venueId: "fernbrook_gardens", start: "12:00", end: "14:00" },
    { venueId: "tidemark_museum", start: "10:00", end: "11:50" },
    { venueId: "nowhere", start: "15:00", end: "16:00" },
  ] });
  assert.equal(result.ok, true);
  assert.deepEqual(result.stops.map((stop) => stop.venueId), ["tidemark_museum", "fernbrook_gardens"]);
  assert.equal(result.travel[0].minutes, 18);
  assert.equal(result.travel[0].tight, true);
  assert.match(result.warnings[0], /Only 10 minutes/);
  assert.match(result.problems[0], /Stop 3/);
  assert.equal(result.fits, false);
  const good = Planner.checkDay({ stops: [
    { venueId: "tidemark_museum", start: "10:00", end: "11:30" },
    { venueId: "kettlewick_cafe", start: "12:00", end: "13:00" },
  ] });
  assert.equal(good.fits, true);
  assert.equal(Planner.checkDay({ stops: [] }).ok, false);
});

test("the plan exports as text and as a calendar file on the next visit day", () => {
  const planner = new Planner();
  assert.equal(planner.toCalendar(), "", "no file without a day and a stop");
  planner.setVisit({ day: "tuesday", needs: ["wheelchair"] });
  planner.addStop({ venueId: "tidemark_museum", start: "10:00", end: "11:30", accessSummary: "Step-free, with lifts; quiet before 11." });
  planner.addStop({ venueId: "kettlewick_cafe", start: "12:00", end: "13:00", accessSummary: "" });
  // Tuesday 8 December 2026 counts as the next Tuesday on that day.
  assert.equal(Planner.nextDate("tuesday", new Date(2026, 11, 8)).getDate(), 8);
  assert.equal(Planner.nextDate("monday", new Date(2026, 11, 8)).getDate(), 14);
  const ics = planner.toCalendar(new Date(2026, 11, 8));
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.match(ics, /DTSTART:20261208T100000/);
  assert.match(ics.replace(/\r\n /g, ""), /Step-free\\, with lifts\\; quiet/);
  for (const line of ics.split("\r\n")) {
    assert.ok(Buffer.byteLength(line) <= 75, `line too long: ${line}`);
  }
  const text = planner.toText();
  assert.match(text, /Tuesday/);
  assert.match(text, /about 12 min step-free/);
});

test("display preferences accept only known values", async () => {
  const { DisplayPrefs } = await import("../shared/display-prefs.js");
  assert.equal(DisplayPrefs.check({ text: "large", contrast: "high" }).ok, true);
  assert.equal(DisplayPrefs.check({ text: "huge" }).field, "text");
  assert.equal(DisplayPrefs.check({ colour: "pink" }).ok, false);
  const result = DisplayPrefs.set({ motion: "reduced" });
  assert.equal(result.ok, true);
  assert.equal(result.display.motion, "reduced");
  assert.equal(result.display.text, "standard");
});

test("the planner's bridge shares only public reads, with every site", async () => {
  const manifest = JSON.parse(readFileSync(new URL("../agent-manifest.json", import.meta.url)));
  const bridgeManifest = JSON.parse(readFileSync(new URL("../bridge/agent-manifest.json", import.meta.url)));
  assert.equal(bridgeManifest.actions.module, "./bridge-actions.js");
  const { registerActions } = await import("../bridge/bridge-actions.js");
  const shared = [];
  registerActions({ register: (action) => shared.push(action) });
  assert.deepEqual(shared.map((action) => action.name).sort(), ["assess_venues", "check_day", "get_directory"]);
  for (const action of shared) {
    assert.equal(action.effect, "read");
    assert.equal(action.availability, "bridge");
    assert.deepEqual(action.callerOrigins, ["*"]);
    assert.ok(manifest.actions.agentTools.includes(action.name), `${action.name} is in agentTools`);
  }
  const directory = await shared.find((action) => action.name === "get_directory").execute({});
  assert.equal(directory.venues.length, 3);
  assert.ok(directory.venues.every((venue) => /^(https|file):\/\/.+\/[a-z_]+$/.test(venue.network)), "each venue has a network address");
});

test("every planner agentTools name is registered by the page", async () => {
  const manifest = JSON.parse(readFileSync(new URL("../agent-manifest.json", import.meta.url)));
  const { registerActions } = await import("../site-actions.js");
  const names = [];
  registerActions({ register: (action) => names.push(action.name) });
  assert.deepEqual([...names].sort(), [...manifest.actions.agentTools].sort());
});

test("the guided demo's venue answer uses only the venue's own facts", async () => {
  const { GuidedModel } = await import("../demo/guided-model.js");
  const { VENUE } = await import("../venues/tidemark-museum/js/venue-data.js");
  const page = new VenuePage(VENUE, "https://example.test/museum/");
  const request = { messages: [
    { role: "system", content: "You are the assistant on Tidemark Museum." },
    { role: "user", content: "Tuesday visit. Needs: wheelchair, quiet." },
  ], tools: [{ function: { name: "website_get_venue_access" } }] };
  assert.deepEqual(GuidedModel.reply(request), { tool: "website_get_venue_access", args: {} });
  request.messages.push(
    { role: "assistant", content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "website_get_venue_access", arguments: "{}" } }] },
    { role: "tool", tool_call_id: "c1", content: JSON.stringify({ status: "succeeded", result: page.getState() }) },
  );
  const answer = GuidedModel.reply(request).text;
  assert.match(answer, /Hours on Tuesday: 10:00 to 17:00/);
  const facts = Object.values(VENUE.topics).flatMap((topic) => topic.facts).concat(VENUE.barriers);
  for (const line of answer.split("\n").filter((text) => text.startsWith("Barrier: "))) {
    assert.ok(facts.includes(line.slice(9)), `barrier comes from the venue: ${line}`);
  }
});

test("the guided demo understands display requests and schedules inside opening hours", async () => {
  const { GuidedModel } = await import("../demo/guided-model.js");
  assert.deepEqual(GuidedModel.displayChange("Make the text bigger and use high contrast"), { text: "large", contrast: "high" });
  assert.equal(GuidedModel.displayChange("Plan my Tuesday"), null);
  const venues = Planner.directory().venues;
  const answers = [
    { venue: venues[0], text: "Hours on Monday: closed." },
    { venue: venues[1], text: "Hours on Monday: 08:00 to 16:00.\nTypical visit: 45 minutes." },
  ];
  const stops = GuidedModel.schedule(answers, "monday", Planner.directory().step_free_routes);
  assert.deepEqual(stops.map((stop) => [stop.venue.id, stop.start, stop.end]), [["kettlewick_cafe", "12:00", "12:45"]]);
});
