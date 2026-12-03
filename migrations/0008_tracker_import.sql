ALTER TABLE jobs ADD COLUMN last_contact_at INTEGER;

-- Retain the original imported record for lossless recovery and repeat-import checks.
CREATE TABLE job_imports (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  source TEXT NOT NULL,
  source_id TEXT NOT NULL,
  source_sha256 TEXT NOT NULL,
  raw_json TEXT NOT NULL,
  imported_at INTEGER NOT NULL,
  UNIQUE (user_id, source, source_id)
);
CREATE INDEX job_imports_job ON job_imports(job_id);
