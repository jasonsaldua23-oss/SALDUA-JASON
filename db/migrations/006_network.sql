-- Connections between alumni: a request, then (once accepted) a connection.
-- Declining or withdrawing a request deletes it, so a new request can be sent later.
CREATE TABLE connections (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    addressee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
    created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    responded_at TEXT,
    CHECK (requester_id <> addressee_id)
);
-- one connection (or request) per pair, whoever asked first
CREATE UNIQUE INDEX idx_connections_pair ON connections(MIN(requester_id, addressee_id), MAX(requester_id, addressee_id));
CREATE INDEX idx_connections_addressee ON connections(addressee_id, status);
CREATE INDEX idx_connections_requester ON connections(requester_id, status);
