// A drop-in site action that lets any agentic website's agent read the site's Open
// Access Facts. Register it in your site-actions.js:
//
//   import { accessFactsAction } from "./tools/access-facts/site-action.mjs";
//   export function registerActions(actions) {
//     actions.register(accessFactsAction({ url: new URL("./access-facts.json", import.meta.url).href }));
//   }
//
// and list "get_access_facts" in agent-manifest.json under actions.agentTools. The agent
// then calls website_get_access_facts. It only reads, so the runtime asks no confirmation.
import { TOPICS, DAYS, validateAccessFacts } from "./validate.mjs";
import { assessVenue, KNOWN_NEEDS } from "./assess.mjs";

/**
 * Build the action definition.
 *
 * :param options.url: Where the site publishes access-facts.json (same origin as the page).
 * :param options.doc: Or the document itself, already loaded.
 * :param options.fetchImpl: The fetch to use; defaults to the global fetch.
 * :return: A site action definition for the browser runtime's register().
 */
export function accessFactsAction({ url, doc, fetchImpl } = {}) {
  if (!url && !doc) {
    throw new Error("accessFactsAction needs a url or a doc.");
  }
  let cached = doc || null;
  const load = async () => {
    if (!cached) {
      const response = await (fetchImpl || fetch)(url);
      if (!response.ok) {
        throw new Error(`Could not read ${url} (HTTP ${response.status}).`);
      }
      cached = await response.json();
    }
    return cached;
  };
  return {
    name: "get_access_facts",
    description: "Read this venue's published access facts (Open Access Facts): opening hours, quiet times, each access topic, known barriers, what the venue cannot do, and the date the facts were last checked. Pass topics to read only some. Pass needs (and a day) to also get a rating per need: suitable, conditional, unsuitable or unknown, each with the venue's own words as evidence. Changes nothing. Call it before answering any access question.",
    effect: "read",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        topics: {
          type: "array",
          items: { type: "string", enum: TOPICS },
          description: "Only these topics. Leave out to read all of them.",
        },
        needs: {
          type: "array",
          items: { type: "string", enum: KNOWN_NEEDS },
          description: "Access needs to rate the venue for, from its published features.",
        },
        day: { type: "string", enum: DAYS, description: "The day of the visit, for opening hours and quiet or busy times." },
      },
    },
    execute: async (args = {}) => {
      const facts = structuredClone(await load());
      const check = validateAccessFacts(facts);
      if (!check.ok) {
        // Fail closed (spec 5): never hand the agent facts that do not validate.
        return { ok: false, reason: `The published access facts are not valid: ${check.errors[0].path} ${check.errors[0].message}` };
      }
      let ratings;
      if (Array.isArray(args.needs) && args.needs.length) {
        ratings = assessVenue(facts, { needs: args.needs, day: args.day || null });
      }
      if (Array.isArray(args.topics) && args.topics.length) {
        facts.topics = Object.fromEntries(args.topics.filter((key) => key in facts.topics).map((key) => [key, facts.topics[key]]));
      }
      return ratings ? { ok: true, ...facts, ratings } : { ok: true, ...facts };
    },
  };
}
