# Screenshots

Take these on the **live** site, in a full-screen guest window at 1440 × 900 or larger, page zoom 100%. Save as PNG. Devpost shows them in a gallery in this order, so the first one is the cover image.

Check every screenshot for keys, email addresses, browser branding and other tabs before you upload.

| # | What to show | How | Caption |
| --- | --- | --- | --- |
| 1 | **The finished day.** Planner with a full itinerary (three stops, step-free travel, at least one barrier named) and the chat answer beside it | Run the demo prompt, wait for the plan, scroll so the timeline and chat are both visible | A day planned by asking each venue's own agent, with every barrier named up front |
| 2 | **A venue answering for itself.** Tidemark Museum page, its assistant answering an access question, with the access topic opened on the page | Ask: "Is there a changing room with a hoist?" | Each venue publishes its own agent, which answers only from its own access facts |
| 3 | **Accessible by design.** Planner with large text and high contrast on, ideally at a narrow width | Say "make the text bigger and turn on high contrast", or use the Display menu | The agent changes the page itself. The planner passes WCAG 2.2 AA checks |
| 4 | **Under the hood.** The planner's `agent-manifest.json` and `access_day_planner.network.json`, side by side or one after the other | Open both URLs on the live site | Spec-conforming manifest and agent network, run in the browser by the official runtime |
| 5 | **For builders.** The "Call Access Day from your own agentic site" section, or `agentic-web-lint` output in a terminal | Scroll to the section | Other agentic sites can call the planner, and the spec linter and Open Access Facts are open for anyone |

Optional sixth: the AI model settings panel with Otari selected and **no key visible**, captioned "Bring your own model. Your key stays in your browser."
