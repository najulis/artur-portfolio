<?php
declare(strict_types=1);

// Shared by the draft endpoint and publication. Only these paths can refer to
// private files. Never accept a filesystem path from a design or a Figma layer.
function privateImageId(string $value): ?string {
    return preg_match('~^/admin/media-file\.php\?id=([a-f0-9]{32})$~D', $value, $match) ? $match[1] : null;
}

function coverUrl(string $cover): string {
    return privateImageId($cover) ? $cover : '/assets/' . $cover;
}

function validAsset(string $url, bool $imageOnly = false): bool {
    global $pdo;
    $id = privateImageId($url);
    if ($id) {
        $stmt = $pdo->prepare('SELECT mime FROM cms_media WHERE id = ?');
        $stmt->execute([$id]);
        $mime = $stmt->fetchColumn();
        return $mime && (!$imageOnly || str_starts_with($mime, 'image/'));
    }
    if (!preg_match('~^/?(assets|videos)/[\w./-]+\.(webp|png|jpe?g|gif|avif|mov|mp4|webm)$~iD', $url, $parts)
        || str_contains($url, '..') || ($imageOnly && in_array(strtolower($parts[2]), ['mov','mp4','webm'], true))) return false;
    $root = dirname(__DIR__, 2);
    $actual = realpath($root . '/' . ltrim($url, '/'));
    return $actual && is_file($actual) && str_starts_with($actual, realpath($root . '/' . $parts[1]) . '/');
}

function studioProjects(array $original, mixed $projects): array {
    $old = array_column($original, null, 'id');
    $seen = [];
    $result = [];
    if (!is_array($projects) || !array_is_list($projects) || count($projects) > 200) {
        throw new RuntimeException('Invalid project list.');
    }
    foreach ($projects as $p) {
        $id = $p['id'] ?? '';
        if (!is_string($id) || !preg_match('/^[a-z][a-z0-9-]{0,79}$/D', $id)
            || isset($seen[$id]) || in_array($id, ['home','constructor','prototype'], true)) {
            throw new RuntimeException('Use a unique project slug starting with a letter.');
        }
        $seen[$id] = true;
        $item = $old[$id] ?? ['id'=>$id, 'originalDescription'=>'', 'studioProject'=>true];
        foreach (['title'=>150,'type'=>200,'description'=>20000] as $field=>$limit) {
            if (!is_string($p[$field] ?? null) || mb_strlen($p[$field]) > $limit) {
                throw new RuntimeException('Invalid project ' . $field . '.');
            }
            $item[$field] = trim($p[$field]);
        }
        $cover = $p['cover'] ?? '';
        if ($item['title'] === '' || !is_string($cover) || !validAsset(coverUrl($cover), true)
            || !is_bool($p['visible'] ?? null) || !is_array($p['groups'] ?? null)
            || !in_array($p['section'] ?? '', ['selected','collections','more'], true)) {
            throw new RuntimeException('Check the title, cover and section for ' . $id . '.');
        }
        if (($item['cover'] ?? '') !== $cover) unset($item['crop']);
        $item['cover'] = $cover;
        $item['section'] = $p['section'];
        $item['visible'] = $p['visible'];
        $item['groups'] = array_values(array_intersect(
            ['Illustration','Motion & video','Branding','Social media'], $p['groups']
        ));
        $result[] = $item;
    }
    foreach (array_diff_key($old, $seen) as $missing) {
        // Undoing a saved addition can remove a Studio-created project.
        if (empty($missing['studioProject'])) throw new RuntimeException('An original project is missing. Reload the editor.');
    }
    return $result;
}

function studioPath(mixed $path, bool $pseudo = false): bool {
    return is_string($path) && preg_match('/^\[data-design-(?:id|original)=[a-z][a-z0-9_-]{0,80}\]' .
        ($pseudo ? '(?:::(?:before|after|marker))?' : '') . '$/iD', $path);
}

function checkStyle(mixed $style): void {
    if (!is_array($style)) throw new RuntimeException('Invalid style.');
    foreach ($style as $name=>$value) {
        if (!preg_match('/^[a-z][a-zA-Z]{0,40}$/D', (string)$name) || !is_string($value)
            || strlen($value)>1200 || preg_match('~[\\\\{};@]|/\*|(?:url|image|image-set|cross-fade|paint|element|expression|attr|src)\s*\(~i', $value)) {
            throw new RuntimeException('Unsupported style. Choose images from the media library.');
        }
    }
}

function checkAttributes(array $attrs): void {
    foreach (['src','poster'] as $name) {
        if (isset($attrs[$name]) && (!is_string($attrs[$name]) || !validAsset($attrs[$name]))) {
            throw new RuntimeException('An image or video is unavailable. Choose a replacement.');
        }
    }
    if (isset($attrs['href']) && (!is_string($attrs['href']) || strlen($attrs['href'])>2048 ||
        preg_match('~[\x00-\x1f\\\\]~', $attrs['href']) ||
        !preg_match('~^(?:https?://[^/\s]|mailto:|tel:|#|\?|/(?!/)|(?:[a-z0-9_-]+/)*[a-z0-9_-]+\.(?:pdf|html)(?:$|[#?]))~i', $attrs['href']))) {
        throw new RuntimeException('Use a web, phone, email or site link.');
    }
}

function checkTree(array $node, array &$ids, int $depth = 0): void {
    $id = $node['id'] ?? '';
    if ($depth > 40 || !is_string($id) || !preg_match('/^d[a-z0-9_-]{1,79}$/iD',$id)
        || isset($ids[$id]) || count($ids)>2000 ||
        !in_array($node['tag'] ?? '', ['section','div','p','h1','h2','h3','h4','h5','h6','img','video','a','hr',
            'article','header','footer','nav','aside','span','strong','em','small','ul','ol','li','br','figure',
            'figcaption','button','picture','svg','rect','path','circle','g','line'],true)) {
        throw new RuntimeException('Invalid or overly complex layer tree.');
    }
    $ids[$id] = true;
    if (!is_array($node['children']??[]) || !array_is_list($node['children']??[])) {
        throw new RuntimeException('Invalid layer children.');
    }
    checkAttributes($node['attrs'] ?? []);
    checkStyle($node['style'] ?? []);
    foreach ($node['children'] ?? [] as $child) {
        if (!is_string($child)) checkTree($child, $ids, $depth+1);
    }
}

function checkDesign(mixed $design, array $projects): void {
    if (!is_array($design)) throw new RuntimeException('Invalid site design.');
    $pages = array_merge(['home','__shared'],array_column($projects,'id'));
    foreach ($design as $page=>$changes) {
        if ($page === '__styles') {
            if (!is_array($changes) || count($changes)>100) throw new RuntimeException('Save up to 100 styles.');
            foreach ($changes as $id=>$preset) {
                if (!preg_match('/^d[a-f0-9]{32}$/D', (string)$id) || !is_string($preset['name']??null)
                    || trim($preset['name'])==='' || mb_strlen($preset['name'])>60) {
                    throw new RuntimeException('Invalid saved style.');
                }
                checkStyle($preset['style']??null);
            }
            continue;
        }
        if (!in_array($page, $pages, true) || !is_array($changes)) throw new RuntimeException('Unknown design page.');
        $ids = [];
        foreach ($changes as $path=>$record) {
            if ($path === '__legacy' && $record === true) continue;
            if (!is_array($record)) throw new RuntimeException('Invalid layer record.');
            if ($path === '__elements') {
                foreach ($record as $id=>$item) {
                    if (($item['id'] ?? '') !== $id || !studioPath($item['parent'] ?? null)
                        || !preg_match('/^d[a-z0-9_-]{1,79}$/iD',$id)) throw new RuntimeException('Invalid element.');
                    if (!in_array($item['type']??'', ['Section','Frame','Text','Heading','Image','Video','Button','Rectangle','Divider','Grid','Stack','SVG','Project grid'],true)) {
                        throw new RuntimeException('Unknown layer type.');
                    }
                    if (isset($item['tree'])) {
                        if (($item['tree']['id'] ?? '') !== $id) throw new RuntimeException('Invalid root.');
                        checkTree($item['tree'], $ids);
                    } elseif (isset($ids[$id])) {
                        throw new RuntimeException('Duplicate layer.');
                    } else {
                        $ids[$id]=true;
                    }
                }
            } elseif ($path === '__moves') {
                foreach ($record as $from=>$move) {
                    if (!studioPath($from) || !studioPath($move['parent'] ?? null)
                        || (isset($move['before']) && !studioPath($move['before']))) throw new RuntimeException('Invalid layer move.');
                }
            } else {
                if (!studioPath($path,true)) throw new RuntimeException('Invalid layer address.');
                checkAttributes($record);
                foreach (['style','mobile','tablet'] as $mode) checkStyle($record[$mode] ?? []);
            }
        }
    }
}
