<?php
declare(strict_types=1);

// The saved draft retains its private references and hidden projects. Build a
// separate static payload, collecting only explicitly referenced media.
function publicSnapshot(array $content, callable $asset): array {
    unset($content['experimentalDesign'], $content['homepageVisual']);
    $content['projects'] = array_values(array_filter($content['projects'], fn($p)=>$p['visible']!==false));
    foreach ($content['projects'] as &$project) {
        if (privateImageId($project['cover'])) {
            $project['cover'] = substr($asset($project['cover']), strlen('assets/'));
        }
    }
    unset($project);
    foreach (array_keys($content['orders']??[]) as $group) {
        $content['orders'][$group]=array_values(array_intersect($content['orders'][$group],array_column($content['projects'],'id')));
    }
    if (!isset($content['siteDesign'])) return $content;
    $allowed = array_merge(['home','__shared'], array_column($content['projects'],'id'));
    $content['siteDesign'] = array_intersect_key($content['siteDesign'],array_flip($allowed));
    foreach ($content['siteDesign'] as &$page) {
        $parents = [];
        $index = function($node,$parent) use (&$index,&$parents) {
            $path = '[data-design-id='.$node['id'].']';
            $parents[$path]=$parent;
            foreach ($node['children']??[] as $child) if (is_array($child)) $index($child,$path);
        };
        foreach ($page['__elements']??[] as $item) $index($item['tree']??$item,$item['parent']);
        foreach ($page['__moves']??[] as $path=>$move) $parents[$path]=$move['parent'];
        $removed = function($path) use (&$page,$parents) {
            $seen=[];
            while ($path) {
                if (isset($seen[$path])) throw new RuntimeException('Circular layer move. Undo or reset the page.');
                if (!empty($page[$path]['deleted'])) return true;
                $seen[$path]=true;
                $path=$parents[$path]??null;
            }
            return false;
        };
        $rewrite = function(array &$attrs, bool $hidden) use ($asset) {
            foreach (['src','poster'] as $name) {
                if (!isset($attrs[$name]) || !privateImageId($attrs[$name])) continue;
                if ($hidden) unset($attrs[$name]);
                else $attrs[$name]=$asset($attrs[$name]);
            }
        };
        $visit = function(&$node) use (&$visit,&$page,$removed,$rewrite) {
            $path='[data-design-id='.$node['id'].']';
            $hidden=$removed($path);
            if ($hidden) unset($node['attrs'],$node['name'],$node['style']);
            foreach (['src','href','alt'] as $attr) {
                if (isset($page[$path][$attr])) unset($node['attrs'][$attr]);
            }
            if (isset($node['attrs'])) $rewrite($node['attrs'],$hidden);
            // Figma commonly uses the actual text as the layer name.
            if (isset($page[$path]['text']) || isset($page[$path]['name'])) unset($node['name']);
            foreach (array_keys($node['children']??[]) as $i) {
                if (is_array($node['children'][$i])) $visit($node['children'][$i]);
                elseif ($hidden || isset($page[$path]['text'])) $node['children'][$i]='';
            }
        };
        foreach (array_keys($page['__elements']??[]) as $id) {
            if (isset($page['__elements'][$id]['tree'])) $visit($page['__elements'][$id]['tree']);
        }
        foreach ($page as $path=>&$record) {
            if (!studioPath($path,true)) continue;
            if ($removed($path)) $record=['deleted'=>true];
            else $rewrite($record,false);
        }
        unset($record);
    }
    unset($page);
    if (str_contains(encodeContent($content), '/admin/media-file.php')) {
        throw new RuntimeException('Private media URL in public content. Use the media picker instead.');
    }
    return $content;
}

function publicationPlan(array $content): array {
    global $pdo;
    $files=[];
    $public=publicSnapshot($content, function(string $url) use (&$files,$pdo) {
        $id=privateImageId($url);
        if (!isset($files[$id])) {
            $query=$pdo->prepare('SELECT original_name, stored_name, mime, size_bytes FROM cms_media WHERE id=?');
            $query->execute([$id]);
            $row=$query->fetch();
            if (!$row || !isset(mediaTypes()[$row['mime']]) || $row['stored_name']!==$id.'.'.mediaTypes()[$row['mime']]) {
                throw new RuntimeException('Referenced media is missing. Replace it in Design Studio.');
            }
            $file=PRIVATE_MEDIA.'/'.$row['stored_name'];
            if (!is_file($file) || filesize($file)!==(int)$row['size_bytes']) throw new RuntimeException('Referenced media is incomplete.');
            $path='assets/cms/'.hash_file('sha256',$file).'.'.mediaTypes()[$row['mime']];
            $target=dirname(__DIR__,2).'/'.$path;
            $files[$id]=['path'=>$path,'file'=>$file,'name'=>$row['original_name'],'size'=>(int)$row['size_bytes'],
                'present'=>is_file($target) && hash_file('sha256',$target)===pathinfo($path,PATHINFO_FILENAME)];
        }
        return $files[$id]['path'];
    });
    return ['content'=>$public,'files'=>array_filter($files,fn($file)=>!$file['present'])];
}

// With media, create a single Git tree/commit and advance the branch only
// after every upload succeeds. Never force a branch update.
function publishPortfolio(array $draft, array $plan, string $branch): array {
    $branchPath=implode('/',array_map('rawurlencode',explode('/',$branch)));
    $files=$plan['files'];
    $head=$files?githubRequest('GET','git/ref/heads/'.$branchPath)['object']['sha']:null;
    if (publishedContent()['sha']!==$draft['sha']) {
        throw new RuntimeException('GitHub content changed externally. Review before reloading published content.');
    }
    $json=encodeContent($plan['content']);
    if (strlen($json)>1000000) throw new RuntimeException('Publication exceeds 1 MB. Simplify the design first.');
    $message='Publish portfolio content via CMS';
    if (!$files) {
        return githubRequest('PUT','contents/portfolio-content.json',[
            'message'=>$message,'content'=>base64_encode($json),'sha'=>$draft['sha'],'branch'=>$branch,
        ]);
    }
    $tree=githubRequest('GET','git/commits/'.$head)['tree']['sha'];
    $entries=[];
    $add=function($path,$bytes) use (&$entries) {
        $blob=githubRequest('POST','git/blobs',['content'=>base64_encode($bytes),'encoding'=>'base64']);
        $entries[]=['path'=>$path,'mode'=>'100644','type'=>'blob','sha'=>$blob['sha']];
        return $blob['sha'];
    };
    foreach ($files as $file) {
        if ($file['size']>20*1024*1024) throw new RuntimeException('Compress new media to 20 MiB per file before publishing.');
    }
    foreach (array_column($files,'file','path') as $path=>$file) {
        $add($path,file_get_contents($file));
    }
    $sha=$add('portfolio-content.json',$json);
    $updated=githubRequest('POST','git/trees',['base_tree'=>$tree,'tree'=>$entries]);
    $commit=githubRequest('POST','git/commits',['message'=>$message,'tree'=>$updated['sha'],'parents'=>[$head]]);
    githubRequest('PATCH','git/refs/heads/'.$branchPath,['sha'=>$commit['sha'],'force'=>false]);
    return ['content'=>['sha'=>$sha],'commit'=>$commit];
}
