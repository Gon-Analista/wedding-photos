CREATE TABLE photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uid TEXT NOT NULL UNIQUE,
  owner TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  bytes INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX photos_deleted ON photos (deleted_at) WHERE deleted_at IS NOT NULL;

-- Totales precalculados: sumar toda la tabla en cada subida gastaría el límite de lecturas de D1.
CREATE TABLE event (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  photos INTEGER NOT NULL DEFAULT 0,
  bytes INTEGER NOT NULL DEFAULT 0,
  uploads_open INTEGER NOT NULL DEFAULT 1
);
INSERT INTO event (id) VALUES (1);

CREATE TRIGGER photo_added AFTER INSERT ON photos
BEGIN
  UPDATE event SET photos = photos + 1, bytes = bytes + NEW.bytes WHERE id = 1;
END;

CREATE TRIGGER photo_removed AFTER UPDATE OF deleted_at ON photos
WHEN OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL
BEGIN
  UPDATE event SET photos = photos - 1, bytes = bytes - OLD.bytes WHERE id = 1;
END;
