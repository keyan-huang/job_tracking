import { Hono } from 'hono'
import { readJson, requireUser, type AppEnv } from './session'
import { recordSubmission } from './submissions'
import { ValidationError } from './validate'
import { addedRunId } from './applications'

export const STATUSES = ['saved', 'applied', 'in_review', 'screen', 'assessment', 'interview', 'offer', 'rejected', 'withdrawn'] as const
export type Status = (typeof STATUSES)[number]
// Statuses only move forward through this order. Emails can mark "rejected" after any status, but never change
// a rejected or withdrawn application.
export const RANK: Record<Status, number> = {
  saved: -1, applied: 0, in_review: 1, screen: 2, assessment: 3, interview: 4, offer: 5, rejected: 6, withdrawn: 7,
}
const ENDED = new Set<Status>(['rejected', 'withdrawn'])
const NO_REPLY_MS = 30 * 24 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

export function readStatus(value: unknown): Status {
  const status = STATUSES.find((s) => s === value)
  if (!status) throw new ValidationError(`Status must be one of: ${STATUSES.join(', ')}.`)
  return status
}

// A day the user picked (YYYY-MM-DD), stored as noon UTC so it shows as the same day in every US time zone.
export function readDay(value: unknown, label: string): number {
  const text = typeof value === 'string' ? value.trim() : ''
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  const at = match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12) : NaN
  if (!match || Number.isNaN(at) || new Date(at).getUTCDate() !== Number(match[3])) {
    throw new ValidationError(`Enter the ${label} as a date like 2026-11-30.`)
  }
  if (at > Date.now() + DAY_MS) throw new ValidationError(`The ${label} can't be in the future.`)
  if (at < Date.UTC(2000, 0, 1)) throw new ValidationError(`The ${label} looks too early. Check the year.`)
  return at
}

// The furthest stage an application reached, from its confirmed history and current status.
export function furthestStage(statuses: Array<string | null>, wasApplied: boolean): Status {
  let best: Status = statuses[0] === 'saved' && !wasApplied ? 'saved' : 'applied'
  for (const value of statuses) {
    const status = STATUSES.find((s) => s === value)
    if (status && !ENDED.has(status) && RANK[status] > RANK[best]) best = status
  }
  return best
}

export const statusRoutes = new Hono<AppEnv>()

type AppliedRow = {
  id: string
  title: string
  company: string
  location: string
  url: string
  source: string
  origin: string
  score: number
  applied_at: number | null
  found_at: number
  last_contact_at: number | null
  applied_date_unknown: number
  status: Status
  status_at: number | null
  needs_review: number
  salary: string
  label: string
  starred: number
  reached: string | null
  last_status: Status | null
  last_quote: string | null
  last_subject: string | null
  last_email_date: number | null
  last_source: string | null
  last_at: number | null
}

statusRoutes.get('/applied', requireUser, async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT j.id, j.title, j.company, j.location, j.url, j.source, j.origin, j.score, j.applied_at, j.applied_date_unknown,
       j.status, j.status_at, j.needs_review, j.salary, j.label, j.starred, j.found_at, j.last_contact_at,
       (SELECT group_concat(status) FROM job_events WHERE job_id = j.id AND confidence = 'high') AS reached,
       e.status AS last_status, e.quote AS last_quote, e.subject AS last_subject, e.email_date AS last_email_date,
       e.source AS last_source, e.created_at AS last_at
     FROM jobs j
     LEFT JOIN job_events e ON e.id = (SELECT id FROM job_events WHERE job_id = j.id ORDER BY created_at DESC LIMIT 1)
     WHERE j.user_id = ? AND (j.applied_at IS NOT NULL OR j.status = 'saved')
     ORDER BY COALESCE(j.applied_at, j.found_at) DESC`,
  )
    .bind(c.get('userId'))
    .all<AppliedRow>()
  const now = Date.now()
  return c.json({
    jobs: rows.results.map((r) => {
      const lastContact = Math.max(r.applied_at ?? now, r.status_at ?? 0, r.last_contact_at ?? 0)
      const quiet = (r.status === 'applied' || r.status === 'in_review') && r.applied_date_unknown === 0 && now - lastContact > NO_REPLY_MS
      return {
        id: r.id,
        title: r.title,
        company: r.company,
        location: r.location,
        url: /^https?:\/\//i.test(r.url) ? r.url : '',
        source: r.source,
        origin: r.origin,
        score: r.origin === 'search' ? r.score : null,
        appliedAt: r.applied_at,
        appliedDateUnknown: r.applied_date_unknown === 1,
        lastContactAt: r.last_contact_at,
        status: r.status,
        displayStatus: quiet ? 'no_reply' : r.status,
        statusAt: r.status_at,
        furthest: furthestStage([r.status, ...(r.reached ?? '').split(',')], r.applied_at !== null),
        needsReview: r.needs_review === 1,
        suggestedStatus: r.needs_review === 1 ? r.last_status : null,
        salary: r.salary,
        label: r.label,
        starred: r.starred === 1,
        updatedAt: Math.max(r.applied_at ?? r.found_at, r.status_at ?? 0, r.last_at ?? 0, r.last_contact_at ?? 0),
        lastUpdate: r.last_source
          ? { source: r.last_source, quote: r.last_quote ?? '', subject: r.last_subject ?? '', emailDate: r.last_email_date }
          : null,
      }
    }),
  })
})

statusRoutes.put('/jobs/:id/status', requireUser, async (c) => {
  const body = await readJson(c)
  const status = readStatus(body.status)
  // Optional day the change happened, for catching up on older updates.
  const at = body.at === undefined || body.at === null || body.at === '' ? Date.now() : readDay(body.at, 'status date')
  const userId = c.get('userId')
  const jobId = c.req.param('id')
  const before = await c.env.DB.prepare(
    "SELECT applied_at, applied_date_unknown FROM jobs WHERE id = ? AND user_id = ? AND (applied_at IS NOT NULL OR status = 'saved')",
  )
    .bind(jobId, userId)
    .first<{ applied_at: number | null; applied_date_unknown: number }>()
  if (!before) return c.json({ error: 'Saved job or application not found.' }, 404)
  const appliedAt = before.applied_at ?? (status === 'saved' ? null : at)
  const unknown = before.applied_at !== null ? before.applied_date_unknown : Number(status !== 'saved' && status !== 'applied')
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE jobs SET status = ?, status_at = ?, applied_at = ?, applied_date_unknown = ?, needs_review = 0 WHERE id = ? AND user_id = ?')
      .bind(status, at, appliedAt, unknown, jobId, userId),
    c.env.DB.prepare("INSERT INTO job_events (id, user_id, job_id, status, source, created_at) VALUES (?, ?, ?, ?, 'manual', ?)")
      .bind(crypto.randomUUID(), userId, jobId, status, at),
  ])
  // A saved job that becomes an application: keep the description it had; which resume was sent isn't known.
  if (before.applied_at === null && appliedAt !== null) await recordSubmission(c.env.DB, userId, jobId, appliedAt, null)
  return c.json({ ok: true })
})

// ---------- Helper (bearer) routes; mounted behind requireHelper ----------

export const helperStatusRoutes = new Hono<AppEnv>()

helperStatusRoutes.post('/applications', async (c) => {
  const body = await readJson(c)
  if (!Array.isArray(body.applications) || !body.applications.length || body.applications.length > 20) {
    throw new ValidationError('Send between 1 and 20 application confirmations at a time.')
  }
  const text = (value: unknown, label: string, max: number) => {
    if (typeof value !== 'string' || !value.trim() || value.length > max) {
      throw new ValidationError(`Each confirmation needs a ${label} of ${max} characters or fewer.`)
    }
    return value.trim().replace(/\s+/g, ' ')
  }
  const now = Date.now()
  const applications = (body.applications as unknown[]).map(raw => {
    if (!raw || typeof raw !== 'object') throw new ValidationError('Send each application confirmation as an object.')
    const item = raw as Record<string, unknown>
    const messageKey = text(item.messageKey, 'message reference', 64)
    if (!/^[a-f0-9]{64}$/.test(messageKey)) throw new ValidationError('The confirmation message reference is invalid.')
    if (typeof item.emailDate !== 'number' || !Number.isSafeInteger(item.emailDate) ||
        item.emailDate < Date.UTC(2000, 0, 1) || item.emailDate > now + DAY_MS) {
      throw new ValidationError('The confirmation needs a valid received date.')
    }
    return {
      messageKey, emailDate: item.emailDate,
      company: text(item.company, 'company', 200), title: text(item.title, 'job title', 200),
      subject: text(item.subject, 'subject', 200), quote: text(item.quote, 'confirmation quote', 240),
    }
  })
  const userId = c.get('userId')
  const existing = await c.env.DB.prepare(
    'SELECT id, company, title, applied_at, status, origin, gmail_message_key FROM jobs WHERE user_id = ?',
  ).bind(userId).all<{ id: string; company: string; title: string; applied_at: number | null; status: Status; origin: string; gmail_message_key: string | null }>()
  const role = (company: string, title: string) => `${company.trim().replace(/\s+/g, ' ').toLowerCase()}\n${title.trim().replace(/\s+/g, ' ').toLowerCase()}`
  const seenMessages = new Set(existing.results.map(job => job.gmail_message_key).filter(key => key !== null))
  const statements: D1PreparedStatement[] = []
  const insertIndexes: number[] = []
  let runId: string | null = null
  for (const application of applications) {
    if (seenMessages.has(application.messageKey)) continue
    const matches = existing.results.filter(job => role(job.company, job.title) === role(application.company, application.title))
    // Saved is a user choice; confirmed applications already tracked must keep their dates and later statuses.
    if (matches.length > 1 || matches.some(job => job.applied_at !== null || job.status === 'saved')) continue
    const match = matches[0]
    if (match && match.origin !== 'search') continue
    const id = match?.id ?? crypto.randomUUID()
    insertIndexes.push(statements.length)
    if (match) {
      statements.push(c.env.DB.prepare(
        `UPDATE jobs SET applied_at = ?, applied_date_unknown = 1, status = 'applied', status_at = ?, gmail_message_key = ?
         WHERE id = ? AND user_id = ? AND applied_at IS NULL AND status <> 'saved' AND gmail_message_key IS NULL`,
      ).bind(application.emailDate, application.emailDate, application.messageKey, id, userId))
    } else {
      runId ??= await addedRunId(c.env.DB, userId)
      statements.push(c.env.DB.prepare(
        `INSERT OR IGNORE INTO jobs
         (id, user_id, run_id, url, title, company, location, work_type, source, apply_url, posted_at, score,
          reason, found_at, applied_at, status, status_at, origin, applied_date_unknown, gmail_message_key)
         SELECT ?, ?, ?, ?, ?, ?, '', 'unknown', 'gmail', '', '', 0, '', ?, ?, 'applied', ?, 'email', 1, ?
         WHERE NOT EXISTS (SELECT 1 FROM jobs WHERE user_id = ? AND lower(trim(company)) = ? AND lower(trim(title)) = ?)`,
      ).bind(id, userId, runId, `jobpot:added/${id}`, application.title, application.company, now,
        application.emailDate, application.emailDate, application.messageKey, userId,
        application.company.toLowerCase(), application.title.toLowerCase()))
    }
    statements.push(c.env.DB.prepare(
      `INSERT OR IGNORE INTO job_events (id, user_id, job_id, status, source, email_date, subject, quote, confidence, created_at)
       SELECT ?, ?, ?, 'applied', 'gmail', ?, ?, ?, 'high', ?
       WHERE EXISTS (SELECT 1 FROM jobs WHERE id = ? AND user_id = ? AND gmail_message_key = ?)`,
    ).bind(`gmail-${userId}-${application.messageKey}`, userId, id, application.emailDate, application.subject,
      application.quote, application.emailDate, id, userId, application.messageKey))
    seenMessages.add(application.messageKey)
    existing.results.push({ id, company: application.company, title: application.title, applied_at: application.emailDate,
      status: 'applied', origin: match?.origin ?? 'email', gmail_message_key: application.messageKey })
  }
  const result = statements.length ? await c.env.DB.batch(statements) : []
  const added = insertIndexes.reduce((total, index) => total + result[index].meta.changes, 0)
  return c.json({ added, skipped: applications.length - added })
})

helperStatusRoutes.get('/applied', async (c) => {
  const rows = await c.env.DB.prepare(
    "SELECT id, title, company, applied_at, status FROM jobs WHERE user_id = ? AND applied_at IS NOT NULL AND status <> 'saved' ORDER BY applied_at",
  )
    .bind(c.get('userId'))
    .all<{ id: string; title: string; company: string; applied_at: number; status: Status }>()
  return c.json({
    discoveryEnabled: true,
    jobs: rows.results.map((r) => ({ id: r.id, title: r.title, company: r.company, appliedAt: r.applied_at, status: r.status })),
  })
})

helperStatusRoutes.post('/statuses', async (c) => {
  const body = await readJson(c)
  if (!Array.isArray(body.updates)) throw new ValidationError('Send updates as a list.')
  const userId = c.get('userId')
  const jobs = await c.env.DB.prepare("SELECT id, status FROM jobs WHERE user_id = ? AND applied_at IS NOT NULL AND status <> 'saved'")
    .bind(userId)
    .all<{ id: string; status: Status }>()
  const current = new Map(jobs.results.map((j) => [j.id, j.status]))
  const now = Date.now()
  const statements = []
  let changed = 0
  for (const raw of (body.updates as unknown[]).slice(0, 200)) {
    if (!raw || typeof raw !== 'object') continue
    const u = raw as Record<string, unknown>
    const jobId = typeof u.jobId === 'string' ? u.jobId : ''
    const before = current.get(jobId)
    if (!before) continue
    const status = readStatus(u.status)
    const confident = u.confidence !== 'low'
    const forward = status === 'rejected' ? !ENDED.has(before) : RANK[status] > RANK[before] && !ENDED.has(before)
    if (!forward) continue
    const emailDate = typeof u.emailDate === 'number' ? u.emailDate : null
    const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
    statements.push(
      c.env.DB.prepare(
        `INSERT INTO job_events (id, user_id, job_id, status, source, email_date, subject, quote, confidence, created_at)
         VALUES (?, ?, ?, ?, 'gmail', ?, ?, ?, ?, ?)`,
      ).bind(crypto.randomUUID(), userId, jobId, status, emailDate, text(u.subject, 200), text(u.quote, 240), confident ? 'high' : 'low', now),
    )
    // Unsure updates are only suggested: the status stays put until the user confirms.
    statements.push(
      confident
        ? c.env.DB.prepare('UPDATE jobs SET status = ?, status_at = ?, needs_review = 0 WHERE id = ? AND user_id = ?').bind(
            status,
            emailDate ?? now,
            jobId,
            userId,
          )
        : c.env.DB.prepare('UPDATE jobs SET needs_review = 1 WHERE id = ? AND user_id = ?').bind(jobId, userId),
    )
    if (confident) current.set(jobId, status)
    changed++
  }
  if (statements.length) await c.env.DB.batch(statements)
  return c.json({ ok: true, changed })
})

helperStatusRoutes.get('/google-client', async (c) => {
  if (!c.env.GOOGLE_CLIENT_ID || !c.env.GOOGLE_CLIENT_SECRET) {
    return c.json({ error: 'Gmail isn’t set up on this Jobpot server yet. The site owner needs to add Google credentials.' }, 503)
  }
  return c.json({ clientId: c.env.GOOGLE_CLIENT_ID, clientSecret: c.env.GOOGLE_CLIENT_SECRET })
})
