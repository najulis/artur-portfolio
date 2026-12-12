<?php
declare(strict_types=1);

require dirname(__DIR__) . '/content.php';

$admin = requireAdmin();

header('X-Frame-Options: SAMEORIGIN');
header("Content-Security-Policy: frame-ancestors 'self'");

header('Cache-Control: private, no-store, max-age=0');
header('X-Robots-Tag: noindex, nofollow, noarchive');

$root = dirname(__DIR__, 2);
$html = file_get_contents($root . '/index.html');

if ($html === false) {
    http_response_code(500);
    exit('Portfolio template unavailable.');
}

$html = str_replace(
    '<head>',
    '<head><base href="/">',
    $html
);

$html = preg_replace(
    '~<script type="module" src="app\.js(?:\?[^"]*)?"></script>~',
    '<script type="module" src="/admin/preview/app.php"></script>',
    $html,
    1
);

$html = str_replace(
    '</head>',
    '<link rel="stylesheet" href="/admin/preview/preview.css"></head>',
    $html
);

$html = str_replace(
    'href="index.html',
    'href="/admin/preview/',
    $html
);

$editor = '/admin/design/' . (isset($_GET['project']) ? '?project=' . rawurlencode((string)$_GET['project']) : '');
$toolbar = '
<div class="cms-preview-toolbar">
    <div class="cms-preview-label">
        <span class="cms-preview-dot"></span>
        Private draft preview
    </div>

    <div class="cms-preview-actions">
        <a href="/admin/preview/">Home</a>
        <a href="' . e($editor) . '">Edit this page</a>
        <a href="/?studio=1" target="_blank" rel="noopener">
            Live website ↗
        </a>
    </div>
</div>';

$html = str_replace(
    '</body>',
    $toolbar . '</body>',
    $html
);

echo $html;
