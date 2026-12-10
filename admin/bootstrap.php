<?php
declare(strict_types=1);

ini_set('display_errors', '0');
ini_set('session.use_strict_mode', '1');

header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: same-origin');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');

session_name('portfolio_admin');

session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/admin/',
    'secure' => true,
    'httponly' => true,
    'samesite' => 'Strict',
]);

session_start();

$config = require '/home/arturmir/portfolio-private/config.php';
$db = $config['db'];

$pdo = new PDO(
    "mysql:host={$db['host']};port={$db['port']};dbname={$db['name']};charset={$db['charset']}",
    $db['user'],
    $db['password'],
    [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]
);

$pdo->exec("
    CREATE TABLE IF NOT EXISTS admins (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
");

$pdo->exec("
    CREATE TABLE IF NOT EXISTS activity_log (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        admin_id INT UNSIGNED,
        action VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
");

$pdo->exec("
    CREATE TABLE IF NOT EXISTS login_attempts (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        identifier CHAR(64) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX (identifier, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
");

function e(string $value): string {
    return htmlspecialchars(
        $value,
        ENT_QUOTES | ENT_SUBSTITUTE,
        'UTF-8'
    );
}

function csrf(): string {
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }

    return $_SESSION['csrf'];
}

function verifyCsrf(): void {
    if (!hash_equals(csrf(), (string) ($_POST['csrf'] ?? ''))) {
        http_response_code(403);
        exit('Invalid request.');
    }
}

function redirect(string $path): never {
    header('Location: ' . $path);
    exit;
}

function currentAdmin(): ?array {
    global $pdo;

    if (empty($_SESSION['admin_id'])) {
        return null;
    }

    if (time() - ($_SESSION['last_activity'] ?? 0) > 7200) {
        unset($_SESSION['admin_id']);
        return null;
    }

    $stmt = $pdo->prepare(
        'SELECT id, name, email FROM admins WHERE id = ?'
    );

    $stmt->execute([$_SESSION['admin_id']]);

    $admin = $stmt->fetch();

    if (!$admin) {
        unset($_SESSION['admin_id']);
        return null;
    }

    $_SESSION['last_activity'] = time();

    return $admin;
}

function requireAdmin(): array {
    $admin = currentAdmin();

    if (!$admin) {
        redirect('/admin/login.php');
    }

    return $admin;
}

function logActivity(string $action, ?int $adminId = null): void {
    global $pdo;

    $stmt = $pdo->prepare(
        'INSERT INTO activity_log (admin_id, action) VALUES (?, ?)'
    );

    $stmt->execute([
        $adminId ?? $_SESSION['admin_id'] ?? null,
        $action,
    ]);
}
