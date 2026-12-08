# Phase 4 audit: Access Day against the spec and the Devpost rules

Checked on 8 December 2026 against `main` at `bf8a3bc` (Phase 2 core), the [MVP spec Profile 0.3](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md) and the Devpost rules. Updated after Phase 3 (PR 2) merged: items marked **Fixed** were closed there. Re-run the checks after any change:

```shell
npm test                          # unit + spec-conformance tests
npm run lint:spec                 # agentic-web-lint on the planner (venues: node tools/agentic-web-lint/lint.mjs venues/<venue>)
npm run test:browser              # end to end, local server running
npm run test:a11y                 # WCAG 2.2 AA, local server running
```

## Must fix before submitting

| # | Gap | Why it matters | Fix |
| --- | --- | --- | --- |
| 1 | **GitHub Pages is not on.** The repository reports no Pages site. | Devpost needs a public site URL. Every network URL in the code points at `anayamanik34-art.github.io/access-day`. | Settings → Pages → Deploy from a branch → `main`, folder `/ (root)`. Then run the official `check_partner.mjs` on each live network URL to confirm the CORS headers. |
| 2 | **Fixed in PR 2:** any page with `?demo=1` runs a labelled, rule-based stand-in model in the browser. Put the `?demo=1` link in the Devpost description. Was: **Judges need their own AI key to try it.** The default router is Otari with no publisher key, so a visitor without a key sees "needs your AI provider key". | Spec section 6 asks to "run that network with the site's published default router and model". Judges score what they can see working. A static site cannot hold a key. | Add a clearly labelled no-key path. Options: a scripted demo mode (the runtime's mock setting) for the judges' first look, or browser inference (WebLLM, listed in spec section 7). Show the real-key path in the video. Phase 3 decision. |
| 3 | **Open, not chosen for now.** **Every site is on one origin** (`anayamanik34-art.github.io`), so the planner never shows the spec's consent card when it calls a venue. | Spec 3.2 and 6: "After user approval, load an exact named network from a second origin." This is the core cross-site protocol and judges (Cognizant AI Lab, NANDA) will look for it. | Host at least one venue on a second origin, for example a free GitHub organisation's Pages site (`<org>.github.io` is a different origin), then add that origin to `allowed_peers`. |
| 4 | **Fixed in PR 2** (each `site.js` labels `#ns-msgs`; the accessibility check now passes). Was: **The chat message list cannot be scrolled by keyboard on narrow screens.** axe rule `scrollable-region-focusable` (serious) on `#ns-msgs`, all 4 pages at 320 px. | An access planner that is not accessible undercuts the whole idea. WCAG 2.1.1. | The element comes from the official runtime (`runtime/ui.js`). After `boot()` in each `site.js`, add: `const log = document.querySelector("#ns-msgs"); log?.setAttribute("tabindex", "0"); log?.setAttribute("role", "log"); log?.setAttribute("aria-label", "Conversation");`. Also worth reporting upstream as a community fix. |
| 5 | **Submission pieces** not done yet: text description, demo video under 2 minutes in your own voice on public YouTube, screenshots. | Required. | Phase 5. |
| 6 | **Otari details.** The default router is Otari. | If Otari is used, Devpost needs your Otari account email and 1 to 2 sentences on a problem you hit and how Otari could improve. | Keep a note of any real Otari problem as you test. |

## Should fix (scores higher)

| # | Gap | Fix |
| --- | --- | --- |
| 7 | **Fixed for the planner in PR 2** (new `barrier_checker` agent). The venue networks still have one agent each, which is fine for a single-purpose venue. Was: **Every network has one agent.** The spec's first interoperability check is "a two-agent HOCON network". `agentic-web-lint` warns on all four sites. | Give the planner an internal agent, for example a `barrier_checker` that reviews the itinerary against the visitor's needs before it is shown. That is also a real feature. |
| 8 | **Spec section 6 failure cases are not shown anywhere.** Invalid network, over-budget request, denied origin. | The runtime already reports these. Show one in the video or on an "How it works" page. |
| 9 | **The local server sends no CORS headers,** so `check_partner.mjs` fails locally. GitHub Pages sends `Access-Control-Allow-Origin: *`. | No code change. Verify on the live site after gap 1. |

## What passes

| Requirement | Evidence |
| --- | --- |
| Public, conforming `.json` describing the agent network (Devpost 1, spec 3.3) | Four sites, each with `agent-manifest.json` and a resolved `*.network.json`. All pass `agentic-web-lint` and the runtime's own validation. Rebuilding from `.hocon` with the official `build_network.mjs` gives identical files. |
| `runtime` that runs the network in the browser (Devpost 2, spec 3) | `runtime/` is the official runtime, byte-for-byte. The end-to-end browser check passes: the planner runs the museum's network in the browser and adds a stop from the museum's own facts. |
| UI for users (Devpost 3) | Planner page and three venue pages with chat. 0 axe violations at desktop width, with and without a key. |
| LLM and key settings (Devpost 4, optional) | The runtime's AI model settings, BYOK, key kept in the browser. |
| Agents act on the site and other sites call them (Devpost 5) | Site actions on every page (`set_visit`, `add_stop`, `show_access_topic` ...). The planner calls each venue's published network URL; any other site can too. |
| No keys in the repository (spec 4) | `agentic-web-lint` secret scan is clean on all four sites. |
| Peer policy (spec 3.2) | Planner's `peer_policy` is closed and lists its one peer origin; every peer URL ends in a network name the venue's manifest publishes exactly. |
| Open source | MIT licence; runtime Apache 2.0 with its licence file. |
| No third-party brands | Larkhaven and all venues are fictional; phone numbers use 555, emails use `.example`. |

## Added in this phase

- **`tools/agentic-web-lint/`**: a spec linter any agentic website can run in CI. Community tool.
- **`tools/access-facts/`**: Open Access Facts, a JSON Schema, validator, drop-in site action and starter agent so any venue can publish access facts its agent answers from. Community tool. The three venues now publish `access-facts.json`.
- **`tests/spec-conformance.test.mjs`**: runs the linter on all four sites and proves it catches a wrong front agent, a leaked key, an http peer, a peer outside the policy, a missing network file and an unresolved substitution; tests the access-facts validator and action.
- **`tests/a11y-check.mjs`**: axe-core WCAG 2.2 A and AA on every page in three states (no key, with key and all sections open, 320 px wide with a reflow check).
- **`.github/workflows/checks.yml`**: runs all of the above on every pull request, plus a check that the published networks match their `.hocon` sources.
