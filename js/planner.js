// The Access Day planner page: the visitor's day, their access needs and the itinerary.
//
// The page's own forms and the assistant's website_* tools call the same methods, so
// both follow one set of rules. index.html loads this module, and site-actions.js
// imports it by the same URL, so they share one Planner.
import { VENUES, NEEDS, DAYS, ROUTES } from "./planner-data.js";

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
   * Return the plan as plain JSON.
   *
   * :return: The day, needs, itinerary with version, the venue directory and the routes.
   */
  getState() {
    const pageBase = typeof document !== "undefined" ? document.baseURI : "https://anayamanik34-art.github.io/access-day/";
    return structuredClone({
      visit: {
        day: this.day,
        needs: this.needs,
        notes: this.notes,
      },
      itinerary: this.stops,
      version: this.version,
      venues: VENUES.map((venue) => ({
        id: venue.id,
        name: venue.name,
        kind: venue.kind,
        area: venue.area,
        page: new URL(venue.page, pageBase).href,
        ask_with_tool: venue.assistant,
      })),
      step_free_routes: Object.entries(ROUTES).map(([key, route]) => ({
        between: key.split("|"),
        minutes: route.minutes,
        how: route.how,
      })),
      need_options: NEEDS.map((need) => need.id),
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
    this.day = day;
    this.needs = [...new Set(needs)];
    this.notes = notes;
    this.version += 1;
    this.lastMessage = "Visit details saved.";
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
    const venue = VENUES.find((item) => item.id === args.venueId);
    if (!venue) {
      return { ok: false, reason: "Choose one of the venues listed on this page.", field: "venueId" };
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
    const clash = this.stops.find((stop) => args.start < stop.end && stop.start < args.end);
    if (clash) {
      return { ok: false, reason: `That overlaps ${clash.venueName}, ${clash.start} to ${clash.end}.`, field: "start" };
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
    const warnings = [];
    for (let i = 1; i < this.stops.length; i += 1) {
      const before = this.stops[i - 1];
      const after = this.stops[i];
      if (before.venueId === after.venueId) {
        continue;
      }
      const route = ROUTES[[before.venueId, after.venueId].sort().join("|")];
      const gap = Planner.minutes(after.start) - Planner.minutes(before.end);
      if (route && gap < route.minutes) {
        warnings.push(`Only ${gap} minutes from ${before.venueName} to ${after.venueName}; the step-free route takes about ${route.minutes} minutes.`);
      }
    }
    return warnings;
  }

  static minutes(time) {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  }

  // --- Page rendering ---------------------------------------------------------------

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
    const list = document.querySelector("#itinerary");
    list.replaceChildren();
    for (const stop of this.stops) {
      list.append(this.stopItem(stop));
    }
    document.querySelector("#itinerary-empty").hidden = this.stops.length > 0;
    const warnings = document.querySelector("#itinerary-warnings");
    warnings.replaceChildren(...this.travelWarnings().map((text) => {
      const li = document.createElement("li");
      li.textContent = text;
      return li;
    }));
    document.querySelector("#plan-status").textContent = this.lastMessage;
    const summary = document.querySelector("#plan-summary");
    const needLabels = NEEDS.filter((need) => this.needs.includes(need.id)).map((need) => need.short);
    summary.textContent = this.day
      ? `${this.day[0].toUpperCase()}${this.day.slice(1)}${needLabels.length ? ` · needs: ${needLabels.join("; ")}` : ""}`
      : "Choose a day to start.";
  }

  /**
   * Build one itinerary entry with its remove button.
   */
  stopItem(stop) {
    const venue = VENUES.find((item) => item.id === stop.venueId);
    const li = document.createElement("li");
    li.className = "stop";
    const time = document.createElement("p");
    time.className = "stop-time";
    time.textContent = `${stop.start} – ${stop.end}`;
    const name = document.createElement("h3");
    const link = document.createElement("a");
    link.href = venue.page;
    link.textContent = stop.venueName;
    name.append(link);
    li.append(time, name);
    if (stop.accessSummary) {
      const summary = document.createElement("p");
      summary.className = "stop-summary";
      summary.textContent = stop.accessSummary;
      li.append(summary);
    }
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "secondary";
    remove.textContent = "Remove";
    remove.setAttribute("aria-label", `Remove ${stop.venueName} from the plan`);
    remove.addEventListener("click", () => this.removeStop(stop.id));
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
      daySelect.append(new Option(day[0].toUpperCase() + day.slice(1), day));
    }
    const needBox = document.querySelector("#need-options");
    for (const need of NEEDS) {
      const label = document.createElement("label");
      label.className = "check";
      const box = document.createElement("input");
      box.type = "checkbox";
      box.name = "need";
      box.value = need.id;
      label.append(box, ` ${need.label}`);
      needBox.append(label);
    }
    const venueSelect = document.querySelector("#stop-venue");
    const venueList = document.querySelector("#venue-list");
    for (const venue of VENUES) {
      venueSelect.append(new Option(venue.name, venue.id));
      const li = document.createElement("li");
      const link = document.createElement("a");
      link.href = venue.page;
      link.textContent = venue.name;
      const kind = document.createElement("span");
      kind.textContent = ` · ${venue.kind} · ${venue.area}`;
      li.append(link, kind);
      venueList.append(li);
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
    document.querySelector("#clear-plan").addEventListener("click", () => this.clearStops());
    this.render();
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
