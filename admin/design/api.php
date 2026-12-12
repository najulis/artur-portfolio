<?php
declare(strict_types=1);
require dirname(__DIR__).'/content.php';
requireAdmin();
require_once dirname(__DIR__).'/media-core.php';
require_once __DIR__.'/model.php';
header('Content-Type: application/json');
header('Cache-Control: private, no-store');

try {
    initialiseMedia();
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        if (!hash_equals(csrf(), (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''))) {
            http_response_code(403);
            throw new RuntimeException('Invalid token.');
        }
        $raw = file_get_contents('php://input', false, null, 0, 1100001);
        if (strlen($raw)>1100000) throw new RuntimeException('Draft too large. Simplify the design first.');
        $in = json_decode($raw,true,128,JSON_THROW_ON_ERROR);
        if ((int)$pdo->query("SELECT GET_LOCK('portfolio_cms_content',5)")->fetchColumn()!==1) {
            throw new RuntimeException('Editor busy. Please retry.');
        }
        try {
            $draft=getDraft();
            if (!hash_equals($draft['version'],(string)($in['version']??''))) {
                http_response_code(409);
                throw new RuntimeException('Draft changed elsewhere. Reload before editing.');
            }
            $content=$draft['content'];
            $content['projects']=studioProjects($content['projects'], $in['projects'] ?? $content['projects']);
            checkDesign($in['design']??null,$content['projects']);
            $content['siteDesign']=$in['design'];
            unset($content['experimentalDesign']);
            if (strlen(encodeContent($content))>970000) throw new RuntimeException('Site draft exceeds 970 KB. Simplify the design first.');
            $pdo->beginTransaction();
            saveDraft($content,$draft['sha']);
            revision($content,'site-design');
            $pdo->commit();
            $response=['version'=>getDraft()['version']];
        } finally {
            $pdo->query("SELECT RELEASE_LOCK('portfolio_cms_content')");
        }
    } else {
        $draft=getDraft();
        $content=$draft['content'];
        $design=$content['siteDesign']??$content['experimentalDesign']??[];
        if (!isset($content['siteDesign'])) {
            // Previous canvas versions addressed layers by position only.
            foreach (array_keys($design) as $page) $design[$page]['__legacy']=true;
        }
        $response=[
            'media'=>array_merge(privateMedia(), publicMedia()),
            'projects'=>$content['projects'],
            'homepage'=>$content['homepage']??null,
            'design'=>(object)$design,
            'version'=>$draft['version'],
        ];
    }
    echo json_encode($response,JSON_THROW_ON_ERROR);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    if (http_response_code()<400) http_response_code(400);
    echo json_encode(['error'=>get_class($e)===RuntimeException::class?$e->getMessage():'Cannot process the design. Check your session or reload.']);
}
