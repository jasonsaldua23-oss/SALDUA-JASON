-- Event RSVPs: members say they are going or interested; career services sees who is coming (and can download the list).
-- An event can have a number of places; once they are taken, nobody else can say they are going (interested still works).
-- Members going or interested are told when an event's time or place changes, or when it is cancelled.

ALTER TABLE events ADD COLUMN capacity INTEGER CHECK (capacity IS NULL OR capacity > 0);   -- NULL: no limit

CREATE TABLE event_rsvps (
    event_id   INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status     TEXT NOT NULL CHECK (status IN ('going', 'interested')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (event_id, user_id)
);
CREATE INDEX idx_event_rsvps_user ON event_rsvps(user_id);
