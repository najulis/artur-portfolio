<?php
require dirname(__DIR__).'/bootstrap.php';
requireAdmin();
header('Cache-Control: private, no-store');
header('X-Robots-Tag: noindex, nofollow');
?>
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="csrf-token" content="<?= e(csrf()) ?>">
<title>Design Studio · Portfolio</title>
<link rel="stylesheet" href="design.css?v=8">
</head>
<body>
<header>
    <a href="/admin/projects.php">← Projects</a>
    <strong>Design Studio <small>Private site draft</small></strong>
    <div class="devices" aria-label="Screen size">
        <button data-width="1440" aria-pressed="true">Desktop</button>
        <button data-width="768">Tablet</button>
        <button data-width="390">Mobile</button>
    </div>
    <div class="canvas-tools">
        <button id="zoom-out" aria-label="Zoom out">−</button>
        <button id="zoom-fit">Fit</button>
        <button id="zoom-in" aria-label="Zoom in">+</button>
        <span id="zoom-value">100%</span>
        <select id="guides" aria-label="Layout guides" title="Toggle column guides (G)">
            <option value="0">Guides off</option>
            <option value="4">4 columns</option>
            <option value="6">6 columns</option>
            <option value="12">12 columns</option>
        </select>
        <label><input id="snap" type="checkbox" checked> Snap</label>
    </div>
    <span id="status" role="status">Loading draft…</span>
    <button id="undo" disabled>Undo</button><button id="redo" disabled>Redo</button>
    <button id="preview">Preview</button><button id="save">Save draft</button>
    <button id="review" class="primary">Review &amp; publish</button>
</header>
<div class="workspace">
    <aside id="sidebar">
        <div class="layer-heading"><h3>Page</h3><button id="new-project" aria-label="New project" title="New project">+</button></div>
        <select id="page" aria-label="Current page"></select>
        <button id="page-settings">Project details</button>
        <button id="add-section">＋ Add section</button>
        <button id="import-figma"><span aria-hidden="true">⇣</span> Import Figma</button>
        <div class="layer-heading"><h3>Layers</h3><button id="remove-element" title="Remove selected element" aria-label="Remove selected element">−</button></div>
        <input id="layer-search" placeholder="Find a layer" aria-label="Find a layer">
        <select id="add-element" aria-label="Add element"><option value="">+ Add element</option></select>
        <div id="layers"></div>
        <button id="reset-page">Reset page design</button>
    </aside>
    <main id="stage"><div id="canvas-space"><div id="viewport"><iframe id="canvas" title="Private portfolio canvas"></iframe></div></div></main>
    <aside id="inspector"></aside>
</div>
<dialog id="section-dialog" class="studio-dialog">
    <h2>Add section</h2>
    <p>Choose a responsive starting layout. Edit any of its layers on the canvas.</p>
    <div id="section-choices"></div>
    <label>Placement<select id="section-placement">
        <option value="append">End of page content</option>
        <option value="inside">Inside selected container</option>
    </select></label>
    <div class="dialog-actions"><button data-close>Cancel</button></div>
</dialog>
<dialog id="project-dialog" class="studio-dialog">
    <form id="project-form">
        <h2>Project details</h2>
        <label>Title<input name="title" maxlength="150" required></label>
        <label>URL slug<input name="slug" maxlength="80" placeholder="my-project" pattern="[a-z][a-z0-9\-]*"></label>
        <label>Subtitle<input name="subtitle" maxlength="200"></label>
        <label>Description<textarea name="description" rows="4" maxlength="20000"></textarea></label>
        <div class="cover-choice"><img id="project-cover" alt="Cover preview"><button id="choose-cover" type="button">Choose cover</button></div>
        <label>Homepage section<select name="section"><option value="selected">Selected work</option><option value="collections">Collections</option><option value="more">More work</option></select></label>
        <fieldset><legend>Filter categories</legend>
        <?php foreach (['Illustration','Motion & video','Branding','Social media'] as $group): ?>
            <label><input type="checkbox" name="groups" value="<?= e($group) ?>"> <?= e($group) ?></label>
        <?php endforeach; ?>
        </fieldset>
        <label class="inline"><input name="visible" type="checkbox"> Include on next publish</label>
        <p role="alert"></p>
        <div class="dialog-actions"><button type="button" id="remove-project" hidden>Remove project</button><button type="button" data-close>Cancel</button><button type="submit" class="primary">Apply to draft</button></div>
    </form>
</dialog>
<dialog id="import-dialog" class="studio-dialog">
    <h2>Import from Figma</h2>
    <p>Copy a frame link from Figma or choose a REST JSON export. Review the layers before adding them to your draft.</p>
    <form id="figma-source">
        <label>Figma link<input type="url" name="link" placeholder="https://www.figma.com/design/…?node-id=…"></label>
        <label>Or load JSON<input type="file" name="json" accept=".json,application/json"></label>
        <button>Inspect design</button>
    </form>
    <div id="import-options" hidden>
        <label>Frame<select id="figma-frame"></select></label>
        <div id="import-summary"></div>
        <label>Placement<select id="placement">
            <option value="append">Add to current page</option>
            <option value="inside">Inside selected container</option>
            <option value="replace">Replace page body</option>
            <option value="new">Create project</option>
        </select></label>
        <label class="inline" id="skip-artwork"><input type="checkbox"> Use placeholders instead of downloading artwork</label>
    </div>
    <p id="import-status" role="status"></p>
    <div class="dialog-actions"><button data-close>Cancel</button><button id="insert" class="primary" disabled>Add to draft</button></div>
</dialog>
<script src="/design-runtime.js?v=1"></script>
<script src="figma.js?v=1"></script>
<script src="design.js?v=16"></script>
<script src="design-tools.js?v=1"></script>
<script src="canvas-tools.js?v=4"></script>
<script src="dialogs.js?v=1"></script>
</body></html>
