<?php
declare(strict_types=1);
// No database, credentials, or network. Fake the GitHub boundary so we can
// verify the order, conflict handling and exact media references in a commit.
require dirname(__DIR__).'/admin/design/model.php';
require dirname(__DIR__).'/admin/design/publish.php';

function check(bool $ok, string $message): void {
    if (!$ok) throw new Exception($message);
}
function reject(callable $fn): void {
    try { $fn(); } catch (RuntimeException) { return; }
    throw new Exception('Expected rejection.');
}
function encodeContent(array $payload): string {
    return json_encode($payload, JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES);
}
function publishedContent(): array { return ['sha'=>'original']; }
function githubRequest(string $method, string $path, ?array $payload=null): array {
    global $calls,$failBlob;
    $calls[]=[$method,$path,$payload];
    return match ($method.' '.$path) {
        'GET git/ref/heads/main'=>['object'=>['sha'=>'parent']],
        'GET git/commits/parent'=>['tree'=>['sha'=>'base']],
        'POST git/blobs'=>$failBlob ? throw new RuntimeException('Simulated upload failure') : ['sha'=>'blob'.count($calls)],
        'POST git/trees'=>['sha'=>'newtree'],
        'POST git/commits'=>['sha'=>'commit'],
        'PATCH git/refs/heads/main'=>[],
        'PUT contents/portfolio-content.json'=>['content'=>['sha'=>'updated']],
        default=>throw new Exception('Unexpected request '.$path),
    };
}

$projects=json_decode(file_get_contents(dirname(__DIR__).'/portfolio-content.json'),true)['projects'];
check(count(studioProjects($projects,$projects))===13,'Existing covers or details rejected.');
reject(fn()=>studioProjects($projects,[]));
reject(fn()=>checkDesign(['home'=>['body'=>['text'=>'wrong']]],$projects));
reject(fn()=>checkDesign(['home'=>['[data-design-original=o1]'=>['href'=>'javascript:alert(1)']]],$projects));
reject(fn()=>checkStyle(['backgroundImage'=>'url(https://example.test/)']));
$ids=[];reject(fn()=>checkTree(['id'=>'d1','tag'=>'script'],$ids));
checkDesign(['home'=>['[data-design-original=o1]'=>['mobile'=>['color'=>'blue']]]],$projects);

$presetId='d'.str_repeat('c',32);
$library=[$presetId=>['name'=>'Private color','style'=>['color'=>'rgb(1, 90, 187)']]];
checkDesign(['__styles'=>$library],$projects);
reject(fn()=>checkDesign(['__styles'=>[$presetId=>['name'=>'Unsafe','style'=>['backgroundImage'=>'url(https://example.test/)']]]],$projects));
$private='/admin/media-file.php?id='.str_repeat('a',32);
$unused='/admin/media-file.php?id='.str_repeat('b',32);
$main='[data-design-original=o123]';
$tree=['tag'=>'div','id'=>'d1','children'=>[
    ['id'=>'d2','tag'=>'img','attrs'=>['src'=>$unused]],
    ['id'=>'d3','tag'=>'img','attrs'=>['src'=>$unused]],
    ['id'=>'d4','tag'=>'p','name'=>'Private caption','children'=>['Private caption']],
]];
$content=[
    'projects'=>[['id'=>'show','visible'=>true,'cover'=>$private],['id'=>'hide','visible'=>false,'cover'=>$unused]],
    'experimentalDesign'=>['hidden'],'homepageVisual'=>['private'],
    'siteDesign'=>[
        '__styles'=>$library,
        'hide'=>[$main=>['src'=>$unused]],
        'show'=>[
            '__elements'=>['d1'=>['tree'=>$tree,'parent'=>$main,'id'=>'d1']],
            '[data-design-id=d2]'=>['src'=>$private],
            '[data-design-id=d4]'=>['text'=>'Public caption'],
            '[data-design-id=d3]'=>['deleted'=>true,'src'=>$unused],
        ],
    ],
];
$asset=function($url) use ($private) {
    check($url===$private,'Deleted, hidden or replaced media was about to become public.');
    return 'assets/cms/selected.png';
};
$snapshot=publicSnapshot($content,$asset);
check(!isset($snapshot['siteDesign']['__styles']),'Private saved styles leaked.');
check(!str_contains(encodeContent($snapshot),'Private caption'),'Replaced text leaked.');
check(count($snapshot['projects'])===1 && !isset($snapshot['siteDesign']['hide']),'Hidden page leaked.');
check(!isset($snapshot['experimentalDesign']) && !isset($snapshot['homepageVisual']),'Other drafts leaked.');
check(!str_contains(encodeContent($snapshot),'/admin/'),'Private URL leaked.');
check($snapshot['projects'][0]['cover']==='cms/selected.png','Cover path was not converted.');
check($content['projects'][0]['cover']===$private,'Draft was modified.');
$plan=['content'=>$snapshot,'files'=>[['file'=>__DIR__.'/figma-frame.json','size'=>100,'path'=>'assets/cms/selected.png']]];
$calls=[];$failBlob=false;
$draft=['sha'=>'original'];
$result=publishPortfolio($draft,$plan,'main');
check($result['commit']['sha']==='commit' && $result['content']['sha']==='blob4','Result must carry new content and commit SHAs.');
check($calls[4][2]['base_tree']==='base' && count($calls[4][2]['tree'])===2,'Incorrect tree.');
check(end($calls)===['PATCH','git/refs/heads/main',['sha'=>'commit','force'=>false]],'Branch update must be last, without force.');
$calls=[];
reject(fn()=>publishPortfolio(['sha'=>'stale'],$plan,'main'));
check(count($calls)===1,'Changed content should abort before any writes.');
$calls=[];$failBlob=true;
reject(fn()=>publishPortfolio($draft,$plan,'main'));
check(end($calls)[1]==='git/blobs','Failed media upload must leave the branch unchanged.');
$calls=[];
publishPortfolio($draft,['content'=>$snapshot,'files'=>[]],'main');
check($calls[0][2]['sha']==='original','Content-only publish must retain its concurrency guard.');
echo "Publication and validation checks passed.\n";
