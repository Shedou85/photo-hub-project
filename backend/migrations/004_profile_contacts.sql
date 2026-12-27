-- Contacts, session types and portrait for public photographer profiles,
-- and collections made only for the profile.
-- Adds columns only; existing data is unchanged.

ALTER TABLE `User`
  ADD COLUMN `contactEmail` VARCHAR(191) NULL,
  ADD COLUMN `contactPhone` VARCHAR(30)  NULL,
  ADD COLUMN `facebookUrl`  VARCHAR(191) NULL,
  ADD COLUMN `languages`    VARCHAR(60)  NULL,
  ADD COLUMN `sessionTypes` TEXT         NULL,
  ADD COLUMN `portraitPath` VARCHAR(191) NULL;

-- Finished collections uploaded straight for the public profile, without a client.
ALTER TABLE `Collection`
  ADD COLUMN `isPortfolioOnly` BOOLEAN NOT NULL DEFAULT false;
