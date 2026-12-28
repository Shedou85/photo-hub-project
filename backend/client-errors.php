<?php
/**
 * POST /client-errors — write an error from a visitor's browser to the PHP log. No authentication.
 * cron/error-watch.php emails the log's new errors to the site owner.
 *
 * Body: message, page (path only), stack. The answer is always 204, there is nobody to read it.
 */

require_once __DIR__ . '/helpers/rate-limiter.php';

const CLIENT_ERRORS_PER_VISITOR_PER_HOUR = 10;
const CLIENT_ERRORS_PER_DAY = 300;

/** One line without the parts of addresses that open a client's photos or reset a password. */
function clientErrorText(mixed $value, int $maxLength): string {
    $text = is_string($value) ? mb_scrub(substr($value, 0, 5000)) : '';
    $text = preg_replace('/[\s\p{C}]+/u', ' ', $text);
    $text = preg_replace('#/(share|deliver|collection)/[^\s/?\#"\')]+#', '/$1/:id', $text);
    $text = preg_replace('/\?[^\s:)"\']*/', '', $text);
    // " | " separates the parts of the line
    return trim(mb_substr(str_replace('|', '/', $text), 0, $maxLength));
}

http_response_code(204);

$data = json_decode((string) file_get_contents('php://input', false, null, 0, 20000), true);
$message = clientErrorText($data['message'] ?? null, 300);
$visitorIp = $_SERVER['REMOTE_ADDR'] ?? 'unknown';

if ($message !== ''
    && checkRateLimit('client_errors:' . $visitorIp, CLIENT_ERRORS_PER_VISITOR_PER_HOUR, 3600)
    && checkRateLimit('client_errors', CLIENT_ERRORS_PER_DAY, 86400)) {
    error_log("[browser] {$message} | " . implode(' | ', [
        clientErrorText($data['page'] ?? null, 100),
        clientErrorText($data['stack'] ?? null, 600),
        clientErrorText($_SERVER['HTTP_USER_AGENT'] ?? null, 160),
    ]));
}
