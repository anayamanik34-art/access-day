#!/usr/bin/env node
// agentic-web-lint: check an agentic website folder against the Open Agentic Web
// MVP spec (Profile 0.3) before you publish it.
//
// Usage:
//   node tools/agentic-web-lint/lint.mjs <site folder> [--runtime <runtime folder>] [--json]
//
// It reads only files on disk, so it runs in CI before anything is deployed. It
// validates each network with the site's own browser runtime (runtime/kernel.js), the
// same code a visitor's browser will run, so "passes here" means "loads there".
// Each finding names the spec section it comes from. It exits with code 1 on errors.
//
// The official check_partner.mjs checks a site that is already live, over HTTP (CORS,
// redirects, the action bridge). This tool checks the folder before it goes live.
// Use both.

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

/**
 * Hosts where http is allowed (spec 3.2: HTTPS is required except during local development).
 */
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Patterns that look like a real credential. A public agentic site must never ship one
 * (spec 4, credential handling). Each has a name for the report.
 */
const SECRET_PATTERNS = [
  ["OpenAI-style key", /\bsk-(?:proj-|or-v1-|ant-)?[A-Za-z0-9_-]{20,}/],
  ["Anthropic key", /\bsk-ant-[A-Za-z0-9_-]{20,}/],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["AWS access key id", /\bAKIA[0-9A-Z]{16}\b/],
  ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{30,}\b/],
  ["Bearer token", /Bearer\s+[A-Za-z0-9._-]{30,}/],
  ["Hard-coded api_key value", /["']?api[_-]?key["']?\s*[:=]\s*["'][A-Za-z0-9._-]{16,}["']/i],
];

/**
 * File types scanned for secrets.
 */
const TEXT_EXTENSIONS = new Set([".js", ".mjs", ".json", ".html", ".hocon", ".css", ".md", ".txt"]);

/**
 * Folders never scanned for secrets.
 */
const SKIP_DIRS = new Set([".git", "node_modules"]);

/**
 * Collects findings for one site folder.
 */
export class SiteLint {
  /**
   * :param siteDir: The folder that holds agent-manifest.json.
   * :param runtimeDir: The browser runtime folder to validate with. Defaults to <siteDir>/runtime.
   */
  constructor(siteDir, runtimeDir) {
    this.siteDir = path.resolve(siteDir);
    this.runtimeDir = path.resolve(runtimeDir || path.join(this.siteDir, "runtime"));
    this.findings = [];
  }

  /**
   * Record one finding.
   *
   * :param level: "error", "warning" or "ok".
   * :param section: The spec section, such as "3.3".
   * :param message: What was found, in plain words.
   */
  add(level, section, message) {
    this.findings.push({ level, section, message });
  }

  /**
   * Read and parse a JSON file in the site, or record an error and return null.
   */
  readJson(relative, section) {
    const file = path.join(this.siteDir, relative);
    if (!existsSync(file)) {
      this.add("error", section, `${relative} is missing.`);
      return null;
    }
    try {
      return JSON.parse(readFileSync(file, "utf8"));
    } catch (error) {
      this.add("error", section, `${relative} is not valid JSON: ${error.message}`);
      return null;
    }
  }

  /**
   * Run every check.
   *
   * :return: This object, with findings filled in.
   */
  async run() {
    const manifest = this.readJson("agent-manifest.json", "3.3");
    if (manifest) {
      await this.checkManifest(manifest);
    }
    this.checkLinks(manifest);
    this.checkSecrets();
    return this;
  }

  /**
   * Spec 3.3: the manifest lists networks with name, front_man and hocon, top-site router
   * metadata and peer policy. Then check each network it lists.
   */
  async checkManifest(manifest) {
    const networks = Array.isArray(manifest.networks) ? manifest.networks : [];
    if (!networks.length) {
      this.add("error", "3.3", "agent-manifest.json lists no networks.");
    }
    const names = new Set();
    for (const entry of networks) {
      for (const key of ["name", "front_man", "hocon"]) {
        if (typeof entry[key] !== "string" || !entry[key].trim()) {
          this.add("error", "3.3", `A manifest network entry has no "${key}".`);
        }
      }
      if (names.has(entry.name)) {
        this.add("error", "3.2", `Two manifest entries are named "${entry.name}"; a peer URL must match exactly one.`);
      }
      names.add(entry.name);
      if (typeof entry.name === "string" && !/^[A-Za-z0-9_.-]+$/.test(entry.name)) {
        this.add("error", "3.2", `Network name "${entry.name}" cannot be the last path part of a peer URL.`);
      }
    }
    const router = manifest.llm_router;
    if (!router || typeof router.base_url !== "string") {
      this.add("error", "3.3", "agent-manifest.json has no llm_router.base_url (top-site LLM router metadata).");
    } else {
      this.checkUrl(router.base_url, "4", "llm_router.base_url");
    }
    if (!manifest.peer_policy && !Array.isArray(manifest.allowed_peers)) {
      this.add("error", "3.3", "agent-manifest.json has no peer policy (peer_policy or allowed_peers).");
    }
    if (manifest.actions) {
      this.checkActions(manifest.actions);
    }
    if (manifest.coded_tools || manifest.coded_tool_bundle) {
      const bundle = manifest.coded_tools || manifest.coded_tool_bundle;
      if (!bundle.integrity && !bundle.sri) {
        this.add("warning", "5", "The coded-tool bundle has no SRI digest; callers cannot check it has not changed.");
      }
    }
    for (const entry of networks) {
      if (typeof entry.hocon === "string") {
        await this.checkNetwork(entry, manifest);
      }
    }
  }

  /**
   * Spec 2.1, 2.2 and 3.1: the resolved network is data only, validates in the runtime,
   * has the stated front agent, and every agent has a description, instructions and
   * an input schema.
   */
  async checkNetwork(entry, manifest) {
    if (/^https?:\/\//i.test(entry.hocon)) {
      this.add("warning", "3.3", `Network "${entry.name}" is hosted elsewhere (${entry.hocon}); this tool checks only local files.`);
      return;
    }
    const relative = path.normalize(entry.hocon);
    const config = this.readJson(relative, "3.3");
    if (!config) {
      return;
    }
    const label = `Network "${entry.name}"`;
    const text = JSON.stringify(config);
    if (/\$\{[^}]+\}/.test(text) || /"include\s/.test(text)) {
      this.add("error", "2.2", `${label} still has a HOCON include or \${substitution}; publish the resolved form.`);
    }
    if (!config.metadata || typeof config.metadata.description !== "string" || !config.metadata.description.trim()) {
      this.add("error", "2.1", `${label} has no metadata.description.`);
    }

    const { AgentNetwork, validateNetwork } = await this.runtime();
    const network = new AgentNetwork(config, entry.name);
    const result = validateNetwork(network);
    for (const message of result.errors) {
      this.add("error", "3.1", `${label}: ${message}`);
    }
    const frontMan = network.findFrontMan();
    if (frontMan !== entry.front_man) {
      this.add("error", "2.1", `${label}: the manifest says the front agent is "${entry.front_man}", but the runtime finds "${frontMan}".`);
    }

    const all = Array.isArray(network.config.tools) ? network.config.tools : [];
    // Toolbox agents ({"name": "website_x", "toolbox": "website_x"}) stand for the site's
    // own website actions. The official build adds them; they have no model of their own.
    const toolboxes = all.filter((agent) => typeof agent.toolbox === "string");
    const agents = all.filter((agent) => typeof agent.toolbox !== "string");
    const agentTools = Array.isArray(manifest.actions?.agentTools) ? manifest.actions.agentTools : [];
    for (const box of toolboxes) {
      const action = box.toolbox.replace(/^website_/, "");
      if (box.name !== box.toolbox || !box.toolbox.startsWith("website_") || !agentTools.includes(action)) {
        this.add("error", "3.1", `${label}: toolbox agent "${box.name}" does not match a website action in actions.agentTools.`);
      }
    }
    if (toolboxes.length) {
      const listed = new Set(agents.flatMap((agent) => (Array.isArray(agent.tools) ? agent.tools : [])));
      for (const action of agentTools) {
        if (!listed.has(`website_${action}`)) {
          this.add("error", "3.1", `${label}: actions.agentTools lists ${action}, but no agent lists website_${action} in its tools, so no agent can call it.`);
        }
      }
      for (const agent of agents) {
        for (const match of (agent.instructions || "").matchAll(/website_([A-Za-z][\w-]*)/g)) {
          if (!(agent.tools || []).includes(`website_${match[1]}`)) {
            this.add("error", "3.1", `${label}, agent "${agent.name}": instructions mention website_${match[1]}, but its tools do not list it.`);
          }
        }
      }
    } else if (agentTools.length) {
      this.add("warning", "3.1", `${label} was built before per-agent website tools: every agent gets every action. Rebuild it with the current official build_network.mjs and list website_<action> in each agent's tools.`);
    }
    for (const agent of agents) {
      const who = `${label}, agent "${agent.name}"`;
      if (!agent.function || typeof agent.function.description !== "string" || !agent.function.description.trim()) {
        this.add("error", "2.1", `${who} has no function.description.`);
      }
      const usesLlm = typeof agent.instructions === "string" || !agent.class;
      if (usesLlm && (typeof agent.instructions !== "string" || !agent.instructions.trim())) {
        this.add("error", "2.1", `${who} uses a model but has no instructions.`);
      }
      const schema = agent.function && agent.function.parameters;
      if (agent.name !== frontMan && (!schema || schema.type !== "object")) {
        this.add("warning", "2.1", `${who} is callable but has no JSON Schema input (function.parameters).`);
      }
    }
    if (agents.length < 2) {
      this.add("warning", "6", `${label} has one agent. The spec's interoperability checks start from a two-agent network (a front agent that calls an internal agent).`);
    }

    const allowed = new Set((manifest.allowed_peers || []).map((url) => this.originOf(url)).filter(Boolean));
    for (const ref of result.externals) {
      if (ref.startsWith("/")) {
        continue;
      }
      this.checkUrl(ref, "3.2", `${label} peer`);
      const origin = this.originOf(ref);
      if (manifest.peer_policy?.mode === "closed" && origin && !allowed.has(origin)) {
        this.add("error", "3.2", `${label} calls ${ref}, but its origin is not in allowed_peers and peer_policy is closed.`);
      }
      const name = new URL(ref).pathname.split("/").filter(Boolean).pop();
      if (!name) {
        this.add("error", "3.2", `${label} peer ${ref} has no network name as its last path part.`);
      }
    }
    for (const url of result.mcps) {
      this.checkUrl(url, "2.1", `${label} MCP server`);
    }
    if (!result.errors.length && frontMan === entry.front_man) {
      this.add("ok", "3.1", `${label} validates in the browser runtime (${agents.length} agent${agents.length === 1 ? "" : "s"}, ${result.externals.length} peer${result.externals.length === 1 ? "" : "s"}).`);
    }
  }

  /**
   * Site actions (spec 1.2, 3.1): the module and bridge files the manifest names exist.
   */
  checkActions(actions) {
    for (const key of ["module", "bridge"]) {
      const value = actions[key];
      if (typeof value === "string" && !/^https?:\/\//i.test(value)) {
        if (!existsSync(path.join(this.siteDir, value))) {
          this.add("error", "3.1", `actions.${key} points to ${value}, which is missing.`);
        }
      }
    }
    if (actions.agentTools !== undefined && !Array.isArray(actions.agentTools)) {
      this.add("error", "3.1", "actions.agentTools must be a list of action names.");
    }
  }

  /**
   * Spec 3.3: links.json maps symbolic names to peer-network URLs.
   */
  checkLinks(manifest) {
    if (!existsSync(path.join(this.siteDir, "links.json"))) {
      this.add("warning", "3.3", "There is no links.json (peer-network link map). Callers will see no named links.");
      return;
    }
    const links = this.readJson("links.json", "3.3");
    if (!links) {
      return;
    }
    if (links.version !== 1) {
      this.add("error", "3.3", "links.json needs \"version\": 1.");
    }
    if (!links.networks || typeof links.networks !== "object" || Array.isArray(links.networks)) {
      this.add("error", "3.3", "links.json needs a \"networks\" object.");
      return;
    }
    const published = new Set((manifest?.networks || []).map((entry) => entry.name));
    for (const [network, map] of Object.entries(links.networks)) {
      if (manifest && !published.has(network)) {
        this.add("warning", "3.3", `links.json has bindings for "${network}", which the manifest does not publish.`);
      }
      for (const [name, url] of Object.entries(map || {})) {
        if (typeof url !== "string") {
          this.add("error", "3.3", `links.json binding ${network}.${name} is not a URL string.`);
        } else {
          this.checkUrl(url, "3.2", `links.json binding ${network}.${name}`);
        }
      }
    }
  }

  /**
   * Spec 4: no credential in any public file.
   */
  checkSecrets() {
    let found = 0;
    for (const file of this.walk(this.siteDir)) {
      const text = readFileSync(file, "utf8");
      for (const [name, pattern] of SECRET_PATTERNS) {
        if (pattern.test(text)) {
          found += 1;
          this.add("error", "4", `${path.relative(this.siteDir, file)} contains what looks like a ${name}. Public sites must never ship a key.`);
        }
      }
    }
    if (!found) {
      this.add("ok", "4", "No credentials found in public files.");
    }
  }

  /**
   * Every text file under a folder, skipping .git and node_modules.
   */
  *walk(dir) {
    for (const name of readdirSync(dir)) {
      if (SKIP_DIRS.has(name)) {
        continue;
      }
      const full = path.join(dir, name);
      const stats = statSync(full);
      if (stats.isDirectory()) {
        yield* this.walk(full);
      } else if (TEXT_EXTENSIONS.has(path.extname(name)) && stats.size < 2_000_000) {
        yield full;
      }
    }
  }

  /**
   * Spec 3.2 and 3.3: production URLs use HTTPS; loopback http is for local development.
   */
  checkUrl(value, section, what) {
    let url;
    try {
      url = new URL(value);
    } catch {
      this.add("error", section, `${what} is not a valid URL: ${value}`);
      return;
    }
    if (url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname)) {
      this.add("warning", section, `${what} uses local http (${value}); fine for development, not for publishing.`);
    } else if (url.protocol !== "https:") {
      this.add("error", section, `${what} must use https: ${value}`);
    }
  }

  /**
   * The origin of a URL, or null.
   */
  originOf(value) {
    try {
      return new URL(value).origin;
    } catch {
      return null;
    }
  }

  /**
   * Load kernel.js from the runtime folder once.
   */
  async runtime() {
    if (!this.kernel) {
      const file = path.join(this.runtimeDir, "kernel.js");
      if (!existsSync(file)) {
        throw new Error(`No browser runtime at ${this.runtimeDir}. Pass --runtime <folder with kernel.js>.`);
      }
      this.kernel = await import(pathToFileURL(file).href);
    }
    return this.kernel;
  }

  /**
   * Counts of each level.
   */
  summary() {
    const count = (level) => this.findings.filter((finding) => finding.level === level).length;
    return { errors: count("error"), warnings: count("warning"), ok: count("ok") };
  }
}

/**
 * Print the findings for people.
 */
function report(lint) {
  console.log(`agentic-web-lint: ${lint.siteDir}`);
  const marks = { ok: "  ok  ", warning: " warn ", error: "ERROR " };
  for (const finding of lint.findings) {
    console.log(`${marks[finding.level]} [spec ${finding.section}] ${finding.message}`);
  }
  const { errors, warnings } = lint.summary();
  console.log(errors ? `FAILED with ${errors} error(s), ${warnings} warning(s).` : `Passed with ${warnings} warning(s).`);
}

/**
 * Command-line entry point.
 */
async function main(argv) {
  const options = { site: null, runtime: null, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--runtime") {
      options.runtime = argv[++i];
    } else if (argv[i] === "--json") {
      options.json = true;
    } else if (!options.site) {
      options.site = argv[i];
    } else {
      throw new Error(`Unknown argument ${argv[i]}`);
    }
  }
  if (!options.site) {
    console.error("Usage: node lint.mjs <site folder> [--runtime <runtime folder>] [--json]");
    process.exit(2);
  }
  const lint = await new SiteLint(options.site, options.runtime).run();
  if (options.json) {
    console.log(JSON.stringify({ site: lint.siteDir, ...lint.summary(), findings: lint.findings }, null, 2));
  } else {
    report(lint);
  }
  process.exit(lint.summary().errors ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exit(2);
  });
}
