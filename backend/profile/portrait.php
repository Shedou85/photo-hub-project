<?php
/**
 * POST   /profile/portrait — upload the photographer's portrait (file field: portrait)
 * DELETE /profile/portrait — remove it
 *
 * Both answer { portraitUrl }. Errors carry a code that the frontend translates.
 */

require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../utils.php';
require_once __DIR__ . '/../helpers/session.php';
require_once __DIR__ . '/../helpers/r2.php';

const PORTRAIT_WIDTH = 800;
const PORTRAIT_MAX_BYTES = 10 * 1024 * 1024;

header('Content-Type: application/json');

function failPortrait(int $status, string $code): never {
    http_response_code($status);
    echo json_encode(['error' => $code]);
    exit;
}

if (!startSessionWithTimeout() || !isset($_SESSION['user_id'])) {
    failPortrait(401, 'Not authenticated');
}

$userId = $_SESSION['user_id'];
$method = $_SERVER['REQUEST_METHOD'];
if (!in_array($method, ['POST', 'DELETE'], true)) {
    failPortrait(405, 'Method not allowed');
}

try {
    $pdo = getDbConnection();
    $stmt = $pdo->prepare('SELECT portraitPath FROM `User` WHERE id = ? LIMIT 1');
    $stmt->execute([$userId]);
    $oldKey = $stmt->fetchColumn();
    $newKey = null;

    if ($method === 'POST') {
        $file = $_FILES['portrait'] ?? null;
        if (!$file || $file['error'] !== UPLOAD_ERR_OK || $file['size'] > PORTRAIT_MAX_BYTES) {
            failPortrait(400, 'PORTRAIT_INVALID');
        }
        // Always re-encoded, which also drops the location and other camera data
        $mimeType = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
        $resized = generateThumbnail($file['tmp_name'], $mimeType, PORTRAIT_WIDTH);
        if ($resized === null) {
            failPortrait(400, 'PORTRAIT_INVALID');
        }
        try {
            // A new name every time, because browsers keep showing the old file otherwise
            $newKey = "users/{$userId}/portrait/" . bin2hex(random_bytes(8)) . '.jpg';
            r2Upload($resized, $newKey, 'image/jpeg');
        } finally {
            @unlink($resized);
        }
    }

    $pdo->prepare('UPDATE `User` SET portraitPath = ?, updatedAt = ? WHERE id = ?')
        ->execute([$newKey, date('Y-m-d H:i:s.v'), $userId]);
    if ($oldKey) {
        r2Delete($oldKey);
    }

    echo json_encode(['status' => 'OK', 'portraitUrl' => $newKey ? r2GetUrl($newKey) : null]);

} catch (Throwable $e) {
    error_log('Portrait error: ' . $e->getMessage());
    failPortrait(500, 'Server error');
}
