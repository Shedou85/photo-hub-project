<?php
// backend/helpers/account-limits.php
//
// Limits that protect the service itself. They apply to everybody, whatever the plan.

require_once __DIR__ . '/rate-limiter.php';

// Originals and final photos of one account together
const ACCOUNT_PHOTO_LIMIT = 10000;

const CLIENT_EMAILS_PER_DAY = 100;
const CLIENT_EMAILS_PER_RECIPIENT_PER_DAY = 10;

/** Answers 403 and stops when the owner of the collection has no room for another photo. */
function requireAccountPhotoRoom(PDO $pdo, string $collectionId): void {
    $total = 0;
    foreach (['Photo', 'EditedPhoto'] as $table) {
        $stmt = $pdo->prepare(
            "SELECT COUNT(*) FROM `{$table}` p JOIN `Collection` c ON c.id = p.collectionId
             WHERE c.userId = (SELECT userId FROM `Collection` WHERE id = ?)"
        );
        $stmt->execute([$collectionId]);
        $total += (int) $stmt->fetchColumn();
    }
    if ($total >= ACCOUNT_PHOTO_LIMIT) {
        http_response_code(403);
        echo json_encode(['error' => 'ACCOUNT_PHOTO_LIMIT_REACHED', 'limit' => ACCOUNT_PHOTO_LIMIT]);
        exit;
    }
}

/** Whether one more email may go to a client. Counts it when it may. */
function mayEmailClient(string $userId, string $clientEmail): bool {
    if (!checkRateLimit('client_mail_to:' . strtolower($clientEmail), CLIENT_EMAILS_PER_RECIPIENT_PER_DAY, 86400)
        || !checkRateLimit('client_mail:' . $userId, CLIENT_EMAILS_PER_DAY, 86400)) {
        error_log("Client email limit reached for user {$userId}");
        return false;
    }
    return true;
}

/**
 * Client email as it is stored: null when empty, false when it is not an email address.
 */
function readClientEmail(mixed $value): string|false|null {
    $email = is_string($value) ? trim($value) : $value;
    if ($email === null || $email === '') {
        return null;
    }
    return is_string($email) && strlen($email) <= 191 ? filter_var($email, FILTER_VALIDATE_EMAIL) : false;
}
