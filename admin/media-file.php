<?php
declare(strict_types=1);

require __DIR__ . '/media-core.php';

requireAdmin();
session_write_close();

initialiseMedia();

$id = (string) ($_GET['id'] ?? '');

if (!preg_match('/^[a-f0-9]{32}$/D', $id)) {
    http_response_code(404);
    exit;
}

$stmt = $pdo->prepare(
    'SELECT * FROM cms_media WHERE id = ?'
);

$stmt->execute([$id]);

$media = $stmt->fetch();

if (!$media || !isset(mediaTypes()[$media['mime']])) {
    http_response_code(404);
    exit;
}

$path = PRIVATE_MEDIA . '/' . basename(
    $media['stored_name']
);

if (!is_file($path)) {
    http_response_code(404);
    exit;
}

$size = filesize($path);
$start = 0;
$end = $size - 1;

header('Content-Type: ' . $media['mime']);
header('Cache-Control: private, no-store');
header('Accept-Ranges: bytes');

header(
    'Content-Disposition: inline; filename="' .
    basename($media['stored_name']) . '"'
);

$range = $_SERVER['HTTP_RANGE'] ?? '';

if ($range !== '') {
    if (!preg_match('/^bytes=(\d*)-(\d*)$/D', $range, $m)) {
        header("Content-Range: bytes */$size");
        http_response_code(416);
        exit;
    }

    if ($m[1] === '') {
        $suffix = (int) $m[2];

        if ($suffix <= 0) {
            header("Content-Range: bytes */$size");
            http_response_code(416);
            exit;
        }

        $start = max(0, $size - $suffix);

    } else {
        $start = (int) $m[1];

        if ($m[2] !== '') {
            $end = min((int) $m[2], $size - 1);
        }
    }

    if ($start > $end || $start >= $size) {
        header("Content-Range: bytes */$size");
        http_response_code(416);
        exit;
    }

    http_response_code(206);
    header("Content-Range: bytes $start-$end/$size");
}

$length = $end - $start + 1;

header('Content-Length: ' . $length);

if ($_SERVER['REQUEST_METHOD'] === 'HEAD') {
    exit;
}

$handle = fopen($path, 'rb');

if (!$handle) {
    exit;
}

fseek($handle, $start);

$remaining = $length;

while ($remaining > 0 && !feof($handle)) {
    $chunk = fread($handle, min(65536, $remaining));

    if ($chunk === false || $chunk === '') {
        break;
    }

    echo $chunk;

    $remaining -= strlen($chunk);

    flush();

    if (connection_aborted()) {
        break;
    }
}

fclose($handle);
