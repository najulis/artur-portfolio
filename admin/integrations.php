<?php
require __DIR__ . '/bootstrap.php';

$admin = requireAdmin();

function checkApi(string $url, array $headers): array {
    $curl = curl_init($url);

    curl_setopt_array($curl, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_FOLLOWLOCATION => false,
    ]);

    $response = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_HTTP_CODE);
    curl_close($curl);

    return [
        'status' => $status,
        'data' => json_decode(
            is_string($response) ? $response : '',
            true
        ) ?? [],
    ];
}

$github = $config['github'] ?? [];
$figma = $config['figma'] ?? [];

$githubStatus = 'Not configured';
$githubConnected = false;
$githubDetails = [];
$deployment = [];

if (!empty($github['token'])) {
    $owner = rawurlencode($github['owner']);
    $repo = rawurlencode($github['repository']);

    $base = "https://api.github.com/repos/$owner/$repo";

    $headers = [
        'Authorization: Bearer ' . $github['token'],
        'Accept: application/vnd.github+json',
        'X-GitHub-Api-Version: 2022-11-28',
        'User-Agent: Portfolio-Studio',
    ];

    $result = checkApi($base, $headers);

    $githubConnected = $result['status'] === 200;
    $githubStatus = $githubConnected
        ? 'Connected'
        : 'Connection failed — HTTP ' . $result['status'];

    if ($githubConnected) {
        $githubDetails = $result['data'];

        $runs = checkApi(
            $base . '/actions/workflows/deploy.yml/runs?per_page=1',
            $headers
        );

        $deployment = $runs['data']['workflow_runs'][0] ?? [];
    }
}

$figmaStatus = 'Not configured';
$figmaConnected = false;
$figmaDetails = [];

if (!empty($figma['token'])) {
    $result = checkApi(
        'https://api.figma.com/v1/me',
        [
            'X-Figma-Token: ' . $figma['token'],
            'User-Agent: Portfolio-Studio',
        ]
    );

    $figmaConnected = $result['status'] === 200;
    $figmaStatus = $figmaConnected
        ? 'Connected'
        : 'Connection failed — HTTP ' . $result['status'];

    $figmaDetails = $result['data'];
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Integrations — Portfolio Studio</title>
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
            <a class="nav-item" href="/admin/">Overview</a>
            <a class="nav-item active" href="integrations.php">
                Integrations
            </a>
            <a class="nav-item" href="accounts.php">
                Administrators
            </a>

            <span class="nav-label">WEBSITE</span>
            <a class="nav-item" href="/" target="_blank" rel="noopener">
                View portfolio ↗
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
                <button class="secondary">Sign out</button>
            </form>
        </div>
    </aside>

    <main class="workspace">
        <header class="topbar">
            <span class="muted">Workspace / Integrations</span>
            <a class="secondary" href="integrations.php">
                Refresh connections
            </a>
        </header>

        <section class="page-heading">
            <span class="eyebrow">CONNECTED SERVICES</span>
            <h1>Integrations.</h1>
            <p class="muted">
                Manage your design and publishing connections.
            </p>
        </section>

        <div class="integration-grid">

            <article class="panel integration-card">
                <div class="integration-header">
                    <div class="service-icon github-icon">GH</div>
                    <span class="connection-status <?= $githubConnected ? 'connected' : '' ?>">
                        <?= e($githubStatus) ?>
                    </span>
                </div>

                <h2>GitHub</h2>

                <p class="muted">
                    Version control, publishing and deployment monitoring.
                </p>

                <div class="detail-row">
                    <span>Repository</span>
                    <strong>
                        <?= e(($github['owner'] ?? '') . '/' . ($github['repository'] ?? '')) ?>
                    </strong>
                </div>

                <div class="detail-row">
                    <span>Branch</span>
                    <strong><?= e($github['branch'] ?? 'main') ?></strong>
                </div>

                <div class="detail-row">
                    <span>Latest deployment</span>
                    <strong>
                        <?= e($deployment['conclusion'] ?? $deployment['status'] ?? 'Unavailable') ?>
                    </strong>
                </div>

                <div class="detail-row">
                    <span>Commit</span>
                    <strong>
                        <?= e(substr($deployment['head_sha'] ?? 'Unavailable', 0, 12)) ?>
                    </strong>
                </div>

                <a class="secondary integration-link"
                   href="https://github.com/najulis/artur-portfolio/actions"
                   target="_blank" rel="noopener">
                    View deployments ↗
                </a>
            </article>

            <article class="panel integration-card">
                <div class="integration-header">
                    <div class="service-icon figma-icon">F</div>
                    <span class="connection-status <?= $figmaConnected ? 'connected' : '' ?>">
                        <?= e($figmaStatus) ?>
                    </span>
                </div>

                <h2>Figma</h2>

                <p class="muted">
                    Design files, frame imports and artwork synchronisation.
                </p>

                <div class="detail-row">
                    <span>Account</span>
                    <strong>
                        <?= e($figmaDetails['handle'] ?? 'Not connected') ?>
                    </strong>
                </div>

                <div class="detail-row">
                    <span>Authentication</span>
                    <strong>Personal access token</strong>
                </div>

                <div class="detail-row">
                    <span>Credentials</span>
                    <strong>Private server configuration</strong>
                </div>

                <a class="secondary integration-link"
                   href="https://www.figma.com/settings"
                   target="_blank" rel="noopener">
                    Figma settings ↗
                </a>
            </article>

            <article class="panel integration-card">
                <div class="integration-header">
                    <div class="service-icon">DB</div>
                    <span class="connection-status connected">
                        Connected
                    </span>
                </div>

                <h2>MySQL</h2>

                <p class="muted">
                    Administrator accounts, content and application data.
                </p>

                <div class="detail-row">
                    <span>Database</span>
                    <strong><?= e($config['db']['name']) ?></strong>
                </div>

                <div class="detail-row">
                    <span>Server version</span>
                    <strong>
                        <?= e((string) $pdo->query('SELECT VERSION()')->fetchColumn()) ?>
                    </strong>
                </div>
            </article>

            <article class="panel integration-card">
                <div class="integration-header">
                    <div class="service-icon">US</div>
                    <span class="connection-status connected">
                        Running
                    </span>
                </div>

                <h2>US.lt hosting</h2>

                <p class="muted">
                    Production website and original media storage.
                </p>

                <div class="detail-row">
                    <span>Domain</span>
                    <strong>arturmironiuk.lt</strong>
                </div>

                <div class="detail-row">
                    <span>PHP</span>
                    <strong><?= e(PHP_VERSION) ?></strong>
                </div>

                <div class="detail-row">
                    <span>Upload limit</span>
                    <strong><?= e(ini_get('upload_max_filesize')) ?></strong>
                </div>

                <div class="detail-row">
                    <span>Hosting plan storage</span>
                    <strong>1 GB</strong>
                </div>
            </article>
        </div>
    </main>
</div>

</body>
</html>
