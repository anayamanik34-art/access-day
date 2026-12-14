# Demo video: script and shot list

**Length:** 1 minute 50 seconds. Judges stop at 2:00, so anything after 1:55 is at risk.
**Voice:** yours, recorded live or as a voice-over. No AI voice, no text-to-speech.
**Music:** none. Silence under the voice is fine and safest.
**Words:** about 235 spoken words, at a calm pace of about 130 words a minute.

## Set up before you press record

- Use a guest browser window: no bookmarks bar, no extensions, no other tabs. Turn on Do Not Disturb.
- Make the browser full screen and zoom the page to 110%, so text is readable on a phone.
- **AI:** open the planner, go to **AI model settings**, and choose **Connect with Otari**, using your hackathon voucher. Then close and reopen the tab, so the key is saved but never shown on screen. If the live model is slow or wrong in your dry run, record with `?demo=1` instead and use the fallback lines marked *(demo)*.
- Open these tabs in this order: (1) the planner, `https://anayamanik34-art.github.io/access-day/`; (2) the onboarding studio, `.../join.html`; (3) `.../access_day_planner.network.json`.
- Copy the first prompt so you can paste it: `I use a wheelchair and noise is hard for me. Plan a Tuesday with lunch.`
- Do one full dry run. Clear the plan afterwards with the **Clear the itinerary** button (or say "start again").

Recommended free recorder: OBS Studio, capturing your screen and microphone.

## Script: 1 minute 50 seconds, about 235 spoken words

Spoken lines are in quotes. Each time is when that shot starts. Every action is a click or keystroke you can rehearse.

| Time | Exact screen action | Say |
| --- | --- | --- |
| 0:00 | Planner tab at the top of the page. Hold still. | "This is Access Day, an open agentic website that plans accessible days out." |
| 0:05 | Move the mouse slowly over the hero's four status badges: Suitable, Conditional, Unknown, Unsuitable. | "One in six people has a disability. A day out often means hours of phone calls, and still finding stairs at the door. Each venue knows its own access best, so the venue's own agent should answer." |
| 0:20 | Scroll down to the chat. Point at the badge **Live AI: alibaba/qwen3.8-flash**. *(demo: the badge reads "Guided demo".)* | "Everything runs in my browser, with my own model. No server." *(demo: "This is the guided demo, so no AI key is needed, but every agent and fact is real.")* |
| 0:27 | Paste the prompt into the chat and press Enter. Scroll so that **Agents at work** is in view. | "I'll ask in my own words: I use a wheelchair, and noise is hard for me." |
| 0:33 | Let the nodes light up: Planner, then Tidemark Museum, Kettlewick Café and Fernbrook Gardens, then Barrier checker. Point at each one as it turns to *Working*. | "My browser loads each venue's published agent network and runs it. Each venue's own agent answers from its own facts. Then a second agent, the barrier checker, checks the day before I see it." |
| 0:50 | When the summary says **Done in … agents worked together**, scroll to **Your plan**. Point at the museum stop's **Conditional** badge. Click **Why, and the venue's own words** to open it. | "Every stop is rated for me: Suitable, Conditional, Unsuitable or Unknown. And it shows why, in the venue's own words. The planner booked the museum during its published quiet hours." |
| 1:05 | Scroll to **How each venue fits you** (the ratings table). Point at one **Unknown** cell. | "If a venue hasn't published something, it says Unknown. It never guesses." |
| 1:12 | Back in the chat, type `It's 11:30 and I'm really tired, I need a break.` and press Enter. When **What changed, and why** appears, point at the rest break and at a later stop that was shortened or dropped. | "Plans change. When I'm tired, it adds a rest break where the venue says I can sit, and lightens the rest of my day. It explains every change, and I can undo it." |
| 1:28 | *(Only if a venue is on a second origin)* Point at the consent card that appeared during planning and at **Allow**. Otherwise skip this shot and hold 4 more seconds on the itinerary. | "This café is on another website, so I'm asked before my browser contacts it, as the spec requires." |
| 1:32 | Switch to the studio tab. Click **Kettlewick Café**. Point at **Checks** (valid) and **Evidence coverage**. | "Real venues can join today. I built Open Access Facts, an open format where every claim points to its evidence, and this studio, which checks a venue's facts and generates its agent." |
| 1:45 | Switch to the planner tab, top of the page. Hold still. | "Access Day. A day out that works for your body. Thanks for watching." |
| 1:50 | End. | |

If you run long, shorten the 1:05 shot first, then the 1:32 shot. Keep 0:33 (venue agents working together) and 1:12 (replanning). Those are the spec and the product in one view.

## Before you upload

- Length under 2:00 (aim for 1:55 or less).
- No key, email address or other tab visible at any point. Pause on each frame where settings are open.
- No music, no logos other than Access Day and the fictional venues.
- YouTube: visibility **Public**, "No, it's not made for kids", title `Access Day: an open agentic website for accessible days out`, and paste the short description from `devpost-description.md` with the site link.
