#!/usr/bin/env node
// Local preview only (http://localhost:5174): made-up records and an isolated test helper.
// It never talks to the live site, the npm run dev database, the real helper, Gmail, or Copilot.
//   node scripts/preview.mjs seed     create the made-up account and records (preview must be running)
//   node scripts/preview.mjs helper   run the test helper on port 47822 (no schedule, no Gmail)
//   node scripts/preview.mjs reset    delete all preview data (stop the preview first)
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PDFDocument, StandardFonts } from 'pdf-lib'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SITE = 'http://localhost:5174'
const PREVIEW_DIR = path.join(ROOT, '.wrangler', 'preview')
const STATE_DIR = path.join(PREVIEW_DIR, 'state')
const HELPER_HOME = path.join(PREVIEW_DIR, 'helper')
const HELPER_ENV = { ...process.env, JOBPOT_HOME: HELPER_HOME, JOBPOT_NO_LAUNCHD: '1', JOBPOT_PORT: '47822' }
// Made-up login for the local preview only.
const ACCOUNT = { name: 'Riley Example', email: 'riley@example.com', password: 'preview-only-password' }
const DAY = 24 * 60 * 60 * 1000

const job = (slug, company, title, score, workType, location, reason) => ({
  url: `https://example.com/jobs/${slug}`, applyUrl: `https://example.com/jobs/${slug}/apply`, title, company, location,
  workType, source: 'company-pages', postedAt: '', score, reason,
})

// Applications from an earlier search. Each step is [status, days ago, 'manual' | 'gmail' | 'gmail-unsure'].
const APPLIED = [
  { ...job('northwind-ds', 'Northwind Labs', 'Product Designer, Design Systems', 84, 'remote', 'Remote (US)', 'Strong systems work; asks for Figma tokens experience.'), appliedDaysAgo: 45, steps: [] },
  { ...job('contoso-senior', 'Contoso Health', 'Senior Product Designer', 68, 'hybrid', 'Austin, TX', 'Healthcare domain is new; seniority slightly above.'), appliedDaysAgo: 38, steps: [] },
  { ...job('fabrikam-growth', 'Fabrikam', 'Product Designer, Growth', 79, 'remote', 'Remote (US)', 'Good fit; asks for A/B testing results.'), appliedDaysAgo: 28, steps: [['rejected', 20, 'manual']] },
  { ...job('tailspin-ux', 'Tailspin Travel', 'UX Designer', 73, 'onsite', 'Austin, TX', 'Travel booking flows match past work.'), appliedDaysAgo: 26, steps: [['in_review', 22, 'gmail'], ['interview', 14, 'manual'], ['rejected', 6, 'manual']] },
  { ...job('woodgrove-payments', 'Woodgrove Bank', 'Product Designer, Payments', 91, 'remote', 'Remote (US)', 'Payments and compliance flows are a close match.'), appliedDaysAgo: 20, steps: [['in_review', 17, 'gmail'], ['interview', 11, 'manual'], ['offer', 2, 'manual']] },
  { ...job('litware-enterprise', 'Litware', 'Product Designer, Enterprise', 88, 'remote', 'Remote (US)', 'Enterprise admin tools match closely.'), appliedDaysAgo: 18, steps: [['in_review', 15, 'gmail'], ['interview', 9, 'manual']] },
  { ...job('adventure-works-pd', 'Adventure Works', 'Product Designer', 76, 'hybrid', 'Austin, TX', 'Consumer app work fits; wants motion design.'), appliedDaysAgo: 12, steps: [['assessment', 5, 'manual']] },
  { ...job('proseware-pd2', 'Proseware', 'Product Designer II', 81, 'remote', 'Remote (US)', 'Mid-level role, close to current scope.'), appliedDaysAgo: 6, steps: [['interview', 2, 'gmail-unsure']] },
  { ...job('wide-world-ux', 'Wide World Importers', 'Senior UX Designer', 62, 'remote', 'Remote (US)', 'Logistics domain is new; research skills match.'), appliedDaysAgo: 3, steps: [] },
]
// Today's search, not applied yet.
const MATCHES = [
  job('alpine-pd', 'Alpine Ski House', 'Product Designer', 86, 'hybrid', 'Austin, TX', 'Booking and membership flows match past work.'),
  job('trey-ai-tools', 'Trey Research', 'Product Designer, AI Tools', 77, 'remote', 'Remote (US)', 'Data-heavy tools fit; AI product work is new.'),
  job('lucerne-visual', 'Lucerne Publishing', 'Visual Designer', 52, 'onsite', 'Austin, TX', 'Visual craft fits; less product depth asked.'),
  job('coho-uxui', 'Coho Winery', 'UX/UI Designer', 58, 'remote', 'Remote (US)', 'Small team; e-commerce experience preferred.'),
  job('margies-lead', "Margie's Travel", 'Lead Product Designer', 47, 'remote', 'Remote (US)', 'Lead role asks for 8+ years and team management.'),
]
const RESUME_TEXT = [
  'Riley Example', 'Product Designer - Austin, TX - riley@example.com - example.com/riley', '',
  'Experience', 'Product Designer, Example Travel Co. (2021-present)',
  '- Redesigned the booking flow used by 2 million travelers a year.', '- Built and maintained a design system shared by four product teams.',
  'Associate Product Designer, Example Bank (2019-2021)', '- Designed payment and onboarding flows for a mobile banking app.', '',
  'Skills', 'User research, prototyping, Figma, design systems, usability testing',
]

const fail = (message) => {
  console.error(message)
  process.exit(1)
}

async function api(route, { method = 'GET', json, form, cookie, bearer } = {}) {
  let response
  try {
    response = await fetch(`${SITE}/api${route}`, {
      method,
      headers: {
        Origin: SITE,
        ...(json ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      },
      body: json ? JSON.stringify(json) : form,
    })
  } catch {
    fail(`The preview isn't running at ${SITE}. Start it with: npm run dev:preview`)
  }
  const data = await response.json().catch(() => ({}))
  const session = response.headers.getSetCookie().find((c) => c.startsWith('jobpot_session='))?.split(';')[0]
  return { status: response.status, data, session }
}

async function must(route, options) {
  const out = await api(route, options)
  if (out.status >= 300) fail(`Preview request ${options?.method ?? 'GET'} ${route} failed (${out.status}): ${out.data.error ?? ''}`)
  return out
}

function helper(args) {
  const result = spawnSync(process.execPath, [path.join(ROOT, 'helper', 'jobpot.mjs'), ...args], {
    cwd: ROOT, env: HELPER_ENV, encoding: 'utf8',
  })
  if (result.status !== 0) fail(`Test helper "${args[0]}" failed: ${result.stderr || result.stdout}`)
  return result.stdout
}

async function resumePdf() {
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([612, 792])
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  RESUME_TEXT.forEach((line, i) => page.drawText(line, { x: 56, y: 730 - i * 18, size: 11, font }))
  return pdf.save()
}

const sqlId = (id) => {
  if (!/^[0-9a-f-]{36}$/.test(id ?? '')) fail('Unexpected id from the preview.')
  return `'${id}'`
}

async function seed() {
  if (!fs.existsSync(STATE_DIR)) fail('Set up the preview database first: npm run preview:migrate')
  const login = await api('/auth/login', { method: 'POST', json: { email: ACCOUNT.email, password: ACCOUNT.password } })
  if (login.status === 200) {
    console.log(`Already seeded. Log in at ${SITE} as ${ACCOUNT.email} / ${ACCOUNT.password}`)
    return
  }
  const { session: cookie } = await must('/auth/signup', { method: 'POST', json: ACCOUNT })
  await must('/profile', {
    method: 'PUT', cookie,
    json: { targetTitles: ['Product Designer', 'UX Designer'], targetLocations: ['Austin, TX'], workTypes: ['remote', 'hybrid'], portfolioUrl: 'https://example.com/riley' },
  })
  const form = new FormData()
  form.append('file', new Blob([await resumePdf()], { type: 'application/pdf' }), 'riley-example-resume.pdf')
  form.append('text', RESUME_TEXT.join('\n'))
  await must('/resume', { method: 'POST', cookie, form })

  // Pair the isolated test helper, then upload two made-up searches through it, like a real run would.
  const { data: code } = await must('/helper/pairing-code', { method: 'POST', cookie })
  helper(['pair', code.code, '--server', SITE])
  helper(['settings', '--time', '09:00', '--max-minutes', '10', '--max-jobs', '20', '--sites', 'linkedin,company-pages'])
  const strip = ({ appliedDaysAgo: _a, steps: _s, ...rest }) => rest
  for (const [name, list] of [['earlier', APPLIED.map(strip)], ['today', MATCHES]]) {
    const file = path.join(HELPER_HOME, `preview-${name}.json`)
    fs.writeFileSync(file, JSON.stringify(list))
    helper(['submit', file])
    fs.rmSync(file, { force: true })
  }
  const { token } = JSON.parse(fs.readFileSync(path.join(HELPER_HOME, 'config.json'), 'utf8'))
  const { data: { jobs } } = await must('/jobs', { cookie })
  const byUrl = new Map(jobs.map((j) => [j.url, j]))
  const earlierRun = byUrl.get(APPLIED[0].url)?.runId

  // Apply and move statuses through the same routes the website and the helper's Gmail check use.
  const now = Date.now()
  const sql = []
  for (const a of APPLIED) {
    const id = byUrl.get(a.url)?.id
    if (!id) fail(`Missing job ${a.title}.`)
    await must(`/jobs/${id}/applied`, { method: 'POST', cookie })
    for (const [status, daysAgo, source] of a.steps) {
      const at = now - daysAgo * DAY
      if (source === 'manual') {
        await must(`/jobs/${id}/status`, { method: 'PUT', cookie, json: { status } })
      } else {
        const unsure = source === 'gmail-unsure'
        await must('/helper/gmail/statuses', {
          method: 'POST', bearer: token,
          json: { updates: [{
            jobId: id, status, emailDate: at, confidence: unsure ? 'low' : 'high',
            subject: unsure ? `Next steps with ${a.company}` : `Your application to ${a.company}`,
            quote: unsure ? 'We would love to find a time to chat about the role.' : 'Your application is now being reviewed by our team.',
          }] },
        })
      }
      sql.push(`UPDATE job_events SET created_at = ${at}${source === 'manual' ? '' : `, email_date = ${at}`} WHERE job_id = ${sqlId(id)} AND status = '${status}'`)
    }
    const confirmed = a.steps.filter(([, , source]) => source !== 'gmail-unsure')
    const statusAt = confirmed.length ? now - confirmed.at(-1)[1] * DAY : 'NULL'
    sql.push(`UPDATE jobs SET applied_at = ${now - a.appliedDaysAgo * DAY}, status_at = ${statusAt}, found_at = ${now - 50 * DAY} WHERE id = ${sqlId(id)}`)
  }
  // Dates can't be set through the app, so backdate them directly in the preview database only.
  sql.push(`UPDATE runs SET started_at = ${now - 50 * DAY - 600_000}, finished_at = ${now - 50 * DAY} WHERE id = ${sqlId(earlierRun)}`)
  const sqlFile = path.join(HELPER_HOME, 'preview-dates.sql')
  fs.writeFileSync(sqlFile, `${sql.join(';\n')};\n`)
  const result = spawnSync(process.execPath, [
    path.join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js'),
    'd1', 'execute', 'jobpot', '--local', '--persist-to', STATE_DIR, '--file', sqlFile, '--yes',
  ], { cwd: ROOT, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, encoding: 'utf8' })
  fs.rmSync(sqlFile, { force: true })
  if (result.status !== 0) fail(`Couldn't set preview dates: ${result.stderr || result.stdout}`)

  const { data: applied } = await must('/applied', { cookie })
  console.log(`Preview ready at ${SITE}: ${MATCHES.length} matches and ${applied.jobs.length} applications, all made up.`)
  console.log(`Log in as ${ACCOUNT.email} / ${ACCOUNT.password}`)
}

function startHelper() {
  if (!fs.existsSync(path.join(HELPER_HOME, 'config.json'))) fail('Seed the preview first: npm run preview:seed')
  const child = spawn(process.execPath, [path.join(ROOT, 'helper', 'jobpot.mjs'), 'serve'], { cwd: ROOT, env: HELPER_ENV, stdio: 'inherit' })
  child.on('exit', (code) => process.exit(code ?? 0))
}

async function reset() {
  const running = await fetch(`${SITE}/api/me`).then(() => true, () => false)
  if (running) fail('Stop the preview (npm run dev:preview) and the test helper first, then run reset again.')
  fs.rmSync(PREVIEW_DIR, { recursive: true, force: true })
  console.log('Preview data deleted. Set it up again with: npm run preview:migrate')
}

const command = process.argv[2]
if (command === 'seed') await seed()
else if (command === 'helper') startHelper()
else if (command === 'reset') await reset()
else fail('Use: node scripts/preview.mjs seed | helper | reset')
