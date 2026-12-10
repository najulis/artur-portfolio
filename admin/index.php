<?php
require __DIR__ . '/bootstrap.php';

$admin = requireAdmin();

$adminCount = (int) $pdo
    ->query('SELECT COUNT(*) FROM admins')
    ->fetchColumn();

$activities = $pdo->query("
    SELECT activity_log.*, admins.name
    FROM activity_log
    LEFT JOIN admins ON admins.id = activity_log.admin_id
    ORDER BY activity_log.id DESC
    LIMIT 15
")->fetchAll();

$storage = 0;

foreach (['assets', 'videos'] as $directory) {
    $path = dirname(__DIR__) . '/' . $directory;

    if (!is_dir($path)) {
        continue;
    }

    $files = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator(
            $path,
            FilesystemIterator::SKIP_DOTS
        )
    );

    foreach ($files as $file) {
        if ($file->isFile()) {
            $storage += $file->getSize();
        }
    }
}

$storageMB = round($storage / 1000000, 1);
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Portfolio Studio</title>
    <link rel="stylesheet" href="style.css?v=5">
</head>
<body>

<div class="app">
    <aside class="sidebar">
        <div class="sidebar-brand">
            <div class="brand-mark">AM.</div>
            <div>
                <strong>Portfolio Studio</strong>
                <small>Administration</small>
            </div>
        </div>

        <nav>
            <span class="nav-label">WORKSPACE</span>

            <a class="nav-item active" href="/admin/">
                Overview
            </a>

            <a class="nav-item" href="/admin/accounts.php">
                Administrators
            </a>

            <span class="nav-label">WEBSITE</span>

            <a class="nav-item" href="/" target="_blank" rel="noopener">
                View portfolio ↗
            </a>
            <a class="nav-item" href="integrations.php">
                Integrations
            </a>
        <a class="nav-item" href="projects.php">Projects</a>
<a class="nav-item" href="media.php">Media library</a>
<a class="nav-item" href="/admin/builder/">Project Builder</a>
<a class="nav-item" href="/admin/studio/">Visual Studio</a>
</nav>

        <div class="sidebar-bottom">
            <strong><?= e($admin['name']) ?></strong>
            <small><?= e($admin['email']) ?></small>

            <form method="post" action="logout.php">
                <input type="hidden" name="csrf" value="<?= e(csrf()) ?>">
                <button class="secondary" type="submit">Sign out</button>
            </form>
        </div>
    </aside>

    <main class="workspace">
        <header class="topbar">
            <span class="muted">Workspace / Overview</span>
            <a class="secondary" href="/" target="_blank" rel="noopener">
                View website ↗
            </a>
        </header>

        <section class="page-heading">
            <span class="eyebrow">YOUR WORKSPACE</span>
            <h1>Overview.</h1>
            <p class="muted">
                Manage your portfolio from one place.
            </p>
        </section>

        <div class="stats">
            <article class="panel stat">
                <span>Administrators</span>
                <strong><?= $adminCount ?></strong>
                <small>Equal access permissions</small>
            </article>

            <article class="panel stat">
                <span>Media storage</span>
                <strong><?= $storageMB ?> MB</strong>
                <small>Images and videos</small>
            </article>

            <article class="panel stat">
                <span>PHP environment</span>
                <strong><?= e(PHP_VERSION) ?></strong>
                <small>Server connected</small>
            </article>
        </div>

        <section class="panel activity">
            <h2>Recent activity</h2>

            <?php if (!$activities): ?>
                <p class="muted">No activity yet.</p>
            <?php endif; ?>

            <?php foreach ($activities as $activity): ?>
                <div class="activity-row">
                    <div>
                        <strong><?= e($activity['action']) ?></strong>
                        <small><?= e($activity['name'] ?? 'System') ?></small>
                    </div>
                    <span class="muted">
                        <?= e($activity['created_at']) ?>
                    </span>
                </div>
            <?php endforeach; ?>
        </section>
    </main>
</div>

</body>
</html>
