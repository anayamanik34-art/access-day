// The Access Day replanner: builds or rebuilds a day around the visitor's access needs,
// energy and preferences, from the venues' published Open Access Facts and the planner's
// published step-free routes. It never adds a fact of its own: every rest spot, quiet
// time and busy time it uses quotes the venue's published words.
//
// It is pure and deterministic, so the page's own controls, the assistant's
// website_replan_day tool and the tests all get the same day for the same inputs.
import { assessVenue, windowsOn, toMinutes, STATUS_INFO } from "../tools/access-facts/assess.mjs";
import { resolveEvidence } from "../tools/access-facts/features.mjs";

/**
 * How the day changes with the visitor's energy.
 */
export const ENERGY = {
  full: { label: "Full of energy", restBonus: 0, factor: 1, breakEvery: 120, breakMinutes: 15, buffer: 10, maxStops: 3, finishBy: "17:00" },
  some: { label: "Some energy", restBonus: 10, factor: 0.75, breakEvery: 75, breakMinutes: 20, buffer: 10, maxStops: 3, finishBy: "16:30" },
  low: { label: "Running low", restBonus: 35, factor: 0.5, breakEvery: 45, breakMinutes: 30, buffer: 15, maxStops: 2, finishBy: "15:30" },
};

export const DAY_START = "10:00";
const LUNCH = { from: "11:45", to: "13:30", earliest: "12:00" };
const MIN_VISIT = 45;

export const time = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const round5 = (minutes) => Math.round(minutes / 5) * 5;
const ceil5 = (minutes) => Math.ceil(minutes / 5) * 5;
const overlaps = (aFrom, aTo, bFrom, bTo) => aFrom < bTo && bFrom < aTo;

/**
 * The published place to rest at a venue: its quiet space, or else its seating, quoted.
 *
 * :return: {where, evidence: [{pointer, text}]} or null when the venue publishes none.
 */
export function restSpot(doc) {
  for (const id of ["quiet_space", "seating_throughout"]) {
    const published = doc?.features?.[id];
    if (published?.value === true) {
      const evidence = (published.evidence || []).map((pointer) => ({ pointer, ...resolveEvidence(doc, pointer) })).filter((item) => item.text);
      if (evidence.length) {
        return { where: evidence[0].text, evidence };
      }
    }
  }
  return null;
}

/**
 * The step-free route between two venues, with its published alternatives.
 */
export function routeBetween(routes, a, b) {
  return routes[[a, b].sort().join("|")] || null;
}

/**
 * Plan (or replan) a day.
 *
 * :param input.venues: [{id, name, meal, doc}] where doc is the venue's Open Access Facts.
 * :param input.routes: The planner's ROUTES.
 * :param input.day: A day id such as "tuesday".
 * :param input.needs: The visitor's need ids.
 * :param input.energy: "full", "some" or "low".
 * :param input.lunch: True to plan a seated lunch stop when one is suitable enough.
 * :param input.from: "HH:MM" to replan the rest of the day from that time, keeping what
 *   happened before; null to plan the whole day.
 * :param input.breakNow: True to start with a rest break at the current venue.
 * :param input.current: The current itinerary (for "from" and for the list of changes).
 * :param input.only: Optional list of venue ids to choose from.
 * :return: {ok, stops, skipped, notes, changes, energy}.
 */
export function planDay(input) {
  const energy = ENERGY[input.energy] ? input.energy : "full";
  const profile = ENERGY[energy];
  const day = input.day;
  if (!day) {
    return { ok: false, reason: "Choose the day of the visit first.", field: "day" };
  }
  const needs = input.needs || [];
  const sensory = needs.includes("sensory");
  const current = input.current || [];
  const from = input.from || null;
  const notes = [];

  // What has already happened stays as it was.
  const kept = [];
  let startVenue = null;
  let clock = toMinutes(DAY_START);
  let activeSinceRest = 0;
  if (from) {
    const now = toMinutes(from);
    for (const stop of current) {
      if (toMinutes(stop.end) <= now) {
        kept.push({ ...stop, locked: true });
      } else if (toMinutes(stop.start) < now) {
        // Keep only the breaks already taken; clip one that is under way.
        const breaks = (stop.breaks || [])
          .filter((item) => toMinutes(item.start) < now)
          .map((item) => (toMinutes(item.end) > now ? { ...item, end: from } : item));
        kept.push({ ...stop, end: from, breaks, locked: true, why: [...(stop.why || []), `Cut short at ${from} when you replanned.`] });
      }
    }
    clock = ceil5(now);
    const last = kept[kept.length - 1];
    startVenue = last ? input.venues.find((venue) => venue.id === last.venueId) : null;
    // Time on your feet since the last rest, counted from the last stop's start.
    activeSinceRest = last ? Math.max(0, now - toMinutes(last.start)) : 0;
  }

  // Assess every venue for these needs on this day.
  const assessed = input.venues.map((venue) => ({ ...venue, assessment: assessVenue(venue.doc, { needs, day }) }));
  const skipped = [];
  const visited = new Set(kept.map((stop) => stop.venueId));
  const available = [];
  for (const venue of assessed) {
    if (visited.has(venue.id) || (input.only && !input.only.includes(venue.id))) {
      continue;
    }
    if (venue.meal && input.lunch === false && !(input.only && input.only.includes(venue.id))) {
      skipped.push({ venueId: venue.id, venueName: venue.name, status: venue.assessment.status, reason: "Left out because you turned the lunch stop off." });
      continue;
    }
    if (venue.assessment.status === "unsuitable") {
      const reasons = venue.assessment.closedReason
        ? [venue.assessment.closedReason]
        : Object.entries(venue.assessment.needs).filter(([, verdict]) => verdict.status === "unsuitable").map(([, verdict]) => verdict.reason);
      skipped.push({ venueId: venue.id, venueName: venue.name, status: "unsuitable", reason: reasons.join(" ") });
      continue;
    }
    available.push(venue);
  }

  // A break right now, at the venue the visitor is at.
  const startBreaks = [];
  if (input.breakNow) {
    const inside = kept.length && kept[kept.length - 1].end === from;
    const spot = inside && startVenue ? restSpot(startVenue.doc) : null;
    const length = profile.breakMinutes;
    startBreaks.push({
      start: time(clock),
      end: time(clock + length),
      where: spot ? spot.where : "Where you are now. You are between venues, so there is no published rest spot to name.",
      venueId: startVenue?.id || null,
      evidence: spot ? spot.evidence : [],
    });
    const last = kept[kept.length - 1];
    if (spot && last && last.end === from) {
      // The visitor is still at this venue: rest there, at its published rest spot.
      last.breaks = [...(last.breaks || []), startBreaks[0]];
      last.end = startBreaks[0].end;
      last.why = [...(last.why || []), `Rest break now, for ${length} minutes, at the place the venue publishes for resting.`];
      startBreaks.length = 0;
    }
    clock += length;
    activeSinceRest = 0;
  }

  // Try every order of every small group of venues, and keep the best day.
  const roomFor = Math.max(0, profile.maxStops - kept.length);
  let best = null;
  for (const group of orderedGroups(available, roomFor)) {
    const candidate = schedule(group, { day, needs, sensory, profile, routes: input.routes, lunch: input.lunch !== false, clock, startVenue, activeSinceRest });
    if (candidate && (!best || candidate.score > best.score)) {
      best = candidate;
    }
  }
  const planned = best ? best.stops : [];
  for (const venue of available) {
    if (!planned.some((stop) => stop.venueId === venue.id)) {
      const why = kept.length + planned.length >= profile.maxStops
        ? `Left out to keep the day to ${profile.maxStops} stops for your energy (${profile.label.toLowerCase()}).`
        : "Left out: it does not fit the day's hours and travel.";
      skipped.push({ venueId: venue.id, venueName: venue.name, status: venue.assessment.status, reason: why });
    }
  }
  if (!planned.length && !kept.length) {
    notes.push("No venue fits this day for these needs. Try another day, or change what to plan around.");
  }
  if (startBreaks.length) {
    notes.push(`Rest break ${startBreaks[0].start}–${startBreaks[0].end}: ${startBreaks[0].where}`);
  }
  const stops = [...kept, ...planned];
  return {
    ok: true,
    energy,
    stops,
    skipped,
    notes,
    changes: describeChanges(current, stops, skipped),
  };
}

/**
 * Every order of every group of venues, up to size.
 */
function* orderedGroups(venues, size) {
  const n = venues.length;
  const pick = (chosen, rest) => {
    const out = [];
    if (chosen.length) out.push(chosen);
    if (chosen.length >= size) return out;
    rest.forEach((venue, index) => {
      out.push(...pick([...chosen, venue], [...rest.slice(0, index), ...rest.slice(index + 1)]));
    });
    return out;
  };
  if (n && size) {
    yield* pick([], venues);
  }
}

/**
 * Lay one group of venues out in order, or return null when it cannot fit.
 */
function schedule(group, ctx) {
  const { day, sensory, profile, routes } = ctx;
  let clock = ctx.clock;
  let previous = ctx.startVenue;
  let active = ctx.activeSinceRest;
  let score = 0;
  const stops = [];
  for (const venue of group) {
    const why = [];
    const hours = venue.doc.venue.opening_hours[day];
    if (!hours) {
      return null;
    }
    let route = null;
    if (previous && previous.id !== venue.id) {
      route = routeBetween(routes, previous.id, venue.id);
      const minutes = route ? route.minutes : 20;
      clock += minutes + profile.buffer;
      active += minutes;
      score -= minutes * 0.5;
    }
    const typical = venue.doc.venue.typical_visit_minutes || 60;
    let length = venue.meal ? Math.max(MIN_VISIT, typical) : Math.max(MIN_VISIT, round5(typical * profile.factor));
    if (!venue.meal && length < typical) {
      why.push(`${length} minutes instead of the usual ${typical}, for your energy.`);
    }
    // Candidate start times: as soon as possible, lunchtime, and around published windows.
    const open = toMinutes(hours.open);
    const close = toMinutes(hours.close);
    const earliest = ceil5(Math.max(clock, open));
    const quiet = windowsOn(venue.doc, "quiet", day);
    const busy = windowsOn(venue.doc, "busy", day);
    const starts = new Set([earliest]);
    if (venue.meal && ctx.lunch) starts.add(Math.max(earliest, toMinutes(LUNCH.earliest)));
    for (const window of [...quiet, ...busy]) {
      for (const at of [toMinutes(window.from), toMinutes(window.to)]) {
        if (at >= earliest) starts.add(at);
      }
    }
    let chosen = null;
    for (const start of [...starts].sort((a, b) => a - b)) {
      const end = Math.min(start + length, close);
      if (end - start < Math.min(MIN_VISIT, length)) continue;
      let local = -(start - earliest) * 0.3; // waiting costs a little
      const busyHit = busy.find((window) => overlaps(start, end, toMinutes(window.from), toMinutes(window.to)));
      const quietHit = quiet.find((window) => start >= toMinutes(window.from) && start < toMinutes(window.to));
      if (sensory && busyHit) local -= 60;
      if (sensory) {
        // Reward time spent inside the venue's published quiet windows.
        const quietMinutes = quiet.reduce((sum, window) => sum + Math.max(0, Math.min(end, toMinutes(window.to)) - Math.max(start, toMinutes(window.from))), 0);
        local += quietMinutes * 0.3;
      }
      if (venue.meal && ctx.lunch) {
        local += start >= toMinutes(LUNCH.from) && start <= toMinutes(LUNCH.to) ? 20 : -10;
      }
      if (!chosen || local > chosen.local) chosen = { start, end, local, busyHit, quietHit };
    }
    if (!chosen) {
      return null;
    }
    score += chosen.local;
    if (sensory && chosen.quietHit) {
      why.push(`Starts in a published quiet time (${chosen.quietHit.from}–${chosen.quietHit.to}): "${chosen.quietHit.evidence[0]?.text}"`);
    }
    if (sensory && !chosen.busyHit && busy.length) {
      why.push(`Avoids the published busy time ${busy.map((window) => `${window.from}–${window.to}`).join(", ")}: "${busy[0].evidence[0]?.text}"`);
    }
    if (sensory && chosen.busyHit) {
      why.push(`Overlaps the published busy time ${chosen.busyHit.from}–${chosen.busyHit.to}. No better time fits.`);
    }
    if (venue.meal && ctx.lunch) {
      why.push(chosen.start >= toMinutes(LUNCH.from) && chosen.start <= toMinutes(LUNCH.to) ? "Seated lunch stop." : "Seated food stop, moved away from the usual lunchtime.");
    }
    let start = chosen.start;
    let end = chosen.end;
    // Rest breaks inside the visit, at the place the venue publishes for resting.
    const breaks = [];
    const spot = restSpot(venue.doc);
    if (venue.meal) {
      why.push("Counts as a rest: you sit for the whole stop.");
    } else {
      let cursor = start;
      let left = active;
      while (cursor + (profile.breakEvery - left) < end - 10) {
        const at = ceil5(cursor + Math.max(15, profile.breakEvery - left));
        if (at >= end - 10) break;
        if (!spot) {
          why.push(`You may need a rest around ${time(at)}, but the venue publishes no place to sit. Ask on arrival.`);
          break;
        }
        const breakEnd = at + profile.breakMinutes;
        if (breakEnd + 15 > close) break;
        breaks.push({ start: time(at), end: time(breakEnd), where: spot.where, venueId: venue.id, evidence: spot.evidence });
        end = Math.min(end + profile.breakMinutes, close);
        cursor = breakEnd;
        left = 0;
      }
      if (breaks.length) {
        why.push(`Rest break${breaks.length > 1 ? "s" : ""} every ${profile.breakEvery} minutes on your feet, at a place the venue publishes.`);
      }
    }
    active = venue.meal ? 0 : breaks.length ? end - toMinutes(breaks[breaks.length - 1].end) : active + (end - start);
    // A visit after the visitor's finishing time costs more the later it ends.
    if (end > toMinutes(profile.finishBy)) score -= end - toMinutes(profile.finishBy);
    score += 100 + (venue.meal ? profile.restBonus : 0);
    const status = venue.assessment.status;
    if (status === "unknown") score -= 15;
    if (status === "conditional") score -= 5;
    stops.push({
      venueId: venue.id,
      venueName: venue.name,
      start: time(start),
      end: time(end),
      breaks,
      why,
      travel: route ? { minutes: route.minutes, how: route.how, alternatives: route.alternatives || [] } : null,
      accessSummary: summaryFor(venue.assessment),
      planned: true,
    });
    clock = end;
    previous = venue;
  }
  return { stops, score };
}

/**
 * One or two sentences from the assessment, for the stop card and the calendar.
 */
export function summaryFor(assessment) {
  const parts = Object.entries(assessment.needs).map(([, verdict]) => `${STATUS_INFO[verdict.status].label}: ${verdict.reason}`);
  let text = parts.join(" ");
  if (text.length > 400) {
    text = `${text.slice(0, 399).replace(/\s+\S*$/, "")}…`;
  }
  return text;
}

/**
 * What changed between two itineraries, in plain words.
 */
export function describeChanges(before, after, skipped = []) {
  const changes = [];
  const was = new Map(before.map((stop) => [stop.venueId, stop]));
  const now = new Map(after.map((stop) => [stop.venueId, stop]));
  for (const stop of after) {
    const old = was.get(stop.venueId);
    if (!old) {
      changes.push({ kind: "added", text: `Added ${stop.venueName}, ${stop.start}–${stop.end}.` });
      continue;
    }
    const newBreaks = (stop.breaks || []).filter((item) => !(old.breaks || []).some((oldBreak) => oldBreak.start === item.start));
    const onlyLongerForBreak = old.start === stop.start && stop.end > old.end && newBreaks.length;
    if ((old.start !== stop.start || old.end !== stop.end) && !onlyLongerForBreak) {
      const shorter = (toMinutes(stop.end) - toMinutes(stop.start)) < (toMinutes(old.end) - toMinutes(old.start));
      changes.push({ kind: shorter ? "shortened" : "moved", text: `${shorter ? "Shortened" : "Moved"} ${stop.venueName}: ${old.start}–${old.end} → ${stop.start}–${stop.end}.` });
    }
    for (const item of newBreaks) {
      changes.push({ kind: "break", text: `Rest break at ${stop.venueName}, ${item.start}–${item.end}.` });
    }
  }
  for (const stop of before) {
    if (!now.has(stop.venueId)) {
      const reason = skipped.find((item) => item.venueId === stop.venueId)?.reason;
      changes.push({ kind: "removed", text: `Removed ${stop.venueName}.${reason ? ` ${reason}` : ""}` });
    }
  }
  return changes;
}
