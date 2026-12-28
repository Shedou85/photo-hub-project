<?php
/**
 * GET /sitemap-profiles.xml — sitemap of the public photographer profiles.
 * Listed in robots.txt of pixelforge.pro, which allows it to be on this host.
 */

require_once __DIR__ . '/db.php';

try {
    $rows = getDbConnection()->query(
        "SELECT u.username, u.updatedAt FROM `User` u
         WHERE u.isProfilePublic = 1 AND u.status = 'ACTIVE' AND u.username IS NOT NULL
         ORDER BY u.username LIMIT 50000"
    )->fetchAll(PDO::FETCH_ASSOC);
} catch (Throwable $e) {
    error_log('Profile sitemap error: ' . $e->getMessage());
    http_response_code(500);
    exit;
}

header('Content-Type: application/xml; charset=utf-8');
header('Cache-Control: public, max-age=3600');
echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
foreach ($rows as $row) {
    $url = 'https://pixelforge.pro/' . rawurlencode($row['username']);
    echo '  <url><loc>' . $url . '</loc><lastmod>' . substr($row['updatedAt'], 0, 10) . "</lastmod></url>\n";
}
echo "</urlset>\n";
