<?php
// backend/helpers/link-expiry.php
//
// Last day of a client link. Photographers and clients see a plain date; `expiresAt` holds
// the last second of that day in Lithuania, stored in UTC like every other date.

require_once __DIR__ . '/access-mode.php';
require_once __DIR__ . '/account-limits.php';

const LINK_EXPIRY_TIMEZONE = 'Europe/Vilnius';
const EXPIRY_REMINDER_DAYS = 3;

/** `expiresAt` for the last day given as YYYY-MM-DD, or null when it is not a date from today on. */
function linkExpiryFromDate(mixed $date): ?string {
    if (!is_string($date)) {
        return null;
    }
    $day = DateTimeImmutable::createFromFormat('!Y-m-d', $date, new DateTimeZone(LINK_EXPIRY_TIMEZONE));
    if (!$day || $day->format('Y-m-d') !== $date || $day->format('Y') > 2100) {
        return null;
    }
    $end = $day->setTime(23, 59, 59);
    return $end->getTimestamp() > time() ? $end->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s') : null;
}

/** The last day of a link as YYYY-MM-DD, or null when it has no end. */
function linkExpiryDate(?string $expiresAt): ?string {
    if (empty($expiresAt)) {
        return null;
    }
    return (new DateTimeImmutable($expiresAt, new DateTimeZone('UTC')))
        ->setTimezone(new DateTimeZone(LINK_EXPIRY_TIMEZONE))
        ->format('Y-m-d');
}

/**
 * Remind clients whose link stops working within EXPIRY_REMINDER_DAYS and who have not
 * finished yet: photos not chosen, or finished photos not downloaded. Once per date.
 *
 * @return array{sent: int, failed: int}
 */
function sendExpiryReminders(PDO $pdo): array {
    require_once __DIR__ . '/mailer.php';

    $now = gmdate('Y-m-d H:i:s');
    $lastDay = new DateTimeImmutable('+' . EXPIRY_REMINDER_DAYS . ' days', new DateTimeZone(LINK_EXPIRY_TIMEZONE));

    $stmt = $pdo->prepare("
        SELECT c.id, c.userId, c.name, c.status, c.clientEmail, c.clientName, c.clientLocale,
               c.shareId, c.deliveryToken, c.expiresAt, u.locale, u.plan
        FROM `Collection` c
        JOIN `User` u ON c.userId = u.id
        WHERE c.expiresAt > ? AND c.expiresAt <= ?
          AND c.expiryReminderSentAt IS NULL
          AND c.status IN ('SELECTING', 'DELIVERED')
          AND c.emailNotifications = 1
          AND c.clientEmail IS NOT NULL
          AND c.isPortfolioOnly = 0
          AND u.status = 'ACTIVE'
        ORDER BY c.expiresAt
    ");
    $stmt->execute([$now, linkExpiryFromDate($lastDay->format('Y-m-d'))]);

    $claim   = $pdo->prepare('UPDATE `Collection` SET expiryReminderSentAt = ? WHERE id = ? AND expiryReminderSentAt IS NULL');
    $release = $pdo->prepare('UPDATE `Collection` SET expiryReminderSentAt = NULL WHERE id = ?');
    $result  = ['sent' => 0, 'failed' => 0];

    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $collection) {
        if ((!UNLIMITED_ACCESS && $collection['plan'] !== 'PRO')
            || !mayEmailClient($collection['userId'], $collection['clientEmail'])) {
            continue;
        }
        // Marked first, so two runs at the same time cannot send the email twice
        $claim->execute([$now, $collection['id']]);
        if ($claim->rowCount() === 0) {
            continue;
        }

        $isDelivery = $collection['status'] === 'DELIVERED';
        try {
            sendMailMessage(
                $isDelivery ? 'deliveryExpiring' : 'selectionExpiring',
                [$collection['clientLocale'], $collection['locale']],
                $collection['clientEmail'],
                $collection['clientName'] ?? '',
                'https://pixelforge.pro/' . ($isDelivery ? 'deliver/' . $collection['deliveryToken'] : 'share/' . $collection['shareId']),
                $collection['name'],
                linkExpiryDate($collection['expiresAt'])
            );
            $result['sent']++;
        } catch (Throwable $e) {
            $release->execute([$collection['id']]); // The next run tries again
            $result['failed']++;
            error_log("[expiry-reminders] Collection {$collection['id']}: " . $e->getMessage());
        }
    }

    return $result;
}
