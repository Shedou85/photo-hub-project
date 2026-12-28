-- When the client was reminded that the link of a collection (`expiresAt`) is about to stop
-- working. NULL means not reminded yet.
-- Adds a column only; existing data is unchanged. Run before uploading the backend that uses it.

ALTER TABLE `Collection`
  ADD COLUMN `expiryReminderSentAt` DATETIME(3) NULL;
