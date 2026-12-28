<?php
/**
 * Public photographer profile. No authentication.
 *
 * GET /u/{username}                          — profile and its public collections
 * GET /u/{username}/{collectionId}           — photos of one public collection
 * GET /u/{username}/{collectionId}/{photoId} — redirect to a reduced-size photo;
 *     with ?grid it never waits and may redirect to the small thumbnail instead
 *
 * Everything that is not public answers 404, so nobody can tell whether it exists.
 * Never return client data, collection names, file names, the account email or the plan
 * from here. contactEmail and contactPhone are what the photographer typed in to be public.
 */

require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../utils.php';
require_once __DIR__ . '/../helpers/r2.php';
require_once __DIR__ . '/../helpers/portfolio-preview.php';
require_once __DIR__ . '/../helpers/profile-fields.php';
require_once __DIR__ . '/../helpers/profile-cover.php';

// Photos per collection on the profile page: the opening photo and an album spread
const PROFILE_PHOTOS_PER_COLLECTION = 4;

header('Content-Type: application/json');

function publicNotFound(): never {
    http_response_code(404);
    echo json_encode(['error' => 'Not found']);
    exit;
}

function publicPhoto(array $photo): array {
    return [
        'id' => $photo['id'],
        'thumbnailUrl' => $photo['thumbnailPath'] ? r2GetUrl($photo['thumbnailPath']) : null,
        'lqip' => $photo['lqip'],
    ];
}

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    http_response_code(405);
    echo json_encode(['error' => 'Method Not Allowed']);
    exit;
}

$parts = parseRouteParts();
$username = strtolower($parts[1] ?? '');
$collectionId = $parts[2] ?? null;
$photoId = $parts[3] ?? null;

if ($username === '' || count($parts) > 4) {
    publicNotFound();
}

try {
    $pdo = getDbConnection();

    $stmt = $pdo->prepare(
        "SELECT id, name, username, bio, profileTagline, specialties, location, websiteUrl,
                instagramUrl, facebookUrl, contactEmail, contactPhone, inquiriesEnabled, languages, sessionTypes,
                portraitPath, coverPath, coverPhotoId, coverFocusX, coverFocusY, brandingColor, brandingLogoUrl, brandingSettings, plan
         FROM `User`
         WHERE username = ? AND isProfilePublic = 1 AND status = 'ACTIVE' LIMIT 1"
    );
    $stmt->execute([$username]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$user) {
        publicNotFound();
    }

    $branding = [
        'accentColor' => $user['brandingColor'],
        'fontFamily' => json_decode((string) $user['brandingSettings'], true)['fontFamily'] ?? null,
    ];

    if ($collectionId === null) {
        $stmt = $pdo->prepare(
            "SELECT * FROM (
                 SELECT c.id AS collectionId, c.portfolioTitle, c.createdAt, e.id, e.thumbnailPath, e.lqip,
                        COUNT(*) OVER (PARTITION BY c.id) AS photoCount,
                        ROW_NUMBER() OVER (PARTITION BY c.id ORDER BY e.filename, e.id) AS position
                 FROM `Collection` c
                 JOIN `EditedPhoto` e ON e.collectionId = c.id
                 WHERE c.userId = ? AND c.isPublicPortfolio = 1 AND c.status IN ('DELIVERED', 'DOWNLOADED')
             ) photos
             WHERE position <= " . PROFILE_PHOTOS_PER_COLLECTION . "
             ORDER BY createdAt DESC, collectionId, position"
        );
        $stmt->execute([$user['id']]);

        $collections = [];
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $id = $row['collectionId'];
            $collections[$id] ??= [
                'id' => $id,
                'title' => $row['portfolioTitle'],
                'photoCount' => (int) $row['photoCount'],
                'photos' => [],
            ];
            $collections[$id]['photos'][] = publicPhoto($row);
        }

        $cover = null;
        if ($user['coverPath']) {
            $cover = [
                'imageUrl' => r2GetUrl($user['coverPath']),
                'smallUrl' => r2GetUrl(coverSmallKey($user['coverPath'])),
            ];
        } elseif ($user['coverPhotoId'] && $photo = findCoverPhoto($pdo, $user['coverPhotoId'], $user['id'], true)) {
            $cover = [
                'collectionId' => $photo['collectionId'],
                'title' => $photo['portfolioTitle'],
                'photo' => publicPhoto($photo),
            ];
        }

        $showLogo = (UNLIMITED_ACCESS || $user['plan'] === 'PRO') && !empty($user['brandingLogoUrl']);
        echo json_encode([
            'status' => 'OK',
            'profile' => [
                'name' => $user['name'],
                'username' => $user['username'],
                'bio' => $user['bio'],
                'tagline' => $user['profileTagline'],
                'sessionTypes' => readSessionTypes($user['sessionTypes'], $user['specialties']),
                'languages' => readLanguages($user['languages']),
                'portraitUrl' => $user['portraitPath'] ? r2GetUrl($user['portraitPath']) : null,
                'location' => $user['location'],
                'websiteUrl' => $user['websiteUrl'],
                'instagramUrl' => $user['instagramUrl'],
                'facebookUrl' => $user['facebookUrl'],
                'contactEmail' => $user['contactEmail'],
                'contactPhone' => $user['contactPhone'],
                'inquiriesEnabled' => (bool) $user['inquiriesEnabled'],
                'logoUrl' => $showLogo ? r2GetUrl($user['brandingLogoUrl']) : null,
            ] + $branding,
            // Null when none was chosen or its collection is no longer public
            'cover' => $cover ? $cover + ['focus' => readCoverFocus($user)] : null,
            'collections' => array_values($collections),
        ]);
        exit;
    }

    $stmt = $pdo->prepare(
        "SELECT id, portfolioTitle FROM `Collection`
         WHERE id = ? AND userId = ? AND isPublicPortfolio = 1 AND status IN ('DELIVERED', 'DOWNLOADED') LIMIT 1"
    );
    $stmt->execute([$collectionId, $user['id']]);
    $collection = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$collection) {
        publicNotFound();
    }

    if ($photoId === null) {
        $stmt = $pdo->prepare('SELECT id, thumbnailPath, lqip FROM `EditedPhoto` WHERE collectionId = ? ORDER BY filename, id');
        $stmt->execute([$collection['id']]);

        // Previews that already exist are linked directly, so opening a gallery
        // does not cost one PHP request per photo
        try {
            $existing = array_flip(r2ListKeys(dirname(portfolioPreviewKey($collection['id'], 'x')) . '/'));
        } catch (Throwable $e) {
            error_log('Portfolio preview list failed: ' . $e->getMessage());
            $existing = [];
        }
        $photos = array_map(function (array $photo) use ($collection, $existing) {
            $key = portfolioPreviewKey($collection['id'], $photo['id']);
            return publicPhoto($photo) + ['previewUrl' => isset($existing[$key]) ? r2GetUrl($key) : null];
        }, $stmt->fetchAll(PDO::FETCH_ASSOC));

        echo json_encode([
            'status' => 'OK',
            'photographer' => ['name' => $user['name'], 'username' => $user['username']] + $branding,
            'collection' => ['id' => $collection['id'], 'title' => $collection['portfolioTitle'], 'photos' => $photos],
        ]);
        exit;
    }

    $stmt = $pdo->prepare('SELECT id, storagePath, thumbnailPath FROM `EditedPhoto` WHERE id = ? AND collectionId = ? LIMIT 1');
    $stmt->execute([$photoId, $collection['id']]);
    $photo = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$photo) {
        publicNotFound();
    }

    $key = ensurePortfolioPreview($collection['id'], $photo, !isset($_GET['grid']));
    if ($key === null && !$photo['thumbnailPath']) {
        publicNotFound();
    }

    header_remove('Content-Type');
    // The thumbnail is only a stand-in, so it must not be remembered
    header('Cache-Control: ' . ($key !== null ? 'public, max-age=3600' : 'no-store'));
    header('Location: ' . r2GetUrl($key ?? $photo['thumbnailPath']), true, 302);

} catch (Throwable $e) {
    error_log('Public profile error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'Server error']);
}
