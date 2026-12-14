// The Access Day planner page: the visitor's day, their access needs and the itinerary.
//
// The page's own forms and the assistant's website_* tools call the same methods, so
// both follow one set of rules. index.html loads this module, and site-actions.js
// imports it by the same URL, so they share one Planner.
import { VENUES, NEEDS, DAYS, ROUTES } from "./planner-data.js";
import { assessVenue, STATUS_INFO, NEED_NAMES } from "../tools/access-facts/assess.mjs";
import { planDay, ENERGY } from "./replanner.js";

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * The planner's state and operations. Nothing leaves the visitor's browser except what
 * the assistant sends to the visitor's own AI provider.
 */
export class Planner {
  constructor() {
    this.day = null;
    this.needs = [];
    this.notes = "";
    this.stops = [];
    this.nextStopNumber = 1;
    this.version = 0;
    this.lastMessage = "";
    // How the visitor feels today, which shapes visit lengths and rest breaks.
    this.comfort = { energy: "full", lunch: true };
    // The last replan: what changed and why, and the plan before it, for Undo.
    this.lastReplan = null;
    this.undoSnapshot = null;
  }

  // --- Venues' published Open Access Facts --------------------------------------------

  /**
   * Load every venue's published access-facts.json once. The planner reads the venue's
   * own published file, never a copy, so the badges always match the venue's page.
   *
   * :return: A map of venue id to its document (or null when it could not be read).
   */
  static loadFacts() {
    if (!Planner.factsPromise) {
      Planner.factsPromise = Promise.all(VENUES.map(async (venue) => {
        const url = new URL(venue.facts, Planner.siteBase());
        try {
          let text;
          if (url.protocol === "file:") {
            const { readFile } = await import("node:fs/promises");
            text = await readFile(url, "utf8");
          } else {
            const response = await fetch(url);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            text = await response.text();
          }
          return [venue.id, JSON.parse(text)];
        } catch (error) {
          console.error(`Could not read ${venue.name}'s access facts`, error);
          return [venue.id, null];
        }
      })).then((entries) => {
        Planner.facts = Object.fromEntries(entries);
        return Planner.facts;
      });
    }
    return Planner.factsPromise;
  }

  /**
   * Assess each venue for the given needs and day, from its published facts.
   *
   * :param day: A day id, or null.
   * :param needs: Need ids.
   * :param withEvidence: Include the venue's quoted words for each verdict.
   * :return: A list, one per venue, in directory order.
   */
  static assess(day, needs, withEvidence = true) {
    return VENUES.map((venue) => {
      const doc = Planner.facts?.[venue.id];
      if (!doc) {
        return { venueId: venue.id, name: venue.name, status: "unknown", label: "Unknown", summary: "This venue's published access facts could not be read just now.", needs: {} };
      }
      const result = assessVenue(doc, { needs, day });
      const out = {
        venueId: venue.id,
        name: venue.name,
        status: result.status,
        label: STATUS_INFO[result.status].label,
        summary: result.summary,
        open: result.open,
        hours: result.hours,
        facts_last_checked: result.lastChecked,
        facts_url: new URL(venue.facts, Planner.siteBase()).href,
        needs: {},
      };
      for (const [need, verdict] of Object.entries(result.needs)) {
        out.needs[need] = { status: verdict.status, label: STATUS_INFO[verdict.status].label, reason: verdict.reason };
        if (withEvidence) {
          out.needs[need].evidence = verdict.evidence.map((item) => `${item.title}: ${item.text}`);
        }
        if (verdict.advice) {
          out.needs[need].advice = verdict.advice;
        }
      }
      return out;
    });
  }

  /**
   * The assessment for this visitor's day and needs.
   */
  assessments(withEvidence = true) {
    return Planner.assess(this.day, this.needs, withEvidence);
  }

  /**
   * Plan or replan the day around the visitor's needs, energy and preferences, and show
   * what changed and why. The visitor can undo it.
   *
   * :param args: {energy, from, breakNow, lunch, venues}. from is "HH:MM" to keep the
   *   day so far and replan the rest; leave it out to plan the whole day.
   * :return: {ok, itinerary, changes, skipped, notes, version} or {ok: false, reason}.
   */
  replan(args = {}) {
    if (!this.day) {
      return { ok: false, reason: "Choose the day of the visit first.", field: "day" };
    }
    if (!Planner.facts) {
      return { ok: false, reason: "The venues' access facts are still loading. Try again in a moment.", field: "facts" };
    }
    if (args.energy !== undefined && !ENERGY[args.energy]) {
      return { ok: false, reason: `Energy must be one of: ${Object.keys(ENERGY).join(", ")}.`, field: "energy" };
    }
    if (args.from !== undefined && args.from !== null && !TIME.test(args.from)) {
      return { ok: false, reason: "Give the time to replan from as HH:MM, such as 11:30.", field: "from" };
    }
    if (args.venues && args.venues.some((id) => !Planner.venueIds().includes(id))) {
      return { ok: false, reason: `Choose from the planner's venues: ${Planner.venueIds().join(", ")}.`, field: "venues" };
    }
    const snapshot = { stops: structuredClone(this.stops), comfort: { ...this.comfort } };
    if (args.energy) this.comfort.energy = args.energy;
    if (typeof args.lunch === "boolean") this.comfort.lunch = args.lunch;
    const result = planDay({
      venues: VENUES.map((venue) => ({ ...venue, doc: Planner.facts[venue.id] })).filter((venue) => venue.doc),
      routes: ROUTES,
      day: this.day,
      needs: this.needs,
      energy: this.comfort.energy,
      lunch: this.comfort.lunch,
      from: args.from || null,
      breakNow: Boolean(args.breakNow),
      current: this.stops,
      only: args.venues || null,
    });
    if (!result.ok) {
      return result;
    }
    this.undoSnapshot = snapshot;
    this.stops = result.stops.map((stop) => {
      if (stop.id) return stop;
      const id = `stop-${this.nextStopNumber}`;
      this.nextStopNumber += 1;
      return { ...stop, id };
    });
    this.version += 1;
    this.lastReplan = { reason: args.reason || null, changes: result.changes, skipped: result.skipped, notes: result.notes, energy: result.energy, at: args.from || null };
    this.lastMessage = result.changes.length ? `Replanned: ${result.changes.length} change${result.changes.length === 1 ? "" : "s"}.` : "Replanned: the day already fits.";
    this.render();
    return {
      ok: true,
      itinerary: structuredClone(this.stops),
      changes: result.changes.map((change) => change.text),
      skipped: result.skipped,
      notes: result.notes,
      energy: ENERGY[result.energy].label,
      warnings: this.travelWarnings(),
      version: this.version,
    };
  }

  /**
   * Put back the plan from before the last replan.
   */
  undoReplan() {
    if (!this.undoSnapshot) {
      return { ok: false, reason: "There is nothing to undo." };
    }
    this.stops = this.undoSnapshot.stops;
    this.comfort = this.undoSnapshot.comfort;
    this.undoSnapshot = null;
    this.lastReplan = null;
    this.version += 1;
    this.lastMessage = "Undone: your plan is back as it was.";
    this.render();
    return { ok: true, itinerary: structuredClone(this.stops), version: this.version };
  }

  /**
   * The venue ids the planner knows.
   */
  static venueIds() {
    return VENUES.map((venue) => venue.id);
  }

  /**
   * The access need ids a visitor can choose.
   */
  static needIds() {
    return NEEDS.map((need) => need.id);
  }

  /**
   * The address of the planner's folder, for absolute links. In the page, in the action
   * bridge's frame and in Node tests alike, it is the folder above js/.
   */
  static siteBase() {
    return new URL("../", import.meta.url).href;
  }

  /**
   * The public facts the planner holds: the venues it can ask, the step-free routes
   * between them and the access needs it plans around. The same for every visitor, so the
   * action bridge also shares it with other sites.
   *
   * :return: {venues, step_free_routes, need_options}.
   */
  static directory() {
    const base = Planner.siteBase();
    return structuredClone({
      town: "Larkhaven (fictional)",
      planner_page: base,
      venues: VENUES.map((venue) => ({
        id: venue.id,
        name: venue.name,
        kind: venue.kind,
        area: venue.area,
        page: new URL(venue.page, base).href,
        network: new URL(venue.network, base).href,
        ask_with_tool: venue.assistant,
      })),
      step_free_routes: Object.entries(ROUTES).map(([key, route]) => ({
        between: key.split("|"),
        minutes: route.minutes,
        how: route.how,
      })),
      need_options: NEEDS.map((need) => ({ id: need.id, label: need.label })),
    });
  }

  /**
   * Return the plan as plain JSON.
   *
   * :return: The day, needs, itinerary with version and travel legs, any travel-time
   *   warnings, and the directory of venues, routes and needs.
   */
  getState() {
    return structuredClone({
      visit: {
        day: this.day,
        needs: this.needs,
        notes: this.notes,
      },
      itinerary: this.stops,
      travel: Planner.legs(this.stops),
      warnings: this.travelWarnings(),
      comfort: { energy: this.comfort.energy, energy_label: ENERGY[this.comfort.energy].label, lunch: this.comfort.lunch },
      last_replan: this.lastReplan ? { changes: this.lastReplan.changes.map((change) => change.text), skipped: this.lastReplan.skipped } : null,
      suitability: Planner.facts ? this.assessments(false) : "loading",
      version: this.version,
      ...Planner.directory(),
    });
  }

  /**
   * Set the day of the visit and the visitor's access needs.
   *
   * :param args: {day, needs, notes}. needs replaces the whole list.
   * :return: {ok: true, visit, version} or {ok: false, reason, field}.
   */
  setVisit(args) {
    const day = args.day ?? this.day;
    const needs = args.needs ?? this.needs;
    const notes = (args.notes ?? this.notes ?? "").trim();
    if (day !== null && !DAYS.includes(day)) {
      return { ok: false, reason: `"${day}" is not a day of the week.`, field: "day" };
    }
    const unknown = needs.filter((need) => !Planner.needIds().includes(need));
    if (unknown.length) {
      return { ok: false, reason: `Unknown access need: ${unknown.join(", ")}.`, field: "needs" };
    }
    if (notes.length > 300) {
      return { ok: false, reason: "Keep the notes under 300 characters.", field: "notes" };
    }
    const changed = day !== this.day || [...new Set(needs)].sort().join() !== [...this.needs].sort().join();
    this.day = day;
    this.needs = [...new Set(needs)];
    this.notes = notes;
    this.version += 1;
    this.lastMessage = "Visit details saved.";
    // Needs or the day changed with a plan in place: replan it, and say what changed.
    if (changed && this.stops.length && this.day && Planner.facts) {
      const replanned = this.replan({ reason: "Your day or access needs changed." });
      return { ok: true, visit: { day: this.day, needs: this.needs, notes: this.notes }, replanned: { changes: replanned.changes, skipped: replanned.skipped }, version: this.version };
    }
    this.render();
    return { ok: true, visit: { day: this.day, needs: this.needs, notes: this.notes }, version: this.version };
  }

  /**
   * Add a venue to the itinerary.
   *
   * :param args: {venueId, start, end, accessSummary}. Times are 24-hour HH:MM.
   * :return: {ok: true, stop, itinerary, warnings, version} or {ok: false, reason, field}.
   */
  addStop(args) {
    const check = this.checkStop(args);
    if (!check.ok) {
      return check;
    }
    const stop = {
      id: `stop-${this.nextStopNumber}`,
      venueId: args.venueId,
      venueName: check.venue.name,
      start: args.start,
      end: args.end,
      accessSummary: (args.accessSummary || "").trim(),
      breaks: [],
    };
    this.nextStopNumber += 1;
    this.stops.push(stop);
    this.stops.sort((a, b) => a.start.localeCompare(b.start));
    this.version += 1;
    const warnings = this.travelWarnings();
    this.lastMessage = `Added ${stop.venueName}, ${stop.start} to ${stop.end}.`;
    this.render();
    return { ok: true, stop: structuredClone(stop), itinerary: structuredClone(this.stops), warnings: warnings, version: this.version };
  }

  /**
   * Check a stop without changing anything.
   *
   * :param args: {venueId, start, end, accessSummary}.
   * :return: {ok: true, venue} or {ok: false, reason, field}.
   */
  checkStop(args) {
    if (!this.day) {
      return { ok: false, reason: "Choose the day of the visit first.", field: "day" };
    }
    const check = Planner.validateStop(args);
    if (!check.ok) {
      return check;
    }
    const clash = this.stops.find((stop) => args.start < stop.end && stop.start < args.end);
    if (clash) {
      return { ok: false, reason: `That overlaps ${clash.venueName}, ${clash.start} to ${clash.end}.`, field: "start" };
    }
    return check;
  }

  /**
   * Check one stop on its own: a known venue, times as HH:MM, end after start and a short
   * summary. Needs no plan.
   *
   * :param args: {venueId, start, end, accessSummary}.
   * :return: {ok: true, venue} or {ok: false, reason, field}.
   */
  static validateStop(args) {
    const venue = VENUES.find((item) => item.id === args.venueId);
    if (!venue) {
      return { ok: false, reason: `Choose one of the planner's venues: ${Planner.venueIds().join(", ")}.`, field: "venueId" };
    }
    if (!TIME.test(args.start || "")) {
      return { ok: false, reason: "Give the start time as HH:MM, such as 10:30.", field: "start" };
    }
    if (!TIME.test(args.end || "")) {
      return { ok: false, reason: "Give the end time as HH:MM, such as 12:00.", field: "end" };
    }
    if (args.end <= args.start) {
      return { ok: false, reason: "The end time must be after the start time.", field: "end" };
    }
    if ((args.accessSummary || "").length > 400) {
      return { ok: false, reason: "Keep the access summary under 400 characters.", field: "accessSummary" };
    }
    return { ok: true, venue: venue };
  }

  /**
   * Remove one stop from the itinerary.
   *
   * :param stopId: The stop's id, such as "stop-2".
   * :return: {ok: true, removed, itinerary, version} or {ok: false, reason, field}.
   */
  removeStop(stopId) {
    const index = this.stops.findIndex((stop) => stop.id === stopId);
    if (index < 0) {
      return { ok: false, reason: `There is no stop "${stopId}" in the plan.`, field: "stopId" };
    }
    const [removed] = this.stops.splice(index, 1);
    this.version += 1;
    this.lastMessage = `Removed ${removed.venueName}.`;
    this.render();
    return { ok: true, removed: structuredClone(removed), itinerary: structuredClone(this.stops), version: this.version };
  }

  /**
   * Empty the itinerary. The day and needs stay.
   *
   * :return: {ok: true, version}.
   */
  clearStops() {
    this.stops = [];
    this.version += 1;
    this.lastMessage = "The plan is empty.";
    this.render();
    return { ok: true, itinerary: [], version: this.version };
  }

  /**
   * Gaps between stops that are shorter than the step-free route between them.
   *
   * :return: A list of plain-language warnings.
   */
  travelWarnings() {
    return Planner.legs(this.stops).filter((leg) => leg.tight).map((leg) => leg.warning);
  }

  /**
   * The step-free journey between each pair of stops that follow each other at different
   * venues.
   *
   * :param stops: Stops in time order, each with venueId, start and end.
   * :return: A list of {from, to, minutes, how, gap, tight, warning}. warning is set
   *   only when tight, that is when the gap is shorter than the journey.
   */
  static legs(stops) {
    const legs = [];
    for (let i = 1; i < stops.length; i += 1) {
      const before = stops[i - 1];
      const after = stops[i];
      if (before.venueId === after.venueId) {
        continue;
      }
      const route = ROUTES[[before.venueId, after.venueId].sort().join("|")];
      if (!route) {
        continue;
      }
      const gap = Planner.minutes(after.start) - Planner.minutes(before.end);
      const fromName = Planner.venueName(before.venueId);
      const toName = Planner.venueName(after.venueId);
      const leg = { from: before.venueId, to: after.venueId, minutes: route.minutes, how: route.how, gap: gap, tight: gap < route.minutes };
      if (gap < 0) {
        leg.warning = `${toName} starts before ${fromName} ends.`;
      } else if (leg.tight) {
        leg.warning = `Only ${gap} minutes from ${fromName} to ${toName}; the step-free route takes about ${route.minutes} minutes.`;
      }
      legs.push(leg);
    }
    return legs;
  }

  static venueName(venueId) {
    return VENUES.find((venue) => venue.id === venueId)?.name || venueId;
  }

  /**
   * Check a whole proposed day without changing anything: each stop's venue and times,
   * overlaps, and whether the gaps leave time for the step-free journeys. Other sites can
   * use this through the action bridge, so it needs no plan on the page.
   *
   * :param args: {stops: [{venueId, start, end}]}.
   * :return: {ok: true, stops (in time order), travel, warnings, problems}. ok is false,
   *   with a reason, only when the request itself is malformed.
   */
  static checkDay(args) {
    const stops = Array.isArray(args?.stops) ? args.stops : null;
    if (!stops || !stops.length) {
      return { ok: false, reason: "Give at least one stop, each with venueId, start and end.", field: "stops" };
    }
    if (stops.length > 8) {
      return { ok: false, reason: "Check at most 8 stops at a time.", field: "stops" };
    }
    const problems = [];
    const valid = [];
    for (const [index, stop] of stops.entries()) {
      const check = Planner.validateStop({ venueId: stop?.venueId, start: stop?.start, end: stop?.end, accessSummary: "" });
      if (check.ok) {
        valid.push({ venueId: stop.venueId, venueName: check.venue.name, start: stop.start, end: stop.end });
      } else {
        problems.push(`Stop ${index + 1}: ${check.reason}`);
      }
    }
    valid.sort((a, b) => a.start.localeCompare(b.start));
    for (let i = 1; i < valid.length; i += 1) {
      if (valid[i].start < valid[i - 1].end) {
        problems.push(`${valid[i].venueName} at ${valid[i].start} overlaps ${valid[i - 1].venueName}, which ends at ${valid[i - 1].end}.`);
      }
    }
    const travel = Planner.legs(valid);
    return {
      ok: true,
      stops: valid,
      travel: travel,
      warnings: travel.filter((leg) => leg.tight).map((leg) => leg.warning),
      problems: problems,
      fits: problems.length === 0 && travel.every((leg) => !leg.tight),
    };
  }

  // --- Taking the plan away ---------------------------------------------------------

  /**
   * The date of the next visit day, today included.
   *
   * :param day: A day id such as "tuesday".
   * :param from: The date to count from.
   * :return: A Date at midnight local time.
   */
  static nextDate(day, from = new Date()) {
    const target = (DAYS.indexOf(day) + 1) % 7; // DAYS starts on Monday; getDay() on Sunday.
    const date = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    date.setDate(date.getDate() + ((target - date.getDay() + 7) % 7));
    return date;
  }

  /**
   * The plan as plain text, to copy into a message or notes.
   */
  toText() {
    const lines = [];
    const needLabels = NEEDS.filter((need) => this.needs.includes(need.id)).map((need) => need.short);
    lines.push(`My Access Day in Larkhaven${this.day ? `, ${Planner.dayName(this.day)}` : ""}`);
    if (needLabels.length) {
      lines.push(`Planned around: ${needLabels.join("; ")}`);
    }
    if (this.notes) {
      lines.push(`Notes: ${this.notes}`);
    }
    lines.push("");
    const legs = Planner.legs(this.stops);
    for (const [index, stop] of this.stops.entries()) {
      if (index > 0) {
        const leg = legs.find((item) => item.to === stop.venueId && item.from === this.stops[index - 1].venueId);
        if (leg) {
          lines.push(`   Travel, about ${leg.minutes} min step-free: ${leg.how}${leg.tight ? " (tight: leave earlier)" : ""}`);
        }
      }
      lines.push(`${stop.start}–${stop.end}  ${stop.venueName}`);
      if (stop.accessSummary) {
        lines.push(`   ${stop.accessSummary}`);
      }
      for (const rest of stop.breaks || []) {
        lines.push(`   Rest break ${rest.start}–${rest.end}: ${rest.where}`);
      }
      lines.push(`   ${new URL(VENUES.find((venue) => venue.id === stop.venueId).page, Planner.siteBase()).href}`);
    }
    if (!this.stops.length) {
      lines.push("No stops yet.");
    }
    lines.push("", "Larkhaven and its venues are fictional (Access Day demo).");
    return lines.join("\n");
  }

  /**
   * The plan as an iCalendar file, one event per stop, on the next visit day.
   *
   * :param from: The date to count the next visit day from.
   * :return: The file's text, or "" when there is no day or no stop.
   */
  toCalendar(from = new Date()) {
    if (!this.day || !this.stops.length) {
      return "";
    }
    const date = Planner.nextDate(this.day, from);
    const ymd = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`;
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Access Day//Larkhaven planner//EN", "CALSCALE:GREGORIAN"];
    const legs = Planner.legs(this.stops);
    for (const [index, stop] of this.stops.entries()) {
      const venue = VENUES.find((item) => item.id === stop.venueId);
      const details = [];
      if (stop.accessSummary) {
        details.push(stop.accessSummary);
      }
      for (const rest of stop.breaks || []) {
        details.push(`Rest break ${rest.start}–${rest.end}: ${rest.where}`);
      }
      const next = legs.find((leg) => leg.from === stop.venueId && this.stops[index + 1]?.venueId === leg.to);
      if (next) {
        details.push(`Next: about ${next.minutes} min step-free to ${Planner.venueName(next.to)}. ${next.how}`);
      }
      details.push("Planned with Access Day. Larkhaven is fictional.");
      lines.push(
        "BEGIN:VEVENT",
        `UID:${ymd}-${stop.id}@access-day`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${ymd}T${stop.start.replace(":", "")}00`,
        `DTEND:${ymd}T${stop.end.replace(":", "")}00`,
        `SUMMARY:${Planner.icsText(stop.venueName)}`,
        `LOCATION:${Planner.icsText(`${venue.name}, ${venue.area}, Larkhaven`)}`,
        `DESCRIPTION:${Planner.icsText(details.join("\n"))}`,
        `URL:${new URL(venue.page, Planner.siteBase()).href}`,
        "END:VEVENT",
      );
    }
    lines.push("END:VCALENDAR");
    return lines.map(Planner.icsFold).join("\r\n") + "\r\n";
  }

  /**
   * Escape text for an iCalendar value.
   */
  static icsText(text) {
    return String(text).replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n/g, "\\n");
  }

  /**
   * Fold an iCalendar line, as the format asks for lines over 75 bytes. Folding at 70
   * characters leaves room for a few accented letters, which take two bytes.
   */
  static icsFold(line) {
    const parts = [];
    let rest = line;
    while (rest.length > 70) {
      parts.push(rest.slice(0, 70));
      rest = ` ${rest.slice(70)}`;
    }
    parts.push(rest);
    return parts.join("\r\n");
  }

  static dayName(day) {
    return `${day[0].toUpperCase()}${day.slice(1)}`;
  }

  static minutes(time) {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  }

  // --- Page rendering ---------------------------------------------------------------

  /**
   * Make an element with attributes and children. Text children are added as text, never
   * as HTML, so no venue or model text can inject markup.
   */
  static el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else node.setAttribute(key, value === true ? "" : value);
    }
    for (const child of children.flat()) {
      if (child === null || child === undefined || child === false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  /**
   * A status badge. The icon is decoration; the word carries the meaning, so it never
   * relies on colour alone.
   */
  static badge(status, { small = false, prefix = "" } = {}) {
    const info = STATUS_INFO[status] || STATUS_INFO.unknown;
    return Planner.el("span", { class: `badge badge-${status}${small ? " badge-small" : ""}` },
      Planner.el("span", { class: "badge-icon", "aria-hidden": "true", text: info.icon }),
      `${prefix}${info.label}`);
  }

  /**
   * The venue's own words behind a verdict, as a short list of quotes.
   */
  static evidenceList(evidence) {
    if (!evidence?.length) {
      return Planner.el("p", { class: "evidence-none", text: "The venue publishes nothing on this." });
    }
    return Planner.el("ul", { class: "evidence" }, evidence.map((item) => {
      const [title, ...rest] = item.split(": ");
      return Planner.el("li", {}, Planner.el("span", { class: "evidence-topic", text: `${title}: ` }), Planner.el("q", { text: rest.join(": ") }));
    }));
  }

  /**
   * Draw the plan into the page, when there is one.
   */
  render() {
    if (typeof document === "undefined" || !document.querySelector("#planner-root")) {
      return;
    }
    const daySelect = document.querySelector("#visit-day");
    daySelect.value = this.day || "";
    for (const box of document.querySelectorAll("input[name=need]")) {
      box.checked = this.needs.includes(box.value);
    }
    const notes = document.querySelector("#visit-notes");
    if (document.activeElement !== notes) {
      notes.value = this.notes;
    }
    for (const radio of document.querySelectorAll("input[name=energy]")) {
      radio.checked = radio.value === this.comfort.energy;
    }
    document.querySelector("#comfort-lunch").checked = this.comfort.lunch;
    document.querySelector("#plan-day").textContent = this.stops.length ? "Replan my day" : "Plan my day";
    const assessed = Planner.facts ? this.assessments() : null;
    const byVenue = new Map((assessed || []).map((item) => [item.venueId, item]));

    const list = document.querySelector("#itinerary");
    const before = new Set([...list.querySelectorAll(".stop")].map((item) => item.dataset.stopId));
    list.replaceChildren();
    const legs = Planner.legs(this.stops);
    for (const [index, stop] of this.stops.entries()) {
      const leg = index > 0
        ? legs.find((item) => item.from === this.stops[index - 1].venueId && item.to === stop.venueId)
        : null;
      if (leg) {
        list.append(Planner.legItem(leg));
      }
      const item = this.stopItem(stop, byVenue.get(stop.venueId));
      if (this.rendered && !before.has(stop.id)) {
        item.classList.add("stop-new");
      }
      list.append(item);
    }
    this.rendered = true;
    document.querySelector("#itinerary-empty").hidden = this.stops.length > 0;
    document.querySelector("#plan-actions").hidden = this.stops.length === 0;
    const warnings = document.querySelector("#itinerary-warnings");
    warnings.replaceChildren(...this.travelWarnings().map((text) => Planner.el("li", { text })));
    document.querySelector("#plan-status").textContent = this.lastMessage;
    this.renderChanges();
    this.renderSummary();
    this.renderMatrix(assessed);
  }

  /**
   * The day, the needs and the energy, above the plan.
   */
  renderSummary() {
    const summary = document.querySelector("#plan-summary");
    summary.replaceChildren();
    if (!this.day) {
      summary.textContent = "Choose a day to start.";
      return;
    }
    const needLabels = NEEDS.filter((need) => this.needs.includes(need.id)).map((need) => need.short);
    summary.append(Planner.el("strong", { text: Planner.dayName(this.day) }), " · ", Planner.el("span", { text: ENERGY[this.comfort.energy].label }));
    if (needLabels.length) {
      summary.append(Planner.el("ul", { class: "need-chips", "aria-label": "Planned around" }, needLabels.map((label) => Planner.el("li", { text: label }))));
    } else {
      summary.append(Planner.el("p", { class: "note", text: "No access needs chosen yet. Open \"Your day and needs\" below." }));
    }
  }

  /**
   * What the last replan changed, and why, with Undo.
   */
  renderChanges() {
    const box = document.querySelector("#replan-changes");
    const replan = this.lastReplan;
    box.hidden = !replan;
    if (!replan) {
      return;
    }
    const changes = document.querySelector("#changes-list");
    const items = [];
    if (replan.reason) items.push(Planner.el("li", { class: "change-reason", text: replan.reason }));
    for (const change of replan.changes) items.push(Planner.el("li", { class: `change change-${change.kind}`, text: change.text }));
    for (const note of replan.notes) items.push(Planner.el("li", { class: "change", text: note }));
    if (!replan.changes.length && !replan.notes.length) items.push(Planner.el("li", { text: "Nothing needed to change: the day already fits." }));
    changes.replaceChildren(...items);
    // Venues left out that no change above already explains.
    const explained = replan.changes.filter((change) => change.kind === "removed").map((change) => change.text);
    const skipped = replan.skipped.filter((item) => !explained.some((text) => text.includes(item.venueName)));
    document.querySelector("#skipped-list").replaceChildren(...skipped.map((item) => Planner.el("li", {},
      item.status === "unsuitable" ? Planner.badge("unsuitable", { small: true }) : null, item.status === "unsuitable" ? " " : null,
      Planner.el("strong", { text: `Left out ${item.venueName}` }), `: ${item.reason}`)));
    document.querySelector("#undo-replan").hidden = !this.undoSnapshot;
  }

  /**
   * The table of how each venue fits each need, and the venue cards' badges.
   */
  renderMatrix(assessed) {
    const host = document.querySelector("#matrix");
    if (!host) return;
    if (!assessed) {
      host.replaceChildren(Planner.el("p", { class: "note", text: "Reading each venue's published access facts…" }));
      return;
    }
    const needs = NEEDS.filter((need) => this.needs.includes(need.id));
    if (!needs.length && !this.day) {
      host.replaceChildren(Planner.el("p", { class: "matrix-empty", text: "Choose a day and your access needs, in the chat or under Your plan, to see how each venue fits you." }));
    } else {
      const table = Planner.el("table", { class: "matrix" });
      table.append(Planner.el("caption", { text: `How each venue fits${this.day ? ` on ${Planner.dayName(this.day)}` : ""}, from its published access facts` }));
      table.append(Planner.el("thead", {}, Planner.el("tr", {},
        Planner.el("th", { scope: "col", text: "Your need" }),
        assessed.map((venue) => Planner.el("th", { scope: "col" }, Planner.el("a", { href: VENUES.find((item) => item.id === venue.venueId).page, text: venue.name }))))));
      const body = Planner.el("tbody");
      if (this.day) {
        body.append(Planner.el("tr", {}, Planner.el("th", { scope: "row", text: `Open on ${Planner.dayName(this.day)}` }),
          assessed.map((venue) => Planner.el("td", {}, venue.open
            ? Planner.el("span", { class: "hours", text: `${venue.hours.open}–${venue.hours.close}` })
            : Planner.badge("unsuitable", { small: true, prefix: "" }), venue.open ? null : Planner.el("span", { class: "cell-reason", text: " Closed" })))));
      }
      for (const need of needs) {
        body.append(Planner.el("tr", {}, Planner.el("th", { scope: "row", text: NEED_NAMES[need.id] || need.short }),
          assessed.map((venue) => {
            const verdict = venue.needs[need.id];
            if (!verdict) return Planner.el("td", { text: "—" });
            return Planner.el("td", {}, Planner.badge(verdict.status, { small: true }),
              Planner.el("details", { class: "cell-details" },
                Planner.el("summary", {}, Planner.el("span", { text: verdict.reason }), Planner.el("span", { class: "visually-hidden", text: ` (${venue.name}, show the evidence)` })),
                Planner.evidenceList(verdict.evidence),
                verdict.advice ? Planner.el("p", { class: "advice", text: verdict.advice }) : null));
          })));
      }
      if (needs.length) {
        body.append(Planner.el("tr", { class: "overall" }, Planner.el("th", { scope: "row", text: "Overall" }),
          assessed.map((venue) => Planner.el("td", {}, Planner.badge(venue.status)))));
      }
      table.append(body);
      const scroller = Planner.el("div", { class: "matrix-scroll", tabindex: "0", role: "region", "aria-label": "How each venue fits your needs (scrolls sideways on small screens)" }, table);
      const checked = assessed.map((venue) => `${venue.name} ${venue.facts_last_checked}`).join(", ");
      host.replaceChildren(scroller, Planner.el("p", { class: "note", text: `Facts last checked by each venue: ${checked}.` }));
    }
    for (const venue of assessed) {
      const slot = document.querySelector(`[data-venue-status="${venue.venueId}"]`);
      if (!slot) continue;
      slot.replaceChildren();
      if (needs.length || (this.day && venue.open === false)) {
        slot.append(Planner.badge(venue.status), Planner.el("span", { class: "venue-status-text", text: ` ${venue.summary}` }));
      }
    }
  }

  /**
   * Build one travel step between two stops, with any other published ways.
   */
  static legItem(leg) {
    const route = ROUTES[[leg.from, leg.to].sort().join("|")] || {};
    const li = Planner.el("li", { class: leg.tight ? "leg leg-tight" : "leg" },
      Planner.el("p", { class: "leg-time", text: `Travel · about ${leg.minutes} min step-free${leg.tight ? ` · only ${leg.gap} min in the plan` : ""}` }),
      Planner.el("p", { class: "leg-how", text: leg.how }));
    for (const other of route.alternatives || []) {
      li.append(Planner.el("p", { class: "leg-alt" },
        Planner.el("span", { class: "leg-alt-label", text: "Other way: " }),
        `${other.how} ${other.minutes ? `About ${other.minutes} min.` : "Time not published."} ${other.stepFree ? "Step-free." : "Not step-free."} ${other.caveat || ""}`));
    }
    return li;
  }

  /**
   * Build one itinerary entry: time, status, needs, rest breaks, why and evidence.
   */
  stopItem(stop, assessment) {
    const venue = VENUES.find((item) => item.id === stop.venueId);
    const status = assessment && (this.needs.length || assessment.open === false) ? assessment.status : null;
    const li = Planner.el("li", { class: `stop stop-${venue.id}${status ? ` stop-status-${status}` : ""}`, "data-stop-id": stop.id });
    li.dataset.stopId = stop.id;
    const head = Planner.el("div", { class: "stop-head" }, Planner.el("p", { class: "stop-time", text: `${stop.start} – ${stop.end}` }), status ? Planner.badge(status) : null);
    li.append(head, Planner.el("h4", {}, Planner.el("a", { href: venue.page, text: stop.venueName })));
    if (assessment && this.needs.length) {
      li.append(Planner.el("ul", { class: "verdicts", "aria-label": `Your needs at ${stop.venueName}` },
        Object.entries(assessment.needs).map(([need, verdict]) => Planner.el("li", {}, Planner.badge(verdict.status, { small: true }), " ",
          Planner.el("strong", { text: `${NEED_NAMES[need] || need}: ` }), verdict.reason))));
    }
    if (assessment && assessment.open === false) {
      li.append(Planner.el("p", { class: "stop-warning", text: assessment.summary }));
    }
    for (const rest of stop.breaks || []) {
      li.append(Planner.el("div", { class: "rest" },
        Planner.el("p", { class: "rest-time" }, Planner.el("span", { "aria-hidden": "true", text: "⏸ " }), `Rest break ${rest.start}–${rest.end}`),
        Planner.el("p", { class: "rest-where" }, "Where: ", Planner.el("q", { text: rest.where }))));
    }
    if (stop.accessSummary && !stop.planned) {
      li.append(Planner.el("p", { class: "stop-summary" }, Planner.el("span", { class: "said", text: "The venue's assistant said: " }), stop.accessSummary));
    }
    const why = stop.why || [];
    const hasEvidence = assessment && Object.values(assessment.needs).some((verdict) => verdict.evidence?.length);
    if (why.length || hasEvidence) {
      const details = Planner.el("details", { class: "why" }, Planner.el("summary", { text: "Why, and the venue's own words" }));
      if (why.length) {
        details.append(Planner.el("ul", { class: "why-list" }, why.map((line) => Planner.el("li", { text: line }))));
      }
      if (hasEvidence) {
        for (const [need, verdict] of Object.entries(assessment.needs)) {
          details.append(Planner.el("p", { class: "evidence-need" }, Planner.el("strong", { text: NEED_NAMES[need] || need }), ` · ${STATUS_INFO[verdict.status].label}`), Planner.evidenceList(verdict.evidence));
        }
        details.append(Planner.el("p", { class: "note" }, `From ${stop.venueName}'s `, Planner.el("a", { href: assessment.facts_url, text: "published access facts" }), `, last checked ${assessment.facts_last_checked}.`));
      }
      li.append(details);
    }
    const remove = Planner.el("button", { type: "button", class: "secondary small", "aria-label": `Remove ${stop.venueName} from the plan`, text: "Remove" });
    remove.addEventListener("click", () => {
      this.removeStop(stop.id);
      document.querySelector("#plan-heading").focus();
    });
    li.append(remove);
    return li;
  }

  /**
   * Fill the page's static parts and connect its forms to the same operations.
   */
  mount() {
    if (typeof document === "undefined" || !document.querySelector("#planner-root")) {
      return;
    }
    const daySelect = document.querySelector("#visit-day");
    for (const day of DAYS) {
      daySelect.append(new Option(Planner.dayName(day), day));
    }
    const needBox = document.querySelector("#need-options");
    for (const need of NEEDS) {
      const box = Planner.el("input", { type: "checkbox", name: "need", value: need.id });
      needBox.append(Planner.el("label", { class: "check" }, box, ` ${need.label}`));
    }
    const energyBox = document.querySelector("#energy-options");
    for (const [id, profile] of Object.entries(ENERGY)) {
      const radio = Planner.el("input", { type: "radio", name: "energy", value: id, id: `energy-${id}` });
      radio.addEventListener("change", () => this.changeEnergy(id));
      energyBox.append(Planner.el("span", { class: "segment" }, radio, Planner.el("label", { for: `energy-${id}`, text: profile.label })));
    }
    const legend = document.querySelector("#status-legend");
    for (const status of ["suitable", "conditional", "unsuitable", "unknown"]) {
      legend.append(Planner.el("div", { class: "legend-row" }, Planner.el("dt", {}, Planner.badge(status)), Planner.el("dd", { text: STATUS_INFO[status].meaning })));
    }
    const venueSelect = document.querySelector("#stop-venue");
    const venueList = document.querySelector("#venue-list");
    for (const venue of VENUES) {
      venueSelect.append(new Option(venue.name, venue.id));
      venueList.append(Planner.venueCard(venue));
    }
    document.querySelector("#visit-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const needs = [...document.querySelectorAll("input[name=need]:checked")].map((box) => box.value);
      const result = this.setVisit({
        day: daySelect.value || null,
        needs: needs,
        notes: document.querySelector("#visit-notes").value,
      });
      Planner.report(result);
    });
    document.querySelector("#stop-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const result = this.addStop({
        venueId: venueSelect.value,
        start: document.querySelector("#stop-start").value,
        end: document.querySelector("#stop-end").value,
        accessSummary: "",
      });
      Planner.report(result);
    });
    document.querySelector("#comfort-lunch").addEventListener("change", (event) => {
      this.comfort.lunch = event.target.checked;
      if (this.stops.length) {
        Planner.report(this.replan({ reason: event.target.checked ? "You asked for a seated lunch stop." : "You asked for no lunch stop." }));
      }
    });
    document.querySelector("#plan-day").addEventListener("click", () => {
      Planner.report(this.replan({ reason: this.stops.length ? "You asked to replan the day." : null }));
    });
    const nowTime = document.querySelector("#now-time");
    document.querySelector("#break-now").addEventListener("click", () => {
      Planner.report(this.replan({ from: nowTime.value || "11:00", breakNow: true, reason: `You asked for a break at ${nowTime.value || "11:00"}.` }));
    });
    document.querySelector("#tired-now").addEventListener("click", () => {
      const lower = this.comfort.energy === "full" ? "some" : "low";
      Planner.report(this.replan({ from: nowTime.value || "11:00", energy: lower, breakNow: true, reason: `You said you are tired at ${nowTime.value || "11:00"}: energy now "${ENERGY[lower].label.toLowerCase()}".` }));
    });
    document.querySelector("#undo-replan").addEventListener("click", () => {
      this.undoReplan();
      document.querySelector("#plan-heading").focus();
    });
    document.querySelector("#clear-plan").addEventListener("click", () => this.clearStops());
    document.querySelector("#download-plan").addEventListener("click", () => this.downloadCalendar());
    document.querySelector("#copy-plan").addEventListener("click", () => this.copyText());
    document.querySelector("#print-plan").addEventListener("click", () => window.print());
    for (const button of document.querySelectorAll("[data-open-settings]")) {
      button.addEventListener("click", Planner.openSettings);
    }
    this.render();
    Planner.loadFacts().then(() => this.render());
  }

  /**
   * Change the visitor's energy, and replan a day already planned.
   */
  changeEnergy(energy) {
    if (!this.stops.length || !this.day) {
      this.comfort.energy = energy;
      this.lastMessage = `Energy set to "${ENERGY[energy].label.toLowerCase()}". Press Plan my day.`;
      this.render();
      return;
    }
    Planner.report(this.replan({ energy, reason: `You changed your energy to "${ENERGY[energy].label.toLowerCase()}".` }));
  }

  /**
   * Build one venue card for the venues list.
   */
  static venueCard(venue) {
    const li = Planner.el("li", { class: `venue-card venue-card-${venue.id}` });
    li.append(
      Planner.el("h3", {}, Planner.el("a", { href: venue.page, text: venue.name })),
      Planner.el("p", { text: venue.kind }),
      Planner.el("p", { class: "note", text: venue.area }),
      Planner.el("p", { class: "venue-status", "data-venue-status": venue.id }),
      Planner.el("p", { class: "venue-links" },
        Planner.el("a", { href: `${venue.page}#access`, "aria-label": `Access guide: ${venue.name}`, text: "Access guide" }),
        Planner.el("a", { href: `${venue.page}#assistant`, "aria-label": `Ask its assistant: ${venue.name}`, text: "Ask its assistant" }),
        Planner.el("a", { href: venue.facts.replace(/^/, ""), "aria-label": `Open Access Facts: ${venue.name}`, text: "Access facts (JSON)" }),
        Planner.el("a", { href: `${venue.page.replace("index.html", "")}agent-manifest.json`, "aria-label": `Agent manifest: ${venue.name}`, text: "Agent manifest" })));
    return li;
  }

  /**
   * Save the plan as a calendar file the visitor can open in any calendar app.
   */
  downloadCalendar() {
    const text = this.toCalendar();
    if (!text) {
      document.querySelector("#plan-status").textContent = "Choose a day and add a stop first.";
      return;
    }
    const url = URL.createObjectURL(new Blob([text], { type: "text/calendar" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `access-day-${this.day}.ics`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    const date = Planner.nextDate(this.day).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
    document.querySelector("#plan-status").textContent = `Calendar file saved, for ${date}.`;
  }

  /**
   * Copy the plan as plain text.
   */
  async copyText() {
    const status = document.querySelector("#plan-status");
    try {
      await navigator.clipboard.writeText(this.toText());
      status.textContent = "Plan copied. Paste it into a message or your notes.";
    } catch {
      status.textContent = "Your browser blocked copying. Use Print instead, or select the plan and copy it.";
    }
  }

  /**
   * Open the assistant's AI model settings and move focus there.
   */
  static openSettings() {
    const settings = document.querySelector("#agent-app .ns-settings");
    const section = document.querySelector("#assistant");
    if (settings) {
      settings.open = true;
      settings.scrollIntoView({ block: "start" });
      settings.querySelector("summary")?.focus();
    } else {
      section.scrollIntoView({ block: "start" });
      document.querySelector("#assistant-heading").focus();
    }
  }

  /**
   * Show a refusal from the page's own forms in the status line.
   */
  static report(result) {
    if (!result.ok) {
      document.querySelector("#plan-status").textContent = result.reason;
    }
  }
}

/**
 * The page object that site-actions.js and site.js import.
 */
export const App = { page: new Planner() };
App.page.mount();
