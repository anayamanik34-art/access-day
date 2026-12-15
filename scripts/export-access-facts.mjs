// Publish each venue's access facts as Open Access Facts (tools/access-facts/).
//
// It reads venues/<venue>/js/venue-data.js, the same facts the page and the venue's
// agent read, and writes venues/<venue>/access-facts.json next to the venue's
// agent-manifest.json. Run it after changing a venue's facts:
//   node scripts/export-access-facts.mjs           # write the files
//   node scripts/export-access-facts.mjs --check   # fail if a file is out of date
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { SPEC, validateAccessFacts } from "../tools/access-facts/validate.mjs";

const PUBLISHED_BASE = "https://anayamanik34-art.github.io/access-day";
// Venues published on their own origin (scripts/publish-venue.mjs), not under the planner.
export const OWN_ORIGIN = { "kettlewick-cafe": "https://kettlewick-cafe.github.io" };
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Turn one venue-data.js VENUE object into an Open Access Facts document.
 *
 * :param data: The VENUE export.
 * :param folder: The venue's folder name under venues/.
 * :return: The document, ready to write as JSON.
 */
export function toAccessFacts(data, folder) {
  const base = OWN_ORIGIN[folder] || `${PUBLISHED_BASE}/venues/${folder}`;
  return {
    $schema: `${PUBLISHED_BASE}/tools/access-facts/access-facts.schema.json`,
    spec: SPEC,
    venue: {
      id: data.id,
      name: data.name,
      kind: data.kind,
      address: data.address,
      phone: data.phone,
      email: data.email,
      page: `${base}/`,
      agent_network: `${base}/${data.id}`,
      opening_hours: data.hours,
      quiet_times: data.quietTimes,
      typical_visit_minutes: data.typicalVisitMinutes,
    },
    last_checked: data.lastChecked,
    topics: data.topics,
    known_barriers: data.barriers,
    cannot_do_here: data.cannotDo,
    features: data.features,
    time_windows: data.timeWindows,
  };
}

/**
 * Build every venue's document.
 *
 * :return: A list of {file, text, result}.
 */
export async function buildAll() {
  const venuesDir = path.join(repo, "venues");
  const out = [];
  for (const folder of readdirSync(venuesDir).sort()) {
    const dataFile = path.join(venuesDir, folder, "js", "venue-data.js");
    if (!existsSync(dataFile)) {
      continue;
    }
    const { VENUE } = await import(pathToFileURL(dataFile).href);
    const doc = toAccessFacts(VENUE, folder);
    out.push({
      file: path.join(venuesDir, folder, "access-facts.json"),
      text: `${JSON.stringify(doc, null, 2)}\n`,
      result: validateAccessFacts(doc),
    });
  }
  return out;
}

if (path.resolve(process.argv[1] || "") === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes("--check");
  let failed = 0;
  for (const { file, text, result } of await buildAll()) {
    const name = path.relative(repo, file);
    if (!result.ok) {
      console.log(`FAIL ${name}: ${result.errors.map((e) => `${e.path} ${e.message}`).join("; ")}`);
      failed += 1;
    } else if (check) {
      const current = existsSync(file) ? readFileSync(file, "utf8") : "";
      if (current !== text) {
        console.log(`STALE ${name}: run node scripts/export-access-facts.mjs`);
        failed += 1;
      } else {
        console.log(`ok ${name}`);
      }
    } else {
      writeFileSync(file, text);
      console.log(`wrote ${name}`);
    }
  }
  process.exit(failed ? 1 : 0);
}
