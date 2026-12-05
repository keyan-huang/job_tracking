-- Text read from the LinkedIn profile PDF the user uploads in Profile, used by the Insight report.
-- Only the text is kept (no file), like a resume's text but without the original document.
CREATE TABLE linkedin_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  text TEXT NOT NULL,
  uploaded_at INTEGER NOT NULL
);
