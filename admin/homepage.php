<?php
require __DIR__.'/content.php';
requireAdmin();
$defaults=['title'=>'Artur Mironiuk','intro'=>'Illustration, brand identity, social media and animation.','aboutTitle'=>'Who am I?','sections'=>[['id'=>'selected','title'=>'Selected work','columns'=>2],['id'=>'collections','title'=>'Collections','columns'=>3],['id'=>'more','title'=>'More work','columns'=>3]]];
$error='';
$draft=getDraft();
if ($_SERVER['REQUEST_METHOD']==='POST') {
    verifyCsrf();
    try {
        if ((int)$pdo->query("SELECT GET_LOCK('portfolio_cms_content',5)")->fetchColumn()!==1) throw new RuntimeException('Editor busy.');
        try {
            $draft=getDraft();
            if (!hash_equals($draft['version'],(string)($_POST['version']??''))) throw new RuntimeException('Draft changed. Reload and retry.');
            $home=[];
            foreach (['title','intro','aboutTitle'] as $key) $home[$key]=mb_substr(trim((string)($_POST[$key]??'')),0,1000);
            $order=explode(',',(string)($_POST['order']??''));
            if (count($order)!==3 || array_diff(['selected','collections','more'],$order)) throw new RuntimeException('Invalid section order.');
            $home['sections']=[];
            foreach ($order as $id) $home['sections'][]=['id'=>$id,'title'=>mb_substr(trim((string)($_POST['heading'][$id]??'')),0,100),'columns'=>(int)($_POST['columns'][$id]??3)===2?2:3];
            $content=$draft['content'];
            $content['homepage']=$home;
            $pdo->beginTransaction();
            saveDraft($content,$draft['sha']);
            revision($content,'homepage-layout');
            $pdo->commit();
        } finally { $pdo->query("SELECT RELEASE_LOCK('portfolio_cms_content')"); }
        header('Location: /admin/homepage.php?saved=1',true,303); exit;
    } catch(Throwable $ex) { if($pdo->inTransaction())$pdo->rollBack(); $error=$ex->getMessage(); }
}
$home=array_replace($defaults,$draft['content']['homepage']??[]);
?>
<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Homepage layout</title><link rel="stylesheet" href="/admin/style.css?v=5"></head><body>
<main class="workspace" style="max-width:1000px;margin:auto">
<header class="topbar"><a href="/admin/projects.php">← Projects</a><a class="secondary" href="/admin/preview/" target="_blank" rel="noopener">Preview saved draft ↗</a></header>
<section class="page-heading"><h1>Homepage layout.</h1><p class="muted">Edit the original homepage. Changes remain private until published from Projects.</p></section>
<?php if($error):?><p class="error"><?=e($error)?></p><?php endif;?>
<?php if(isset($_GET['saved'])):?><p class="success">Homepage draft saved.</p><?php endif;?>
<form method="post" class="panel" style="display:grid;gap:20px">
<input type="hidden" name="csrf" value="<?=e(csrf())?>"><input type="hidden" name="version" value="<?=e($draft['version'])?>">
<label>Hero title<input name="title" value="<?=e($home['title'])?>" required></label>
<label>Introduction<textarea name="intro" rows="3"><?=e($home['intro'])?></textarea></label>
<label>About heading<input name="aboutTitle" value="<?=e($home['aboutTitle'])?>"></label>
<h2>Project sections</h2><p class="muted">Drag sections to reorder them, or use the arrow buttons. Choose two or three columns.</p>
<input type="hidden" name="order" id="order" value="<?=e(implode(',',array_column($home['sections'],'id')))?>">
<div id="sections" style="display:grid;gap:12px">
<?php foreach($home['sections'] as $section):$id=$section['id'];?>
<div class="panel" draggable="true" data-id="<?=e($id)?>" style="display:grid;gap:12px;cursor:grab">
<div style="display:flex;justify-content:space-between"><strong>☰ <?=e($id)?></strong><div><button type="button" class="secondary" data-move="-1">↑</button> <button type="button" class="secondary" data-move="1">↓</button></div></div>
<label>Heading<input name="heading[<?=e($id)?>]" value="<?=e($section['title'])?>"></label>
<label>Desktop columns<select name="columns[<?=e($id)?>]"><option value="2" <?=$section['columns']==2?'selected':''?>>2</option><option value="3" <?=$section['columns']==3?'selected':''?>>3</option></select></label>
</div><?php endforeach;?>
</div><button class="primary" type="submit">Save homepage draft</button></form></main>
<script>
const list=document.querySelector('#sections'),order=document.querySelector('#order');let dragged;
function sync(){order.value=[...list.children].map(x=>x.dataset.id).join(',')}
list.addEventListener('dragstart',e=>{dragged=e.target.closest('[data-id]')});
list.addEventListener('dragover',e=>{e.preventDefault();const target=e.target.closest('[data-id]');if(dragged&&target&&target!==dragged){const r=target.getBoundingClientRect();list.insertBefore(dragged,e.clientY<r.top+r.height/2?target:target.nextSibling);sync()}});
list.addEventListener('dragend',()=>{dragged=null;sync()});
list.addEventListener('click',e=>{const b=e.target.closest('[data-move]');if(!b)return;const item=b.closest('[data-id]');if(b.dataset.move==='-1'&&item.previousElementSibling)list.insertBefore(item,item.previousElementSibling);if(b.dataset.move==='1'&&item.nextElementSibling)list.insertBefore(item.nextElementSibling,item);sync()});
</script></body></html>
