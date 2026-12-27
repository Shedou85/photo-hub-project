<?php
require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../helpers/session.php';
require_once __DIR__ . '/../helpers/r2.php';
require_once __DIR__ . '/../helpers/watermark.php';

header('Content-Type: application/json');

if (!startSessionWithTimeout() || !isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(["error" => "Not authenticated"]);
    exit;
}

// Extract collection ID from the URL: /collections/{id}
$requestUri = $_SERVER['REQUEST_URI'];
$requestUri = strtok($requestUri, '?');
$basePath = '/backend';
if (strpos($requestUri, $basePath) === 0) {
    $requestUri = substr($requestUri, strlen($basePath));
}
$requestUri = rtrim($requestUri, '/');

$parts = explode('/', ltrim($requestUri, '/'));
// parts: ['collections', collectionId]
$collectionId = $parts[1] ?? '';

if (empty($collectionId)) {
    http_response_code(400);
    echo json_encode(["error" => "Collection ID is required."]);
    exit;
}

$userId = $_SESSION['user_id'];
$method = $_SERVER['REQUEST_METHOD'];

try {
    $pdo = getDbConnection();
    $isAdmin = ($_SESSION['role'] ?? '') === 'ADMIN';

    if ($method === 'GET') {
        if ($isAdmin) {
            $stmt = $pdo->prepare("
                SELECT id, name, status, clientName, clientEmail, shareId, deliveryToken, coverPhotoId, originalsCleanupAt, autoArchiveAt, archivedAt, deleteAt, sourceFolder, lightroomPath, expiresAt, allowPromotionalUse, password, selectionLimit, emailNotifications, isPortfolioOnly, createdAt, updatedAt
                FROM `Collection`
                WHERE id = ?
                LIMIT 1
            ");
            $stmt->execute([$collectionId]);
        } else {
            $stmt = $pdo->prepare("
                SELECT id, name, status, clientName, clientEmail, shareId, deliveryToken, coverPhotoId, originalsCleanupAt, autoArchiveAt, archivedAt, deleteAt, sourceFolder, lightroomPath, expiresAt, allowPromotionalUse, password, selectionLimit, emailNotifications, isPortfolioOnly, createdAt, updatedAt
                FROM `Collection`
                WHERE id = ? AND userId = ?
                LIMIT 1
            ");
            $stmt->execute([$collectionId, $userId]);
        }
        $collection = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$collection) {
            http_response_code(404);
            echo json_encode(["error" => "Collection not found."]);
            exit;
        }

        $collection['hasPassword'] = !empty($collection['password']);
        unset($collection['password']);
        $collection['selectionLimit'] = $collection['selectionLimit'] !== null ? (int) $collection['selectionLimit'] : null;
        $collection['emailNotifications'] = (bool) $collection['emailNotifications'];
        $collection['isPortfolioOnly'] = (bool) $collection['isPortfolioOnly'];

        echo json_encode(["status" => "OK", "collection" => $collection]);
        exit;
    }

    if ($method === 'PATCH') {
        // Verify ownership first
        $stmt = $pdo->prepare("SELECT id FROM `Collection` WHERE id = ? AND userId = ? LIMIT 1");
        $stmt->execute([$collectionId, $userId]);
        if (!$stmt->fetch()) {
            http_response_code(404);
            echo json_encode(["error" => "Collection not found."]);
            exit;
        }

        $data = json_decode(file_get_contents('php://input'), true) ?? [];

        // DOWNLOADED is intentionally excluded — it is set automatically by download
        // handlers (zip-download.php, photo-download.php) on first client download.
        // This prevents photographers from manually marking collections as downloaded.
        $validStatuses = ['DRAFT', 'SELECTING', 'REVIEWING', 'DELIVERED', 'ARCHIVED'];
        $allowed = ['name', 'clientName', 'clientEmail', 'expiresAt', 'allowPromotionalUse', 'sourceFolder', 'lightroomPath'];

        $setParts = [];
        $params = [];

        foreach ($allowed as $field) {
            if (array_key_exists($field, $data)) {
                $setParts[] = "`$field` = ?";
                $params[] = $data[$field];
            }
        }

        if (array_key_exists('status', $data)) {
            if (!in_array($data['status'], $validStatuses, true)) {
                http_response_code(400);
                echo json_encode(["error" => "Invalid status value."]);
                exit;
            }

            // Validate lifecycle transition
            $currentStatusStmt = $pdo->prepare("SELECT status FROM `Collection` WHERE id = ? LIMIT 1");
            $currentStatusStmt->execute([$collectionId]);
            $currentStatus = $currentStatusStmt->fetchColumn();

            $allowedTransitions = [
                'DRAFT'      => ['SELECTING'],
                'SELECTING'  => ['DRAFT', 'REVIEWING'],
                'REVIEWING'  => ['SELECTING', 'DELIVERED'],
                'DELIVERED'  => ['DOWNLOADED', 'ARCHIVED'],
                'DOWNLOADED' => ['ARCHIVED'],
                'ARCHIVED'   => ['DOWNLOADED', 'DELIVERED'],
            ];

            $allowed_next = $allowedTransitions[$currentStatus] ?? [];
            if (!in_array($data['status'], $allowed_next, true)) {
                http_response_code(400);
                echo json_encode(["error" => "Invalid status transition from {$currentStatus} to {$data['status']}."]);
                exit;
            }

            // Auto-generate delivery token when transitioning to DELIVERED
            if ($data['status'] === 'DELIVERED') {
                $checkStmt = $pdo->prepare("SELECT deliveryToken FROM `Collection` WHERE id = ? LIMIT 1");
                $checkStmt->execute([$collectionId]);
                $existing = $checkStmt->fetch(PDO::FETCH_ASSOC);

                if (empty($existing['deliveryToken'])) {
                    $deliveryToken = bin2hex(random_bytes(32));
                    $setParts[] = "`deliveryToken` = ?";
                    $params[] = $deliveryToken;
                }

                // Schedule originals cleanup in 7 days
                $cleanupAt = date('Y-m-d H:i:s', strtotime('+7 days'));
                $setParts[] = "`originalsCleanupAt` = ?";
                $params[] = $cleanupAt;

                // Clear cover so collections list falls back to edited photo thumbnail
                $setParts[] = "`coverPhotoId` = NULL";
            }

            // Archive: all users can archive, but plan-specific rules apply
            if ($data['status'] === 'ARCHIVED') {
                $userStmt = $pdo->prepare("SELECT plan FROM `User` WHERE id = ? LIMIT 1");
                $userStmt->execute([$userId]);
                $currentUser = $userStmt->fetch(PDO::FETCH_ASSOC);

                // STANDARD users: max 50 archived collections
                if ($currentUser && $currentUser['plan'] === 'STANDARD') {
                    $archCountStmt = $pdo->prepare("SELECT COUNT(*) FROM `Collection` WHERE userId = ? AND status = 'ARCHIVED'");
                    $archCountStmt->execute([$userId]);
                    if ((int)$archCountStmt->fetchColumn() >= 50) {
                        http_response_code(403);
                        echo json_encode(['error' => 'ARCHIVE_LIMIT_REACHED', 'limit' => 50]);
                        exit;
                    }
                }

                // Set archivedAt timestamp
                $setParts[] = "`archivedAt` = ?";
                $params[] = date('Y-m-d H:i:s.v');

                // Clear autoArchiveAt (no longer relevant)
                $setParts[] = "`autoArchiveAt` = NULL";

                // FREE_TRIAL users: set deleteAt = 14 days from now
                if ($currentUser && $currentUser['plan'] === 'FREE_TRIAL') {
                    $setParts[] = "`deleteAt` = ?";
                    $params[] = date('Y-m-d H:i:s', strtotime('+14 days'));
                }
            }

            // Unarchive: only STANDARD and PRO users can restore from archive
            if ($currentStatus === 'ARCHIVED' && in_array($data['status'], ['DOWNLOADED', 'DELIVERED'], true)) {
                $userStmt = $pdo->prepare("SELECT plan FROM `User` WHERE id = ? LIMIT 1");
                $userStmt->execute([$userId]);
                $currentUser = $userStmt->fetch(PDO::FETCH_ASSOC);
                if (!UNLIMITED_ACCESS && (!$currentUser || $currentUser['plan'] === 'FREE_TRIAL')) {
                    http_response_code(403);
                    echo json_encode(['error' => 'UNARCHIVE_FREE_BLOCKED']);
                    exit;
                }

                // Clear archive-related timestamps
                $setParts[] = "`archivedAt` = NULL";
                $setParts[] = "`deleteAt` = NULL";
            }

            $setParts[] = "`status` = ?";
            $params[] = $data['status'];
        }

        if (array_key_exists('password', $data)) {
            $setParts[] = "`password` = ?";
            $params[] = $data['password'] !== null ? password_hash($data['password'], PASSWORD_DEFAULT) : null;
        }

        if (array_key_exists('selectionLimit', $data)) {
            if ($data['selectionLimit'] === null) {
                $setParts[] = "`selectionLimit` = NULL";
            } else {
                $limit = filter_var($data['selectionLimit'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
                if ($limit === false) {
                    http_response_code(400);
                    echo json_encode(["error" => "selectionLimit must be a positive integer or null."]);
                    exit;
                }
                $setParts[] = "`selectionLimit` = ?";
                $params[] = $limit;
            }
        }

        if (array_key_exists('emailNotifications', $data)) {
            if (!UNLIMITED_ACCESS && $data['emailNotifications']) {
                // PRO gate: only PRO users can enable
                $userStmt = $pdo->prepare("SELECT plan FROM `User` WHERE id = ? LIMIT 1");
                $userStmt->execute([$userId]);
                $currentUser = $userStmt->fetch(PDO::FETCH_ASSOC);
                if (!$currentUser || $currentUser['plan'] !== 'PRO') {
                    http_response_code(403);
                    echo json_encode(['error' => 'EMAIL_NOTIFICATIONS_PRO_ONLY']);
                    exit;
                }
            }
            $setParts[] = "`emailNotifications` = ?";
            $params[] = $data['emailNotifications'] ? 1 : 0;
        }

        if (empty($setParts)) {
            http_response_code(400);
            echo json_encode(["error" => "No valid fields to update."]);
            exit;
        }

        $setParts[] = "`updatedAt` = ?";
        $params[] = date('Y-m-d H:i:s.v');
        $params[] = $collectionId;
        $params[] = $userId;

        $pdo->prepare("UPDATE `Collection` SET " . implode(', ', $setParts) . " WHERE id = ? AND userId = ?")
            ->execute($params);

        $stmt = $pdo->prepare("
            SELECT id, name, status, clientName, clientEmail, shareId, deliveryToken, coverPhotoId, originalsCleanupAt, autoArchiveAt, archivedAt, deleteAt, sourceFolder, lightroomPath, expiresAt, allowPromotionalUse, password, selectionLimit, emailNotifications, isPortfolioOnly, createdAt, updatedAt
            FROM `Collection`
            WHERE id = ? AND userId = ?
            LIMIT 1
        ");
        $stmt->execute([$collectionId, $userId]);
        $collection = $stmt->fetch(PDO::FETCH_ASSOC);

        $collection['hasPassword'] = !empty($collection['password']);
        unset($collection['password']);
        $collection['selectionLimit'] = $collection['selectionLimit'] !== null ? (int) $collection['selectionLimit'] : null;
        $collection['emailNotifications'] = (bool) $collection['emailNotifications'];
        $collection['isPortfolioOnly'] = (bool) $collection['isPortfolioOnly'];

        echo json_encode(["status" => "OK", "collection" => $collection]);

        // Post-response processing for SELECTING and DELIVERED transitions
        if (array_key_exists('status', $data) && in_array($data['status'], ['SELECTING', 'DELIVERED'])) {
            // Flush response to client before heavy processing
            if (function_exists('fastcgi_finish_request')) {
                fastcgi_finish_request();
            } else {
                if (!headers_sent()) header('Connection: close');
                ob_end_flush();
                flush();
            }

            if ($data['status'] === 'DELIVERED') {
                // Send delivery-ready email to client
                try {
                    $notifStmt = $pdo->prepare("
                        SELECT c.emailNotifications, c.name AS collectionName,
                               c.clientEmail, c.clientName, c.deliveryToken, u.plan
                        FROM `Collection` c
                        JOIN `User` u ON c.userId = u.id
                        WHERE c.id = ? LIMIT 1
                    ");
                    $notifStmt->execute([$collectionId]);
                    $notifData = $notifStmt->fetch(PDO::FETCH_ASSOC);

                    if ($notifData && $notifData['emailNotifications'] && (UNLIMITED_ACCESS || $notifData['plan'] === 'PRO')
                        && !empty($notifData['clientEmail']) && !empty($notifData['deliveryToken'])) {
                        require_once __DIR__ . '/../helpers/mailer.php';
                        $deliveryUrl = 'https://pixelforge.pro/deliver/' . $notifData['deliveryToken'];
                        sendDeliveryReadyEmail(
                            $notifData['clientEmail'],
                            $notifData['clientName'] ?? '',
                            $notifData['collectionName'],
                            $deliveryUrl
                        );
                    }
                } catch (\Throwable $e) {
                    error_log('[id.php] Delivery notification failed: ' . $e->getMessage());
                }
            }

            if ($data['status'] === 'SELECTING') {
                $userStmt = $pdo->prepare("SELECT plan FROM `User` WHERE id = ? LIMIT 1");
                $userStmt->execute([$userId]);
                $userData = $userStmt->fetch(PDO::FETCH_ASSOC);
                if (UNLIMITED_ACCESS || ($userData && $userData['plan'] === 'PRO')) {
                    try {
                        generateWatermarkedThumbnails($pdo, $collectionId);
                    } catch (\Throwable $e) {
                        error_log('[id.php] Watermark generation failed for collection ' . $collectionId . ': ' . $e->getMessage());
                    }
                }

                // Send selection-ready email to client
                try {
                    $notifStmt = $pdo->prepare("
                        SELECT c.emailNotifications, c.name AS collectionName,
                               c.clientEmail, c.clientName, c.shareId, u.plan
                        FROM `Collection` c
                        JOIN `User` u ON c.userId = u.id
                        WHERE c.id = ? LIMIT 1
                    ");
                    $notifStmt->execute([$collectionId]);
                    $notifData = $notifStmt->fetch(PDO::FETCH_ASSOC);

                    if ($notifData && $notifData['emailNotifications'] && (UNLIMITED_ACCESS || $notifData['plan'] === 'PRO')
                        && !empty($notifData['clientEmail']) && !empty($notifData['shareId'])) {
                        require_once __DIR__ . '/../helpers/mailer.php';
                        $shareUrl = 'https://pixelforge.pro/share/' . $notifData['shareId'];
                        sendSelectionReadyEmail(
                            $notifData['clientEmail'],
                            $notifData['clientName'] ?? '',
                            $notifData['collectionName'],
                            $shareUrl
                        );
                    }
                } catch (\Throwable $e) {
                    error_log('[id.php] Selection-ready notification failed: ' . $e->getMessage());
                }
            }
        }
        exit;
    }

    if ($method === 'DELETE') {
        // Verify collection belongs to user before cleanup
        $checkStmt = $pdo->prepare("SELECT id FROM `Collection` WHERE id = ? AND userId = ?");
        $checkStmt->execute([$collectionId, $userId]);
        if (!$checkStmt->fetch()) {
            http_response_code(404);
            echo json_encode(["error" => "Collection not found."]);
            exit;
        }

        // Collect all R2 keys for batch deletion
        $r2Keys = [];

        $photoStmt = $pdo->prepare("SELECT id, storagePath, thumbnailPath FROM Photo WHERE collectionId = ?");
        $photoStmt->execute([$collectionId]);
        foreach ($photoStmt->fetchAll(PDO::FETCH_ASSOC) as $photo) {
            if (!empty($photo['storagePath'])) $r2Keys[] = $photo['storagePath'];
            if (!empty($photo['thumbnailPath'])) $r2Keys[] = $photo['thumbnailPath'];
            $r2Keys[] = 'collections/' . $collectionId . '/watermarked/' . $photo['id'] . '_wm.jpg';
            $r2Keys[] = 'collections/' . $collectionId . '/watermarked/' . $photo['id'] . '_wm_full.jpg';
        }

        $editedStmt = $pdo->prepare("SELECT id, storagePath, thumbnailPath FROM EditedPhoto WHERE collectionId = ?");
        $editedStmt->execute([$collectionId]);
        foreach ($editedStmt->fetchAll(PDO::FETCH_ASSOC) as $edited) {
            if (!empty($edited['storagePath'])) $r2Keys[] = $edited['storagePath'];
            if (!empty($edited['thumbnailPath'])) $r2Keys[] = $edited['thumbnailPath'];
            $r2Keys[] = portfolioPreviewKey($collectionId, $edited['id']);
        }

        // Batch delete all R2 objects (1 API call per 1000 keys instead of individual calls)
        if (!empty($r2Keys)) {
            r2DeleteBatch($r2Keys);
        }

        // Clear coverPhotoId to avoid circular FK constraint during cascade delete
        $pdo->prepare("UPDATE `Collection` SET coverPhotoId = NULL WHERE id = ?")->execute([$collectionId]);

        $stmt = $pdo->prepare("DELETE FROM `Collection` WHERE id = ? AND userId = ?");
        $stmt->execute([$collectionId, $userId]);

        echo json_encode(["status" => "OK"]);
        exit;
    }

    http_response_code(405);
    echo json_encode(["error" => "Method not allowed"]);

} catch (Throwable $e) {
    http_response_code(500);
    error_log($e->getMessage());
    echo json_encode(["error" => "Internal server error."]);
}
