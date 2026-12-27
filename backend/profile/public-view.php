<?php
/**
 * Public photographer profile. No authentication.
 *
 * GET /u/{username}                          — profile and its public collections
 * GET /u/{username}/{collectionId}           — photos of one public collection
 * GET /u/{username}/{collectionId}/{photoId} — redirect to a reduced-size photo
 *
 * Everything that is not public answers 404, so nobody can tell whether it exists.
 * Never return client data, collection names, file names, email or plan from here.
 */

require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../utils.php';
require_once __DIR__ . '/../helpers/r2.php';

const PORTFOLIO_PREVIEW_WIDTH = 1600;

header('Content-Type: application/json');

function publicNotFound(): never {
    http_response_code(404);
    echo json_encode(['error' => 'Not found']);
    exit;
}

/**
 * Object key of the photo's preview, created on first view.
 * Falls back to the thumbnail when the preview cannot be made.
 */
function ensurePortfolioPreview(string $collectionId, array $photo): ?string {
    $key = portfolioPreviewKey($collectionId, $photo['id']);
    $source = null;
    $preview = null;

    try {
        if (r2Exists($key)) {
            return $key;
        }
        $source = tempnam(sys_get_temp_dir(), 'pf_');
        file_put_contents($source, r2GetStream($photo['storagePath'])->detach());
        $mimeType = (new finfo(FILEINFO_MIME_TYPE))->file($source);
        $preview = generateThumbnail($source, $mimeType, PORTFOLIO_PREVIEW_WIDTH);
        if ($preview !== null) {
            r2Upload($preview, $key, 'image/jpeg');
            return $key;
        }
    } catch (Throwable $e) {
        error_log('Portfolio preview failed: ' . $e->getMessage());
    } finally {
        foreach ([$source, $preview] as $file) {
            if ($file) {
                @unlink($file);
            }
        }
    }

    return $photo['thumbnailPath'];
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
                instagramUrl, brandingColor, brandingLogoUrl, plan
         FROM `User`
         WHERE username = ? AND isProfilePublic = 1 AND status = 'ACTIVE' LIMIT 1"
    );
    $stmt->execute([$username]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$user) {
        publicNotFound();
    }

    if ($collectionId === null) {
        $stmt = $pdo->prepare(
            "SELECT c.id, c.portfolioTitle AS title,
                    (SELECT COUNT(*) FROM `EditedPhoto` e WHERE e.collectionId = c.id) AS photoCount,
                    (SELECT e.thumbnailPath FROM `EditedPhoto` e
                     WHERE e.collectionId = c.id AND e.thumbnailPath IS NOT NULL
                     ORDER BY e.filename LIMIT 1) AS coverPath
             FROM `Collection` c
             WHERE c.userId = ? AND c.isPublicPortfolio = 1 AND c.status IN ('DELIVERED', 'DOWNLOADED')
             ORDER BY c.createdAt DESC"
        );
        $stmt->execute([$user['id']]);

        $collections = [];
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
            if ((int) $row['photoCount'] > 0) {
                $collections[] = [
                    'id' => $row['id'],
                    'title' => $row['title'],
                    'photoCount' => (int) $row['photoCount'],
                    'coverUrl' => $row['coverPath'] ? r2GetUrl($row['coverPath']) : null,
                ];
            }
        }

        $showLogo = (UNLIMITED_ACCESS || $user['plan'] === 'PRO') && !empty($user['brandingLogoUrl']);
        echo json_encode([
            'status' => 'OK',
            'profile' => [
                'name' => $user['name'],
                'username' => $user['username'],
                'bio' => $user['bio'],
                'tagline' => $user['profileTagline'],
                'specialties' => $user['specialties'],
                'location' => $user['location'],
                'websiteUrl' => $user['websiteUrl'],
                'instagramUrl' => $user['instagramUrl'],
                'accentColor' => $user['brandingColor'],
                'logoUrl' => $showLogo ? r2GetUrl($user['brandingLogoUrl']) : null,
            ],
            'collections' => $collections,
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
        $stmt = $pdo->prepare('SELECT id, thumbnailPath, lqip FROM `EditedPhoto` WHERE collectionId = ? ORDER BY filename');
        $stmt->execute([$collection['id']]);
        $photos = array_map(fn(array $photo) => [
            'id' => $photo['id'],
            'thumbnailUrl' => $photo['thumbnailPath'] ? r2GetUrl($photo['thumbnailPath']) : null,
            'lqip' => $photo['lqip'],
        ], $stmt->fetchAll(PDO::FETCH_ASSOC));

        echo json_encode([
            'status' => 'OK',
            'photographer' => ['name' => $user['name'], 'username' => $user['username']],
            'collection' => ['id' => $collection['id'], 'title' => $collection['portfolioTitle'], 'photos' => $photos],
        ]);
        exit;
    }

    $stmt = $pdo->prepare('SELECT id, storagePath, thumbnailPath FROM `EditedPhoto` WHERE id = ? AND collectionId = ? LIMIT 1');
    $stmt->execute([$photoId, $collection['id']]);
    $photo = $stmt->fetch(PDO::FETCH_ASSOC);
    $key = $photo ? ensurePortfolioPreview($collection['id'], $photo) : null;
    if ($key === null) {
        publicNotFound();
    }

    header_remove('Content-Type');
    header('Cache-Control: public, max-age=3600');
    header('Location: ' . r2GetUrl($key), true, 302);

} catch (Throwable $e) {
    error_log('Public profile error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'Server error']);
}
