<?php
// backend/helpers/web-size.php
//
// Smaller photos for phones and social media, made while a ZIP is being sent. They are not stored.

require_once __DIR__ . '/../utils.php';

const WEB_SIZE_LONG_SIDE = 2048;

/**
 * Make a JPEG whose longer side is WEB_SIZE_LONG_SIDE pixels.
 *
 * Decoding a full-size photo takes a lot of memory, so only one is made at a time on the whole server.
 *
 * @return string|null  Temp file that the caller deletes. Null when the photo is already small enough
 *                      or cannot be resized, so the original should be used.
 */
function makeWebSizePhoto(string $sourcePath): ?string {
    $size = @getimagesize($sourcePath);
    if ($size === false || max($size[0], $size[1]) <= WEB_SIZE_LONG_SIDE) {
        return null;
    }
    $width = max(1, (int) round($size[0] * WEB_SIZE_LONG_SIDE / max($size[0], $size[1])));

    $lock = fopen(sys_get_temp_dir() . '/web-size.lock', 'c');
    try {
        if ($lock) {
            flock($lock, LOCK_EX);
        }
        $small = generateThumbnail($sourcePath, $size['mime'], $width);
        if ($small !== null && $size['mime'] === 'image/jpeg') {
            copyColourProfile($sourcePath, $small);
        }
        return $small;
    } finally {
        if ($lock) {
            fclose($lock);
        }
    }
}

/**
 * Copy the RGB colour profile of one JPEG to another. GD drops it, and without it
 * Adobe RGB and Display P3 photos look dull.
 */
function copyColourProfile(string $fromPath, string $toPath): void {
    $from = fopen($fromPath, 'rb');
    if (!$from) {
        return;
    }
    $profile = '';
    fseek($from, 2);
    // Segments before the image data: FF, type, two bytes of length, content
    while (strlen($head = (string) fread($from, 4)) === 4 && $head[0] === "\xFF" && $head[1] !== "\xDA") {
        $length = unpack('n', $head, 2)[1] - 2;
        $content = $length > 0 ? (string) fread($from, $length) : '';
        if ($head[1] === "\xE2" && str_starts_with($content, "ICC_PROFILE\0")) {
            if ($profile === '' && substr($content, 30, 4) !== 'RGB ') {
                break; // GD has converted CMYK to RGB, so that profile would be wrong
            }
            $profile .= $head . $content;
        }
    }
    fclose($from);

    $image = $profile !== '' ? file_get_contents($toPath) : false;
    if ($image !== false) {
        // After the JFIF header, which has to stay first
        $position = substr($image, 2, 2) === "\xFF\xE0" ? 4 + unpack('n', $image, 4)[1] : 2;
        file_put_contents($toPath, substr_replace($image, $profile, $position, 0));
    }
}
