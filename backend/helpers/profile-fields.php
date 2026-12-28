<?php
// backend/helpers/profile-fields.php
//
// Checks and tidies what photographers type into the public profile form.
// The links end up as href on a public page, so each function returns either
// a safe https link or null when the value cannot be used.

/** Languages a photographer can choose, as ISO 639-1 codes. */
const PROFILE_LANGUAGES = ['lt', 'en', 'ru', 'pl', 'lv', 'et', 'uk', 'de', 'fr', 'es'];

const MAX_SESSION_TYPES = 12;

function normalizeWebsiteUrl(string $value): ?string {
    if (!preg_match('#^[a-z][a-z0-9+.-]*:#i', $value)) {
        $value = 'https://' . $value;
    }
    if (!preg_match('#^https?://[^/?\#]+\.[^/?\#]+#i', $value) || !filter_var($value, FILTER_VALIDATE_URL)) {
        return null;
    }
    return $value;
}

/** Accepts @name, name or a profile link, also with the tracking part the app adds when copying. */
function normalizeInstagramUrl(string $value): ?string {
    $isLink = preg_match('#^(?:https?://)?(?:www\.|m\.)?instagram\.com/([A-Za-z0-9._]{1,30})/?(?:[?\#].*)?$#i', $value, $match);
    if (!$isLink && !preg_match('#^@?(?!instagram\.com$)([A-Za-z0-9._]{1,30})$#i', $value, $match)) {
        return null;
    }
    return 'https://www.instagram.com/' . $match[1];
}

/** Accepts @name, name or a link to a profile or page. */
function normalizeFacebookUrl(string $value): ?string {
    if (!preg_match('#^(?:https?://)?(?:[a-z-]{1,5}\.)?(?:facebook|fb)\.com/(.+)$#i', $value, $match)) {
        return preg_match('#^@?(?!facebook\.com$|fb\.com$)([A-Za-z0-9.]{3,50})$#i', $value, $match)
            ? 'https://www.facebook.com/' . $match[1]
            : null;
    }
    if (preg_match('#^profile\.php\?(?:.*&)?id=(\d+)#', $match[1], $id)) {
        return 'https://www.facebook.com/profile.php?id=' . $id[1];
    }
    $path = rtrim(preg_replace('/[?#].*$/', '', $match[1]), '/');
    return preg_match('#^[A-Za-z0-9.\-_%]+(?:/[A-Za-z0-9.\-_%]+){0,3}$#', $path) && $path !== 'profile.php'
        ? 'https://www.facebook.com/' . $path
        : null;
}

function isPhoneValid(string $value): bool {
    $digits = preg_replace('/\D/', '', $value);
    return preg_match('/^\+?[0-9 ()\-]+$/', $value) === 1 && strlen($digits) >= 6 && strlen($digits) <= 15;
}

/**
 * Session types stored for a photographer. Profiles saved before session types
 * existed have a comma-separated `specialties` text instead.
 *
 * @return array<array{title: string, description: string}>
 */
function readSessionTypes(?string $sessionTypes, ?string $specialties): array {
    if ($sessionTypes !== null) {
        return json_decode($sessionTypes, true) ?: [];
    }
    $titles = array_filter(array_map('trim', explode(',', (string) $specialties)));
    return array_map(fn(string $title) => ['title' => $title, 'description' => ''], array_values($titles));
}

/** @return string[] */
function readLanguages(?string $languages): array {
    return $languages ? explode(',', $languages) : [];
}

/** The final photo a photographer chose as the cover, or null when it is gone or not theirs. */
function findCoverPhoto(PDO $pdo, string $photoId, string $userId, bool $publicOnly = false): ?array {
    $condition = $publicOnly ? " AND c.isPublicPortfolio = 1 AND c.status IN ('DELIVERED', 'DOWNLOADED')" : '';
    $stmt = $pdo->prepare(
        "SELECT e.id, e.thumbnailPath, e.lqip, c.id AS collectionId, c.portfolioTitle
         FROM `EditedPhoto` e JOIN `Collection` c ON c.id = e.collectionId
         WHERE e.id = ? AND c.userId = ?{$condition} LIMIT 1"
    );
    $stmt->execute([$photoId, $userId]);
    return $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
}
