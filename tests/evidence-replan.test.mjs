// Tests for the evidence-backed ratings (Open Access Facts 0.2 assessor), the replanner,
// the planner's replan and undo, and the venue join check.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assessVenue, KNOWN_NEEDS, coverage } from "../tools/access-facts/assess.mjs";
import { validateAccessFacts } from "../tools/access-facts/validate.mjs";
import { joinCheck } from "../tools/access-facts/join-check.mjs";
import { planDay, ENERGY } from "../js/replanner.js";
import { VENUES, ROUTES, DAYS } from "../js/planner-data.js";
import { Planner } from "../js/planner.js";

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url)));
const docs = Object.fromEntries(VENUES.map((venue) => [venue.id, read(venue.facts)]));
const venues = VENUES.map((venue) => ({ ...venue, doc: docs[venue.id] }));
const allText = (doc) => [
  ...Object.values(doc.topics).flatMap((topic) => topic.facts),
  ...doc.known_barriers,
  doc.venue.quiet_times,
];
const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

test("every rating quotes only the venue's own published words, for every need and day", () => {
  for (const venue of venues) {
    const published = allText(venue.doc);
    for (const day of DAYS) {
      const result = assessVenue(venue.doc, { needs: KNOWN_NEEDS, day });
      for (const [need, verdict] of Object.entries(result.needs)) {
        assert.ok(["suitable", "conditional", "unsuitable", "unknown"].includes(verdict.status));
        for (const item of verdict.evidence) {
          assert.ok(published.includes(item.text), `${venue.id} ${need}: "${item.text}" is published`);
        }
        if (verdict.status !== "unknown") {
          assert.ok(verdict.evidence.length > 0, `${venue.id} ${need} ${verdict.status} has evidence`);
        }
      }
    }
  }
});

test("the four statuses come from the facts", () => {
  const cafe = assessVenue(docs.kettlewick_cafe, { needs: ["changing_room", "wheelchair", "food_needs"], day: "tuesday" });
  assert.equal(cafe.needs.changing_room.status, "unsuitable");
  assert.ok(cafe.needs.changing_room.evidence.some((item) => /No changing room with a hoist/.test(item.text)));
  assert.equal(cafe.needs.wheelchair.status, "conditional", "a step with a ramp on request");
  assert.equal(cafe.needs.food_needs.status, "conditional", "food needs are always a check to make");
  const museum = assessVenue(docs.tidemark_museum, { needs: ["changing_room", "food_needs"], day: "monday" });
  assert.equal(museum.needs.changing_room.status, "suitable");
  assert.equal(museum.needs.food_needs.status, "unknown", "the museum publishes nothing on food");
  assert.deepEqual(museum.needs.food_needs.evidence, []);
  assert.equal(museum.status, "unsuitable", "closed on Monday");
  assert.match(museum.closedReason, /Closed on Monday/);
});

test("a missing or broken feature is Unknown, never assumed", () => {
  const doc = structuredClone(docs.tidemark_museum);
  delete doc.features.changing_place_hoist;
  assert.equal(assessVenue(doc, { needs: ["changing_room"] }).needs.changing_room.status, "unknown");
  const broken = structuredClone(docs.tidemark_museum);
  broken.features.changing_place_hoist.evidence = ["toilets.9"];
  assert.equal(validateAccessFacts(broken).ok, false, "the validator refuses a pointer to nothing");
  assert.equal(assessVenue(broken, { needs: ["changing_room"] }).needs.changing_room.status, "unknown", "the assessor ignores it");
  assert.ok(coverage(doc).missing.includes("changing_place_hoist"));
});

test("the replanner leaves out unsuitable venues and says why", () => {
  const result = planDay({ venues, routes: ROUTES, day: "saturday", needs: ["changing_room"], energy: "full", lunch: true });
  assert.deepEqual(result.stops.map((stop) => stop.venueId), ["tidemark_museum"]);
  for (const skipped of result.skipped) {
    assert.equal(skipped.status, "unsuitable");
    assert.match(skipped.reason, /No changing room with a hoist/);
  }
});

test("every planned day fits hours, travel and published facts, for every energy", () => {
  for (const day of DAYS) {
    for (const energy of Object.keys(ENERGY)) {
      for (const needs of [["wheelchair", "sensory"], ["needs_rest"], ["low_vision", "assistance_dog"]]) {
        const result = planDay({ venues, routes: ROUTES, day, needs, energy, lunch: true });
        assert.ok(result.stops.length <= ENERGY[energy].maxStops);
        for (const stop of result.stops) {
          const hours = docs[stop.venueId].venue.opening_hours[day];
          assert.ok(hours, `${stop.venueId} is open on ${day}`);
          assert.ok(stop.start >= hours.open && stop.end <= hours.close, `${stop.venueId} ${stop.start}-${stop.end} inside ${hours.open}-${hours.close}`);
          for (const rest of stop.breaks) {
            assert.ok(allText(docs[stop.venueId]).includes(rest.where), "a rest break names a published rest spot");
            assert.ok(rest.start >= stop.start && rest.end <= stop.end);
          }
        }
        if (result.stops.length) {
          const check = Planner.checkDay({ stops: result.stops });
          assert.equal(check.fits, true, `${day} ${energy} ${needs}: ${check.warnings.concat(check.problems).join(" ")}`);
        }
      }
    }
  }
});

test("a sensory need uses published quiet times and avoids published busy times", () => {
  const result = planDay({ venues, routes: ROUTES, day: "tuesday", needs: ["sensory"], energy: "full", lunch: true });
  const museum = result.stops.find((stop) => stop.venueId === "tidemark_museum");
  assert.equal(museum.start, "10:00", "the museum's relaxed opening");
  assert.ok(museum.why.some((line) => /relaxed opening/.test(line)));
  const cafe = result.stops.find((stop) => stop.venueId === "kettlewick_cafe");
  assert.ok(!(minutes(cafe.start) < minutes("14:00") && minutes(cafe.end) > minutes("12:00")), "the café avoids 12:00 to 14:00");
});

test("less energy means shorter visits, fewer stops and more rest", () => {
  const full = planDay({ venues, routes: ROUTES, day: "sunday", needs: ["needs_rest"], energy: "full", lunch: true });
  const low = planDay({ venues, routes: ROUTES, day: "sunday", needs: ["needs_rest"], energy: "low", lunch: true });
  assert.ok(low.stops.length < full.stops.length);
  assert.ok(low.stops.some((stop) => stop.venueId === "kettlewick_cafe"), "a seated stop is kept when energy is low");
  const length = (stop) => minutes(stop.end) - minutes(stop.start);
  const museumFull = full.stops.find((stop) => stop.venueId === "tidemark_museum");
  const museumLow = low.stops.find((stop) => stop.venueId === "tidemark_museum");
  if (museumFull && museumLow) assert.ok(length(museumLow) < length(museumFull));
});

test("replanning from a time keeps the morning and adds a break at the published rest spot", () => {
  const morning = planDay({ venues, routes: ROUTES, day: "tuesday", needs: ["wheelchair"], energy: "full", lunch: true });
  const now = morning.stops[0];
  const middle = `${String(Math.floor((minutes(now.start) + 40) / 60)).padStart(2, "0")}:${String((minutes(now.start) + 40) % 60).padStart(2, "0")}`;
  const after = planDay({ venues, routes: ROUTES, day: "tuesday", needs: ["wheelchair"], energy: "low", lunch: true, from: middle, breakNow: true, current: morning.stops });
  assert.equal(after.stops[0].venueId, now.venueId);
  assert.equal(after.stops[0].start, now.start, "the morning stays");
  assert.equal(after.stops[0].breaks[0].start, middle, "the break starts now");
  assert.ok(allText(docs[now.venueId]).includes(after.stops[0].breaks[0].where));
  assert.ok(after.changes.some((change) => change.kind === "break"));
});

test("the planner replans when needs change, explains it and can undo", async () => {
  await Planner.loadFacts();
  const planner = new Planner();
  planner.setVisit({ day: "saturday", needs: ["wheelchair"] });
  const first = planner.replan({});
  assert.equal(first.ok, true);
  assert.ok(planner.stops.length >= 2);
  const saved = planner.setVisit({ needs: ["wheelchair", "changing_room"] });
  assert.ok(saved.replanned, "changing needs replans the day");
  assert.deepEqual(planner.stops.map((stop) => stop.venueId), ["tidemark_museum"]);
  assert.ok(saved.replanned.changes.some((text) => /Removed/.test(text)));
  const state = planner.getState();
  assert.equal(state.suitability.find((venue) => venue.venueId === "kettlewick_cafe").status, "unsuitable");
  planner.undoReplan();
  assert.ok(planner.stops.length >= 2, "undo puts the day back");
  assert.equal(planner.replan({ energy: "tired" }).ok, false, "bad energy is refused");
  assert.equal(new Planner().replan({}).ok, false, "a day is needed first");
});

test("the join check passes the venues and fails a broken site", async () => {
  for (const folder of ["tidemark-museum", "kettlewick-cafe", "fernbrook-gardens"]) {
    const result = await joinCheck(new URL(`../venues/${folder}/`, import.meta.url).pathname);
    assert.equal(result.ok, true, result.results.map((item) => item.message).join("\n"));
  }
  const broken = await joinCheck(new URL("../tools/", import.meta.url).pathname);
  assert.equal(broken.ok, false);
});

test("a partly published need is Unknown, not Unsuitable", () => {
  const cafe = structuredClone(docs.kettlewick_cafe);
  delete cafe.features.captions_or_written;
  delete cafe.features.sign_language;
  assert.equal(assessVenue(cafe, { needs: ["deaf_hoh"], day: "tuesday" }).needs.deaf_hoh.status, "unknown", "no hearing loop alone does not prove there is no written alternative");
  const plan = planDay({ venues: venues.map((venue) => (venue.id === "kettlewick_cafe" ? { ...venue, doc: cafe } : venue)), routes: ROUTES, day: "tuesday", needs: ["deaf_hoh"], energy: "full", lunch: true });
  assert.ok(!plan.skipped.some((item) => item.venueId === "kettlewick_cafe" && item.status === "unsuitable"));

  const vision = structuredClone(docs.kettlewick_cafe);
  vision.features.large_print_or_braille.value = false;
  vision.features.audio_or_read_aloud.value = false;
  delete vision.features.tactile;
  assert.equal(assessVenue(vision, { needs: ["low_vision"] }).needs.low_vision.status, "unknown");

  const entrance = structuredClone(docs.kettlewick_cafe);
  delete entrance.features.ramp_on_request;
  assert.equal(assessVenue(entrance, { needs: ["wheelchair"] }).needs.wheelchair.status, "unknown", "a step with no word on a ramp is Unknown");
});

test("turning lunch off leaves out the meal stop", () => {
  const plan = planDay({ venues, routes: ROUTES, day: "tuesday", needs: ["needs_rest"], energy: "full", lunch: false });
  assert.ok(!plan.stops.some((stop) => stop.venueId === "kettlewick_cafe"));
  assert.ok(plan.skipped.some((item) => item.venueId === "kettlewick_cafe" && /lunch/.test(item.reason)));
});

test("cutting a stop short drops its later rest breaks", () => {
  const day = planDay({ venues, routes: ROUTES, day: "tuesday", needs: ["needs_rest"], energy: "low", lunch: true });
  const stop = day.stops.find((item) => (item.breaks || []).length);
  assert.ok(stop, "a planned stop has a rest break");
  const cut = minutes(stop.breaks[0].start) - 5;
  const from = `${String(Math.floor(cut / 60)).padStart(2, "0")}:${String(cut % 60).padStart(2, "0")}`;
  assert.ok(cut > minutes(stop.start));
  const after = planDay({ venues, routes: ROUTES, day: "tuesday", needs: ["needs_rest"], energy: "low", lunch: true, from, current: day.stops });
  const kept = after.stops.find((item) => item.venueId === stop.venueId);
  assert.equal(kept.end, from);
  assert.ok((kept.breaks || []).every((item) => minutes(item.start) < cut && minutes(item.end) <= cut), "no break after the visitor has left");
});
