'use strict';

const $ = selector => document.querySelector(selector);
const csrf = $('#csrf').value;

const categories = [
    'Illustration',
    'Motion & video',
    'Branding',
    'Social media'
];

let current = null;
let device = 'desktop';
let dirty = false;
let busy = false;
let media = new Map();
let mediaCallback = null;
let coverOnly = false;
let draggedBlock = null;

async function api(action, payload = null, id = '') {
    const url = new URL('api.php', location.href);

    if (payload === null) {
        url.searchParams.set('action', action);

        if (id) {
            url.searchParams.set('id', id);
        }
    }

    const response = await fetch(url, {
        method: payload === null ? 'GET' : 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: payload === null ? {} : {
            'Content-Type': 'application/json',
            'X-CSRF-Token': csrf
        },
        body: payload === null ? undefined : JSON.stringify({
            action,
            ...payload
        })
    });

    let result;

    try {
        result = await response.json();
    } catch {
        throw new Error(
            'Invalid server response. Check your login.'
        );
    }

    if (!response.ok || result.error) {
        throw new Error(
            result.error || 'Request failed.'
        );
    }

    return result;
}

function element(tag, className = '', text = '') {
    const node = document.createElement(tag);

    if (className) {
        node.className = className;
    }

    if (text) {
        node.textContent = text;
    }

    return node;
}

function button(text, callback, className = '') {
    const node = element('button', className, text);

    node.type = 'button';
    node.addEventListener('click', callback);

    return node;
}

function notify(message, error = false) {
    const notification = $('#notification');

    notification.textContent = message;
    notification.className = error ? 'error' : '';
    notification.hidden = false;

    clearTimeout(notify.timer);

    notify.timer = setTimeout(() => {
        notification.hidden = true;
    }, 4500);
}

function markDirty() {
    dirty = true;
    $('#save-status').textContent = 'Unsaved changes';
}

function canLeave() {
    return !dirty || confirm('Discard unsaved changes?');
}

function documentData() {
    return current.document;
}

function blocks() {
    return documentData().layouts[device];
}

function mediaElement(id, full = false) {
    const item = media.get(id);

    if (!item) {
        return element(
            'div',
            'missing-media',
            'Media unavailable'
        );
    }

    if (item.type === 'video') {
        if (!full) {
            return element(
                'div',
                'video-tile',
                '▶ ' + item.name
            );
        }

        const video = element('video');

        video.src = item.url;
        video.controls = true;
        video.playsInline = true;
        video.preload = 'metadata';

        return video;
    }

    const image = element('img');

    image.src = item.url;
    image.alt = item.name;
    image.loading = 'lazy';
    image.draggable = false;

    return image;
}

async function loadMedia() {
    const result = await api('media');

    media = new Map(
        result.media.map(item => [item.id, item])
    );
}

async function loadProjects() {
    const result = await api('list');
    const list = $('#project-list');

    list.replaceChildren();

    for (const project of result.projects) {
        const row = element('div', 'project-list-row');

        if (Number(project.archived)) {
            row.classList.add('archived');
        }

        if (current?.id === project.id) {
            row.classList.add('selected');
        }

        const title = button(project.title, async () => {
            if (!canLeave()) return;

            try {
                await openProject(project.id);
            } catch (error) {
                notify(error.message, true);
            }
        }, 'project-list-title');

        row.append(title);

        if (Number(project.archived)) {
            row.append(button('Restore', async () => {
                if (!canLeave()) return;

                try {
                    await api('restore', {
                        id: project.id,
                        version: Number(project.version)
                    });

                    await openProject(project.id);
                } catch (error) {
                    notify(error.message, true);
                }
            }));
        } else {
            row.append(element('small', '', 'Draft'));
        }

        list.append(row);
    }

    if (!result.projects.length) {
        list.append(element(
            'p',
            'hint',
            'No new projects yet.'
        ));
    }
}

async function openProject(id) {
    current = await api('get', null, id);
    dirty = false;

    $('#welcome').hidden = true;
    $('#editor').hidden = false;

    $('#save-project').disabled = current.archived;
    $('#preview-project').disabled = false;

    $('#save-status').textContent = current.archived
        ? 'Archived project'
        : 'Private draft';

    renderSettings();
    renderCanvas();

    await loadProjects();
}

async function createProject() {
    if (!canLeave() || busy) return;

    busy = true;

    try {
        const result = await api('create', {});

        await openProject(result.id);
        notify('Private project created.');

    } catch (error) {
        notify(error.message, true);
    } finally {
        busy = false;
    }
}

function renderCover() {
    const cover = $('#cover-preview');

    cover.replaceChildren();

    if (documentData().cover) {
        cover.append(mediaElement(documentData().cover));
    } else {
        cover.textContent = 'Select cover image';
    }
}

function renderSettings() {
    const doc = documentData();

    $('#editor-title').textContent = doc.title;
    $('#project-title').value = doc.title;
    $('#project-subtitle').value = doc.subtitle;
    $('#project-description').value = doc.description;
    $('#project-section').value = doc.section;

    const container = $('#category-options');

    container.replaceChildren();

    for (const category of categories) {
        const label = element('label', 'category-option');
        const input = element('input');

        input.type = 'checkbox';
        input.checked = doc.groups.includes(category);

        input.addEventListener('change', () => {
            doc.groups = [...container.querySelectorAll(
                'input:checked'
            )].map(node => node.value);

            markDirty();
        });

        input.value = category;

        label.append(input, document.createTextNode(category));

        container.append(label);
    }

    renderCover();
}

function numberControl(label, value, min, max, callback) {
    const wrapper = element('label', 'property-control');

    wrapper.append(element('span', '', label));

    const input = element('input');

    input.type = 'number';
    input.min = min;
    input.max = max;
    input.value = value;

    input.addEventListener('change', () => {
        const next = Math.max(
            min,
            Math.min(max, Number(input.value) || 0)
        );

        input.value = next;

        callback(next);
        markDirty();
        renderCanvas();
    });

    wrapper.append(input);

    return wrapper;
}

function selectControl(label, value, options, callback) {
    const wrapper = element('label', 'property-control');

    wrapper.append(element('span', '', label));

    const select = element('select');

    for (const option of options) {
        const node = element(
            'option',
            '',
            option === 'auto' ? 'Original' : option
        );

        node.value = option;
        node.selected = option === value;

        select.append(node);
    }

    select.addEventListener('change', () => {
        callback(select.value);
        markDirty();
        renderCanvas();
    });

    wrapper.append(select);

    return wrapper;
}

function moveItem(array, from, to) {
    if (
        from < 0 ||
        to < 0 ||
        from >= array.length ||
        to >= array.length ||
        from === to
    ) return;

    const [item] = array.splice(from, 1);

    array.splice(to, 0, item);

    markDirty();
    renderCanvas();
}

function addBlock(type) {
    if (!current) return;

    const block = {
        type,
        gap: 24
    };

    if (type === 'heading' || type === 'text') {
        block.text = type === 'heading'
            ? 'Section heading'
            : 'Write your description here.';

        block.fontSize = type === 'heading'
            ? (device === 'desktop' ? 40 : 28)
            : 18;
    }

    if (type === 'spacer') {
        block.height = 40;
    }

    if (type === 'gallery') {
        block.columns = device === 'desktop' ? 2 : 1;
        block.radius = 4;
        block.spacing = 24;
        block.ratio = 'auto';
        block.items = [];
    }

    blocks().push(block);

    markDirty();
    renderCanvas();
}

function renderCanvas() {
    const canvas = $('#canvas');

    canvas.classList.toggle(
        'mobile-canvas',
        device === 'mobile'
    );

    canvas.replaceChildren();

    if (!blocks().length) {
        canvas.append(element(
            'div',
            'empty-canvas',
            'Add a heading, text block or gallery to begin.'
        ));
    }

    blocks().forEach((block, index) => {
        const section = element('section', 'canvas-block');

        section.style.marginBottom = block.gap + 'px';

        const toolbar = element('div', 'block-header');
        const handle = element('span', 'drag-handle', '⠿');

        handle.draggable = true;

        handle.addEventListener('dragstart', event => {
            draggedBlock = index;

            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData(
                'text/plain',
                String(index)
            );
        });

        handle.addEventListener('dragend', () => {
            draggedBlock = null;
        });

        section.addEventListener('dragover', event => {
            if (draggedBlock === null) return;

            event.preventDefault();
            section.classList.add('drag-target');
        });

        section.addEventListener('dragleave', () => {
            section.classList.remove('drag-target');
        });

        section.addEventListener('drop', event => {
            if (draggedBlock === null) return;

            event.preventDefault();

            const from = draggedBlock;

            draggedBlock = null;

            moveItem(blocks(), from, index);
        });

        toolbar.append(
            handle,
            element('strong', '', block.type),
            button('↑', () => moveItem(
                blocks(), index, index - 1
            )),
            button('↓', () => moveItem(
                blocks(), index, index + 1
            )),
            button('Duplicate', () => {
                blocks().splice(
                    index + 1,
                    0,
                    structuredClone(block)
                );

                markDirty();
                renderCanvas();
            }),
            button('×', () => {
                if (!confirm('Remove this section?')) return;

                blocks().splice(index, 1);

                markDirty();
                renderCanvas();
            }, 'remove-button')
        );

        section.append(toolbar);

        const properties = element(
            'div',
            'block-properties'
        );

        properties.append(numberControl(
            'Bottom gap',
            block.gap,
            0, 160,
            value => block.gap = value
        ));

        if (
            block.type === 'heading' ||
            block.type === 'text'
        ) {
            properties.append(numberControl(
                'Font size',
                block.fontSize,
                12, 100,
                value => block.fontSize = value
            ));

            const input = element(
                'textarea',
                'canvas-text'
            );

            input.value = block.text;
            input.rows = block.type === 'heading' ? 2 : 4;
            input.style.fontSize = block.fontSize + 'px';

            input.addEventListener('input', () => {
                block.text = input.value;
                markDirty();
            });

            section.append(properties, input);
        }

        if (block.type === 'spacer') {
            properties.append(numberControl(
                'Height',
                block.height,
                0, 300,
                value => block.height = value
            ));

            const spacer = element('div', 'spacer-preview');

            spacer.style.height = block.height + 'px';

            section.append(properties, spacer);
        }

        if (block.type === 'gallery') {
            properties.append(
                numberControl(
                    'Columns',
                    block.columns,
                    1, 6,
                    value => block.columns = value
                ),
                numberControl(
                    'Spacing',
                    block.spacing,
                    0, 80,
                    value => block.spacing = value
                ),
                numberControl(
                    'Radius',
                    block.radius,
                    0, 80,
                    value => block.radius = value
                ),
                selectControl(
                    'Aspect ratio',
                    block.ratio,
                    ['auto', '1/1', '4/3', '16/9', '9/16'],
                    value => block.ratio = value
                )
            );

            const gallery = element('div', 'canvas-gallery');

            gallery.style.gridTemplateColumns =
                `repeat(${block.columns}, minmax(0, 1fr))`;

            gallery.style.gap = block.spacing + 'px';

            block.items.forEach((item, mediaIndex) => {
                const tile = element('div', 'gallery-item');
                const artwork = mediaElement(item.media);

                artwork.style.borderRadius =
                    block.radius + 'px';

                if (block.ratio !== 'auto') {
                    artwork.style.aspectRatio = block.ratio;
                    artwork.style.objectFit = 'cover';
                }

                const controls = element(
                    'div',
                    'gallery-item-controls'
                );

                controls.append(
                    button('←', () => moveItem(
                        block.items,
                        mediaIndex,
                        mediaIndex - 1
                    )),
                    button('→', () => moveItem(
                        block.items,
                        mediaIndex,
                        mediaIndex + 1
                    )),
                    button('×', () => {
                        block.items.splice(mediaIndex, 1);
                        markDirty();
                        renderCanvas();
                    })
                );

                const alt = element('input', 'alt-input');

                alt.placeholder = 'Alt text';
                alt.value = item.alt;

                alt.addEventListener('input', () => {
                    item.alt = alt.value;
                    markDirty();
                });

                tile.append(artwork, controls, alt);

                gallery.append(tile);
            });

            section.append(
                properties,
                gallery,
                button('+ Add media', () => {
                    openMediaPicker(false, item => {
                        block.items.push({
                            media: item.id,
                            alt: item.name
                        });

                        markDirty();
                        renderCanvas();
                    });
                }, 'add-media-button')
            );
        }

        canvas.append(section);
    });
}

function renderMediaPicker() {
    const results = $('#media-results');

    results.replaceChildren();

    const term = $('#media-search')
        .value.toLowerCase().trim();

    const filter = $('#media-filter').value;

    for (const item of media.values()) {
        if (coverOnly && item.type !== 'image') {
            continue;
        }

        if (!item.name.toLowerCase().includes(term)) {
            continue;
        }

        if (
            filter !== 'all' &&
            item.status !== filter
        ) {
            continue;
        }

        const card = element('button', 'picker-card');

        card.type = 'button';

        card.append(
            mediaElement(item.id),
            element('strong', '', item.name),
            element('small', '', item.status)
        );

        card.addEventListener('click', () => {
            mediaCallback?.(item);

            $('#media-dialog').close();
        });

        results.append(card);
    }
}

function openMediaPicker(imagesOnly, callback) {
    coverOnly = imagesOnly;
    mediaCallback = callback;

    $('#media-search').value = '';

    renderMediaPicker();

    $('#media-dialog').showModal();
}

async function saveProject() {
    if (!current || busy || current.archived) return false;

    busy = true;
    $('#save-project').disabled = true;

    try {
        current = await api('save', {
            id: current.id,
            version: current.version,
            document: current.document
        });

        dirty = false;

        $('#save-status').textContent = 'Draft saved';

        await loadProjects();

        notify('Private draft saved.');

        return true;

    } catch (error) {
        notify(error.message, true);

        return false;

    } finally {
        busy = false;
        $('#save-project').disabled = current.archived;
    }
}

$('#new-project').addEventListener('click', createProject);
$('#welcome-create').addEventListener('click', createProject);

$('#save-project').addEventListener('click', saveProject);

$('#preview-project').addEventListener('click', async () => {
    if (!current) return;

    const preview = window.open('about:blank', '_blank');

    if (!preview) {
        notify('Allow popups to open the preview.', true);
        return;
    }

    if (dirty && !await saveProject()) {
        preview.close();
        return;
    }

    preview.opener = null;

    preview.location.href =
        'preview.php?id=' + encodeURIComponent(current.id);
});

for (const [selector, key] of [
    ['#project-title', 'title'],
    ['#project-subtitle', 'subtitle'],
    ['#project-description', 'description'],
    ['#project-section', 'section']
]) {
    $(selector).addEventListener('input', event => {
        documentData()[key] = event.target.value;

        if (key === 'title') {
            $('#editor-title').textContent =
                event.target.value || 'Untitled project';
        }

        markDirty();
    });
}

$('#cover-preview').addEventListener('click', () => {
    openMediaPicker(true, item => {
        documentData().cover = item.id;

        markDirty();
        renderCover();
    });
});

document.querySelectorAll('[data-device]')
    .forEach(node => {
        node.addEventListener('click', () => {
            device = node.dataset.device;

            document.querySelectorAll('[data-device]')
                .forEach(button => {
                    button.classList.toggle(
                        'active',
                        button.dataset.device === device
                    );
                });

            renderCanvas();
        });
    });

document.querySelectorAll('[data-add]')
    .forEach(node => {
        node.addEventListener('click', () => {
            addBlock(node.dataset.add);
        });
    });

$('#copy-layout').addEventListener('click', () => {
    if (!confirm(
        'Replace the mobile layout with the desktop layout?'
    )) return;

    documentData().layouts.mobile = structuredClone(
        documentData().layouts.desktop
    );

    for (const block of documentData().layouts.mobile) {
        if (block.type === 'gallery') {
            block.columns = Math.min(block.columns, 2);
            block.spacing = Math.min(block.spacing, 16);
        }

        if (block.type === 'heading') {
            block.fontSize = Math.min(block.fontSize, 32);
        }
    }

    markDirty();

    document.querySelector('[data-device="mobile"]').click();
});

$('#duplicate-project').addEventListener('click', async () => {
    if (!current || busy) return;

    if (dirty && !await saveProject()) return;

    try {
        const result = await api('duplicate', {
            id: current.id
        });

        await openProject(result.id);

    } catch (error) {
        notify(error.message, true);
    }
});

$('#archive-project').addEventListener('click', async () => {
    if (!current || !canLeave()) return;

    if (!confirm('Archive this private project?')) return;

    try {
        await api('archive', {
            id: current.id,
            version: current.version
        });

        current = null;
        dirty = false;

        $('#editor').hidden = true;
        $('#welcome').hidden = false;

        $('#save-project').disabled = true;
        $('#preview-project').disabled = true;

        await loadProjects();

    } catch (error) {
        notify(error.message, true);
    }
});

$('#media-search').addEventListener(
    'input',
    renderMediaPicker
);

$('#media-filter').addEventListener(
    'change',
    renderMediaPicker
);

$('#close-media').addEventListener('click', () => {
    $('#media-dialog').close();
});

$('#refresh-media').addEventListener('click', async () => {
    try {
        await loadMedia();
        renderMediaPicker();
    } catch (error) {
        notify(error.message, true);
    }
});

window.addEventListener('beforeunload', event => {
    if (!dirty) return;

    event.preventDefault();
    event.returnValue = '';
});

Promise.all([
    loadMedia(),
    loadProjects()
]).catch(error => notify(error.message, true));
