<?php
/**
 * Cron job: email the site owner about new errors and about pages that do not open.
 * Each problem is reported once a day. The first run only remembers where the logs end.
 *
 * Usage:
 *   php /path/to/backend/cron/error-watch.php --log=/path/to/error_log [--log=...]
 *   ... --dry-run    # print, do not send and do not remember
 *
 * What was already reported is kept in error-watch.json next to the first log.
 *
 * Cron: *\/15 * * * * php /path/to/backend/cron/error-watch.php --log=/path/to/error_log
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../helpers/error-watch.php';

try {
    $options = getopt('', ['log:', 'dry-run']);
    $logs = (array) ($options['log'] ?? []);
    if (!$logs || !is_file($logs[0])) {
        throw new InvalidArgumentException('--log must be an existing file');
    }

    $sites = [];
    foreach ([
        'https://pixelforge.pro/' => 'id="root"',
        // Reads the database
        'https://api.pixelforge.pro/backend/promotional' => '{',
    ] as $url => $expectedText) {
        $sites[$url] = findSiteProblem($url, $expectedText);
    }

    $dryRun = isset($options['dry-run']);
    $sections = watchErrors($logs, dirname($logs[0]) . '/error-watch.json', $sites, $dryRun);
    if ($dryRun) {
        echo ownerMailText($sections);
    }
    // Counts only: cron output may be stored in logs
    echo '[error-watch] ' . ($dryRun ? 'Dry run, found ' : 'Reported ') . array_sum(array_map('count', $sections)) . ".\n";
} catch (Throwable $e) {
    error_log('[error-watch] Fatal error: ' . $e->getMessage());
    echo '[error-watch] ERROR: ' . $e->getMessage() . "\n";
    exit(1);
}
