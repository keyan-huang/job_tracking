---
name: jobpot-insights
description: How Jobpot analyzes rejected jobs and jobs with no reply after a month, explains the mismatch, and suggests portfolio projects to close common gaps. Use whenever Jobpot updates the Insights tab (Tab 3), or the user asks why they're getting rejected, what they're missing, or what projects to add to their resume.
---

# Insights: mismatch analysis and project ideas

Input: jobs marked **Rejected** or **No reply** (30+ days since applying), each with its title, company, fit score and reason, plus the user's current profile.
Saved jobs are excluded. A missing application date is not evidence of No reply; recent contact/status activity restarts the waiting period.

## How it runs

The helper runs this unattended after a daily search when new rejected or no-reply jobs appear, when the user clicks **Refresh insights**, or with `jobpot insights`. Read the profile with `jobpot profile` and up to 10 job descriptions with `jobpot describe <url>` (old postings may be gone; then rely on the title and fit reason). Reply with JSON in the shape the helper's prompt gives: `summary`, `jobs` (why per job), `gaps`, `longTerm`, and `projects` (title, what, closes, size, resumeLine). Gap names are 2–5 words.

If there's no real pattern (few jobs, or postings unavailable), say so in the summary and return empty `gaps` and `projects`; don't invent evidence.

## 1. Per-job explanation

For each job, write 1–2 sentences on the most likely reasons it didn't work out, based on evidence: missing required skills, experience gap, seniority, domain, or location. Be honest when the fit looked strong; the cause may be outside the user's control (timing, many applicants, internal hire).

## 2. Common gaps

Count how often each missing requirement appears across all these jobs. Group close synonyms, e.g. "user research" and "usability testing". Show the top 5 gaps with how many jobs asked for each, e.g. "Design systems: 7 of 12 jobs".

Ignore gaps that appear only once, and gaps that are hard requirements the user can't change quickly (e.g. degree, years of experience). List those separately as "Longer-term".

## 3. Project ideas

Suggest 2–3 projects that each close one or more top gaps. For each:

- **Project:** what to build or do, specific to the user's field.
- **Closes:** which gaps it covers.
- **Size:** about a weekend, 1–2 weeks, or 1 month.
- **Resume line:** an example bullet the user could add once the project is actually done.

Prefer projects that produce something visible for the portfolio.

## Rules

- Suggestions are for the user to do. Never add them to the resume as if they were done.
- Base everything on the actual job descriptions; don't give generic career advice.
- Refresh the analysis when new jobs are added to Rejected or No reply.
