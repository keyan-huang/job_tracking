---
name: jobpot-job-sites
description: Which job sites Jobpot searches and how to search each one while signed out. Use whenever Jobpot searches for jobs, builds job search URLs, collects job listings, or the user asks which job sites are supported or wants to add or remove one.
---

# Job sites

Search while signed out. The user picks which sites are on (setting keys in brackets below); the defaults are LinkedIn and Indeed.

During an unattended run, use the helper's search commands. They return short lists and skip jobs the user has already seen:

1. `jobpot scan greenhouse:a,b ashby:c lever:d`: many company feeds at once (see [references/companies.md](references/companies.md) for a ready-made list). Fastest and most reliable; do this first.
2. `jobpot search <linkedin|builtin|indeed|ycombinator> "<title>" "<City, ST>"`: search an enabled site. One call per title + location pair. Y Combinator does not expose publication dates in its public search; verify dates on a public employer posting before using those jobs in a daily run.
3. `jobpot describe <url>`: the full description for one job, needed before scoring. Feed jobs are instant; site jobs open a page, so describe the most promising titles first.
4. `jobpot browse <command>` only when the commands above can't get what you need.

## Search inputs

Target job titles and locations come from the user's profile. Run one search per title + location pair, newest first, and limit to jobs posted in the last 24 hours on daily runs.

## Job boards (browser, signed out)

| Site | Search URL | Useful parameters |
| --- | --- | --- |
| LinkedIn [`linkedin`] | `https://www.linkedin.com/jobs/search/?keywords={title}&location={location}` | `f_TPR=r86400` past 24 h · `f_WT=1` on-site, `2` remote, `3` hybrid |
| Indeed [`indeed`] | `https://www.indeed.com/jobs?q={title}&l={location}` | `fromage=1` past day · `sort=date` |
| Built In [`builtin`] | `https://builtin.com/jobs/hybrid/remote/office/design-ux?search={title}&city={city}&state={state}&country=USA&daysSinceUpdated=1` | Read job cards from `[data-id=job-card]`; open each job page for the description |
| Wellfound [`wellfound`] | `https://wellfound.com/role/l/{title-slug}/{city-slug}` | Listings often hide the company name; skip jobs without one |
| Y Combinator [`ycombinator`] | `https://www.workatastartup.com/jobs` | The helper submits the public role/location search form; no account or resume upload |

Known behavior (Nov 2026): Indeed blocks signed-out automated browsers (`jobpot search indeed` reports it; skip Indeed for that run). LinkedIn refuses rapid repeated requests, so describe LinkedIn jobs one at a time. Wellfound often hides company names; skip jobs without one.

### Y Combinator

- Off by default. Search it only when `ycombinator` appears in the account's enabled sites. The helper also rejects it when disabled in an unattended run.
- Use `jobpot search ycombinator "<title>" "<location>"`, then `jobpot describe <url>` for full public descriptions. The public search is a limited candidate list, not exhaustive coverage of every YC company.
- The reader narrows matching titles and locations but can return remote alternatives. Check remote-country eligibility and the user's work-type preferences before saving a job.
- Public YC search does not show reliable posting dates. Leave `postedAt` unknown rather than substituting company activity or today's date. For daily runs, verify the date on a public employer posting; skip jobs whose last-24-hours freshness cannot be established.
- Keep the stable public job link as the apply URL. The user may sign in to YC when applying; Jobpot never signs in, uploads a resume, or submits applications during search.
- Blocked, sign-in-only, and unreadable pages are errors, not an empty successful search. Skip the source for that run instead of bypassing access controls.

## Company career pages [`company-pages`] (public data feeds)

Many companies post jobs through hiring systems that publish public, read-only job feeds. These are officially allowed and more reliable than browsing. Choose relevant sector-based batches from [references/companies.md](references/companies.md), rather than treating its first sector as the whole company search. Add employers known for the user's field and location only after confirming a public feed.

| System | Feed URL |
| --- | --- |
| Greenhouse | `https://boards-api.greenhouse.io/v1/boards/{company}/jobs?content=true` |
| Lever | `https://api.lever.co/v0/postings/{company}?mode=json` |
| Ashby | `https://api.ashbyhq.com/posting-api/job-board/{company}` |

## What to collect per job

Title, company, location, work type, posted date, job URL, apply URL, and the full job description (needed for scoring).

## Rules

- LinkedIn and Indeed don't allow automated browsing. Keep volume low: pause a few seconds between pages, stop after the daily max, and never sign in while searching.
- If a site shows a CAPTCHA or blocks access, stop searching that site for this run and report it. Never try to bypass it.
- Remove duplicates (same company + title + location) across sites, keeping the one with the direct company apply link.
- Drop jobs outside the user's target locations unless they are remote in the user's country.
- Skip jobs already shown before or already applied to.
