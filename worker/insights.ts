import { Hono, type Context } from 'hono'
import { usageStatement } from './privacy'
import { readJson, requireUser, type AppEnv } from './session'
import { furthestStage, RANK } from './status'
import { ValidationError } from './validate'

const NO_REPLY_MS = 30 * 24 * 60 * 60 * 1000
// An unclaimed request expires quickly; a claimed report can take much longer, because it reads many pages.
const CLAIM_TIMEOUT_MS = 10 * 60 * 1000
const RUN_TIMEOUT_MS = 40 * 60 * 1000
// The report keeps per-application facts so the website can draw its charts; well under D1's 2 MB row limit.
const MAX_CONTENT = 600_000
const MAX_DESCRIPTION = 6000

// How far an application got, decided here (not by the AI) so every chart counts the same way.
// Withdrawn applications say nothing about the employer, so they're left out.
export type Group = 'forward' | 'stopped' | 'waiting'
export type Outcome = 'forward' | 'rejected' | 'no_reply' | 'waiting'

type AppRow = {
  id: string
  title: string
  company: string
  url: string
  apply_url: string
  reason: string
  score: number
  origin: string
  status: string
  status_at: number | null
  applied_at: number
  applied_date_unknown: number
  last_contact_at: number | null
  posted_at: string
  description: string
  reached: string | null
  feedback: string | null
  resume_source: string | null
  sent_description: string | null
}

async function applicationRows(c: Context<AppEnv>) {
  const rows = await c.env.DB.prepare(
    `SELECT j.id, j.title, j.company, j.url, j.apply_url, j.reason, j.score, j.origin, j.status, j.status_at, j.applied_at,
       j.applied_date_unknown, j.last_contact_at, j.posted_at, j.description,
       (SELECT group_concat(status) FROM job_events WHERE job_id = j.id AND confidence = 'high') AS reached,
       (SELECT group_concat(quote, ' | ') FROM job_events WHERE job_id = j.id AND confidence = 'high' AND quote != '') AS feedback,
       s.resume_source, s.description AS sent_description
     FROM jobs j LEFT JOIN job_submissions s ON s.job_id = j.id
     WHERE j.user_id = ? AND j.applied_at IS NOT NULL AND j.status NOT IN ('saved', 'withdrawn')
     ORDER BY j.applied_at`,
  )
    .bind(c.get('userId'))
    .all<AppRow>()
  const now = Date.now()
  return rows.results.map((r) => {
    const furthest = furthestStage([r.status, ...(r.reached ?? '').split(',')], true)
    const lastActivity = Math.max(r.applied_at, r.status_at ?? 0, r.last_contact_at ?? 0)
    const outcome: Outcome =
      RANK[furthest] >= RANK.screen
        ? 'forward'
        : r.status === 'rejected'
          ? 'rejected'
          : r.applied_date_unknown === 0 && now - lastActivity > NO_REPLY_MS
            ? 'no_reply'
            : 'waiting'
    const group: Group = outcome === 'forward' ? 'forward' : outcome === 'waiting' ? 'waiting' : 'stopped'
    return { row: r, furthest, outcome, group, lastActivity }
  })
}

// Added applications without a link use a private placeholder address, which isn't a web page.
const webLink = (url: string) => (/^https?:\/\//i.test(url) ? url : '')
const day = (ms: number | null) => (ms ? new Date(ms).toISOString().slice(0, 10) : null)
// The report remembers which applications it covered, and in which group, so a new outcome shows as new.
const snapshotKey = (id: string, group: Group) => `${id}:${group}`

type InsightsRow = { status: string; content: string; job_ids: string; error: string; updated_at: number }

export const insightsRoutes = new Hono<AppEnv>()

insightsRoutes.get('/insights', requireUser, async (c) => {
  const [row, apps] = await Promise.all([
    c.env.DB.prepare('SELECT status, content, job_ids, error, updated_at FROM insights WHERE user_id = ?')
      .bind(c.get('userId'))
      .first<InsightsRow>(),
    applicationRows(c),
  ])
  const covered = new Set<string>(row ? JSON.parse(row.job_ids) : [])
  const age = row ? Date.now() - row.updated_at : 0
  const stale = (row?.status === 'queued' && age > CLAIM_TIMEOUT_MS) || (row?.status === 'pending' && age > RUN_TIMEOUT_MS)
  let content = null
  if (row?.content) {
    try {
      content = JSON.parse(row.content)
    } catch {
      content = null
    }
  }
  return c.json({
    status: stale ? 'failed' : (row?.status ?? 'none'),
    error: stale
      ? row?.status === 'queued'
        ? "Your computer didn't pick up the request. Restart the helper with node helper/jobpot.mjs service install, then try again."
        : 'Your computer stopped before finishing. Try again.'
      : (row?.error ?? ''),
    updatedAt: row?.updated_at ?? null,
    content,
    applications: apps.map(({ row: j, furthest, outcome, group }) => ({
      id: j.id,
      title: j.title,
      company: j.company,
      url: webLink(j.url),
      group,
      outcome,
      furthest,
      appliedAt: j.applied_date_unknown ? null : j.applied_at,
      postedAt: j.posted_at,
      score: j.origin === 'search' ? j.score : null,
      tailored: j.resume_source === 'tailored',
    })),
    newSinceReport: content ? apps.filter((a) => !covered.has(snapshotKey(a.row.id, a.group))).length : 0,
  })
})

insightsRoutes.post('/insights/refresh', requireUser, async (c) => {
  const apps = await applicationRows(c)
  if (!apps.length) throw new ValidationError('There are no applications to learn from yet. Saved jobs aren’t included.')
  const helper = await c.env.DB.prepare('SELECT 1 FROM helper_tokens WHERE user_id = ? LIMIT 1')
    .bind(c.get('userId'))
    .first()
  if (!helper) throw new ValidationError('Connect your computer in Profile before generating a report.')
  const now = Date.now()
  await c.env.DB.prepare(
    `INSERT INTO insights (user_id, status, updated_at) VALUES (?, 'queued', ?)
     ON CONFLICT (user_id) DO UPDATE SET status = 'queued', error = '', updated_at = excluded.updated_at
     WHERE (insights.status != 'queued' OR insights.updated_at < ?) AND (insights.status != 'pending' OR insights.updated_at < ?)`,
  )
    .bind(c.get('userId'), now, now - CLAIM_TIMEOUT_MS, now - RUN_TIMEOUT_MS)
    .run()
  return c.json({ ok: true }, 202)
})

// ---------- Helper (bearer) routes; mounted behind requireHelper ----------

export const helperInsightsRoutes = new Hono<AppEnv>()

// Claim once, before starting AI work, even when several computers are paired.
helperInsightsRoutes.post('/', async (c) => {
  const now = Date.now()
  const result = await c.env.DB.prepare(
    `UPDATE insights SET status = 'pending', updated_at = ?
     WHERE user_id = ? AND status = 'queued' AND updated_at >= ?`,
  )
    .bind(now, c.get('userId'), now - CLAIM_TIMEOUT_MS)
    .run()
  return c.json({ claimed: result.meta.changes === 1 })
})

// Everything the report reads about each application. Descriptions are untrusted text from job pages.
helperInsightsRoutes.get('/', async (c) => {
  const apps = await applicationRows(c)
  return c.json({
    applications: apps.map(({ row: j, furthest, outcome, group, lastActivity }) => ({
      id: j.id,
      key: snapshotKey(j.id, group),
      title: j.title,
      company: j.company,
      group,
      outcome,
      furthestStage: furthest,
      appliedAt: j.applied_date_unknown ? null : day(j.applied_at),
      postedAt: j.posted_at,
      lastActivityAt: day(lastActivity),
      // Applications added by hand or imported were never scored.
      fitScore: j.origin === 'search' ? j.score : null,
      fitReason: j.origin === 'search' ? j.reason : '',
      tailoredResume: j.resume_source === 'tailored',
      employerFeedback: (j.feedback ?? '').slice(0, 1000),
      url: webLink(j.apply_url) || webLink(j.url),
      description: (j.sent_description || j.description || '').slice(0, MAX_DESCRIPTION),
    })),
  })
})

helperInsightsRoutes.put('/', async (c) => {
  const body = await readJson(c)
  const status = body.status === 'ready' ? 'ready' : body.status === 'failed' ? 'failed' : body.status === 'pending' ? 'pending' : null
  if (!status) throw new ValidationError('Status must be pending, ready, or failed.')
  const content = status === 'ready' ? JSON.stringify(body.content ?? null) : null
  if (content && content.length > MAX_CONTENT) throw new ValidationError('The report is too long.')
  const jobIds = Array.isArray(body.jobIds) ? JSON.stringify(body.jobIds.filter((id: unknown) => typeof id === 'string').slice(0, 2000)) : null
  const error = typeof body.error === 'string' ? body.error.slice(0, 300) : ''
  const aiRequests = Number.isInteger(body.aiRequests) ? (body.aiRequests as number) : null
  const userId = c.get('userId')
  await c.env.DB.prepare(
    `INSERT INTO insights (user_id, status, content, job_ids, error, ai_requests, updated_at) VALUES (?, ?, COALESCE(?, ''), COALESCE(?, '[]'), ?, ?, ?)
     ON CONFLICT (user_id) DO UPDATE SET status = excluded.status,
       content = COALESCE(?, insights.content), job_ids = COALESCE(?, insights.job_ids),
       error = excluded.error, ai_requests = excluded.ai_requests, updated_at = excluded.updated_at`,
  )
    .bind(userId, status, content, jobIds, error, aiRequests, Date.now(), content, jobIds)
    .run()
  const usage = status === 'pending' ? null : usageStatement(c.env.DB, userId, 'insights', aiRequests)
  if (usage) await usage.run()
  return c.json({ ok: true })
})
