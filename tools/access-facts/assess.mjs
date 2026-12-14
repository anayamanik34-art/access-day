// Open Access Facts assessor: does this venue work for these access needs on this day?
//
// It reads only a venue's published Open Access Facts (version 0.2 features and time
// windows) and gives each need one of four statuses, each with the venue's own words as
// evidence:
//
//   suitable     the published facts show the need is met
//   conditional  met with a limit or a step to take, which the reason names
//   unsuitable   the published facts show it is not met (or the venue is closed)
//   unknown      the venue publishes nothing that settles it: ask before you go
//
// It never fills a gap. A feature the venue does not publish makes the answer unknown.
// Works in Node and the browser, with no dependencies:
//   import { assessVenue } from "./assess.mjs";
//   const result = assessVenue(doc, { needs: ["wheelchair"], day: "tuesday" });
import { FEATURES, resolveEvidence } from "./features.mjs";

export const STATUSES = ["suitable", "conditional", "unknown", "unsuitable"];

/**
 * The words and order of each status. Higher rank is worse for the visitor.
 */
export const STATUS_INFO = {
  suitable: { label: "Suitable", rank: 0, icon: "✓", meaning: "The venue's published facts show this need is met." },
  conditional: { label: "Conditional", rank: 1, icon: "!", meaning: "Met with a limit or a step to take first. Read the reason." },
  unknown: { label: "Unknown", rank: 2, icon: "?", meaning: "The venue publishes nothing that settles this. Ask before you go." },
  unsuitable: { label: "Unsuitable", rank: 3, icon: "✕", meaning: "The venue's published facts show this need is not met." },
};

/**
 * The access needs the assessor knows, with their plain names.
 */
export const NEED_NAMES = {
  wheelchair: "Wheelchair or scooter",
  limited_walking: "Short walks only",
  needs_rest: "Regular rest",
  changing_room: "Changing room with hoist",
  low_vision: "Low vision or blind",
  deaf_hoh: "Deaf or hard of hearing",
  sensory: "Quiet, no flashing lights",
  assistance_dog: "Assistance dog",
  food_needs: "Food needs",
};

/**
 * The worst of several statuses.
 */
export function worstStatus(statuses) {
  return statuses.reduce((worst, status) => (STATUS_INFO[status].rank > STATUS_INFO[worst].rank ? status : worst), "suitable");
}

/**
 * Minutes since midnight for "HH:MM".
 */
export function toMinutes(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

/**
 * The venue's published time windows of one kind on one day, clipped to its hours.
 *
 * :return: A list of {from, to, evidence: [{pointer, text}]}.
 */
export function windowsOn(doc, kind, day) {
  const hours = doc?.venue?.opening_hours?.[day];
  if (!hours) {
    return [];
  }
  return (doc.time_windows || [])
    .filter((window) => window.kind === kind && window.days.includes(day))
    .map((window) => ({
      from: window.from < hours.open ? hours.open : window.from,
      to: window.to > hours.close ? hours.close : window.to,
      evidence: quote(doc, window.evidence),
    }))
    .filter((window) => window.from < window.to);
}

/**
 * Resolve evidence pointers to the venue's own words. Pointers that do not resolve are
 * dropped, never replaced.
 */
function quote(doc, pointers = []) {
  return pointers
    .map((pointer) => ({ pointer, ...resolveEvidence(doc, pointer) }))
    .filter((item) => typeof item.text === "string");
}

/**
 * Read one feature: {known, value, evidence}.
 */
function feature(doc, id) {
  const published = doc?.features?.[id];
  if (!published || typeof published.value !== "boolean") {
    return { id, known: false, value: null, evidence: [] };
  }
  const evidence = quote(doc, published.evidence);
  // A feature whose evidence does not resolve is treated as not published.
  return evidence.length ? { id, known: true, value: published.value, evidence } : { id, known: false, value: null, evidence: [] };
}

/**
 * Build a verdict from the features it used.
 */
function verdict(status, reason, used, extra = {}) {
  const evidence = [];
  const seen = new Set();
  for (const item of used) {
    for (const quoteItem of item.evidence) {
      if (!seen.has(quoteItem.pointer)) {
        seen.add(quoteItem.pointer);
        evidence.push(quoteItem);
      }
    }
  }
  return { status, reason, evidence, ...extra };
}

const unknownFor = (what) => verdict("unknown", `The venue publishes nothing about ${what}. Ask the venue before you go.`, []);

/**
 * The rules, one per need. Each returns {status, reason, evidence, advice?}. Each rule
 * uses only features the venue published, and says unknown when one it needs is missing.
 */
const RULES = {
  wheelchair(doc) {
    const entrance = feature(doc, "step_free_entrance");
    const ramp = feature(doc, "ramp_on_request");
    const inside = feature(doc, "step_free_throughout");
    const toilet = feature(doc, "accessible_toilet");
    if (!entrance.known) {
      return unknownFor("a step-free entrance");
    }
    if (!entrance.value && !ramp.known) {
      return verdict("unknown", "The entrance has a step, and the venue does not say whether a ramp is available. Ask the venue before you go.", [entrance]);
    }
    if (!entrance.value && !ramp.value) {
      return verdict("unsuitable", "There is no step-free way in.", [entrance, ramp]);
    }
    const limits = [];
    const used = [entrance];
    if (!entrance.value) {
      limits.push("there is a step at the entrance, with a ramp on request");
      used.push(ramp);
    }
    if (inside.known && !inside.value) {
      limits.push("some areas are not step-free");
      used.push(inside);
    }
    if (toilet.known) {
      used.push(toilet);
      if (!toilet.value) {
        limits.push("there is no accessible toilet");
      }
    }
    if (!inside.known) {
      return verdict(limits.length ? "conditional" : "unknown", `${limits.length ? `Step-free entry, but ${limits.join(" and ")}. ` : "There is a way in. "}The venue does not say whether every area is step-free.`, used);
    }
    return limits.length
      ? verdict("conditional", `Usable, but ${limits.join(" and ")}.`, used, { advice: !entrance.value ? "Ring ahead or use the bell for the ramp." : undefined })
      : verdict("suitable", "Step-free in and throughout.", used);
  },

  limited_walking(doc) {
    const seating = feature(doc, "seating_throughout");
    const loan = feature(doc, "mobility_aid_loan");
    const inside = feature(doc, "step_free_throughout");
    if (!seating.known) {
      return unknownFor("seating along the way");
    }
    const used = [seating, loan, inside].filter((item) => item.known);
    if (!seating.value) {
      return verdict("conditional", "The venue says there is little seating along the way.", used);
    }
    if (inside.known && !inside.value) {
      return verdict("conditional", "Seating along the way, but some areas involve stairs or rough ground.", used);
    }
    return verdict("suitable", loan.known && loan.value ? "Seating along the way, and mobility aids to borrow." : "Seating along the way.", used);
  },

  needs_rest(doc) {
    const seating = feature(doc, "seating_throughout");
    const quiet = feature(doc, "quiet_space");
    if (!seating.known && !quiet.known) {
      return unknownFor("places to sit and rest");
    }
    const used = [seating, quiet].filter((item) => item.known);
    if (seating.known && seating.value) {
      return verdict("suitable", quiet.known && quiet.value ? "Seating throughout, and a quieter place to rest." : "Seating throughout.", used);
    }
    if (quiet.known && quiet.value) {
      return verdict("conditional", seating.known ? "A quieter place to rest, but little seating elsewhere." : "A quieter place to rest. The venue does not say how much seating there is elsewhere.", used);
    }
    if (!seating.known || !quiet.known) {
      return verdict("unknown", "The venue publishes only part of what is needed to judge places to rest. Ask the venue before you go.", used);
    }
    return verdict("unsuitable", "The venue says there is little seating or rest space.", used);
  },

  changing_room(doc) {
    const room = feature(doc, "changing_place_hoist");
    if (!room.known) {
      return unknownFor("a changing room with a hoist");
    }
    return room.value
      ? verdict("suitable", "Full changing room with a hoist.", [room])
      : verdict("unsuitable", "No changing room with a hoist.", [room]);
  },

  low_vision(doc) {
    const found = ["large_print_or_braille", "audio_or_read_aloud", "tactile"].map((id) => feature(doc, id)).filter((item) => item.known);
    if (!found.length) {
      return unknownFor("support for blind or low-vision visitors");
    }
    const offered = found.filter((item) => item.value);
    if (!offered.length && found.length < 3) {
      return verdict("unknown", "The venue lists some kinds of non-visual support as not offered, and says nothing about the others. Ask the venue before you go.", found);
    }
    if (!offered.length) {
      return verdict("unsuitable", "The venue says it offers no large print, audio or tactile support.", found);
    }
    return verdict(offered.length >= 2 ? "suitable" : "conditional", offered.length >= 2 ? "Several kinds of non-visual support." : "One kind of non-visual support.", found);
  },

  deaf_hoh(doc) {
    const loop = feature(doc, "hearing_loop");
    const written = feature(doc, "captions_or_written");
    const sign = feature(doc, "sign_language");
    const found = [loop, written, sign].filter((item) => item.known);
    if (!found.length) {
      return unknownFor("hearing support");
    }
    if ((loop.known && loop.value) || (sign.known && sign.value)) {
      const parts = [];
      if (loop.known && loop.value) parts.push("a hearing loop");
      if (sign.known && sign.value) parts.push("sign language support");
      if (written.known && written.value) parts.push("written or captioned information");
      const text = parts.join(", ").replace(/, ([^,]*)$/, " and $1");
      return verdict("suitable", `${text.charAt(0).toUpperCase()}${text.slice(1)}.`, found);
    }
    if (written.known && written.value) {
      return verdict("conditional", loop.known && !loop.value ? "No hearing loop, but information is written down." : "Information is written down.", found);
    }
    if (found.length < 3) {
      return verdict("unknown", "The venue lists some hearing support as not offered, and says nothing about the rest. Ask the venue before you go.", found);
    }
    return verdict("unsuitable", "The venue says it has no hearing loop or written alternative.", found);
  },

  sensory(doc, day) {
    const hazard = feature(doc, "loud_or_flashing");
    const kit = feature(doc, "sensory_kit");
    const quietSpace = feature(doc, "quiet_space");
    const quietWindows = day ? windowsOn(doc, "quiet", day) : [];
    const busyWindows = day ? windowsOn(doc, "busy", day) : [];
    if (!hazard.known) {
      return unknownFor("noise, crowds or flashing lights");
    }
    const used = [hazard, kit, quietSpace].filter((item) => item.known);
    const windowEvidence = [...quietWindows, ...busyWindows].map((window) => ({ evidence: window.evidence }));
    const busyText = busyWindows.length ? ` Busy ${busyWindows.map((window) => `${window.from}–${window.to}`).join(" and ")}.` : "";
    if (!hazard.value) {
      return busyWindows.length
        ? verdict("conditional", `Calm, but busy at times.${busyText}`, [...used, ...windowEvidence], { avoid: busyWindows, prefer: quietWindows })
        : verdict("suitable", "Calm, with no loud or flashing areas listed.", used, { prefer: quietWindows });
    }
    const helps = [];
    if (kit.known && kit.value) helps.push("ear defenders or a sensory map");
    if (quietSpace.known && quietSpace.value) helps.push("a quieter place to sit");
    if (quietWindows.length) helps.push(`quieter times (${quietWindows.map((window) => `${window.from}–${window.to}`).join(", ")})`);
    if (!helps.length && (!kit.known || !quietSpace.known)) {
      return verdict("unknown", `Loud or flashing areas, and the venue does not say whether anything softens them. Ask the venue before you go.${busyText}`, [...used, ...windowEvidence], { avoid: busyWindows });
    }
    if (!helps.length) {
      return verdict("unsuitable", `Loud or flashing areas, with nothing published to soften them.${busyText}`, [...used, ...windowEvidence], { avoid: busyWindows });
    }
    return verdict("conditional", `Loud or flashing areas, softened by ${helps.join(", ")}.${busyText}`, [...used, ...windowEvidence], { avoid: busyWindows, prefer: quietWindows, advice: quietWindows.length ? `Go ${quietWindows[0].from}–${quietWindows[0].to}.` : undefined });
  },

  assistance_dog(doc) {
    const welcome = feature(doc, "assistance_dogs_welcome");
    const limits = feature(doc, "assistance_dog_restrictions");
    if (!welcome.known) {
      return unknownFor("assistance dogs");
    }
    if (!welcome.value) {
      return verdict("unsuitable", "Assistance dogs are not allowed.", [welcome]);
    }
    return limits.known && limits.value
      ? verdict("conditional", "Welcome, except in some areas.", [welcome, limits])
      : verdict("suitable", "Assistance dogs welcome.", [welcome]);
  },

  food_needs(doc) {
    const info = feature(doc, "allergen_info");
    if (!info.known) {
      return unknownFor("food or allergens");
    }
    // Food needs are personal, so the best published answer is still a check to make.
    return info.value
      ? verdict("conditional", "Allergen information is kept for every dish. Check it for your own needs.", [info])
      : verdict("unsuitable", "No allergen information.", [info]);
  },
};

export const KNOWN_NEEDS = Object.keys(RULES);

/**
 * Assess one venue for a visitor.
 *
 * :param doc: The venue's Open Access Facts document.
 * :param options.needs: Need ids from KNOWN_NEEDS. Unknown ids get an "unknown" verdict.
 * :param options.day: A day of the week, or null for any day.
 * :return: {venueId, name, status, open, hours, needs: {need: verdict}, closedReason,
 *   lastChecked}. Every verdict's evidence quotes the venue's own published words.
 */
export function assessVenue(doc, { needs = [], day = null } = {}) {
  const result = {
    venueId: doc?.venue?.id,
    name: doc?.venue?.name,
    lastChecked: doc?.last_checked || null,
    day: day,
    open: null,
    hours: null,
    needs: {},
  };
  const statuses = [];
  if (day) {
    const hours = doc?.venue?.opening_hours?.[day];
    result.open = Boolean(hours);
    result.hours = hours || null;
    if (!hours) {
      result.closedReason = `Closed on ${day[0].toUpperCase()}${day.slice(1)}.`;
      statuses.push("unsuitable");
    }
  }
  for (const need of needs) {
    const rule = RULES[need];
    const answer = rule ? rule(doc, day) : unknownFor(need.replace(/_/g, " "));
    result.needs[need] = answer;
    statuses.push(answer.status);
  }
  result.status = statuses.length ? worstStatus(statuses) : "unknown";
  result.summary = result.closedReason
    || (needs.length ? `${STATUS_INFO[result.status].label} for ${needs.length === 1 ? "this need" : "these needs"}.` : "Choose your access needs to see how this venue fits.");
  return result;
}

/**
 * How much of the feature vocabulary a document publishes. Used by the onboarding studio.
 *
 * :return: {published: [ids], missing: [ids], unknownNeeds: [needs]}.
 */
export function coverage(doc) {
  const published = Object.keys(FEATURES).filter((id) => feature(doc, id).known);
  const missing = Object.keys(FEATURES).filter((id) => !published.includes(id));
  const unknownNeeds = KNOWN_NEEDS.filter((need) => RULES[need](doc, null).status === "unknown");
  return { published, missing, unknownNeeds };
}
