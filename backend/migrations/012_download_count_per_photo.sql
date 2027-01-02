-- Lets every photo downloaded by itself count. The old key left out the photo, so all single photos
-- that one visitor downloaded within an hour counted as one.
-- Changes an index only; existing rows are kept. Works with the old and the new backend.

ALTER TABLE `Download`
  DROP INDEX `Download_deduplication_key`,
  ADD UNIQUE KEY `Download_deduplication_key` (`collectionId`, `downloadType`, `sessionId`, `downloadedAt`, `photoId`);
