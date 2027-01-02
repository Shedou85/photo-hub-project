<?php
header('Content-Type: application/json');
if (session_status() === PHP_SESSION_NONE) {
    session_start(); // The CSRF check has normally started it
}
session_destroy();
setcookie(session_name(), '', time() - 3600, '/', '.pixelforge.pro', true, true);
echo json_encode(["status" => "OK"]);
