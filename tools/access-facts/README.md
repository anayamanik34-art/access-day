# Open Access Facts

**One small JSON file that lets any venue's access information be read by people, pages and AI agents alike.**

Disabled people spend hours before a day out checking whether a place has step-free entry, a changing room with a hoist, a hearing loop or a quiet time. That information is usually buried in a PDF, out of date, or missing. When an AI agent is asked, it often guesses.

Open Access Facts is a tiny, open format for a venue to publish what it knows, with the date it was last checked and the barriers stated up front. On the open agentic web, the venue's own agent answers from this file, and any other agentic website (such as the Access Day planner) can ask that agent.

## What's here

| File | What it is |
| --- | --- |
| `access-facts.schema.json` | The JSON Schema (draft 2020-12), version 0.1 |
| `validate.mjs` | A zero-dependency validator for Node and the browser, plus a command line |
| `site-action.mjs` | A drop-in site action, `get_access_facts`, for any agentic website's runtime |
| `examples/access-facts.example.json` | A small, complete example |
| `examples/access_assistant.hocon` | A starter access agent network that answers only from the facts |

## The format in one minute

```json
{
  "spec": "open-access-facts/0.1",
  "venue": { "id": "example_library", "name": "Example Library", "opening_hours": { "monday": { "open": "09:00", "close": "18:00" }, "sunday": null } },
  "last_checked": "2026-12-01",
  "topics": {
    "entrance": { "title": "Entrance", "facts": ["Level entrance with a power-assisted door."] },
    "toilets": { "title": "Toilets", "facts": ["Accessible toilet on the ground floor. No changing room with a hoist."] }
  },
  "known_barriers": ["No changing room with a hoist."],
  "cannot_do_here": ["reserve study rooms online"]
}
```

(The real file lists all seven days and all nine topics; see the example.)

Design choices:

- **Every topic is required.** Arrival, entrance, getting around, toilets, seating and rest, sensory, hearing, sight and assistance. A venue with nothing to say about one uses an empty list, so a gap is visible instead of silently absent.
- **Barriers come first.** `known_barriers` is required. An agent is expected to name every barrier that matters for the visitor's needs, even when not asked.
- **Facts are plain sentences.** They come from the venue, in its words, so an agent quotes rather than infers.
- **`last_checked` is required.** Agents say how old the facts are. The validator warns after a year.
- **`agent_network`** links to the venue's own agent network (spec section 3.2), so a caller can ask follow-up questions.

## Publish it on your site

1. Write `access-facts.json` and put it next to your `agent-manifest.json`.
2. Check it: `node validate.mjs access-facts.json`
3. Let your agent read it. In `site-actions.js`:

   ```js
   import { accessFactsAction } from "./tools/access-facts/site-action.mjs";
   export function registerActions(actions) {
     actions.register(accessFactsAction({ url: new URL("./access-facts.json", import.meta.url).href }));
   }
   ```

   Then list `"get_access_facts"` in `agent-manifest.json` under `actions.agentTools`.
4. Start from `examples/access_assistant.hocon` and build it with the official `agentify-website` skill.

The action is read-only and fails closed: if the file does not validate, the agent gets a refusal, never unchecked facts.

## Who uses it

The three Access Day venue sites publish their facts in this format (`venues/*/access-facts.json`), generated from the same data their pages and agents read (`node scripts/export-access-facts.mjs`).

## Status

Version 0.1, a proposal. Topic names follow common venue-access guides. Suggestions and pull requests are welcome.

## License

MIT, like the rest of this repository.
