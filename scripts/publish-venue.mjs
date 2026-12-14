// Build one venue as a standalone site at the root of its own origin.
//
// Kettlewick Café is published on its own origin (https://kettlewick-cafe.github.io), so
// the planner's call to it crosses a site boundary and the browser shows the spec's
// consent card. The source stays in this repository under venues/<folder>/. This script
// copies it, with the shared page code and the guided demo, into a folder laid out for
// the root of an origin, and fixes the relative paths that pointed up into this repository.
//
// Usage, from the repository root:
//   node scripts/publish-venue.mjs <folder> <output folder> [--planner <planner URL>]
// Example:
//   node scripts/publish-venue.mjs kettlewick-cafe ../kettlewick-cafe.github.io
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PLANNER = "https://anayamanik34-art.github.io/access-day/";
const TEXT = new Set([".html", ".js", ".mjs", ".css", ".json", ".hocon", ".md", ".svg", ".txt"]);
// The output is replaced as a whole, except for these.
const KEEP = new Set([".git", ".github"]);

/**
 * The path rewrites for a file at a given depth below the output root.
 *
 * :param depth: 0 for files at the root, 1 for files in js/ or bridge/.
 * :param planner: The planner's public URL.
 * :return: [from, to] pairs, longest first.
 */
export function rewritesFor(depth, planner) {
  const up = "../".repeat(depth);
  return [
    ["../../../shared/", `${up}shared/`],
    ["../../shared/", `${up}shared/`],
    ["../../../demo/", `${up}demo/`],
    ["../../demo/", `${up}demo/`],
    ["../../index.html", planner],
  ];
}

/**
 * Copy every file under a folder, rewriting the text files.
 */
function copyTree(from, to, depth, planner) {
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from)) {
    const source = path.join(from, name);
    const target = path.join(to, name);
    if (statSync(source).isDirectory()) {
      copyTree(source, target, depth + 1, planner);
    } else if (TEXT.has(path.extname(name)) && !source.includes(`${path.sep}runtime${path.sep}`)) {
      let text = readFileSync(source, "utf8");
      for (const [a, b] of rewritesFor(depth, planner)) text = text.replaceAll(a, b);
      writeFileSync(target, text);
    } else {
      cpSync(source, target);
    }
  }
}

/**
 * Build the standalone site.
 *
 * :param folder: The venue folder name under venues/.
 * :param out: The output folder.
 * :param planner: The planner's public URL, for the "Access Day planner" links.
 */
export function publishVenue(folder, out, planner = PLANNER) {
  const source = path.join(repo, "venues", folder);
  if (!existsSync(source)) throw new Error(`No venue folder ${source}`);
  mkdirSync(out, { recursive: true });
  for (const name of readdirSync(out)) {
    if (!KEEP.has(name)) rmSync(path.join(out, name), { recursive: true, force: true });
  }
  copyTree(source, out, 0, planner);
  copyTree(path.join(repo, "shared"), path.join(out, "shared"), 1, planner);
  copyTree(path.join(repo, "demo"), path.join(out, "demo"), 1, planner);
  writeFileSync(path.join(out, ".nojekyll"), "");
  writeFileSync(path.join(out, "README.md"), [
    `# ${folder} (published copy)`,
    "",
    "This site is built from the venue's source in [access-day](https://github.com/anayamanik34-art/access-day/tree/main/venues/" + folder + ")",
    "by `scripts/publish-venue.mjs`. Edit the source there and publish again; do not edit these files by hand.",
    "",
    "It is a fictional venue in the fictional town of Larkhaven, part of the Access Day open agentic web demo.",
    "It runs on its own origin so that the Access Day planner's call to its agent network crosses a site",
    "boundary, and the visitor is asked before their browser contacts it.",
    "",
  ].join("\n"));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const plannerAt = args.indexOf("--planner");
  const planner = plannerAt >= 0 ? args.splice(plannerAt, 2)[1] : PLANNER;
  const [folder, out] = args;
  if (!folder || !out) {
    console.error("Usage: node scripts/publish-venue.mjs <folder> <output folder> [--planner <planner URL>]");
    process.exit(2);
  }
  publishVenue(folder, path.resolve(out), planner);
  console.log(`Published venues/${folder} to ${path.resolve(out)}`);
}
