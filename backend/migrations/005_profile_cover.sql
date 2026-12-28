-- Photo chosen for the top of the public profile. NULL means the newest collection's first photo.
-- Adds a column only; existing data is unchanged.

ALTER TABLE `User`
  ADD COLUMN `coverPhotoId` VARCHAR(191) NULL;
