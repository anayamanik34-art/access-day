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
      const item = this.stopItem(stop);
      if (this.rendered && !before.has(stop.id)) {
        item.classList.add("stop-new");
      }
      list.append(item);
    }
    this.rendered = true;
    document.querySelector("#itinerary-empty").hidden = this.stops.length > 0;
    document.querySelector("#plan-actions").hidden = this.stops.length === 0;
    const warnings = document.querySelector("#itinerary-warnings");
    warnings.replaceChildren(...this.travelWarnings().map((text) => {
      const li = document.createElement("li");
      li.textContent = text;
      return li;
    }));
    document.querySelector("#plan-status").textContent = this.lastMessage;
    const summary = document.querySelector("#plan-summary");
    const needLabels = NEEDS.filter((need) => this.needs.includes(need.id)).map((need) => need.short);
    summary.replaceChildren();
    if (this.day) {
      const day = document.createElement("strong");
      day.textContent = Planner.dayName(this.day);
      summary.append(day);
      if (needLabels.length) {
        const chips = document.createElement("ul");
        chips.className = "need-chips";
        chips.setAttribute("aria-label", "Planned around");
        for (const label of needLabels) {
          const chip = document.createElement("li");
          chip.textContent = label;
          chips.append(chip);
        }
        summary.append(chips);
      }
    } else {
      summary.textContent = "Choose a day to start.";
    }
  }

  /**
   * Build one travel step between two stops.
   */
  static legItem(leg) {
    const li = document.createElement("li");
    li.className = leg.tight ? "leg leg-tight" : "leg";
    const title = document.createElement("p");
    title.className = "leg-time";
    title.textContent = `Travel · about ${leg.minutes} min step-free${leg.tight ? ` · only ${leg.gap} min in the plan` : ""}`;
    const how = document.createElement("p");
    how.className = "leg-how";
    how.textContent = leg.how;
    li.append(title, how);
    return li;
  }

  /**
   * Build one itinerary entry with its remove button.
   */
  stopItem(stop) {
    const venue = VENUES.find((item) => item.id === stop.venueId);
    const li = document.createElement("li");
    li.className = `stop stop-${venue.id}`;
    li.dataset.stopId = stop.id;
    const time = document.createElement("p");
    time.className = "stop-time";
    time.textContent = `${stop.start} – ${stop.end}`;
    const name = document.createElement("h4");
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
    remove.className = "secondary small";
    remove.textContent = "Remove";
    remove.setAttribute("aria-label", `Remove ${stop.venueName} from the plan`);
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
    document.querySelector("#clear-plan").addEventListener("click", () => this.clearStops());
    document.querySelector("#download-plan").addEventListener("click", () => this.downloadCalendar());
    document.querySelector("#copy-plan").addEventListener("click", () => this.copyText());
    document.querySelector("#print-plan").addEventListener("click", () => window.print());
    for (const button of document.querySelectorAll("[data-open-settings]")) {
      button.addEventListener("click", Planner.openSettings);
    }
    this.render();
  }

  /**
   * Build one venue card for the "Venues the planner can ask" list.
   */
  static venueCard(venue) {
    const li = document.createElement("li");
    li.className = `venue-card venue-card-${venue.id}`;
    const name = document.createElement("h3");
    const link = document.createElement("a");
    link.href = venue.page;
    link.textContent = venue.name;
    name.append(link);
    const kind = document.createElement("p");
    kind.textContent = venue.kind;
    const area = document.createElement("p");
    area.className = "note";
    area.textContent = venue.area;
    const links = document.createElement("p");
    links.className = "venue-links";
    const guide = document.createElement("a");
    guide.href = `${venue.page}#access`;
    guide.textContent = "Access guide";
    guide.setAttribute("aria-label", `Access guide: ${venue.name}`);
    const ask = document.createElement("a");
    ask.href = `${venue.page}#assistant`;
    ask.textContent = "Ask its assistant";
    ask.setAttribute("aria-label", `Ask its assistant: ${venue.name}`);
    const network = document.createElement("a");
    network.href = `${venue.page.replace("index.html", "")}agent-manifest.json`;
    network.textContent = "Agent manifest";
    network.setAttribute("aria-label", `Agent manifest: ${venue.name}`);
    links.append(guide, ask, network);
    li.append(name, kind, area, links);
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
