// Spec conformance and Open Access Facts tests.
// Run from the repository root: node --test "tests/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { SiteLint } from "../tools/agentic-web-lint/lint.mjs";
import { validateAccessFacts } from "../tools/access-facts/validate.mjs";
import { accessFactsAction } from "../tools/access-facts/site-action.mjs";
import { buildAll } from "../scripts/export-access-facts.mjs";

const SITES = [".", "venues/tidemark-museum", "venues/kettlewick-cafe", "venues/fernbrook-gardens"];
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

/**
 * A copy of the Tidemark Museum site in a temporary folder, to break on purpose.
 */
function museumCopy() {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), "lint-")), "site");
  cpSync("venues/tidemark-museum", dir, { recursive: true });
  return dir;
}

const errorsOf = (lint) => lint.findings.filter((finding) => finding.level === "error").map((finding) => finding.message);

for (const site of SITES) {
  test(`${site} passes agentic-web-lint with no errors`, async () => {
    const lint = await new SiteLint(site).run();
    assert.deepEqual(errorsOf(lint), []);
  });
}

test("the planner calls each venue by the network name its manifest publishes", () => {
  const planner = readJson("access_day_planner.network.json");
  const peers = planner.tools.flatMap((agent) => agent.tools || []).filter((ref) => /^https:/.test(ref));
  assert.equal(peers.length, 3);
  for (const url of peers) {
    const name = new URL(url).pathname.split("/").pop();
    // A venue on its own origin is published from venues/<host's first label>/.
    const folder = new URL(url).pathname.split("/").slice(-2, -1)[0] || new URL(url).hostname.split(".")[0];
    const manifest = readJson(`venues/${folder}/agent-manifest.json`);
    assert.ok(manifest.networks.some((entry) => entry.name === name), `${url} matches a manifest entry exactly`);
  }
});

test("the lint catches a wrong front agent, a key, an http peer and a peer outside the policy", async () => {
  const dir = museumCopy();
  const manifest = readJson(path.join(dir, "agent-manifest.json"));
  manifest.networks[0].front_man = "someone_else";
  writeFileSync(path.join(dir, "agent-manifest.json"), JSON.stringify(manifest));
  const network = readJson(path.join(dir, "tidemark_museum.network.json"));
  network.tools[0].tools = ["http://peer.example/agents/transit", "https://other.example/agents/tours"];
  writeFileSync(path.join(dir, "tidemark_museum.network.json"), JSON.stringify(network));
  writeFileSync(path.join(dir, "leak.js"), `const key = "sk-proj-${"a".repeat(30)}";`);

  const errors = errorsOf(await new SiteLint(dir, "runtime").run());
  assert.ok(errors.some((message) => /front agent is "someone_else"/.test(message)), "wrong front agent");
  assert.ok(errors.some((message) => /leak\.js contains what looks like a OpenAI-style key/.test(message)), "leaked key");
  assert.ok(errors.some((message) => /must use https: http:\/\/peer\.example/.test(message)), "http peer");
  assert.ok(errors.some((message) => /other\.example.*not in allowed_peers/.test(message)), "peer outside policy");
});

test("the lint catches a missing network file and an unresolved substitution", async () => {
  const dir = museumCopy();
  const network = readJson(path.join(dir, "tidemark_museum.network.json"));
  network.metadata.description = "${SITE_NAME} assistant";
  writeFileSync(path.join(dir, "tidemark_museum.network.json"), JSON.stringify(network));
  let errors = errorsOf(await new SiteLint(dir, "runtime").run());
  assert.ok(errors.some((message) => /substitution/.test(message)));

  const manifest = readJson(path.join(dir, "agent-manifest.json"));
  manifest.networks[0].hocon = "./missing.network.json";
  writeFileSync(path.join(dir, "agent-manifest.json"), JSON.stringify(manifest));
  errors = errorsOf(await new SiteLint(dir, "runtime").run());
  assert.ok(errors.some((message) => /missing\.network\.json is missing/.test(message)));
});

test("each venue's access-facts.json is valid and matches its venue-data.js", async () => {
  for (const { file, text, result } of await buildAll()) {
    assert.ok(result.ok, `${file}: ${JSON.stringify(result.errors)}`);
    assert.equal(readFileSync(file, "utf8"), text, `${file} is stale: run node scripts/export-access-facts.mjs`);
  }
});

test("the example document is valid", () => {
  const result = validateAccessFacts(readJson("tools/access-facts/examples/access-facts.example.json"), "2026-12-08");
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings.map((warning) => warning.path), ["topics.sensory"], "an empty topic is a warning");
});

test("the validator refuses bad hours, missing topics, future dates and unknown fields", () => {
  const doc = readJson("venues/tidemark-museum/access-facts.json");
  doc.venue.opening_hours.tuesday = { open: "17:00", close: "10:00" };
  delete doc.venue.opening_hours.sunday;
  delete doc.topics.toilets;
  doc.last_checked = "2099-01-01";
  doc.rating = 5;
  const paths = validateAccessFacts(doc, "2026-12-08").errors.map((error) => error.path);
  // Features that cited the deleted toilets topic fail too: evidence must resolve.
  assert.deepEqual(paths.sort(), [
    "features.accessible_toilet.evidence[0]",
    "features.changing_place_hoist.evidence[0]",
    "last_checked",
    "rating",
    "topics.toilets",
    "venue.opening_hours.sunday",
    "venue.opening_hours.tuesday",
  ]);
});

test("the drop-in site action reads, filters topics and fails closed on a bad document", async () => {
  const doc = readJson("venues/kettlewick-cafe/access-facts.json");
  const action = accessFactsAction({ doc });
  assert.equal(action.name, "get_access_facts");
  assert.equal(action.effect, "read");
  const some = await action.execute({ topics: ["toilets", "entrance"] });
  assert.equal(some.ok, true);
  assert.deepEqual(Object.keys(some.topics), ["toilets", "entrance"]);
  assert.deepEqual(some.known_barriers, doc.known_barriers);

  const fetched = accessFactsAction({ url: "https://venue.example/access-facts.json", fetchImpl: async () => ({ ok: true, json: async () => ({ spec: "wrong" }) }) });
  const refused = await fetched.execute({});
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /not valid/);
});
