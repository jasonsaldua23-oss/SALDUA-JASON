-- Link previews for posts: the title, site name and description of a shared web page, shown as a card.
-- The server fetches the page once in the background after a post is shared (lib/link-preview.ts), keeps the result
-- for 7 days (a failed fetch is tried again after a day), and never loads anything from the other site in members'
-- browsers: no images, scripts or trackers from it.
CREATE TABLE link_previews (
    url         TEXT PRIMARY KEY,
    status      TEXT NOT NULL CHECK (status IN ('ok', 'failed')),
    title       TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    site_name   TEXT NOT NULL DEFAULT '',
    fetched_at  TEXT NOT NULL
);
