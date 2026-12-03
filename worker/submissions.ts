import { Hono } from 'hono'
import { readJson, requireUser, type AppEnv } from './session'
import { ValidationError } from './validate'

// A record of what was sent with each application, so Insights can compare what the employer saw
// with what the job asked for, even after the resume or description changes later.

export const MAX_DESCRIPTION = 20_000
const MAX_RESUME = 100_000

export type ResumeChoice = { source: 'tailored'; documentId: string } | { source: 'uploaded' } | null

export function readResumeChoice(value: unknown): ResumeChoice {
  if (!value || typeof value !== 'object') return null
  const v = value as Record<string, unknown>
  if (v.source === 'tailored' && typeof v.documentId === 'string' && v.documentId) return { source: 'tailored', documentId: v.documentId }
  if (v.source === 'uploaded') return { source: 'uploaded' }
  return null
}

// Saves (or replaces) the record for a job that just became an application. The resume text is copied
// on the server from what Jobpot attached, never taken from the browser.
export async function recordSubmission(db: D1Database, userId: string, jobId: string, at: number, resume: ResumeChoice) {
  let source: 'tailored' | 'uploaded' | 'unknown' = 'unknown'
  let name = ''
  let text = ''
  let versionAt: number | null = null
  if (resume?.source === 'tailored') {
    const doc = await db
      .prepare("SELECT content, updated_at FROM documents WHERE id = ? AND user_id = ? AND job_id = ? AND kind = 'resume' AND status = 'ready'")
      .bind(resume.documentId, userId, jobId)
      .first<{ content: string; updated_at: number }>()
    if (doc) {
      source = 'tailored'
      name = 'Tailored resume'
      text = doc.content
      versionAt = doc.updated_at
    }
  } else if (resume?.source === 'uploaded') {
    const file = await db
      .prepare('SELECT file_name, text, uploaded_at FROM resumes WHERE user_id = ?')
      .bind(userId)
      .first<{ file_name: string; text: string; uploaded_at: number }>()
    if (file) {
      source = 'uploaded'
      name = file.file_name
      text = file.text
      versionAt = file.uploaded_at
    }
  }
  const job = await db.prepare('SELECT description FROM jobs WHERE id = ? AND user_id = ?').bind(jobId, userId).first<{ description: string }>()
  const description = (job?.description ?? '').slice(0, MAX_DESCRIPTION)
  await db
    .prepare(
      `INSERT INTO job_submissions (job_id, user_id, submitted_at, resume_source, resume_name, resume_text, resume_version_at,
         description, description_source, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (job_id) DO UPDATE SET submitted_at = excluded.submitted_at, resume_source = excluded.resume_source,
         resume_name = excluded.resume_name, resume_text = excluded.resume_text, resume_version_at = excluded.resume_version_at,
         description = excluded.description, description_source = excluded.description_source, updated_at = excluded.updated_at`,
    )
    .bind(jobId, userId, at, source, name.slice(0, 200), text.slice(0, MAX_RESUME), versionAt, description, description ? 'job' : '', Date.now())
    .run()
}

type SubmissionRow = {
  submitted_at: number
  resume_source: string
  resume_name: string
  resume_text: string
  resume_version_at: number | null
  description: string
  description_source: string
}

export async function readSubmission(db: D1Database, userId: string, jobId: string) {
  const row = await db
    .prepare(
      `SELECT submitted_at, resume_source, resume_name, resume_text, resume_version_at, description, description_source
       FROM job_submissions WHERE job_id = ? AND user_id = ?`,
    )
    .bind(jobId, userId)
    .first<SubmissionRow>()
  if (!row) return null
  return {
    submittedAt: row.submitted_at,
    resumeSource: row.resume_source,
    resumeName: row.resume_name,
    resumeText: row.resume_text,
    resumeVersionAt: row.resume_version_at,
    description: row.description,
    descriptionSource: row.description_source,
  }
}

export const submissionRoutes = new Hono<AppEnv>()

// "That's not the resume I sent": the attached-resume copy is wrong evidence, so it's cleared.
submissionRoutes.patch('/jobs/:id/submission', requireUser, async (c) => {
  const body = await readJson(c)
  if (body.resumeUnknown !== true) throw new ValidationError('Nothing to change.')
  const result = await c.env.DB.prepare(
    "UPDATE job_submissions SET resume_source = 'unknown', resume_name = '', resume_text = '', resume_version_at = NULL, updated_at = ? WHERE job_id = ? AND user_id = ?",
  )
    .bind(Date.now(), c.req.param('id'), c.get('userId'))
    .run()
  if (!result.meta.changes) return c.json({ error: 'No record of what was sent for this job.' }, 404)
  return c.json({ ok: true })
})

// The posting's text, read on the user's computer right after they applied. Only fills gaps: it never replaces
// a description the job or the record already has.
submissionRoutes.post('/jobs/:id/posting-description', requireUser, async (c) => {
  const body = await readJson(c)
  const text = typeof body.description === 'string' ? body.description.replace(/\s+/g, ' ').trim().slice(0, MAX_DESCRIPTION) : ''
  if (text.length < 200) throw new ValidationError('The posting’s description couldn’t be read.')
  const userId = c.get('userId')
  const jobId = c.req.param('id')
  const job = await c.env.DB.prepare('SELECT 1 FROM jobs WHERE id = ? AND user_id = ? AND applied_at IS NOT NULL').bind(jobId, userId).first()
  if (!job) return c.json({ error: 'Applied job not found.' }, 404)
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE jobs SET description = ? WHERE id = ? AND user_id = ? AND description = ''").bind(text, jobId, userId),
    c.env.DB.prepare(
      "UPDATE job_submissions SET description = ?, description_source = 'posting', updated_at = ? WHERE job_id = ? AND user_id = ? AND description = ''",
    ).bind(text, Date.now(), jobId, userId),
  ])
  return c.json({ ok: true })
})
