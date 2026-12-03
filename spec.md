# Jobpot! — Product Spec

## 1. Summary

A public website for job seekers, connected to an AI coding agent (GitHub Copilot first; Claude Code and Codex later), that runs a scheduled job-hunting workflow every day.

## 1a. How users get started

1. Sign up on the website.
2. Upload a resume. Jobpot reads target job titles and locations from it. This is the first step after sign-up.
3. Clone this repo and tell their AI agent **"jobpot!"** to start the workflow. The full workflow lives as a skill in this repo. The first "jobpot!" also sets up the daily schedule.
4. The agent runs on the user's own computer and uses the user's own AI subscription. A small Jobpot helper runs in the background there and connects the website to the agent.

## 2. Tabs

### Tab 1 — Job matches
- The agent opens a browser on the user's computer and searches job sites without signing in (LinkedIn, Indeed, others; configurable) and uses an LLM to list the jobs closest to my profile (default 20 per day, configurable).
- Y Combinator is an optional job-site checkbox, off by default for new and existing accounts. It uses public Work at a Startup listings and descriptions, with the same account preferences and scoring. It never signs in or uploads a resume during search. Public YC listings do not reliably expose posting dates; verify freshness on the employer's public posting or skip the job for daily results.
- Jobs are grouped into 3 tiers by fit score: **Closest fit** (75+), **Reach** (50–74), **Far reach** (below 50). The user can edit these cutoffs.
- Each job has:
  - **Apply** (one click): the agent opens the apply page in a separate Jobpot browser profile (the user signs in to job sites there once and stays signed in), autofills my saved info, and moves focus top-to-bottom through any missing fields. Whatever I fill in gets saved for next time.
    - Meanwhile the website grays out and asks **"Applied?"** with Yes / No, and the user must choose one.
    - **Yes:** the job is recorded as applied (shows in the Job dashboard, Tab 2) and the user returns to Tab 1. Jobpot keeps a copy of the resume it attached and of the job description, shown as **What you sent** in the job's details.
    - **No:** the user returns to the same job.
  - **Generate tailored resume** (PDF): the LLM writes a resume for that job.
  - **Generate cover letter** (PDF): next to the resume button.

### Tab 2 — Job dashboard
- A dashboard of saved jobs and applications (it was called Applied before the tracking dashboard was merged in). Available to every account.
- A table with search, status filters (including Starred), sorting, quick status changes, and a progress track showing how far each application got.
- Clicking an application opens its details: progress and status history (statuses can be dated, to catch up on older updates), notes, contacts, tailored documents and messages, a saved copy of the job description, and details (title, company, location, link, salary, label, applied date). Search results move back to Matches; applications added by hand or imported can be deleted.
- **Add a job** and **Import a file** (CSV, with a preview of what will be added, skipped, or might be a repeat) cover saved jobs and applications made outside Jobpot.
- Statuses: Saved, Applied, In review, Recruiter screen, Assessment, Interview, Offer, Rejected, Withdrawn, plus No reply (30+ days). Saved does not mean applied; if a record has a previous application date/history, those facts are retained. Saved jobs are excluded from Gmail sorting and Insights.
- Preserve last-contact dates. No reply requires a known application date and no recent status/contact activity; missing dates remain unknown.
- Connects to Gmail (read emails + create drafts) and updates each job's status from new emails.
- Each job has a **Draft message** button for cold messages, which are drafts only and sent by the user:
  - **Gmail:** saved to the user's Gmail Drafts folder.
  - **LinkedIn:** shown with a Copy button.

### Tab 3 — Insights
- Collects jobs that rejected me or have had no reply for more than a month.
- Explains why each one didn't match and suggests projects to add to my resume, based on requirements that come up often.

### Tab 4 — Profile
- Shows my personal info. The LLM generates it and keeps it updated as more info gets saved.
- Daily AI-usage report: AI requests per day for the last 30 days, split by feature (Copilot reports requests, not tokens).
- Self-identification (optional), privacy policy link, and Delete account.
- The user can edit their info.

## 3. Website details

- **Frontend:** React.
- **Backend:** Cloudflare, free tier.
- **Storage:** Cloudflare D1 (database) only. No R2, so no payment card is needed.
  - Accounts, jobs, statuses, and usage.
  - Uploaded resume file (PDF or Word, max 1.9 MB to stay under D1's 2 MB row limit).
  - Tailored resumes and cover letters are saved as text and turned into PDFs on download.
- **Helper connection:**
  - The helper links to the user's account once with a pairing code (Profile > Connect your computer), then uploads daily search results.
  - The website talks directly to the helper on the same computer to open Apply (step 4). Chrome asks the user for permission once.
- **Accounts:** sign up and log in; stay logged in for 7 days.
- **Stored per user:** resume, portfolio link, self-identification answers (e.g. race), and the fields saved from autofill.
- **Sensitive info:** with the user's consent (off by default), the AI may use work authorization and sponsorship. Gender, race, veteran, and disability answers never go to the AI.
- **Privacy:** a privacy policy page, plus an option to delete the account and all its data.
- **Device:** desktop first. Edge is the browser used during development.
- **Fit score:** compares my resume and portfolio against each job description.
- **Schedule:** I pick a time (e.g. 9:00 AM). The search starts 10 minutes early (8:50) and stops when either limit is reached first:
  - Max time (default 10 min, configurable)
  - AI request ceiling (optional). The current Copilot CLI cannot guarantee a hard request-count ceiling, so any search with one configured is blocked before AI work. Jobpot keeps the chosen ceiling rather than converting it to credits or silently disabling it. Only explicitly uncapped searches can run until a reliable request limiter is available. An explicitly approved per-run exception can disable the request ceiling for that run and set a separate credit ceiling, without changing saved preferences or the schedule.

## 4. What this GitHub repo stores

- **Skills** (reusable agent instructions), based on examples found online:
  - Which job sites to search
  - How to calculate the fit score
  - Writing tailored resumes and cover letters
  - Writing cold messages on LinkedIn and Gmail
  - Apply autofill, Gmail status updates, mismatch insights, and profile building
- Full list of skills: `skills.md`.
- **The full Jobpot workflow** as a skill, started with "jobpot!".
- **Frontend and backend** code for the website.

## 5. Risks and things to verify

- **Site rules:** LinkedIn and Indeed don't allow automated browsing. Searching while signed out protects user accounts, but sites may block it or show fewer jobs.
- **AI limits and usage:** the Tab 4 report uses Copilot's reported request totals when available. These arrive after work happens and are not an enforceable request ceiling. Copilot's native credit setting is a separate measurement with a minimum of 30; Jobpot never treats a request count as a credit amount.
- **Free tier:** Cloudflare's free limits may not cover a public product as it grows.
- **Gmail:** a public app that reads email needs Google's security review before anyone outside a test list can use it. While the Google app is in Testing, only listed test users (up to 100) can connect, and Google expires their access after 7 days, so they reconnect weekly.
- **Schedule:** a sleeping Mac only wakes for seconds at a time, which isn't enough for a search. Jobpot keeps the Mac awake while a search runs (a closed laptop on battery still sleeps), stops a search the Mac slept through, and runs a catch-up search (up to 2 a day) once the user is at the Mac.
- **Helper on the deployed site:** browsers may ask the user once to let the Jobpot website reach the helper on their computer (Chrome's local network permission).
- **Live vs. local site:** the helper uploads to whichever site it was paired with (`--server`). Missed uploads retry on the next run.
- **Password checks on the free plan:** passwords use 100,000 rounds of PBKDF2 (the Workers maximum). Checked after deploying: sign-up and login work on the free plan (about 0.3 s each). Recheck if login errors appear as traffic grows.
- **Google review for Gmail:** Gmail read and draft access are Google's "restricted" permissions. Opening Gmail to anyone needs an owned domain (workers.dev can't be verified), a demo video, permission justifications, and a yearly third-party security assessment, because Jobpot uploads email subjects and quotes.

## 6. Build plan

Each step is tested before the next one starts.

1. **Website basics:** sign up, log in (stay logged in 7 days), resume upload, confirm target job titles and locations, Tab 4 profile. Runs locally first, then on Cloudflare. _Status: built and tested locally; not yet deployed._
   - Resume text is read in the browser (no AI yet). Users type their job titles and locations. The AI profile summary comes in step 2.
2. **Helper and "jobpot!":** background helper on the user's computer, pairing code, first "jobpot!" sets up the daily schedule. _Status: built and tested locally (Mac only)._
   - The helper (`helper/jobpot.mjs`) saves settings, installs a Mac schedule that starts 10 minutes early, and runs GitHub Copilot unattended.
   - The unattended agent can only run the `jobpot` command: read the profile, read public company job feeds, use a signed-out browser with safe actions only (no file uploads), and save scored jobs.
   - Usage is counted in Copilot's reported requests when available. Results that fail to upload are retried on the same helper connection. Re-pairing keeps older or unverifiable queued batches private on the computer rather than sending them to the new account.
   - The AI profile summary (Tab 4) is written on the first run. The Matches tab lists uploaded jobs by tier; Apply and resume buttons come in step 4.
3. **Daily job search (Tab 1 list):** search sites, score, sort into tiers, stop at time/token limits. _Status: built and tested locally._
   - Helper search commands: `scan` (public company feeds from a verified, sector-based employer catalog), `search` (LinkedIn, Built In, Indeed, and opt-in Y Combinator), and `describe` (full job description). All skip jobs already shown; daily results need verified last-24-hours freshness, including YC jobs whose public search omits dates.
   - Scoring caps: jobs asking for 2+ more years than the user has can't be Closest fit; Staff/Principal/Lead roles are capped lower for users with under 6 years.
   - Matches shows the latest search by tier, with earlier matches below. Profile > Daily search edits jobs per day, time and AI limits, sites, and tier cutoffs. The search time is changed through the agent, because it updates the Mac schedule.
4. **Apply (Tab 1 actions):** autofill in the Jobpot browser profile, "Applied?" prompt, saved answers, tailored resume and cover letter PDFs. _Status: built and tested locally._
   - The helper now runs as a background service (`jobpot serve`, installed when pairing). The website calls it on this computer at `127.0.0.1:47821`; only the paired Jobpot website may call it.
   - Apply opens the job in the Jobpot browser window (separate Edge/Chrome profile in `~/.jobpot/browser-profile`). Autofill is plain code, not AI: free and instant. It only runs on known application sites and the job's own site.
   - Autofill uses the resume header (name, email, phone, city, links) and saved answers, attaches the tailored resume PDF if ready (otherwise the uploaded resume), outlines empty fields, and focuses the first required one.
   - Answers the user types are saved when they answer "Applied?" (Yes or No). Passwords, SSNs, bank/card details, and answers over 300 characters are never saved. Profile > Saved answers lists them, with Delete.
   - "Yes" moves the job to the Applied tab (basic list with "Move back to Matches"); "No" returns to the job.
   - Tailored resume and cover letter: Copilot writes them on the user's computer (about 1 AI request and 1–3 minutes each); the browser turns the text into a PDF on download.
5. **Applied jobs (Tab 2):** dashboard, Gmail connection and status updates, Draft message button. Needs a Google Cloud project. _Status: built and tested locally._
   - Gmail uses "Sign in with Google" (read + create drafts). The Jobpot owner's Google Cloud OAuth client (Desktop app) is stored as server secrets (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`; locally in git-ignored `.dev.vars`) and handed only to paired helpers, so users just click Connect Gmail.
   - The helper reads Gmail on the user's computer; the token stays in `~/.jobpot/gmail.json`. Only status, email date, subject, and one short quote are uploaded.
   - Status rules run first; only unclear emails go to Copilot (one batch). Statuses only move forward (Rejected can follow any); unsure updates wait for the user to confirm. No reply = Applied or In review for 30+ days.
   - Checked during each daily search and with **Check Gmail now**. Users can also set a status by hand.
   - **Draft message** writes a LinkedIn note (Copy) and an email saved to Gmail Drafts with no recipient.
6. **Insights (Tab 3):** rejection analysis and project ideas. _Status: built and tested locally._
   - Uses applications that were rejected or had no reply for 30+ days. Copilot reads the profile and job postings on the user's computer (about 1 AI request) and returns a summary, common gaps (with how many jobs asked for each), longer-term gaps, 2–4 project ideas (size and an example resume line for once it's done), and a reason per job.
   - Refreshes automatically after a daily search when new rejected or no-reply jobs appear, or with **Refresh insights**. When there's no clear pattern yet, it says so instead of guessing.
7. **Usage and privacy:** Tab 4 token report, sensitive-info consent, delete account, privacy policy page. _Status: built and tested locally._
   - Every AI use (search, resume, cover letter, message, insights, Gmail sorting) is logged with its date. Profile > AI usage shows today, the last 30 days as a bar chart, and totals by feature. Past usage was copied in from earlier runs.
   - Profile > Self-identification: gender, race or ethnicity, veteran, disability, work authorization, and sponsorship, each optional with "Prefer not to say". Autofill picks the matching option on application forms.
   - AI consent (a checkbox in the same section, off by default) lets the daily search use work authorization and sponsorship to rank lower the jobs the user can't take. Earlier consent from setup was reset because its meaning changed.
   - Delete account asks for the password, deletes every row for the account, then asks the helper to clear this computer (Gmail access, browser profile, run files, schedules). The helper only does this if its own connection was the one deleted. `jobpot forget` does the same by hand.
   - Privacy policy page at `#privacy`, linked from the login screen and the footer. Contact is through GitHub Issues.
8. **Launch:** go live publicly; request Google's review for Gmail access. _Status: live on the free workers.dev address; Gmail stays invite-only for now._
   - Cloudflare: D1 database `jobpot` (all migrations applied), Google keys stored as Worker secrets, deployed with `npm run deploy`.
   - The owner's local account (resume, profile, jobs, statuses, answers, documents, usage) was copied to the live database, and the helper was re-paired with the live site.
   - The website's "Connect your computer" command adds `--server <site address>` when the site isn't the local dev site.
   - Gmail: the Google app stays in Testing. Add people under Google Cloud Console > Google Auth Platform > Audience > Test users (up to 100); they reconnect weekly. Google's review is deferred until there's an owned domain (see Risks).

## 7. Open questions

_None right now._


## 8. More to spec (explore after all steps are implemented)
1. Add "like" button next to job, if liked, store the JD to the backend since jobs expire. Merge to "Applied" and rename the tab to "Job Dash"
2. For insights, go to job forums like Blind, Reddit, and Stack Overflow Jobs during rejected eval for more information, suggested projects and advice
3. For missing JD, search website like level.fyi and glassdoor for compensation and role details.
4. Take company rating from glassdoor and others into score calc
5. Add manual job entry upload to tab 1
   
## 8. Random ideas (don't explore now)
1. Filter "Like" jobs and generate a separate scale you can switch bwt "most resume matching" or "most liked jobs"
2. Have a AI-generated 3 secs "a day at work" short vid at this company from sources like Blind, Reddit, and Stack Overflow Jobs. and more short vids showing how the company is diff from others, potential making money from these videos through ads or sponsorships.
3. You can get paid 30% more if you apply for this job
4. Search not just jobs, non profits and volunteering to find opportunities that match your skills and interests.

## 9. Tracking dashboard + Jobpot integration plan

_Agreed December 2, 2026. Launched December 3, 2026: steps 1–6 and 8 are done and live; step 7 was skipped for now. The old tracker stays online and untouched until the user approves retiring it._

**Goal:** combine the dashboard with Jobpot, preserving the existing tracking records under one chosen, existing Jobpot account. The complete integrated app will live in [job_tracking](https://github.com/keyan-huang/job_tracking), not the original Jobpot repository. Keep Jobpot's existing application foundation: one website, one login, and its existing Cloudflare D1 database as the permanent data home. The old shared dashboard password is not reused as an account password.

### Scope and ownership

- **For everyone:** the dashboard tab, interface, shared database structure, and tracking/Insights capabilities are product-wide features for all existing and future Jobpot accounts, not a custom feature restricted to the import recipient.
- **For one account only:** all records already in the legacy tracking dashboard will be assigned to the confirmed existing live Jobpot account connected to this computer. The account identifier is recorded privately, not in this public spec.
- **Private by account:** every account sees and manages only its own records. Other accounts receive the features, never the imported legacy dataset or another account's data.
- Preview isolation and temporary rollout safeguards do not change this permanent product-wide scope.

### Repository move and review checkpoints

- **Approved repository home:** `keyan-huang/job_tracking`. All future commits go here, not the original Jobpot repository. The user chose to keep its code public. Personal data, credentials, database exports, and recovery archives stay outside GitHub.
- **History cleanup (Dec 3, 2026):** the old tracker's `lib/seed.json` (16 personal application records) was removed from every commit with the user's approval, and both branches were replaced. Only that file changed; the latest code and all Jobpot commits are identical. The pre-cleanup history is kept in a private local backup. GitHub may still show old commits by direct link until GitHub Support clears its cache.
- **Code ownership is separate from hosting:** changing GitHub repositories does not move or delete the existing Cloudflare Worker or D1 database. Keep the existing Cloudflare resources for the initial integration; moving Cloudflare accounts would require a separately approved data migration.
- **Prepare locally first:** preserve both source trees and Git histories, then prepare the combined app on a separate local integration branch. Keep the original projects intact.
- **Publishing is an approval gate:** the old deployment workflow has been replaced with checks only, and the previously checked integration was pushed directly to `main` with approval. Further commits/pushes and any live migration/deployment still need approval.
- **Review the independent preview:** demonstrate the combined app with made-up data before publishing. Database imports, live-site changes, helper/service changes, and retiring either original require approval of the exact changes.
- **Retire only after independence is verified:** update setup/support links and reinstall the helper and daily schedule from the new local project path at cutover. Verify that neither the app nor its publishing/setup process needs the original Jobpot repository. Archive that repository before considering deletion.

### Repository safety checkpoint

- Created private code archives and verified Git bundles for both projects under the existing private integration-backup folder. The Jobpot code archive includes current uncommitted and untracked source changes, excluding local secrets, databases, dependencies, and generated build output.
- Created an approved local Jobpot checkpoint on a new branch, without changing its original `main` branch. With explicit permission, corrected only that unpushed checkpoint to use the destination GitHub username and private no-reply address. Previously published commits were not rewritten, and global Git settings were not changed.
- Copied the complete checkpoint into a separate `job_tracking` checkout on `integration/jobpot`. The integration merge retains both original main histories; the tracking checkout contains the complete app rather than depending on the original source folder. Other original Jobpot branches remain preserved locally and in private recovery backups.
- Replaced the standalone tracker's push-triggered deployment workflow in the local integration branch with lint/build/helper checks only. The remote workflow and live services remain unchanged. Updated the privacy/support link to the tracking repository.
- The connected GitHub tool is read-only, but authorized native Git publishing access to the destination was verified with a dry run. The user explicitly approved creating the integration commit and uploading only `integration/jobpot`, including its public source/history and checks-only workflow.
- Neither original `main` branch is changed by the review-branch upload. No deployments, new database exports/imports, helper changes, or schedule changes are authorized by it. The earlier database backups remain separate; take fresh backups before any later live transfer.

### Repository preview checkpoint

- The independent tracking-checkout preview runs at http://127.0.0.1:5175 with its own local database and helper port 47823. It contains only made-up records; it does not share either original local database or the live database.
- Checked lint, typecheck/production build, and the 15 existing isolated helper tests. Checked sign-up, profile/resume storage, three application statuses, notes/contact details, Matches separation, and account isolation through the local API.
- Checked sign-in, the dashboard's three applications, and the new repository's support link in a separate Edge session. The real helper and Gmail were intentionally not connected; their unavailable message is expected in this preview.
- The user accepted this preview and approved the public review-branch upload with the GitHub-private commit identity. The originals remain unchanged. Review-branch publication does not approve merging into `main`, transferring real data, helper cutover, launch, or retiring either original.

### Execution order

1. **Protect the originals.** Save the original Jobpot website/helper versions and make complete, private backups of both databases. Confirm the destination account and which tracking records it should own. Keep personal data and backups out of GitHub.
2. **Build a separate preview.** Use a separate test website and database, starting with made-up records. Isolate the test helper so it cannot change the real schedule, Gmail connection, or production uploads. No live changes or paid AI calls without approval.
3. **Bring the dashboard into Jobpot.** Replace **Applied** with **Job dashboard**: `Matches | Job dashboard | Insights | Profile`. Include the application table, search/filters, quick status editing, and a details panel with descriptions, notes, contacts, documents, stars/labels, and history. Support manual entry and imports for applications made elsewhere; no second website or login.
4. **Prepare the storage.** _(Done with step 3.)_ Extend Jobpot's existing shared database structure for all accounts, supporting the missing tracking details and manual/imported applications. Reuse job records and status history, enforce account ownership, and preserve compatibility with the original Jobpot version. Update privacy disclosures and account deletion for new stored data; Gmail credentials remain local.
5. **Rehearse the transfer.** Import the legacy dataset into the confirmed recipient account only, using a complete database export, not the tracker's limited CSV export. Preserve descriptions, links, statuses, dates, notes, contacts, stars/labels, and history. Keep missing details unknown, review duplicates without silently overwriting records, and record exactly what each import adds or changes.
6. **Connect Apply and updates.** _(Done; see the step 6 record.)_ Clicking Apply alone does not count as submitting. After the user confirms **Yes, submitted**, update the same job record with its application date/status/history so it appears in the dashboard automatically; **No** leaves it unsubmitted. Gmail and manual updates change that same application. Preserve the job description and the actual submitted resume version when known.
7. **Connect Insights.** _(Skipped for now at the user's request, Dec 3, 2026. Insights keeps working as before: rejected and no-reply applications, including imported ones; Saved jobs are left out. The What you sent records from step 6 are ready for it later.)_ Analyze imported and new applications together. Separate pre-interview outcomes, post-interview outcomes, and applications still waiting. Use stage history and available submission evidence; distinguish employer-confirmed feedback, possible explanations, and unknowns. Silence is not proof of rejection.
8. **Verify, then launch with approval.** _(Done; see the launch record.)_ Check record counts/details, duplicate handling, Apply, status updates, account isolation, and a rehearsed rollback. Before the final transfer, take fresh backups and briefly pause edits in the old tracker so late changes are not missed. Keep the old tracker/database protected and intact during the trial; retire them only after acceptance and explicit approval, retaining a recovery backup.

### Private transfer rehearsal completion record

- Verified the original backup checksums, restored counts, integrity, relationships, and privately confirmed recipient. Used those snapshots, not fresh live exports; take fresh backups before the final transfer.
- Added Saved state/filter for all accounts with the user's approval. Saved records are not relabeled Applied or included in Gmail/Insights. Preserved previous application dates/history where present, and kept missing titles/dates unknown.
- Additive migration `0008_tracker_import.sql` preserves last-contact dates and one original JSON source record per imported job in `job_imports`, enabling repeat-import checks and lossless recovery. Source copies are never sent to the AI and are deleted with the job/account.
- Rehearsed every source record, status-history entry, and contact on new private SQLite copies. All imported fields and existing rows were checked exactly, including other accounts, resumes, documents, and settings. Verified reversal and a no-op repeat import.
- Similar company/title records within the source were kept separately and flagged, never silently merged. Exact URL conflicts or changed prior imports stop the import. Data-quality warnings and all record identifiers remain in the private report, not this public spec.
- Lint, typecheck/build, existing helper tests, focused made-up-data transfer tests, local API behavior, and the Saved filter/progress/date labels in isolated Edge were checked. The public review preview contains made-up data only; private copies are not served.
- No live database reads/writes, deployments, real helper/schedule changes, new AI calls, commits, or pushes in this rehearsal phase. The new code and migration remain local for review. Private transfer files are SQLite rehearsal files, not a directly executable production D1 plan.

### Step 1 completion record

- Saved complete private SQL exports of both live databases. Restored each export to a separate private SQLite file and checked database integrity, relationships, and row counts against live.
- Preserved Jobpot's source, existing uncommitted/untracked changes, Git history, helper source and launch settings, plus the tracker's original source archive. Saved both current deployed Worker versions and downloaded code.
- Confirmed the future import recipient privately: the existing live Jobpot account connected to this computer, receiving all existing legacy tracker records. Shared features and database changes remain product-wide.
- Backups, checksums, recipient details, and recovery cautions are stored under `~/Library/Application Support/Jobpot/Integration Backups/`, outside GitHub. Do not copy their contents into this public repository.
- No applications were imported, live records changed, deployments made, secrets changed, helper connections replaced, or AI requests started.
- This verifies the database backups, not a complete application rollback rehearsal. Keep original Cloudflare resources, deployed versions, static assets, and secret stores intact; the full rollback rehearsal remains a later step.

### Step 2 completion record

- **Preview site:** `npm run dev:preview` runs at http://localhost:5174 with its own database in `.wrangler/preview/`, separate from `npm run dev` (localhost:5173) and the live site. Not deployed.
- **Made-up records:** `npm run preview:seed` creates a made-up account (shown in its output) with 5 matches and 9 applications covering every status: applied, needs-review email suggestion, assessment, interview, offer, rejected before and after an interview, and 2 with no reply after 30+ days (4 Insights-eligible). Status history includes manual and Gmail-style updates.
- **Isolated test helper:** `npm run preview:helper` runs a separate helper on port 47822 with its own folder, no Mac schedule, and no Gmail connection. Verified that each helper answers only its own site, and that test helpers use their own browser windows, so they can't reuse or close the real helper's (covered by `helper/jobpot.test.mjs`).
- **Code changes are test-only switches:** the preview's database folder and helper port are chosen only by the preview commands; normal Jobpot behavior is unchanged.
- No live data changes, deployments, secret changes, helper re-pairing, schedule changes, or AI requests. The existing localhost:5173 copy was verified unchanged.
- **Start over:** stop the preview and test helper, then `npm run preview:reset`, `npm run preview:migrate`, start `npm run dev:preview`, and `npm run preview:seed`.

### Step 3 completion record

- **Job dashboard replaces Applied** for every account (Tab 2, `#dashboard`; old `#applied` links still work). See Tab 2 above for what it does. Built in the preview only; not deployed.
- **Storage (pulled forward from step 4, all accounts):** migration `0007_tracking.sql` only adds columns and one table, so existing data and history stay attached: job origin, saved description, notes, salary, label, star, unknown-date flag, and `job_contacts`. Added and imported jobs stay out of Matches and out of "last search". New statuses Recruiter screen and Withdrawn; emails can't change Rejected or Withdrawn. Contacts are removed on account deletion, and the privacy policy lists the new data. Notes and contacts are never sent to the AI.
- **Insights and documents** handle added applications honestly: no made-up fit score, and a saved job description is used when there's no posting link. Insights still analyzes rejected and no-reply applications only; the deeper analysis is step 7.
- **Applied to:** the preview database and the localhost:5173 copy (backed up first, privately). Not applied to the live database.
- **Checked:** typecheck, lint, build, helper tests; adding, editing, contacts, dated status changes, import preview (repeats, bad dates, saved jobs), delete, and move back to Matches through the screen; another account can't read or change these records; Matches, Insights, and the 5173 copy still work; phone layout.
- **Rollback note for step 8:** the original Jobpot code still works on the updated database (the new columns have defaults), with two cosmetic gaps to check in the rollback rehearsal: Recruiter screen and Withdrawn have no label in the old Applied tab, and the hidden "added" run could show as the last search until the next real search.
- **Left for later steps:** the final live legacy-data import; saving the submitted resume version and description automatically at Apply (step 6); stage-based Insights (step 7); the live launch (step 8).

### Step 6 completion record

- **Descriptions are kept with search results:** when the daily search reads a posting (`jobpot scan` feeds or `jobpot describe`), `jobpot result add` saves that text with the job (up to 20,000 characters). Older helpers that don't send it still work.
- **"Yes, I applied" records what was sent** (`job_submissions`, migration 0009, for every account): which resume Jobpot attached (the tailored resume or the uploaded one) with a text copy, and the job description at that moment. The server copies the resume itself; the browser only says which one was attached. Later edits, rewritten tailored resumes, or a replaced upload don't change the record.
- **If no description was saved,** the website asks the helper to read the posting once in a separate signed-out window right after "Yes", and fills only empty descriptions; it never overwrites one.
- **Honest gaps:** Jobpot only knows what it attached. In the job's details (**What you sent**) the user can say "That's not what I sent", which removes the resume copy. Saved jobs marked Applied by hand, and applications added or imported, record the resume as not known. "Move back to Matches" removes the record.
- Gmail and manual status updates already change the same job record (steps 3 and 5); nothing new was needed there.
- **Privacy:** the policy lists the new copies; they're deleted with the job or account (`USER_TABLES`). No AI is used to make the record.
- **Checked:** typecheck, lint, build, helper tests (including a new test that a description read during a search is saved), and the import tests; on the 5175 practice version with made-up accounts: uploaded and tailored resumes, description from the search and from the posting, later edits, "not what I sent", move back to Matches, Saved → Applied, another account can't read or change records, and account deletion removes them. The Apply window itself wasn't opened in this check (it needs the real browser helper); its parts were tested separately.
- **Left for later:** Insights using these records (step 7); the live launch (step 8).

### Launch record (December 3, 2026)

- **Fresh private backups** of both live databases were exported read-only and verified (integrity, relationships, row counts against live). The confirmed recipient was re-checked against them.
- **Rehearsed on today's data first:** the upgrade and import were run on a private copy, and every existing row stayed the same. Then both the new code and the original live code (Nov 18) were run against that copy. Both worked; the original code only shows the imported saved jobs in Matches, which undoing the import fixes.
- **Live database upgraded** with migrations 0007–0009 (additive only). Existing jobs and accounts were unchanged.
- **Imported all 68 legacy tracker records** into the confirmed account (58 applications and 10 saved jobs, with 71 status-history entries and 3 contacts) after confirming the tracker hadn't changed since the backup. Every imported row on the live database was checked against the verified rehearsal, original dates were kept, and other data and accounts were unchanged. The 12 flagged items were imported as-is for the user to tidy in the dashboard.
- **Published** the integrated website to the same address (new Worker version `75692b57`; previous `36c38cc5`). Secrets were unchanged.
- **Helper cutover:** the helper service, the 8:50 AM daily schedule, and the agent's `jobpot` command now run from the tracking checkout. Connection and daily settings were unchanged. The original Jobpot folder is kept as a fallback; don't delete it yet.
- **Live checks:** Matches, Job dashboard, Insights, Profile, job details, and the helper connection (including Gmail) work. The old tracker's website and data are byte-for-byte unchanged.
- **Private recovery files** (backups, the exact import and its undo, the previous launch settings) are in the private `launch-…` folder under Integration Backups, outside GitHub.
- **To go back:** roll the Worker back to `36c38cc5`, run the private undo file for the import if the imported records should disappear, and restore the previous helper launch settings from the private copies. A Worker rollback alone doesn't change the database.
- **Still open:** retiring the old tracker (needs approval), step 7 Insights, and asking GitHub Support to clear cached views of the old seed records.

### Going back

- Before launch, abandoning the preview leaves both live products unchanged.
- After launch, the default rollback restores the original Jobpot experience while preserving records created during the trial. Verify website, helper, and database compatibility; a Cloudflare website rollback does not restore database contents.
- Review any import reversal separately, including later edits to those records. Restoring an old database snapshot needs explicit approval because it can remove newer applications or updates; preserve those first.
