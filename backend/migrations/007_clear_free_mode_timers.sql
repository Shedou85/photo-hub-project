-- Clears the archive and deletion dates that were set while everybody used the service for free.
-- Without this, those collections and originals would be deleted as soon as paid plans are on.
-- Changes dates only; no collection or photo is touched.

UPDATE `Collection`
SET `autoArchiveAt` = NULL, `originalsCleanupAt` = NULL, `deleteAt` = NULL
WHERE `autoArchiveAt` IS NOT NULL OR `originalsCleanupAt` IS NOT NULL OR `deleteAt` IS NOT NULL;
