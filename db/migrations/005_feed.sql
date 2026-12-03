-- Home feed: posts, reactions, comments, and reports of posts or comments.

CREATE TABLE posts (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    author_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body          TEXT NOT NULL DEFAULT '',
    image_file_id TEXT REFERENCES files(id) ON DELETE SET NULL,
    link_url      TEXT NOT NULL DEFAULT '',
    repost_of     INTEGER REFERENCES posts(id) ON DELETE SET NULL,   -- the original post, when this is a repost
    is_repost     INTEGER NOT NULL DEFAULT 0 CHECK (is_repost IN (0, 1)), -- stays 1 if the original is deleted
    hidden_at     TEXT,                                               -- hidden by career services
    hidden_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_posts_created ON posts(created_at);
CREATE INDEX idx_posts_author ON posts(author_id, created_at);

-- one reaction per person per post; changing it replaces the type
CREATE TABLE reactions (
    post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type       TEXT NOT NULL CHECK (type IN ('like', 'congrats', 'support', 'helpful', 'inspiring')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (post_id, user_id)
);

CREATE TABLE comments (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    author_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body       TEXT NOT NULL,
    hidden_at  TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_comments_post ON comments(post_id, created_at);

-- in-app notifications (reactions, comments, and later connections, jobs, mentorship, ...)
CREATE TABLE notifications (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type        TEXT NOT NULL,
    actor_id    INTEGER REFERENCES users(id) ON DELETE CASCADE,
    entity_type TEXT NOT NULL DEFAULT '',
    entity_id   INTEGER,
    data        TEXT NOT NULL DEFAULT '{}',          -- JSON with extra details for the message
    read_at     TEXT,
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_notifications_user ON notifications(user_id, created_at);

-- what members report to career services; later phases add jobs, people and messages as targets
CREATE TABLE reports (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_type TEXT NOT NULL CHECK (target_type IN ('post', 'comment', 'job', 'user', 'message')),
    target_id   INTEGER NOT NULL,
    reason      TEXT NOT NULL,
    details     TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'kept', 'removed')),
    handled_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
    handled_at  TEXT,
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (reporter_id, target_type, target_id)
);
CREATE INDEX idx_reports_status ON reports(status, created_at);
