<?php
/**
 * Moves photos uploaded before 2026-12-28 to file names that cannot be guessed.
 *
 * The old names were made from the photo ID, which clients and visitors can see, and the
 * bucket is public. New uploads already get a random name (see handleFileUpload()).
 *
 * For each photo: copy to the new name, update the database, delete the old file.
 * A failed copy leaves the photo as it was.
 *
 * Usage:
 *   php backend/migrations/randomize-storage-keys.php --dry-run    # only count
 *   php backend/migrations/randomize-storage-keys.php --limit=5    # try a few first
 *   php backend/migrations/randomize-storage-keys.php              # process all
 *
 * Safe to re-run: photos that already have a random name are skipped.
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../helpers/r2.php';

$options = getopt('', ['dry-run', 'limit:']);
$dryRun = isset($options['dry-run']);
$limit = isset($options['limit']) ? max(0, (int) $options['limit']) : PHP_INT_MAX;

$pdo = getDbConnection();
$moved = 0;
$failed = 0;

foreach (['Photo', 'EditedPhoto'] as $table) {
    // A name made from the ID contains the ID
    $rows = $pdo->query(
        "SELECT id, storagePath, thumbnailPath FROM `{$table}`
         WHERE INSTR(storagePath, id) > 0 OR INSTR(thumbnailPath, id) > 0"
    )->fetchAll(PDO::FETCH_ASSOC);
    echo "{$table}: " . count($rows) . " photo(s) with a guessable name\n";

    foreach ($rows as $row) {
        if ($dryRun || $moved + $failed >= $limit) {
            break;
        }

        $name = bin2hex(random_bytes(16));
        $new = [];
        $copied = [];
        try {
            foreach (['storagePath', 'thumbnailPath'] as $column) {
                $new[$column] = $row[$column] ? str_replace($row['id'], $name, $row[$column]) : null;
                if ($new[$column] !== $row[$column]) {
                    r2Copy($row[$column], $new[$column]);
                    $copied[$row[$column]] = $new[$column];
                }
            }
            $pdo->prepare("UPDATE `{$table}` SET storagePath = ?, thumbnailPath = ? WHERE id = ?")
                ->execute([$new['storagePath'], $new['thumbnailPath'], $row['id']]);
        } catch (Throwable $e) {
            r2DeleteBatch(array_values($copied));
            echo "  {$row['id']}: failed, left as it was (" . $e->getMessage() . ")\n";
            $failed++;
            continue;
        }
        r2DeleteBatch(array_keys($copied));
        $moved++;
    }
}

echo $dryRun ? "Dry run, nothing changed.\n" : "Done. Moved {$moved}, failed {$failed}.\n";
exit($failed > 0 ? 1 : 0);
