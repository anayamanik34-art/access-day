#!/usr/bin/env node
// Check that a venue site is ready to join an access network such as Access Day.
//
//   node tools/access-facts/join-check.mjs https://your-venue.example/
//   node tools/access-facts/join-check.mjs venues/tidemark-museum/        (a local folder)
//
// It checks what a planner relies on: a valid access-facts.json whose every feature
// points at a published fact, an agent-manifest.json that publishes a network, a network
// file that loads, matching addresses, and (for https sites) the CORS header that lets
// another site's browser read the public files. No dependencies.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { validateAccessFacts } from "./validate.mjs";
import { coverage } from "./assess.mjs";
import { FEATURES } from "./features.mjs";
import { NEED_NAMES } from "./assess.mjs";

/**
 * Run every check on one site.
 *
 * :param target: An http(s) base URL or a local folder.
 * :param fetchImpl: The fetch to use, for tests.
 * :return: {ok, results: [{level: "ok"|"warn"|"error", message}]}.
 */
export async function joinCheck(target, fetchImpl = globalThis.fetch) {
  const results = [];
  const add = (level, message) => results.push({ level, message });
  const remote = /^https?:\/\//i.test(target);
  const base = remote ? (target.endsWith("/") ? target : `${target}/`) : path.resolve(target);

  const read = async (name) => {
    if (!remote) {
      return { text: await readFile(path.join(base, name), "utf8"), cors: null };
    }
    const response = await fetchImpl(new URL(name, base).href);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return { text: await response.text(), cors: response.headers.get("access-control-allow-origin") };
  };

  let facts = null;
  try {
    const file = await read("access-facts.json");
    facts = JSON.parse(file.text);
    if (remote && file.cors !== "*") add("warn", "access-facts.json has no Access-Control-Allow-Origin: * header, so other sites' browsers cannot read it.");
  } catch (error) {
    add("error", `access-facts.json could not be read: ${error.message}`);
  }
  if (facts) {
    const result = validateAccessFacts(facts);
    for (const issue of result.errors) add("error", `access-facts.json ${issue.path}: ${issue.message}`);
    for (const issue of result.warnings) add("warn", `access-facts.json ${issue.path}: ${issue.message}`);
    if (result.ok) add("ok", `access-facts.json is valid ${facts.spec}; every evidence pointer resolves.`);
    const cover = coverage(facts);
    add(cover.published.length ? "ok" : "warn", `${cover.published.length} of ${Object.keys(FEATURES).length} features published with evidence.`);
    if (cover.unknownNeeds.length) add("warn", `Visitors will see Unknown for: ${cover.unknownNeeds.map((need) => NEED_NAMES[need]).join(", ")}.`);
  }

  let manifest = null;
  try {
    const file = await read("agent-manifest.json");
    manifest = JSON.parse(file.text);
    if (remote && file.cors !== "*") add("warn", "agent-manifest.json has no Access-Control-Allow-Origin: * header, so planners on other sites cannot load your network.");
    add("ok", "agent-manifest.json found.");
  } catch (error) {
    add("error", `agent-manifest.json could not be read: ${error.message}`);
  }
  const network = manifest?.networks?.[0];
  if (manifest && !network) add("error", "agent-manifest.json publishes no network.");
  if (network) {
    try {
      const file = await read(String(network.hocon || "").replace(/^\.\//, ""));
      const config = JSON.parse(file.text);
      const agents = (config.tools || []).filter((agent) => !agent.toolbox);
      add("ok", `Network "${network.name}" loads (${agents.length} agent${agents.length === 1 ? "" : "s"}).`);
    } catch (error) {
      add("error", `The network file ${network.hocon} could not be read: ${error.message}`);
    }
    if (facts?.venue?.agent_network && remote) {
      const expected = new URL(network.name, base).href;
      if (facts.venue.agent_network !== expected) add("warn", `access-facts.json venue.agent_network is ${facts.venue.agent_network}, but this site publishes ${expected}.`);
    }
    add("ok", `Planners add this address to their tools: ${remote ? new URL(network.name, base).href : `<your https site>/${network.name}`}`);
  }
  return { ok: !results.some((item) => item.level === "error"), results };
}

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const target = process.argv[2];
  if (!target) {
    console.error("Usage: node join-check.mjs <https://your-venue.example/ or a local folder>");
    process.exit(2);
  }
  const { ok, results } = await joinCheck(target);
  for (const item of results) console.log(`${item.level.padEnd(5)} ${item.message}`);
  console.log(ok ? "Ready to join." : "Not ready yet: fix the errors above.");
  process.exit(ok ? 0 : 1);
}
