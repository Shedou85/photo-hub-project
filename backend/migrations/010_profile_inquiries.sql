-- Whether the public profile has an inquiry form. Inquiries are emailed, not stored.
-- Adds a column only; existing data is unchanged.

ALTER TABLE `User`
  ADD COLUMN `inquiriesEnabled` BOOLEAN NOT NULL DEFAULT true;
