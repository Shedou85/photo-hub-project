-- What became of the last email with the link that was sent to the client of a collection, for its
-- current stage. NULL means that none was sent, or that it was before these columns existed.
-- Adds columns only; existing data is unchanged. Run before uploading the backend that uses them.

ALTER TABLE `Collection`
  ADD COLUMN `clientEmailStatus` ENUM('SENDING', 'SENT', 'FAILED', 'LIMIT') NULL,
  ADD COLUMN `clientEmailAt` DATETIME(3) NULL,
  ADD COLUMN `clientEmailTo` VARCHAR(191) NULL;
