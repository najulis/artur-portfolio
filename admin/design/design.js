'use strict';
const $ = (s) => document.querySelector(s),
  frame = $('#canvas'),
  layers = $('#layers'),
  inspector = $('#inspector'),
  status = $('#status');
const runtime = PortfolioDesign,
  { properties, types, selector, key } = runtime;
const params = new URLSearchParams(location.search);
const container = 'main,div,section,article,header,footer,aside,nav,figure';
const csrfToken = $('meta[name=csrf-token]').content;
let media = [],
  projects = [],
  homepage = null,
  design = {},
  version = '',
  page = params.get('project') || '',
  selected = null,
  doc = null,
  entries = [],
  preview = false,
  observer = null;
let dirty = false,
  baseline = '',
  saveTimer,
  saving = null,
  ready = false,
  dragKey = '',
  scope = 'style';
const undoStack = [],
  future = [],
  expandedByPage = new Map();

function changes() {
  return (design[page || 'home'] ??= {});
}
function shared(el) {
  return (
    !el.closest('[data-design-id]') && !!el.closest('body > header,footer.contact') && !changes().__legacy
  );
}
function records(el) {
  return shared(el) ? (design.__shared ??= {}) : changes();
}
function record(el) {
  return (records(el)[key(el)] ??= {});
}
function createElement(item) {
  return runtime.createElement(doc, item, projects, true);
}
function restoreTree(tree) {
  return runtime.restoreTree(doc, tree, true);
}
function applyLayout(el, values) {
  Object.assign((record(el)[scope] ??= {}), values);
  if (scope === 'style') Object.assign(el.style, values);
  else updateRules();
}
// The site uses an oversized, offset image inside a clipped frame. Its DOM
// rect can extend well outside the visible artwork. Move/resize the frame.
function imageFrame(el) {
  if (el.matches('img,video')) return el.closest('.cover,.portrait,.fig-media') || el;
  return el;
}
function frameMedia(box) {
  if (box.matches('img,video')) return [box];
  if (box.matches('.cover,.portrait,.fig-media')) return [...box.querySelectorAll('img,video')];
  return [];
}
function imageFit(el, fit) {
  const box = imageFrame(el);
  for (const media of frameMedia(box)) {
    // Clear the original Figma offsets, including the poster on video players.
    const reset =
      box === media
        ? {}
        : {
            position: 'absolute',
            width: '100%',
            height: '100%',
            left: '0px',
            top: '0px',
            right: 'auto',
            bottom: 'auto',
            maxWidth: 'none',
            maxHeight: 'none',
          };
    const edits = records(media)[key(media)];
    const focus = edits?.[scope]?.objectPosition ?? edits?.style?.objectPosition ?? '50% 50%';
    applyLayout(media, { ...reset, objectFit: fit, objectPosition: focus });
  }
}
function resizeFit(box) {
  const [image] = frameMedia(box);
  if (!image) return;
  const item = records(image)[key(image)];
  imageFit(image, item?.[scope]?.objectFit || item?.style?.objectFit || 'fill');
}
function fitOptions(el) {
  const box = imageFrame(el),
    [image] = frameMedia(box);
  if (!image) return;
  const group = records(image)[key(image)];
  const picker = document.createElement('select');
  picker.setAttribute('aria-label', 'Image sizing');
  for (const [id, title] of [
    ['', 'Original layout'],
    ['fill', 'Stretch to edges'],
    ['contain', 'Fit entire image'],
    ['cover', 'Fill and crop'],
  ])
    picker.add(new Option(title, id));
  picker.value = group?.[scope]?.objectFit || group?.style?.objectFit || '';
  picker.onchange = () => {
    if (!picker.value) {
      for (const target of new Set([box, ...frameMedia(box)])) {
        const styles = records(target)[key(target)]?.[scope];
        if (styles)
          for (const prop of [
            'width',
            'height',
            'position',
            'left',
            'top',
            'right',
            'bottom',
            'maxWidth',
            'maxHeight',
            'aspectRatio',
            'objectFit',
            'objectPosition',
            'boxSizing',
            'flex',
          ])
            delete styles[prop];
      }
      mark();
      openPage(page, true);
      return;
    }
    imageFit(el, picker.value);
    mark();
    select(el);
  };
  inspector.append(picker);
  imageTools(el, box, image, picker);
  const natural = button('Use original proportions', () => {
    const w = image.naturalWidth || image.videoWidth,
      h = image.naturalHeight || image.videoHeight;
    if (!w || !h) {
      status.textContent = 'Load the image first';
      return;
    }
    imageFit(el, 'fill');
    applyLayout(box, { height: 'auto', aspectRatio: w + ' / ' + h });
    mark();
    select(el);
  });
  natural.title = 'Set the frame to the source aspect ratio without cropping';
  note('Drag a corner to resize the full image. Hold Shift to keep proportions.');
}

function updateRules() {
  runtime.rules(doc, { ...design.__shared, ...changes() });
}
function canvasContent() {
  return structuredClone({ projects, homepage });
}
function uid() {
  return 'd' + crypto.randomUUID().replaceAll('-', '');
}
function button(label, fn, where = inspector) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.onclick = fn;
  where.append(b);
  return b;
}
function note(message, where = inspector) {
  const p = document.createElement('p');
  p.textContent = message;
  where.append(p);
  return p;
}
async function request(path, data) {
  const response = await fetch(
    path,
    data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
          body: JSON.stringify(data),
        }
      : {},
  );
  if (response.redirected) throw Error('Sign in again in another tab, then retry.');
  const result = await response.json();
  if (!response.ok || result.error) throw Error(result.error || 'Request failed.');
  return result;
}
// PHP decodes empty JSON objects as lists. Rehydrate only dictionary fields.
function normalize(raw) {
  const pages = { ...raw };
  for (const [name, value] of Object.entries(pages)) {
    const records = (pages[name] = { ...value });
    for (const [path, r] of Object.entries(records)) {
      if (path === '__legacy') continue;
      records[path] = { ...r };
      for (const mode of ['style', 'tablet', 'mobile']) if (Array.isArray(r[mode])) records[path][mode] = {};
    }
  }
  return pages;
}
function snapshot() {
  return JSON.stringify({ design, projects });
}
function syncHistory() {
  $('#undo').disabled = !undoStack.length || preview;
  $('#redo').disabled = !future.length || preview;
}
function mark() {
  const next = snapshot();
  if (next === baseline) return;
  if (baseline) undoStack.push(baseline);
  if (undoStack.length > 50) undoStack.shift();
  future.length = 0;
  baseline = next;
  changed();
}
function changed() {
  dirty = true;
  status.textContent = 'Unsaved changes';
  syncHistory();
  clearTimeout(saveTimer);
  if (ready) saveTimer = setTimeout(saveDraft, 5000);
  window.dispatchEvent(new Event('design-changed'));
}
function restoreHistory(direction) {
  if (preview) return;
  const from = direction === 'undo' ? undoStack : future,
    to = direction === 'undo' ? future : undoStack;
  if (!from.length) return;
  to.push(baseline);
  baseline = from.pop();
  ({ design, projects } = JSON.parse(baseline));
  changed();
  openPage(page, true);
}
async function saveDraft() {
  if (!ready) return false;
  if (saving) {
    if (!(await saving)) return false;
    return saveDraft();
  }
  if (!dirty) {
    status.textContent = 'Draft saved';
    return true;
  }
  clearTimeout(saveTimer);
  const saved = baseline;
  status.textContent = 'Saving draft…';
  saving = (async () => {
    try {
      const r = await request('api.php', { ...JSON.parse(saved), version });
      version = r.version;
      dirty = baseline !== saved;
      status.textContent = dirty ? 'Unsaved changes' : 'Draft saved';
      if (dirty) changed();
      return true;
    } catch (e) {
      status.textContent = 'Not saved · ' + e.message;
      return false;
    } finally {
      saving = null;
    }
  })();
  return saving;
}
$('#save').onclick = saveDraft;
$('#review').onclick = async () => {
  if ((await saveDraft()) && !dirty) location.href = '/admin/projects.php?review=1';
};
$('#undo').onclick = () => restoreHistory('undo');
$('#redo').onclick = () => restoreHistory('redo');
window.addEventListener('beforeunload', (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = '';
  }
});
function shortcuts(e) {
  if (e.target.closest?.('input,textarea,select,[contenteditable]') || document.querySelector('dialog[open]'))
    return;
  const k = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (k === 'z' || k === 'y') {
      e.preventDefault();
      restoreHistory(e.shiftKey || k === 'y' ? 'redo' : 'undo');
    }
    if (k === 's') {
      e.preventDefault();
      saveDraft();
    }
    if (k === 'd' && selected && !preview) {
      e.preventDefault();
      duplicateElement(selected);
    }
  } else if ((k === 'delete' || k === 'backspace') && selected && !preview) {
    e.preventDefault();
    removeElement();
  } else if (k === 'escape') {
    if (preview) togglePreview();
    else select(null);
  }
}
document.addEventListener('keydown', shortcuts);

function openPage(id, keepScroll = false) {
  page = projects.some((p) => p.id === id) ? id : '';
  const picker = $('#page');
  picker.replaceChildren(new Option('Homepage', ''));
  for (const p of projects) picker.add(new Option(p.title + (p.visible === false ? ' · Hidden' : ''), p.id));
  picker.value = page;
  $('#page-settings').hidden = !page;
  const url = new URL(location.href);
  url.search = page ? '?project=' + encodeURIComponent(page) : '';
  window.history.replaceState(null, '', url);
  observer?.disconnect();
  const y = keepScroll && doc ? doc.defaultView.scrollY : 0;
  select(null);
  doc = null;
  entries = [];
  layers.replaceChildren();
  frame.style.visibility = 'hidden';
  frame.dataset.scroll = y;
  frame.src = '/admin/preview/?canvas=1' + (page ? '&project=' + encodeURIComponent(page) : '');
}
$('#page').onchange = (e) => openPage(e.target.value);
function togglePreview() {
  preview = !preview;
  document.body.classList.toggle('previewing', preview);
  $('#preview').textContent = preview ? 'Edit' : 'Preview';
  select(null);
  syncHistory();
}
$('#preview').onclick = togglePreview;
function canEdit(el) {
  return (
    !el.children.length && el.matches('h1,h2,h3,h4,h5,h6,p,a,span,strong,em,button,small,li,div:not(:empty)')
  );
}
function canvasClick(e) {
  const link = e.target.closest('a,[data-design-link]');
  if (preview) {
    if (!link) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const raw = link.dataset.designLink || link.getAttribute('href') || '';
    const url = new URL(raw, doc.baseURI);
    if (raw.startsWith('#')) doc.getElementById(raw.slice(1))?.scrollIntoView();
    else if (
      url.origin === location.origin &&
      ['/', '/index.html', '/admin/preview/'].includes(url.pathname)
    ) {
      openPage(url.searchParams.get('project') || '');
      if (url.hash)
        frame.addEventListener('load', () => doc?.getElementById(url.hash.slice(1))?.scrollIntoView(), {
          once: true,
        });
    } else if (['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol))
      window.open(url.href, '_blank', 'noopener');
    return;
  }
  if (e.shiftKey || e.target.closest('[data-canvas-tool],[contenteditable]')) return;
  let el = e.target.closest(selector);
  if (e.altKey && el) el = (selected?.contains(el) ? selected : el).parentElement?.closest(selector) || el;
  e.preventDefault();
  e.stopImmediatePropagation();
  select(el);
}
function inlineEdit(e) {
  const el = e.target.closest(selector);
  if (preview || !el || !canEdit(el) || el.isContentEditable) return;
  e.preventDefault();
  const before = el.textContent;
  el.contentEditable = 'plaintext-only';
  el.focus();
  const range = doc.createRange();
  range.selectNodeContents(el);
  doc.getSelection().removeAllRanges();
  doc.getSelection().addRange(range);
  const done = (ev) => {
    if (ev.key === 'Escape') {
      el.textContent = before;
      el.blur();
    }
    if (ev.key === 'Enter' && !ev.shiftKey) {
      ev.preventDefault();
      el.blur();
    }
  };
  el.addEventListener('keydown', done);
  el.addEventListener(
    'blur',
    () => {
      el.removeEventListener('keydown', done);
      el.removeAttribute('contenteditable');
      const value = el.innerText;
      el.textContent = value;
      if (before !== value) {
        record(el).text = value;
        mark();
        build();
        if (selected === el) select(el);
      }
    },
    { once: true },
  );
}
frame.addEventListener('load', () => {
  observer?.disconnect();
  doc = frame.contentDocument;
  if (!doc?.querySelector('#main')) {
    status.textContent = 'Canvas unavailable. Check your sign-in.';
    return;
  }
  const style = doc.createElement('style');
  style.textContent =
    'html{overflow-anchor:none}.cms-preview-toolbar{display:none!important}body{padding-bottom:0!important}.design-selected:not(img,video,.cover,.portrait,.fig-media){outline:2px solid #3478f6!important;outline-offset:2px}[contenteditable]{cursor:text;user-select:text!important}';
  doc.head.append(style);
  doc.addEventListener('keydown', shortcuts);
  doc.addEventListener('click', canvasClick, true);
  doc.addEventListener('dblclick', inlineEdit, true);
  doc.addEventListener('dragover', (e) => {
    if (dragKey) e.preventDefault();
  });
  doc.addEventListener('drop', (e) => {
    if (!dragKey) return;
    e.preventDefault();
    const target = e.target.closest(selector);
    if (target) moveElement(dragKey, target, e.shiftKey);
    dragKey = '';
  });
  const main = doc.querySelector('main');
  observer = new MutationObserver(() => {
    const next = elements();
    if (next.length !== entries.length || next.some((el, i) => el !== entries[i])) build();
  });
  observer.observe(main, { childList: true, subtree: true });
  build();
  frame.style.visibility = 'visible';
  frame.contentWindow.scrollTo({ top: Number(frame.dataset.scroll), behavior: 'instant' });
});
function elements() {
  return [...doc.querySelectorAll(selector)].filter(
    (el) => !el.closest('script,style,template,noscript,[data-design-deleted],[data-canvas-tool]'),
  );
}
function expansion() {
  if (!expandedByPage.has(page)) expandedByPage.set(page, new Set());
  return expandedByPage.get(page);
}
function filterLayers() {
  const search = $('#layer-search').value.trim().toLowerCase(),
    expanded = expansion();
  for (const b of layers.children) {
    const el = b.layer;
    let hidden = b.dataset.pseudo && !expanded.has(key(el));
    for (let p = el.parentElement; !hidden && p?.matches(selector); p = p.parentElement)
      hidden = !expanded.has(key(p));
    b.hidden = search ? !b.textContent.toLowerCase().includes(search) : !!hidden;
    const arrow = b.querySelector('span');
    if (arrow) arrow.textContent = expanded.has(key(el)) ? '▾ ' : '▸ ';
    b.classList.toggle('active', el === selected && !b.dataset.pseudo);
  }
}
$('#layer-search').oninput = filterLayers;
function build() {
  if (!doc?.querySelector('#main')?.children.length) return;
  runtime.apply(doc, design, page || 'home', projects, true);
  entries = elements();
  if (selected && !entries.includes(selected)) {
    const replacement = runtime.lookup(doc, key(selected));
    select(entries.includes(replacement) ? replacement : null);
  }
  const fragment = document.createDocumentFragment(),
    expanded = expansion();
  for (const el of entries) {
    let depth = 0;
    for (let p = el.parentElement; p?.matches(selector); p = p.parentElement) depth++;
    const label =
      el.dataset.layer ||
      el.alt ||
      el.getAttribute('aria-label') ||
      (el.matches('section,header,footer,article,.grid,.fig-gallery')
        ? el.querySelector('h1,h2')?.textContent || el.getAttribute('class')
        : el.textContent.trim().replace(/\s+/g, ' ')) ||
      el.localName;
    const b = button(
      label.slice(0, 80),
      (event) => {
        if (event.shiftKey) window.dispatchEvent(new CustomEvent('design-toggle-layer', { detail: el }));
        else select(el);
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      },
      fragment,
    );
    b.layer = el;
    b.dataset.key = key(el);
    b.style.paddingLeft = 7 + depth * 10 + 'px';
    b.draggable = !el.matches('main,body>header');
    b.ondragstart = (e) => {
      dragKey = key(el);
      e.dataTransfer.setData('text/plain', dragKey);
    };
    b.ondragend = () => (dragKey = '');
    b.ondragover = (e) => e.preventDefault();
    b.ondrop = (e) => {
      e.preventDefault();
      moveElement(dragKey, el, e.shiftKey);
    };
    let branch = !!el.children.length;
    for (const pseudo of ['::before', '::after', '::marker']) {
      if (pseudo === '::marker' && el.tagName !== 'LI') continue;
      const c = frame.contentWindow.getComputedStyle(el, pseudo);
      if (c.content === 'none' || (c.content === 'normal' && pseudo !== '::marker')) continue;
      const decoration = button(
        pseudo + ' · decoration',
        () => {
          select(el);
          showInspector(pseudo);
        },
        fragment,
      );
      decoration.layer = el;
      decoration.dataset.pseudo = pseudo;
      decoration.style.paddingLeft = 17 + depth * 10 + 'px';
      branch = true;
    }
    if (branch) {
      const toggle = document.createElement('span');
      toggle.onclick = (e) => {
        e.stopPropagation();
        if (expanded.has(key(el))) expanded.delete(key(el));
        else expanded.add(key(el));
        filterLayers();
      };
      b.prepend(toggle);
    }
  }
  layers.replaceChildren(fragment);
  filterLayers();
}
function select(el) {
  selected?.classList.remove('design-selected');
  selected = el;
  inspector.replaceChildren();
  if (el) {
    el.classList.add('design-selected');
    for (let p = el.parentElement; p?.matches(selector); p = p.parentElement) expansion().add(key(p));
    showInspector();
  } else {
    const h = document.createElement('h3');
    h.textContent = 'Edit on the canvas';
    inspector.append(h);
    note('Select a layer to edit. Double-click text to write directly on the page.');
    note('Alt-drag to move. Shift-click to select multiple layers. Drop onto a layer with Shift to nest.');
    note('Use arrow keys to nudge by 1 px, or Shift + arrow for 10 px. Press G to toggle layout guides.');
    note('Navigation and contact edits apply across pages. Use Preview to try links and filters.');
    if (design.__shared && Object.keys(design.__shared).length)
      button('Reset shared edits', () => {
        if (confirm('Restore the original navigation and footer across pages?')) {
          delete design.__shared;
          mark();
          openPage(page, true);
        }
      });
  }
  filterLayers();
  window.dispatchEvent(new Event('design-selection'));
}
function showInspector(pseudo = '') {
  const el = selected;
  if (!el) return;
  inspector.replaceChildren();
  const path = key(el) + pseudo,
    group = records(el);
  const get = () => (group[path] ??= {});
  const h = document.createElement('h3');
  h.textContent = (el.dataset.layer || el.localName) + pseudo + (shared(el) ? ' · All pages' : '');
  inspector.append(h);
  function field(label, value, change, multi = false, where = inspector) {
    const l = document.createElement('label');
    l.textContent = label;
    const input = document.createElement(multi ? 'textarea' : 'input');
    input.value = value ?? '';
    if (multi) input.rows = 4;
    input.oninput = () => input.setCustomValidity('');
    input.onchange = () => {
      try {
        change(input.value);
        mark();
      } catch (e) {
        input.setCustomValidity(e.message);
        input.reportValidity();
      }
    };
    l.append(input);
    where.append(l);
    return input;
  }
  const parent = el.parentElement.closest(selector);
  if (parent) button('↑ Parent', () => select(parent));
  const card = el.closest('.card');
  if (card) {
    const id = new URL(card.href, doc.baseURI).searchParams.get('project');
    const p = projects.find((item) => item.id === id);
    if (p) button('Edit project details', () => editProject(p));
  }
  if (!pseudo) {
    if (canEdit(el))
      field(
        'Text',
        el.textContent,
        (v) => {
          get().text = v;
          el.textContent = v;
          build();
        },
        true,
      );
    if (
      el.tagName === 'A' ||
      (el.dataset.designId &&
        !el.closest('a,button') &&
        !el.querySelector('a,button,video') &&
        el.tagName !== 'VIDEO')
    ) {
      const url = (el.dataset.designLink || el.getAttribute('href') || '').replace(
        /^\/admin\/preview\//,
        'index.html',
      );
      field('Link destination', url, (v) => {
        if ((v || el.tagName === 'A') && !runtime.safeLink(v))
          throw Error('Use https://, mailto:, tel:, #section or a site path.');
        if (v) get().href = v;
        else delete get().href;
        runtime.setLink(el, v, true);
      });
      if (el.tagName === 'A') {
        const toggle = button(el.target === '_blank' ? 'Opens in new tab' : 'Opens in same tab', () => {
          get().newTab = el.target !== '_blank';
          el.target = get().newTab ? '_blank' : '_self';
          toggle.textContent = get().newTab ? 'Opens in new tab' : 'Opens in same tab';
          mark();
        });
      }
    }
    if (el.tagName === 'IMG')
      field('Alternative text', el.alt, (v) => {
        get().alt = v;
        el.alt = v;
        build();
      });
    if (['IMG', 'VIDEO'].includes(el.tagName)) {
      button('Choose image or video', () =>
        pickMedia(el.tagName === 'IMG' ? 'image' : 'video', (m) => {
          get().src = m.url;
          runtime.media(el, m.url, true);
          const previous = scope;
          scope = 'style';
          resizeFit(imageFrame(el));
          scope = previous;
          if (el.alt?.startsWith('Replace artwork · ')) {
            get().alt = el.alt = el.alt.slice('Replace artwork · '.length);
            get().name = el.dataset.layer = el.alt;
          }
          mark();
          build();
          select(el);
        }),
      );
    }
    if (el.dataset.projectGrid) {
      const item = changes().__elements?.[el.dataset.designId];
      if (item) {
        const dropdown = document.createElement('select');
        for (const g of ['', ...new Set(projects.flatMap((p) => p.groups || []))])
          dropdown.add(new Option(g || 'All projects', g));
        dropdown.value = item.category || '';
        dropdown.onchange = () => {
          item.category = dropdown.value;
          el.replaceChildren(...createElement(item).childNodes);
          mark();
          build();
          select(el);
        };
        inspector.append(dropdown);
      }
    }
  }
  const modes = document.createElement('select');
  modes.setAttribute('aria-label', 'Style applies to');
  for (const [id, title] of [
    ['style', 'Style · All screens'],
    ['tablet', 'Tablet only · 701–1000 px'],
    ['mobile', 'Mobile only · Up to 700 px'],
  ])
    modes.add(new Option(title, id));
  modes.value = scope;
  modes.onchange = () => {
    scope = modes.value;
    if (scope !== 'style') $('[data-width="' + (scope === 'mobile' ? 390 : 768) + '"]').click();
    if (pseudo) showInspector(pseudo);
    else select(el);
  };
  inspector.append(modes);
  if (!pseudo) {
    fitOptions(el);
    styleTools(el);
  }
  const computed = frame.contentWindow.getComputedStyle(el, pseudo || null);
  const basic = el.matches('img,video')
    ? ['width', 'height', 'borderRadius', 'objectFit']
    : canEdit(el)
      ? ['fontSize', 'fontFamily', 'fontWeight', 'color', 'textAlign']
      : ['padding', 'gap', 'backgroundColor', 'borderRadius'];
  const advanced = document.createElement('details');
  advanced.innerHTML = '<summary>Advanced styling</summary>';
  for (const prop of pseudo ? [...properties, 'content'] : properties) {
    const targetEl =
      pseudo || ['objectFit', 'objectPosition', 'opacity', 'visibility'].includes(prop) ? el : imageFrame(el);
    const targetKey = targetEl === el ? path : key(targetEl);
    const targetGroup = records(targetEl);
    const rendered = targetEl === el ? computed : frame.contentWindow.getComputedStyle(targetEl);
    const value =
      targetGroup[targetKey]?.[scope]?.[prop] ??
      ((!pseudo && scope === 'style' && targetEl.style[prop]) || rendered[prop]);
    const input = field(
      prop.replace(/[A-Z]/g, (m) => ' ' + m.toLowerCase()),
      value,
      (v) => {
        const check = document.createElement('div').style;
        if (!runtime.safeStyle(prop, v, !!pseudo))
          throw Error('Unsupported style. Choose images from the media library.');
        check[prop] = v;
        if (v && !check[prop]) throw Error('Use a valid CSS value, including units when needed.');
        if (!pseudo && prop === 'objectFit' && v && frameMedia(imageFrame(el)).length) {
          imageFit(el, v);
          return;
        }
        if (!pseudo && ['width', 'height'].includes(prop)) resizeFit(targetEl);
        const target = ((targetGroup[targetKey] ??= {})[scope] ??= {});
        if (v) target[prop] = v;
        else delete target[prop];
        if (scope === 'style' && !pseudo) targetEl.style[prop] = v;
        updateRules();
      },
      false,
      basic.includes(prop) || prop === 'content' ? inspector : advanced,
    );
    input.dataset.property = prop;
    if (prop === 'color' || prop === 'backgroundColor') {
      const swatch = document.createElement('input');
      swatch.type = 'color';
      const rgb = rendered[prop].match(/\d+/g);
      if (rgb)
        swatch.value =
          '#' +
          rgb
            .slice(0, 3)
            .map((v) => Number(v).toString(16).padStart(2, '0'))
            .join('');
      swatch.setAttribute('aria-label', 'Pick ' + prop);
      swatch.onchange = () => {
        input.value = swatch.value;
        input.onchange();
      };
      const row = document.createElement('div');
      row.className = 'color-field';
      input.after(row);
      row.append(input, swatch);
    }
    const suggestions = {
      textAlign: ['left', 'center', 'right', 'justify'],
      objectFit: ['cover', 'contain', 'fill', 'none'],
      fontFamily: ['Inter', 'Unbounded', 'Arial', 'Georgia', 'system-ui'],
      fontWeight: ['300', '400', '500', '600', '700', '800', '900'],
      display: ['block', 'inline', 'flex', 'grid', 'inline-flex', 'none'],
      flexDirection: ['row', 'column', 'row-reverse', 'column-reverse'],
    };
    if (suggestions[prop]) {
      const list = document.createElement('datalist');
      list.id = 'choices-' + prop;
      for (const option of suggestions[prop]) list.append(new Option(option, option));
      input.setAttribute('list', list.id);
      input.after(list);
    }
  }
  inspector.append(advanced);
  if (!pseudo)
    field('Layer name', el.dataset.layer || '', (v) => {
      el.dataset.layer = v;
      get().name = v;
      build();
    });
  button(scope !== 'style' ? 'Reset breakpoint' : pseudo ? 'Reset decoration' : 'Reset element', () => {
    if (scope !== 'style') {
      if (group[path]) delete group[path][scope];
    } else delete group[path];
    mark();
    openPage(page, true);
  });
  if (!pseudo && !el.matches('main,body>header')) button('Duplicate', () => duplicateElement(el));
}
function addElement(type, target = selected) {
  if (!doc || !types[type] || preview) return;
  const parent = target?.closest(container) || doc.querySelector('main');
  const id = uid(),
    item = { id, type, parent: key(parent) };
  (changes().__elements ??= {})[id] = item;
  const el = createElement(item);
  parent.append(el);
  mark();
  build();
  select(el);
  el.scrollIntoView({ block: 'center' });
}
for (const type of Object.keys(types)) $('#add-element').add(new Option(type, type));
$('#add-element').onchange = (e) => {
  addElement(e.target.value);
  e.target.value = '';
};
function removeElement() {
  if (!selected || selected.matches('main') || preview || !confirm('Remove this element from the draft?'))
    return;
  record(selected).deleted = true;
  select(null);
  mark();
  build();
}
$('#remove-element').onclick = removeElement;
$('#reset-page').onclick = () => {
  if (!confirm('Remove design edits to this page? Project details and shared edits will stay.')) return;
  delete design[page || 'home'];
  mark();
  openPage(page);
};
function moveElement(path, target, inside = false) {
  const el = runtime.lookup(doc, path);
  if (preview || !el || !target || el.contains(target) || el.matches('main,body>header')) return;
  const parent = inside || target.matches('main') ? target : target.parentElement;
  if (!parent?.matches(container)) return;
  const before = parent === target ? null : target;
  (changes().__moves ??= {})[path] = { parent: key(parent), before: before ? key(before) : null };
  parent.insertBefore(el, before);
  mark();
  build();
  select(el);
}
function snapshotTree(el) {
  const attrs = {};
  for (const attr of el.attributes) {
    const { name, value } = attr;
    if (name === 'href') attrs.href = value.replace(/^\/admin\/preview\//, 'index.html');
    else if (['src', 'poster'].includes(name)) {
      if (runtime.safeMedia(value, true)) attrs[name] = value;
    } else if (name === 'class') attrs.class = value.replace(/\bdesign-selected\b/g, '');
    else if (
      /^(alt|title|width|height|viewBox|fill|stroke|d|x|y|cx|cy|r|controls|loop|muted|aria-label)$/.test(name)
    )
      attrs[name] = value;
  }
  const style = {};
  for (const prop of properties)
    if (el.style[prop] && runtime.safeStyle(prop, el.style[prop])) style[prop] = el.style[prop];
  const children = [...el.childNodes]
    .filter(
      (n) =>
        n.nodeType === 3 ||
        (n.nodeType === 1 &&
          !n.matches('script,style,iframe,object,embed,dialog,input,source,[data-design-deleted]')),
    )
    .map((n) => (n.nodeType === 3 ? n.textContent : snapshotTree(n)));
  return {
    tag: el.localName,
    id: uid(),
    name: el.dataset.layer,
    attrs,
    style,
    children,
    newTab: el.target === '_blank',
  };
}
function duplicateElement(el) {
  if (!el.parentElement || el.matches('main,body>header')) return;
  const tree = snapshotTree(el),
    item = { id: tree.id, type: 'Frame', parent: key(el.parentElement), tree };
  ((design[page || 'home'] ??= {}).__elements ??= {})[item.id] = item;
  const copy = restoreTree(tree);
  el.after(copy);
  ((design[page || 'home'] ??= {}).__moves ??= {})[key(copy)] = {
    parent: key(el.parentElement),
    before: copy.nextElementSibling ? key(copy.nextElementSibling) : null,
  };
  mark();
  build();
  select(copy);
}
frame.addEventListener('load', () => {
  const d = frame.contentDocument;
  let gesture = null;
  d.addEventListener(
    'pointerdown',
    (e) => {
      if (preview || !e.altKey || e.button !== 0 || e.target.closest?.('[data-canvas-tool]')) return;
      const el = e.target.closest(selector);
      if (!el || el === d.querySelector('main')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      select(el);
      const target = imageFrame(el),
        c = frame.contentWindow.getComputedStyle(target);
      gesture = {
        el: target,
        x: e.clientX,
        y: e.clientY,
        left: parseFloat(c.left) || 0,
        top: parseFloat(c.top) || 0,
        position: c.position === 'static' ? 'relative' : c.position,
      };
      el.setPointerCapture?.(e.pointerId);
    },
    true,
  );
  d.addEventListener(
    'pointermove',
    (e) => {
      if (!gesture) return;
      const g = gesture;
      applyLayout(g.el, {
        position: g.position,
        left: g.left + e.clientX - g.x + 'px',
        top: g.top + e.clientY - g.y + 'px',
      });
      e.preventDefault();
    },
    true,
  );
  function finish() {
    if (!gesture) return;
    const el = gesture.el;
    gesture = null;
    mark();
    select(selected);
  }
  d.addEventListener('pointerup', finish, true);
  d.addEventListener('pointercancel', finish, true);
});
