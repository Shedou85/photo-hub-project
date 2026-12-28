<?php
/**
 * GET   /profile/public — everything on the photographer's public profile, and the
 *                         delivered collections that can be shown on it
 * PATCH /profile/public — save the profile; fields that are not sent stay as they are
 *
 * Errors carry a code (e.g. USERNAME_TAKEN) that the frontend translates.
 */

require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../helpers/session.php';
require_once __DIR__ . '/../helpers/username.php';
require_once __DIR__ . '/../helpers/profile-fields.php';
require_once __DIR__ . '/../helpers/profile-cover.php';
require_once __DIR__ . '/../helpers/r2.php';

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

/**
 * Session types from the form as JSON, without the rows left empty.
 */
function publicProfileSessionTypes(mixed $rows): string {
    if (!is_array($rows)) {
        failPublicProfile(400, 'FIELD_TOO_LONG');
    }
    $types = [];
    foreach ($rows as $row) {
        $row = is_array($row) ? $row : [];
        $title = publicProfileText($row, 'title', 80);
        $description = publicProfileText($row, 'description', 300);
        if ($title === null && $description === null) {
            continue;
        }
        if ($title === null) {
            failPublicProfile(400, 'SESSION_TITLE_REQUIRED');
        }
        $types[] = ['title' => $title, 'description' => $description ?? ''];
    }
    if (count($types) > MAX_SESSION_TYPES) {
        failPublicProfile(400, 'TOO_MANY_SESSIONS');
    }
    return json_encode($types, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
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

        $columns = ['username' => $username, 'isProfilePublic' => $isPublic ? 1 : 0];

        foreach (['name' => 100, 'bio' => 1000, 'profileTagline' => 160, 'location' => 120] as $field => $maxLength) {
            if (array_key_exists($field, $data)) {
                $columns[$field] = publicProfileText($data, $field, $maxLength);
            }
        }
        if (array_key_exists('name', $data) && $columns['name'] === null) {
            failPublicProfile(400, 'NAME_REQUIRED');
        }

        // Each function returns the value to store, or null when it cannot be used
        $contacts = [
            'websiteUrl' => ['normalizeWebsiteUrl', 'WEBSITE_INVALID'],
            'instagramUrl' => ['normalizeInstagramUrl', 'INSTAGRAM_INVALID'],
            'facebookUrl' => ['normalizeFacebookUrl', 'FACEBOOK_INVALID'],
            'contactEmail' => [fn(string $value) => filter_var($value, FILTER_VALIDATE_EMAIL) ?: null, 'EMAIL_INVALID'],
            'contactPhone' => [fn(string $value) => isPhoneValid($value) ? $value : null, 'PHONE_INVALID'],
        ];
        foreach ($contacts as $field => [$normalize, $errorCode]) {
            if (!array_key_exists($field, $data)) {
                continue;
            }
            $value = publicProfileText($data, $field, $field === 'contactPhone' ? 30 : 500);
            $columns[$field] = $value !== null ? $normalize($value) : null;
            if ($value !== null && ($columns[$field] === null || strlen($columns[$field]) > 191)) {
                failPublicProfile(400, $errorCode);
            }
        }

        if (array_key_exists('inquiriesEnabled', $data)) {
            $columns['inquiriesEnabled'] = $data['inquiriesEnabled'] === true ? 1 : 0;
        }
        if (array_key_exists('languages', $data)) {
            $chosen = is_array($data['languages']) ? $data['languages'] : [];
            $columns['languages'] = implode(',', array_intersect(PROFILE_LANGUAGES, $chosen)) ?: null;
        }
        if (array_key_exists('sessionTypes', $data)) {
            $columns['sessionTypes'] = publicProfileSessionTypes($data['sessionTypes']);
        }
        if (array_key_exists('coverPhotoId', $data)) {
            $columns['coverPhotoId'] = publicProfileText($data, 'coverPhotoId', 191);
            // Whether its collection is public is checked when the page is shown
            if ($columns['coverPhotoId'] !== null && findCoverPhoto($pdo, $columns['coverPhotoId'], $userId) === null) {
                failPublicProfile(400, 'COVER_INVALID');
            }
        }
        if (array_key_exists('coverFocus', $data)) {
            $focus = $data['coverFocus'];
            foreach (['x' => 'coverFocusX', 'y' => 'coverFocusY'] as $axis => $column) {
                $columns[$column] = is_array($focus) ? min(100, max(0, (int) ($focus[$axis] ?? 50))) : null;
            }
        }
        // The uploaded cover goes when another one is chosen
        $unusedCover = null;
        if (isset($columns['coverPhotoId']) || ($data['coverUpload'] ?? null) === false) {
            $stmt = $pdo->prepare('SELECT coverPath FROM `User` WHERE id = ? LIMIT 1');
            $stmt->execute([$userId]);
            $unusedCover = $stmt->fetchColumn() ?: null;
            $columns['coverPath'] = null;
        }

        $columns['updatedAt'] = date('Y-m-d H:i:s.v');
        $assignments = implode(', ', array_map(fn(string $column) => "`{$column}` = ?", array_keys($columns)));
        try {
            $pdo->prepare("UPDATE `User` SET {$assignments} WHERE id = ?")
                ->execute([...array_values($columns), $userId]);
        } catch (PDOException $e) {
            // Two people saved the same username at the same moment
            if ($e->getCode() === '23000') {
                failPublicProfile(409, 'USERNAME_TAKEN');
            }
            throw $e;
        }
        if ($unusedCover !== null) {
            deleteUploadedCover($unusedCover);
        }
    }

    $stmt = $pdo->prepare(
        'SELECT id, name, bio, username, isProfilePublic, profileTagline, specialties, location, websiteUrl,
                instagramUrl, facebookUrl, contactEmail, contactPhone, inquiriesEnabled, languages, sessionTypes, portraitPath,
                coverPath, coverPhotoId, coverFocusX, coverFocusY
         FROM `User` WHERE id = ? LIMIT 1'
    );
    $stmt->execute([$userId]);
    $profile = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$profile) {
        failPublicProfile(404, 'User not found');
    }

    $profile['isProfilePublic'] = (bool) $profile['isProfilePublic'];
    $profile['inquiriesEnabled'] = (bool) $profile['inquiriesEnabled'];
    $profile['suggestedUsername'] = $profile['username']
        ?? generateUniqueUsername($pdo, (string) $profile['name'], $userId);
    $profile['languages'] = readLanguages($profile['languages']);
    $profile['sessionTypes'] = readSessionTypes($profile['sessionTypes'], $profile['specialties']);
    $profile['portraitUrl'] = $profile['portraitPath'] ? r2GetUrl($profile['portraitPath']) : null;
    $profile['cover'] = coverSettings($pdo, $profile);
    unset(
        $profile['id'], $profile['specialties'], $profile['portraitPath'],
        $profile['coverPath'], $profile['coverPhotoId'], $profile['coverFocusX'], $profile['coverFocusY']
    );

    $stmt = $pdo->prepare(
        "SELECT c.id, c.name, c.isPublicPortfolio, c.portfolioTitle, COUNT(e.id) AS photoCount,
                (SELECT f.thumbnailPath FROM `EditedPhoto` f
                 WHERE f.collectionId = c.id ORDER BY f.filename, f.id LIMIT 1) AS thumbnailPath
         FROM `Collection` c
         JOIN `EditedPhoto` e ON e.collectionId = c.id
         WHERE c.userId = ? AND c.status IN ('DELIVERED', 'DOWNLOADED')
         GROUP BY c.id, c.name, c.isPublicPortfolio, c.portfolioTitle, c.createdAt
         ORDER BY c.createdAt DESC, c.id"
    );
    $stmt->execute([$userId]);
    $collections = array_map(fn(array $row) => [
        'id' => $row['id'],
        'name' => $row['name'],
        'isPublic' => (bool) $row['isPublicPortfolio'],
        'title' => $row['portfolioTitle'] ?? '',
        'photoCount' => (int) $row['photoCount'],
        'thumbnailUrl' => $row['thumbnailPath'] ? r2GetUrl($row['thumbnailPath']) : null,
    ], $stmt->fetchAll(PDO::FETCH_ASSOC));

    echo json_encode(['status' => 'OK', 'profile' => $profile, 'collections' => $collections]);

} catch (Throwable $e) {
    error_log('Public profile settings error: ' . $e->getMessage());
    failPublicProfile(500, 'Server error');
}
