<?php
require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../helpers/session.php';
require_once __DIR__ . '/../helpers/locale.php';
require_once __DIR__ . '/../helpers/account-limits.php';

header('Content-Type: application/json');

if (!startSessionWithTimeout() || !isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(["error" => "Not authenticated"]);
    exit;
}

$userId = $_SESSION['user_id'];

try {
    $pdo = getDbConnection();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        // Handle GET request - paginated collection list for the user
        $page   = max(1, (int) ($_GET['page']  ?? 1));
        $limit  = max(1, min(50, (int) ($_GET['limit'] ?? 12)));
        $offset = ($page - 1) * $limit;
        $status = $_GET['status'] ?? '';

        $allowedStatuses = ['DRAFT', 'SELECTING', 'REVIEWING', 'DELIVERED', 'DOWNLOADED', 'ARCHIVED'];

        $sortMap = [
            'createdAt_desc' => 'c.createdAt DESC',
            'createdAt_asc'  => 'c.createdAt ASC',
            'name_asc'       => 'c.name ASC',
            'name_desc'      => 'c.name DESC',
            'status_asc'     => 'c.status ASC',
        ];
        $sort        = $_GET['sort'] ?? 'createdAt_desc';
        $orderClause = $sortMap[$sort] ?? $sortMap['createdAt_desc'];

        $search = substr(trim($_GET['search'] ?? ''), 0, 100);

        $conditions = ['c.userId = ?'];
        $params     = [$userId];

        if ($status !== '' && in_array($status, $allowedStatuses, true)) {
            $conditions[] = 'c.status = ?';
            $params[]     = $status;
        }

        // archived=1: only archived ones, archived=0: all the others
        $archived = $_GET['archived'] ?? '';
        if ($archived === '1' || $archived === '0') {
            $conditions[] = $archived === '1' ? "c.status = 'ARCHIVED'" : "c.status <> 'ARCHIVED'";
        }

        if ($search !== '') {
            $conditions[] = '(c.name LIKE ? OR c.clientName LIKE ?)';
            $escapedSearch = str_replace(['%', '_'], ['\\%', '\\_'], $search);
            $searchParam   = '%' . $escapedSearch . '%';
            $params[]      = $searchParam;
            $params[]      = $searchParam;
        }

        $whereClause = 'WHERE ' . implode(' AND ', $conditions);

        // Count total matching
        $countStmt = $pdo->prepare("SELECT COUNT(*) FROM `Collection` c $whereClause");
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();

        // Fetch paginated results
        $dataParams = $params;
        $dataParams[] = $limit;
        $dataParams[] = $offset;

        $dataStmt = $pdo->prepare("
            SELECT c.id, c.name, c.status, c.clientName, c.clientEmail, c.shareId,
                   c.coverPhotoId, c.autoArchiveAt, c.archivedAt, c.deleteAt,
                   c.createdAt, c.updatedAt, c.isPortfolioOnly,
                   c.clientLocale, c.selectionLimit, c.emailNotifications,
                   CASE
                     WHEN c.status IN ('DELIVERED','DOWNLOADED','ARCHIVED') AND ep_cover.coverPath IS NOT NULL
                       THEN ep_cover.coverPath
                     ELSE COALESCE(p.thumbnailPath, ep_cover.coverPath)
                   END as coverPhotoPath,
                   CASE
                     WHEN c.status IN ('DELIVERED','DOWNLOADED','ARCHIVED') AND COALESCE(epc.editedCount, 0) > 0
                       THEN epc.editedCount
                     ELSE COALESCE(pc.photoCount, 0)
                   END as photoCount,
                   COALESCE(epc.editedCount, 0) as editedCount
            FROM `Collection` c
            LEFT JOIN `Photo` p ON c.coverPhotoId = p.id
            LEFT JOIN (
                SELECT collectionId,
                       COALESCE(MIN(thumbnailPath), MIN(storagePath)) as coverPath
                FROM `EditedPhoto`
                GROUP BY collectionId
            ) ep_cover ON c.id = ep_cover.collectionId
            LEFT JOIN (
                SELECT collectionId, COUNT(*) as photoCount
                FROM `Photo`
                GROUP BY collectionId
            ) pc ON pc.collectionId = c.id
            LEFT JOIN (
                SELECT collectionId, COUNT(*) as editedCount
                FROM `EditedPhoto`
                GROUP BY collectionId
            ) epc ON epc.collectionId = c.id
            $whereClause
            ORDER BY $orderClause
            LIMIT ? OFFSET ?
        ");

        $paramIndex = 1;
        foreach ($params as $paramValue) {
            $dataStmt->bindValue($paramIndex++, $paramValue, PDO::PARAM_STR);
        }
        $dataStmt->bindValue($paramIndex++, $limit,  PDO::PARAM_INT);
        $dataStmt->bindValue($paramIndex,   $offset, PDO::PARAM_INT);
        $dataStmt->execute();

        $collections = $dataStmt->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode([
            "status" => "OK",
            "collections" => $collections,
            "pagination" => [
                "total"      => $total,
                "page"       => $page,
                "limit"      => $limit,
                "totalPages" => (int) ceil($total / $limit),
            ]
        ]);
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        // Handle POST request - create a new collection
        $data = json_decode(file_get_contents('php://input'), true);

        $name = $data['name'] ?? null;
        $clientName = $data['clientName'] ?? null;
        $clientEmail = readClientEmail($data['clientEmail'] ?? null);
        $clientLocale = readLocale($data['clientLocale'] ?? null);
        // A finished collection for the public profile: no client, no selection step
        $isPortfolioOnly = ($data['isPortfolioOnly'] ?? false) === true;
        $status = $isPortfolioOnly ? 'DELIVERED' : 'DRAFT';

        if (empty($name)) {
            http_response_code(400);
            echo json_encode(["error" => "Collection name is required."]);
            exit;
        }

        if ($clientEmail === false) {
            http_response_code(400);
            echo json_encode(["error" => "CLIENT_EMAIL_INVALID"]);
            exit;
        }

        // Emails are on from the start. A collection for the public profile has nobody to write to.
        $settings = ['selectionLimit' => null, 'emailNotifications' => $isPortfolioOnly ? 0 : 1];
        // Settings of another collection. Its client, password, dates, folders and photos stay behind.
        if (isset($data['copySettingsFrom']) && !$isPortfolioOnly) {
            $stmt = $pdo->prepare("SELECT selectionLimit, emailNotifications FROM `Collection` WHERE id = ? AND userId = ? LIMIT 1");
            $stmt->execute([$data['copySettingsFrom'], $userId]);
            $settings = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$settings) {
                http_response_code(404);
                echo json_encode(["error" => "Collection not found."]);
                exit;
            }
        }

        // Plan-based collection limits
        $planStmt = $pdo->prepare("SELECT plan, subscriptionStatus, collectionsCreatedCount, trialEndsAt, createdAt FROM `User` WHERE id = ? LIMIT 1");
        $planStmt->execute([$userId]);
        $userData = $planStmt->fetch(PDO::FETCH_ASSOC);
        $userPlan = $userData['plan'];
        $subStatus = $userData['subscriptionStatus'];
        $totalCreated = (int)$userData['collectionsCreatedCount'];

        if (!UNLIMITED_ACCESS) {
            // Auto-downgrade expired trial if not yet marked (skip admins)
            if ($userPlan === 'FREE_TRIAL' && ($_SESSION['role'] ?? '') !== 'ADMIN') {
                // Backfill trialEndsAt if NULL (legacy/Google OAuth accounts)
                if ($userData['trialEndsAt'] === null) {
                    $backfillDate = new DateTime($userData['createdAt']);
                    $backfillDate->modify('+30 days');
                    $backfillStr = $backfillDate->format('Y-m-d H:i:s.v');
                    $pdo->prepare("UPDATE `User` SET trialEndsAt = ? WHERE id = ? AND trialEndsAt IS NULL")
                        ->execute([$backfillStr, $userId]);
                    $userData['trialEndsAt'] = $backfillStr;
                }
                if ($subStatus !== 'INACTIVE') {
                    $trialEnd = new DateTime($userData['trialEndsAt']);
                    if (new DateTime() >= $trialEnd) {
                        $pdo->prepare("UPDATE `User` SET subscriptionStatus = 'INACTIVE', planDowngradedAt = ? WHERE id = ? AND plan = 'FREE_TRIAL'")
                            ->execute([date('Y-m-d H:i:s.v'), $userId]);
                        $subStatus = 'INACTIVE';
                    }
                }
            }

            if ($userPlan === 'FREE_TRIAL') {
                if ($subStatus === 'INACTIVE') {
                    // Expired trial: cumulative limit of 5 total collections ever created
                    if ($totalCreated >= 5) {
                        http_response_code(403);
                        echo json_encode(['error' => 'COLLECTION_LIMIT_REACHED', 'limit' => 5, 'type' => 'cumulative']);
                        exit;
                    }
                } else {
                    // Active trial: STANDARD-level limit of 20 active collections
                    $countStmt = $pdo->prepare(
                        "SELECT COUNT(*) FROM `Collection` WHERE userId = ? AND status != 'ARCHIVED'"
                    );
                    $countStmt->execute([$userId]);
                    $activeCount = (int)$countStmt->fetchColumn();

                    if ($activeCount >= 20) {
                        http_response_code(403);
                        echo json_encode(['error' => 'COLLECTION_LIMIT_REACHED', 'limit' => 20]);
                        exit;
                    }
                }
            } elseif ($userPlan === 'STANDARD') {
                $countStmt = $pdo->prepare(
                    "SELECT COUNT(*) FROM `Collection` WHERE userId = ? AND status != 'ARCHIVED'"
                );
                $countStmt->execute([$userId]);
                $activeCount = (int)$countStmt->fetchColumn();

                if ($activeCount >= 20) {
                    http_response_code(403);
                    echo json_encode(['error' => 'COLLECTION_LIMIT_REACHED', 'limit' => 20]);
                    exit;
                }
            }
            // PRO plan: no limits

            // Only PRO users can have notifications on
            if ($userPlan !== 'PRO') {
                $settings['emailNotifications'] = 0;
            }
        }

        // Generate CUID for the new collection
        $collectionId = generateCuid();
        $shareId = bin2hex(random_bytes(16)); // 128-bit entropy shareId
        $currentDateTime = date('Y-m-d H:i:s.v');

        $stmt = $pdo->prepare("
            INSERT INTO `Collection` (id, name, clientName, clientEmail, clientLocale, userId, createdAt, updatedAt, shareId, status, isPortfolioOnly, portfolioTitle, selectionLimit, emailNotifications)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([
            $collectionId, $name, $clientName, $clientEmail, $clientLocale, $userId, $currentDateTime, $currentDateTime, $shareId,
            $status, $isPortfolioOnly ? 1 : 0,
            // The name is a suggested public title here, because it was not given for a client
            $isPortfolioOnly ? mb_substr($name, 0, 120) : null,
            $settings['selectionLimit'], $settings['emailNotifications'],
        ]);

        $pdo->prepare("UPDATE `User` SET collectionsCreatedCount = collectionsCreatedCount + 1 WHERE id = ?")->execute([$userId]);

        echo json_encode([
            "status" => "OK",
            "message" => "Collection created successfully!",
            "collection" => [
                "id" => $collectionId,
                "name" => $name,
                "shareId" => $shareId,
                "status" => $status,
                "createdAt" => $currentDateTime,
                "updatedAt" => $currentDateTime
            ]
        ]);
        exit;
    }

    // If method is not GET or POST
    http_response_code(405);
    echo json_encode(["error" => "Method not allowed"]);

} catch (Throwable $e) {
    http_response_code(500);
    error_log($e->getMessage());
    echo json_encode(["error" => "Internal server error."]);
}
