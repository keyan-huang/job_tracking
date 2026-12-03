-- Job dashboard (tracking): details every account can keep on its applications.
-- Additive only: the jobs table is never rebuilt, so existing documents and status history stay attached.

-- Where a job came from: 'search' (daily search), 'manual' (added by hand), or 'import' (imported from a file).
ALTER TABLE jobs ADD COLUMN origin TEXT NOT NULL DEFAULT 'search';
-- 1 when an added or imported application has no known application date; applied_at then holds when it was added.
ALTER TABLE jobs ADD COLUMN applied_date_unknown INTEGER NOT NULL DEFAULT 0;
-- A saved copy of the job description, kept even after the posting is taken down.
ALTER TABLE jobs ADD COLUMN description TEXT NOT NULL DEFAULT '';
ALTER TABLE jobs ADD COLUMN notes TEXT NOT NULL DEFAULT '';
ALTER TABLE jobs ADD COLUMN salary TEXT NOT NULL DEFAULT '';
-- A user's own short label, like an industry ("Fintech").
ALTER TABLE jobs ADD COLUMN label TEXT NOT NULL DEFAULT '';
ALTER TABLE jobs ADD COLUMN starred INTEGER NOT NULL DEFAULT 0;
CREATE INDEX jobs_user_applied ON jobs(user_id, applied_at);

-- People connected to an application: referrals, recruiters, coffee chats.
CREATE TABLE job_contacts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT '',
  -- Email, profile link, or phone, as the user typed it.
  value TEXT NOT NULL,
  purpose TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX job_contacts_job ON job_contacts(job_id);
