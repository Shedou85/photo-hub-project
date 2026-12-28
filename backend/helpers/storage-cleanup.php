<?php
// backend/helpers/storage-cleanup.php
//
// Deleting collections and accounts together with their files in R2.

require_once __DIR__ . '/r2.php';
require_once __DIR__ . '/profile-cover.php';

/**
 * Keys of every file that belongs to a collection, including generated copies.
 *
 * @return string[]
 */
function collectionStorageKeys(PDO $pdo, string $collectionId): array {
    $keys = [];

    $stmt = $pdo->prepare('SELECT id, storagePath, thumbnailPath FROM `Photo` WHERE collectionId = ?');
    $stmt->execute([$collectionId]);
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $photo) {
        $keys[] = $photo['storagePath'];
        $keys[] = $photo['thumbnailPath'];
        $keys[] = "collections/{$collectionId}/watermarked/{$photo['id']}_wm.jpg";
        $keys[] = "collections/{$collectionId}/watermarked/{$photo['id']}_wm_full.jpg";
    }

    $stmt = $pdo->prepare('SELECT id, storagePath, thumbnailPath FROM `EditedPhoto` WHERE collectionId = ?');
    $stmt->execute([$collectionId]);
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $photo) {
        $keys[] = $photo['storagePath'];
        $keys[] = $photo['thumbnailPath'];
        $keys[] = portfolioPreviewKey($collectionId, $photo['id']);
    }

    return array_values(array_filter($keys));
}

/** Deletes a collection and its files. Database rows go first, so a page never shows missing photos. */
function deleteCollectionWithFiles(PDO $pdo, string $collectionId): int {
    $keys = collectionStorageKeys($pdo, $collectionId);

    // Clear coverPhotoId to avoid the circular foreign key during the cascade
    $pdo->prepare('UPDATE `Collection` SET coverPhotoId = NULL WHERE id = ?')->execute([$collectionId]);
    $pdo->prepare('DELETE FROM `Collection` WHERE id = ?')->execute([$collectionId]);

    r2DeleteBatch($keys);
    return count($keys);
}

/** Deletes an account, everything it owns and all its files. Cannot be undone. */
function deleteUserWithFiles(PDO $pdo, string $userId): void {
    $keys = [];

    $stmt = $pdo->prepare('SELECT id FROM `Collection` WHERE userId = ?');
    $stmt->execute([$userId]);
    foreach ($stmt->fetchAll(PDO::FETCH_COLUMN) as $collectionId) {
        array_push($keys, ...collectionStorageKeys($pdo, $collectionId));
    }

    $stmt = $pdo->prepare('SELECT brandingLogoUrl, portraitPath, coverPath FROM `User` WHERE id = ? LIMIT 1');
    $stmt->execute([$userId]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);
    if ($user) {
        $keys[] = $user['brandingLogoUrl'];
        $keys[] = $user['portraitPath'];
        if ($user['coverPath']) {
            $keys[] = $user['coverPath'];
            $keys[] = coverSmallKey($user['coverPath']);
        }
    }

    $pdo->prepare('UPDATE `Collection` SET coverPhotoId = NULL WHERE userId = ?')->execute([$userId]);
    $pdo->prepare('DELETE FROM `User` WHERE id = ?')->execute([$userId]);

    r2DeleteBatch(array_values(array_filter($keys)));
}
