<?php
/**
 * Public photographer pages for crawlers: index.html with the photographer's own title,
 * description and photo, so that links shared on social networks show a proper preview.
 * Visitors never get here; .htaccess sends only crawlers.
 *
 * If the API does not answer, the ordinary index.html is returned.
 */

const API_URL = 'https://api.pixelforge.pro/backend';
const SITE_URL = 'https://pixelforge.pro';

/** @return array{0: int, 1: ?array} HTTP status (0 when unreachable) and the decoded answer */
function fetchApi(string $path): array {
    $curl = curl_init(API_URL . $path);
    curl_setopt_array($curl, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_TIMEOUT => 6,
        CURLOPT_USERAGENT => 'PixelForge page renderer',
    ]);
    $body = curl_exec($curl);
    $status = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
    $data = is_string($body) ? json_decode($body, true) : null;
    return [$status, is_array($data) ? $data : null];
}

function e(?string $text): string {
    return htmlspecialchars((string) $text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function photoAddress(string $username, string $collectionId, string $photoId): string {
    return API_URL . '/u/' . rawurlencode($username) . '/' . rawurlencode($collectionId) . '/' . rawurlencode($photoId);
}

/** The same title, description and photo as PublicProfilePage.jsx. */
function describeProfile(array $data): array {
    $profile = $data['profile'];
    $name = $profile['name'] ?: $profile['username'];
    $cover = $data['cover'] ?? null;
    $newest = $data['collections'][0] ?? null;

    $image = $cover['imageUrl'] ?? null;
    if (!$image && !empty($cover['photo'])) {
        $image = photoAddress($profile['username'], $cover['collectionId'], $cover['photo']['id']);
    } elseif (!$image && !empty($newest['photos'])) {
        $image = photoAddress($profile['username'], $newest['id'], $newest['photos'][0]['id']);
    }

    $body = '<h1>' . e($name) . '</h1>';
    foreach (['tagline', 'location', 'bio'] as $field) {
        if (!empty($profile[$field])) {
            $body .= '<p>' . e($profile[$field]) . '</p>';
        }
    }
    foreach ($data['collections'] as $collection) {
        $body .= '<p><a href="/' . e($profile['username'] . '/' . $collection['id']) . '">' . e($collection['title']) . '</a></p>';
    }

    return [
        'title' => $name . ' – Photographer',
        'description' => $profile['tagline'] ?: mb_substr((string) $profile['bio'], 0, 155)
            ?: implode(', ', array_column($profile['sessionTypes'], 'title')),
        'path' => '/' . $profile['username'],
        'image' => $image,
        'body' => $body,
    ];
}

/** The same title and photo as PublicGalleryPage.jsx. */
function describeGallery(array $data): array {
    ['photographer' => $photographer, 'collection' => $collection] = $data;
    $name = $photographer['name'] ?: $photographer['username'];
    $first = $collection['photos'][0] ?? null;
    return [
        'title' => $collection['title'] . ' – ' . $name,
        'description' => '',
        'path' => '/' . $photographer['username'] . '/' . $collection['id'],
        'image' => $first ? photoAddress($photographer['username'], $collection['id'], $first['id']) : null,
        'body' => '<h1>' . e($collection['title']) . '</h1><p><a href="/' . e($photographer['username']) . '">' . e($name) . '</a></p>',
    ];
}

/** Tags are marked like those of react-helmet-async, so the page replaces them instead of adding a second set. */
function headTags(array $page): string {
    $title = $page['title'] . ' | PixelForge';
    $image = $page['image'] ?: SITE_URL . '/og-image.png';
    $meta = [
        ['name', 'description', $page['description']],
        ['property', 'og:type', 'website'],
        ['property', 'og:url', SITE_URL . $page['path']],
        ['property', 'og:title', $title],
        ['property', 'og:description', $page['description']],
        ['property', 'og:image', $image],
        ['property', 'og:image:alt', $title],
        ['property', 'og:site_name', 'PixelForge'],
        ['name', 'twitter:card', 'summary_large_image'],
        ['name', 'twitter:site', '@PixelForgeApp'],
        ['name', 'twitter:title', $title],
        ['name', 'twitter:description', $page['description']],
        ['name', 'twitter:image', $image],
    ];
    $tags = '<title>' . e($title) . "</title>\n";
    foreach ($meta as [$attribute, $key, $value]) {
        if ((string) $value !== '') {
            $tags .= "<meta data-rh=\"true\" $attribute=\"$key\" content=\"" . e($value) . "\" />\n";
        }
    }
    return $tags . '<link data-rh="true" rel="canonical" href="' . e(SITE_URL . $page['path']) . "\" />\n";
}

$html = file_get_contents(__DIR__ . '/index.html');
$path = trim((string) parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH), '/');

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache');

if (!preg_match('#^[A-Za-z0-9-]{3,50}(/[A-Za-z0-9_-]+)?$#', $path)) {
    http_response_code(404);
    exit($html);
}

try {
    [$status, $data] = fetchApi('/u/' . $path);
    if ($status === 404) {
        http_response_code(404);
        exit($html);
    }
    if ($status !== 200 || $data === null) {
        error_log("Profile page for crawlers: the API answered $status");
        exit($html);
    }

    $page = isset($data['collection']) ? describeGallery($data) : describeProfile($data);
    $head = headTags($page);
    $filled = preg_replace(['#<title.*?</title>#s', '#[ \t]*<meta data-rh="true"[^>]*>\r?\n?#'], '', $html);
    echo str_replace(
        ['</head>', '<div id="root"></div>'],
        [$head . '</head>', '<div id="root">' . $page['body'] . '</div>'],
        $filled
    );
} catch (Throwable $error) {
    error_log('Profile page for crawlers: ' . $error->getMessage());
    echo $html;
}
