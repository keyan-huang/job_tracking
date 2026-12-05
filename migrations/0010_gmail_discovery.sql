ALTER TABLE jobs ADD COLUMN gmail_message_key TEXT;
CREATE UNIQUE INDEX jobs_user_gmail_message ON jobs(user_id, gmail_message_key) WHERE gmail_message_key IS NOT NULL;
