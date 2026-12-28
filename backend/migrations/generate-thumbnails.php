<?php
/**
 * Thumbnail Backfill Script
 *
 * Creates the missing 400px thumbnails for Photo and EditedPhoto rows whose
 * thumbnailPath is NULL (older uploads and images over the previous 25 MP cap).
 * Also fills lqip when it is missing. Originals are never modified.
 *
 * Usage:
 *   php backend/migrations/generate-thumbnails.php --dry-run    # only count
 *   php backend/migrations/generate-thumbnails.php --limit=20   # try a few first
 *   php backend/migrations/generate-thumbnails.php              # process all
 *
 * Safe to re-run: rows that already have a thumbnail are skipped.
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../utils.php';
require_once __DIR__ . '/../helpers/r2.php';

$options = getopt('', ['dry-run', 'limit:']);
$dryRun = isset($options['dry-run']);
$limit = isset($options['limit']) ? max(0, (int) $options['limit']) : PHP_INT_MAX;

$pdo = getDbConnection();
$created = 0;
$failed = 0;

foreach (['Photo', 'EditedPhoto'] as $table) {
    $total = (int) $pdo->query("SELECT COUNT(*) FROM `{$table}` WHERE thumbnailPath IS NULL")->fetchColumn();
    echo "{$table}: {$total} without thumbnail\n";

    if ($dryRun) {
        continue;
    }

    // Walk by id so rows that fail are passed over instead of retried forever
    $nextStmt = $pdo->prepare(
        "SELECT id, collectionId, storagePath, lqip FROM `{$table}` WHERE thumbnailPath IS NULL AND id > ? ORDER BY id LIMIT 1"
    );
    $updateStmt = $pdo->prepare(
        "UPDATE `{$table}` SET thumbnailPath = ?, lqip = COALESCE(lqip, ?) WHERE id = ? AND thumbnailPath IS NULL"
    );
    $subPath = $table === 'EditedPhoto' ? '/edited/thumbs' : '/thumbs';
    $lastId = '';

    while ($created + $failed < $limit) {
        $nextStmt->execute([$lastId]);
        $row = $nextStmt->fetch(PDO::FETCH_ASSOC);
        $nextStmt->closeCursor();
        if (!$row) {
            break;
        }
        $lastId = $row['id'];

        $tmpPath = tempnam(sys_get_temp_dir(), 'orig_');
        $tmpThumbPath = null;
        try {
            file_put_contents($tmpPath, (string) r2GetStream($row['storagePath']));
            $mimeType = (new finfo(FILEINFO_MIME_TYPE))->file($tmpPath);

            $tmpThumbPath = generateThumbnail($tmpPath, $mimeType);
            if ($tmpThumbPath === null) {
                throw new RuntimeException('could not create thumbnail');
            }

            $thumbKey = "collections/{$row['collectionId']}{$subPath}/" . bin2hex(random_bytes(16)) . '_thumb.jpg';
            r2Upload($tmpThumbPath, $thumbKey, 'image/jpeg');
            $lqip = $row['lqip'] === null ? generateLqip($tmpThumbPath, 'image/jpeg') : null;
            $updateStmt->execute([$thumbKey, $lqip, $row['id']]);

            $created++;
            echo "  OK {$row['id']}\n";
        } catch (Throwable $e) {
            $failed++;
            echo "  FAIL {$row['id']}: {$e->getMessage()}\n";
        } finally {
            @unlink($tmpPath);
            if ($tmpThumbPath !== null) {
                @unlink($tmpThumbPath);
            }
        }
    }
}

echo $dryRun ? "Dry run, nothing changed.\n" : "Created: {$created}, failed: {$failed}\n";
