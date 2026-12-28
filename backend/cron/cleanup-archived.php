<?php
/**
 * Cron job: Delete expired archived collections.
 *
 * Finds ARCHIVED collections where deleteAt <= NOW() and permanently deletes them:
 *   - All EditedPhoto files from R2 storage
 *   - The Collection row (CASCADE deletes EditedPhoto, Download rows)
 *
 * This applies to FREE_TRIAL users whose archived collections have passed
 * the 14-day retention period.
 *
 * Usage:  php /path/to/backend/cron/cleanup-archived.php
 * Cron:   0 4 * * * php /path/to/backend/cron/cleanup-archived.php
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../helpers/access-mode.php';

if (UNLIMITED_ACCESS) {
    echo "[cleanup-archived] Skipped: nothing is archived or deleted in free mode.\n";
    exit(0);
}

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../helpers/storage-cleanup.php';

// Autoload Composer dependencies (needed for R2 SDK)
require_once __DIR__ . '/../vendor/autoload.php';

$startTime = microtime(true);
$totalDeleted = 0;
$totalFilesDeleted = 0;

try {
    $pdo = getDbConnection();

    // Find archived collections past their delete date
    $stmt = $pdo->prepare("
        SELECT id FROM `Collection`
        WHERE deleteAt IS NOT NULL
          AND deleteAt <= NOW()
          AND status = 'ARCHIVED'
    ");
    $stmt->execute();
    $collections = $stmt->fetchAll(PDO::FETCH_ASSOC);

    if (empty($collections)) {
        echo "[cleanup-archived] No collections to delete.\n";
        exit(0);
    }

    echo "[cleanup-archived] Found " . count($collections) . " collection(s) to delete.\n";

    foreach ($collections as $col) {
        $collectionId = $col['id'];
        $filesDeleted = deleteCollectionWithFiles($pdo, $collectionId);

        $totalDeleted++;
        $totalFilesDeleted += $filesDeleted;

        echo "[cleanup-archived] Collection {$collectionId}: deleted ({$filesDeleted} R2 files).\n";
    }

    $elapsed = round(microtime(true) - $startTime, 2);
    echo "[cleanup-archived] Done. Deleted {$totalDeleted} collection(s), {$totalFilesDeleted} R2 files in {$elapsed}s.\n";

} catch (Throwable $e) {
    error_log("[cleanup-archived] Fatal error: " . $e->getMessage());
    echo "[cleanup-archived] ERROR: " . $e->getMessage() . "\n";
    exit(1);
}
