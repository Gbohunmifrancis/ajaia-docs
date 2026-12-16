-- Version history: snapshots of earlier document states (the live row is always "current").
CREATE TABLE document_versions (
  id          TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  version     INTEGER NOT NULL,          -- documents.version this snapshot captured
  title       TEXT NOT NULL,
  content     TEXT NOT NULL,
  plain_text  TEXT NOT NULL,
  created_at  TEXT NOT NULL,             -- when this state was produced
  created_by  TEXT REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (document_id, version)
);
CREATE INDEX idx_versions_doc ON document_versions(document_id, version DESC);

-- Who has a document open right now (heartbeat every few seconds).
CREATE TABLE presence (
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_seen   TEXT NOT NULL,
  PRIMARY KEY (document_id, user_id)
);

-- Comment threads. Roots are anchored in the document HTML by <span data-comment-id>;
-- replies point at their root.
CREATE TABLE comments (
  id          TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  parent_id   TEXT REFERENCES comments(id) ON DELETE CASCADE,
  author_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body        TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
  quote       TEXT,                      -- the text selected when the thread started
  created_at  TEXT NOT NULL,
  resolved_at TEXT,
  resolved_by TEXT REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX idx_comments_doc ON comments(document_id, created_at);

-- Failed sign-ins, for rate limiting.
CREATE TABLE login_attempts (
  email        TEXT NOT NULL COLLATE NOCASE,
  attempted_at TEXT NOT NULL
);
CREATE INDEX idx_login_attempts ON login_attempts(email, attempted_at);
