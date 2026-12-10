<?php
require dirname(__DIR__).'/content.php';
requireAdmin();
require_once dirname(__DIR__).'/media-core.php';
header('Content-Type: application/json');
header('Cache-Control: private, no-store');
try{
 $draft=getDraft();
 if($_SERVER['REQUEST_METHOD']==='POST'){
  if(!hash_equals(csrf(),(string)($_SERVER['HTTP_X_CSRF_TOKEN']??'')))throw new RuntimeException('Invalid token');
  $in=json_decode(file_get_contents('php://input'),true,128,JSON_THROW_ON_ERROR);
  if((int)$pdo->query("SELECT GET_LOCK('portfolio_cms_content',5)")->fetchColumn()!==1)throw new RuntimeException('Editor busy');
  try{
   $draft=getDraft();
   if(!hash_equals($draft['version'],(string)($in['version']??'')))throw new RuntimeException('Draft changed elsewhere. Reload.');
   $design=$in['design']??null;
   if(!is_array($design)||strlen(json_encode($design))>500000)throw new RuntimeException('Invalid design');
   $content=$draft['content'];$content['experimentalDesign']=$design;
   $pdo->beginTransaction();saveDraft($content,$draft['sha']);revision($content,'experimental-design');$pdo->commit();
   $draft=getDraft();
  }finally{$pdo->query("SELECT RELEASE_LOCK('portfolio_cms_content')");}
 }
 initialiseMedia();
 echo json_encode(['media'=>array_merge(publicMedia(),privateMedia()),'projects'=>$draft['content']['projects'],'design'=>$draft['content']['experimentalDesign']??new stdClass(),'version'=>$draft['version']],JSON_THROW_ON_ERROR);
}catch(Throwable $e){if($pdo->inTransaction())$pdo->rollBack();http_response_code(400);echo json_encode(['error'=>$e->getMessage()]);}
