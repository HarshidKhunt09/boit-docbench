PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS documents (
  id            TEXT PRIMARY KEY,
  original_name TEXT NOT NULL,
  format        TEXT NOT NULL,
  mime_type     TEXT NOT NULL,
  size_bytes    INTEGER NOT NULL,
  sha256        TEXT NOT NULL,
  page_count    INTEGER NOT NULL,
  char_count    INTEGER NOT NULL,
  chunk_count   INTEGER NOT NULL,
  warnings_json TEXT NOT NULL DEFAULT '[]',
  created_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_documents_created ON documents(created_at);

CREATE TABLE IF NOT EXISTS document_segments (
  id          TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  seq         INTEGER NOT NULL,
  locator     TEXT NOT NULL,
  text        TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_segments_doc ON document_segments(document_id, seq);

CREATE TABLE IF NOT EXISTS chunks (
  id            TEXT PRIMARY KEY,
  document_id   TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  seq           INTEGER NOT NULL,
  locator_start TEXT NOT NULL,
  locator_end   TEXT NOT NULL,
  text          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chunks_doc ON chunks(document_id, seq);

CREATE TABLE IF NOT EXISTS analyses (
  id          TEXT PRIMARY KEY,
  instruction TEXT NOT NULL,
  provider    TEXT NOT NULL,
  model       TEXT NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('completed', 'failed')),
  result_json TEXT,
  error       TEXT,
  duration_ms INTEGER NOT NULL,
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_analyses_created ON analyses(created_at);

CREATE TABLE IF NOT EXISTS analysis_documents (
  analysis_id TEXT NOT NULL REFERENCES analyses(id) ON DELETE CASCADE,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  PRIMARY KEY (analysis_id, document_id)
);

CREATE TABLE IF NOT EXISTS findings (
  id          TEXT PRIMARY KEY,
  analysis_id TEXT NOT NULL REFERENCES analyses(id) ON DELETE CASCADE,
  category    TEXT NOT NULL,
  severity    TEXT NOT NULL,
  kind        TEXT NOT NULL,
  title       TEXT NOT NULL,
  detail      TEXT NOT NULL,
  confidence  REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_findings_analysis ON findings(analysis_id);

-- document_id is nullable: deleting a document keeps past analyses readable.
CREATE TABLE IF NOT EXISTS finding_sources (
  id          TEXT PRIMARY KEY,
  finding_id  TEXT NOT NULL REFERENCES findings(id) ON DELETE CASCADE,
  document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
  locator     TEXT NOT NULL,
  quote       TEXT NOT NULL,
  verified    INTEGER NOT NULL CHECK (verified IN (0, 1))
);
CREATE INDEX IF NOT EXISTS idx_sources_finding ON finding_sources(finding_id);
CREATE INDEX IF NOT EXISTS idx_sources_unverified ON finding_sources(verified);
