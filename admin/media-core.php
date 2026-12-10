<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

define(
    'PRIVATE_MEDIA',
    '/home/arturmir/portfolio-private/media'
);

define('MAX_MEDIA_SIZE', 100 * 1024 * 1024);
define('PRIVATE_MEDIA_LIMIT', 250 * 1024 * 1024);

function mediaTypes(): array {
    return [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/gif' => 'gif',
        'image/avif' => 'avif',
        'video/mp4' => 'mp4',
        'video/webm' => 'webm',
        'video/quicktime' => 'mov',
    ];
}

function initialiseMedia(): void {
    global $pdo;

    if (!is_dir(PRIVATE_MEDIA)) {
        if (!mkdir(PRIVATE_MEDIA, 0700, true)) {
            throw new RuntimeException(
                'Unable to create private media directory.'
            );
        }
    }

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS cms_media (
            id CHAR(32) PRIMARY KEY,
            original_name VARCHAR(255) NOT NULL,
            stored_name VARCHAR(100) NOT NULL UNIQUE,
            mime VARCHAR(100) NOT NULL,
            size_bytes BIGINT UNSIGNED NOT NULL,
            uploaded_by INT UNSIGNED NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    ");
}

function formatBytes(int $bytes): string {
    if ($bytes >= 1000000000) {
        return number_format($bytes / 1000000000, 2) . ' GB';
    }

    if ($bytes >= 1000000) {
        return number_format($bytes / 1000000, 1) . ' MB';
    }

    if ($bytes >= 1000) {
        return number_format($bytes / 1000, 1) . ' KB';
    }

    return $bytes . ' B';
}

function privateMediaSize(): int {
    global $pdo;

    return (int) $pdo->query(
        'SELECT COALESCE(SUM(size_bytes), 0) FROM cms_media'
    )->fetchColumn();
}

function publicMedia(): array {
    $root = dirname(__DIR__);
    $items = [];

    foreach (['assets', 'videos'] as $directory) {
        $base = $root . '/' . $directory;

        if (!is_dir($base)) {
            continue;
        }

        $iterator = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator(
                $base,
                FilesystemIterator::SKIP_DOTS
            )
        );

        foreach ($iterator as $file) {
            if (!$file->isFile() || $file->isLink()) {
                continue;
            }

            $extension = strtolower($file->getExtension());

            if (!in_array($extension, mediaTypes(), true)) {
                continue;
            }

            $relative = substr(
                $file->getPathname(),
                strlen($base) + 1
            );

            $url = '/' . $directory . '/' .
                implode('/', array_map(
                    'rawurlencode',
                    explode('/', $relative)
                ));

            $items[] = [
                'id' => $directory . '/' . $relative,
                'name' => $relative,
                'url' => $url,
                'type' => in_array(
                    $extension,
                    ['mp4', 'webm', 'mov'],
                    true
                ) ? 'video' : 'image',
                'size' => $file->getSize(),
                'status' => 'published',
                'directory' => $directory,
            ];
        }
    }

    return $items;
}

function privateMedia(): array {
    global $pdo;

    $rows = $pdo->query("
        SELECT *
        FROM cms_media
        ORDER BY created_at DESC
    ")->fetchAll();

    return array_map(
        static fn(array $row): array => [
            'id' => $row['id'],
            'name' => $row['original_name'],
            'url' => '/admin/media-file.php?id=' .
                rawurlencode($row['id']),
            'type' => str_starts_with(
                $row['mime'], 'video/'
            ) ? 'video' : 'image',
            'size' => (int) $row['size_bytes'],
            'status' => 'private',
            'directory' => '',
        ],
        $rows
    );
}
