-- Public photographer profiles. Adds columns only; existing data is unchanged.

ALTER TABLE `User`
  ADD COLUMN `username`        VARCHAR(50)  NULL,
  ADD COLUMN `isProfilePublic` BOOLEAN      NOT NULL DEFAULT false,
  ADD COLUMN `profileTagline`  VARCHAR(160) NULL,
  ADD COLUMN `specialties`     VARCHAR(255) NULL,
  ADD COLUMN `location`        VARCHAR(120) NULL,
  ADD COLUMN `instagramUrl`    VARCHAR(191) NULL,
  ADD UNIQUE KEY `User_username_key` (`username`);

ALTER TABLE `Collection`
  ADD COLUMN `isPublicPortfolio` BOOLEAN      NOT NULL DEFAULT false,
  ADD COLUMN `portfolioTitle`    VARCHAR(120) NULL;
