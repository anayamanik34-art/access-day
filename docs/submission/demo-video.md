# Demo video: script and shot list

**Length:** about 1 minute 50 seconds. Judges stop at 2:00, so anything after 1:55 is at risk.
**Voice:** yours, recorded live or as a voice-over. No AI voice, no text-to-speech.
**Music:** none. Silence under the voice is fine and safest.
**Words:** about 240 spoken words, at a calm pace of about 130 words a minute.

## Set up before you press record

- Use a fresh browser profile or a guest window: no bookmarks bar, no extensions, no other tabs.
- Full screen the browser (F11 on Windows, Ctrl+Cmd+F on Mac). This hides most browser and system branding, which keeps third-party trademarks out.
- Turn on Do Not Disturb so no notifications appear.
- Zoom the page to 125% so text is readable on a phone screen.
- Sign in to Otari (or paste your key) **before** recording, then delete and re-open the tab so the key is saved but never on screen. Never show a key.
- Open these tabs in order: (1) the live planner, (2) `agent-manifest.json`, (3) `access_day_planner.network.json`, (4) the Tidemark Museum page.
- Have the planner prompt ready to paste: `I use a wheelchair and noise is hard for me. Plan a Tuesday with lunch.`
- Do one dry run with the same prompt. Model answers vary, so if the live answer is slow, record the planner shot separately and cut the wait.

Recommended free recorder: OBS Studio (records screen and microphone). Any screen recorder that captures your microphone works.

## Script

Spoken lines are in quotes. Times are where each shot should start.

| Time | Shot (on screen) | Say |
| --- | --- | --- |
| 0:00 | Planner home page, top of the page. Optional: your webcam in a corner | "Hi, I'm [your name]. This is Access Day, an open agentic website that plans accessible days out." |
| 0:08 | Slow scroll down to the Start here steps | "One in six people has a disability. For many, a simple day out means hours of phone calls, old reviews, and still arriving to find a broken lift. Each venue knows its own access best, so on the open agentic web, the venue's own agent should answer." |
| 0:25 | Click **Open AI model settings**, show the Otari option is connected, close it. (Alternative: select "No key? Try the guided demo" and point at the banner that says no AI runs.) | "Everything runs in my browser. I bring my own model through Otari, and my key never leaves this page." |
| 0:35 | Paste the prompt in the chat and send | "I'll ask in my own words. I use a wheelchair and noise is hard for me." |
| 0:42 | The chat shows the planner calling each venue. Point the mouse at each venue as it is asked | "The planner doesn't copy anyone's data. My browser loads each venue's published agent network and runs it. Tidemark Museum's own agent answers from Tidemark's own access facts." |
| 0:58 | The itinerary fills in on the right. Point at the timeline, the step-free travel, and a named barrier | "Then the planner builds the day, checks the times and travel, and acts on the page. It adds the stops, step-free routes between them, and it names every barrier up front, like this gravel path." "A second agent checks the day against my needs before I see it." |
| 1:15 | Type "Make the text bigger and turn on high contrast". The page changes | "The agent can change the page itself, so the planner is accessible too." |
| 1:22 | Click **Add to calendar**, then **Print** preview, then close it | "I can take the plan with me." |
| 1:27 | Switch to the `agent-manifest.json` tab, then the `network.json` tab | "Under the hood, all four sites follow the spec: a public manifest, an agent network built from HOCON, and the official runtime. No server." |
| 1:37 | Scroll the planner to **Call Access Day from your own agentic site** | "Any other agentic site, a hotel or a support group, can call the planner too." |
| 1:43 | Optional: a terminal with `agentic-web-lint` passing. Otherwise stay on the planner | "I also built two open tools: a spec linter for any agentic website, and Open Access Facts, so real venues can publish their facts today." |
| 1:52 | Back to the top of the planner, hold still | "Access Day. A day out that works for your body, not around it. Thanks for watching." |
| 1:58 | End | |

If you run long, cut the 1:22 calendar and print shot first, then the 1:37 shot. Keep the venue-agent call (0:42) and the itinerary (0:58): they show the core of the spec and the product.

## Optional shot if a venue is on a second origin

If one venue is hosted on a second origin (audit gap 3), the runtime shows a consent card before the planner calls it. Show it at 0:42 and say: "Because this venue lives on another site, I'm asked first, as the spec requires." Take 4 seconds from the 1:37 shot.

## Before you upload

- Length under 2:00 (aim for 1:55 or less).
- No key, email address or other tab visible at any point. Pause on each frame where settings are open.
- No music, no logos other than Access Day and the fictional venues.
- YouTube: visibility **Public**, "No, it's not made for kids", title `Access Day: an open agentic website for accessible days out`, and paste the short description from `devpost-description.md` with the site link.
