ALTER TABLE photos ADD COLUMN likes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE photos ADD COLUMN liked_at INTEGER;
CREATE INDEX photos_liked ON photos (liked_at) WHERE liked_at IS NOT NULL;
CREATE INDEX photos_top ON photos (likes DESC) WHERE likes > 0;

-- Un corazón por dispositivo y foto. El total vive en photos.likes para no contarlo en cada lectura.
CREATE TABLE likes (
  photo_id INTEGER NOT NULL REFERENCES photos (id),
  device TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (photo_id, device)
) WITHOUT ROWID;

CREATE TRIGGER like_added AFTER INSERT ON likes
BEGIN
  UPDATE photos SET likes = likes + 1, liked_at = NEW.at WHERE id = NEW.photo_id;
END;

CREATE TRIGGER like_removed AFTER DELETE ON likes
BEGIN
  UPDATE photos SET likes = likes - 1, liked_at = CAST(unixepoch('subsec') * 1000 AS INTEGER) WHERE id = OLD.photo_id;
END;

CREATE TABLE wishes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX wishes_owner ON wishes (owner);
