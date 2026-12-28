<?php
require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../helpers/session.php';
require_once __DIR__ . '/../helpers/locale.php';

header('Content-Type: application/json');

if (!startSessionWithTimeout() || !isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(["error" => "Not authenticated"]);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'PATCH') {
    http_response_code(405);
    echo json_encode(["error" => "Method not allowed"]);
    exit;
}

$data = json_decode(file_get_contents('php://input'), true);

if (!is_array($data) || empty($data)) {
    http_response_code(400);
    echo json_encode(["error" => "No data provided"]);
    exit;
}

$setParts = [];
$params = [];

try {
    $pdo = getDbConnection();

    if (array_key_exists('name', $data)) {
        $name = $data['name'];
        if ($name !== null && mb_strlen($name) > 100) {
            http_response_code(400);
            echo json_encode(["error" => "Name must be 100 characters or less"]);
            exit;
        }
        $setParts[] = "name = ?";
        $params[] = $name;
    }

    if (array_key_exists('bio', $data)) {
        $bio = $data['bio'];
        if ($bio !== null && mb_strlen($bio) > 1000) {
            http_response_code(400);
            echo json_encode(["error" => "Bio must be 1000 characters or less"]);
            exit;
        }
        $setParts[] = "bio = ?";
        $params[] = $bio;
    }

    if (array_key_exists('brandingColor', $data)) {
        $brandingColor = $data['brandingColor'];
        if ($brandingColor !== null) {
            if (!preg_match('/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/', $brandingColor)) {
                http_response_code(400);
                echo json_encode(["error" => "Invalid color format. Use hex format (e.g. #ff5500)"]);
                exit;
            }
        }
        $setParts[] = "brandingColor = ?";
        $params[] = $brandingColor;
    }

    if (array_key_exists('brandingSettings', $data)) {
        $brandingSettings = $data['brandingSettings'];
        if ($brandingSettings !== null && !is_array($brandingSettings)) {
            http_response_code(400);
            echo json_encode(["error" => "brandingSettings must be an object"]);
            exit;
        }
        $setParts[] = "brandingSettings = ?";
        $params[] = $brandingSettings !== null ? json_encode($brandingSettings) : null;
    }

    if (array_key_exists('locale', $data)) {
        $locale = readLocale($data['locale']);
        if ($locale === null) {
            http_response_code(400);
            echo json_encode(["error" => "Unsupported language"]);
            exit;
        }
        $setParts[] = "locale = ?";
        $params[] = $locale;
    }

    if (array_key_exists('newPassword', $data)) {
        $newPassword = $data['newPassword'];

        $hashStmt = $pdo->prepare("SELECT password FROM `User` WHERE id = ? LIMIT 1");
        $hashStmt->execute([$_SESSION['user_id']]);
        $row = $hashStmt->fetch(PDO::FETCH_ASSOC);
        $currentHash = $row['password'] ?? null;

        if ($currentHash !== null) {
            $currentPassword = $data['currentPassword'] ?? '';
            if (!password_verify((string) $currentPassword, $currentHash)) {
                http_response_code(400);
                echo json_encode(["error" => "Current password is incorrect"]);
                exit;
            }
        }

        if (mb_strlen((string) $newPassword) < 8 || mb_strlen((string) $newPassword) > 72) {
            http_response_code(400);
            echo json_encode(["error" => "Password must be between 8 and 72 characters"]);
            exit;
        }

        $newHash = password_hash((string) $newPassword, PASSWORD_DEFAULT);
        $setParts[] = "password = ?";
        $params[] = $newHash;
    }

    if (empty($setParts)) {
        http_response_code(400);
        echo json_encode(["error" => "No valid fields to update"]);
        exit;
    }

    $setParts[] = "updatedAt = NOW(3)";
    $params[] = $_SESSION['user_id'];
    $stmt = $pdo->prepare("
        UPDATE `User`
        SET " . implode(', ', $setParts) . "
        WHERE id = ?
    ");
    $stmt->execute($params);

    // Stay signed in here; every other session ends because its fingerprint is now old
    if (isset($newHash)) {
        session_regenerate_id(true);
        $_SESSION['password_fp'] = passwordFingerprint($newHash);
    }

    $stmt = $pdo->prepare("
        SELECT id, name, email, bio, createdAt, plan, role, subscriptionStatus,
               trialEndsAt, planDowngradedAt, collectionsCreatedCount, emailVerified,
               brandingLogoUrl, brandingColor, brandingSettings, locale,
               (password IS NOT NULL) AS hasPassword
        FROM `User`
        WHERE id = ?
        LIMIT 1
    ");
    $stmt->execute([$_SESSION['user_id']]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);
    if ($user) {
        $user['hasPassword'] = (bool) $user['hasPassword'];
        if (!empty($user['brandingSettings'])) {
            $decoded = json_decode($user['brandingSettings'], true);
            $user['brandingSettings'] = json_last_error() === JSON_ERROR_NONE ? $decoded : null;
        } else {
            $user['brandingSettings'] = null;
        }
    }

    // Format datetime fields as ISO 8601 with timezone for correct frontend parsing
    foreach (['createdAt', 'trialEndsAt', 'planDowngradedAt'] as $dtField) {
        if (!empty($user[$dtField])) {
            $user[$dtField] = (new DateTime($user[$dtField]))->format('c');
        }
    }

    echo json_encode([
        "status" => "OK",
        "user" => $user
    ]);

} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(["error" => "Server error"]);
}
