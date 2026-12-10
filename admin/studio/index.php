<?php
declare(strict_types=1);

require dirname(__DIR__) . '/bootstrap.php';

requireAdmin();

header('Cache-Control: private, no-store');
header('X-Robots-Tag: noindex, nofollow, noarchive');

$manifestPath = __DIR__ . '/dist/.vite/manifest.json';

if (!is_file($manifestPath)) {
    http_response_code(503);
    exit('Studio frontend has not been compiled.');
}

$manifest = json_decode(
    file_get_contents($manifestPath),
    true,
    512,
    JSON_THROW_ON_ERROR
);

$entry = $manifest['src/main.jsx'] ?? null;

if (!$entry) {
    http_response_code(503);
    exit('Studio build is incomplete.');
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport"
        content="width=device-width, initial-scale=1">

    <meta name="csrf-token" content="<?= e(csrf()) ?>">

    <title>Portfolio Studio</title>
    <link rel="stylesheet" href="/fonts.css">

    <?php foreach ($entry['css'] ?? [] as $css): ?>
        <link rel="stylesheet"
            href="/admin/studio/dist/<?= e($css) ?>">
    <?php endforeach; ?>
</head>
<body>
    <div id="root"></div>

    <script type="module"
        src="/admin/studio/dist/<?= e($entry['file']) ?>">
    </script>
</body>
</html>
