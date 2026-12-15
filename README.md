# Access Day

**Plan a day out that works for your body, not around it.**

Access Day is an open agentic website for the Open Agentic Web Challenge. A disabled visitor tells the planner their access needs and the day they want to go out. The planner asks each venue's **own** access agent, which runs in the visitor's browser and answers only from that venue's published facts. It rates every venue **Suitable, Conditional, Unsuitable or Unknown** for each need, quoting the venue's own words as evidence, builds a day with step-free travel, quiet times and rest breaks, and **replans it** when the visitor tires or their needs change.

Larkhaven and all its venues are fictional, made for this demo.

## What's in this repository

| Path | What it is |
| --- | --- |
| `index.html`, `js/`, `styles.css` | The planner page: your visit, your needs, the ratings table, the itinerary and "Agents at work" |
| `js/replanner.js` | Plans and replans the day from the venues' published facts: hours, quiet and busy times, step-free routes, energy and rest breaks |
| `js/agent-activity.js` | "Agents at work": a live view of the agents collaborating, fed by the runtime's own trace |
| `join.html`, `js/join.js` | The venue onboarding studio: write and check Open Access Facts, preview ratings, get the agent files |
| `access_day_planner.hocon` | Source of the planner's agent network |
| `access_day_planner.network.json` | The published, spec-conforming network (built from the `.hocon`) |
| `agent-manifest.json`, `links.json` | The planner's public manifest and peer-link map |
| `site-actions.js` | The planner's website actions the agent can use (`get_plan`, `set_visit`, `replan_day`, `assess_venues`, `add_stop`, `remove_stop`, `clear_plan`, `get_directory`, `check_day`, `set_display`) |
| `bridge/bridge-actions.js` | The three public reads the planner shares with every other agentic site (`get_directory`, `check_day`, `assess_venues`) |
| `shared/display-prefs.js` | The Display menu on every page: text size, contrast, motion and text spacing |
| `site.js` | Boots the browser runtime in the page |
| `demo/` | The guided demo: a rule-based stand-in for the AI model, used only with `?demo=1` |
| `runtime/` | The browser runtime from the official agentic-web repo (Apache 2.0), copied unchanged (synced 14 December 2026) |
| `venues/<venue>/` | Three venue sites (Tidemark Museum, Kettlewick Café, Fernbrook Gardens), each a complete agentic website with its own manifest, network, actions, bridge and runtime |
| `shared/` | Page code, actions and styles shared by the venue sites |
| `bridge/`, `.well-known/`, `agent-mcp.json` | Files the official build writes; do not edit by hand |
| `tests/` | Node tests and an end-to-end browser check |
| `scripts/serve-local.mjs` | Serves everything locally the way GitHub Pages will |

## What a visitor can do

- **See how each venue fits, with proof.** Every venue gets a rating per need: Suitable, Conditional, Unsuitable or Unknown. Open any rating to read the venue's own published sentence behind it. When a venue publishes nothing, the rating is Unknown, never a guess.
- **Plan by chat, or with no AI at all.** Tell the planner the day and your needs in your own words, or tick them under Your plan and press **Plan my day**. Both use the same rules.
- **A day that adapts to you.** Choose your energy (full, some, running low). The planner shortens visits, keeps a seated lunch, uses published quiet times, avoids published busy times and adds rest breaks at each venue's published rest spot. On the day, **I need a break now** or **I'm tired** replans the rest of the day from the time you give. Every change is listed with its reason, and **Undo** puts the plan back.
- **Watch the agents work.** "Agents at work" shows, live, the planner asking each venue's own agent, each venue reading its published facts, the barrier checker's verdict and every action on the page.
- **Take the plan away.** Add it to a calendar (an `.ics` file for the next visit day), copy it as text, or print just the plan. Rest breaks are included.
- **Make the page fit you.** The Display menu sets larger text, high contrast, reduced motion and wider text spacing, on every Access Day site. You can also ask the assistant: "Make the text bigger."
- **Try it with no key.** Open any page with `?demo=1`. A rule-based stand-in replaces the AI model, and both the page and the runtime's badge say so ("Guided demo: rule-based, no AI"). Everything else is real: the networks, the venue calls, the barrier checker, every tool and every fact. Nothing is sent off the site.
- **Choose your AI model.** Open AI model settings. Connect with Otari or OpenRouter, or paste a key from any listed provider. The key stays in your browser. The badge then names the model that really answered ("Live AI: …").

## How it uses the open agentic web spec

- **Agent network JSON:** each site publishes `agent-manifest.json` and a resolved, data-only `*.network.json` in the Neuro SAN format, built with the current official `build_network.mjs`. Each agent lists exactly the `website_*` tools it may call. The planner's network has two agents: the front agent and `barrier_checker`, which checks a draft day's timing with `check_day`, reads each venue's published ratings with `assess_venues`, and flags any venue answer that disagrees with them.
- **Runtime:** `runtime/` runs each network in the browser. No server runs any agent.
- **Site actions:** each agent acts on its own page through registered website actions. The planner fills in your visit and itinerary, checks a proposed day's timing with `check_day` before it suggests it, and changes the page's display with `set_display`. A venue opens the access topic you asked about.
- **Site-to-site calls:** the planner names each venue's network URL as a partner. Kettlewick Café is published on its own origin, `kettlewick-cafe.github.io`, from `venues/kettlewick-cafe/` with `node scripts/publish-venue.mjs kettlewick-cafe <its repository>`, so the browser asks the visitor before the planner contacts it (spec consent card). `serve-local.mjs` serves it on the next port, so local runs show the card too. The browser fetches the venue's manifest and network and runs it locally on the visitor's AI provider. The venue shares its public access facts through its action bridge.
- **Bring your own key:** the visitor picks a provider and key in ⚙ AI model settings. The key stays in the browser and is never sent to a venue.

Network URLs once published:

- Planner: `https://anayamanik34-art.github.io/access-day/access_day_planner`
- `https://anayamanik34-art.github.io/access-day/venues/tidemark-museum/tidemark_museum`
- `https://kettlewick-cafe.github.io/kettlewick_cafe` (Kettlewick Café, on its own origin)
- `https://anayamanik34-art.github.io/access-day/venues/fernbrook-gardens/fernbrook_gardens`

Any other agentic website can call these.

## Call Access Day from your own site

A hotel, tourist office or support group site can plan days for its own visitors:

1. Add `https://anayamanik34-art.github.io/access-day/access_day_planner` to an agent's `tools` in your `.hocon`, with a `link_labels` entry such as `"Access Day planner"`.
2. Add `https://anayamanik34-art.github.io` to `allowed_peers` in your `agent-manifest.json`, and rebuild your network.
3. Ask in plain words with the day and needs, never a name or contact detail.

When called from another site, the planner has no plan page, so it gets only the two reads its bridge shares with every site: `get_directory` and `check_day`. It asks the venues and replies with a proposed day and links. Check the connection first with the official script:

```shell
node ../agentic-web/skills/agentify-website/scripts/check_partner.mjs https://anayamanik34-art.github.io/access-day/access_day_planner --origin https://your-site.example
```

## Run it locally

You need Node.js 22 or newer and a copy of the official repository for its build and serve scripts:

```shell
git clone https://github.com/cognizant-ai-labs/agentic-web ../agentic-web
node scripts/serve-local.mjs --skill ../agentic-web/skills/agentify-website
```

Then open http://127.0.0.1:8080/access-day/, open **⚙ AI model settings**, and add a key for your AI provider. On `127.0.0.1` the runtime also saves the key in a cookie, so use a key with a low spending limit, and afterwards delete the saved setup and close the tab.

## Build and test

After changing a `.hocon` or a manifest, rebuild that network:

```shell
node ../agentic-web/skills/agentify-website/scripts/build_network.mjs access_day_planner.hocon --manifest agent-manifest.json
node ../agentic-web/skills/agentify-website/scripts/build_network.mjs venues/tidemark-museum/tidemark_museum.hocon --manifest venues/tidemark-museum/agent-manifest.json
```

Run the tests:

```shell
npm test                                   # planner rules and venue actions
npm install && npm run test:browser        # end to end, with the local server running
```

The browser check uses a scripted stand-in for the AI provider, so it needs no key. It checks that the planner saves the visit, runs the museum's own network in the browser, checks the day, adds a stop that carries a fact the museum's network read from the museum's own data, shows its rating, names the live model, shows the agents at work and changes the display. It also checks the calendar download, the print view, the Display menu, the guided demo planning and then replanning when tired (and Undo), planning with no AI, and the onboarding studio. The unit tests check, for every venue, need, day and energy level, that every rating quotes only published words and every planned day fits opening hours and step-free travel.

## Tools for the community

Four tools built for Access Day that any agentic website can use:

- [**agentic-web-lint**](tools/agentic-web-lint/): checks a site folder against the open agentic web spec before you publish it, with each finding tied to a spec section. Runs in CI with no dependencies.
- [**Open Access Facts 0.2**](tools/access-facts/): a small JSON format, validator, drop-in site action and starter agent so any venue can publish access facts that its own agent answers from. Version 0.2 adds features and time windows, each tied to the sentence that proves it. The three venues publish theirs as `venues/<venue>/access-facts.json`.
- [**The assessor**](tools/access-facts/assess.mjs): rates any Open Access Facts venue Suitable, Conditional, Unsuitable or Unknown per need, with evidence. Zero dependencies, Node or browser.
- [**The venue onboarding studio**](join.html) and [**join-check**](tools/access-facts/join-check.mjs): write and check facts in the browser, preview how visitors will see you, get your agent files, then check the live site is ready to join a network.

`agentic-web-lint` also checks the official build's new per-agent website-tool rule.

Every pull request runs the unit tests, the spec linter, the end-to-end browser check and an accessibility check (WCAG 2.2 AA with axe-core): see `.github/workflows/checks.yml` and [the Phase 4 audit](docs/phase-4-audit.md).

## Hosting

GitHub Pages serves this repository as it is. `.nojekyll` keeps the `.well-known/` folders. GitHub Pages already sends `Access-Control-Allow-Origin: *` and does not block framing, which the spec's public files and action bridges need.

## Privacy

The assistant sends your messages, your plan and the venues' answers to the AI provider you choose. The planner is told never to put names or contact details in a request to a venue. Your plan stays in the page and is gone when you reload it. Display choices are saved in this browser and hold nothing personal.

## License

MIT for Access Day. `runtime/` is Apache 2.0, see `runtime/LICENSE.txt`.
