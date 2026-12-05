---
name: jobpot-gmail-status
description: How Jobpot reads the user's Gmail to update the status of jobs they applied to. Use whenever Jobpot checks email for application updates, refreshes the Job dashboard (Tab 2), or the user asks whether a company has replied.
---

# Gmail status updates

Gmail access is read-only plus creating drafts. Never send, delete, archive, or label emails.

## How it runs

The helper does this (`helper/gmail.mjs`), during each daily search and when the user clicks **Check Gmail now** on the Job dashboard (`jobpot gmail check` in a terminal):

1. Signs in with Google once (`jobpot gmail connect`); the refresh token stays in the account's private local workspace's `gmail.json`.
2. Discovers application confirmations, including companies not yet tracked. The first scan covers the past 90 days;
   later checks overlap briefly and skip processed messages. Follow all Gmail result pages. Copilot analyzes batches
   of at most 20 candidates to identify a company and role supported by the actual message.
3. Adds only high-confidence, explicit acknowledgments that an application was submitted or received. Company,
   title, and a short verbatim confirmation quote must appear in the email. Never infer the employer from its
   email domain or confuse the hiring platform with the employer. Ignore job alerts, invitations to apply,
   marketing, referrals, interviews, and rejections as discovery candidates.
4. Existing applications are not duplicated or reset. Saved jobs remain Saved. An exact matching unapplied search
   result can become an application. Record the confirmation date as evidence, not as a claimed exact application
   date; never invent links, locations, scores, or an attached resume. A private hashed message reference prevents
   repeated additions across helpers. The daily search time budget still applies; remaining discovery can continue
   on the next check without reprocessing completed batches.
5. For each tracked application's company, searches Gmail for emails since the application date, skipping messages
   already read. Classifies each email with the rules below; only unclear status messages go to Copilot, in a batch.
6. Uploads application details for discoveries, the private message reference, status, email date, subject, and one
   short quote. Full email content is never stored on the website. Confirmation excerpts and unclear status excerpts
   can be sent to Copilot. Every AI batch is logged as Gmail usage, including when its answer cannot be read.

## Find relevant emails

For existing application updates, look at emails received since the oldest applied job's date. For discovery, use
the confirmation-only search and 90-day first-scan window above, without restricting it to known companies. Search for:

- Emails from hiring systems, e.g. `greenhouse.io`, `lever.co`, `ashbyhq.com`, `myworkday.com`, `myworkdayjobs.com`, `smartrecruiters.com`, `icims.com`, `jobvite.com`.
- Emails mentioning an applied company's name together with words like application, interview, candidacy, or position.

Read only confirmation candidates or emails relevant to tracked applications. Ignore everything else in the inbox.
Saved jobs are excluded, even when an imported saved record retains an older application date. Never change Saved from an email.

## Match email to job

Match on company name first, then job title. If one company has several applied jobs and the email doesn't say which, mark all of them as "Needs review" rather than guessing.

## Statuses

| Status | Typical email signals |
| --- | --- |
| Applied | "We received your application", "Thank you for applying" |
| In review | "Your application is under review", "next steps soon" |
| Assessment | Take-home task, coding test, or questionnaire link |
| Interview | Scheduling link, interview invite, "speak with you" |
| Offer | "Pleased to offer", offer letter |
| Rejected | "Not moving forward", "decided to pursue other candidates", "position has been filled" |
| No reply | No new email 30+ days after applying (set by Jobpot, not an email) |

The Job dashboard also has **Recruiter screen** (between In review and Assessment) and **Withdrawn** (the user pulled out). Users set these by hand; emails don't set them, so the rules and the AI keep using the statuses above.

A status only moves forward. Rejected can follow any status except Withdrawn; emails never change a Rejected or Withdrawn application. If an email is unclear, keep the current status and flag it as "Needs review".

## Output per update (when asked to classify)

Job, new status, email date, the sentence that shows the status (one line), and confidence (high / low). Low-confidence updates are shown to the user to confirm.

## Rules

- Don't store full email content; keep only the status, date, and the one-line quote.
- Discovery also keeps the supported company/title and hashed message reference, never the full email.
- This feature does not discover follow-up dates, schedule follow-ups, read sent messages, or send email.
- Statuses and employer quotes feed the Insight report on Tab 3 (see `jobpot-insights`).
