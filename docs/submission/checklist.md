# Final submission checklist

Work top to bottom. **You** marks the steps only you can do. Everything else can be done in the repository.

## 1. Before recording (by 6 January)

Status on 15 December 2026, after Phase 7.

| Done | Step | Who | Evidence |
| --- | --- | --- | --- |
| ☑ | Product merged to `main` (PRs 2 to 6) | You | PR 6 merged as `26abde7` |
| ☑ | GitHub Pages on, from `main` | You | Planner live at https://anayamanik34-art.github.io/access-day/ |
| ☑ | Live site loads with the headers browsers need, and the official `check_partner.mjs` passes for every venue | Repo | `live-check` workflow runs after every Pages build |
| ☑ | One venue on a second origin, with the spec's consent card | You + repo | Kettlewick Café at https://kettlewick-cafe.github.io/, with its own `self-check` workflow |
| ☑ | `npm test`, `npm run test:browser` and `npm run test:a11y` pass on `main`, and against the live site | Repo | `checks` and `live-check` workflows |
| ☑ | A real model plans and replans a day on the live site, free only | Repo | `ai-check` after every Pages build. On 15 Dec: 5 agents, the consent card allowed, $0.00 used |
| ☐ | One run yourself, in your own browser, with the model you will record with | You | Free models can be busy; pick one that answers |
| ☐ | Confirm the no-key demo works in a private window | You | `?demo=1` |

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
| ☐ | Community tools: link `tools/access-facts/` (Open Access Facts 0.2, `join-check`), `join.html` (onboarding studio) and `tools/agentic-web-lint/` | Counts toward Potential Impact |
| ☐ | Press **Submit**, not just Save. Check the project shows as submitted on the hackathon's "My projects" tab | You |

## 4. After submitting (until judging ends)

- Do not change `main` in a way that could break the site. Judges test the live URL. If you must fix something, test it on a branch first.
- Nothing needs topping up. The no-key path is the guided demo, which uses no AI provider. Judges who connect a model use their own key.
- Do not make the repository or the video private.

## Rule checks that can sink an entry

| Rule | Status | Risk |
| --- | --- | --- |
| Public site URL with a conforming `.json`, a runtime and a UI | Live, checked after every deploy | Don't break `main` after submitting |
| Video under 2 minutes, shows the browser, your voice | Script is 1:50 | Watch the timer; judges stop at 2:00 |
| Video public on YouTube | Your step | Unlisted or private fails |
| No third-party trademarks or copyrighted music | Larkhaven is fictional. No music in the script | Hide browser and OS branding where you can (full screen, guest profile). Do not show other websites |
| Screenshots | Plan ready | |
| Otari email and feedback, because the site uses Otari | Draft ready | Leaving it out fails the Otari rule |
| Open source | MIT licence, runtime Apache 2.0 | Repository must be public |
