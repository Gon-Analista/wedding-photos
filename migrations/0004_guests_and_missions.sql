-- Un invitado por dispositivo. El nombre es el que escribe al entrar.
CREATE TABLE guests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
INSERT INTO guests (device, name, created_at) SELECT owner, MAX(name), MIN(created_at) FROM photos GROUP BY owner;

-- Reto con el que se subió la foto, si lo hubo
ALTER TABLE photos ADD COLUMN mission TEXT;
CREATE INDEX photos_owner ON photos (owner);
