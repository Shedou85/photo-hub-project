<?php
// backend/helpers/client-email.php
//
// The email that gives the client the link of the current stage: photos to choose from, or finished
// photos. What became of it is kept in `clientEmailStatus`, `clientEmailAt` (UTC) and `clientEmailTo`.

require_once __DIR__ . '/access-mode.php';
require_once __DIR__ . '/account-limits.php';

// After this an email that is still being sent counts as failed: the script has died
const CLIENT_EMAIL_MAX_SECONDS = 120;

/** What the email needs, or null when this collection has nobody or nothing to send. */
function clientEmailData(PDO $pdo, string $collectionId): ?array {
    $stmt = $pdo->prepare("
        SELECT c.userId, c.name, c.status, c.emailNotifications, c.isPortfolioOnly, c.expiresAt, c.shareId, c.deliveryToken,
               c.clientEmail, c.clientName, c.clientLocale, u.locale, u.plan
        FROM `Collection` c
        JOIN `User` u ON c.userId = u.id
        WHERE c.id = ? LIMIT 1
    ");
    $stmt->execute([$collectionId]);
    $data = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$data || $data['isPortfolioOnly'] || empty($data['clientEmail'])) {
        return null;
    }

    $isSelection = $data['status'] === 'SELECTING';
    $secret = $isSelection ? $data['shareId'] : $data['deliveryToken'];
    if (empty($secret) || !in_array($data['status'], ['SELECTING', 'DELIVERED', 'DOWNLOADED'], true)) {
        return null;
    }
    $data['type'] = $isSelection ? 'selectionReady' : 'deliveryReady';
    $data['url'] = 'https://pixelforge.pro/' . ($isSelection ? 'share/' : 'deliver/') . $secret;
    return $data;
}

function planAllowsClientEmail(array $data): bool {
    return UNLIMITED_ACCESS || $data['plan'] === 'PRO';
}

/**
 * Marks the email as being sent.
 *
 * @return string|null the mark for sendClientEmail(), null when another request is sending it right now
 */
function claimClientEmail(PDO $pdo, string $collectionId, string $clientEmail): ?string {
    $now = gmdate('Y-m-d H:i:s') . '.' . sprintf('%03d', random_int(0, 999));
    $stmt = $pdo->prepare("
        UPDATE `Collection` SET clientEmailStatus = 'SENDING', clientEmailAt = ?, clientEmailTo = ?
        WHERE id = ? AND (clientEmailStatus IS NULL OR clientEmailStatus <> 'SENDING' OR clientEmailAt < ?)
    ");
    $stmt->execute([$now, $clientEmail, $collectionId, gmdate('Y-m-d H:i:s', time() - CLIENT_EMAIL_MAX_SECONDS)]);
    return $stmt->rowCount() > 0 ? $now : null;
}

/** Claims the email of a stage that has just started, when the client is to get it automatically. */
function claimStageEmail(PDO $pdo, string $collectionId): ?string {
    try {
        $data = clientEmailData($pdo, $collectionId);
        return $data && $data['emailNotifications'] && planAllowsClientEmail($data)
            ? claimClientEmail($pdo, $collectionId, $data['clientEmail'])
            : null;
    } catch (Throwable $e) {
        // The stage is already saved. The photographer sees that no email was sent, and can send it.
        error_log("[client-email] Collection {$collectionId}: " . $e->getMessage());
        return null;
    }
}

/** Sends the claimed email and remembers the result. Never throws because of the email itself. */
function sendClientEmail(PDO $pdo, string $collectionId, string $claim): void {
    $status = 'FAILED';
    try {
        $data = clientEmailData($pdo, $collectionId);
        if ($data && !mayEmailClient($data['userId'], $data['clientEmail'])) {
            $status = 'LIMIT';
        } elseif ($data) {
            require_once __DIR__ . '/mailer.php';
            $isSent = sendMailMessage($data['type'], [$data['clientLocale'], $data['locale']],
                $data['clientEmail'], $data['clientName'] ?? '', $data['url'], $data['name']);
            $status = $isSent ? 'SENT' : 'FAILED';
        }
    } catch (Throwable $e) {
        error_log("[client-email] Collection {$collectionId}: " . $e->getMessage());
    }
    // A newer email may have been claimed meanwhile; its result counts then
    $pdo->prepare("UPDATE `Collection` SET clientEmailStatus = ? WHERE id = ? AND clientEmailAt = ?")
        ->execute([$status, $collectionId, $claim]);
}

/** Moves the three columns of a collection row into `lastClientEmail`: null or `{status, at, to}`. */
function withLastClientEmail(array $collection): array {
    ['clientEmailStatus' => $status, 'clientEmailAt' => $at, 'clientEmailTo' => $to] = $collection;
    unset($collection['clientEmailStatus'], $collection['clientEmailAt'], $collection['clientEmailTo']);
    if ($status === 'SENDING' && strtotime("$at UTC") < time() - CLIENT_EMAIL_MAX_SECONDS) {
        $status = 'FAILED';
    }
    $collection['lastClientEmail'] = $status === null ? null
        : ['status' => $status, 'at' => gmdate('Y-m-d\TH:i:s\Z', strtotime("$at UTC")), 'to' => $to];
    return $collection;
}
