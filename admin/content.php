<?php
require_once __DIR__ . '/bootstrap.php';

$pdo->exec("
    CREATE TABLE IF NOT EXISTS cms_content (
        id TINYINT UNSIGNED PRIMARY KEY,
        draft LONGTEXT NOT NULL,
        base_sha VARCHAR(64) NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
");

$pdo->exec("
    CREATE TABLE IF NOT EXISTS cms_revisions (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        admin_id INT UNSIGNED NOT NULL,
        content LONGTEXT NOT NULL,
        action VARCHAR(30) NOT NULL,
        commit_sha VARCHAR(64),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
");

function githubRequest(
    string $method,
    string $path,
    ?array $payload = null
): array {
    global $config;

    $github = $config['github'] ?? [];

    if (empty($github['token'])) {
        throw new RuntimeException('GitHub token not configured.');
    }

    $owner = rawurlencode($github['owner']);
    $repo = rawurlencode($github['repository']);

    $curl = curl_init(
        "https://api.github.com/repos/$owner/$repo/$path"
    );

    curl_setopt_array($curl, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 30,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_HTTPHEADER => [
            'Authorization: Bearer ' . $github['token'],
            'Accept: application/vnd.github+json',
            'Content-Type: application/json',
            'X-GitHub-Api-Version: 2022-11-28',
            'User-Agent: Portfolio-Studio',
        ],
    ]);

    if ($payload !== null) {
        curl_setopt(
            $curl,
            CURLOPT_POSTFIELDS,
            json_encode($payload, JSON_THROW_ON_ERROR)
        );
    }

    $body = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_HTTP_CODE);
    curl_close($curl);

    if ($status < 200 || $status >= 300) {
        throw new RuntimeException(
            'GitHub request failed: HTTP ' . $status
        );
    }

    return json_decode(
        (string) $body,
        true,
        512,
        JSON_THROW_ON_ERROR
    );
}

function publishedContent(): array {
    global $config;

    $branch = rawurlencode(
        $config['github']['branch'] ?? 'main'
    );

    $result = githubRequest(
        'GET',
        "contents/portfolio-content.json?ref=$branch"
    );

    $json = base64_decode($result['content'], true);

    if ($json === false) {
        throw new RuntimeException('Invalid GitHub content.');
    }

    return [
        'content' => json_decode(
            $json, true, 512, JSON_THROW_ON_ERROR
        ),
        'sha' => $result['sha'],
    ];
}

function encodeContent(array $content): string {
    return json_encode(
        $content,
        (isset($content['siteDesign']) ? 0 : JSON_PRETTY_PRINT) |
        JSON_UNESCAPED_UNICODE |
        JSON_UNESCAPED_SLASHES |
        JSON_THROW_ON_ERROR
    ) . "\n";
}

function getDraft(): array {
    global $pdo;

    $row = $pdo->query(
        'SELECT * FROM cms_content WHERE id = 1'
    )->fetch();

    if (!$row) {
        $published = publishedContent();

        $stmt = $pdo->prepare("
            INSERT IGNORE INTO cms_content
            (id, draft, base_sha)
            VALUES (1, ?, ?)
        ");

        $stmt->execute([
            encodeContent($published['content']),
            $published['sha'],
        ]);

        return getDraft();
    }

    return [
        'content' => json_decode(
            $row['draft'], true, 512, JSON_THROW_ON_ERROR
        ),
        'sha' => $row['base_sha'],
        'updated_at' => $row['updated_at'],
        'version' => hash('sha256', $row['draft'] . $row['base_sha']),
    ];
}

function saveDraft(array $content, string $sha): void {
    global $pdo;

    $stmt = $pdo->prepare("
        UPDATE cms_content
        SET draft = ?, base_sha = ?
        WHERE id = 1
    ");

    $stmt->execute([
        encodeContent($content),
        $sha,
    ]);
}

function revision(
    array $content,
    string $action,
    ?string $commit = null
): void {
    global $pdo;

    $stmt = $pdo->prepare("
        INSERT INTO cms_revisions
        (admin_id, content, action, commit_sha)
        VALUES (?, ?, ?, ?)
    ");

    $stmt->execute([
        $_SESSION['admin_id'],
        encodeContent($content),
        $action,
        $commit,
    ]);
}
