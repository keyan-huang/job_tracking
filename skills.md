# Jobpot — Skills Log

Skills are reusable instruction packs that teach the AI agent how to do a task.
This file records every skill used in this project.

## Development skills (installed locally)

Installed in `~/.copilot/skills/` on the developer's computer. Not stored in this repo.

| Skill | Source | License | Used for |
| --- | --- | --- | --- |
| frontend-design | [anthropics/skills](https://github.com/anthropics/skills/tree/main/skills/frontend-design) | Apache 2.0 | Visual direction, typography, non-generic UI |
| skill-creator | [anthropics/skills](https://github.com/anthropics/skills/tree/main/skills/skill-creator) | Apache 2.0 | Writing Jobpot's own skills |
| ui-ux-pro-max | [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | MIT | Palettes, font pairings, UX rules, design-token exports and previews (community skill) |
| web-design-guidelines | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines) | See repo | UI and accessibility reviews (fetches latest rules online) |
| react-best-practices | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills/tree/main/skills/react-best-practices) | See repo | React performance and patterns |
| playwright-cli | [microsoft/playwright-cli](https://github.com/microsoft/playwright-cli/tree/main/skills/playwright-cli) | Apache 2.0 | Browser control for job search and Apply autofill. Needs `npm install -g @playwright/cli@latest` |
| cloudflare | [cloudflare/skills](https://github.com/cloudflare/skills/tree/main/skills/cloudflare) | Apache 2.0 | Choosing Cloudflare products |
| wrangler | [cloudflare/skills](https://github.com/cloudflare/skills/tree/main/skills/wrangler) | Apache 2.0 | Cloudflare command-line tool (local dev, deploy) |
| workers-best-practices | [cloudflare/skills](https://github.com/cloudflare/skills/tree/main/skills/workers-best-practices) | Apache 2.0 | Backend code on Cloudflare Workers |
| workers-development | [cloudflare/skills](https://github.com/cloudflare/skills/tree/main/skills/workers-development) | Apache 2.0 | Running and debugging the backend locally |
| cloudflare-app-bootstrap | [cloudflare/skills](https://github.com/cloudflare/skills/tree/main/skills/cloudflare-app-bootstrap) | Apache 2.0 | First-time app setup (database, secrets) |
| frameworks-on-cloudflare | [cloudflare/skills](https://github.com/cloudflare/skills/tree/main/skills/frameworks-on-cloudflare) | Apache 2.0 | Hosting the React site on Cloudflare |
| agents-sdk | [cloudflare/skills](https://github.com/cloudflare/skills/tree/main/skills/agents-sdk) | Apache 2.0 | Cloudflare Agents toolkit (if used) |

To install one: copy its folder (the one containing `SKILL.md`) into `~/.copilot/skills/`.

## Jobpot skills (stored in this repo)

Stored in `.github/skills/`, where GitHub Copilot finds them automatically.

| Skill | Purpose | Based on | Status |
| --- | --- | --- | --- |
| [jobpot](.github/skills/jobpot/SKILL.md) | Full daily flow, started with "jobpot!" | `spec.md` | Draft |
| [jobpot-job-sites](.github/skills/jobpot-job-sites/SKILL.md) | Which sites to search and how | LinkedIn/Indeed public search URLs; Greenhouse, Lever, Ashby public job feeds | Draft |
| [jobpot-fit-score](.github/skills/jobpot-fit-score/SKILL.md) | 0–100 score and tier for resume vs. job | Weighted hiring rubrics used by recruiters | Draft |
| [jobpot-resume-cover-letter](.github/skills/jobpot-resume-cover-letter/SKILL.md) | Tailored resume and cover letter | ATS-friendly resume and cover letter guides (2025–2026) | Tested |
| [jobpot-cold-messages](.github/skills/jobpot-cold-messages/SKILL.md) | LinkedIn and Gmail outreach drafts (Job dashboard > application details > Draft message) | LinkedIn note limits; recruiter outreach guides | Built |
| [jobpot-apply-autofill](.github/skills/jobpot-apply-autofill/SKILL.md) | Documents how the helper fills forms and saves answers (Tab 1); the work is done by `helper/autofill.js` | `spec.md` | Built |
| [jobpot-gmail-status](.github/skills/jobpot-gmail-status/SKILL.md) | Update application status from Gmail (Tab 2); rules in `helper/gmail.mjs`, AI only for unclear emails | Common hiring-system email patterns | Built |
| [jobpot-insights](.github/skills/jobpot-insights/SKILL.md) | Mismatch analysis and project ideas (Tab 3) | `spec.md` | Tested |
| [jobpot-profile](.github/skills/jobpot-profile/SKILL.md) | Profile from resume; onboarding; Tab 4 summary | `spec.md` | Draft |

"Draft" means written but not yet tested with real runs.

## Change log

- 2026-11-16: Installed all development skills listed above.
- 2026-11-16: Wrote first drafts of the 5 Jobpot skills.
- 2026-11-16: Wrote first drafts of the 4 extra Jobpot skills (autofill, Gmail status, insights, profile).
- 2026-11-16: Step 1 (website basics) used frontend-design, frameworks-on-cloudflare, wrangler, workers-best-practices, and playwright-cli.
- 2026-11-16: Step 2 (helper): updated jobpot, jobpot-job-sites, and jobpot-profile skills for the `jobpot` helper commands; used playwright-cli and workers-best-practices.
- 2026-11-16: Step 3: jobpot-fit-score gained experience and seniority caps; jobpot-job-sites gained the scan/search/describe commands and a verified company feed list (references/companies.md).
- 2026-11-17: Step 4: jobpot-resume-cover-letter gained the text format the PDF maker reads (tested live); jobpot-apply-autofill now documents the helper's code-based autofill. Used playwright-cli.
- 2026-11-17: Step 5: jobpot-gmail-status documents the helper's Gmail check (rules first, AI for unclear emails); jobpot-cold-messages gained the unattended output format.
- 2026-11-17: Step 6: jobpot-insights documents the unattended run and JSON output; tested live on placeholder data.
- 2026-11-17: Step 7: jobpot (setup consent), jobpot-fit-score (work authorization cap), jobpot-apply-autofill (self-identification), and jobpot-profile updated for self-identification and AI consent.
- 2026-11-18: Used jobpot to start an on-demand search with the helper's saved settings.
- 2026-11-19: Used ui-ux-pro-max, frontend-design, and playwright-cli for the standalone design-token demo (since removed); generated CSS/JSON tokens and an HTML preview, with desktop/mobile and keyboard checks in the integrated browser.
- 2026-11-19: Used ui-ux-pro-max and frontend-design to add an interactive switch and save-button example to the token demo, using its shared tokens and keeping all state in the current page.
- 2026-11-23: Used frontend-design, ui-ux-pro-max, and playwright-cli for the standalone skill inspector (since removed). Maps recorded skill use, generator output, runtime skill requests, and code-driven behavior without claiming contribution percentages or changing Jobpot's screens. The report contains no account data and makes no AI or network calls.
- 2026-12-02: Used workers-development to check the running local app and open it in VS Code's integrated browser.
- 2026-12-02: Used cloudflare to compare account-recovery options and wrangler to delete a specifically confirmed local account. Verified its related records were removed, other local accounts were preserved, and the live database was unchanged.
- 2026-12-02: Used jobpot for a requested live-helper pairing attempt. The supplied code was rejected; verified that the existing live connection and local helper were already working, without starting a search.
- 2026-12-02: Used jobpot to pair the computer with the live site using a fresh code and an explicit server. Verified the new connection and restarted helper; no search was started.
- 2026-12-02: Used jobpot and jobpot-job-sites during daily-search setup. Jobright is not supported. Kept strict request ceilings separate from Copilot credits: capped searches are blocked before AI work when the ceiling cannot be guaranteed, with isolated helper regression checks and no live search.
- 2026-12-02: Used jobpot for an explicitly approved one-off search exception. Added per-run request and credit overrides without changing saved preferences or the daily schedule; verified both exception handling and protection of the saved request limit with a fake Copilot CLI.
- 2026-12-02: Used jobpot to verify the one-off live search end to end. Corrected an unintended older queued upload and bound future uploads to their originating helper connection; regression checks used a fake Copilot CLI, and saved daily preferences were preserved.
- 2026-12-02: Used workers-development and wrangler for an approved, account-scoped live-to-local snapshot. Backed up local data privately, excluded live credentials, preserved local sign-in and the real helper connection, and checked matching jobs and related records through the local API.
- 2026-12-02: Used jobpot-job-sites and skill-creator to expand the shared employer catalog from 60 entries to 183 verified public feeds across seven sectors. Split scans into smaller batches, removed stale identifiers and blanket exclusions, and preserved account preferences, scoring, and search budgets.
- 2026-12-02: Used jobpot, jobpot-job-sites, skill-creator, workers-best-practices, frameworks-on-cloudflare, ui-ux-pro-max, and playwright-cli for the opt-in Y Combinator source. Reused the existing checkbox layout and result pipeline, kept the company catalog and default selections unchanged, and limited checks to public pages and isolated test data.
- 2026-12-02: Used cloudflare and wrangler for integration step 1: privately backed up both live databases, verified isolated restores and row counts, preserved source/helper/deployed versions, and confirmed legacy-data ownership separately from the product-wide feature scope. No import, live data edits, deployment, secret changes, or AI calls.
- 2026-12-02: Used workers-development and wrangler for integration step 2: a separate local preview (localhost:5174) with its own database, made-up records seeded through the app and an isolated test helper, and per-helper browser windows. Verified isolation from localhost:5173, the live site, the real helper, schedule, and Gmail; no deployment or AI calls.
- 2026-12-02: Used frontend-design and workers-development for integration step 3: Job dashboard (table, progress track, details panel, add and CSV import) for all accounts, additive storage, and doc/skill updates; jobpot-gmail-status and jobpot-cold-messages now point to the Job dashboard and list the new statuses. Built and checked in the local preview only; no deployment or AI calls.
- 2026-12-02: Used cloudflare and wrangler for repository-move planning and the local safety checkpoint: confirmed public code ownership in job_tracking, identified its push-triggered live migration/deployment workflow, privately preserved both source trees and Git histories, and prepared a local integration branch. No commits, pushes, live data operations, helper changes, or deployments.
- 2026-12-02: Used frameworks-on-cloudflare and react-best-practices to prepare the complete integrated app in the local tracking checkout, preserve its existing React/Vite/Worker setup and both Git histories, update the support link, and replace automatic live deployment with checks only. The destination merge is not committed or pushed; live data and the real helper remain unchanged.
- 2026-12-02: Used playwright-cli to check sign-in, the dashboard, and the new support link in isolated Edge against the tracking checkout's separate local preview (127.0.0.1:5175). Only made-up local records were used; the temporary browser was closed and the review server was left available. Lint, build, and the existing helper tests passed; no AI calls or live changes.
- 2026-12-02: The repository-move preview was accepted and public review-branch publication approved. Corrected the unpushed checkpoint to the approved GitHub-private identity without changing its source, retained both original main histories, and kept the review branch's workflow checks-only. This does not authorize a main-branch merge, deployment, real-data transfer, helper cutover, or retiring the originals.
- 2026-12-02: Used cloudflare, wrangler, workers-best-practices, ui-ux-pro-max, react-best-practices, and playwright-cli for the private transfer rehearsal and approved Saved state/filter. Preserved source records, dates/history/contacts, account isolation, resume bytes, repeat-import safety, and reversal on private local copies; updated Gmail/Insights instructions to exclude Saved. Checked made-up API/UI cases and focused transfer tests. No live operations, AI calls, commits, or pushes in this phase.
- 2026-12-03: Removed the old tracker's personal seed records (`lib/seed.json`) from the public job_tracking history with approval, rewriting only the commits that contained it; verified the latest code and all Jobpot commits were unchanged. No other files, live data, or deployments changed.
- 2026-12-03: Used workers-development for integration step 6: search results keep posting descriptions, and "Yes, I applied" records what was sent (attached resume and description) in a new What you sent section; updated jobpot-apply-autofill. Checked with made-up accounts on the local practice version; no AI calls or live changes.
- 2026-12-03: Used wrangler, cloudflare, and workers-development for the step 8 launch: fresh verified live backups, an upgrade-and-rollback rehearsal on today's data, additive live migrations, a verified import of the 68 legacy tracker records into the confirmed account, publishing the integrated site, and switching the helper and daily schedule to the tracking checkout. The old tracker was left untouched; no AI calls.
- 2026-12-03: Repository cleanup with approval: rewrote public history to start at the Jobpot commits (old tracker commits removed; private backup kept), removed the one-time tracker import tool, the standalone design demos, and move-only notes from README/spec. App code, migrations, and the live site unchanged.
