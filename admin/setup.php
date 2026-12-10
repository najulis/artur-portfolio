<?php
require __DIR__ . '/bootstrap.php';

$setupToken = (string) ($config['setup_token'] ?? '');

if (strlen($setupToken) < 32) {
    http_response_code(404);
    exit;
}

if ((int) $pdo->query('SELECT COUNT(*) FROM admins')->fetchColumn() > 0) {
    http_response_code(404);
    exit;
}

$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verifyCsrf();

    $token = (string) ($_POST['token'] ?? '');
    $name = trim((string) ($_POST['name'] ?? ''));
    $email = strtolower(trim((string) ($_POST['email'] ?? '')));
    $password = (string) ($_POST['password'] ?? '');

    if (!hash_equals($setupToken, $token)) {
        $error = 'Invalid setup token.';
    } elseif (
        $name === '' ||
        mb_strlen($name) > 100 ||
        strlen($email) > 255 ||
        !filter_var($email, FILTER_VALIDATE_EMAIL) ||
        strlen($password) < 14 ||
        strlen($password) > 72
    ) {
        $error = 'Enter valid account details and a password of 14–72 bytes.';
    } else {
        $locked = (int) $pdo->query(
            "SELECT GET_LOCK('portfolio_initial_setup', 5)"
        )->fetchColumn();

        if ($locked !== 1) {
            http_response_code(503);
            exit('Setup temporarily unavailable.');
        }

        try {
            if ((int) $pdo->query('SELECT COUNT(*) FROM admins')->fetchColumn() > 0) {
                http_response_code(404);
                exit;
            }

            $stmt = $pdo->prepare("
                INSERT INTO admins (name, email, password_hash)
                VALUES (?, ?, ?)
            ");

            $stmt->execute([
                $name,
                $email,
                password_hash($password, PASSWORD_DEFAULT),
            ]);

            logActivity(
                'Initial administrator created',
                (int) $pdo->lastInsertId()
            );
        } finally {
            $pdo->query(
                "SELECT RELEASE_LOCK('portfolio_initial_setup')"
            );
        }

        redirect('/admin/login.php');
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Initial setup — Portfolio Studio</title>
    <link rel="stylesheet" href="style.css?v=2">
</head>
<body class="login-page">

<div class="login-card">
    <div class="brand-mark">AM.</div>

    <span class="eyebrow">INITIAL SETUP</span>

    <h1>Get started.</h1>

    <p class="muted">Create the first administrator account.</p>

    <?php if ($error): ?>
        <div class="error"><?= e($error) ?></div>
    <?php endif; ?>

    <form method="post">
        <input type="hidden" name="csrf" value="<?= e(csrf()) ?>">

        <label>Private setup token</label>
        <input name="token" type="password" required>

        <label>Name</label>
        <input name="name" required>

        <label>Email</label>
        <input name="email" type="email" required>

        <label>Password</label>
        <input
            name="password"
            type="password"
            minlength="14"
            maxlength="72"
            autocomplete="new-password"
            required
        >

        <button class="primary" type="submit">
            Create account →
        </button>
    </form>
</div>

</body>
</html>
