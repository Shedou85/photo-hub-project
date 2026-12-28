-- Language of the emails: `User`.`locale` for the account owner, `Collection`.`clientLocale`
-- for the client of a collection. NULL means not known yet.
-- Adds columns only; existing data is unchanged. Run before uploading the backend that uses them.

ALTER TABLE `User`
  ADD COLUMN `locale` VARCHAR(5) NULL;

ALTER TABLE `Collection`
  ADD COLUMN `clientLocale` VARCHAR(5) NULL;
