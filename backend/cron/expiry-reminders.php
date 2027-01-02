<?php
/**
 * Cron job: remind clients and photographers that a client link stops working soon.
 * See sendExpiryReminders() for who gets the email.
 *
 * Usage:  php /path/to/backend/cron/expiry-reminders.php
 * Cron:   0 8 * * * php /path/to/backend/cron/expiry-reminders.php
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../helpers/link-expiry.php';

try {
    $result = sendExpiryReminders(getDbConnection());
    // Counts only: cron output may be stored in logs
    echo "[expiry-reminders] Sent {$result['sent']}, failed {$result['failed']}.\n";
    exit($result['failed'] > 0 ? 1 : 0);
} catch (Throwable $e) {
    error_log('[expiry-reminders] Fatal error: ' . $e->getMessage());
    echo '[expiry-reminders] ERROR: ' . $e->getMessage() . "\n";
    exit(1);
}
