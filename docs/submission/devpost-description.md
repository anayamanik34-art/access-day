# Devpost description

Paste each section into the matching Devpost field. Remove anything in `[square brackets]` that is not true on the live site when you submit.

---

**Project name:** Access Day

**Tagline (under 200 characters):** Plan a day out that works for your body, not around it. Each venue's own agent answers access questions from its own facts, right in your browser.

**Short description (for YouTube too):**
Access Day is an open agentic website that plans accessible days out. You tell it your access needs, and it asks each venue's own access agent, which runs in your browser and answers only from that venue's published facts. You get an itinerary with step-free travel and every barrier named up front. Built on the open agentic web spec. Larkhaven and its venues are fictional.

---

## Inspiration

About 1 in 6 people in the world live with a disability. For many of them, a simple day out takes hours of planning: phoning venues, reading old reviews, and still arriving to find a broken lift or no changing room. The facts exist, but they sit on each venue's own website, written in different ways, often out of date, and no one puts them together.

The open agentic web gives every website its own agent. That fits this problem exactly. The venue knows its own access best, so the venue's agent should answer. A planner should ask those agents, not scrape or copy them.

## What it does

Access Day is four open agentic websites in the fictional town of Larkhaven: a planner and three venues (Tidemark Museum, Kettlewick Café and Fernbrook Gardens).

- **You say what you need, in your own words.** "I use a wheelchair and noise is hard for me. Plan a Tuesday with lunch." Or pick needs from the form: wheelchair, short walks only, changing room with a hoist, low vision, Deaf or hard of hearing, sensory, assistance dog, food needs.
- **The planner asks each venue's own agent.** Your browser loads each venue's published agent network and runs it. The venue's agent answers only from the venue's own access facts.
- **You get an honest day.** A timeline with times, step-free travel between stops, and every barrier named, such as "the woodland trail is gravel and steep". Before you see the day, a second agent, the barrier checker, checks its times, overlaps and step-free travel, and compares each of your needs with what each venue said.
- **The agents act on the page.** The planner fills in your visit and adds stops to your itinerary. Say "make the text bigger" and it changes the display. On a venue page, the venue's agent opens the access topic you asked about.
- **Take the plan with you.** Add to calendar, copy as text, or print just the plan.
- **Accessible by design.** A Display menu on every page for larger text, high contrast, reduced motion and wider spacing. Checked with axe-core against WCAG 2.2 AA at desktop and 320 px wide.
- **Other sites can call it.** A hotel, a tourist office or a disability support group can add the planner's network address to their own agent and plan days for their visitors. The planner's public directory and day check are shared through its action bridge.
- **No server, your key.** Everything runs in the browser. Connect with Otari or OpenRouter, or paste a key from another provider. The key stays in your browser and is never sent to a venue. No key? The guided demo lets anyone try the whole flow first. It says plainly that a simple rule-based stand-in replaces the AI model, while the agent networks, the venue calls and every fact stay real.

## How I built it

- **The spec, all the way through.** The planner's network has two agents: the front agent and the barrier checker. Each of the four sites publishes an `agent-manifest.json` and a resolved `*.network.json`, built from a `.hocon` source with the official `build_network.mjs`. The `runtime/` folder is the official browser runtime, unchanged.
- **Site-to-site calls.** The planner names each venue's network URL as a partner, with a closed peer policy. The browser fetches each venue's manifest and network and runs it on the visitor's own model. Venues share their public access facts through their action bridges.
- **Website actions.** The planner registers `set_visit`, `add_stop`, `remove_stop`, `clear_plan`, `check_day`, `set_display` and `get_directory`. Venues register actions to read their facts and open an access topic.
- **Plain HTML, CSS and JavaScript,** hosted on GitHub Pages. No build step for the pages and no backend.
- **Tests.** Node tests for the planner rules, venue actions and bridge sharing. An end-to-end browser test with a scripted stand-in model, so it needs no key. An axe-core accessibility check. A check that each published network matches its source. All run on every pull request.

## Tools I built for the community

- **[agentic-web-lint](https://github.com/anayamanik34-art/access-day/tree/main/tools/agentic-web-lint):** checks any agentic website folder against the spec before publishing. Each finding names its spec section. It catches a wrong front agent, a leaked API key, an `http` peer, a peer outside the policy, a missing network file and an unresolved substitution. It validates with the site's own runtime, so "passes here" means "loads in the browser".
- **[Open Access Facts](https://github.com/anayamanik34-art/access-day/tree/main/tools/access-facts):** a small JSON format for a venue's access facts, with a JSON Schema, a validator, a drop-in website action and a starter agent. Any venue can publish `access-facts.json` and have an agent that answers from it in an afternoon. The three Larkhaven venues use it.

## Challenges I ran into

- **Making the agent honest.** An access planner that guesses is worse than none. Every venue agent is told to answer only from its facts and to say "the venue has not published this" when it does not know. The planner must name barriers, not hide them.
- **Judges and visitors without a key.** A static site cannot hold a key. So I built a guided demo: open any page with `?demo=1` and a small rule-based stand-in answers in place of the AI model, inside the browser. It is labelled on screen, it sends nothing off the site, and everything else is real, so judges can see the planner call each venue's own network and act on the page.
- **Accessibility of the chat itself.** The axe check found the chat list could not be scrolled by keyboard on small screens. I fixed it on every page.
- **Otari:** [one sentence from otari.md].

## Accomplishments I'm proud of

- A venue's own agent answers for that venue, in the visitor's browser, with no server in between. That is the open agentic web doing something a normal website cannot.
- The planner is accessible itself: zero WCAG 2.2 AA violations at desktop width, plus a Display menu the agent can also change when you ask.
- Two reusable tools other builders can use today.

## What I learned

The spec's partner model maps closely to how trust works in real life. You trust the venue about the venue. Keeping each fact with its owner made the design simpler and the answers more honest.

## What's next

- Real venues: Open Access Facts is ready for any venue to publish today.
- Host venues on their own domains, so the spec's cross-site consent step is part of every plan.
- Let visitors report a barrier back to the venue's agent, so facts stay up to date.
- Public transport agents for live lift and ramp status between stops.

## Built with

`html` `css` `javascript` `open-agentic-web` `neuro-san` `hocon` `json-schema` `otari` `openrouter` `github-pages` `node.js` `playwright` `axe-core`

## Links

- Live site: https://anayamanik34-art.github.io/access-day/
- Source: https://github.com/anayamanik34-art/access-day
- Planner network: https://anayamanik34-art.github.io/access-day/access_day_planner
