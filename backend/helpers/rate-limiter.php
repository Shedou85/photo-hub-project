<?php
// backend/helpers/rate-limiter.php
// Simple file-based rate limiter for brute-force protection.
// Limits by IP address + endpoint key.

function checkRateLimit(string $key, int $maxAttempts = 5, int $windowSeconds = 900): bool {
    $dir = sys_get_temp_dir() . '/photohub_ratelimit';
    if (!is_dir($dir)) {
        @mkdir($dir, 0700, true);
    }

    $file = $dir . '/' . md5($key) . '.json';
    $now  = time();

    $data = [];
    if (file_exists($file)) {
        $raw = @file_get_contents($file);
        $data = $raw ? json_decode($raw, true) : [];
        if (!is_array($data)) {
            $data = [];
        }
    }

    // Remove expired entries
    $data = array_filter($data, fn($ts) => $ts > ($now - $windowSeconds));

    if (count($data) >= $maxAttempts) {
        return false; // Rate limited
    }

    // Record this attempt
    $data[] = $now;
    @file_put_contents($file, json_encode(array_values($data)), LOCK_EX);

    return true; // Allowed
}

/**
 * Whether the limit is already reached, without recording an attempt.
 */
function isRateLimited(string $key, int $maxAttempts, int $windowSeconds): bool {
    $raw = @file_get_contents(sys_get_temp_dir() . '/photohub_ratelimit/' . md5($key) . '.json');
    $data = $raw ? json_decode($raw, true) : [];
    $since = time() - $windowSeconds;
    return is_array($data) && count(array_filter($data, fn($ts) => $ts > $since)) >= $maxAttempts;
}

/**
 * Clear rate limit entries for a given key (e.g., after successful login)
 */
function clearRateLimit(string $key): void {
    $dir = sys_get_temp_dir() . '/photohub_ratelimit';
    $file = $dir . '/' . md5($key) . '.json';

    if (file_exists($file)) {
        @unlink($file);
    }
}
