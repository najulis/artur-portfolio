<?php
declare(strict_types=1);

require dirname(__DIR__) . '/content.php';

requireAdmin();

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: private, no-store, max-age=0');

echo encodeContent(getDraft()['content']);
