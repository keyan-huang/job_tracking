# Jobpot

A website for job seekers that works with an AI agent (GitHub Copilot first) to run a daily job search. See the [Product map](product-map.md) for a plain-language guide to every tab and feature, [spec.md](spec.md) for the product spec, and [skills.md](skills.md) for the agent skills.

## Run it locally

Needs Node.js 20 or newer.

```sh
npm install
npm run db:migrate:local   # set up the local database (first time, and after new migrations)
npm run dev                # open http://localhost:5173
```

### Local preview (made-up data)

A second local site for trying new features safely. It has its own database and test helper, separate from `npm run dev`, the live site, your real helper, schedule, and Gmail.

```sh
npm run preview:migrate    # first time: create the preview database
npm run dev:preview        # open http://localhost:5174
npm run preview:seed       # in another terminal: made-up account, matches, and applications
npm run preview:helper     # optional: test helper on port 47822 (no schedule, no Gmail)
```

To start over, stop both, then run `npm run preview:reset` and repeat the steps above.

## Connect your computer (daily search)

Mac only for now. Needs the GitHub Copilot CLI (`copilot`, signed in) and `playwright-cli`.

1. In Jobpot, open **Profile > Connect your computer** and run the command it shows: `node helper/jobpot.mjs pair <code>`.
2. Say "jobpot!" to your AI agent in this folder, or run `node helper/jobpot.mjs settings --time 09:00` yourself. This installs a Mac schedule that starts the search 10 minutes early.
3. Run a search now with `node helper/jobpot.mjs run --minutes 2`. See all commands with `node helper/jobpot.mjs help`.

Pairing also starts a small background service (`com.jobpot.helper`) that the website uses for **Apply** and for writing tailored resumes and cover letters. Restart it with `node helper/jobpot.mjs service install`; remove it with `node helper/jobpot.mjs service remove`.

**Insights:** the Insight report runs only when you click **Generate report**, never during the daily search. The request goes through your Jobpot account (so it works in Safari); keep your Mac awake, and the helper picks it up within 30 seconds after finishing any document already in progress. A report usually takes 10–25 minutes. The screen shows whether it is waiting for your computer or generating. Requests not picked up within 10 minutes expire without starting AI work. Upload your LinkedIn PDF in Profile so the report can check it. Both the website and helper need updating together; restart the helper after updating its code.

### Two accounts on the same Mac

Both Jobpot accounts can use the same Copilot sign-in and allowance. Pair each account once from its own **Profile > Your computer** section. Pairing another account adds a workspace instead of replacing the first account's connection.

- The first account keeps its existing files in `~/.jobpot/`. Additional accounts use private `~/.jobpot/accounts/<id>/` folders. Gmail credentials and cached access, application-browser profiles and sessions, run files, locks, catch-up history, and daily schedules stay account-specific. Existing local files are never copied into another account.
- The shared helper on port 47821 verifies a short-lived, signed account permission from the website before any action, including checking Gmail status. The website first checks helper version 3 so it cannot send account actions to an older helper that does not understand account permissions. Both website and helper must be updated.
- Profile shows which account a connection belongs to and offers **Connect this account again** if the local connection is missing. Signing into another Jobpot account automatically selects that account's workspace for website actions. An account not paired on this Mac is blocked rather than using another account's data.
- For commands in chat or Terminal, run `node helper/jobpot.mjs accounts`, then add `--account <id>` to `status`, `settings`, `run`, `gmail`, and other account commands. With more than one connection, commands without an account stop and ask you to choose. Background agents and schedules inherit a fixed workspace.
- Each account needs its own schedule setup. Existing schedules are pinned to their original workspace when pairing. The shared helper checks Insights requests and missed searches separately for each account.
- Deleting or forgetting one account clears only its local workspace and schedule; the shared service and other accounts remain available. If cleanup cannot run, use `node helper/jobpot.mjs forget --account <id>` for the deleted account, not a different one.

These are separate Jobpot workspaces, not separate macOS security boundaries: someone with access to the same Mac user can still access that user's local files. Connecting the same Gmail mailbox to both accounts intentionally still means using the same mailbox.

### Y Combinator search

**Profile > Daily search > Job sites** includes an optional **Y Combinator** checkbox. It is off by default and does not change existing selections, scoring, budgets, or schedules. The website and local helper must both include this update before enabling it.

The helper reads public listings at Work at a Startup, using only the requested title and location, then reads public descriptions with `jobpot describe`. It does not connect a YC account or upload resumes or self-identification answers. Search results are not exhaustive; remote eligibility still needs review. YC does not show reliable publication dates, so dates remain unknown unless verified on a public employer posting. Unverifiable dates are not treated as fresh daily results.

### Strict AI request limits

Copilot's AI credits and reported request counts are different measurements. Its CLI currently offers no hard request-count ceiling. If you save a request limit (including 10), Jobpot blocks the search before any AI work, including its Gmail check. It reports why the search was blocked and does not retry it automatically that day. It never converts the request limit into credits or silently removes it.

Only an explicitly uncapped search (`--max-requests none` in the `settings` command, or **No limit** in **Profile > Daily search**) can run with the current CLI. That permits AI usage without a request-count ceiling. The separate credit ceilings for manually generated documents and other standalone AI features are unchanged.

For an explicitly approved one-off exception, run `node helper/jobpot.mjs run --minutes 2 --max-requests none --max-ai-credits 30`. This does not change saved preferences or the daily schedule. The 30-credit ceiling is separate from requests, is the CLI's minimum, and is not a promise of staying within a particular request count.

Queued search results are bound to the helper connection that created them. After re-pairing, results from an older, different, or unverifiable connection remain in the private local run folder instead of being automatically uploaded to the newly connected account.

The helper keeps its account workspaces under `~/.jobpot/` (private to your Mac user). Keep your Mac open around search time: a closed or sleeping Mac can't search, so Jobpot catches up the next time you use it. Remove an account's schedule with `node helper/jobpot.mjs unschedule --account <id>`, or clear that account's Gmail access, browser profile, run files, and schedule with `node helper/jobpot.mjs forget --account <id>`. Deleting your account in Profile attempts the same cleanup; if the helper is unavailable, the website explains what remains to be cleared.

## Gmail (site owner setup)

Gmail status updates need a Google OAuth client, created once by whoever runs the site:

1. In Google Cloud Console, create a project, enable the Gmail API, and set up the OAuth consent screen (External; add test users while in Testing).
2. Create an OAuth client of type **Desktop app** and download its JSON.
3. Put its values in `.dev.vars` (git-ignored) for local use: `GOOGLE_CLIENT_ID="…"` and `GOOGLE_CLIENT_SECRET="…"`. For the deployed site, use `npx wrangler secret put GOOGLE_CLIENT_ID` (and the secret).

Users then click **Connect Gmail** on the Job dashboard, or run `node helper/jobpot.mjs gmail connect`.

### Applications found in confirmation emails

Gmail checks now also look for missing applications, even when the company is not yet in the dashboard. The first
scan searches the past 90 days; later scans check new confirmations with a short overlap and skip processed messages.
Discovery follows every Gmail result page and analyzes candidates in batches of 20 using Copilot. Only explicit
confirmations with a supported company, job title, and verbatim confirmation quote are added. Unclear details are
skipped rather than invented. AI use is included in the Gmail usage report.

An application already tracked (including a later status such as Interview or Rejected) is not duplicated or reset.
Saved jobs stay Saved. An exact matching job in Matches can become an application without creating another job.
New email-discovered rows have no invented link, location, fit score, or attached resume. The email received date
is kept in history; the exact application date stays unknown until supplied. Deleting the job/account also deletes
its hashed message reference and confirmation evidence.

Both website and helper need this update, plus additive migration `0010_gmail_discovery.sql`. An updated helper
against an older website continues existing status checks and explicitly reports that discovery is unavailable.
The daily search's time limit still applies: processed confirmations are saved, and remaining discovery continues
on the next check if time runs out. This does not add continuous monitoring, follow-up reminders, or automatic sending.

## Other commands

| Command | What it does |
| --- | --- |
| `npm run build` | Typecheck and build the site |
| `npm run lint` | Check code style |
| `node --test helper/jobpot.test.mjs` | Check helper budgets and upload isolation using a fake Copilot CLI; no AI calls |
| `npm run deploy` | Build and publish to Cloudflare (needs `npx wrangler login`) |
| `npm run db:migrate:remote` | Apply database migrations to the live Cloudflare database |
| `npm run cf-typegen` | Regenerate Cloudflare types after editing `wrangler.jsonc` |

## Publishing

GitHub Actions runs lint, build, and the helper tests on every push. It never deploys or touches the live database; deploy with `npm run deploy`.

The helper service and daily schedule run from the folder they were installed from. If you move this checkout, run `node helper/jobpot.mjs service install` and `node helper/jobpot.mjs settings --time <HH:MM>` again from the new folder.

Keep personal data, local secrets, and database backups out of this public repository.
