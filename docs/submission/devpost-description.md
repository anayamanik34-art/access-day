# Devpost description

Paste each section into the matching Devpost field. Anything in `[square brackets]` must be checked on the live site before you submit: keep it only if it is true, then remove the brackets.

---

**Project name:** Access Day

**Tagline (under 200 characters):** Plan a day out that works for your body. Each venue's own agent answers from its own published facts, and your plan adapts when your energy runs low.

**Short description (for YouTube too):**
Access Day is an open agentic website that plans accessible days out. Tell it your access needs and it asks each venue's own agent, which runs in your browser and answers only from that venue's published facts. Every venue is rated Suitable, Conditional, Unsuitable or Unknown for you, with the venue's own words as evidence. Say "I'm tired" and the plan adds a rest break where the venue says you can sit, and lightens the rest of the day. Larkhaven and its venues are fictional.

---

## Inspiration

About 1 in 6 people in the world live with a disability. For many of them, a day out means hours of phone calls and old reviews, and they can still arrive to find no step-free entrance or a room full of flashing lights. And a plan that works at 10 a.m. may not work at 2 p.m., when energy, pain or sensory load has changed.

The facts exist, but each venue has them on its own website, written in its own way. The open agentic web gives every website its own agent, and that fits this problem exactly. The venue knows its own access best, so the venue's agent should answer, and a planner should ask those agents rather than scrape them or guess.

## What it does

Access Day is four open agentic websites in the fictional town of Larkhaven: a planner and three venues (Tidemark Museum, Kettlewick Café and Fernbrook Gardens).

- **Say what you need, in your own words.** For example: "I use a wheelchair and noise is hard for me. Plan a Tuesday with lunch." You can also pick from eight needs: wheelchair, short walks only, regular rest, changing room with a hoist, low vision, Deaf or hard of hearing, sensory, and assistance dog, plus food needs.
- **Each venue's own agent answers.** Your browser loads each venue's published agent network and runs it. The venue's agent answers only from the venue's own access facts.
- **Honest ratings, with evidence.** Each venue gets **Suitable, Conditional, Unsuitable or Unknown** for each of your needs. Open any rating to read the venue's own words behind it and the date the venue last checked them. If a venue has not published something, the rating is Unknown and says "ask first". It never guesses.
- **A day that adapts to you.** The plan uses each venue's published quiet times and avoids its busy times. Choose your energy level (full, some or low) and you get shorter visits, fewer stops and more rest. Say "It's 13:00 and I'm really tired" and the planner adds a rest break at the place the venue says you can sit, shortens or drops later stops, explains each change and lets you undo it. If you change your needs or the day, the plan is redone automatically.
- **Agents at work, live.** A panel shows the planner, the barrier checker and each venue's agent as they work, with a step-by-step log, timings and the checker's verdict. Before you see the day, the barrier checker compares it with each venue's published status.
- **Agents act on the page.** The planner fills in your visit, adds stops and changes the display ("make the text bigger"). On a venue page, the venue's agent opens the access topic you asked about.
- **Take it with you.** Add to calendar (rest breaks included), copy as text, or print just the plan.
- **Accessible by design.** A Display menu on every page offers larger text, high contrast, reduced motion and wider spacing. axe-core finds 0 WCAG 2.2 AA problems on every page, including high contrast and 320 px screens.
- **Honest about AI.** With your own key, the badge shows the model that actually answered. With no key, the guided demo (`?demo=1`) lets anyone try the whole flow, and the badge says "Guided demo: rule-based, no AI". The agent networks, venue calls and facts in the demo are all real.
- **Other sites can call it.** A hotel or a disability support group can add the planner's network address to their own agent. The planner's directory, day check and ratings are shared through its action bridge.
- **No server, your key.** Everything runs in the browser. Connect with Otari or OpenRouter, or paste a key from another provider. The key stays in your browser and is never sent to a venue.

## How I built it

- **The spec, all the way through.** The planner's network has two agents: the front agent and the barrier checker. Each site publishes an `agent-manifest.json` and a `*.network.json` built from `.hocon` with the official `build_network.mjs`, with 0 errors and 0 warnings under the latest per-agent tool rule. `runtime/` is the official browser runtime, unchanged.
- **Site-to-site calls.** The planner lists each venue's network URL as a partner, with a closed peer policy. Kettlewick Café is published on its own origin (`kettlewick-cafe.github.io`), so before the planner contacts it, the browser shows the spec's consent card. The visitor can allow it once, always, or decline.
- **Website actions.** The planner has `set_visit`, `assess_venues`, `replan_day`, `add_stop`, `remove_stop`, `clear_plan`, `check_day`, `set_display` and `get_directory`. Each venue has actions to read its facts and open an access topic.
- **Evidence engine.** The ratings and the replanner are plain JavaScript that use only facts the venue has published. Each rating cites the exact published sentence it rests on.
- **Plain HTML, CSS and JavaScript** on GitHub Pages. No backend and no build step for the pages.
- **Tests on every change.** 41 Node tests, including "every rating quotes only the venue's own words, for every need and day". An end-to-end browser test with a scripted stand-in model. An axe-core WCAG 2.2 AA check. A check that each published network matches its source. After each deploy, the same checks run again against the live site, along with the official partner check. After each deploy, a real-model check also plans and replans a day on the live site, using a free model through a key with a $0 limit. It fails if the run costs anything.

## Tools I built for the community

- **[Open Access Facts 0.2](https://github.com/anayamanik34-art/access-day/tree/main/tools/access-facts):** an open JSON format for a venue's access facts. It covers 19 features, such as a step-free entrance, a changing room with a hoist or a hearing loop, plus quiet and busy times. Each feature must point to the published sentence that proves it. It comes with a JSON Schema, a validator, the rating engine, a drop-in website action and a starter agent.
- **[Onboarding studio](https://anayamanik34-art.github.io/access-day/join.html):** a venue pastes its facts and sees live validation, evidence coverage, and the ratings visitors would get on any day. It then gets ready-to-use agent network files and the build commands.
- **`join-check`:** one command that checks a venue's site, or a local folder, is ready to join the network. It checks facts, CORS, manifest and network.
- **[agentic-web-lint](https://github.com/anayamanik34-art/access-day/tree/main/tools/agentic-web-lint):** checks any agentic website folder against the spec before publishing, including the new rule that each agent lists the website tools it calls. Each finding names its spec section.

## Challenges I ran into

- **Never inventing accessibility facts.** An access planner that guesses is worse than none. Ratings are worked out only from published features, each tied to a published sentence. Unknown is a first-class answer. An automated code review found that a partly published need could come out Unsuitable, and I changed it to Unknown with a test.
- **Replanning without losing the day.** When you say you're tired mid-visit, the stops you've already done stay, the current one is cut short, any rest break that has not started yet is removed, and only the rest of the day changes. If you don't say what time it is, the planner asks first.
- **Judges without a key.** A static site cannot hold a key, so the guided demo runs a labelled rule-based stand-in inside the browser. The runtime's own badge used to call this a "real LLM". I changed the wording so it is never mistaken for AI.
- **Accessibility of the agent UI itself.** The ratings table had to reflow at 320 px without hiding evidence. The live agent panel had to announce progress politely to screen readers without flooding them.
- **Free models are busy.** Free models often return HTTP 429. The real-model check picks a free tool-calling model that is answering, and the site explains a provider limit in plain words instead of failing silently.
- **Otari:** [one sentence from otari.md, only if you use Otari as the default router in your submission].

## How judges can test it for free

- **No key, no account:** open https://anayamanik34-art.github.io/access-day/?demo=1 and press a sample prompt. The guided demo is labelled and runs in your browser. The café is still a real second website, so you will see its consent card.
- **With a real model, at no cost:** press **Connect**, choose OpenRouter, and pick a model that ends in `:free`. Your key stays in your browser tab.
- The site stays online, free, until judging ends.

## Accomplishments I'm proud of

- A venue's own agent answers for that venue, in the visitor's browser, with no server in between, and every rating shows its evidence.
- The plan adapts to fatigue and sensory load using only what the venues have published.
- 0 WCAG 2.2 AA violations, a live view of agents working together, and an honest label for the AI.
- Four reusable tools that any venue or builder can use today.

## What I learned

The spec's partner model matches how trust works in real life: you trust the venue about the venue. Keeping each fact with its owner, and showing the source, made the answers more honest and the design simpler.

## What's next

- Real venues: Open Access Facts and the onboarding studio are ready for any venue to publish today.
- Let visitors report a barrier back to the venue's agent, so facts stay up to date.
- Public transport agents for live lift and ramp status between stops.

## Built with

`html` `css` `javascript` `open-agentic-web` `neuro-san` `hocon` `json-schema` `otari` `openrouter` `github-pages` `node.js` `playwright` `axe-core`

## Links

- Live site: https://anayamanik34-art.github.io/access-day/
- Guided demo (no key): https://anayamanik34-art.github.io/access-day/?demo=1
- Onboarding studio: https://anayamanik34-art.github.io/access-day/join.html
- Kettlewick Café, on its own origin: https://kettlewick-cafe.github.io/
- Source: https://github.com/anayamanik34-art/access-day
- Planner network: https://anayamanik34-art.github.io/access-day/access_day_planner
