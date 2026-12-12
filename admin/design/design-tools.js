'use strict';

// The miniature uses the full source, even when the canvas only shows a crop.
function imageTools(el, box, image, picker) {
  const ratios = document.createElement('div');
  ratios.className = 'tool-row ratios';
  for (const [w, h] of [
    [1, 1],
    [4, 5],
    [3, 2],
    [16, 9],
    [9, 16],
  ]) {
    const b = button(
      w + ':' + h,
      () => {
        imageFit(el, picker.value || 'contain');
        applyLayout(box, { height: 'auto', aspectRatio: w + ' / ' + h });
        mark();
        select(el);
      },
      ratios,
    );
    b.title = 'Set frame ratio to ' + b.textContent;
  }
  inspector.append(ratios);

  const source =
    image.tagName === 'IMG'
      ? image.getAttribute('src')
      : image.getAttribute('poster') || box.querySelector('.vp-poster')?.getAttribute('src');
  if (!runtime.safeMedia(source, true)) return;

  const panel = document.createElement('details');
  panel.className = 'focus-tool';
  panel.innerHTML = '<summary>Crop focal point</summary>';
  panel.open = picker.value === 'cover';
  const pad = document.createElement('div');
  pad.className = 'focus-pad';
  const full = document.createElement('img');
  full.src = new URL(source, doc.baseURI).href;
  full.alt = 'Full source. Click or drag to choose the crop focus.';
  full.draggable = false;
  const dot = document.createElement('span');
  pad.append(full, dot);
  const position = frame.contentWindow.getComputedStyle(image).objectPosition.split(' ');
  const axes = document.createElement('div');
  axes.className = 'focus-axes';
  const inputs = ['X', 'Y'].map((axis, i) => {
    const label = document.createElement('label');
    label.textContent = axis + ' %';
    const input = document.createElement('input');
    input.type = 'number';
    input.min = 0;
    input.max = 100;
    input.value = position[i]?.endsWith('%') ? Math.round(parseFloat(position[i])) : 50;
    input.onchange = () => {
      input.value = clamp(input.valueAsNumber);
      applyFocus();
      mark();
    };
    label.append(input);
    axes.append(label);
    return input;
  });
  function clamp(n) {
    return Number.isFinite(n) ? Math.round(Math.max(0, Math.min(100, n))) : 50;
  }
  function place() {
    dot.style.left = inputs[0].value + '%';
    dot.style.top = inputs[1].value + '%';
    return dot.style.left + ' ' + dot.style.top;
  }
  function applyFocus() {
    const objectPosition = place();
    imageFit(el, 'cover');
    for (const target of frameMedia(box)) applyLayout(target, { objectPosition });
    inspector.querySelector('[aria-label="Image sizing"]').value = 'cover';
    for (const [prop, value] of Object.entries({ objectPosition, objectFit: 'cover' })) {
      const field = inspector.querySelector('[data-property="' + prop + '"]');
      if (field) field.value = value;
    }
  }
  function move(event) {
    const r = pad.getBoundingClientRect();
    inputs[0].value = clamp((100 * (event.clientX - r.left)) / r.width);
    inputs[1].value = clamp((100 * (event.clientY - r.top)) / r.height);
    applyFocus();
  }
  pad.onpointerdown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    move(e);
  };
  pad.onpointermove = (e) => {
    if (pad.hasPointerCapture(e.pointerId)) move(e);
  };
  pad.onlostpointercapture = () => mark();
  button(
    'Center',
    () => {
      inputs.forEach((input) => (input.value = 50));
      applyFocus();
      mark();
    },
    axes,
  );
  place();
  panel.append(pad, axes);
  note('Drag to focus. This uses Fill and crop.', panel);
  inspector.append(panel);
}

// Copy visual properties only. A pasted style never changes content, frame
// geometry, links, or the crop of an image.
const styleGroups = {
  Type: [
    'fontFamily',
    'fontSize',
    'fontWeight',
    'fontStyle',
    'lineHeight',
    'letterSpacing',
    'textAlign',
    'textTransform',
    'textDecoration',
    'color',
  ],
  Surface: ['backgroundColor', 'backgroundImage', 'border', 'borderRadius', 'boxShadow', 'opacity'],
};
let copiedStyle = null;
let stylePart = 'Both';
let libraryOpen = false;
function captureStyle(el) {
  const style = {};
  for (const [part, props] of Object.entries(styleGroups)) {
    if (stylePart !== 'Both' && stylePart !== part) continue;
    const target = part === 'Surface' ? imageFrame(el) : el;
    const rendered = frame.contentWindow.getComputedStyle(target);
    const authored = records(target)[key(target)];
    for (const prop of props) {
      const value =
        authored?.[scope]?.[prop] || authored?.style?.[prop] || target.style[prop] || rendered[prop];
      if (value && runtime.safeStyle(prop, value)) style[prop] = value;
    }
  }
  return style;
}
function pasteStyle(style) {
  if (!style || !selected || preview) return;
  for (const el of canvasSelection()) {
    for (const [part, props] of Object.entries(styleGroups)) {
      const target = part === 'Surface' ? imageFrame(el) : el;
      const edits = {};
      for (const prop of props) if (runtime.safeStyle(prop, style[prop])) edits[prop] = style[prop];
      if (Object.keys(edits).length) applyLayout(target, edits);
    }
  }
  mark();
  window.dispatchEvent(new Event('design-inspector-refresh'));
}
function copyStyle() {
  if (!selected || preview) return;
  copiedStyle = captureStyle(selected);
  const paste = $('#paste-style');
  if (paste) paste.disabled = false;
  const copy = $('#copy-style');
  if (copy) {
    copy.textContent = 'Copied ✓';
    setTimeout(() => (copy.textContent = 'Copy style'), 1200);
  }
}
function styleTools(el) {
  const toolbar = document.createElement('div');
  toolbar.className = 'tool-row style-actions';
  const which = document.createElement('select');
  which.setAttribute('aria-label', 'Properties to copy or save');
  for (const part of ['Both', ...Object.keys(styleGroups)]) which.add(new Option(part, part));
  which.value = stylePart;
  which.onchange = () => (stylePart = which.value);
  toolbar.append(which);
  const copy = button('Copy style', copyStyle, toolbar);
  copy.id = 'copy-style';
  copy.title = 'Copy typography, surface, or both (⌘/Ctrl + Alt + C)';
  const paste = button('Paste style', () => pasteStyle(copiedStyle), toolbar);
  paste.id = 'paste-style';
  paste.disabled = !copiedStyle;
  paste.title = 'Apply to selection (⌘/Ctrl + Alt + V)';
  const panel = document.createElement('details');
  panel.className = 'style-library';
  panel.innerHTML = '<summary>Saved styles</summary>';
  panel.open = libraryOpen;
  panel.ontoggle = () => {
    if (panel.isConnected) libraryOpen = panel.open;
  };
  const form = document.createElement('form');
  form.className = 'tool-row';
  const name = document.createElement('input');
  name.required = true;
  name.maxLength = 60;
  name.placeholder = 'Style name';
  name.setAttribute('aria-label', 'Style name');
  const save = document.createElement('button');
  save.textContent = 'Save style';
  form.append(name, save);
  const rows = document.createElement('div');
  function render() {
    rows.replaceChildren();
    const library = Object.entries(design.__styles || {});
    save.disabled = library.length >= 100;
    for (const [id, preset] of library) {
      const row = document.createElement('div');
      row.className = 'tool-row preset';
      const apply = button(preset.name, () => pasteStyle(preset.style), row);
      apply.title = 'Apply ' + preset.name + ' to selection';
      const chip = document.createElement('span');
      chip.style.backgroundColor = preset.style.backgroundColor || 'white';
      chip.style.color = preset.style.color || 'currentColor';
      chip.textContent = 'Aa';
      apply.prepend(chip);
      button(
        '×',
        () => {
          delete design.__styles[id];
          mark();
          render();
        },
        row,
      ).setAttribute('aria-label', 'Remove style ' + preset.name);
      rows.append(row);
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    if (!name.value.trim() || save.disabled) return;
    (design.__styles ??= {})[uid()] = { name: name.value.trim(), style: captureStyle(el) };
    name.value = '';
    mark();
    render();
  };
  render();
  panel.append(form, rows);
  note('Choose Type, Surface or Both above. Saved styles are private to the draft.', panel);
  inspector.append(toolbar, panel);
}

// Starter sections are ordinary editable layer trees with responsive CSS.
function starter(kind) {
  function layer(tag, name, style, children = [], attrs = {}) {
    return { tag, id: uid(), name, style, children, attrs };
  }
  const space = 'clamp(20px, 4vw, 64px)';
  const wrap = { display: 'grid', gap: 'clamp(16px, 2vw, 32px)', padding: space, width: '100%' };
  const columns = 'repeat(auto-fit, minmax(min(100%, 290px), 1fr))';
  const headline = (text) =>
    layer(
      'h2',
      'Headline',
      { fontSize: 'clamp(26px, 4vw, 64px)', lineHeight: '1.1', overflowWrap: 'anywhere' },
      [text],
    );
  const art = (file, alt) =>
    layer('img', alt, { width: '100%', height: 'auto', borderRadius: '12px' }, [], {
      src: 'assets/' + file,
      alt,
    });
  const link = layer(
    'a',
    'Contact button',
    {
      justifySelf: 'start',
      padding: '14px 22px',
      borderRadius: '32px',
      color: '#25272b',
      backgroundColor: '#fff',
    },
    ['Get in touch →'],
    { href: '#contact' },
  );
  if (kind === 'feature') {
    const copy = layer('div', 'Project introduction', { display: 'grid', gap: '20px' }, [
      headline('Walk15'),
      layer('p', 'Caption', { fontSize: '18px', lineHeight: '1.5' }, [
        'Brand identity, illustration and motion for a walking app.',
      ]),
      layer('a', 'Project link', { textDecoration: 'underline', justifySelf: 'start' }, ['View project →'], {
        href: '?project=walk15',
      }),
    ]);
    return layer(
      'section',
      'Project feature',
      { ...wrap, gridTemplateColumns: columns, alignItems: 'center', backgroundColor: '#e4ded5' },
      [art('1a021.webp', 'Walk15'), copy],
    );
  }
  if (kind === 'gallery')
    return layer(
      'section',
      'Artwork triptych',
      { ...wrap, gridTemplateColumns: columns, alignItems: 'center' },
      [art('6b50c.webp', 'Heart Warmers'), art('96dc0.webp', 'Flower Town'), art('08125.webp', 'Breadtopia')],
    );
  return layer('section', 'Contact banner', { ...wrap, backgroundColor: '#282643', color: '#fff' }, [
    headline('Let’s work together'),
    link,
  ]);
}
const sectionDialog = $('#section-dialog');
$('#add-section').onclick = () => {
  if (!doc || preview) return;
  const placement = $('#section-placement');
  placement.value = 'append';
  placement.options[1].disabled = !selected?.matches(container);
  sectionDialog.showModal();
};
for (const [kind, label] of [
  ['feature', 'Project feature'],
  ['gallery', 'Artwork triptych'],
  ['banner', 'Contact banner'],
]) {
  const b = button(
    label,
    () => {
      insertFrame(starter(kind), $('#section-placement').value);
      sectionDialog.close();
    },
    $('#section-choices'),
  );
  b.className = 'starter ' + kind;
  const preview = document.createElement('span');
  preview.setAttribute('aria-hidden', 'true');
  preview.innerHTML = '<i></i><i></i><i></i>';
  b.prepend(preview);
}
