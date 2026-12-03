import { Hono, type Context } from 'hono'
import { readJson, requireUser, type AppEnv } from './session'
import { readDay, readStatus, STATUSES, type Status } from './status'
import { readSubmission } from './submissions'
import { ValidationError } from './validate'

// Job dashboard: details, notes, contacts, and applications added by hand or imported from a file.
// Every query is scoped to the signed-in account.

export const CONTACT_PURPOSES = ['referral', 'recruiter', 'hiring_manager', 'coffee_chat', 'other'] as const
const MAX_DESCRIPTION = 50_000
const MAX_NOTES = 20_000
const MAX_CONTACTS = 30
const MAX_IMPORT_ROWS = 500
// D1 allows 100 bound parameters per statement; each added job uses 18.
const ROWS_PER_INSERT = 5

const isWebLink = (url: string) => /^https?:\/\//i.test(url)

function text(value: unknown, label: string, max: number, required = false): string {
  const t = typeof value === 'string' ? value.trim() : ''
  if (required && !t) throw new ValidationError(`Enter the ${label}.`)
  if (t.length > max) throw new ValidationError(`Keep the ${label} under ${max.toLocaleString('en-US')} characters.`)
  return t
}

function link(value: unknown): string {
  const t = typeof value === 'string' ? value.trim() : ''
  if (!t) return ''
  try {
    const url = new URL(t)
    if ((url.protocol === 'https:' || url.protocol === 'http:') && t.length <= 1000) return url.toString()
  } catch {
    // Falls through to the error below.
  }
  throw new ValidationError('Enter the job link as a full address starting with https://')
}

type Draft = {
  company: string
  title: string
  location: string
  url: string
  status: Status
  appliedAt: number | null
  salary: string
  label: string
  notes: string
  description: string
}

function readDraft(body: Record<string, unknown>): Draft {
  return {
    company: text(body.company, 'company', 200, true),
    title: text(body.title, 'job title', 200, true),
    location: text(body.location, 'location', 200),
    url: link(body.url),
    status: body.status === undefined || body.status === '' ? 'applied' : readStatus(body.status),
    appliedAt: body.appliedAt ? readDay(body.appliedAt, 'application date') : null,
    salary: text(body.salary, 'salary', 100),
    label: text(body.label, 'label', 60),
    notes: text(body.notes, 'notes', MAX_NOTES),
    description: text(body.description, 'job description', MAX_DESCRIPTION),
  }
}

// Added and imported jobs belong to a hidden per-account "run", because every job row needs one.
async function addedRunId(c: Context<AppEnv>, userId: string) {
  const id = `added-${userId}`
  const now = Date.now()
  await c.env.DB.prepare(
    `INSERT OR IGNORE INTO runs (id, user_id, started_at, finished_at, status, ai_requests, jobs_found, note)
     VALUES (?, ?, ?, ?, 'added', NULL, 0, 'Applications added by hand or imported')`,
  )
    .bind(id, userId, now, now)
    .run()
  return id
}

const sameRole = (company: string, title: string) => `${company.toLowerCase()}\n${title.toLowerCase()}`

// Inserts added or imported applications, plus a history entry when they're past "applied".
async function insertDrafts(c: Context<AppEnv>, userId: string, drafts: Draft[], origin: 'manual' | 'import') {
  const runId = await addedRunId(c, userId)
  const now = Date.now()
  const rows = drafts.map((d) => {
    const id = crypto.randomUUID()
    const appliedAt = d.appliedAt ?? (d.status === 'saved' ? null : now)
    // Applications without a link get a private placeholder, since each job needs a unique address.
    const url = d.url || `jobpot:added/${id}`
    return { id, d, appliedAt, url }
  })
  const statements = []
  for (let i = 0; i < rows.length; i += ROWS_PER_INSERT) {
    const chunk = rows.slice(i, i + ROWS_PER_INSERT)
    statements.push(
      c.env.DB.prepare(
        `INSERT INTO jobs (id, user_id, run_id, url, title, company, location, work_type, source, apply_url, posted_at, score,
           reason, found_at, applied_at, status, status_at, origin, applied_date_unknown, description, notes, salary, label)
         VALUES ${chunk.map(() => "(?, ?, ?, ?, ?, ?, ?, 'unknown', ?, '', '', 0, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").join(', ')}`,
      ).bind(
        ...chunk.flatMap(({ id, d, appliedAt, url }) => [
          id, userId, runId, url, d.title, d.company, d.location, origin, now, appliedAt, d.status,
          d.status === 'applied' || d.status === 'saved' ? null : now, origin, d.appliedAt || d.status === 'saved' ? 0 : 1, d.description, d.notes, d.salary, d.label,
        ]),
      ),
    )
  }
  for (const { id, d } of rows) {
    if (d.status === 'applied' || d.status === 'saved') continue
    statements.push(
      // 'added' and 'import' mark the status it already had when it came in; the day it happened isn't known.
      c.env.DB.prepare('INSERT INTO job_events (id, user_id, job_id, status, source, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(
        crypto.randomUUID(), userId, id, d.status, origin === 'manual' ? 'added' : 'import', now,
      ),
    )
  }
  await c.env.DB.batch(statements)
  return rows.map((r) => r.id)
}

type DetailRow = {
  id: string
  title: string
  company: string
  location: string
  url: string
  apply_url: string
  source: string
  origin: string
  reason: string
  score: number
  applied_at: number | null
  applied_date_unknown: number
  last_contact_at: number | null
  status: Status
  description: string
  notes: string
  salary: string
  label: string
  starred: number
}

export const dashboardRoutes = new Hono<AppEnv>()

dashboardRoutes.get('/jobs/:id/details', requireUser, async (c) => {
  const userId = c.get('userId')
  const jobId = c.req.param('id')
  const job = await c.env.DB.prepare(
    `SELECT id, title, company, location, url, apply_url, source, origin, reason, score, applied_at, applied_date_unknown, status,
       description, notes, salary, label, starred, last_contact_at FROM jobs WHERE id = ? AND user_id = ?`,
  )
    .bind(jobId, userId)
    .first<DetailRow>()
  if (!job) return c.json({ error: 'Job not found.' }, 404)
  const [contacts, events, submission] = await Promise.all([
    c.env.DB.prepare('SELECT id, name, value, purpose, created_at FROM job_contacts WHERE job_id = ? AND user_id = ? ORDER BY created_at')
      .bind(jobId, userId)
      .all<{ id: string; name: string; value: string; purpose: string; created_at: number }>(),
    c.env.DB.prepare(
      `SELECT status, source, email_date, subject, quote, confidence, created_at FROM job_events
       WHERE job_id = ? AND user_id = ?
       ORDER BY CASE WHEN source IN ('added', 'import') THEN 0 ELSE 1 END, COALESCE(email_date, created_at), created_at`,
    )
      .bind(jobId, userId)
      .all<{ status: Status; source: string; email_date: number | null; subject: string; quote: string; confidence: string; created_at: number }>(),
    readSubmission(c.env.DB, userId, jobId),
  ])
  return c.json({
    id: job.id,
    title: job.title,
    company: job.company,
    location: job.location,
    url: isWebLink(job.url) ? job.url : '',
    applyUrl: job.apply_url,
    source: job.source,
    origin: job.origin,
    score: job.origin === 'search' ? job.score : null,
    reason: job.reason,
    appliedAt: job.applied_at,
    appliedDateUnknown: job.applied_date_unknown === 1,
    lastContactAt: job.last_contact_at,
    status: job.status,
    description: job.description,
    notes: job.notes,
    salary: job.salary,
    label: job.label,
    starred: job.starred === 1,
    submission,
    contacts: contacts.results.map((r) => ({ id: r.id, name: r.name, value: r.value, purpose: r.purpose, createdAt: r.created_at })),
    history: events.results.map((e) => ({
      status: e.status,
      source: e.source,
      at: e.email_date ?? e.created_at,
      subject: e.subject,
      quote: e.quote,
      unsure: e.confidence === 'low',
      dateUnknown: e.source === 'added' || e.source === 'import',
    })),
  })
})

dashboardRoutes.patch('/jobs/:id', requireUser, async (c) => {
  const body = await readJson(c)
  const userId = c.get('userId')
  const jobId = c.req.param('id')
  const job = await c.env.DB.prepare('SELECT origin, applied_at FROM jobs WHERE id = ? AND user_id = ?')
    .bind(jobId, userId)
    .first<{ origin: string; applied_at: number | null }>()
  if (!job) return c.json({ error: 'Job not found.' }, 404)
  const sets: string[] = []
  const values: unknown[] = []
  const set = (column: string, value: unknown) => {
    sets.push(`${column} = ?`)
    values.push(value)
  }
  if ('title' in body) set('title', text(body.title, 'job title', 200, true))
  if ('company' in body) set('company', text(body.company, 'company', 200, true))
  if ('location' in body) set('location', text(body.location, 'location', 200))
  if ('salary' in body) set('salary', text(body.salary, 'salary', 100))
  if ('label' in body) set('label', text(body.label, 'label', 60))
  if ('notes' in body) set('notes', text(body.notes, 'notes', MAX_NOTES))
  if ('description' in body) set('description', text(body.description, 'job description', MAX_DESCRIPTION))
  if ('starred' in body) {
    if (typeof body.starred !== 'boolean') throw new ValidationError('Say whether this job is starred.')
    set('starred', body.starred ? 1 : 0)
  }
  if ('url' in body) {
    // Search results keep their link, so the daily search keeps recognizing them.
    if (job.origin === 'search') throw new ValidationError('Links from your daily search can’t be changed.')
    const url = link(body.url)
    set('url', url || `jobpot:added/${jobId}`)
  }
  if ('appliedAt' in body) {
    if (job.applied_at === null) throw new ValidationError('Mark this job as applied first.')
    set('applied_at', readDay(body.appliedAt, 'application date'))
    set('applied_date_unknown', 0)
  }
  if ('lastContactAt' in body) {
    set('last_contact_at', body.lastContactAt === '' ? null : readDay(body.lastContactAt, 'last contact date'))
  }
  if (!sets.length) throw new ValidationError('Nothing to save.')
  try {
    await c.env.DB.prepare(`UPDATE jobs SET ${sets.join(', ')} WHERE id = ? AND user_id = ?`)
      .bind(...values, jobId, userId)
      .run()
  } catch (error) {
    if (String(error).includes('UNIQUE')) throw new ValidationError('Another job in Jobpot already has this link.')
    throw error
  }
  return c.json({ ok: true })
})

// Only applications added by hand or imported can be deleted; search results go back to Matches instead.
dashboardRoutes.delete('/jobs/:id', requireUser, async (c) => {
  const userId = c.get('userId')
  const jobId = c.req.param('id')
  const job = await c.env.DB.prepare('SELECT origin FROM jobs WHERE id = ? AND user_id = ?').bind(jobId, userId).first<{ origin: string }>()
  if (!job) return c.json({ error: 'Job not found.' }, 404)
  if (job.origin === 'search') throw new ValidationError('Jobs from your daily search can be moved back to Matches instead.')
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM job_imports WHERE job_id = ? AND user_id = ?').bind(jobId, userId),
    c.env.DB.prepare('DELETE FROM job_contacts WHERE job_id = ? AND user_id = ?').bind(jobId, userId),
    c.env.DB.prepare('DELETE FROM job_events WHERE job_id = ? AND user_id = ?').bind(jobId, userId),
    c.env.DB.prepare('DELETE FROM documents WHERE job_id = ? AND user_id = ?').bind(jobId, userId),
    c.env.DB.prepare('DELETE FROM job_submissions WHERE job_id = ? AND user_id = ?').bind(jobId, userId),
    c.env.DB.prepare('DELETE FROM jobs WHERE id = ? AND user_id = ?').bind(jobId, userId),
  ])
  return c.json({ ok: true })
})

dashboardRoutes.post('/jobs/:id/contacts', requireUser, async (c) => {
  const body = await readJson(c)
  const userId = c.get('userId')
  const jobId = c.req.param('id')
  const purpose = CONTACT_PURPOSES.find((p) => p === body.purpose)
  if (!purpose) throw new ValidationError('Choose who this contact is.')
  const value = text(body.value, 'contact details', 500, true)
  const name = text(body.name, 'name', 200)
  const job = await c.env.DB.prepare(
    'SELECT (SELECT count(*) FROM job_contacts WHERE job_id = jobs.id) AS n FROM jobs WHERE id = ? AND user_id = ?',
  )
    .bind(jobId, userId)
    .first<{ n: number }>()
  if (!job) return c.json({ error: 'Job not found.' }, 404)
  if (job.n >= MAX_CONTACTS) throw new ValidationError(`You can keep up to ${MAX_CONTACTS} contacts per job.`)
  const id = crypto.randomUUID()
  await c.env.DB.prepare('INSERT INTO job_contacts (id, user_id, job_id, name, value, purpose, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(id, userId, jobId, name, value, purpose, Date.now())
    .run()
  return c.json({ id }, 201)
})

dashboardRoutes.delete('/jobs/:id/contacts/:contactId', requireUser, async (c) => {
  await c.env.DB.prepare('DELETE FROM job_contacts WHERE id = ? AND job_id = ? AND user_id = ?')
    .bind(c.req.param('contactId'), c.req.param('id'), c.get('userId'))
    .run()
  return c.json({ ok: true })
})

dashboardRoutes.post('/applications', requireUser, async (c) => {
  const draft = readDraft(await readJson(c))
  const userId = c.get('userId')
  if (draft.url) {
    const existing = await c.env.DB.prepare('SELECT applied_at FROM jobs WHERE user_id = ? AND url = ?')
      .bind(userId, draft.url)
      .first<{ applied_at: number | null }>()
    if (existing) {
      return c.json(
        {
          error: existing.applied_at
            ? 'This job is already in your Job dashboard.'
            : 'This job is already in your Matches. Open it there and click Apply, or answer Yes when Jobpot asks if you applied.',
        },
        409,
      )
    }
  }
  const [id] = await insertDrafts(c, userId, [draft], 'manual')
  return c.json({ id }, 201)
})

// Words people use for each status in spreadsheets and other trackers.
const STATUS_WORDS: Array<[Status, RegExp]> = [
  ['saved', /^(saved|wishlist|interested|bookmarked|to apply|not applied)$/],
  ['applied', /^(applied|submitted|application sent|sent)$/],
  ['in_review', /^(in review|under review|reviewing|in_review|review)$/],
  ['screen', /^(recruiter screen|phone screen|screen|screening|recruiter call|phone call)$/],
  ['assessment', /^(assessment|take[- ]?home|test|challenge|exercise|case study)$/],
  ['interview', /^(interview|interviewing|interviews|onsite|on-site|final round)$/],
  ['offer', /^(offer|offered|accepted)$/],
  ['rejected', /^(rejected|rejection|declined|not selected|no)$/],
  ['withdrawn', /^(withdrawn|withdrew|withdraw)$/],
]

function importStatus(value: unknown): Status {
  const word = typeof value === 'string' ? value.trim().toLowerCase().replace(/\s+/g, ' ') : ''
  if (!word) return 'applied'
  const exact = STATUSES.find((s) => s === word)
  if (exact) return exact
  const match = STATUS_WORDS.find(([, re]) => re.test(word))
  if (!match) throw new ValidationError(`Jobpot doesn’t know the status "${String(value).slice(0, 40)}".`)
  return match[0]
}

// Accepts 2026-11-30, 11/30/2026, 11/30/26, or a full timestamp.
function importDay(value: unknown): string {
  const t = typeof value === 'string' ? value.trim() : ''
  if (!t) return ''
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(t)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(t)
  if (m) return `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
  throw new ValidationError(`Use a date like 2026-11-30 instead of "${t.slice(0, 30)}".`)
}

type ImportVerdict = 'new' | 'duplicate' | 'possible_duplicate' | 'invalid'

dashboardRoutes.post('/applications/import', requireUser, async (c) => {
  const body = await readJson(c)
  if (!Array.isArray(body.rows)) throw new ValidationError('Send the applications as a list.')
  if (!body.rows.length) throw new ValidationError('The file has no applications in it.')
  if (body.rows.length > MAX_IMPORT_ROWS) throw new ValidationError(`Import up to ${MAX_IMPORT_ROWS} applications at a time.`)
  const preview = body.preview === true
  // Row numbers the user chose to import even though a similar application exists.
  const keep = new Set(Array.isArray(body.keep) ? body.keep.filter((n: unknown) => Number.isInteger(n)) : [])
  const userId = c.get('userId')
  const existing = await c.env.DB.prepare('SELECT url, company, title, applied_at FROM jobs WHERE user_id = ?')
    .bind(userId)
    .all<{ url: string; company: string; title: string; applied_at: number | null }>()
  const urls = new Set(existing.results.map((j) => j.url))
  const roles = new Set(existing.results.filter((j) => j.applied_at !== null).map((j) => sameRole(j.company, j.title)))

  const results: Array<{ row: number; verdict: ImportVerdict; message: string; company: string; title: string; status: Status | null }> = []
  const accepted: Draft[] = []
  for (const [index, raw] of (body.rows as unknown[]).entries()) {
    const row = index + 1
    const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
    const company = typeof r.company === 'string' ? r.company.trim().slice(0, 200) : ''
    const title = typeof r.title === 'string' ? r.title.trim().slice(0, 200) : ''
    let draft: Draft
    try {
      const appliedAt = importDay(r.appliedAt)
      draft = readDraft({ ...r, status: importStatus(r.status), appliedAt })
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error
      results.push({ row, verdict: 'invalid', message: error.message, company, title, status: null })
      continue
    }
    const role = sameRole(draft.company, draft.title)
    if (draft.url && urls.has(draft.url)) {
      results.push({ row, verdict: 'duplicate', message: 'Already in Jobpot with the same link. It will be skipped.', company, title, status: draft.status })
      continue
    }
    if (roles.has(role) && !keep.has(row)) {
      results.push({
        row, verdict: 'possible_duplicate', message: 'You already have an application with this company and title.',
        company, title, status: draft.status,
      })
      continue
    }
    results.push({ row, verdict: 'new', message: '', company, title, status: draft.status })
    if (draft.url) urls.add(draft.url)
    roles.add(role)
    accepted.push(draft)
  }
  if (preview) return c.json({ results })
  if (!accepted.length) throw new ValidationError('There are no new applications to import.')
  const ids = await insertDrafts(c, userId, accepted, 'import')
  return c.json({ imported: ids.length, skipped: results.length - ids.length }, 201)
})
