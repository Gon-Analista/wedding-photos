-- live: la ven todos · hidden: solo los novios · trash: papelera de los novios · gone: archivo eliminado
ALTER TABLE photos ADD COLUMN state TEXT NOT NULL DEFAULT 'live';
ALTER TABLE photos ADD COLUMN restored_at INTEGER;
UPDATE photos SET state = 'gone' WHERE deleted_at IS NOT NULL;
CREATE INDEX photos_state ON photos (state, id);
CREATE INDEX photos_restored ON photos (restored_at) WHERE restored_at IS NOT NULL;

-- deleted_at pasa a ser "desde cuándo no la ven los invitados". El espacio solo se libera al eliminar el archivo.
DROP TRIGGER photo_removed;
CREATE TRIGGER photo_state AFTER UPDATE OF state ON photos
WHEN OLD.state <> NEW.state
BEGIN
  UPDATE event SET
    photos = photos + (NEW.state = 'live') - (OLD.state = 'live'),
    bytes = bytes - CASE WHEN NEW.state = 'gone' THEN OLD.bytes ELSE 0 END
  WHERE id = 1;
END;
