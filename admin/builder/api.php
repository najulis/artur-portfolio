<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/media-core.php';

$admin = requireAdmin();

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: private, no-store');

initialiseMedia();

$pdo->exec("
    CREATE TABLE IF NOT EXISTS cms_project_builder (
        id CHAR(32) PRIMARY KEY,
        title VARCHAR(150) NOT NULL,
        document LONGTEXT NOT NULL,
        version INT UNSIGNED NOT NULL DEFAULT 1,
        created_by INT UNSIGNED NOT NULL,
        archived TINYINT NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
");

function respond(array $data, int $status = 200): never {
    http_response_code($status);

    echo json_encode(
        $data,
        JSON_UNESCAPED_UNICODE |
        JSON_UNESCAPED_SLASHES |
        JSON_THROW_ON_ERROR
    );

    exit;
}

function readProject(string $id): array {
    global $pdo;

    $stmt = $pdo->prepare(
        'SELECT * FROM cms_project_builder WHERE id = ?'
    );

    $stmt->execute([$id]);

    $row = $stmt->fetch();

    if (!$row) {
        throw new RuntimeException('Project not found.');
    }

    return [
        'id' => $row['id'],
        'version' => (int) $row['version'],
        'archived' => (bool) $row['archived'],
        'document' => json_decode(
            $row['document'],
            true,
            512,
            JSON_THROW_ON_ERROR
        ),
    ];
}

function cleanText(mixed $value, int $max): string {
    if (!is_string($value)) {
        return '';
    }

    return mb_substr(trim($value), 0, $max);
}

function bounded(
    mixed $value,
    int $min,
    int $max,
    int $default
): int {
    if (!is_numeric($value)) {
        return $default;
    }

    return max($min, min($max, (int) $value));
}

function mediaLookup(): array {
    $items = array_merge(
        publicMedia(),
        privateMedia()
    );

    $lookup = [];

    foreach ($items as $item) {
        $lookup[$item['id']] = $item;
    }

    return $lookup;
}

function validateDocument(array $input): array {
    $lookup = mediaLookup();

    $title = cleanText($input['title'] ?? '', 150);

    if ($title === '') {
        throw new RuntimeException('A project title is required.');
    }

    $categories = [
        'Illustration',
        'Motion & video',
        'Branding',
        'Social media',
    ];

    $groups = $input['groups'] ?? [];

    $cover = cleanText($input['cover'] ?? '', 500);

    if (
        $cover !== '' &&
        (
            !isset($lookup[$cover]) ||
            $lookup[$cover]['type'] !== 'image'
        )
    ) {
        throw new RuntimeException('Invalid cover image.');
    }

    $section = $input['section'] ?? 'more';

    if (!in_array(
        $section,
        ['selected', 'collections', 'more'],
        true
    )) {
        $section = 'more';
    }

    $document = [
        'title' => $title,
        'subtitle' => cleanText(
            $input['subtitle'] ?? '',
            200
        ),
        'description' => cleanText(
            $input['description'] ?? '',
            20000
        ),
        'cover' => $cover,
        'groups' => array_values(array_intersect(
            $categories,
            is_array($groups) ? $groups : []
        )),
        'section' => $section,
        'layouts' => [],
    ];

    foreach (['desktop', 'mobile'] as $device) {
        $blocks = $input['layouts'][$device] ?? [];

        if (!is_array($blocks) || count($blocks) > 150) {
            throw new RuntimeException('Invalid gallery layout.');
        }

        $cleanBlocks = [];

        foreach ($blocks as $block) {
            if (!is_array($block)) {
                continue;
            }

            $type = $block['type'] ?? '';

            if (!in_array(
                $type,
                ['heading', 'text', 'gallery', 'spacer'],
                true
            )) {
                continue;
            }

            $clean = [
                'type' => $type,
                'gap' => bounded(
                    $block['gap'] ?? null,
                    0, 160, 24
                ),
            ];

            if ($type === 'heading' || $type === 'text') {
                $clean['text'] = cleanText(
                    $block['text'] ?? '',
                    10000
                );

                $clean['fontSize'] = bounded(
                    $block['fontSize'] ?? null,
                    12, 100,
                    $type === 'heading' ? 40 : 18
                );
            }

            if ($type === 'spacer') {
                $clean['height'] = bounded(
                    $block['height'] ?? null,
                    0, 300, 40
                );
            }

            if ($type === 'gallery') {
                $clean['columns'] = bounded(
                    $block['columns'] ?? null,
                    1, 6, 2
                );

                $clean['radius'] = bounded(
                    $block['radius'] ?? null,
                    0, 80, 4
                );

                $clean['spacing'] = bounded(
                    $block['spacing'] ?? null,
                    0, 80, 24
                );

                $clean['ratio'] = in_array(
                    $block['ratio'] ?? '',
                    ['auto', '1/1', '4/3', '16/9', '9/16'],
                    true
                ) ? $block['ratio'] : 'auto';

                $clean['items'] = [];

                $items = $block['items'] ?? [];

                if (!is_array($items) || count($items) > 100) {
                    throw new RuntimeException(
                        'Invalid gallery media.'
                    );
                }

                foreach ($items as $item) {
                    $mediaId = cleanText(
                        $item['media'] ?? '',
                        500
                    );

                    if (!isset($lookup[$mediaId])) {
                        throw new RuntimeException(
                            'Gallery contains unavailable media.'
                        );
                    }

                    $clean['items'][] = [
                        'media' => $mediaId,
                        'alt' => cleanText(
                            $item['alt'] ?? '',
                            300
                        ),
                    ];
                }
            }

            $cleanBlocks[] = $clean;
        }

        $document['layouts'][$device] = $cleanBlocks;
    }

    return $document;
}

try {
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $action = $_GET['action'] ?? 'list';

        if ($action === 'list') {
            $rows = $pdo->query("
                SELECT id, title, version, archived,
                       created_at, updated_at
                FROM cms_project_builder
                ORDER BY archived ASC, updated_at DESC
            ")->fetchAll();

            respond(['projects' => $rows]);
        }

        if ($action === 'get') {
            respond(readProject(
                (string) ($_GET['id'] ?? '')
            ));
        }

        if ($action === 'media') {
            respond([
                'media' => array_values(mediaLookup())
            ]);
        }

        respond(['error' => 'Unknown action.'], 400);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        respond(['error' => 'Method not allowed.'], 405);
    }

    if (!hash_equals(
        csrf(),
        (string) ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '')
    )) {
        respond(['error' => 'Invalid security token.'], 403);
    }

    $raw = file_get_contents('php://input');

    if (strlen($raw) > 2000000) {
        respond(['error' => 'Document too large.'], 413);
    }

    $input = json_decode(
        $raw,
        true,
        512,
        JSON_THROW_ON_ERROR
    );

    $action = $input['action'] ?? '';

    if ($action === 'create' || $action === 'duplicate') {
        if ($action === 'duplicate') {
            $original = readProject(
                (string) ($input['id'] ?? '')
            );

            $document = $original['document'];
            $document['title'] = mb_substr(
                $document['title'],
                0,
                140
            ) . ' — Copy';

        } else {
            $document = [
                'title' => 'Untitled project',
                'subtitle' => '',
                'description' => '',
                'cover' => '',
                'groups' => [],
                'section' => 'more',
                'layouts' => [
                    'desktop' => [],
                    'mobile' => [],
                ],
            ];
        }

        $document = validateDocument($document);

        $id = bin2hex(random_bytes(16));

        $stmt = $pdo->prepare("
            INSERT INTO cms_project_builder
            (id, title, document, created_by)
            VALUES (?, ?, ?, ?)
        ");

        $stmt->execute([
            $id,
            $document['title'],
            json_encode(
                $document,
                JSON_UNESCAPED_UNICODE |
                JSON_THROW_ON_ERROR
            ),
            $admin['id'],
        ]);

        logActivity(
            'Created private project: ' .
            $document['title']
        );

        respond(readProject($id));
    }

    if ($action === 'save') {
        $id = (string) ($input['id'] ?? '');

        $document = validateDocument(
            $input['document'] ?? []
        );

        $stmt = $pdo->prepare("
            UPDATE cms_project_builder
            SET title = ?,
                document = ?,
                version = version + 1
            WHERE id = ?
              AND version = ?
              AND archived = 0
        ");

        $stmt->execute([
            $document['title'],
            json_encode(
                $document,
                JSON_UNESCAPED_UNICODE |
                JSON_THROW_ON_ERROR
            ),
            $id,
            (int) ($input['version'] ?? 0),
        ]);

        if ($stmt->rowCount() !== 1) {
            respond([
                'error' =>
                    'Project changed elsewhere or is archived. Reload before saving.'
            ], 409);
        }

        logActivity(
            'Saved private project: ' .
            $document['title']
        );

        respond(readProject($id));
    }

    if ($action === 'archive' || $action === 'restore') {
        $id = (string) ($input['id'] ?? '');

        $stmt = $pdo->prepare("
            UPDATE cms_project_builder
            SET archived = ?,
                version = version + 1
            WHERE id = ?
              AND version = ?
        ");

        $stmt->execute([
            $action === 'archive' ? 1 : 0,
            $id,
            (int) ($input['version'] ?? 0),
        ]);

        if ($stmt->rowCount() !== 1) {
            respond([
                'error' => 'Project changed elsewhere. Reload.'
            ], 409);
        }

        logActivity(
            ucfirst($action) . ' private project: ' . $id
        );

        respond(['success' => true]);
    }

    respond(['error' => 'Unknown action.'], 400);

} catch (Throwable $exception) {
    error_log(
        'Project builder: ' . $exception->getMessage()
    );

    respond([
        'error' => $exception instanceof RuntimeException
            ? $exception->getMessage()
            : 'Unable to complete the request.'
    ], 400);
}
