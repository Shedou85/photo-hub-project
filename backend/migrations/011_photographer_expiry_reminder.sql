-- When the photographer was reminded that the link of a collection (`expiresAt`) is about to stop
-- working and the client has not finished. NULL means not reminded yet.
-- Adds a column only; existing data is unchanged. Run before uploading the backend that uses it.

ALTER TABLE `Collection`
  ADD COLUMN `photographerReminderSentAt` DATETIME(3) NULL;
