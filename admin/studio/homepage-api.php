<?php
require dirname(__DIR__).'/content.php';
requireAdmin();
header('Content-Type: application/json');
header('Cache-Control: private, no-store');
try {
 $draft=getDraft();
 if($_SERVER['REQUEST_METHOD']==='POST'){
  if(!hash_equals(csrf(),(string)($_SERVER['HTTP_X_CSRF_TOKEN']??'')))throw new RuntimeException('Invalid token.');
  $input=json_decode(file_get_contents('php://input'),true,128,JSON_THROW_ON_ERROR);
  if((int)$pdo->query("SELECT GET_LOCK('portfolio_cms_content',5)")->fetchColumn()!==1)throw new RuntimeException('Editor busy.');
  try{
   $draft=getDraft();
   if(!hash_equals($draft['version'],(string)($input['version']??'')))throw new RuntimeException('Draft changed elsewhere.');
   $data=$input['data']??null;
   if(!is_array($data)||!is_array($data['content']??null)||count($data['content'])>40||strlen(json_encode($data))>1000000)throw new RuntimeException('Invalid homepage.');
   foreach($data['content'] as $block)if(!in_array($block['type']??'', ['Hero','Work','About','Contact'],true))throw new RuntimeException('Invalid block.');
   $content=$draft['content'];$content['homepageVisual']=$data;
   $pdo->beginTransaction();saveDraft($content,$draft['sha']);revision($content,'homepage-visual');$pdo->commit();
   $draft=getDraft();
  }finally{$pdo->query("SELECT RELEASE_LOCK('portfolio_cms_content')");}
 }
 echo json_encode(['data'=>$draft['content']['homepageVisual']??null,'legacy'=>$draft['content']['homepage']??null,'projects'=>$draft['content']['projects'],'version'=>$draft['version']],JSON_THROW_ON_ERROR);
}catch(Throwable $e){if($pdo->inTransaction())$pdo->rollBack();http_response_code(400);echo json_encode(['error'=>$e->getMessage()]);}
