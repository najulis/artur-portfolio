<?php
require __DIR__ . '/bootstrap.php';

$admin = requireAdmin();

$error = '';
$success = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verifyCsrf();

    $name = trim((string) ($_POST['name'] ?? ''));
    $email = strtolower(trim((string) ($_POST['email'] ?? '')));
    $password = (string) ($_POST['password'] ?? '');

    if (
        $name === '' ||
        mb_strlen($name) > 100 ||
        strlen($email) > 255 ||
        !filter_var($email, FILTER_VALIDATE_EMAIL) ||
        strlen($password) < 14 ||
        strlen($password) > 72
    ) {
        $error = 'Enter a valid name, email and password of 14–72 bytes.';
    } else {
        try {
            $stmt = $pdo->prepare("
                INSERT INTO admins (name, email, password_hash)
                VALUES (?, ?, ?)
            ");

            $stmt->execute([
                $name,
                $email,
                password_hash($password, PASSWORD_DEFAULT),
            ]);

            logActivity('Created administrator: ' . $email);

            $success = 'Administrator created successfully.';
        } catch (PDOException $exception) {
            $error = 'Account could not be created. Check whether the email already exists.';
        }
    }
}

$accounts = $pdo->query("
    SELECT id, name, email, created_at
    FROM admins
    ORDER BY created_at
")->fetchAll();
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Administrators — Portfolio Studio</title>
    <link rel="stylesheet" href="style.css?v=5">
</head>
<body>

<div class="app">
    <aside class="sidebar">
        <div class="sidebar-brand">
            <div class="brand-mark">AM.</div>
            <strong>Portfolio Studio</strong>
        </div>

        <nav><span class="nav-label">WORKSPACE</span><a class="nav-item" href="/admin/">Overview</a><a class="nav-item" href="/admin/projects.php">Projects</a><a class="nav-item" href="/admin/studio/">New project / Visual editor</a><a class="nav-item" href="/admin/media.php">Media library</a><span class="nav-label">SETTINGS</span><a class="nav-item" href="/admin/integrations.php">Integrations</a><a class="nav-item active" href="/admin/accounts.php">Administrators</a><a class="nav-item" href="/" target="_blank" rel="noopener">Live website ↗</a></nav>

        <div class="sidebar-bottom">
            <strong><?= e($admin['name']) ?></strong>

            <form method="post" action="logout.php">
                <input type="hidden" name="csrf" value="<?= e(csrf()) ?>">
                <button class="secondary">Sign out</button>
            </form>
        </div>
    </aside>

    <main class="workspace">
        <section class="page-heading">
            <span class="eyebrow">ACCESS MANAGEMENT</span>
            <h1>Administrators.</h1>
            <p class="muted">All administrators have equal permissions.</p>
        </section>

        <section class="panel">
            <h2>Existing accounts</h2>

            <?php foreach ($accounts as $account): ?>
                <div class="activity-row">
                    <div>
                        <strong><?= e($account['name']) ?></strong>
                        <small><?= e($account['email']) ?></small>
                    </div>
                    <span class="role">Administrator</span>
                </div>
            <?php endforeach; ?>
        </section>

        <section class="panel">
            <h2>Add administrator</h2>

            <?php if ($error): ?>
                <div class="error"><?= e($error) ?></div>
            <?php endif; ?>

            <?php if ($success): ?>
                <div class="success"><?= e($success) ?></div>
            <?php endif; ?>

            <form method="post" class="account-form">
                <input type="hidden" name="csrf" value="<?= e(csrf()) ?>">

                <label>Name</label>
                <input name="name" maxlength="100" required>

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
                    Create administrator →
                </button>
            </form>
        </section>
    </main>
</div>

</body>
</html>
