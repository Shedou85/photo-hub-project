-- Own cover photo for the public profile, and the point of the cover that must stay visible
-- when it is cropped (percent from the left and top; NULL means the default position).
-- Adds columns only; existing data is unchanged.

ALTER TABLE `User`
  ADD COLUMN `coverPath`   VARCHAR(191)     NULL,
  ADD COLUMN `coverFocusX` TINYINT UNSIGNED NULL,
  ADD COLUMN `coverFocusY` TINYINT UNSIGNED NULL;
