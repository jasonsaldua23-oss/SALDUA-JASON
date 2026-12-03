-- Configurable two-step sign-in (2FA): admin site-wide policy ('required', 'optional', 'off')
-- and per-user preference when the policy is 'optional'. Defaults preserve existing strict behavior.

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS two_factor_enabled INTEGER NOT NULL DEFAULT 1 CHECK (two_factor_enabled IN (0, 1));

INSERT INTO settings (key, value)
VALUES ('two_factor_policy', 'required')
ON CONFLICT (key) DO NOTHING;
