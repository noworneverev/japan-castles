-- Meijo Techo (Japan Castles) — D1 Binary Photo Store Schema
-- Free tier friendly: 1-row O(1) quota tracking + indexed owner/castle cleanup + dedupe

CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,
  owner_uid TEXT NOT NULL,
  castle_id INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('travel', 'gojoin', 'stamp')),
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/webp', 'image/jpeg', 'image/png')),
  size_bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  data BLOB NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_photos_owner_castle
  ON photos (owner_uid, castle_id);

CREATE INDEX IF NOT EXISTS idx_photos_owner_created
  ON photos (owner_uid, created_at);

CREATE INDEX IF NOT EXISTS idx_photos_dedupe
  ON photos (owner_uid, castle_id, kind, sha256);

CREATE TABLE IF NOT EXISTS db_stats (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  total_bytes INTEGER NOT NULL DEFAULT 0,
  photo_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO db_stats (id, total_bytes, photo_count, updated_at)
VALUES (1, 0, 0, '2026-12-20T00:00:00.000Z');
