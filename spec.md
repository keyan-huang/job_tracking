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
- **Discover missing applications:** Gmail checks also search application-confirmation emails from the past 90 days on the first scan, then new confirmations with a short overlap. Discovery reads all matching result pages and extracts company/title only when the email explicitly confirms an application and the details are present. It adds missing applications as Applied, reuses an exact matching unapplied search result, and skips existing applications and Saved jobs without changing them. Confirmation date, subject, and a short quote are kept as evidence; the exact application date remains unknown unless the user supplies it. Do not invent a job link, location, score, or attached resume. A private hashed message reference and company/title matching prevent duplicate additions. The Gmail card reports additions and unclear confirmations skipped; the table refreshes after a user-triggered check using its existing refresh behavior. No follow-up automation is added.
- Each job has a **Draft message** button for cold messages, which are drafts only and sent by the user:
  - **Gmail:** saved to the user's Gmail Drafts folder.
  - **LinkedIn:** shown with a Copy button.

### Tab 3 — Insights
- One whole-picture **Insight report** across all applications (Saved and Withdrawn excluded) that explains why applications are rejected or get no reply after 30 days, by comparing them with the ones that moved forward (reached a recruiter screen or later). It is not a note per job.
- Generated only when the user clicks **Generate report**, never during the daily search. The request is saved to the account; the paired helper checks every 30 seconds, claims it once, and runs it (up to 25 minutes). Show **Waiting for computer** separately from **Generating**. Unclaimed requests expire after 10 minutes; a claimed report that hasn't finished after 40 minutes shows as failed. The last report stays visible, with a note when applications have new outcomes since it was made.
- Story layout, same sections for every user: verdict and summary; where applications stop; why they stop (hard skills, seniority, field, soft skills, unclear); move-forward rate by years asked; what moved-forward applications had in common; skills asked for and where the résumé, LinkedIn, and portfolio show them; **Your profile, side by side**; **How you compare** (projects and skills that people in these roles show and the user doesn't, from public pages only, counts without names); **Market notes** (Levels.fyi pay and labeled community quotes); **Fix first** (ranked, including LinkedIn keywords and a suggested headline); **Not enough data yet**; and the applications, collapsed.
- Charts are computed on the page from the server's groups and the per-job facts the AI extracted, not from numbers the AI wrote. Groups and chart bands under 5 applications show "Not enough data yet"; soft skills need 5 interviews or employer feedback. With fewer than 5 outcomes overall, only the profile side by side and LinkedIn keywords are shown.
- Instructions for the AI: `.github/skills/jobpot-insights`. Deferred: per-application analysis (gap type, evidence, and confidence for each job).

### Tab 4 — Profile
- Shows my personal info. The LLM generates it and keeps it updated as more info gets saved.
- Daily AI-usage report: AI requests per day for the last 30 days, split by feature (Copilot reports requests, not tokens).
- **LinkedIn profile:** upload LinkedIn's **Save to PDF** export; only its text is kept, for the Insight report. Replace or remove it any time.
- Self-identification (optional), privacy policy link, and Delete account.
- The user can edit their info.

## 3. Website details

- **Frontend:** React.
- **Backend:** Cloudflare, free tier.
- **Storage:** Cloudflare D1 (database) only. No R2, so no payment card is needed.
  - Accounts, jobs, statuses, and usage.
  - Uploaded resume file (PDF or Word, max 1.9 MB to stay under D1's 2 MB row limit).
  - Text of the uploaded LinkedIn PDF (no file).
  - Tailored resumes and cover letters are saved as text and turned into PDFs on download.
- **Helper connection:**
  - The helper links to the user's account once with a pairing code (Profile > Connect your computer), then uploads daily search results.
  - The website talks directly to the helper on the same computer to open Apply (step 4). Chrome asks the user for permission once.
  - Multiple Jobpot accounts on one macOS login may share a Copilot sign-in and its allowance, but never a local Jobpot workspace. Pairing another account adds a connection instead of overwriting one. The existing first account keeps its local files; additional accounts get clean private folders under `~/.jobpot/accounts/<id>/`.
  - Every local action, including status reads, requires a short-lived signed permission issued only for the signed-in account's helper connections. The website verifies helper version 3 before sending actions; mismatched, unpaired, or older connections are blocked. A stale browser tab whose account changed in another tab must refresh before acting.
  - Gmail credentials/cache, application-browser sessions and logins, run files and locks, catch-up history, and launchd schedules are account-scoped. The shared helper polls Insights and catch-up work for each account; background agents inherit their originating workspace. CLI commands require `--account <id>` when more than one account is connected; `jobpot accounts` lists the choices.
  - Profile identifies the account the connection is for and allows reconnecting it without deleting other accounts. Forgetting/deleting an account clears only its workspace and schedule, preserving other accounts and the shared service.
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
   - Apply opens the job in that account's Jobpot browser window (separate Edge/Chrome profile in its private workspace's `browser-profile` folder). Autofill is plain code, not AI: free and instant. It only runs on known application sites and the job's own site.
   - Autofill uses the resume header (name, email, phone, city, links) and saved answers, attaches the tailored resume PDF if ready (otherwise the uploaded resume), outlines empty fields, and focuses the first required one.
   - Answers the user types are saved when they answer "Applied?" (Yes or No). Passwords, SSNs, bank/card details, and answers over 300 characters are never saved. Profile > Saved answers lists them, with Delete.
   - "Yes" moves the job to the Applied tab (basic list with "Move back to Matches"); "No" returns to the job.
   - Tailored resume and cover letter: Copilot writes them on the user's computer (about 1 AI request and 1–3 minutes each); the browser turns the text into a PDF on download.
5. **Applied jobs (Tab 2):** dashboard, Gmail connection and status updates, Draft message button. Needs a Google Cloud project. _Status: built and tested locally._
   - Gmail uses "Sign in with Google" (read + create drafts). The Jobpot owner's Google Cloud OAuth client (Desktop app) is stored as server secrets (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`; locally in git-ignored `.dev.vars`) and handed only to paired helpers, so users just click Connect Gmail.
   - The helper reads Gmail on the user's computer; the token stays in that account's private workspace's `gmail.json`. Status, email date, subject, and one short quote are uploaded. For new application confirmations, it also uploads the company, role, and a private hashed message reference; never the full email.
   - Status rules run first; only unclear emails go to Copilot (one batch). Statuses only move forward (Rejected can follow any); unsure updates wait for the user to confirm. No reply = Applied or In review for 30+ days.
   - Checked during each daily search and with **Check Gmail now**. Users can also set a status by hand.
   - **Draft message** writes a LinkedIn note (Copy) and an email saved to Gmail Drafts with no recipient.
6. **Insights (Tab 3):** the whole-picture Insight report (see Tab 3). _Status: live since December 4, 2026 (migration 0011 applied); tested with made-up data._
   - Copilot reads every application, the résumé, the LinkedIn PDF text, the portfolio, and public pages on the user's computer, and returns per-job facts plus the report sections. The helper keeps only the expected fields and enforces the small-data and soft-skill rules in code.
   - Runs only with **Generate report**; the daily search no longer refreshes Insights.
7. **Usage and privacy:** Tab 4 token report, sensitive-info consent, delete account, privacy policy page. _Status: built and tested locally._
   - Every AI use (search, resume, cover letter, message, insights, Gmail sorting) is logged with its date. Profile > AI usage shows today, the last 30 days as a bar chart, and totals by feature. Past usage was copied in from earlier runs.
   - Profile > Self-identification: gender, race or ethnicity, veteran, disability, work authorization, and sponsorship, each optional with "Prefer not to say". Autofill picks the matching option on application forms.
   - AI consent (a checkbox in the same section, off by default) lets the daily search use work authorization and sponsorship to rank lower the jobs the user can't take. Earlier consent from setup was reset because its meaning changed.
   - Delete account asks for the password, obtains a short-lived cleanup permission, deletes every row for the account, then asks the helper to clear that account's local workspace (Gmail access, browser profile, run files, schedule). The helper confirms that account's connection was revoked before clearing anything. Other accounts and the shared helper remain. `jobpot forget --account <id>` does the same local cleanup by hand.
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
6. Deferred: per-application analysis in Insights (gap type, evidence, and confidence for each job, shown collapsed under the report). Not part of the first version of the Insight report.
   
## 8. Random ideas (don't explore now)
1. Filter "Like" jobs and generate a separate scale you can switch bwt "most resume matching" or "most liked jobs"
2. Have a AI-generated 3 secs "a day at work" short vid at this company from sources like Blind, Reddit, and Stack Overflow Jobs. and more short vids showing how the company is diff from others, potential making money from these videos through ads or sponsorships.
3. You can get paid 30% more if you apply for this job
4. Search not just jobs, non profits and volunteering to find opportunities that match your skills and interests.
5. Search forums and salary sites such as Levels.fyi, Blind, and Glassdoor for salary ranges and required years of experience for each role.


## 9. Tracking dashboard integration

_Launched December 3, 2026._ The separate job-tracking dashboard was merged into Jobpot: one website, one login, and Jobpot's existing Cloudflare D1 database. Code lives in this repository (`keyan-huang/job_tracking`); the original `ilovehky/Jobpot` repository is archived.

- **For everyone:** the Job dashboard, Saved status, and the tracking fields are product-wide. Every account sees and manages only its own records.
- **One-time import:** the old tracker's records were imported into the owner's account only. Each imported job keeps its original source record in `job_imports` (never sent to the AI; deleted with the job or account). The old tracker is no longer used; retiring it needs approval.
- **Stage-based Insights (built in the Insight report):** imported and new applications are analyzed together, grouped as moved forward, stopped, or waiting by the furthest stage reached, using the **What you sent** records and employer feedback; findings are labeled Confirmed, Likely, or Unknown. Silence is not proof of rejection.
- **Going back:** recovery backups, the import's undo file, and the previous Worker version are kept privately outside GitHub. A Worker rollback alone doesn't change the database.