#!/usr/bin/env node
// Validate an Open Access Facts document (access-facts.schema.json, versions 0.1 and 0.2).
//
// No dependencies. Works in Node and in the browser:
//   import { validateAccessFacts } from "./validate.mjs";
//   const { ok, errors } = validateAccessFacts(document);
//
// From the command line, pass files or URLs:
//   node tools/access-facts/validate.mjs venues/*/access-facts.json
//   node tools/access-facts/validate.mjs https://example.org/venue/access-facts.json
//
// It checks everything the JSON Schema says, plus rules a schema cannot say: a closing
// time is after the opening time, last_checked is a real, past date, and (version 0.2)
// every feature and time window points at a published fact that exists.
import { FEATURE_IDS, WINDOW_KINDS, resolveEvidence } from "./features.mjs";

export const SPEC = "open-access-facts/0.2";
export const SPECS = ["open-access-facts/0.1", SPEC];

export const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

export const TOPICS = [
  "arrival",
  "entrance",
  "getting_around",
  "toilets",
  "seating_and_rest",
  "sensory",
  "hearing",
  "sight",
  "assistance",
];

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const VENUE_KEYS = ["id", "name", "kind", "address", "phone", "email", "page", "agent_network", "opening_hours", "quiet_times", "typical_visit_minutes"];
const TOP_KEYS = ["$schema", "spec", "venue", "last_checked", "topics", "known_barriers", "cannot_do_here", "features", "time_windows"];

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isText = (value) => typeof value === "string" && value.trim().length > 0;

/**
 * Check one document.
 *
 * :param doc: The parsed JSON.
 * :param today: The date to compare last_checked with, as YYYY-MM-DD. Defaults to today.
 * :return: {ok, errors, warnings}, where each error and warning is {path, message}.
 */
export function validateAccessFacts(doc, today = new Date().toISOString().slice(0, 10)) {
  const errors = [];
  const warnings = [];
  const fail = (path, message) => errors.push({ path, message });

  if (!isObject(doc)) {
    fail("", "The document must be a JSON object.");
    return { ok: false, errors, warnings };
  }
  for (const key of Object.keys(doc)) {
    if (!TOP_KEYS.includes(key)) {
      fail(key, `Unknown field "${key}".`);
    }
  }
  if (!SPECS.includes(doc.spec)) {
    fail("spec", `"spec" must be "${SPEC}" (or the older "${SPECS[0]}").`);
  }
  if (doc.spec === SPECS[0] && ("features" in doc || "time_windows" in doc)) {
    fail("spec", `"features" and "time_windows" need "spec": "${SPEC}".`);
  }

  const venue = doc.venue;
  if (!isObject(venue)) {
    fail("venue", "\"venue\" must be an object.");
  } else {
    for (const key of Object.keys(venue)) {
      if (!VENUE_KEYS.includes(key)) {
        fail(`venue.${key}`, `Unknown field "${key}".`);
      }
    }
    if (typeof venue.id !== "string" || !/^[a-z0-9_]+$/.test(venue.id)) {
      fail("venue.id", "\"id\" must use only a-z, 0-9 and _.");
    }
    if (!isText(venue.name)) {
      fail("venue.name", "\"name\" is required.");
    }
    for (const key of ["kind", "address", "phone", "email", "page", "agent_network", "quiet_times"]) {
      if (key in venue && typeof venue[key] !== "string") {
        fail(`venue.${key}`, `"${key}" must be text.`);
      }
    }
    if ("typical_visit_minutes" in venue && !(Number.isInteger(venue.typical_visit_minutes) && venue.typical_visit_minutes >= 1)) {
      fail("venue.typical_visit_minutes", "Must be a whole number of minutes, 1 or more.");
    }
    checkHours(venue.opening_hours, fail);
  }

  if (typeof doc.last_checked !== "string" || !DATE.test(doc.last_checked) || Number.isNaN(Date.parse(doc.last_checked))) {
    fail("last_checked", "\"last_checked\" must be a date written YYYY-MM-DD.");
  } else if (doc.last_checked > today) {
    fail("last_checked", `"last_checked" (${doc.last_checked}) is in the future.`);
  } else {
    const days = (Date.parse(today) - Date.parse(doc.last_checked)) / 86_400_000;
    if (days > 365) {
      warnings.push({ path: "last_checked", message: `These facts were last checked ${Math.floor(days)} days ago.` });
    }
  }

  if (!isObject(doc.topics)) {
    fail("topics", "\"topics\" must be an object.");
  } else {
    for (const key of TOPICS) {
      if (!(key in doc.topics)) {
        fail(`topics.${key}`, `Topic "${key}" is required. Use an empty facts list if there is nothing to say.`);
      }
    }
    for (const [key, topic] of Object.entries(doc.topics)) {
      checkTopic(topic, `topics.${key}`, fail);
      if (isObject(topic) && Array.isArray(topic.facts) && topic.facts.length === 0) {
        warnings.push({ path: `topics.${key}`, message: "This topic has no facts yet." });
      }
    }
  }

  checkTextList(doc.known_barriers, "known_barriers", fail, true);
  if ("cannot_do_here" in doc) {
    checkTextList(doc.cannot_do_here, "cannot_do_here", fail, false);
  }
  if ("features" in doc) {
    checkFeatures(doc, fail);
  }
  if ("time_windows" in doc) {
    checkWindows(doc, fail);
  }
  return { ok: errors.length === 0, errors, warnings };
}

function checkEvidence(doc, evidence, path, fail) {
  if (!Array.isArray(evidence) || evidence.length === 0) {
    fail(path, "Name at least one published fact as evidence, such as \"entrance.0\".");
    return;
  }
  evidence.forEach((pointer, index) => {
    if (!resolveEvidence(doc, pointer)) {
      fail(`${path}[${index}]`, `"${pointer}" does not point at a published fact.`);
    }
  });
}

function checkFeatures(doc, fail) {
  if (!isObject(doc.features)) {
    fail("features", "\"features\" must be an object.");
    return;
  }
  for (const [key, feature] of Object.entries(doc.features)) {
    const path = `features.${key}`;
    if (!FEATURE_IDS.includes(key)) {
      fail(path, `Unknown feature "${key}".`);
      continue;
    }
    if (!isObject(feature) || typeof feature.value !== "boolean") {
      fail(path, "Use {\"value\": true or false, \"evidence\": [\"topic.index\"]}.");
      continue;
    }
    for (const field of Object.keys(feature)) {
      if (field !== "value" && field !== "evidence") {
        fail(`${path}.${field}`, `Unknown field "${field}".`);
      }
    }
    checkEvidence(doc, feature.evidence, `${path}.evidence`, fail);
  }
}

function checkWindows(doc, fail) {
  if (!Array.isArray(doc.time_windows)) {
    fail("time_windows", "\"time_windows\" must be a list.");
    return;
  }
  doc.time_windows.forEach((window, index) => {
    const path = `time_windows[${index}]`;
    if (!isObject(window)) {
      fail(path, "Use {kind, days, from, to, evidence}.");
      return;
    }
    for (const field of Object.keys(window)) {
      if (!["kind", "days", "from", "to", "evidence"].includes(field)) {
        fail(`${path}.${field}`, `Unknown field "${field}".`);
      }
    }
    if (!WINDOW_KINDS.includes(window.kind)) {
      fail(`${path}.kind`, `"kind" must be one of ${WINDOW_KINDS.join(", ")}.`);
    }
    if (!Array.isArray(window.days) || !window.days.length || window.days.some((day) => !DAYS.includes(day))) {
      fail(`${path}.days`, "List one or more days of the week.");
    }
    if (!TIME.test(window.from ?? "") || !TIME.test(window.to ?? "") || window.to <= window.from) {
      fail(path, "\"from\" and \"to\" must be HH:MM, with \"to\" after \"from\".");
    }
    checkEvidence(doc, window.evidence, `${path}.evidence`, fail);
  });
}

function checkHours(hours, fail) {
  if (!isObject(hours)) {
    fail("venue.opening_hours", "\"opening_hours\" must list all seven days.");
    return;
  }
  for (const key of Object.keys(hours)) {
    if (!DAYS.includes(key)) {
      fail(`venue.opening_hours.${key}`, `"${key}" is not a day of the week.`);
    }
  }
  for (const day of DAYS) {
    const path = `venue.opening_hours.${day}`;
    if (!(day in hours)) {
      fail(path, `"${day}" is missing. Use null when closed.`);
      continue;
    }
    const slot = hours[day];
    if (slot === null) {
      continue;
    }
    if (!isObject(slot) || !TIME.test(slot.open ?? "") || !TIME.test(slot.close ?? "") || Object.keys(slot).length !== 2) {
      fail(path, "Use null, or {\"open\": \"HH:MM\", \"close\": \"HH:MM\"}.");
    } else if (slot.close <= slot.open) {
      fail(path, `Closes (${slot.close}) before it opens (${slot.open}).`);
    }
  }
}

function checkTopic(topic, path, fail) {
  if (!isObject(topic)) {
    fail(path, "A topic must be {\"title\", \"facts\"}.");
    return;
  }
  for (const key of Object.keys(topic)) {
    if (key !== "title" && key !== "facts") {
      fail(`${path}.${key}`, `Unknown field "${key}".`);
    }
  }
  if (!isText(topic.title)) {
    fail(`${path}.title`, "\"title\" is required.");
  }
  checkTextList(topic.facts, `${path}.facts`, fail, true);
}

function checkTextList(list, path, fail, required) {
  if (!Array.isArray(list)) {
    if (required) {
      fail(path, "Must be a list of text.");
    }
    return;
  }
  list.forEach((item, index) => {
    if (!isText(item)) {
      fail(`${path}[${index}]`, "Must be non-empty text.");
    }
  });
}

/**
 * Command-line entry: validate each file or URL and exit 1 if any fails.
 */
async function main(targets) {
  if (!targets.length) {
    console.error("Usage: node validate.mjs <access-facts.json file or URL> ...");
    process.exit(2);
  }
  const { readFile } = await import("node:fs/promises");
  let failed = 0;
  for (const target of targets) {
    let doc;
    try {
      const text = /^https?:\/\//.test(target) ? await (await fetch(target)).text() : await readFile(target, "utf8");
      doc = JSON.parse(text);
    } catch (error) {
      console.log(`FAIL ${target}: ${error.message}`);
      failed += 1;
      continue;
    }
    const result = validateAccessFacts(doc);
    console.log(`${result.ok ? "ok  " : "FAIL"} ${target}`);
    for (const error of result.errors) {
      console.log(`  error ${error.path}: ${error.message}`);
    }
    for (const warning of result.warnings) {
      console.log(`  warn  ${warning.path}: ${warning.message}`);
    }
    failed += result.ok ? 0 : 1;
  }
  process.exit(failed ? 1 : 0);
}

if (typeof process !== "undefined" && process.argv?.[1]) {
  const { fileURLToPath } = await import("node:url");
  const { resolve } = await import("node:path");
  if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    await main(process.argv.slice(2));
  }
}
