<?php
/**
 * Streaming ZIP download endpoint for delivery tokens.
 *
 * Route: GET /deliver/{deliveryToken}/zip[?size=web]
 * Auth: Public — delivery token verification
 * Returns: ZIP file stream containing all edited photos for the collection,
 *          in full size or (size=web) made smaller for phones and social media
 */

require_once __DIR__ . '/../vendor/autoload.php';
require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../helpers/download-tracker.php';
require_once __DIR__ . '/../helpers/rate-limiter.php';
require_once __DIR__ . '/../helpers/r2.php';
require_once __DIR__ . '/../utils.php';
require_once __DIR__ . '/../helpers/web-size.php';

use ZipStream\ZipStream;
use ZipStream\CompressionMethod;

session_start();

// Extract delivery token from route: /deliver/{deliveryToken}/zip
$routeParts = parseRouteParts();
// routeParts: ['deliver', deliveryToken, 'zip']
$deliveryToken = $routeParts[1] ?? '';

// Validate delivery token presence
if (empty($deliveryToken)) {
    http_response_code(400);
    echo json_encode(['error' => 'Delivery token is required']);
    exit;
}

// Only allow GET method
if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    http_response_code(405);
    echo json_encode(['error' => 'Method Not Allowed']);
    exit;
}

// Rate limit: 10 ZIP downloads per 15 minutes per IP
$clientIp = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$isWebSize = ($_GET['size'] ?? '') === 'web';
// Resizing keeps the server busy for long, so web size also has a lower limit of its own
if (!checkRateLimit('zip_dl:' . $clientIp, 10, 900) || ($isWebSize && !checkRateLimit('zip_web:' . $clientIp, 4, 900))) {
    http_response_code(429);
    echo json_encode(['error' => 'Too many download requests. Please try again later.']);
    exit;
}

try {
    $pdo = getDbConnection();

    // Verify delivery token exists
    $stmt = $pdo->prepare("SELECT id, name, status, expiresAt, password FROM Collection WHERE deliveryToken = ?");
    $stmt->execute([$deliveryToken]);
    $collection = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$collection) {
        http_response_code(404);
        echo json_encode(['error' => 'Collection not found']);
        exit;
    }

    // Check collection status — must be DELIVERED or DOWNLOADED
    if ($collection['status'] !== 'DELIVERED' && $collection['status'] !== 'DOWNLOADED') {
        http_response_code(403);
        echo json_encode(['error' => 'Collection is not available for download']);
        exit;
    }

    // Check collection expiration
    if (!empty($collection['expiresAt']) && strtotime($collection['expiresAt']) < time()) {
        http_response_code(410);
        echo json_encode(['error' => 'This collection has expired.']);
        exit;
    }

    // Password verification via session (set by deliver-view.php)
    if (!empty($collection['password'])) {
        $sessionKey = 'delivery_token_' . $deliveryToken;
        $sessionTimeKey = 'delivery_token_' . $deliveryToken . '_time';
        $authenticated = false;

        if (isset($_SESSION[$sessionKey])) {
            $tokenTime = $_SESSION[$sessionTimeKey] ?? 0;
            if (time() - $tokenTime < 7200) {
                $authenticated = true;
            }
        }

        if (!$authenticated) {
            http_response_code(401);
            echo json_encode(['error' => 'Password required.', 'passwordRequired' => true]);
            exit;
        }
    }

    $collectionId = $collection['id'];
    $collectionName = $collection['name'] ?? 'collection';

    // Fetch all edited photos for this collection
    $stmt = $pdo->prepare("
        SELECT id, filename, storagePath
        FROM EditedPhoto
        WHERE collectionId = ?
        ORDER BY filename ASC
    ");
    $stmt->execute([$collectionId]);
    $photos = $stmt->fetchAll(PDO::FETCH_ASSOC);

    if (empty($photos)) {
        http_response_code(404);
        echo json_encode(['error' => 'No photos found in this collection']);
        exit;
    }

    // Track download BEFORE streaming begins (while we can still send JSON errors)
    $isNewDownload = trackDownload($pdo, $collectionId, 'ZIP', null);
    error_log("ZIP download tracked for collection {$collectionId}: " . ($isNewDownload ? 'new' : 'duplicate'));

    // Transition to DOWNLOADED status on first download (idempotent)
    if ($collection['status'] === 'DELIVERED') {
        markCollectionDownloaded($pdo, $collectionId);
    }

    // The session is not needed any more. Keeping it open would block this visitor's other requests.
    session_write_close();

    // --- POINT OF NO RETURN: Headers will be sent, no more JSON responses ---

    // Disable output buffering
    while (ob_get_level() > 0) {
        ob_end_clean();
    }

    // Configure PHP for streaming
    ini_set('display_errors', 0);
    set_time_limit(180); // Hostinger limit
    ignore_user_abort(true);
    ini_set('zlib.output_compression', 0);

    // The full name for current browsers, and a plain ASCII one for old ones
    $zipFilename = trim(preg_replace('#[\x00-\x1F\x7F/\\\\:*?"<>|]+#u', ' ', $collectionName) ?? '');
    $zipFilename = ($zipFilename !== '' ? $zipFilename : 'collection') . ($isWebSize ? ' (web)' : '') . '.zip';
    $asciiFilename = preg_replace('/[^A-Za-z0-9_\-. ]/', '', $zipFilename);
    if ($asciiFilename === '.zip') {
        $asciiFilename = 'collection.zip';
    }

    // Send headers BEFORE ZipStream initialization
    header('Content-Type: application/zip');
    header('Content-Disposition: attachment; filename="' . $asciiFilename . '"; filename*=UTF-8\'\'' . rawurlencode($zipFilename));
    header('Content-Transfer-Encoding: binary');
    header('X-Accel-Buffering: no'); // Nginx compatibility
    header('Cache-Control: no-cache, no-store, must-revalidate');
    header('Pragma: no-cache');
    header('Expires: 0');

    // Initialize ZipStream (headers already sent manually)
    $zip = new ZipStream(
        outputName: $zipFilename,
        sendHttpHeaders: false, // We send headers manually above
        enableZip64: true,
        defaultCompressionMethod: CompressionMethod::STORE // JPEGs are pre-compressed
    );

    // Stream each photo from R2 into the ZIP
    $filesAdded = 0;
    $usedNames = [];
    $missing = [];
    foreach ($photos as $photo) {
        set_time_limit(180); // The limit is per photo, so a large collection is not cut off
        if ($isWebSize && connection_aborted()) {
            exit; // Do not resize the rest for a client who has left
        }
        $objectKey = $photo['storagePath'];

        // Two photos can have the same name; "IMG.jpg" and "img.jpg" clash on Windows too
        $original = str_replace(['/', '\\'], '_', $photo['filename']);
        $dot = strrpos($original, '.');
        $base = $dot ? substr($original, 0, $dot) : $original;
        $extension = $dot ? substr($original, $dot) : '';
        $freeName = function (string $extension) use ($base, &$usedNames): string {
            $name = $base . $extension;
            for ($n = 2; isset($usedNames[mb_strtolower($name)]); $n++) {
                $name = "{$base} ({$n}){$extension}";
            }
            $usedNames[mb_strtolower($name)] = true;
            return $name;
        };

        if (empty($objectKey)) {
            error_log("ZIP download: Empty storagePath for photo {$photo['id']}, skipping");
            $missing[] = $freeName($extension);
            continue;
        }

        $name = null;
        $tempFiles = [];
        try {
            $stream = r2GetStream($objectKey)->detach();
            if ($isWebSize) {
                $source = tempnam(sys_get_temp_dir(), 'web_');
                if ($source === false) {
                    throw new \RuntimeException('No temp file');
                }
                $tempFiles[] = $source;
                if (file_put_contents($source, $stream) === false) {
                    throw new \RuntimeException('Temp file could not be written');
                }
                $small = makeWebSizePhoto($source);
                if ($small !== null) {
                    $tempFiles[] = $small;
                    $extension = preg_match('/^\.jpe?g$/i', $extension) ? $extension : '.jpg';
                }
                $stream = fopen($small ?? $source, 'rb');
                if ($stream === false) {
                    throw new \RuntimeException('Temp file could not be read');
                }
            }
            $name = $freeName($extension);
            $zip->addFileFromStream(
                fileName: $name,
                stream: $stream
            );
            $filesAdded++;
        } catch (\Throwable $e) {
            error_log("ZIP download: Failed to add {$photo['filename']} (key: {$objectKey}): " . $e->getMessage());
            $missing[] = $name ?? $freeName($extension);
            // Continue adding remaining files
        } finally {
            array_map('unlink', $tempFiles);
        }
    }

    // Tell the client, because the ZIP itself opens without any error
    if ($missing) {
        $zip->addFile(
            fileName: 'MISSING-PHOTOS.txt',
            data: "These photos could not be added. Please ask your photographer for them.\r\n\r\n"
                . implode("\r\n", $missing) . "\r\n"
        );
    }

    error_log("ZIP download complete for collection {$collectionId}: {$filesAdded} files added");

    // Finalize the ZIP stream
    $zip->finish();

} catch (\Exception $e) {
    // If headers haven't been sent yet, return JSON error
    if (!headers_sent()) {
        http_response_code(500);
        error_log('ZIP download error: ' . $e->getMessage());
        echo json_encode(['error' => 'ZIP generation failed.']);
    } else {
        // Headers already sent — can only log
        error_log("ZIP download error after streaming started: " . $e->getMessage());
    }
}

exit;
