<?php
declare(strict_types=1);

require __DIR__ . '/media-groups.php';

$admin = requireAdmin();

initialiseMedia();

$public = publicMedia();
$private = privateMedia();

$publicSize = array_sum(array_column($public, 'size'));
$privateSize = privateMediaSize();

$limit = (int) (
    $config['site']['storage_limit'] ?? 1000000000
);

$trackedSize = $publicSize + $privateSize;

$usage = min(100, round(
    $trackedSize / $limit * 100,
    1
));

$groups = groupedMedia($public, $private);

$picker = ($_GET['picker'] ?? '') === 'cover';
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport"
        content="width=device-width, initial-scale=1">

    <title>Media library — Portfolio Studio</title>

    <link rel="stylesheet" href="style.css?v=5">
    <link rel="stylesheet" href="media.css?v=2">

    <script src="media.js?v=2" defer></script>
</head>
<body>

<div class="app">
    <aside class="sidebar">
        <div class="sidebar-brand">
            <div class="brand-mark">AM.</div>
            <div>
                <strong>Portfolio Studio</strong>
                <small>Administration</small>
            </div>
        </div>

        <nav>
            <span class="nav-label">WORKSPACE</span>

            <a class="nav-item" href="/admin/">Overview</a>
            <a class="nav-item" href="projects.php">Projects</a>
            <a class="nav-item active" href="media.php">Media library</a>
            <a class="nav-item" href="integrations.php">Integrations</a>
            <a class="nav-item" href="accounts.php">Administrators</a>

            <span class="nav-label">WEBSITE</span>

            <a class="nav-item" href="/admin/preview/"
                target="_blank" rel="noopener">
                Preview draft ↗
            </a>

            <a class="nav-item" href="/"
                target="_blank" rel="noopener">
                View portfolio ↗
            </a>
        <a class="nav-item" href="/admin/builder/">Project Builder</a>
<a class="nav-item" href="/admin/studio/">Visual Studio</a>
</nav>

        <div class="sidebar-bottom">
            <strong><?= e($admin['name']) ?></strong>
            <small><?= e($admin['email']) ?></small>

            <form method="post" action="logout.php">
                <input type="hidden" name="csrf"
                    value="<?= e(csrf()) ?>">

                <button class="secondary">Sign out</button>
            </form>
        </div>
    </aside>

    <main class="workspace">
        <header class="topbar">
            <span class="muted">Workspace / Media library</span>

            <button class="primary" id="upload-button">
                + Upload media
            </button>
        </header>

        <section class="page-heading">
            <span class="eyebrow">ASSET MANAGEMENT</span>
            <h1>Media library.</h1>
            <p class="muted">
                Manage original artwork, photography and video.
            </p>
        </section>

        <div class="media-stats">
            <section class="panel">
                <span class="eyebrow">PUBLISHED MEDIA</span>
                <strong><?= count($public) ?></strong>
                <small><?= e(formatBytes($publicSize)) ?></small>
            </section>

            <section class="panel">
                <span class="eyebrow">PRIVATE UPLOADS</span>
                <strong><?= count($private) ?></strong>
                <small><?= e(formatBytes($privateSize)) ?></small>
            </section>

            <section class="panel">
                <span class="eyebrow">TRACKED MEDIA STORAGE</span>

                <strong><?= e(formatBytes($trackedSize)) ?></strong>

                <div class="storage-track">
                    <div style="width:<?= $usage ?>%"></div>
                </div>

                <small>
                    <?= $usage ?>% of hosting allowance
                </small>
            </section>
        </div>

        <?php if ($picker): ?>
            <div class="panel">
                <strong>Select a cover image</strong>
                <p class="muted">
                    Choose an existing published image.
                    Private uploads cannot be used as covers yet.
                </p>
            </div>
        <?php endif; ?>

        <section class="upload-zone" id="upload-zone">
            <input type="file" id="file-input" multiple hidden
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/webm,video/quicktime">

            <div class="upload-symbol">↑</div>

            <strong>Drop your files here</strong>

            <span>
                or <button type="button" id="browse-files">
                    browse files
                </button>
            </span>

            <small>
                Images and videos · Up to 100 MiB per file
            </small>

            <small>
                Original quality · Private until published
            </small>

            <div id="upload-queue"></div>
        </section>

        <div class="media-controls">
            <input id="media-search" type="search"
                placeholder="Search media...">

            <select id="media-type">
                <option value="all">All file types</option>
                <option value="image">Images</option>
                <option value="video">Videos</option>
            </select>

            <select id="media-status">
                <option value="all">All media</option>
                <option value="published">Published</option>
                <option value="private">Private uploads</option>
            </select>
        </div>

        <p id="media-count" class="muted"></p>

        <div class="media-group-controls">
            <button type="button" class="secondary"
                id="expand-groups">Expand all</button>
            <button type="button" class="secondary"
                id="collapse-groups">Collapse all</button>
        </div>

        <div id="media-grid">

        <?php foreach ($groups as $group): ?>

            <?php
            $groupItems = array_values($group['items']);

            if ($picker) {
                $groupItems = array_values(array_filter(
                    $groupItems,
                    static fn($item) =>
                        $item['status'] === 'published' &&
                        $item['type'] === 'image' &&
                        $item['directory'] === 'assets'
                ));
            }

            if (!$groupItems && $picker) continue;
            ?>

            <details class="media-group"
                <?= $group['id'] === 'homepage' ? 'open' : '' ?>>

                <summary>
                    <div class="group-heading">
                        <strong><?= e($group['title']) ?></strong>
                        <small><?= e($group['description']) ?></small>
                    </div>

                    <span class="group-count">
                        <?= count($groupItems) ?> files
                    </span>
                </summary>

                <div class="media-grid">

                <?php if (!$groupItems): ?>
                    <p class="muted">No media in this group.</p>
                <?php endif; ?>

            <?php foreach ($groupItems as $item): ?>

                <?php
                $selectable =
                    $item['status'] === 'published' &&
                    $item['type'] === 'image' &&
                    $item['directory'] === 'assets';
                ?>

                <?php if ($picker && !$selectable) continue; ?>

                <article class="media-card"
                    data-name="<?= e(
                        ($item['label'] ?? '') . ' ' .
                        $item['name']
                    ) ?>"
                    data-type="<?= e($item['type']) ?>"
                    data-status="<?= e($item['status']) ?>">

                    <button class="media-thumbnail"
                        type="button"
                        data-url="<?= e($item['url']) ?>"
                        data-name="<?= e($item['name']) ?>"
                        data-type="<?= e($item['type']) ?>">

                        <?php if ($item['type'] === 'image'): ?>

                            <img src="<?= e($item['url']) ?>"
                                alt="<?= e($item['name']) ?>"
                                loading="lazy"
                                decoding="async">

                        <?php else: ?>

                            <?php if (!empty($item['poster'])): ?>
                                <img src="<?= e($item['poster']) ?>"
                                    alt=""
                                    loading="lazy"
                                    decoding="async">
                                <span class="video-play-overlay">▶</span>
                            <?php else: ?>
                                <div class="video-placeholder">
                                    <span>▶</span>
                                    <small>VIDEO</small>
                                </div>
                            <?php endif; ?>

                        <?php endif; ?>

                        <span class="media-state <?= e($item['status']) ?>">
                            <?= e(ucfirst($item['status'])) ?>
                        </span>
                    </button>

                    <div class="media-details">
                        <strong title="<?= e($item['name']) ?>">
                            <?= e($item['label'] ?? $item['name']) ?>
                        </strong>

                        <?php if (!empty($item['role'])): ?>
                            <small class="media-role">
                                <?= e($item['role']) ?>
                            </small>
                        <?php endif; ?>

                        <small>
                            <?= e(formatBytes($item['size'])) ?>
                            · <?= e(ucfirst($item['type'])) ?>
                        </small>

                        <?php if ($picker && $selectable): ?>
                            <button type="button"
                                class="secondary select-cover"
                                data-cover="<?= e($item['name']) ?>">
                                Select cover
                            </button>
                        <?php endif; ?>
                    </div>
                </article>

            <?php endforeach; ?>

                </div>
            </details>

        <?php endforeach; ?>

        </div>

        <p class="muted" id="media-empty" hidden>
            No matching media found.
        </p>

    </main>
</div>

<dialog id="media-dialog">
    <div class="media-dialog-header">
        <strong id="dialog-title"></strong>

        <button id="dialog-close"
            type="button"
            aria-label="Close preview">×</button>
    </div>

    <div id="dialog-content"></div>
</dialog>

<input type="hidden" id="media-csrf"
    value="<?= e(csrf()) ?>">

</body>
</html>
