-- Additive performance indexes for foreign-key cascades, moderation lookups, and cleanup queries.
CREATE INDEX IF NOT EXISTS idx_posts_repost_of ON posts(repost_of) WHERE repost_of IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_reports_target_status ON reports(target_type, target_id, status);
CREATE INDEX IF NOT EXISTS idx_plans_user_id ON plans(user_id);
CREATE INDEX IF NOT EXISTS idx_user_skills_skill_id ON user_skills(skill_id);
CREATE INDEX IF NOT EXISTS idx_job_skills_skill_id ON job_skills(skill_id);
CREATE INDEX IF NOT EXISTS idx_certifications_credential_id ON certifications(credential_id);
CREATE INDEX IF NOT EXISTS idx_job_credentials_credential_id ON job_credentials(credential_id);
CREATE INDEX IF NOT EXISTS idx_files_owner_id ON files(owner_id);
CREATE INDEX IF NOT EXISTS idx_comments_author_id ON comments(author_id);
CREATE INDEX IF NOT EXISTS idx_reactions_user_id ON reactions(user_id);
CREATE INDEX IF NOT EXISTS idx_messages_sender_id ON messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id) WHERE read_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
