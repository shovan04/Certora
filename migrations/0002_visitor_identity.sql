-- No-login visitor identity (plan of 14 December 2026).
-- visitors/sessions/recovery_keys store only hashes of secrets.
-- Existing private tables keep their user_id column but now reference visitors.

CREATE TABLE visitors (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX idx_sessions_visitor ON sessions(visitor_id);

CREATE TABLE recovery_keys (
  visitor_id TEXT PRIMARY KEY REFERENCES visitors(id) ON DELETE CASCADE,
  key_hash TEXT NOT NULL UNIQUE
);

-- Carry existing local rows over to the new identity table.
INSERT INTO visitors (id, created_at)
SELECT id, CAST(strftime('%s', created_at) AS INTEGER) FROM users;

-- Rebuild private tables so ownership points at visitors.
CREATE TABLE templates_new (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  r2_key TEXT NOT NULL,
  page INTEGER NOT NULL,
  width REAL NOT NULL,
  height REAL NOT NULL,
  rotation INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
INSERT INTO templates_new SELECT id, user_id, r2_key, page, width, height, rotation, created_at FROM templates;

CREATE TABLE assets_new (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  r2_key TEXT NOT NULL,
  created_at TEXT NOT NULL
);
INSERT INTO assets_new SELECT id, user_id, kind, name, r2_key, created_at FROM assets;

CREATE TABLE designs_new (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  template_id TEXT NOT NULL REFERENCES templates_new(id) ON DELETE CASCADE,
  elements TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
INSERT INTO designs_new SELECT id, user_id, template_id, elements, updated_at, created_at FROM designs;

CREATE TABLE jobs_new (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  design_snapshot TEXT NOT NULL,
  status TEXT NOT NULL,
  total INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
INSERT INTO jobs_new SELECT id, user_id, design_snapshot, status, total, created_at, expires_at FROM jobs;

CREATE TABLE certificates_new (
  id TEXT PRIMARY KEY NOT NULL,
  job_id TEXT NOT NULL REFERENCES jobs_new(id) ON DELETE CASCADE,
  cert_id TEXT NOT NULL UNIQUE,
  seq INTEGER NOT NULL,
  row_data TEXT NOT NULL,
  status TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  r2_key TEXT,
  error TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);
INSERT INTO certificates_new SELECT id, job_id, cert_id, seq, row_data, status, attempts, r2_key, error, revoked_at, created_at FROM certificates;

-- Drop children before parents so foreign keys stay satisfied.
DROP TABLE certificates;
DROP TABLE jobs;
DROP TABLE designs;
DROP TABLE assets;
DROP TABLE templates;
DROP TABLE users;

ALTER TABLE templates_new RENAME TO templates;
ALTER TABLE assets_new RENAME TO assets;
ALTER TABLE designs_new RENAME TO designs;
ALTER TABLE jobs_new RENAME TO jobs;
ALTER TABLE certificates_new RENAME TO certificates;

CREATE INDEX templates_user_id_idx ON templates (user_id);
CREATE INDEX assets_user_id_idx ON assets (user_id);
CREATE INDEX designs_user_id_idx ON designs (user_id);
CREATE INDEX jobs_user_id_idx ON jobs (user_id);
CREATE INDEX certificates_job_status_idx ON certificates (job_id, status);
