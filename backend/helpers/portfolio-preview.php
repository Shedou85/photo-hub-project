<?php
// backend/helpers/portfolio-preview.php
//
// Reduced-size photos for public portfolio galleries. Made once, kept in R2.

require_once __DIR__ . '/../utils.php';
require_once __DIR__ . '/r2.php';

const PORTFOLIO_PREVIEW_WIDTH = 1600;

/**
 * Object key of the photo's preview, created if it does not exist yet.
 *
 * Decoding a full-size photo takes a lot of memory, so only one preview is made
 * at a time on the whole server.
 *
 * @param array $photo  EditedPhoto row with id and storagePath
 * @param bool  $wait   Wait for a preview that is being made, or give up at once
 * @return string|null  Null when the preview is not available now
 */
function ensurePortfolioPreview(string $collectionId, array $photo, bool $wait): ?string {
    $key = portfolioPreviewKey($collectionId, $photo['id']);
    $source = null;
    $preview = null;
    $lock = null;

    try {
        if (r2Exists($key)) {
            return $key;
        }

        $lock = fopen(sys_get_temp_dir() . '/portfolio-preview.lock', 'c');
        if (!$lock || !flock($lock, $wait ? LOCK_EX : LOCK_EX | LOCK_NB)) {
            return null;
        }
        // Another request may have made it while this one waited
        if (r2Exists($key)) {
            return $key;
        }

        $source = tempnam(sys_get_temp_dir(), 'pf_');
        file_put_contents($source, r2GetStream($photo['storagePath'])->detach());
        $mimeType = (new finfo(FILEINFO_MIME_TYPE))->file($source);
        $preview = generateThumbnail($source, $mimeType, PORTFOLIO_PREVIEW_WIDTH);
        if ($preview === null) {
            return null;
        }
        r2Upload($preview, $key, 'image/jpeg');
        return $key;
    } catch (Throwable $e) {
        error_log('Portfolio preview failed: ' . $e->getMessage());
        return null;
    } finally {
        foreach ([$source, $preview] as $file) {
            if ($file) {
                @unlink($file);
            }
        }
        if ($lock) {
            fclose($lock);
        }
    }
}
