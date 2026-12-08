# Access Day

**Plan a day out that works for your body, not around it.**

Access Day is an open agentic website for the Open Agentic Web Challenge. A disabled visitor tells the planner their access needs and the day they want to go out. The planner asks each venue's **own** access agent, which runs in the visitor's browser and answers only from that venue's published facts. Then the planner builds a day with step-free travel times and names every barrier up front.

Larkhaven and all its venues are fictional, made for this demo.

## What's in this repository

| Path | What it is |
| --- | --- |
| `index.html`, `js/`, `styles.css` | The planner page: your visit, your needs and the itinerary |
| `access_day_planner.hocon` | Source of the planner's agent network |
| `access_day_planner.network.json` | The published, spec-conforming network (built from the `.hocon`) |
| `agent-manifest.json`, `links.json` | The planner's public manifest and peer-link map |
| `site-actions.js` | The planner's website actions the agent can use (`get_plan`, `set_visit`, `add_stop`, `remove_stop`, `clear_plan`) |
| `site.js` | Boots the browser runtime in the page |
| `runtime/` | The browser runtime from the official agentic-web repo (Apache 2.0), copied unchanged |
| `venues/<venue>/` | Three venue sites (Tidemark Museum, Kettlewick Café, Fernbrook Gardens), each a complete agentic website with its own manifest, network, actions, bridge and runtime |
| `shared/` | Page code, actions and styles shared by the venue sites |
| `bridge/`, `.well-known/`, `agent-mcp.json` | Files the official build writes; do not edit by hand |
| `tests/` | Node tests and an end-to-end browser check |
| `scripts/serve-local.mjs` | Serves everything locally the way GitHub Pages will |

## How it uses the open agentic web spec

- **Agent network JSON:** each site publishes `agent-manifest.json` and a resolved, data-only `*.network.json` in the Neuro SAN format.
- **Runtime:** `runtime/` runs each network in the browser. No server runs any agent.
- **Site actions:** each agent acts on its own page through registered website actions (the planner fills in your itinerary; a venue opens the access topic you asked about).
- **Site-to-site calls:** the planner names each venue's network URL as a partner. The browser fetches the venue's manifest and network and runs it locally on the visitor's AI provider. The venue shares its public access facts through its action bridge.
- **Bring your own key:** the visitor picks a provider and key in ⚙ AI model settings. The key stays in the browser and is never sent to a venue.

Network URLs once published:

- Planner: `https://anayamanik34-art.github.io/access-day/access_day_planner`
- `https://anayamanik34-art.github.io/access-day/venues/tidemark-museum/tidemark_museum`
- `https://anayamanik34-art.github.io/access-day/venues/kettlewick-cafe/kettlewick_cafe`
- `https://anayamanik34-art.github.io/access-day/venues/fernbrook-gardens/fernbrook_gardens`

Any other agentic website can call these.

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

The browser check uses a scripted stand-in for the AI provider, so it needs no key. It checks that the planner saves the visit, runs the museum's own network in the browser, and adds a stop that carries a fact the museum's network read from the museum's own data.

## Tools for the community

Two tools built for Access Day that any agentic website can use:

- [**agentic-web-lint**](tools/agentic-web-lint/): checks a site folder against the open agentic web spec before you publish it, with each finding tied to a spec section. Runs in CI with no dependencies.
- [**Open Access Facts**](tools/access-facts/): a small JSON format, validator, drop-in site action and starter agent so any venue can publish access facts that its own agent answers from. The three venues publish theirs as `venues/<venue>/access-facts.json`.

Every pull request runs the unit tests, the spec linter, the end-to-end browser check and an accessibility check (WCAG 2.2 AA with axe-core): see `.github/workflows/checks.yml` and [the Phase 4 audit](docs/phase-4-audit.md).

## Hosting

GitHub Pages serves this repository as it is. `.nojekyll` keeps the `.well-known/` folders. GitHub Pages already sends `Access-Control-Allow-Origin: *` and does not block framing, which the spec's public files and action bridges need.

## Privacy

The assistant sends your messages, your plan and the venues' answers to the AI provider you choose. The planner is told never to put names or contact details in a request to a venue. Your plan stays in the page and is gone when you reload it.

## License

MIT for Access Day. `runtime/` is Apache 2.0, see `runtime/LICENSE.txt`.
