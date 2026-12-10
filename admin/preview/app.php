<?php
declare(strict_types=1);

require dirname(__DIR__) . '/bootstrap.php';

requireAdmin();

header('Content-Type: application/javascript; charset=utf-8');
header('Cache-Control: private, no-store, max-age=0');

$source = file_get_contents(
    dirname(__DIR__, 2) . '/app.js'
);

if ($source === false) {
    http_response_code(500);
    exit;
}

// Resolve existing JavaScript modules from the public root.
$source = preg_replace(
    "~from\s+(['\"])\./~",
    'from $1/',
    $source
);

// Load authenticated draft content instead of published JSON.
$source = str_replace(
    './portfolio-content.json',
    '/admin/preview/data.php',
    $source
);

// Keep project navigation inside the private preview.
$source = str_replace(
    'href="?project=',
    'href="/admin/preview/?project=',
    $source
);

$source = str_replace(
    'href="index.html',
    'href="/admin/preview/',
    $source
);

echo $source;
