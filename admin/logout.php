<?php
require __DIR__ . '/bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    exit;
}

verifyCsrf();

if (currentAdmin()) {
    logActivity('Signed out');
}

$_SESSION = [];

setcookie(session_name(), '', [
    'expires' => time() - 3600,
    'path' => '/admin/',
    'secure' => true,
    'httponly' => true,
    'samesite' => 'Strict',
]);

session_destroy();

redirect('/admin/login.php');
