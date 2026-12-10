<?php
declare(strict_types=1);

require dirname(__DIR__) . '/bootstrap.php';

$admin = requireAdmin();
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">

    <meta name="viewport"
        content="width=device-width, initial-scale=1">

    <title>Project Builder — Portfolio Studio</title>

    <link rel="stylesheet" href="../style.css?v=5">
    <link rel="stylesheet" href="builder.css?v=1">

    <script src="builder.js?v=1" defer></script>
</head>
<body>

<input type="hidden" id="csrf"
    value="<?= e(csrf()) ?>">

<div class="builder-shell">

    <header class="builder-header">
        <a href="/admin/" class="builder-brand">
            AM. / Portfolio Studio
        </a>

        <div class="header-actions">
            <span id="save-status">Private workspace</span>

            <button id="save-project" class="button-dark"
                disabled>
                Save draft
            </button>

            <button id="preview-project" disabled>
                Preview ↗
            </button>
        </div>
    </header>

    <aside class="builder-sidebar">

        <div class="sidebar-heading">
            <h2>Projects</h2>

            <button id="new-project" class="button-dark">
                + New
            </button>
        </div>

        <p class="hint">
            New projects remain private.
        </p>

        <div id="project-list"></div>

        <div class="sidebar-links">
            <a href="/admin/projects.php">
                Existing portfolio projects
            </a>

            <a href="/admin/media.php">
                Media library ↗
            </a>

            <a href="/admin/">
                Back to dashboard
            </a>
        </div>
    </aside>

    <main class="builder-workspace">

        <div id="welcome" class="welcome">
            <span class="overline">PRIVATE PROJECT BUILDER</span>
            <h1>Create something new.</h1>

            <p>
                Build a case study using your original artwork,
                videos and flexible gallery sections.
            </p>

            <button id="welcome-create" class="button-dark">
                Create project
            </button>
        </div>

        <div id="editor" hidden>

            <section class="project-settings">

                <div class="settings-title">
                    <div>
                        <span class="overline">PROJECT DETAILS</span>
                        <h1 id="editor-title">Untitled project</h1>
                    </div>

                    <div class="header-actions">
                        <button id="duplicate-project">
                            Duplicate
                        </button>

                        <button id="archive-project">
                            Archive
                        </button>
                    </div>
                </div>

                <div class="settings-grid">

                    <div>
                        <label for="project-title">Title</label>
                        <input id="project-title" maxlength="150">

                        <label for="project-subtitle">Subtitle</label>
                        <input id="project-subtitle" maxlength="200">

                        <label for="project-description">
                            Description
                        </label>

                        <textarea id="project-description"
                            rows="5"></textarea>
                    </div>

                    <div>
                        <label>Cover image</label>

                        <button id="cover-preview"
                            class="cover-preview">
                            Select cover
                        </button>

                        <label for="project-section">
                            Homepage section
                        </label>

                        <select id="project-section">
                            <option value="selected">
                                Selected work
                            </option>

                            <option value="collections">
                                Collections
                            </option>

                            <option value="more">
                                More work
                            </option>
                        </select>

                        <label>Categories</label>

                        <div id="category-options"></div>
                    </div>
                </div>
            </section>

            <section class="canvas-section">

                <div class="canvas-toolbar">
                    <div>
                        <span class="overline">GALLERY DESIGN</span>
                        <h2>Layout</h2>
                    </div>

                    <div class="device-switch">
                        <button data-device="desktop"
                            class="active">
                            Desktop
                        </button>

                        <button data-device="mobile">
                            Mobile
                        </button>
                    </div>
                </div>

                <div class="block-toolbar">
                    <button data-add="heading">+ Heading</button>
                    <button data-add="text">+ Text</button>
                    <button data-add="gallery">+ Gallery</button>
                    <button data-add="spacer">+ Spacer</button>

                    <button id="copy-layout">
                        Copy desktop to mobile
                    </button>
                </div>

                <div id="canvas" class="canvas"></div>

            </section>
        </div>
    </main>
</div>

<dialog id="media-dialog">

    <div class="dialog-header">
        <h2>Select media</h2>
        <button id="close-media" aria-label="Close">×</button>
    </div>

    <div class="dialog-controls">
        <input id="media-search" type="search"
            placeholder="Search media">

        <select id="media-filter">
            <option value="all">All media</option>
            <option value="private">Private uploads</option>
            <option value="published">Published</option>
        </select>

        <a href="/admin/media.php"
            target="_blank" rel="noopener">
            Upload files ↗
        </a>

        <button id="refresh-media">Refresh</button>
    </div>

    <div id="media-results"></div>

</dialog>

<div id="notification" role="status" hidden></div>

</body>
</html>
