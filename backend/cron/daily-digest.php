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
require_once __DIR__ . '/../helpers/mailer.php';

const DIGEST_TIMEZONE = 'Europe/Vilnius';
const DIGEST_MAX_DESCRIPTION = 1000;

/**
 * Format a UTC database timestamp as a local HH:MM.
 */
function digestTime(string $utc): string {
    return (new DateTimeImmutable($utc, new DateTimeZone('UTC')))
        ->setTimezone(new DateTimeZone(DIGEST_TIMEZONE))
        ->format('H:i');
}

/**
 * Build the digest as a list of sections: title => list of [heading, details].
 */
function digestSections(array $users, array $reports): array {
    $sections = [];

    foreach ($users as $user) {
        $name = trim((string) $user['name']);
        $sections['Nauji naudotojai'][] = [
            $name !== '' ? "{$name} ({$user['email']})" : $user['email'],
            digestTime($user['createdAt']) . ($user['emailVerified'] ? '' : ', el. paštas nepatvirtintas'),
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
            digestTime($report['createdAt']) . ', ' . ($report['email'] ?? 'nežinomas naudotojas') . "\n" . $description,
        ];
    }

    return $sections;
}

try {
    $options = getopt('', ['date:', 'dry-run']);
    $zone = new DateTimeZone(DIGEST_TIMEZONE);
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
    $html = '';
    $text = '';

    foreach (digestSections($users, $reports) as $title => $items) {
        $html .= '<h2 style="font-size: 17px; margin: 24px 0 8px;">' . $title . ' (' . count($items) . ')</h2>';
        $text .= "{$title} (" . count($items) . ")\n";
        foreach ($items as [$heading, $details]) {
            $html .= '<p style="font-size: 14px; line-height: 1.5; margin: 0 0 12px;"><strong>'
                . htmlspecialchars($heading, ENT_QUOTES, 'UTF-8') . '</strong><br>'
                . nl2br(htmlspecialchars($details, ENT_QUOTES, 'UTF-8')) . '</p>';
            $text .= "- {$heading}\n  " . str_replace("\n", "\n  ", $details) . "\n";
        }
        $text .= "\n";
    }

    if (isset($options['dry-run'])) {
        echo "{$subject}\n\n{$text}[daily-digest] Dry run, no email sent.\n";
        exit(0);
    }

    $mail = createMailer();
    $mail->addAddress(MAIL_REPLY_TO, 'PixelForge');
    $mail->Subject = $subject;
    $mail->Body = '<!DOCTYPE html><html lang="lt"><head><meta charset="UTF-8"></head>'
        . '<body style="font-family: Arial, Helvetica, sans-serif; color: #222222; max-width: 600px; margin: 0 auto; padding: 16px;">'
        . '<h1 style="font-size: 20px; margin: 0;">PixelForge dienos suvestinė, ' . $date . '</h1>' . $html
        . '<p style="font-size: 14px; margin-top: 24px;"><a href="https://pixelforge.pro/admin">Atidaryti administravimą</a></p>'
        . '</body></html>';
    $mail->AltBody = $text . "Administravimas: https://pixelforge.pro/admin\n";
    $mail->send();

    // Counts only: cron output may be stored in logs
    echo "[daily-digest] {$date}: sent, users " . count($users) . ', reports ' . count($reports) . ".\n";

} catch (Throwable $e) {
    error_log('[daily-digest] Fatal error: ' . $e->getMessage());
    echo '[daily-digest] ERROR: ' . $e->getMessage() . "\n";
    exit(1);
}
