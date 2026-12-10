<?php
require dirname(__DIR__).'/content.php';
requireAdmin();
header('Cache-Control: private, no-store');
header('X-Robots-Tag: noindex, nofollow');
$draft=getDraft();
?>
<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="csrf-token" content="<?=e(csrf())?>"><title>Portfolio Design</title><link rel="stylesheet" href="design.css?v=4"></head><body>
<header><a href="/admin/projects.php">← Projects</a><strong>Portfolio Design <small>Experimental</small></strong><div class="devices"><button data-width="1440">Desktop</button><button data-width="768">Tablet</button><button data-width="390">Mobile</button></div><span id="status">Private canvas</span><button id="preview">Preview</button><button id="undo" type="button" disabled>Undo</button><button id="redo" type="button" disabled>Redo</button><button id="save" class="primary">Save draft</button></header>
<div class="workspace"><aside><h3>Pages</h3><select id="page"><option value="">Homepage</option><?php foreach($draft['content']['projects'] as $p):?><option value="<?=e($p['id'])?>"><?=e($p['title'])?></option><?php endforeach;?></select><h3>Layers</h3><button id="remove-element" type="button" style="width:100%;margin-bottom:8px">Remove selected element</button><select id="add-element" aria-label="Add element"><option value="">+ Add element</option><option>Section</option><option>Frame</option><option>Heading</option><option>Text</option><option>Image</option><option>Video</option><option>Button</option><option>Rectangle</option><option>Divider</option><option>Grid</option><option>Stack</option><option>SVG</option><option>Project grid</option></select><div id="layers"></div></aside><main id="stage"><div id="viewport"><iframe id="canvas" title="Private portfolio canvas" src="/admin/preview/"></iframe></div></main><aside id="inspector"><h3>Design</h3><p>Select an element on the canvas.</p></aside></div>
<script src="design.js?v=10"></script></body></html>
