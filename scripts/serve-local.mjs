// Serve Access Day on this machine, the way GitHub Pages will serve it.
//
// The planner's network names each venue's network by its published https address. This
// script copies the repository to a temporary folder, points those addresses at the local
// server, rebuilds the planner's network there, and serves the copy under /access-day/,
// the same path as on GitHub Pages. The repository's own files are never changed.
//
// Usage, from the repository root:
//   node scripts/serve-local.mjs --skill <path to agentic-web>/skills/agentify-website [--port 8080]
//
// Then open http://127.0.0.1:8080/access-day/
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { publishVenue } from "./publish-venue.mjs";

const PUBLISHED_ORIGIN = "https://anayamanik34-art.github.io";
// Kettlewick Café lives on its own origin. Locally it is served on the next port, which
// is a different origin too, so the planner's call to it shows the consent card here as well.
const CAFE_ORIGIN = "https://kettlewick-cafe.github.io";
const FILES_WITH_ADDRESSES = ["access_day_planner.hocon", "agent-manifest.json", "js/planner-data.js"];

/**
 * Read --skill and --port from the command line.
 */
function parseArgs(argv) {
  const options = { skill: process.env.SKILL_DIR || "", port: 8080 };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--skill") {
      options.skill = argv[++i];
    } else if (argv[i] === "--port") {
      options.port = Number(argv[++i]);
    } else {
      throw new Error(`Unknown argument ${argv[i]}`);
    }
  }
  if (!options.skill) {
    throw new Error("Pass --skill <path to agentic-web>/skills/agentify-website, or set SKILL_DIR.");
  }
  return options;
}

const options = parseArgs(process.argv.slice(2));
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = mkdtempSync(path.join(tmpdir(), "access-day-"));
const site = path.join(root, "access-day");
cpSync(repo, site, { recursive: true, filter: (from) => !from.includes(`${path.sep}.git`) || from.endsWith(".gitignore") });

const localOrigin = `http://127.0.0.1:${options.port}`;
const cafePort = options.port + 1;
const cafeOrigin = `http://127.0.0.1:${cafePort}`;
for (const name of FILES_WITH_ADDRESSES) {
  const file = path.join(site, name);
  writeFileSync(file, readFileSync(file, "utf8").replaceAll(PUBLISHED_ORIGIN, localOrigin).replaceAll(CAFE_ORIGIN, cafeOrigin));
}
const cafeRoot = mkdtempSync(path.join(tmpdir(), "kettlewick-cafe-"));
publishVenue("kettlewick-cafe", cafeRoot, `${localOrigin}/access-day/`);
const build = spawnSync(process.execPath, [
  path.join(options.skill, "scripts", "build_network.mjs"),
  path.join(site, "access_day_planner.hocon"),
  "--manifest", path.join(site, "agent-manifest.json"),
], { stdio: "inherit" });
if (build.status !== 0) {
  process.exit(build.status ?? 1);
}
console.log(`\nServing a local copy from ${root}`);
console.log(`Open ${localOrigin}/access-day/\n`);
spawn(process.execPath, [
  path.join(options.skill, "scripts", "serve_site.mjs"), root, "--port", String(options.port),
], { stdio: "inherit" });
console.log(`Kettlewick Café on its own origin: ${cafeOrigin}/\n`);
spawn(process.execPath, [
  path.join(options.skill, "scripts", "serve_site.mjs"), cafeRoot, "--port", String(cafePort),
], { stdio: "inherit" });
