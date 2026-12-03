-- Foundation: settings and the skills / credentials catalogue.
-- Timestamps are ISO-8601 UTC text, e.g. 2026-10-22T10:15:30.123Z, so new Date() parses them.

CREATE TABLE settings (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT INTO settings (key, value) VALUES ('match_weights', '{"skills":50,"cred":20,"exp":20,"pref":10}');

CREATE TABLE skills (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL UNIQUE COLLATE NOCASE,
    category   TEXT NOT NULL,            -- a career area, or "Workplace skills"
    active     INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- normalized_name ignores case, spacing and punctuation, so
-- "tesda nc ii shielded metal arc welding" and "TESDA NC II, Shielded Metal Arc Welding" are one credential
CREATE TABLE credentials (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    name            TEXT NOT NULL,
    normalized_name TEXT NOT NULL UNIQUE,
    active          INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
