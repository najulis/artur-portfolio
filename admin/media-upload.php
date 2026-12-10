<?php
declare(strict_types=1);

require __DIR__ . '/media-core.php';

$admin = requireAdmin();

header('Content-Type: application/json; charset=utf-8');

function respond(array $data, int $status = 200): never {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    respond(['error' => 'Method not allowed.'], 405);
}

if (!hash_equals(csrf(), (string) ($_POST['csrf'] ?? ''))) {
    respond(['error' => 'Invalid security token.'], 403);
}

session_write_close();

$locked = false;
$destination = null;
$inserted = false;

try {
    initialiseMedia();

    $file = $_FILES['file'] ?? null;

    if (!$file || $file['error'] !== UPLOAD_ERR_OK) {
        throw new RuntimeException(
            'Upload failed or exceeds the server limit.'
        );
    }

    if (!is_uploaded_file($file['tmp_name'])) {
        throw new RuntimeException('Invalid upload.');
    }

    $size = filesize($file['tmp_name']);

    if (!$size || $size > MAX_MEDIA_SIZE) {
        throw new RuntimeException(
            'Maximum file size is 100 MiB.'
        );
    }

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = $finfo->file($file['tmp_name']);
    $types = mediaTypes();

    if (!isset($types[$mime])) {
        throw new RuntimeException(
            'Unsupported image or video format.'
        );
    }

    if (
        str_starts_with($mime, 'image/') &&
        getimagesize($file['tmp_name']) === false
    ) {
        throw new RuntimeException('Invalid image.');
    }

    $locked = (int) $pdo->query(
        "SELECT GET_LOCK('portfolio_media_upload', 10)"
    )->fetchColumn() === 1;

    if (!$locked) {
        throw new RuntimeException(
            'Media library is busy. Try again.'
        );
    }

    if (privateMediaSize() + $size > PRIVATE_MEDIA_LIMIT) {
        throw new RuntimeException(
            'Private media storage limit reached.'
        );
    }

    $free = disk_free_space(PRIVATE_MEDIA);

    if ($free !== false && $free < $size + 50000000) {
        throw new RuntimeException(
            'Insufficient server disk space.'
        );
    }

    $id = bin2hex(random_bytes(16));
    $stored = $id . '.' . $types[$mime];

    $name = basename(
        str_replace('\\', '/', (string) $file['name'])
    );

    $name = mb_substr($name, 0, 250);

    $destination = PRIVATE_MEDIA . '/' . $stored;

    if (!move_uploaded_file(
        $file['tmp_name'],
        $destination
    )) {
        throw new RuntimeException(
            'Unable to store uploaded file.'
        );
    }

    chmod($destination, 0600);

    $stmt = $pdo->prepare("
        INSERT INTO cms_media
        (id, original_name, stored_name, mime,
         size_bytes, uploaded_by)
        VALUES (?, ?, ?, ?, ?, ?)
    ");

    $stmt->execute([
        $id,
        $name,
        $stored,
        $mime,
        $size,
        $admin['id'],
    ]);

    $inserted = true;

    logActivity(
        'Uploaded private media: ' . mb_substr($name, 0, 180),
        (int) $admin['id']
    );

    $result = [
        'success' => true,
        'id' => $id,
        'name' => $name,
        'size' => $size,
    ];

    $status = 200;

} catch (Throwable $exception) {
    if (!$inserted && $destination && is_file($destination)) {
        unlink($destination);
    }

    error_log('Media upload: ' . $exception->getMessage());

    $result = [
        'error' => $exception instanceof RuntimeException
            ? $exception->getMessage()
            : 'Upload could not be completed.',
    ];

    $status = 400;

} finally {
    if ($locked) {
        $pdo->query(
            "SELECT RELEASE_LOCK('portfolio_media_upload')"
        );
    }
}

respond($result, $status);
