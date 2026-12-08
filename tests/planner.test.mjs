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
    const url = `https://anayamanik34-art.github.io/access-day/venues/${VENUE_FOLDERS[venue.id]}/${venue.id}`;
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
