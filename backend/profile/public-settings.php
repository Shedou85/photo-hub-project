<?php
/**
 * GET   /profile/public — the logged-in photographer's public profile settings
 * PATCH /profile/public — save them (the whole form is sent every time)
 *
 * Errors carry a code (e.g. USERNAME_TAKEN) that the frontend translates.
 */

require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../helpers/session.php';
require_once __DIR__ . '/../helpers/username.php';

header('Content-Type: application/json');

function failPublicProfile(int $status, string $code): never {
    http_response_code($status);
    echo json_encode(['error' => $code]);
    exit;
}

/**
 * Trimmed text of a form field; null when empty, 400 when too long.
 */
function publicProfileText(array $data, string $field, int $maxLength): ?string {
    $value = $data[$field] ?? '';
    if (!is_string($value) || mb_strlen(trim($value)) > $maxLength) {
        failPublicProfile(400, 'FIELD_TOO_LONG');
    }
    return trim($value) !== '' ? trim($value) : null;
}

if (!startSessionWithTimeout() || !isset($_SESSION['user_id'])) {
    failPublicProfile(401, 'Not authenticated');
}

$userId = $_SESSION['user_id'];
$method = $_SERVER['REQUEST_METHOD'];

if (!in_array($method, ['GET', 'PATCH'], true)) {
    failPublicProfile(405, 'Method not allowed');
}

try {
    $pdo = getDbConnection();

    if ($method === 'PATCH') {
        $data = json_decode(file_get_contents('php://input'), true);
        if (!is_array($data)) {
            failPublicProfile(400, 'No data provided');
        }

        $isPublic = ($data['isProfilePublic'] ?? false) === true;
        $username = publicProfileText($data, 'username', 50);
        $username = $username !== null ? strtolower($username) : null;

        if ($username === null && $isPublic) {
            failPublicProfile(400, 'USERNAME_REQUIRED');
        }
        if ($username !== null) {
            if (!isUsernameValid($username)) {
                failPublicProfile(400, 'USERNAME_INVALID');
            }
            if (isUsernameReserved($username) || !isUsernameAvailable($pdo, $username, $userId)) {
                failPublicProfile(409, 'USERNAME_TAKEN');
            }
        }

        // Only http(s) links: these are rendered as href on a public page
        $websiteUrl = publicProfileText($data, 'websiteUrl', 191);
        if ($websiteUrl !== null
            && (!preg_match('#^https?://#i', $websiteUrl) || !filter_var($websiteUrl, FILTER_VALIDATE_URL))) {
            failPublicProfile(400, 'WEBSITE_INVALID');
        }
        $instagramUrl = publicProfileText($data, 'instagramUrl', 191);
        if ($instagramUrl !== null && !preg_match('#^https://(www\.)?instagram\.com/[A-Za-z0-9._]+/?$#', $instagramUrl)) {
            failPublicProfile(400, 'INSTAGRAM_INVALID');
        }

        $stmt = $pdo->prepare(
            'UPDATE `User`
             SET username = ?, isProfilePublic = ?, profileTagline = ?, specialties = ?,
                 location = ?, websiteUrl = ?, instagramUrl = ?, updatedAt = ?
             WHERE id = ?'
        );
        try {
            $stmt->execute([
                $username,
                $isPublic ? 1 : 0,
                publicProfileText($data, 'profileTagline', 160),
                publicProfileText($data, 'specialties', 255),
                publicProfileText($data, 'location', 120),
                $websiteUrl,
                $instagramUrl,
                date('Y-m-d H:i:s.v'),
                $userId,
            ]);
        } catch (PDOException $e) {
            // Two people saved the same username at the same moment
            if ($e->getCode() === '23000') {
                failPublicProfile(409, 'USERNAME_TAKEN');
            }
            throw $e;
        }
    }

    $stmt = $pdo->prepare(
        'SELECT name, username, isProfilePublic, profileTagline, specialties, location, websiteUrl, instagramUrl
         FROM `User` WHERE id = ? LIMIT 1'
    );
    $stmt->execute([$userId]);
    $profile = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$profile) {
        failPublicProfile(404, 'User not found');
    }

    $profile['isProfilePublic'] = (bool) $profile['isProfilePublic'];
    $profile['suggestedUsername'] = $profile['username']
        ?? generateUniqueUsername($pdo, (string) $profile['name'], $userId);
    unset($profile['name']);

    echo json_encode(['status' => 'OK', 'profile' => $profile]);

} catch (Throwable $e) {
    error_log('Public profile settings error: ' . $e->getMessage());
    failPublicProfile(500, 'Server error');
}
