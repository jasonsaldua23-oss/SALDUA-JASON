-- Read receipts ("Seen") and "typing…" in messages. Both come from data Skillbridge already keeps
-- (conversation_members.last_read_at) or sends live (the event stream), so only a privacy switch is stored:
-- with it off, a person's reads and typing are not shown to others, and they do not see others' either.
ALTER TABLE users ADD COLUMN read_receipts INTEGER NOT NULL DEFAULT 1 CHECK (read_receipts IN (0, 1));
