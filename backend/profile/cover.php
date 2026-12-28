<?php
/**
 * POST /profile/cover — upload an own cover photo for the public profile (file field: cover)
 *
 * It replaces the cover used until now and takes effect at once. Another choice is saved
 * with PATCH /profile/public, which also deletes the uploaded photo.
 * Answers { cover } as in GET /profile/public. Errors carry a code that the frontend translates.
 */

require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../utils.php';
require_once __DIR__ . '/../helpers/session.php';
require_once __DIR__ . '/../helpers/profile-cover.php';

const COVER_MAX_BYTES = 20 * 1024 * 1024;

header('Content-Type: application/json');

function failCover(int $status, string $code): never {
    http_response_code($status);
    echo json_encode(['error' => $code]);
    exit;
}

if (!startSessionWithTimeout() || !isset($_SESSION['user_id'])) {
    failCover(401, 'Not authenticated');
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    failCover(405, 'Method not allowed');
}

$userId = $_SESSION['user_id'];
$large = null;
$small = null;

try {
    $file = $_FILES['cover'] ?? null;
    if (!$file || $file['error'] !== UPLOAD_ERR_OK || $file['size'] > COVER_MAX_BYTES) {
        failCover(400, 'COVER_FILE_INVALID');
    }

    // Always re-encoded, which also drops the location and other camera data
    $mimeType = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
    $large = generateThumbnail($file['tmp_name'], $mimeType, COVER_WIDTH);
    $small = $large !== null ? generateThumbnail($large, 'image/jpeg', COVER_SMALL_WIDTH) : null;
    if ($small === null) {
        if ($large !== null) {
            @unlink($large);
        }
        failCover(400, 'COVER_FILE_INVALID');
    }

    $pdo = getDbConnection();
    $stmt = $pdo->prepare('SELECT coverPath FROM `User` WHERE id = ? LIMIT 1');
    $stmt->execute([$userId]);
    $oldPath = $stmt->fetchColumn();

    // A new name every time, because browsers keep showing the old file otherwise
    $path = "users/{$userId}/cover/" . bin2hex(random_bytes(8)) . '.jpg';
    r2Upload($large, $path, 'image/jpeg');
    r2Upload($small, coverSmallKey($path), 'image/jpeg');

    $pdo->prepare(
        'UPDATE `User` SET coverPath = ?, coverPhotoId = NULL, coverFocusX = NULL, coverFocusY = NULL, updatedAt = ? WHERE id = ?'
    )->execute([$path, date('Y-m-d H:i:s.v'), $userId]);
    if ($oldPath) {
        deleteUploadedCover($oldPath);
    }

    echo json_encode(['status' => 'OK', 'cover' => coverSettings($pdo, [
        'id' => $userId, 'coverPath' => $path, 'coverPhotoId' => null, 'coverFocusX' => null, 'coverFocusY' => null,
    ])]);

} catch (Throwable $e) {
    error_log('Cover error: ' . $e->getMessage());
    failCover(500, 'Server error');
} finally {
    foreach ([$large, $small] as $temporary) {
        if ($temporary) {
            @unlink($temporary);
        }
    }
}
