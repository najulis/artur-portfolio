<?php
declare(strict_types=1);
require_once dirname(__DIR__).'/media-core.php';
$admin=requireAdmin();
header('Content-Type: application/json');
header('Cache-Control: private, no-store');
if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !hash_equals(csrf(),(string)($_SERVER['HTTP_X_CSRF_TOKEN']??''))) {
    http_response_code(403);
    exit('{"error":"Sign in again before importing."}');
}
session_write_close();

function figmaGet(string $url, ?string $token = null): string {
    $data='';
    $max=8*1024*1024;
    $curl=curl_init($url);
    curl_setopt_array($curl,[
        CURLOPT_FOLLOWLOCATION=>false, CURLOPT_CONNECTTIMEOUT=>5, CURLOPT_TIMEOUT=>25,
        CURLOPT_SSL_VERIFYPEER=>true, CURLOPT_SSL_VERIFYHOST=>2,
        CURLOPT_HTTPHEADER=>$token===null?[]:['X-Figma-Token: '.$token, 'Accept: application/json'],
        CURLOPT_WRITEFUNCTION=>static function($curl,$chunk) use (&$data,$max) {
            if (strlen($data)+strlen($chunk)>$max) return 0;
            $data.=$chunk;
            return strlen($chunk);
        },
    ]);
    $ok=curl_exec($curl);
    $code=curl_getinfo($curl,CURLINFO_HTTP_CODE);
    $error=curl_errno($curl);
    curl_close($curl);
    if ($error===CURLE_WRITE_ERROR) throw new RuntimeException('Figma response exceeds 8 MiB. Choose a smaller frame.');
    if ($ok===false || $code!==200) throw new RuntimeException(match($code) {
        401,403=>'Figma access denied. Check the token scope and file sharing.',
        404=>'Figma file or layer not found.',
        429=>'Figma rate limit reached. Try later or import REST JSON.',
        default=>'Figma could not return this design. Try a smaller frame or REST JSON.',
    });
    return $data;
}

function figmaApi(string $path): array {
    global $config;
    $token=$config['figma']['token']??'';
    if (!$token) throw new RuntimeException('Configure the private Figma token in server settings or use REST JSON.');
    return json_decode(figmaGet('https://api.figma.com/v1/'.$path,$token),true,128,JSON_THROW_ON_ERROR);
}

function storeArtwork(string $url, int $adminId): array {
    global $pdo;
    // Signed URLs must originate in the API response, never the browser.
    // Send no API credential and never follow a storage redirect.
    if (!preg_match('~^https://(?:[a-z0-9.-]+\.figma\.com|figma-[a-z0-9-]+\.s3[.\-a-z0-9]*\.amazonaws\.com|s3[.\-a-z0-9]*\.amazonaws\.com/figma-[a-z0-9-]+)/~iD',$url)) {
        throw new RuntimeException('Unrecognised Figma artwork host.');
    }
    $bytes=figmaGet($url);
    $info=@getimagesizefromstring($bytes);
    $mime=(new finfo(FILEINFO_MIME_TYPE))->buffer($bytes);
    if (!$info || ($info['mime']??'')!==$mime || !isset(mediaTypes()[$mime]) || $info[0]*$info[1]>50000000) {
        throw new RuntimeException('Figma returned an invalid or oversized image.');
    }
    $id=substr(hash('sha256',$bytes),0,32);
    $stored=$id.'.'.mediaTypes()[$mime];
    $file=PRIVATE_MEDIA.'/'.$stored;
    $name='Figma-'.substr($stored,0,10).'.'.mediaTypes()[$mime];
    $size=strlen($bytes);
    if ((int)$pdo->query("SELECT GET_LOCK('portfolio_media_upload', 10)")->fetchColumn()!==1) {
        throw new RuntimeException('Media library is busy. Try again.');
    }
    try {
        $exists=$pdo->prepare('SELECT stored_name FROM cms_media WHERE id=?');
        $exists->execute([$id]);
        if (!$exists->fetchColumn()) {
            if (privateMediaSize()+$size>PRIVATE_MEDIA_LIMIT || disk_free_space(PRIVATE_MEDIA)<$size+50000000) {
                throw new RuntimeException('Private media storage is full.');
            }
            if (file_put_contents($file,$bytes,LOCK_EX)!==$size) throw new RuntimeException('Cannot store artwork.');
            chmod($file,0600);
            try {
                $pdo->prepare('INSERT INTO cms_media (id,original_name,stored_name,mime,size_bytes,uploaded_by) VALUES (?,?,?,?,?,?)')
                    ->execute([$id,$name,$stored,$mime,$size,$adminId]);
            } catch (Throwable $e) {
                unlink($file);
                throw $e;
            }
        }
    } finally {
        $pdo->query("SELECT RELEASE_LOCK('portfolio_media_upload')");
    }
    return ['id'=>$id,'name'=>$name,'size'=>$size,'type'=>'image','status'=>'private','url'=>'/admin/media-file.php?id='.$id];
}

try {
    $in=json_decode(file_get_contents('php://input',false,null,0,20000),true,12,JSON_THROW_ON_ERROR);
    $file=$in['file']??'';
    $node=$in['node']??'';
    $pattern='/^I?\d+:\d+(?:;\d+:\d+)*$/D';
    if (!preg_match('/^[a-zA-Z0-9]{5,100}$/D',$file) || ($node!=='' && !preg_match($pattern,$node))) {
        throw new RuntimeException('Invalid Figma file or frame.');
    }
    if (!isset($in['assets'])) {
        if ($node==='') {
            $root=figmaApi('files/'.$file.'?depth=2')['document']??null;
        } else {
            $result=figmaApi('files/'.$file.'/nodes?ids='.rawurlencode($node));
            $root=$result['nodes'][$node]['document']??null;
        }
        if (!$root) throw new RuntimeException('Frame not found. Copy the link to a selection.');
        echo json_encode(['document'=>$root], JSON_THROW_ON_ERROR);
        exit;
    }
    initialiseMedia();
    $render=[];$fills=[];
    if (!is_array($in['assets']) || count($in['assets'])>30) throw new RuntimeException('Choose a frame with at most 30 artwork layers.');
    foreach ($in['assets'] as $art) {
        $id=$art['node']??'';
        if (($art['kind']??'')==='render' && strlen($id)<140 && preg_match($pattern,$id)) $render[$id]=true;
        elseif (($art['kind']??'')==='fill' && preg_match('/^[a-z0-9_-]{1,128}$/iD',$id)) $fills[$id]=true;
        else throw new RuntimeException('Unsupported image reference.');
    }
    $urls=[];
    if ($render) {
        $data=figmaApi('images/'.$file.'?format=png&scale=1&use_absolute_bounds=true&ids='.rawurlencode(implode(',',array_keys($render))));
        $urls=array_intersect_key($data['images']??[],$render);
    }
    if ($fills) {
        $data=figmaApi('files/'.$file.'/images');
        $urls+=array_intersect_key($data['meta']['images']??[],$fills);
    }
    $images=[];
    foreach ($urls as $id=>$url) {
        if ($url) $images[$id]=storeArtwork($url,(int)$admin['id']);
    }
    echo json_encode(['images'=>$images],JSON_THROW_ON_ERROR);
} catch (Throwable $e) {
    http_response_code(400);
    echo json_encode(['error'=>get_class($e)===RuntimeException::class?$e->getMessage():'Import failed. Check the file, connection and storage.']);
}
