<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/media-core.php';

$admin = requireAdmin();

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: private, no-store');
header('X-Robots-Tag: noindex, nofollow');

function reply(array $data, int $status = 200): never {
    http_response_code($status);

    echo json_encode(
        $data,
        JSON_UNESCAPED_UNICODE |
        JSON_UNESCAPED_SLASHES |
        JSON_THROW_ON_ERROR
    );

    exit;
}

function readStudioProject(string $id): array {
    global $pdo;

    if (!preg_match('/^[a-f0-9]{32}$/D', $id)) {
        reply(['error' => 'Invalid project ID.'], 400);
    }

    $stmt = $pdo->prepare(
        'SELECT * FROM cms_studio_projects WHERE id = ?'
    );

    $stmt->execute([$id]);

    $row = $stmt->fetch();

    if (!$row) {
        reply(['error' => 'Project not found.'], 404);
    }

    return [
        'id' => $row['id'],
        'title' => $row['title'],
        'version' => (int) $row['version'],
        'archived' => (bool) $row['archived'],
        'data' => json_decode(
            $row['document'],
            true,
            128,
            JSON_THROW_ON_ERROR
        ),
        'updated_at' => $row['updated_at']
    ];
}

function validateStudioData(mixed $data): array {
    if (
        !is_array($data) ||
        !isset($data['content']) ||
        !is_array($data['content']) ||
        count($data['content']) > 500
    ) {
        reply(['error' => 'Invalid project document.'], 400);
    }

    $allowed = [
        'Heading',
        'Paragraph',
        'Artwork',
        'Video',
        'Gallery',
        'Columns',
        'Container',
        'Spacer',
        'Link'
    ];

    $count = 0;

    $walk = function (
        mixed $value,
        int $depth = 0
    ) use (&$walk, &$count, $allowed): void {

        if ($depth > 40 || ++$count > 30000) {
            reply(['error' => 'Project is too complex.'], 400);
        }

        if (is_string($value) && strlen($value) > 50000) {
            reply(['error' => 'A field is too long.'], 400);
        }

        if (!is_array($value)) {
            return;
        }

        if (isset($value['type'], $value['props'])) {
            if (!in_array($value['type'], $allowed, true)) {
                reply(['error' => 'Unknown component.'], 400);
            }
        }

        foreach ($value as $child) {
            $walk($child, $depth + 1);
        }
    };

    $walk($data);

    return $data;
}

try {
    initialiseMedia();

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS cms_studio_projects (
            id CHAR(32) PRIMARY KEY,
            title VARCHAR(150) NOT NULL,
            document LONGTEXT NOT NULL,
            version INT UNSIGNED NOT NULL DEFAULT 1,
            archived TINYINT NOT NULL DEFAULT 0,
            created_by INT UNSIGNED NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS cms_studio_revisions (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            project_id CHAR(32) NOT NULL,
            document LONGTEXT NOT NULL,
            admin_id INT UNSIGNED NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX project_history (project_id, id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    ");

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $action = $_GET['action'] ?? 'list';

        if ($action === 'list') {
            reply([
                'projects' => $pdo->query("
                    SELECT id, title, version, archived, updated_at
                    FROM cms_studio_projects
                    ORDER BY archived ASC, updated_at DESC
                ")->fetchAll()
            ]);
        }

        if ($action === 'get') {
            reply(readStudioProject(
                (string) ($_GET['id'] ?? '')
            ));
        }

        if ($action === 'media') {
            $public = publicMedia();
            $private = privateMedia();

            $grouped = [];

            $groupFile = dirname(__DIR__) . '/media-groups.php';

            if (is_file($groupFile)) {
                require_once $groupFile;

                if (function_exists('groupedMedia')) {
                    $grouped = groupedMedia($public, $private);
                }
            }

            reply([
                'media' => array_values(array_merge(
                    $public,
                    $private
                )),
                'groups' => $grouped
            ]);
        }

        if ($action === 'history') {
            $stmt = $pdo->prepare("
                SELECT id, created_at, admin_id
                FROM cms_studio_revisions
                WHERE project_id = ?
                ORDER BY id DESC
                LIMIT 30
            ");

            $stmt->execute([
                (string) ($_GET['id'] ?? '')
            ]);

            reply(['history' => $stmt->fetchAll()]);
        }

        reply(['error' => 'Unknown action.'], 400);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        reply(['error' => 'Method not allowed.'], 405);
    }

    if (!hash_equals(
        csrf(),
        (string) ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '')
    )) {
        reply(['error' => 'Invalid security token.'], 403);
    }

    $raw = file_get_contents('php://input');

    if (strlen($raw) > 3000000) {
        reply(['error' => 'Project document too large.'], 413);
    }

    $input = json_decode(
        $raw,
        true,
        128,
        JSON_THROW_ON_ERROR
    );

    $action = $input['action'] ?? '';

    if ($action === 'create' || $action === 'duplicate') {
        $id = bin2hex(random_bytes(16));

        if ($action === 'duplicate') {
            $original = readStudioProject(
                (string) ($input['id'] ?? '')
            );

            $data = $original['data'];

            $title = mb_substr(
                $original['title'],
                0,
                140
            ) . ' — Copy';

            $data['root']['props']['title'] = $title;
        } else {
            $title = trim(
                (string) ($input['title'] ?? 'Untitled project')
            );

            $title = mb_substr($title, 0, 150);

            if ($title === '') {
                $title = 'Untitled project';
            }

            $data = [
                'root' => [
                    'props' => [
                        'title' => $title,
                        'subtitle' => '',
                        'description' => '',
                        'cover' => '',
                        'groups' => [],
                        'section' => 'selected',
                        'background' => '#faf7f3',
                        'textColor' => '#2b2926',
                        'maxWidth' => 1312
                    ]
                ],
                'content' => []
            ];
        }

        $stmt = $pdo->prepare("
            INSERT INTO cms_studio_projects
            (id, title, document, created_by)
            VALUES (?, ?, ?, ?)
        ");

        $stmt->execute([
            $id,
            $title,
            json_encode($data, JSON_THROW_ON_ERROR),
            $admin['id']
        ]);

        reply(readStudioProject($id));
    }

    if ($action === 'save' || $action === 'restoreRevision') {
        $id = (string) ($input['id'] ?? '');

        $pdo->beginTransaction();

        $stmt = $pdo->prepare("
            SELECT *
            FROM cms_studio_projects
            WHERE id = ?
            FOR UPDATE
        ");

        $stmt->execute([$id]);

        $current = $stmt->fetch();

        if (
            !$current ||
            (int) $current['version'] !==
                (int) ($input['version'] ?? 0) ||
            (int) $current['archived'] === 1
        ) {
            $pdo->rollBack();

            reply([
                'error' => 'Project changed elsewhere or is archived. Reload before saving.'
            ], 409);
        }

        if ($action === 'restoreRevision') {
            $stmt = $pdo->prepare("
                SELECT document
                FROM cms_studio_revisions
                WHERE id = ? AND project_id = ?
            ");

            $stmt->execute([
                (int) ($input['revision'] ?? 0),
                $id
            ]);

            $revision = $stmt->fetchColumn();

            if (!$revision) {
                $pdo->rollBack();
                reply(['error' => 'Revision not found.'], 404);
            }

            $data = json_decode(
                $revision,
                true,
                128,
                JSON_THROW_ON_ERROR
            );
        } else {
            $data = validateStudioData(
                $input['data'] ?? null
            );
        }

        $title = mb_substr(
            trim((string) (
                $data['root']['props']['title'] ??
                $current['title']
            )),
            0,
            150
        );

        if ($title === '') {
            $title = 'Untitled project';
        }

        $stmt = $pdo->prepare("
            INSERT INTO cms_studio_revisions
            (project_id, document, admin_id)
            VALUES (?, ?, ?)
        ");

        $stmt->execute([
            $id,
            $current['document'],
            $admin['id']
        ]);

        $stmt = $pdo->prepare("
            UPDATE cms_studio_projects
            SET title = ?,
                document = ?,
                version = version + 1
            WHERE id = ?
        ");

        $stmt->execute([
            $title,
            json_encode(
                $data,
                JSON_UNESCAPED_UNICODE |
                JSON_THROW_ON_ERROR
            ),
            $id
        ]);

        $pdo->commit();

        reply(readStudioProject($id));
    }

    if ($action === 'archive' || $action === 'restore') {
        $stmt = $pdo->prepare("
            UPDATE cms_studio_projects
            SET archived = ?,
                version = version + 1
            WHERE id = ? AND version = ?
        ");

        $stmt->execute([
            $action === 'archive' ? 1 : 0,
            (string) ($input['id'] ?? ''),
            (int) ($input['version'] ?? 0)
        ]);

        if ($stmt->rowCount() !== 1) {
            reply(['error' => 'Project changed elsewhere.'], 409);
        }

        reply(['success' => true]);
    }

    reply(['error' => 'Unknown action.'], 400);

} catch (Throwable $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }

    error_log('Studio API: ' . $exception->getMessage());

    reply(['error' => 'Unable to complete the request.'], 500);
}
