<?php
// POST /collections/{id}/client-email: email the client the link of the current stage (again).
// The photographer asked for it, so it is sent even when automatic emails are off.
require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../helpers/session.php';
require_once __DIR__ . '/../helpers/client-email.php';

header('Content-Type: application/json');

if (!startSessionWithTimeout() || !isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(["error" => "Not authenticated"]);
    exit;
}
$userId = $_SESSION['user_id'];
session_write_close(); // Sending can take a while, and other requests must not wait for it

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(["error" => "Method not allowed"]);
    exit;
}

$collectionId = $uriParts[1];

$refuse = function (int $code, string $error): never {
    http_response_code($code);
    echo json_encode(["error" => $error]);
    exit;
};

try {
    $pdo = getDbConnection();
    $read = $pdo->prepare("SELECT clientEmailStatus, clientEmailAt, clientEmailTo FROM `Collection` WHERE id = ? AND userId = ? LIMIT 1");
    $read->execute([$collectionId, $userId]);
    if (!$read->fetch()) {
        $refuse(404, 'Collection not found.');
    }

    $data = clientEmailData($pdo, $collectionId);
    if (!$data) {
        $refuse(400, 'CLIENT_EMAIL_NOT_POSSIBLE');
    }
    if (!planAllowsClientEmail($data)) {
        $refuse(403, 'EMAIL_NOTIFICATIONS_PRO_ONLY');
    }
    if (!empty($data['expiresAt']) && strtotime($data['expiresAt']) < time()) {
        $refuse(400, 'LINK_EXPIRED');
    }
    $claim = claimClientEmail($pdo, $collectionId, $data['clientEmail']);
    if ($claim === null) {
        $refuse(409, 'CLIENT_EMAIL_SENDING');
    }

    ignore_user_abort(true);
    sendClientEmail($pdo, $collectionId, $claim);

    $read->execute([$collectionId, $userId]);
    $row = $read->fetch(PDO::FETCH_ASSOC);
    echo json_encode(['status' => 'OK', 'lastClientEmail' => $row ? withLastClientEmail($row)['lastClientEmail'] : null]);
} catch (Throwable $e) {
    http_response_code(500);
    error_log($e->getMessage());
    echo json_encode(["error" => "Internal server error."]);
}
