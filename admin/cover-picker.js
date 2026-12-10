'use strict';

const coverInput = document.querySelector(
    'input[name="cover"]'
);

const pickerButton = document.querySelector(
    '#open-cover-picker'
);

if (coverInput && pickerButton) {
    let pickerWindow = null;

    pickerButton.addEventListener('click', () => {
        pickerWindow = window.open(
            '/admin/media.php?picker=cover',
            'portfolio-media-picker',
            'width=1100,height=800'
        );
    });

    window.addEventListener('message', event => {
        if (
            event.origin !== location.origin ||
            event.source !== pickerWindow ||
            event.data?.type !== 'portfolio-cover-selected'
        ) {
            return;
        }

        const cover = event.data.cover;

        if (typeof cover !== 'string') return;

        coverInput.value = cover;

        const preview = document.querySelector(
            '#selected-cover-preview'
        );

        if (preview) {
            preview.src = '/assets/' + cover
                .split('/')
                .map(encodeURIComponent)
                .join('/');
        }
    });
}
