<?php
/**
 * GET   /collections/{id}/portfolio — whether the collection is on the public profile
 * PATCH /collections/{id}/portfolio — { isPublic: bool, title: string }
 *
 * The public title is separate because the collection name often holds the client's name.
 */

require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../utils.php';
require_once __DIR__ . '/../helpers/session.php';

header('Content-Type: application/json');

if (!startSessionWithTimeout() || !isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(['error' => 'Not authenticated']);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'];
if (!in_array($method, ['GET', 'PATCH'], true)) {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

$collectionId = parseRouteParts()[1] ?? '';
$userId = $_SESSION['user_id'];

try {
    $pdo = getDbConnection();

    $stmt = $pdo->prepare(
        'SELECT c.status, c.isPublicPortfolio, c.portfolioTitle, u.username, u.isProfilePublic
         FROM `Collection` c JOIN `User` u ON u.id = c.userId
         WHERE c.id = ? AND c.userId = ? LIMIT 1'
    );
    $stmt->execute([$collectionId, $userId]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$row) {
        http_response_code(404);
        echo json_encode(['error' => 'Collection not found.']);
        exit;
    }

    $isPublic = (bool) $row['isPublicPortfolio'];
    $title = $row['portfolioTitle'];

    if ($method === 'PATCH') {
        $data = json_decode(file_get_contents('php://input'), true);
        $isPublic = ($data['isPublic'] ?? false) === true;
        $title = is_string($data['title'] ?? null) ? trim($data['title']) : '';

        $error = null;
        if (mb_strlen($title) > 120) {
            $error = 'TITLE_TOO_LONG';
        } elseif ($isPublic && $title === '') {
            $error = 'TITLE_REQUIRED';
        } elseif ($isPublic && !in_array($row['status'], ['DELIVERED', 'DOWNLOADED'], true)) {
            $error = 'NOT_DELIVERED';
        }
        if ($error !== null) {
            http_response_code(400);
            echo json_encode(['error' => $error]);
            exit;
        }

        $title = $title !== '' ? $title : null;
        $pdo->prepare('UPDATE `Collection` SET isPublicPortfolio = ?, portfolioTitle = ?, updatedAt = ? WHERE id = ? AND userId = ?')
            ->execute([$isPublic ? 1 : 0, $title, date('Y-m-d H:i:s.v'), $collectionId, $userId]);
    }

    echo json_encode([
        'status' => 'OK',
        'portfolio' => [
            'isPublic' => $isPublic,
            'title' => $title,
            // Set only when the profile itself is published
            'username' => $row['isProfilePublic'] ? $row['username'] : null,
        ],
    ]);

    // Prepare the gallery photos after the answer is sent, so the first visitor
    // does not wait. Whatever does not fit in the time limit is made on first view.
    $finish = current(array_filter(['fastcgi_finish_request', 'litespeed_finish_request'], 'function_exists'));
    if ($method === 'PATCH' && $isPublic && $finish) {
        session_write_close();
        ignore_user_abort(true);
        set_time_limit(300);
        $finish();

        require_once __DIR__ . '/../helpers/portfolio-preview.php';
        $stmt = $pdo->prepare('SELECT id, storagePath FROM `EditedPhoto` WHERE collectionId = ? ORDER BY filename, id');
        $stmt->execute([$collectionId]);
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $photo) {
            ensurePortfolioPreview($collectionId, $photo, true);
        }
    }

} catch (Throwable $e) {
    error_log('Collection portfolio error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'Server error']);
}
