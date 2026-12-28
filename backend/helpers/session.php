<?php
// backend/helpers/session.php
// Session management with inactivity timeout

require_once __DIR__ . '/../db.php';

// 30 minutes inactivity timeout. Appropriate for photographer workflow:
// - Short enough to protect client data if browser left open
// - Long enough for typical editing/uploading sessions
// - Matches industry standard for sensitive data applications
define('SESSION_TIMEOUT', 1800);

/** Changes whenever the password does. Kept in the session, so a new password ends the other sessions. */
function passwordFingerprint(?string $passwordHash): string {
    return hash('sha256', (string) $passwordHash);
}

/** Ends the session on the server and removes its cookie. */
function destroySession(): void {
    session_unset();
    session_destroy();
    setcookie(session_name(), '', time() - 3600, '/', '.pixelforge.pro', true, true);
}

/**
 * Whether the signed-in user may stay signed in: the account exists, is active and has the same
 * password as at sign-in. Also refreshes the role, so a removed admin right stops working at once.
 */
function isSessionUserValid(): bool {
    $stmt = getDbConnection()->prepare('SELECT role, status, password FROM `User` WHERE id = ? LIMIT 1');
    $stmt->execute([$_SESSION['user_id']]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$user || $user['status'] !== 'ACTIVE') {
        return false;
    }

    // Sessions from before this check have no fingerprint yet
    $fingerprint = passwordFingerprint($user['password']);
    $_SESSION['password_fp'] ??= $fingerprint;
    $_SESSION['role'] = $user['role'];
    return hash_equals($_SESSION['password_fp'], $fingerprint);
}

function startSessionWithTimeout(): bool {
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }

    // Check for session timeout
    if (isset($_SESSION['last_activity'])) {
        if (time() - $_SESSION['last_activity'] > SESSION_TIMEOUT) {
            // Session expired — destroy it
            session_unset();
            session_destroy();
            // Start a fresh session for CSRF etc.
            session_start();
            return false;
        }
    }

    // Validate User-Agent binding (session hijack detection)
    if (isset($_SESSION['user_agent'])) {
        $currentUserAgent = $_SERVER['HTTP_USER_AGENT'] ?? '';
        if ($_SESSION['user_agent'] !== $currentUserAgent) {
            // User-Agent mismatch — possible session hijack
            session_unset();
            session_destroy();
            session_start();
            return false;
        }
    }

    if (isset($_SESSION['user_id']) && !isSessionUserValid()) {
        session_unset();
        session_destroy();
        session_start();
        return false;
    }

    // Update last activity timestamp
    $_SESSION['last_activity'] = time();
    return true;
}
