<?php
/**
 * Shared utility functions for backend handlers.
 */

/**
 * Generate cryptographically secure unique IDs (CUID-compatible length).
 */
function generateCuid() {
    $timestamp = dechex(intval(microtime(true) * 1000));
    $random = bin2hex(random_bytes(12));
    return 'cl' . substr($timestamp . $random, 0, 22);
}

/**
 * Parse the request URI and extract path parts after the /backend base path.
 *
 * @return array The URI segments (e.g. ['collections', 'abc123', 'photos', 'def456'])
 */
function parseRouteParts() {
    $requestUri = $_SERVER['REQUEST_URI'];
    $requestUri = strtok($requestUri, '?');
    $basePath = '/backend';
    if (strpos($requestUri, $basePath) === 0) {
        $requestUri = substr($requestUri, strlen($basePath));
    }
    $requestUri = rtrim($requestUri, '/');
    return explode('/', ltrim($requestUri, '/'));
}

/**
 * Decode User.brandingSettings for a JSON answer.
 */
function decodeBrandingSettings(?string $json): ?array {
    $settings = $json ? json_decode($json, true) : null;
    return is_array($settings) ? $settings : null;
}

/**
 * Validate that an ID string contains only alphanumeric characters (safe for file paths).
 *
 * @param string $id The ID to validate
 * @return bool True if the ID is valid
 */
function isValidId($id) {
    return preg_match('/^[a-zA-Z0-9]+$/', $id) === 1;
}

/**
 * Delete a file from R2 storage.
 *
 * @param string $storagePath The R2 object key (e.g. "collections/abc123/file.jpg")
 * @return bool True if the file was deleted, false otherwise
 */
function safeDeleteUploadedFile($storagePath) {
    if (empty($storagePath)) {
        return false;
    }
    require_once __DIR__ . '/helpers/r2.php';
    return r2Delete($storagePath);
}

/**
 * Make sure PHP has enough memory to decode an image with GD, raising
 * memory_limit for this request when needed.
 *
 * GD holds a decoded image at ~4 bytes per pixel; WebP decoding briefly needs a
 * second copy. 9 bytes per pixel plus 32 MB covers both and the resized output.
 *
 * @return bool False if the image is over 110 MP or the limit cannot be raised
 */
function ensureImageMemory(int $width, int $height): bool {
    if ($width * $height > 110000000) {
        return false;
    }

    $limit = ini_parse_quantity((string) ini_get('memory_limit'));
    $needed = memory_get_usage(true) + $width * $height * 9 + 32 * 1024 * 1024;

    if ($limit <= 0 || $limit >= $needed) {
        return true;
    }

    return @ini_set('memory_limit', (string) $needed) !== false;
}

/**
 * Turn and mirror a decoded JPEG as its EXIF orientation says. GD drops EXIF, so it has to be baked
 * into the pixels. Cheaper on an image that is already resized.
 *
 * @param string|resource $jpeg  Path or stream of the original JPEG
 */
function turnUpright(GdImage $image, $jpeg): GdImage {
    if (!function_exists('exif_read_data')) {
        return $image;
    }
    $exif = @exif_read_data($jpeg);
    $orientation = $exif['Orientation'] ?? 1;
    if (!is_int($orientation)) {
        return $image; // A damaged tag can be read as an array
    }

    if (in_array($orientation, [2, 4, 5, 7], true)) {
        imageflip($image, IMG_FLIP_HORIZONTAL);
    }
    // Counterclockwise, after the mirroring
    $angle = [3 => 180, 4 => 180, 5 => 90, 6 => -90, 7 => -90, 8 => 90][$orientation] ?? 0;
    $turned = $angle !== 0 ? imagerotate($image, $angle, 0) : false;
    if ($turned === false) {
        return $image;
    }
    imagedestroy($image);
    return $turned;
}

/**
 * Generate a JPEG thumbnail (400px wide by default) and save to a temp file.
 *
 * Supports JPEG, PNG, and WebP source images. If WebP is not supported by the
 * installed GD build, the thumbnail is skipped and null is returned. Very large
 * images (see ensureImageMemory()) are also skipped to prevent memory
 * exhaustion. Failures always degrade gracefully — the original upload is never
 * affected.
 *
 * @param string $sourcePath  Absolute path to the source file (can be a temp upload)
 * @param string $mimeType    Validated MIME type: image/jpeg, image/png, or image/webp
 * @param int    $maxWidth    Maximum output width in pixels
 * @return string|null  Absolute path to the generated temp thumbnail file,
 *                      or null if generation was skipped or failed.
 *                      Caller is responsible for deleting the temp file after use.
 */
function generateThumbnail($sourcePath, $mimeType, int $maxWidth = 400) {
    // Require GD extension
    if (!function_exists('imagecreatefromjpeg')) {
        error_log("Thumbnail skipped: GD extension not available");
        return null;
    }

    // Determine source image dimensions without fully loading into memory
    $imageSize = @getimagesize($sourcePath);
    if ($imageSize === false) {
        error_log("Thumbnail skipped: getimagesize() failed for {$sourcePath}");
        return null;
    }

    $srcWidth  = $imageSize[0];
    $srcHeight = $imageSize[1];

    // Skip very large images to prevent memory exhaustion
    if (!ensureImageMemory($srcWidth, $srcHeight)) {
        error_log("Thumbnail skipped: image too large ({$srcWidth}x{$srcHeight})");
        return null;
    }

    // Load source image into GD resource
    $srcImage = null;
    try {
        switch ($mimeType) {
            case 'image/jpeg':
                $srcImage = @imagecreatefromjpeg($sourcePath);
                break;

            case 'image/png':
                $srcImage = @imagecreatefrompng($sourcePath);
                break;

            case 'image/webp':
                if (!function_exists('imagecreatefromwebp')) {
                    error_log("Thumbnail skipped: imagecreatefromwebp() not available (GD built without WebP support)");
                    return null;
                }
                $srcImage = @imagecreatefromwebp($sourcePath);
                break;

            default:
                return null;
        }
    } catch (Throwable $e) {
        error_log("Thumbnail skipped: GD load error — " . $e->getMessage());
        return null;
    }

    if ($srcImage === false || $srcImage === null) {
        error_log("Thumbnail skipped: GD could not load {$sourcePath}");
        return null;
    }

    // Compute thumbnail dimensions preserving aspect ratio
    $thumbWidth  = min($maxWidth, $srcWidth);
    $thumbHeight = (int) round($srcHeight * ($thumbWidth / $srcWidth));

    // Create thumbnail canvas and resample
    $thumbImage = imagecreatetruecolor($thumbWidth, $thumbHeight);
    if ($thumbImage === false) {
        imagedestroy($srcImage);
        error_log("Thumbnail skipped: imagecreatetruecolor() failed");
        return null;
    }

    // Fill with white background (handles PNG transparency)
    $white = imagecolorallocate($thumbImage, 255, 255, 255);
    imagefill($thumbImage, 0, 0, $white);

    $resampleOk = imagecopyresampled(
        $thumbImage, $srcImage,
        0, 0, 0, 0,
        $thumbWidth, $thumbHeight,
        $srcWidth, $srcHeight
    );

    imagedestroy($srcImage);

    if (!$resampleOk) {
        imagedestroy($thumbImage);
        error_log("Thumbnail skipped: imagecopyresampled() failed");
        return null;
    }

    if ($mimeType === 'image/jpeg') {
        $thumbImage = turnUpright($thumbImage, $sourcePath);
    }

    // Save as JPEG to a temp file (quality 85)
    $tmpThumbPath = sys_get_temp_dir() . '/thumb_' . uniqid('', true) . '.jpg';
    $saved = @imagejpeg($thumbImage, $tmpThumbPath, 85);
    imagedestroy($thumbImage);

    if (!$saved) {
        error_log("Thumbnail skipped: imagejpeg() could not write to temp file");
        @unlink($tmpThumbPath);
        return null;
    }

    return $tmpThumbPath;
}

/**
 * Generate a tiny LQIP (Low Quality Image Placeholder) as a base64 data URI.
 *
 * Resamples the source image to ~20px wide using GD and outputs as JPEG quality 20.
 * The result is a small (~300-700 bytes) blurred preview used as a CSS background
 * while the full image loads.
 *
 * @param string $sourcePath  Absolute path to source file (original or thumbnail)
 * @param string $mimeType    Validated MIME type: image/jpeg, image/png, or image/webp
 * @return string|null  Base64 data URI ("data:image/jpeg;base64,...") or null on failure
 */
function generateLqip($sourcePath, $mimeType) {
    if (!function_exists('imagecreatefromjpeg')) {
        return null;
    }

    $imageSize = @getimagesize($sourcePath);
    if ($imageSize === false) {
        return null;
    }

    $srcWidth  = $imageSize[0];
    $srcHeight = $imageSize[1];

    // Skip very large images
    if (!ensureImageMemory($srcWidth, $srcHeight)) {
        return null;
    }

    $srcImage = null;
    try {
        switch ($mimeType) {
            case 'image/jpeg':
                $srcImage = @imagecreatefromjpeg($sourcePath);
                break;
            case 'image/png':
                $srcImage = @imagecreatefrompng($sourcePath);
                break;
            case 'image/webp':
                if (!function_exists('imagecreatefromwebp')) return null;
                $srcImage = @imagecreatefromwebp($sourcePath);
                break;
            default:
                return null;
        }
    } catch (Throwable $e) {
        return null;
    }

    if ($srcImage === false || $srcImage === null) {
        return null;
    }

    // Resample to ~20px wide
    $lqipWidth  = 20;
    $lqipHeight = max(1, (int) round($srcHeight * ($lqipWidth / $srcWidth)));

    $lqipImage = imagecreatetruecolor($lqipWidth, $lqipHeight);
    if ($lqipImage === false) {
        imagedestroy($srcImage);
        return null;
    }

    $white = imagecolorallocate($lqipImage, 255, 255, 255);
    imagefill($lqipImage, 0, 0, $white);

    $ok = imagecopyresampled(
        $lqipImage, $srcImage,
        0, 0, 0, 0,
        $lqipWidth, $lqipHeight,
        $srcWidth, $srcHeight
    );

    imagedestroy($srcImage);

    if (!$ok) {
        imagedestroy($lqipImage);
        return null;
    }

    // Output as JPEG quality 20 to buffer
    ob_start();
    $saved = @imagejpeg($lqipImage, null, 20);
    $buffer = ob_get_clean();
    imagedestroy($lqipImage);

    if (!$saved || empty($buffer)) {
        return null;
    }

    return 'data:image/jpeg;base64,' . base64_encode($buffer);
}

/**
 * Handle a file upload: validate MIME type and size, upload to R2,
 * and generate + upload a JPEG thumbnail at 400px width.
 *
 * @param array  $file         The $_FILES['file'] entry
 * @param string $collectionId The collection ID
 * @param string $subdirectory Optional subdirectory within the collection (e.g. 'edited')
 * @return array {
 *   'ok'            => bool,
 *   'id'            => string,
 *   'storagePath'   => string,
 *   'thumbnailPath' => string|null,
 *   'filename'      => string,
 *   'createdAt'     => string,
 *   'error'         => string|null,
 *   'code'          => int|null
 * }
 */
function handleFileUpload($file, $collectionId, $subdirectory = '') {
    require_once __DIR__ . '/helpers/r2.php';

    if ($file['error'] !== UPLOAD_ERR_OK) {
        return ['ok' => false, 'error' => 'File upload error: ' . $file['error'], 'code' => 400];
    }

    // Validate MIME type
    $allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mimeType = $finfo->file($file['tmp_name']);
    if (!in_array($mimeType, $allowedMimes, true)) {
        return ['ok' => false, 'error' => 'Only JPEG, PNG, and WEBP files are allowed.', 'code' => 400];
    }

    // Validate file size (max 20 MB)
    $maxSize = 20 * 1024 * 1024;
    if ($file['size'] > $maxSize) {
        return ['ok' => false, 'error' => 'File size exceeds 20 MB limit.', 'code' => 400];
    }

    $extMap = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
    $ext = $extMap[$mimeType];
    $newId = generateCuid();
    $tmpPath = $file['tmp_name'];

    // Build R2 object key. The bucket is public and clients see the photo ID, so the
    // name must not be made from it: anybody could then guess the original's address.
    $subPath = $subdirectory ? "/{$subdirectory}" : '';
    $name = bin2hex(random_bytes(16));
    $objectKey = "collections/{$collectionId}{$subPath}/{$name}.{$ext}";

    // Upload original to R2
    try {
        r2Upload($tmpPath, $objectKey, $mimeType);
    } catch (\RuntimeException $e) {
        return ['ok' => false, 'error' => 'Failed to upload file to storage.', 'code' => 500];
    }

    $originalFilename = basename($file['name']);
    $createdAt = date('Y-m-d H:i:s.v');

    // Generate and upload thumbnail
    $thumbnailKey = null;
    $lqip = null;
    $tmpThumbPath = generateThumbnail($tmpPath, $mimeType);
    if ($tmpThumbPath !== null) {
        // Build the LQIP from the thumbnail so the original is decoded only once
        $lqip = generateLqip($tmpThumbPath, 'image/jpeg');
        $thumbSubPath = $subdirectory ? "/{$subdirectory}/thumbs" : '/thumbs';
        $thumbObjectKey = "collections/{$collectionId}{$thumbSubPath}/{$name}_thumb.jpg";
        try {
            r2Upload($tmpThumbPath, $thumbObjectKey, 'image/jpeg');
            $thumbnailKey = $thumbObjectKey;
        } catch (\RuntimeException $e) {
            error_log("Thumbnail upload to R2 failed: " . $e->getMessage());
        } finally {
            @unlink($tmpThumbPath);
        }
    }

    return [
        'ok'            => true,
        'id'            => $newId,
        'storagePath'   => $objectKey,
        'thumbnailPath' => $thumbnailKey,
        'lqip'          => $lqip,
        'filename'      => $originalFilename,
        'createdAt'     => $createdAt,
        'error'         => null,
    ];
}
