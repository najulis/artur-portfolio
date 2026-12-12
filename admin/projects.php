<?php
require __DIR__ . '/content.php';

$admin = requireAdmin();
require_once __DIR__ . '/media-core.php';
require_once __DIR__ . '/design/model.php';
require_once __DIR__ . '/design/publish.php';
$review = null;
$error = '';
$success = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST' && ($_POST['action'] ?? '') === 'delete_visual_draft') {
    verifyCsrf();
    $id = (string) ($_POST['id'] ?? '');
    try {
        $pdo->beginTransaction();
        $stmt = $pdo->prepare("SELECT archived FROM cms_studio_projects WHERE id = ? FOR UPDATE");
        $stmt->execute([$id]);
        if ($stmt->fetchColumn() === false) {
            throw new RuntimeException('Private project draft not found.');
        }
        $pdo->prepare("DELETE FROM cms_studio_revisions WHERE project_id = ?")->execute([$id]);
        $pdo->prepare("DELETE FROM cms_studio_projects WHERE id = ?")->execute([$id]);
        $pdo->commit();
        header('Location: /admin/projects.php?deleted=1', true, 303);
        exit;
    } catch (Throwable $exception) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        http_response_code(409);
        exit('Unable to delete private project draft. Return to Projects and try again.');
    }
}
if (isset($_GET['deleted'])) $success = 'Private project draft deleted.';

$categories = [
    'Illustration',
    'Motion & video',
    'Branding',
    'Social media',
];

$sections = [
    'selected' => 'Selected work',
    'collections' => 'Collections',
    'more' => 'More work',
];

try {
    $draft = getDraft();

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        verifyCsrf();

        $locked = (int) $pdo->query(
            "SELECT GET_LOCK('portfolio_cms_content', 5)"
        )->fetchColumn();

        if ($locked !== 1) {
            throw new RuntimeException('Editor busy. Try again.');
        }

        try {
            $draft = getDraft();

            if (!hash_equals(
                $draft['version'],
                (string) ($_POST['version'] ?? '')
            )) {
                throw new RuntimeException(
                    'Another change was saved. Reload before editing.'
                );
            }

            $action = (string) ($_POST['action'] ?? '');
            $content = $draft['content'];

            if ($action === 'save') {
                $id = (string) ($_POST['id'] ?? '');
                $found = false;

                foreach ($content['projects'] as &$project) {
                    if ($project['id'] !== $id) {
                        continue;
                    }

                    $found = true;

                    $title = trim((string) ($_POST['title'] ?? ''));
                    $type = trim((string) ($_POST['type'] ?? ''));
                    $description = trim(
                        (string) ($_POST['description'] ?? '')
                    );

                    $cover = (string) ($_POST['cover'] ?? '');
                    $section = (string) ($_POST['section'] ?? '');

                    if (
                        $title === '' ||
                        mb_strlen($title) > 150 ||
                        mb_strlen($type) > 200 ||
                        mb_strlen($description) > 20000 ||
                        !isset($sections[$section])
                    ) {
                        throw new RuntimeException('Invalid project details.');
                    }

                    if (!validAsset(coverUrl($cover), true)) {
                        throw new RuntimeException('Invalid cover image.');
                    }

                    if ($cover !== $project['cover']) {
                        unset($project['crop']);
                    }

                    $project['title'] = $title;
                    $project['type'] = $type;
                    $project['description'] = $description;
                    $project['cover'] = $cover;
                    $project['section'] = $section;
                    $project['visible'] = isset($_POST['visible']);

                    $groups = $_POST['groups'] ?? [];

                    $project['groups'] = array_values(
                        array_intersect(
                            $categories,
                            is_array($groups) ? $groups : []
                        )
                    );

                    break;
                }

                unset($project);

                if (!$found) {
                    throw new RuntimeException('Project not found.');
                }

                $pdo->beginTransaction();

                saveDraft($content, $draft['sha']);
                revision($content, 'draft');
                logActivity('Saved project draft: ' . $id);

                $pdo->commit();

                $success = 'Draft saved. The live website is unchanged.';

            } elseif ($action === 'move') {
                $id = (string) ($_POST['id'] ?? '');
                $direction = ($_POST['direction'] ?? '') === 'up' ? -1 : 1;

                $ids = array_column($content['projects'], 'id');
                $index = array_search($id, $ids, true);

                if ($index === false) {
                    throw new RuntimeException('Project not found.');
                }

                $target = $index + $direction;

                if (isset($content['projects'][$target])) {
                    [
                        $content['projects'][$index],
                        $content['projects'][$target]
                    ] = [
                        $content['projects'][$target],
                        $content['projects'][$index]
                    ];

                    $pdo->beginTransaction();
                    saveDraft($content, $draft['sha']);
                    revision($content, 'reorder');
                    $pdo->commit();
                }

                $success = 'Project order updated in draft.';

            } elseif ($action === 'publish') {
                $plan = publicationPlan($content);
                $result = publishPortfolio($draft, $plan, $config['github']['branch'] ?? 'main');

                $pdo->beginTransaction();

                saveDraft($content, $result['content']['sha']);

                revision(
                    $content,
                    'publish',
                    $result['commit']['sha']
                );

                logActivity('Published portfolio content');

                $pdo->commit();

                $success = 'Published to GitHub. Deployment will start automatically.';

            } elseif ($action === 'reset') {
                $published = publishedContent();

                $pdo->beginTransaction();

                revision($content, 'before-reset');

                saveDraft(
                    $published['content'],
                    $published['sha']
                );

                $pdo->commit();

                $success = 'Draft replaced with published content.';

            } elseif ($action === 'restore') {
                $stmt = $pdo->prepare(
                    'SELECT content FROM cms_revisions WHERE id = ?'
                );

                $stmt->execute([
                    (int) ($_POST['revision_id'] ?? 0)
                ]);

                $snapshot = $stmt->fetchColumn();

                if (!$snapshot) {
                    throw new RuntimeException('Revision not found.');
                }

                $restored = json_decode(
                    $snapshot, true, 512, JSON_THROW_ON_ERROR
                );

                $pdo->beginTransaction();

                revision($content, 'before-restore');
                saveDraft($restored, $draft['sha']);
                revision($restored, 'restore');

                $pdo->commit();

                $success = 'Revision restored as draft.';

            } else {
                throw new RuntimeException('Unknown action.');
            }

        } finally {
            $pdo->query(
                "SELECT RELEASE_LOCK('portfolio_cms_content')"
            );
        }

        $draft = getDraft();
    }
    if (isset($_GET['review']) && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $review = publicationPlan($draft['content']);
    }

} catch (Throwable $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }

    $error = $exception instanceof RuntimeException
        ? $exception->getMessage()
        : 'An unexpected error occurred. Check the server logs.';

    error_log('Portfolio CMS: ' . $exception->getMessage());

    try {
        $draft = getDraft();
    } catch (Throwable) {
        $draft = [
            'content' => ['projects' => []],
            'version' => '',
            'updated_at' => '',
        ];
    }
}

$projects = $draft['content']['projects'];

$selectedId = (string) ($_GET['project'] ?? '');
$selected = null;

foreach ($projects as $project) {
    if ($project['id'] === $selectedId) {
        $selected = $project;
        break;
    }
}

$history = $pdo->query("
    SELECT cms_revisions.id, cms_revisions.action,
           cms_revisions.commit_sha, cms_revisions.created_at,
           admins.name
    FROM cms_revisions
    LEFT JOIN admins ON admins.id = cms_revisions.admin_id
    ORDER BY cms_revisions.id DESC
    LIMIT 20
")->fetchAll();

function formFields(string $action, string $version): void {
    ?>
    <input type="hidden" name="csrf" value="<?= e(csrf()) ?>">
    <input type="hidden" name="action" value="<?= e($action) ?>">
    <input type="hidden" name="version" value="<?= e($version) ?>">
    <?php
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Projects — Portfolio Studio</title>
    <link rel="stylesheet" href="style.css?v=5">
<script src="cover-picker.js?v=1" defer></script>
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

        <nav><span class="nav-label">WORKSPACE</span><a class="nav-item" href="/admin/">Overview</a><a class="nav-item active" href="/admin/projects.php">Projects</a><a class="nav-item" href="/admin/design/">Edit site</a><a class="nav-item" href="/admin/media.php">Media library</a><span class="nav-label">SETTINGS</span><a class="nav-item" href="/admin/integrations.php">Integrations</a><a class="nav-item" href="/admin/accounts.php">Administrators</a><a class="nav-item" href="/?studio=1" target="_blank" rel="noopener">Live website ↗</a></nav>

        <div class="sidebar-bottom">
            <strong><?= e($admin['name']) ?></strong>
            <small><?= e($admin['email']) ?></small>

            <form method="post" action="logout.php">
                <input type="hidden" name="csrf" value="<?= e(csrf()) ?>">
                <button class="secondary">Sign out</button>
            </form>
        </div>
    </aside>

    <main class="workspace">
        <header class="topbar">
            <span class="muted">Workspace / Projects</span>

            <a class="preview-button"
               href="/admin/preview/"
               target="_blank" rel="noopener">
                Preview draft ↗
            </a>

            <a class="primary" href="/admin/projects.php?review=1">Review &amp; publish ↗</a>
        </header>

        <section class="page-heading">
            <span class="eyebrow">CONTENT MANAGEMENT</span>
            <h1>Projects.</h1>
            <p class="muted">
                <?= count($projects) ?> projects ·
                Changes remain private until published.
            </p>
        </section>

        <?php if ($error): ?>
            <div class="error"><?= e($error) ?></div>
        <?php endif; ?>

        <?php if ($success): ?>
            <div class="success"><?= e($success) ?></div>
        <?php endif; ?>

        <?php if ($review): ?>
            <section class="panel">
                <h2>Review publication</h2>
                <p>The homepage, shared elements and <?= count($review['content']['projects']) ?> visible projects will go live together.
                    Hidden projects and separate block editor drafts remain private.</p>
                <p><a class="secondary" href="/admin/preview/" target="_blank" rel="noopener">Check the saved site ↗</a></p>
                <?php if ($review['files']): ?>
                    <p>These files will become public in GitHub history. Check each one before publishing.</p>
                    <ul>
                    <?php foreach ($review['files'] as $id=>$file): ?>
                        <li><a href="/admin/media-file.php?id=<?= e($id) ?>" target="_blank" rel="noopener"><?= e($file['name']) ?></a>
                            · <?= e(formatBytes($file['size'])) ?> <?= $file['size']>20*1024*1024 ? '· Compress to 20 MiB first' : '' ?></li>
                    <?php endforeach; ?>
                    </ul>
                <?php endif; ?>
                <form method="post" action="/admin/projects.php">
                    <?php formFields('publish', $draft['version']); ?>
                    <button class="primary" onclick="return confirm('Publish this site and the listed media to GitHub?')">Publish website ↗</button>
                    <a class="secondary" href="/admin/design/">Continue editing</a>
                </form>
            </section>
        <?php endif; ?>

        <?php if ($selected): ?>
            <section class="panel">
                <a class="muted" href="projects.php">← All projects</a>

                <div class="editor-heading">
                    <img id="selected-cover-preview" src="<?= e(coverUrl($selected['cover'])) ?>" alt="">
                    <div>
                        <span class="eyebrow">EDIT PROJECT</span>
                        <h2><?= e($selected['title']) ?></h2>
                        <small><?= e($selected['id']) ?></small>
                    </div>
                </div>

                <form method="post">
                    <?php formFields('save', $draft['version']); ?>

                    <input type="hidden" name="id"
                        value="<?= e($selected['id']) ?>">

                    <label>Project title</label>
                    <input name="title" maxlength="150" required
                        value="<?= e($selected['title']) ?>">

                    <label>Project subtitle</label>
                    <input name="type" maxlength="200"
                        value="<?= e($selected['type']) ?>">

                    <label>Description</label>
                    <textarea name="description" rows="8"
                        maxlength="20000"><?= e($selected['description']) ?></textarea>

                    <label>Cover image</label>

                    <button type="button"
                        class="secondary"
                        id="open-cover-picker">
                        Browse media library ↗
                    </button>
                    <input name="cover" required
                        value="<?= e($selected['cover']) ?>">

                    <label>Homepage section</label>
                    <select name="section">
                        <?php foreach ($sections as $key => $label): ?>
                            <option value="<?= e($key) ?>"
                                <?= $selected['section'] === $key ? 'selected' : '' ?>>
                                <?= e($label) ?>
                            </option>
                        <?php endforeach; ?>
                    </select>

                    <label>Categories</label>
                    <div class="checkbox-group">
                        <?php foreach ($categories as $category): ?>
                            <label class="checkbox-label">
                                <input type="checkbox" name="groups[]"
                                    value="<?= e($category) ?>"
                                    <?= in_array($category, $selected['groups'], true) ? 'checked' : '' ?>>
                                <?= e($category) ?>
                            </label>
                        <?php endforeach; ?>
                    </div>

                    <label class="checkbox-label">
                        <input type="checkbox" name="visible"
                            <?= $selected['visible'] ? 'checked' : '' ?>>
                        Visible on public website
                    </label>

                    <button class="primary">Save draft</button>

                    <a class="secondary project-preview-link"
                       href="/admin/preview/?project=<?= rawurlencode($selected['id']) ?>"
                       target="_blank" rel="noopener">
                        Preview saved draft ↗
                    </a>
                </form>
            </section>
        <?php endif; ?>

        <div class="topbar" style="margin:24px 0;flex-wrap:wrap;gap:10px">
            <h2>All projects</h2><a class="secondary" href="/admin/design/">Edit homepage</a> <a class="secondary" href="/admin/design/?import=1">Import Figma</a>
            <a class="secondary" href="/admin/homepage.php">Private homepage blocks</a>
            <a class="secondary" href="/admin/studio/?new=1">Private block draft</a> <a class="primary" href="/admin/design/?new=1">+ New project</a>
        </div>
        <?php
        $visualDrafts = [];
        if ($pdo->query("SHOW TABLES LIKE 'cms_studio_projects'")->fetchColumn()) {
            $visualDrafts = $pdo->query("SELECT id,title,document,archived,updated_at FROM cms_studio_projects ORDER BY archived,updated_at DESC")->fetchAll();
        }
        ?>
        <div class="project-grid">
            <?php foreach ($visualDrafts as $visual):
                $props = json_decode($visual['document'], true)['root']['props'] ?? [];
                $cover = (string)($props['cover'] ?? '');
                $coverUrl = preg_match('/^[a-f0-9]{32}$/D', $cover) ? '/admin/media-file.php?id='.$cover : (str_starts_with($cover,'assets/') && !str_contains($cover,'..') ? '/'.$cover : '');
            ?>
                <article class="panel project-card">
                    <a href="/admin/studio/?project=<?= e($visual['id']) ?>">
                        <?php if ($coverUrl): ?><img class="project-cover" src="<?= e($coverUrl) ?>" alt="" loading="lazy">
                        <?php else: ?><div class="project-cover" style="display:grid;place-items:center;background:#e4ded5;color:#7a756e">Private project</div><?php endif; ?>
                    </a>
                    <div class="project-card-body">
                        <div class="project-card-title"><h2><?= e($visual['title']) ?></h2><span class="connection-status"><?= $visual['archived'] ? 'Archived' : 'Draft' ?></span></div>
                        <p class="muted"><?= e((string)($props['subtitle'] ?? '')) ?></p>
                        <small><?= e(implode(' · ',array_filter((array)($props['groups'] ?? []),'is_string'))) ?></small>
                        <div class="project-actions">
                            <a class="secondary" href="/admin/studio/?project=<?= e($visual['id']) ?>"><?= $visual['archived'] ? 'View archived' : 'Visual editor' ?></a>
                            <a class="secondary" href="/admin/studio/?preview=<?= e($visual['id']) ?>" target="_blank" rel="noopener">Preview ↗</a>
                            <form method="post" class="inline-form" onsubmit="return confirm('Permanently delete this private project draft and its revision history? This cannot be undone.');">
                                <input type="hidden" name="csrf" value="<?= e(csrf()) ?>">
                                <input type="hidden" name="action" value="delete_visual_draft">
                                <input type="hidden" name="id" value="<?= e($visual['id']) ?>">
                                <button class="secondary" style="color:#a12626" type="submit">Delete permanently</button>
                            </form>
                        </div>
                    </div>
                </article>
            <?php endforeach; ?>
            <?php foreach ($projects as $project): ?>
                <article class="panel project-card">
                    <a href="/admin/design/?project=<?= rawurlencode($project['id']) ?>">
                        <img class="project-cover"
                            src="<?= e(coverUrl($project['cover'])) ?>"
                            alt="<?= e($project['title']) ?>"
                            loading="lazy">
                    </a>

                    <div class="project-card-body">
                        <div class="project-card-title">
                            <h2><?= e($project['title']) ?></h2>
                            <span class="connection-status <?= $project['visible'] ? 'connected' : '' ?>">
                                <?= $project['visible'] ? 'Visible' : 'Hidden' ?>
                            </span>
                        </div>

                        <p class="muted">
                            <?= e($project['type']) ?>
                        </p>

                        <small>
                            <?= e($sections[$project['section']] ?? '') ?>
                        </small>

                        <div class="project-actions">
                            <a class="secondary"
                                href="/admin/design/?project=<?= rawurlencode($project['id']) ?>">
                                Edit design
                            </a>
                            <a class="secondary" href="?project=<?= rawurlencode($project['id']) ?>">Details</a>

                            <?php foreach (['up' => '↑', 'down' => '↓'] as $direction => $arrow): ?>
                                <form method="post" class="inline-form">
                                    <?php formFields('move', $draft['version']); ?>
                                    <input type="hidden" name="id"
                                        value="<?= e($project['id']) ?>">
                                    <input type="hidden" name="direction"
                                        value="<?= e($direction) ?>">
                                    <button class="secondary"
                                        aria-label="Move <?= e($direction) ?>">
                                        <?= e($arrow) ?>
                                    </button>
                                </form>
                            <?php endforeach; ?>
                        </div>
                    </div>
                </article>
            <?php endforeach; ?>
        </div>

        <section class="panel history-panel">
            <h2>Revision history</h2>

            <?php if (!$history): ?>
                <p class="muted">No revisions yet.</p>
            <?php endif; ?>

            <?php foreach ($history as $item): ?>
                <div class="activity-row">
                    <div>
                        <strong><?= e(ucfirst($item['action'])) ?></strong>
                        <small>
                            <?= e($item['name'] ?? 'Administrator') ?>
                            · <?= e($item['created_at']) ?>
                        </small>

                        <?php if ($item['commit_sha']): ?>
                            <small>
                                Commit: <?= e(substr($item['commit_sha'], 0, 12)) ?>
                            </small>
                        <?php endif; ?>
                    </div>

                    <form method="post" class="inline-form">
                        <?php formFields('restore', $draft['version']); ?>
                        <input type="hidden" name="revision_id"
                            value="<?= (int) $item['id'] ?>">

                        <button class="secondary"
                            onclick="return confirm('Restore this revision as the current draft?')">
                            Restore draft
                        </button>
                    </form>
                </div>
            <?php endforeach; ?>
        </section>

        <section class="panel">
            <h2>Synchronise with GitHub</h2>
            <p class="muted">
                Replace the current draft with the published repository content.
                Your existing draft will be retained in revision history.
            </p>

            <form method="post" class="inline-form">
                <?php formFields('reset', $draft['version']); ?>
                <button class="secondary"
                    onclick="return confirm('Replace the current draft with published content?')">
                    Reload published content
                </button>
            </form>
        </section>
    </main>
</div>

</body>
</html>
