<?php
declare(strict_types=1);

require_once __DIR__ . '/media-core.php';

function readJsObject(string $path): array {
    $source = file_get_contents($path);

    if ($source === false) {
        throw new RuntimeException('Media mapping unavailable.');
    }

    $start = strpos($source, '{');
    $end = strrpos($source, '}');

    if ($start === false || $end === false) {
        throw new RuntimeException('Invalid media mapping.');
    }

    return json_decode(
        substr($source, $start, $end - $start + 1),
        true,
        512,
        JSON_THROW_ON_ERROR
    );
}

function groupedMedia(
    array $public,
    array $private
): array {
    $root = dirname(__DIR__);

    $content = json_decode(
        file_get_contents($root . '/portfolio-content.json'),
        true,
        512,
        JSON_THROW_ON_ERROR
    );

    $cases = readJsObject(
        $root . '/project-data.js'
    );

    $videos = readJsObject(
        $root . '/video-sources.js'
    );

    $lookup = [];
    $used = [];
    $groups = [];

    foreach ($public as $item) {
        $lookup[$item['id']] = $item;
    }

    $add = static function (
        array &$group,
        string $path,
        string $label = '',
        string $role = '',
        string $poster = ''
    ) use (&$used, $lookup): void {
        if (!isset($lookup[$path])) {
            return;
        }

        $used[$path] = true;

        if (isset($group['items'][$path])) {
            return;
        }

        $item = $lookup[$path];

        $item['label'] = $label ?: $item['name'];
        $item['role'] = $role;
        $item['poster'] = $poster;

        $group['items'][$path] = $item;
    };

    // Homepage project covers.
    $home = [
        'id' => 'homepage',
        'title' => 'Homepage',
        'description' => 'Project covers',
        'items' => [],
    ];

    foreach ($content['projects'] as $project) {
        if (($project['visible'] ?? true) === false) {
            continue;
        }

        $add(
            $home,
            'assets/' . $project['cover'],
            $project['title'],
            'Project cover'
        );
    }

    $groups[] = $home;

    // Project pages, including related-project covers.
    foreach ($content['projects'] as $project) {
        $id = $project['id'];

        $group = [
            'id' => $id,
            'title' => $project['title'],
            'description' =>
                ($project['visible'] ?? true)
                    ? 'Project page'
                    : 'Hidden project',
            'items' => [],
        ];

        foreach (['desktop', 'mobile'] as $layout) {
            $page = $cases[$id][$layout] ?? [];

            foreach ($page['blocks'] ?? [] as $block) {
                foreach ($block['media'] ?? [] as $media) {
                    $file = $media['file'] ?? '';
                    $video = $media['video'] ?? '';
                    $label = $media['alt'] ?? '';

                    if ($video && isset($videos[$video])) {
                        $videoPath = explode(
                            '?',
                            $videos[$video],
                            2
                        )[0];

                        $posterPath = 'assets/' . $file;

                        $poster = isset($lookup[$posterPath])
                            ? $lookup[$posterPath]['url']
                            : '';

                        $add(
                            $group,
                            $videoPath,
                            $video,
                            'Video',
                            $poster
                        );

                        if ($file !== '') {
                            $add(
                                $group,
                                $posterPath,
                                $label,
                                'Video poster'
                            );
                        }

                    } elseif ($file !== '') {
                        $add(
                            $group,
                            'assets/' . $file,
                            $label,
                            'Gallery artwork'
                        );
                    }
                }
            }

            foreach ($page['related'] ?? [] as $relatedId) {
                foreach ($content['projects'] as $related) {
                    if (
                        $related['id'] === $relatedId &&
                        ($related['visible'] ?? true)
                    ) {
                        $add(
                            $group,
                            'assets/' . $related['cover'],
                            $related['title'],
                            'Related project cover'
                        );

                        break;
                    }
                }
            }
        }

        $groups[] = $group;
    }

    // Files not referenced by the mapped portfolio pages.
    $unused = [
        'id' => 'unassigned',
        'title' => 'Unassigned media',
        'description' => 'Files without a mapped page reference',
        'items' => [],
    ];

    foreach ($public as $item) {
        if (!isset($used[$item['id']])) {
            $unused['items'][$item['id']] = $item;
        }
    }

    $groups[] = $unused;

    $groups[] = [
        'id' => 'private',
        'title' => 'Private uploads',
        'description' => 'Unpublished media',
        'items' => $private,
    ];

    return $groups;
}
