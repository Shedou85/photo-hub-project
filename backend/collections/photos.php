<?php
require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../utils.php';
require_once __DIR__ . '/../helpers/session.php';
require_once __DIR__ . '/../helpers/account-limits.php';
require_once __DIR__ . '/../helpers/r2.php';
require_once __DIR__ . '/../helpers/watermark.php';

const MAX_PHOTOS_PER_DELETE = 500;

header('Content-Type: application/json');

if (!startSessionWithTimeout() || !isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(["error" => "Not authenticated"]);
    exit;
}

// Parse URI: /collections/{collectionId}/photos[/{photoId}]
$parts = parseRouteParts();
$collectionId = $parts[1] ?? '';
$photoId = $parts[3] ?? '';

if (empty($collectionId)) {
    http_response_code(400);
    echo json_encode(["error" => "Collection ID is required."]);
    exit;
}

// Validate ID formats to prevent path traversal
if (!isValidId($collectionId)) {
    http_response_code(400);
    echo json_encode(["error" => "Invalid collection ID format."]);
    exit;
}
if (!empty($photoId) && !isValidId($photoId)) {
    http_response_code(400);
    echo json_encode(["error" => "Invalid photo ID format."]);
    exit;
}

$userId = $_SESSION['user_id'];
$method = $_SERVER['REQUEST_METHOD'];

try {
    $pdo = getDbConnection();

    // Verify collection ownership (admin can access any collection)
    $isAdmin = ($_SESSION['role'] ?? '') === 'ADMIN';
    if ($isAdmin) {
        $stmt = $pdo->prepare("SELECT id FROM `Collection` WHERE id = ? LIMIT 1");
        $stmt->execute([$collectionId]);
    } else {
        $stmt = $pdo->prepare("SELECT id FROM `Collection` WHERE id = ? AND userId = ? LIMIT 1");
        $stmt->execute([$collectionId, $userId]);
    }
    if (!$stmt->fetch()) {
        http_response_code(404);
        echo json_encode(["error" => "Collection not found."]);
        exit;
    }

    if ($method === 'GET') {
        $stmt = $pdo->prepare("SELECT id, filename, storagePath, thumbnailPath, lqip, `order`, createdAt FROM `Photo` WHERE collectionId = ? ORDER BY COALESCE(`order`, 999999) ASC, createdAt ASC");
        $stmt->execute([$collectionId]);
        $photos = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $stmt = $pdo->prepare("SELECT id, filename, storagePath, thumbnailPath, lqip, createdAt FROM `EditedPhoto` WHERE collectionId = ? ORDER BY createdAt ASC");
        $stmt->execute([$collectionId]);
        $editedPhotos = $stmt->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode(["status" => "OK", "photos" => $photos, "editedPhotos" => $editedPhotos]);
        exit;
    }

    // POST /collections/{id}/photos/delete: several photos at once
    if ($method === 'POST' && $photoId === 'delete') {
        $data = json_decode(file_get_contents('php://input'), true);
        $photoIds = $data['photoIds'] ?? null;

        $isValidList = is_array($photoIds) && count($photoIds) >= 1 && count($photoIds) <= MAX_PHOTOS_PER_DELETE;
        foreach ($isValidList ? $photoIds : [] as $candidate) {
            if (!is_string($candidate) || !isValidId($candidate)) {
                $isValidList = false;
                break;
            }
        }
        if (!$isValidList) {
            http_response_code(400);
            echo json_encode(["error" => "Invalid photo list."]);
            exit;
        }

        // Photos that are already gone or belong to another collection are left out
        $photoIds = array_values(array_unique($photoIds));
        $placeholders = implode(',', array_fill(0, count($photoIds), '?'));
        $stmt = $pdo->prepare("SELECT id, storagePath, thumbnailPath FROM `Photo` WHERE collectionId = ? AND id IN ($placeholders)");
        $stmt->execute([$collectionId, ...$photoIds]);
        $photos = $stmt->fetchAll(PDO::FETCH_ASSOC);
        $deletedIds = array_column($photos, 'id');

        $pdo->beginTransaction();
        $stmt = $pdo->prepare("SELECT coverPhotoId FROM `Collection` WHERE id = ? LIMIT 1");
        $stmt->execute([$collectionId]);
        $coverPhotoId = $stmt->fetchColumn() ?: null;

        // Client selections of these photos go with them (foreign key)
        $pdo->prepare("DELETE FROM `Photo` WHERE collectionId = ? AND id IN ($placeholders)")
            ->execute([$collectionId, ...$photoIds]);

        if ($coverPhotoId !== null && in_array($coverPhotoId, $deletedIds, true)) {
            $stmt = $pdo->prepare("SELECT id FROM `Photo` WHERE collectionId = ? ORDER BY COALESCE(`order`, 999999) ASC, createdAt ASC LIMIT 1");
            $stmt->execute([$collectionId]);
            $coverPhotoId = $stmt->fetchColumn() ?: null;
            $pdo->prepare("UPDATE `Collection` SET coverPhotoId = ?, updatedAt = ? WHERE id = ?")
                ->execute([$coverPhotoId, date('Y-m-d H:i:s.v'), $collectionId]);
        }
        $pdo->commit();

        // Files go last, so a page never shows missing photos. The photos are already deleted
        // here, so a storage failure is logged and not reported as a failed delete.
        $keys = [];
        foreach ($photos as $photo) {
            $keys[] = $photo['storagePath'];
            $keys[] = $photo['thumbnailPath'];
            $keys[] = "collections/{$collectionId}/watermarked/{$photo['id']}_wm.jpg";
            $keys[] = "collections/{$collectionId}/watermarked/{$photo['id']}_wm_full.jpg";
        }
        try {
            r2DeleteBatch(array_values(array_filter($keys)));
        } catch (Throwable $e) {
            error_log("Photo files left in R2 after delete, collection {$collectionId}: " . $e->getMessage());
        }

        echo json_encode(["status" => "OK", "deletedIds" => $deletedIds, "coverPhotoId" => $coverPhotoId]);
        exit;
    }

    if ($method === 'POST') {
        if (empty($_FILES['file'])) {
            http_response_code(400);
            echo json_encode(["error" => "No file uploaded."]);
            exit;
        }

        // Plan-based photo limits
        $planStmt = $pdo->prepare("SELECT u.id as uid, u.plan, u.subscriptionStatus, u.trialEndsAt, u.createdAt FROM `User` u JOIN `Collection` c ON c.userId = u.id WHERE c.id = ? LIMIT 1");
        $planStmt->execute([$collectionId]);
        $planData = $planStmt->fetch(PDO::FETCH_ASSOC);
        $userPlan = $planData['plan'];
        $subStatus = $planData['subscriptionStatus'];

        if (!UNLIMITED_ACCESS) {
            // Auto-downgrade expired trial if not yet marked (skip admins)
            if ($userPlan === 'FREE_TRIAL' && ($_SESSION['role'] ?? '') !== 'ADMIN') {
                // Backfill trialEndsAt if NULL (legacy/Google OAuth accounts)
                if ($planData['trialEndsAt'] === null) {
                    $backfillDate = new DateTime($planData['createdAt']);
                    $backfillDate->modify('+30 days');
                    $backfillStr = $backfillDate->format('Y-m-d H:i:s.v');
                    $pdo->prepare("UPDATE `User` SET trialEndsAt = ? WHERE id = ? AND trialEndsAt IS NULL")
                        ->execute([$backfillStr, $planData['uid']]);
                    $planData['trialEndsAt'] = $backfillStr;
                }
                if ($subStatus !== 'INACTIVE') {
                    $trialEnd = new DateTime($planData['trialEndsAt']);
                    if (new DateTime() >= $trialEnd) {
                        $pdo->prepare("UPDATE `User` SET subscriptionStatus = 'INACTIVE', planDowngradedAt = ? WHERE id = ? AND plan = 'FREE_TRIAL'")
                            ->execute([date('Y-m-d H:i:s.v'), $planData['uid']]);
                        $subStatus = 'INACTIVE';
                    }
                }
            }

            $photoLimit = null; // null = unlimited
            if ($userPlan === 'FREE_TRIAL' && $subStatus === 'INACTIVE') {
                $photoLimit = 30;
            } elseif ($userPlan === 'FREE_TRIAL' || $userPlan === 'STANDARD') {
                $photoLimit = 500;
            }

            if ($photoLimit !== null) {
                $photoCountStmt = $pdo->prepare("SELECT COUNT(*) FROM `Photo` WHERE collectionId = ?");
                $photoCountStmt->execute([$collectionId]);
                $photoCount = (int)$photoCountStmt->fetchColumn();

                if ($photoCount >= $photoLimit) {
                    http_response_code(403);
                    echo json_encode(['error' => 'PHOTO_LIMIT_REACHED', 'limit' => $photoLimit]);
                    exit;
                }
            }
        }

        requireAccountPhotoRoom($pdo, $collectionId);

        $result = handleFileUpload($_FILES['file'], $collectionId);
        if (!$result['ok']) {
            http_response_code($result['code']);
            echo json_encode(["error" => $result['error']]);
            exit;
        }

        try {
            $createdAt = date('Y-m-d H:i:s.v');
            $stmt = $pdo->prepare(
                "INSERT INTO `Photo` (id, filename, storagePath, thumbnailPath, lqip, collectionId, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?)"
            );
            $stmt->execute([
                $result['id'],
                $result['filename'],
                $result['storagePath'],
                $result['thumbnailPath'],
                $result['lqip'] ?? null,
                $collectionId,
                $createdAt,
            ]);

            // Auto-cover logic: set coverPhotoId on the collection if it is currently NULL
            $wasAutoCoverSet = false;
            $coverStmt = $pdo->prepare("SELECT coverPhotoId FROM `Collection` WHERE id = ? LIMIT 1");
            $coverStmt->execute([$collectionId]);
            $collection = $coverStmt->fetch(PDO::FETCH_ASSOC);

            if ($collection && $collection['coverPhotoId'] === null) {
                $updateCover = $pdo->prepare(
                    "UPDATE `Collection` SET coverPhotoId = ?, updatedAt = ? WHERE id = ?"
                );
                $updateCover->execute([$result['id'], date('Y-m-d H:i:s.v'), $collectionId]);
                $wasAutoCoverSet = true;
            }

            // If collection is SELECTING and owner is PRO, generate watermarked thumbnail immediately
            if (!empty($result['thumbnailPath'])) {
                $wmCheckStmt = $pdo->prepare("SELECT c.status, u.plan FROM `Collection` c JOIN `User` u ON c.userId = u.id WHERE c.id = ? LIMIT 1");
                $wmCheckStmt->execute([$collectionId]);
                $wmCheckData = $wmCheckStmt->fetch(PDO::FETCH_ASSOC);
                if ($wmCheckData && $wmCheckData['status'] === 'SELECTING' && (UNLIMITED_ACCESS || $wmCheckData['plan'] === 'PRO')) {
                    $wmImage = null;
                    $wmTmpPath = null;
                    try {
                        $wmStream = r2GetStream($result['thumbnailPath']);
                        $wmImageData = (string) $wmStream;
                        $wmImage = @imagecreatefromstring($wmImageData);
                        if ($wmImage !== false) {
                            $wmWidth = imagesx($wmImage);
                            $wmHeight = imagesy($wmImage);
                            applyWatermark($wmImage, $wmWidth, $wmHeight);
                            $wmTmpPath = sys_get_temp_dir() . '/wm_' . uniqid('', true) . '.jpg';
                            if (@imagejpeg($wmImage, $wmTmpPath, 85)) {
                                $wmKey = 'collections/' . $collectionId . '/watermarked/' . $result['id'] . '_wm.jpg';
                                r2Upload($wmTmpPath, $wmKey, 'image/jpeg');
                            }
                        }
                    } catch (\Throwable $e) {
                        error_log('[photos.php] Watermark generation failed for photo ' . $result['id'] . ': ' . $e->getMessage());
                    } finally {
                        if ($wmImage !== null && $wmImage !== false) imagedestroy($wmImage);
                        if ($wmTmpPath !== null) @unlink($wmTmpPath);
                    }
                }
            }

            $response = [
                "status" => "OK",
                "photo" => [
                    "id"            => $result['id'],
                    "filename"      => $result['filename'],
                    "storagePath"   => $result['storagePath'],
                    "thumbnailPath" => $result['thumbnailPath'],
                    "lqip"          => $result['lqip'] ?? null,
                    "createdAt"     => $createdAt,
                ],
            ];

            if ($wasAutoCoverSet) {
                $response["autoSetCover"] = [
                    "photoId"      => $result['id'],
                    "coverPhotoId" => $result['id'],
                ];
            }

            echo json_encode($response);
            exit;
        } catch (Throwable $e) {
            // CLEANUP: Remove uploaded files if DB insert failed
            safeDeleteUploadedFile($result['storagePath']);
            if (!empty($result['thumbnailPath'])) {
                safeDeleteUploadedFile($result['thumbnailPath']);
            }
            throw $e;
        }
    }

    if ($method === 'DELETE') {
        if (empty($photoId)) {
            http_response_code(400);
            echo json_encode(["error" => "Photo ID is required."]);
            exit;
        }

        $stmt = $pdo->prepare("SELECT id, storagePath, thumbnailPath FROM `Photo` WHERE id = ? AND collectionId = ? LIMIT 1");
        $stmt->execute([$photoId, $collectionId]);
        $photo = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$photo) {
            http_response_code(404);
            echo json_encode(["error" => "Photo not found."]);
            exit;
        }

        // Delete original file from disk (validates path is within uploads directory)
        safeDeleteUploadedFile($photo['storagePath']);

        // Delete thumbnail from disk if it exists
        if (!empty($photo['thumbnailPath'])) {
            safeDeleteUploadedFile($photo['thumbnailPath']);
        }

        // Delete watermarked versions from R2
        r2Delete('collections/' . $collectionId . '/watermarked/' . $photoId . '_wm.jpg');
        r2Delete('collections/' . $collectionId . '/watermarked/' . $photoId . '_wm_full.jpg');

        $pdo->prepare("DELETE FROM `Photo` WHERE id = ? AND collectionId = ?")->execute([$photoId, $collectionId]);

        echo json_encode(["status" => "OK"]);
        exit;
    }

    http_response_code(405);
    echo json_encode(["error" => "Method not allowed"]);

} catch (Throwable $e) {
    error_log("Photo handler error: " . $e->getMessage());
    http_response_code(500);
    echo json_encode(["error" => "Server error"]);
}
