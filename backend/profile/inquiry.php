<?php
/**
 * POST /u/{username}/inquiry — email a visitor's message to the photographer. No authentication.
 *
 * Nothing is stored. The email goes to the address the photographer signs in with, which is
 * verified; the contact email is not, so it could be somebody else's. Answers never reveal it.
 *
 * Errors carry a code (e.g. EMAIL_INVALID) that the frontend translates.
 */

require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../utils.php';
require_once __DIR__ . '/../helpers/mailer.php';
require_once __DIR__ . '/../helpers/profile-fields.php';
require_once __DIR__ . '/../helpers/rate-limiter.php';

const INQUIRIES_PER_VISITOR_PER_HOUR = 5;
const INQUIRIES_PER_PROFILE_PER_DAY = 50;

header('Content-Type: application/json');

function failInquiry(int $status, string $code): never {
    http_response_code($status);
    echo json_encode(['error' => $code]);
    exit;
}

/** Trimmed text; '' when it was not filled in. Only the message may have several lines. */
function inquiryText(array $data, string $field, int $maxLength, bool $multiline = false): string {
    $value = $data[$field] ?? '';
    if (!is_string($value) || !mb_check_encoding($value, 'UTF-8') || mb_strlen($value) > $maxLength) {
        failInquiry(400, 'FIELD_TOO_LONG');
    }
    return trim($multiline ? $value : preg_replace('/\s+/u', ' ', $value));
}

$username = strtolower(parseRouteParts()[1] ?? '');

try {
    $stmt = getDbConnection()->prepare(
        "SELECT id, email, name, locale FROM `User`
         WHERE username = ? AND isProfilePublic = 1 AND inquiriesEnabled = 1 AND status = 'ACTIVE' LIMIT 1"
    );
    $stmt->execute([$username]);
    $photographer = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$photographer) {
        failInquiry(404, 'NOT_FOUND');
    }

    $data = json_decode(file_get_contents('php://input'), true);
    if (!is_array($data)) {
        failInquiry(400, 'FIELDS_REQUIRED');
    }

    // People do not see this field, so only a robot fills it in. It is told that all went well.
    if (!empty($data['extra'])) {
        echo json_encode(['status' => 'OK']);
        exit;
    }

    $name = inquiryText($data, 'name', 100);
    $email = inquiryText($data, 'email', 191);
    $phone = inquiryText($data, 'phone', 30);
    $sessionType = inquiryText($data, 'sessionType', 80);
    $date = inquiryText($data, 'date', 10);
    $message = inquiryText($data, 'message', 3000, true);

    if ($name === '' || $email === '' || $message === '') {
        failInquiry(400, 'FIELDS_REQUIRED');
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        failInquiry(400, 'EMAIL_INVALID');
    }
    if ($phone !== '' && !isPhoneValid($phone)) {
        failInquiry(400, 'PHONE_INVALID');
    }
    if ($date !== '' && !(preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $date, $part) && checkdate((int) $part[2], (int) $part[3], (int) $part[1]))) {
        failInquiry(400, 'DATE_INVALID');
    }

    $visitorIp = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    if (!checkRateLimit('inquiry:' . $visitorIp, INQUIRIES_PER_VISITOR_PER_HOUR, 3600)
        || !checkRateLimit('inquiry_profile:' . $photographer['id'], INQUIRIES_PER_PROFILE_PER_DAY, 86400)) {
        failInquiry(429, 'RATE_LIMITED');
    }

    // The visitor's language is the best guess when the photographer has not chosen one
    $locales = [$photographer['locale'], $data['locale'] ?? null];
    sendInquiryMail($locales, $photographer['email'], $photographer['name'] ?? '', [
        'name' => $name,
        'email' => $email,
        'phone' => $phone,
        'sessionType' => $sessionType,
        'date' => $date,
        'message' => $message,
    ]);
    echo json_encode(['status' => 'OK']);

} catch (Throwable $e) {
    error_log('Profile inquiry error: ' . $e->getMessage());
    failInquiry(500, 'SEND_FAILED');
}
