export async function addedRunId(db: D1Database, userId: string) {
  const id = `added-${userId}`
  const now = Date.now()
  await db.prepare(
    `INSERT OR IGNORE INTO runs (id, user_id, started_at, finished_at, status, ai_requests, jobs_found, note)
     VALUES (?, ?, ?, ?, 'added', NULL, 0, 'Applications added outside daily search')`,
  ).bind(id, userId, now, now).run()
  return id
}
