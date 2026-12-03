# Jobpot

A website for job seekers that works with an AI agent (GitHub Copilot first) to run a daily job search. See [spec.md](spec.md) for the product spec and [skills.md](skills.md) for the agent skills.

The complete integrated app now lives in [job_tracking](https://github.com/keyan-huang/job_tracking): Matches, Job dashboard, Insights, Profile, the API, local helper, and agent skills. It uses Jobpot's React/Vite/Worker foundation, not the old standalone tracker's build or shared password. Both original main histories are retained by the integration merge.

The repository move is on `main`. Publishing code does not import applications, move a Cloudflare database, or publish a website.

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

### Repository-move review

During the move, the tracking checkout's review site uses http://127.0.0.1:5175 so it does not replace either original localhost preview. Its database is this checkout's own `.wrangler/preview/state`; its helper port is 47823, with no helper running or real Gmail connection.

To restart that review site from this checkout:

```sh
JOBPOT_STATE_DIR=.wrangler/preview/state VITE_HELPER_PORT=47823 npm run dev -- --host 127.0.0.1 --port 5175 --strictPort
```

The review database contains a made-up account (`riley@example.com` / `preview-only-password`), applications, and Saved examples. Do not run `preview:seed` against this alternate port: that command targets the standard localhost:5174 preview.

### Private tracker-transfer rehearsal

Saved jobs have their own status/filter and are not counted as submitted applications or sent to Gmail sorting or Insights. An existing application date/history is retained if a saved source record already has one. Last-contact dates are preserved; unknown application dates do not become "No reply" automatically.

The full-transfer tool needs the `sqlite3` command and verified, checkpointed SQLite backups, not CSV or raw SQL exports. It only creates private local copies; it cannot connect to a live D1 database. All inputs and outputs must be outside Git repositories, and the output folder must be new.

```sh
node scripts/import-tracker.mjs \
  --tracker "/path/to/private-backups/tracker.sqlite" \
  --jobpot "/path/to/private-backups/jobpot.sqlite" \
  --recipient-file "/path/to/private-backups/recipient.json" \
  --output "/path/to/private-backups/new-rehearsal" \
  --apply
```

The private receipt supplies the previously confirmed destination as `account.id`. Without `--apply`, the tool only prepares the plan. With it, it imports into a new `combined.sqlite`, verifies every imported field and all existing rows (including resume bytes and other accounts), and checks reversal in another local copy. Repeating an unchanged import adds nothing. Exact URL collisions, changed imports, unsupported fields, or email events stop the transfer; similar roles within the source are retained separately and flagged for review.

The output includes the combined database, original source records, a private report, and private SQLite import/reversal SQL. It contains account data and credentials: keep it private and do not serve it as a public preview. The SQL files are for the local rehearsal, not direct production D1 execution. Before a live transfer, take fresh backups, review warnings/duplicates, pause edits in the old tracker, and separately approve the final D1 import and deployment. The original databases and real helper remain unchanged by a rehearsal.

## Connect your computer (daily search)

Mac only for now. Needs the GitHub Copilot CLI (`copilot`, signed in) and `playwright-cli`.

1. In Jobpot, open **Profile > Connect your computer** and run the command it shows: `node helper/jobpot.mjs pair <code>`.
2. Say "jobpot!" to your AI agent in this folder, or run `node helper/jobpot.mjs settings --time 09:00` yourself. This installs a Mac schedule that starts the search 10 minutes early.
3. Run a search now with `node helper/jobpot.mjs run --minutes 2`. See all commands with `node helper/jobpot.mjs help`.

Pairing also starts a small background service (`com.jobpot.helper`) that the website uses for **Apply** and for writing tailored resumes and cover letters. Restart it with `node helper/jobpot.mjs service install`; remove it with `node helper/jobpot.mjs service remove`.

### Y Combinator search

**Profile > Daily search > Job sites** includes an optional **Y Combinator** checkbox. It is off by default and does not change existing selections, scoring, budgets, or schedules. The website and local helper must both include this update before enabling it.

The helper reads public listings at Work at a Startup, using only the requested title and location, then reads public descriptions with `jobpot describe`. It does not connect a YC account or upload resumes or self-identification answers. Search results are not exhaustive; remote eligibility still needs review. YC does not show reliable publication dates, so dates remain unknown unless verified on a public employer posting. Unverifiable dates are not treated as fresh daily results.

### Strict AI request limits

Copilot's AI credits and reported request counts are different measurements. Its CLI currently offers no hard request-count ceiling. If you save a request limit (including 10), Jobpot blocks the search before any AI work, including its Gmail check and Insights refresh. It reports why the search was blocked and does not retry it automatically that day. It never converts the request limit into credits or silently removes it.

Only an explicitly uncapped search (`--max-requests none` in the `settings` command, or **No limit** in **Profile > Daily search**) can run with the current CLI. That permits AI usage without a request-count ceiling. The separate credit ceilings for manually generated documents and other standalone AI features are unchanged.

For an explicitly approved one-off exception, run `node helper/jobpot.mjs run --minutes 2 --max-requests none --max-ai-credits 30`. This does not change saved preferences or the daily schedule. The 30-credit ceiling is separate from requests, is the CLI's minimum, and is not a promise of staying within a particular request count.

Queued search results are bound to the helper connection that created them. After re-pairing, results from an older, different, or unverifiable connection remain in the private local run folder instead of being automatically uploaded to the newly connected account.

The helper keeps its connection, run files, and the Jobpot browser profile (where you sign in to job sites) in `~/.jobpot/` (private to your user). Keep your Mac open around search time: a closed or sleeping Mac can't search, so Jobpot catches up the next time you use it. Remove the schedule with `node helper/jobpot.mjs unschedule`, or remove everything Jobpot keeps on this computer (Gmail access, browser profile, run files, schedules) with `node helper/jobpot.mjs forget`. Deleting your account in Profile does this for you.

## Gmail (site owner setup)

Gmail status updates need a Google OAuth client, created once by whoever runs the site:

1. In Google Cloud Console, create a project, enable the Gmail API, and set up the OAuth consent screen (External; add test users while in Testing).
2. Create an OAuth client of type **Desktop app** and download its JSON.
3. Put its values in `.dev.vars` (git-ignored) for local use: `GOOGLE_CLIENT_ID="…"` and `GOOGLE_CLIENT_SECRET="…"`. For the deployed site, use `npx wrangler secret put GOOGLE_CLIENT_ID` (and the secret).

Users then click **Connect Gmail** on the Job dashboard, or run `node helper/jobpot.mjs gmail connect`.

## Other commands

| Command | What it does |
| --- | --- |
| `npm run build` | Typecheck and build the site |
| `npm run lint` | Check code style |
| `node --test helper/jobpot.test.mjs` | Check helper budgets and upload isolation using a fake Copilot CLI; no AI calls |
| `node --test scripts/import-tracker.test.mjs` | Check transfer fidelity, repeat imports, collisions, and unsupported records using made-up SQLite data |
| `npm run deploy` | Build and publish to Cloudflare (needs `npx wrangler login`) |
| `npm run db:migrate:remote` | Apply database migrations to the live Cloudflare database |
| `npm run cf-typegen` | Regenerate Cloudflare types after editing `wrangler.jsonc` |

## Publishing and retiring the original repository

The published `main` workflow runs checks only. Pushes and pull requests run lint, build, the isolated helper tests, and made-up-data transfer tests; they do not deploy, migrate live databases, or use Cloudflare credentials. Publishing and production deployment require approval.

Keep the existing Jobpot Worker and D1 database for the first release. Before running any remote migration or deploy command, confirm the Cloudflare account, Worker, database, and credentials; the old tracker's database and shared-password setup are not the integrated app's destination.

Keep personal data, local secrets, and database/recovery backups outside GitHub. Test on a separate local database with made-up records before importing anything real.

The helper service and daily schedule remember the local source folder they were installed from. At the approved cutover, reinstall them from this checkout, verify the website connection and daily settings, and check setup/support links before archiving the original repository. Do not remove the old local source folder before that check. No running helper or schedule is changed simply by copying the code.
