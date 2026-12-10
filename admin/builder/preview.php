<?php
declare(strict_types=1);

require dirname(__DIR__) . '/media-core.php';

requireAdmin();
initialiseMedia();

header('Cache-Control: private, no-store');
header('X-Robots-Tag: noindex, nofollow, noarchive');

$id = (string) ($_GET['id'] ?? '');

if (!preg_match('/^[a-f0-9]{32}$/D', $id)) {
    http_response_code(404);
    exit('Project not found.');
}

$stmt = $pdo->prepare("
    SELECT document
    FROM cms_project_builder
    WHERE id = ?
");

$stmt->execute([$id]);

$raw = $stmt->fetchColumn();

if (!$raw) {
    http_response_code(404);
    exit('Project not found.');
}

$document = json_decode(
    $raw,
    true,
    512,
    JSON_THROW_ON_ERROR
);

$lookup = [];

foreach (array_merge(
    publicMedia(),
    privateMedia()
) as $item) {
    $lookup[$item['id']] = $item;
}

function renderLayout(
    array $blocks,
    array $lookup
): void {
    foreach ($blocks as $block) {
        $gap = (int) $block['gap'];

        echo '<section style="margin-bottom:' .
            $gap . 'px">';

        if ($block['type'] === 'heading') {
            echo '<h2 style="font-size:' .
                (int) $block['fontSize'] . 'px">' .
                e($block['text']) . '</h2>';
        }

        if ($block['type'] === 'text') {
            echo '<div class="preview-text" style="font-size:' .
                (int) $block['fontSize'] . 'px">' .
                nl2br(e($block['text'])) .
                '</div>';
        }

        if ($block['type'] === 'spacer') {
            echo '<div style="height:' .
                (int) $block['height'] .
                'px"></div>';
        }

        if ($block['type'] === 'gallery') {
            echo '<div class="preview-gallery" style="' .
                'grid-template-columns:repeat(' .
                (int) $block['columns'] .
                ',minmax(0,1fr));gap:' .
                (int) $block['spacing'] .
                'px">';

            foreach ($block['items'] as $item) {
                $asset = $lookup[$item['media']] ?? null;

                if (!$asset) {
                    continue;
                }

                $style = 'border-radius:' .
                    (int) $block['radius'] . 'px;';

                if ($block['ratio'] !== 'auto') {
                    $style .= 'aspect-ratio:' .
                        $block['ratio'] .
                        ';object-fit:cover;';
                }

                if ($asset['type'] === 'video') {
                    echo '<video controls playsinline ' .
                        'preload="metadata" style="' .
                        e($style) .
                        '" src="' .
                        e($asset['url']) .
                        '"></video>';

                } else {
                    echo '<img loading="lazy" style="' .
                        e($style) .
                        '" src="' .
                        e($asset['url']) .
                        '" alt="' .
                        e($item['alt']) .
                        '">';
                }
            }

            echo '</div>';
        }

        echo '</section>';
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">

    <meta name="viewport"
        content="width=device-width, initial-scale=1">

    <title><?= e($document['title']) ?> — Private preview</title>

    <link rel="stylesheet" href="/fonts.css">
    <link rel="stylesheet" href="/style.css?v=9">
    <link rel="stylesheet" href="preview.css?v=1">
</head>
<body>

<header class="preview-nav">
    <strong>Artur Mironiuk</strong>
    <span>Private project preview</span>
</header>

<main class="builder-preview">

    <header class="preview-hero">

        <h1><?= e($document['title']) ?></h1>

        <p class="preview-subtitle">
            <?= e($document['subtitle']) ?>
        </p>

        <div class="preview-description">
            <?= nl2br(e($document['description'])) ?>
        </div>
    </header>

    <div class="desktop-layout">
        <?php renderLayout(
            $document['layouts']['desktop'],
            $lookup
        ); ?>
    </div>

    <div class="mobile-layout">
        <?php renderLayout(
            $document['layouts']['mobile']
                ?: $document['layouts']['desktop'],
            $lookup
        ); ?>
    </div>

</main>

<div class="preview-footer">
    <span>Private draft — not published</span>

    <a href="/admin/builder/">
        Back to Project Builder ↗
    </a>
</div>

</body>
</html>
