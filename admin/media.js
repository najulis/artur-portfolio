'use strict';

const input = document.querySelector('#file-input');
const zone = document.querySelector('#upload-zone');
const queue = document.querySelector('#upload-queue');

const search = document.querySelector('#media-search');
const type = document.querySelector('#media-type');
const status = document.querySelector('#media-status');

const cards = [
    ...document.querySelectorAll('.media-card')
];

const dialog = document.querySelector('#media-dialog');
const dialogContent = document.querySelector('#dialog-content');

const csrf = document.querySelector('#media-csrf').value;

let uploading = false;


const groups = [
    ...document.querySelectorAll('.media-group')
];

function filterMedia() {
    const term = search.value.toLowerCase().trim();

    const filtering =
        term !== '' ||
        type.value !== 'all' ||
        status.value !== 'all';

    let count = 0;

    for (const group of groups) {
        let groupCount = 0;

        const title = group.querySelector(
            '.group-heading strong'
        ).textContent.toLowerCase();

        for (const card of group.querySelectorAll('.media-card')) {
            const matches =
                (
                    card.dataset.name.toLowerCase().includes(term) ||
                    title.includes(term)
                ) &&
                (
                    type.value === 'all' ||
                    card.dataset.type === type.value
                ) &&
                (
                    status.value === 'all' ||
                    card.dataset.status === status.value
                );

            card.hidden = !matches;

            if (matches) groupCount++;
        }

        group.hidden = filtering && groupCount === 0;

        group.querySelector('.group-count').textContent =
            `${groupCount} files`;

        if (filtering && groupCount > 0) {
            group.open = true;
        }

        count += groupCount;
    }

    document.querySelector('#media-count').textContent =
        `${count} media references across pages`;

    document.querySelector('#media-empty').hidden =
        count !== 0;
}

document.querySelector('#expand-groups')
    .addEventListener('click', () => {
        groups.forEach(group => {
            if (!group.hidden) group.open = true;
        });
    });

document.querySelector('#collapse-groups')
    .addEventListener('click', () => {
        groups.forEach(group => {
            group.open = false;
        });
    });

search.addEventListener('input', filterMedia);
type.addEventListener('change', filterMedia);
status.addEventListener('change', filterMedia);

filterMedia();

document.querySelector('#upload-button')
    .addEventListener('click', () => input.click());

document.querySelector('#browse-files')
    .addEventListener('click', () => input.click());

input.addEventListener('change', () => {
    uploadFiles([...input.files]);
    input.value = '';
});

for (const event of ['dragenter', 'dragover']) {
    zone.addEventListener(event, e => {
        e.preventDefault();
        zone.classList.add('dragging');
    });
}

for (const event of ['dragleave', 'drop']) {
    zone.addEventListener(event, e => {
        e.preventDefault();
        zone.classList.remove('dragging');
    });
}

zone.addEventListener('drop', e => {
    uploadFiles([...e.dataTransfer.files]);
});

function uploadFile(file, progress) {
    return new Promise((resolve, reject) => {
        const request = new XMLHttpRequest();
        const form = new FormData();

        form.append('file', file);
        form.append('csrf', csrf);

        request.open('POST', '/admin/media-upload.php');

        request.timeout = 300000;

        request.upload.addEventListener('progress', e => {
            if (e.lengthComputable) {
                progress.value = e.loaded / e.total * 100;
            }
        });

        request.onload = () => {
            try {
                const response = JSON.parse(
                    request.responseText
                );

                if (
                    request.status >= 200 &&
                    request.status < 300 &&
                    response.success
                ) {
                    resolve(response);
                } else {
                    reject(new Error(
                        response.error || 'Upload failed.'
                    ));
                }
            } catch {
                reject(new Error(
                    'Invalid server response. Check your login.'
                ));
            }
        };

        request.onerror = () => reject(
            new Error('Network error.')
        );

        request.ontimeout = () => reject(
            new Error('Upload timed out.')
        );

        request.send(form);
    });
}

async function uploadFiles(files) {
    if (uploading || !files.length) return;

    uploading = true;

    let successes = 0;
    let failures = 0;

    queue.replaceChildren();

    for (const file of files) {
        const row = document.createElement('div');
        row.className = 'upload-row';

        const label = document.createElement('span');
        label.textContent = file.name;

        const progress = document.createElement('progress');
        progress.max = 100;
        progress.value = 0;

        const message = document.createElement('small');
        message.textContent = 'Uploading...';

        row.append(label, progress, message);
        queue.append(row);

        try {
            if (file.size > 100 * 1024 * 1024) {
                throw new Error('File exceeds 100 MiB.');
            }

            await uploadFile(file, progress);

            progress.value = 100;
            message.textContent = 'Stored privately';
            message.className = 'upload-success';

            successes++;

        } catch (error) {
            message.textContent = error.message;
            message.className = 'upload-error';

            failures++;
        }
    }

    uploading = false;

    if (successes > 0) {
        const refresh = document.createElement('button');

        refresh.className = 'secondary';
        refresh.textContent = 'Refresh media library';

        refresh.addEventListener('click', () => {
            location.reload();
        });

        queue.append(refresh);
    }
}

document.querySelectorAll('.media-thumbnail')
    .forEach(button => {
        button.addEventListener('click', () => {
            document.querySelector('#dialog-title')
                .textContent = button.dataset.name;

            dialogContent.replaceChildren();

            const element = document.createElement(
                button.dataset.type === 'video'
                    ? 'video'
                    : 'img'
            );

            element.src = button.dataset.url;

            if (element.tagName === 'VIDEO') {
                element.controls = true;
                element.playsInline = true;
                element.preload = 'metadata';
            } else {
                element.alt = button.dataset.name;
            }

            dialogContent.append(element);

            dialog.showModal();
        });
    });

document.querySelector('#dialog-close')
    .addEventListener('click', () => dialog.close());

dialog.addEventListener('click', e => {
    if (e.target === dialog) dialog.close();
});

dialog.addEventListener('close', () => {
    dialogContent.querySelector('video')?.pause();
    dialogContent.replaceChildren();
});

document.querySelectorAll('.select-cover')
    .forEach(button => {
        button.addEventListener('click', () => {
            if (!window.opener || window.opener.closed) {
                alert('Open the media picker from a project editor.');
                return;
            }

            window.opener.postMessage({
                type: 'portfolio-cover-selected',
                cover: button.dataset.cover
            }, location.origin);

            window.close();
        });
    });
