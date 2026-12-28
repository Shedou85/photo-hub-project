<?php
/**
 * Cron job: Daily digest for the site owner.
 *
 * Emails the users who registered and the feedback reports (bugs and feature
 * requests) submitted during the previous calendar day, Lithuanian time.
 * No email is sent for a day without new users or reports.
 * Reads the database only, never changes it.
 *
 * Usage:
 *   php /path/to/backend/cron/daily-digest.php                      # yesterday
 *   php /path/to/backend/cron/daily-digest.php --date=2026-12-01    # a given day
 *   php /path/to/backend/cron/daily-digest.php --dry-run            # print, do not send
 *
 * Cron: 0 5 * * * php /path/to/backend/cron/daily-digest.php
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../helpers/owner-mail.php';

const DIGEST_MAX_DESCRIPTION = 1000;

/**
 * Build the digest as a list of sections: title => list of [heading, details].
 */
function digestSections(array $users, array $reports): array {
    $sections = [];

    foreach ($users as $user) {
        $name = trim((string) $user['name']);
        $sections['Nauji naudotojai'][] = [
            $name !== '' ? "{$name} ({$user['email']})" : $user['email'],
            ownerTime($user['createdAt']) . ($user['emailVerified'] ? '' : ', el. paštas nepatvirtintas'),
        ];
    }

    foreach ($reports as $report) {
        $description = $report['description'];
        if (mb_strlen($description) > DIGEST_MAX_DESCRIPTION) {
            $description = mb_substr($description, 0, DIGEST_MAX_DESCRIPTION) . '…';
        }
        $title = $report['type'] === 'BUG' ? 'Pranešimai apie klaidas' : 'Pasiūlymai';
        $sections[$title][] = [
            $report['subject'],
            ownerTime($report['createdAt']) . ', ' . ($report['email'] ?? 'nežinomas naudotojas') . "\n" . $description,
        ];
    }

    return $sections;
}

try {
    $options = getopt('', ['date:', 'dry-run']);
    $zone = new DateTimeZone(OWNER_TIMEZONE);
    $utc = new DateTimeZone('UTC');

    if (isset($options['date'])) {
        $day = DateTimeImmutable::createFromFormat('!Y-m-d', (string) $options['date'], $zone);
        if (!$day || $day->format('Y-m-d') !== $options['date']) {
            throw new InvalidArgumentException('--date must be YYYY-MM-DD');
        }
    } else {
        $day = new DateTimeImmutable('yesterday', $zone);
    }

    // The database stores UTC; +1 day in local time stays correct across DST
    $range = [
        $day->setTimezone($utc)->format('Y-m-d H:i:s'),
        $day->modify('+1 day')->setTimezone($utc)->format('Y-m-d H:i:s'),
    ];
    $date = $day->format('Y-m-d');

    $pdo = getDbConnection();

    $stmt = $pdo->prepare(
        'SELECT email, name, emailVerified, createdAt FROM `User`
         WHERE createdAt >= ? AND createdAt < ? ORDER BY createdAt'
    );
    $stmt->execute($range);
    $users = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $stmt = $pdo->prepare(
        'SELECT f.type, f.subject, f.description, f.createdAt, u.email
         FROM `FeedbackReport` f LEFT JOIN `User` u ON u.id = f.userId
         WHERE f.createdAt >= ? AND f.createdAt < ? ORDER BY f.type, f.createdAt'
    );
    $stmt->execute($range);
    $reports = $stmt->fetchAll(PDO::FETCH_ASSOC);

    if (!$users && !$reports) {
        echo "[daily-digest] {$date}: nothing new, no email sent.\n";
        exit(0);
    }

    $subject = "PixelForge {$date}: nauji naudotojai " . count($users) . ', pranešimai ' . count($reports);
    $sections = digestSections($users, $reports);

    if (isset($options['dry-run'])) {
        echo "{$subject}\n\n" . ownerMailText($sections) . "[daily-digest] Dry run, no email sent.\n";
        exit(0);
    }

    sendOwnerMail($subject, "PixelForge dienos suvestinė, {$date}", $sections);

    // Counts only: cron output may be stored in logs
    echo "[daily-digest] {$date}: sent, users " . count($users) . ', reports ' . count($reports) . ".\n";

} catch (Throwable $e) {
    error_log('[daily-digest] Fatal error: ' . $e->getMessage());
    echo '[daily-digest] ERROR: ' . $e->getMessage() . "\n";
    exit(1);
}
