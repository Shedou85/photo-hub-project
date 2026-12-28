<?php
// backend/helpers/profile-cover.php
//
// The photo at the top of a public profile. In order of priority: an uploaded one
// (User.coverPath), a photo chosen from a collection (User.coverPhotoId), or neither,
// and then the page shows the newest collection's first photo.

require_once __DIR__ . '/r2.php';

const COVER_WIDTH = 2000;
const COVER_SMALL_WIDTH = 900;

/** Key of the smaller copy of an uploaded cover, used on phones and in the settings. */
function coverSmallKey(string $coverPath): string {
    return preg_replace('/\.jpg$/', '_small.jpg', $coverPath);
}

function deleteUploadedCover(string $coverPath): void {
    r2DeleteBatch([$coverPath, coverSmallKey($coverPath)]);
}

/** @return array{x: int, y: int}|null */
function readCoverFocus(array $user): ?array {
    return $user['coverFocusX'] !== null && $user['coverFocusY'] !== null
        ? ['x' => (int) $user['coverFocusX'], 'y' => (int) $user['coverFocusY']]
        : null;
}

/** The final photo a photographer chose as the cover, or null when it is gone or not theirs. */
function findCoverPhoto(PDO $pdo, string $photoId, string $userId, bool $publicOnly = false): ?array {
    $condition = $publicOnly ? " AND c.isPublicPortfolio = 1 AND c.status IN ('DELIVERED', 'DOWNLOADED')" : '';
    $stmt = $pdo->prepare(
        "SELECT e.id, e.thumbnailPath, e.lqip, c.id AS collectionId, c.portfolioTitle
         FROM `EditedPhoto` e JOIN `Collection` c ON c.id = e.collectionId
         WHERE e.id = ? AND c.userId = ?{$condition} LIMIT 1"
    );
    $stmt->execute([$photoId, $userId]);
    return $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
}

/**
 * The cover as the settings form uses it. An uploaded one has no id.
 *
 * @param array $user  User row with id, coverPath, coverPhotoId, coverFocusX and coverFocusY
 */
function coverSettings(PDO $pdo, array $user): ?array {
    if ($user['coverPath']) {
        return [
            'id' => null,
            'collectionId' => null,
            'thumbnailUrl' => r2GetUrl(coverSmallKey($user['coverPath'])),
            'focus' => readCoverFocus($user),
        ];
    }
    $photo = $user['coverPhotoId'] ? findCoverPhoto($pdo, $user['coverPhotoId'], $user['id']) : null;
    return $photo ? [
        'id' => $photo['id'],
        'collectionId' => $photo['collectionId'],
        'thumbnailUrl' => $photo['thumbnailPath'] ? r2GetUrl($photo['thumbnailPath']) : null,
        'focus' => readCoverFocus($user),
    ] : null;
}
