# Final submission checklist

Work top to bottom. **You** marks the steps only you can do. Everything else can be done in the repository.

## 1. Before recording (by 6 January)

| Done | Step | Who | Why |
| --- | --- | --- | --- |
| ☐ | Merge PR 2 (Phase 3: product) and PR 3 (Phase 4: checks and tools) into `main` | You | The video, screenshots and description describe the merged product |
| ☐ | Turn on GitHub Pages: Settings → Pages → Deploy from a branch → `main`, folder `/ (root)` | You | **Devpost needs a public URL. Without it the entry fails.** |
| ☐ | Open https://anayamanik34-art.github.io/access-day/ in a private window and check the planner and all three venue pages load | You | Proves the public URL works for a judge with no setup |
| ☐ | Run the official `check_partner.mjs` against each live network URL | Repo | Confirms CORS headers on the live site (audit gap 9) |
| ☐ | Confirm the no-key demo works on the live site with no key saved | Repo | Judges may not have a key. This is the first thing they will try (audit gap 2) |
| ☑ | Confirm the barrier-checker agent is merged, or remove it from the description and script | Repo | Never describe a feature the site does not have |
| ☐ | `npm test`, `npm run test:browser` and `npm run test:a11y` all pass on `main` | Repo | An access product with accessibility failures undercuts the idea |
| ☐ | One full run on the live site with a real model through Otari, start to finish | You | Your real key, your account. Do this once before recording so there are no surprises |
| ☐ | Decide on the second origin for one venue (audit gap 3) | You | Optional. If done, the spec's consent card appears and goes in the video. If not, skip shot 5b |

## 2. Recording (7 and 8 January)

| Done | Step | Who |
| --- | --- | --- |
| ☐ | Rehearse the script in [`demo-video.md`](demo-video.md) twice with a timer. Stop at 1:55 | You |
| ☐ | Record the screen and your own voice. No AI voice, no music | You |
| ☐ | Watch it back: under 2:00, no keys visible, no other tabs, bookmarks, email or notifications visible | You |
| ☐ | Upload to YouTube as **Public** (not Unlisted). Title: `Access Day: an open agentic website for accessible days out`. Paste the short description from `devpost-description.md` | You |
| ☐ | Open the YouTube link in a private window to confirm anyone can watch it | You |
| ☐ | Take the five screenshots in [`screenshots.md`](screenshots.md) | You |

## 3. Devpost form (by 9 January)

| Done | Field | Source |
| --- | --- | --- |
| ☐ | Project name and tagline | `devpost-description.md`, top |
| ☐ | Story (the long description) | `devpost-description.md`, all sections |
| ☐ | Built with | `devpost-description.md`, last section |
| ☐ | Public site URL: https://anayamanik34-art.github.io/access-day/ | |
| ☐ | Source code URL: https://github.com/anayamanik34-art/access-day | Repository must be **public** |
| ☐ | YouTube video link | Step 2 |
| ☐ | Screenshots (upload all five, in order) | Step 2 |
| ☐ | Otari account email and feedback | [`otari.md`](otari.md). **You** type the email; it is not stored in this repository |
| ☐ | Community tools: link `tools/agentic-web-lint/` and `tools/access-facts/` | Counts toward Potential Impact |
| ☐ | Press **Submit**, not just Save. Check the project shows as submitted on the hackathon's "My projects" tab | You |

## 4. After submitting (until judging ends)

- Do not change `main` in a way that could break the site. Judges test the live URL. If you must fix something, test it on a branch first.
- Keep your Otari credit topped up enough for the no-key path, if that path uses your account.
- Do not make the repository or the video private.

## Rule checks that can sink an entry

| Rule | Status | Risk |
| --- | --- | --- |
| Public site URL with a conforming `.json`, a runtime and a UI | Ready once Pages is on | **Fails today**: Pages is off |
| Video under 2 minutes, shows the browser, your voice | Script is 1:50 | Watch the timer; judges stop at 2:00 |
| Video public on YouTube | Your step | Unlisted or private fails |
| No third-party trademarks or copyrighted music | Larkhaven is fictional. No music in the script | Hide browser and OS branding where you can (full screen, guest profile). Do not show other websites |
| Screenshots | Plan ready | |
| Otari email and feedback, because the site uses Otari | Draft ready | Leaving it out fails the Otari rule |
| Open source | MIT licence, runtime Apache 2.0 | Repository must be public |
