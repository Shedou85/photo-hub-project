<?php
/**
 * DELETE /profile/me — delete the signed-in user's own account and all its files
 *
 * Body: { password } or, for accounts without a password (Google), { email }.
 * Errors carry a code that the frontend translates.
 */

require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../helpers/session.php';
require_once __DIR__ . '/../helpers/rate-limiter.php';
require_once __DIR__ . '/../helpers/storage-cleanup.php';

header('Content-Type: application/json');

function failDelete(int $status, string $code): never {
    http_response_code($status);
    echo json_encode(['error' => $code]);
    exit;
}

if (!startSessionWithTimeout() || !isset($_SESSION['user_id'])) {
    failDelete(401, 'Not authenticated');
}

$userId = $_SESSION['user_id'];

try {
    if (!checkRateLimit('delete-account:' . $userId, 5, 900)) {
        failDelete(429, 'TOO_MANY_ATTEMPTS');
    }

    $data = json_decode(file_get_contents('php://input'), true) ?? [];
    $pdo = getDbConnection();
    $stmt = $pdo->prepare(
        'SELECT email, password, role, subscriptionStatus, stripeSubscriptionId FROM `User` WHERE id = ? LIMIT 1'
    );
    $stmt->execute([$userId]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);

    // Deleting an admin would also delete the audit log entries made by them
    if ($user['role'] === 'ADMIN') {
        failDelete(400, 'ADMIN_ACCOUNT');
    }
    // Otherwise the card would still be charged after the account is gone
    if ($user['stripeSubscriptionId'] && $user['subscriptionStatus'] === 'ACTIVE') {
        failDelete(409, 'ACTIVE_SUBSCRIPTION');
    }

    if ($user['password'] !== null) {
        if (!password_verify((string) ($data['password'] ?? ''), $user['password'])) {
            failDelete(400, 'PASSWORD_INCORRECT');
        }
    } elseif (strtolower(trim((string) ($data['email'] ?? ''))) !== strtolower($user['email'])) {
        failDelete(400, 'EMAIL_MISMATCH');
    }

    set_time_limit(300);
    ignore_user_abort(true);
    deleteUserWithFiles($pdo, $userId);
    destroySession();

    echo json_encode(['status' => 'OK']);

} catch (Throwable $e) {
    error_log('Delete account error: ' . $e->getMessage());
    failDelete(500, 'Server error');
}
