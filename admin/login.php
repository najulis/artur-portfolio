<?php
require __DIR__ . '/bootstrap.php';

if (currentAdmin()) {
    redirect('/admin/');
}

$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verifyCsrf();

    $email = strtolower(trim((string) ($_POST['email'] ?? '')));
    $password = (string) ($_POST['password'] ?? '');

    $identifier = hash(
        'sha256',
        $_SERVER['REMOTE_ADDR'] ?? 'unknown'
    );

    $pdo->exec("
        DELETE FROM login_attempts
        WHERE created_at < NOW() - INTERVAL 1 DAY
    ");

    $stmt = $pdo->prepare("
        SELECT COUNT(*) FROM login_attempts
        WHERE identifier = ?
        AND created_at > NOW() - INTERVAL 15 MINUTE
    ");

    $stmt->execute([$identifier]);

    if ((int) $stmt->fetchColumn() >= 5) {
        $error = 'Too many attempts. Try again in 15 minutes.';
    } else {
        $stmt = $pdo->prepare(
            'INSERT INTO login_attempts (identifier) VALUES (?)'
        );

        $stmt->execute([$identifier]);

        $stmt = $pdo->prepare(
            'SELECT * FROM admins WHERE email = ?'
        );

        $stmt->execute([$email]);

        $admin = $stmt->fetch();

        if ($admin && password_verify($password, $admin['password_hash'])) {
            session_regenerate_id(true);

            $_SESSION['admin_id'] = (int) $admin['id'];
            $_SESSION['last_activity'] = time();

            unset($_SESSION['csrf']);

            $stmt = $pdo->prepare(
                'DELETE FROM login_attempts WHERE identifier = ?'
            );

            $stmt->execute([$identifier]);

            logActivity('Signed in');

            redirect('/admin/');
        }

        $error = 'Invalid email or password.';
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Sign in — Portfolio Studio</title>
    <link rel="stylesheet" href="style.css?v=4">
</head>
<body class="login-page">

<div class="login-card">
    <div class="brand-mark">AM.</div>

    <span class="eyebrow">PORTFOLIO STUDIO</span>

    <h1>Welcome back.</h1>

    <p class="muted">Sign in to manage your portfolio.</p>

    <?php if ($error): ?>
        <div class="error"><?= e($error) ?></div>
    <?php endif; ?>

    <form method="post">
        <input type="hidden" name="csrf" value="<?= e(csrf()) ?>">

        <label>Email address</label>
        <input
            type="email"
            name="email"
            autocomplete="username"
            required
        >

        <label>Password</label>
        <input
            type="password"
            name="password"
            autocomplete="current-password"
            required
        >

        <button class="primary" type="submit">
            Sign in →
        </button>
    </form>

    <a class="back-link" href="/">
        ← Back to portfolio
    </a>
</div>

</body>
</html>
