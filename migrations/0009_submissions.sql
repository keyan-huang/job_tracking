-- What was sent with each application: the resume Jobpot attached and the job description at that moment.
-- Kept separately so later edits (a rewritten tailored resume, a replaced upload, an edited description)
-- don't change the record of what the employer actually received. One row per application.
CREATE TABLE job_submissions (
  job_id TEXT PRIMARY KEY REFERENCES jobs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  submitted_at INTEGER NOT NULL,
  -- 'tailored' (a resume Jobpot wrote for this job), 'uploaded' (the profile resume), or 'unknown'.
  resume_source TEXT NOT NULL,
  resume_name TEXT NOT NULL DEFAULT '',
  -- Text copy of the attached resume; empty when unknown.
  resume_text TEXT NOT NULL DEFAULT '',
  -- When that resume version was written or uploaded.
  resume_version_at INTEGER,
  description TEXT NOT NULL DEFAULT '',
  -- Where the description copy came from: 'job' (saved on the job), 'posting' (read from the posting after applying), or ''.
  description_source TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);
CREATE INDEX job_submissions_user ON job_submissions(user_id);
