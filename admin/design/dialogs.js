'use strict';
for (const close of document.querySelectorAll('[data-close]'))
  close.onclick = () => close.closest('dialog').close();
function pickMedia(type, choose) {
  const dialog = document.createElement('dialog');
  dialog.className = 'media-picker';
  const search = document.createElement('input');
  search.placeholder = 'Search media';
  const file = document.createElement('input');
  file.type = 'file';
  file.accept =
    type === 'image'
      ? 'image/png,image/jpeg,image/webp,image/gif,image/avif'
      : 'video/mp4,video/webm,video/quicktime';
  const grid = document.createElement('div');
  grid.className = 'media-picker-grid';
  dialog.append(search);
  button('Close', () => dialog.close(), dialog);
  const label = document.createElement('label');
  label.textContent = 'Upload to private library ';
  label.append(file);
  dialog.append(label);
  const feedback = note(
    'Files used by the site become public when published. New files must be ≤20 MiB.',
    dialog,
  );
  dialog.append(grid);
  function render() {
    grid.replaceChildren();
    for (const m of media.filter(
      (m) => m.type === type && m.name.toLowerCase().includes(search.value.toLowerCase()),
    )) {
      const b = button(
        '',
        () => {
          choose(m);
          dialog.close();
        },
        grid,
      );
      if (type === 'image') {
        const img = document.createElement('img');
        img.src = m.url;
        img.loading = 'lazy';
        img.alt = '';
        b.append(img);
      }
      const name = document.createElement('span');
      name.textContent = m.name;
      b.append(name);
      if (m.status === 'private') {
        b.append('Private');
        if (m.size > 20 * 1024 * 1024) {
          b.disabled = true;
          b.append(' · Exceeds 20 MiB');
        }
      }
    }
  }
  file.onchange = async () => {
    const selectedFile = file.files[0];
    if (!selectedFile) return;
    try {
      if (selectedFile.size > 20 * 1024 * 1024) throw Error('Choose a file up to 20 MiB.');
      file.disabled = true;
      feedback.textContent = 'Uploading…';
      const body = new FormData();
      body.set('csrf', csrfToken);
      body.set('file', selectedFile);
      const response = await fetch('/admin/media-upload.php', { method: 'POST', body });
      const result = await response.json();
      if (!result.success) throw Error(result.error || 'Upload failed.');
      const m = { ...result, type, status: 'private', url: '/admin/media-file.php?id=' + result.id };
      media.unshift(m);
      feedback.textContent = 'Uploaded. Select the file to use it.';
      search.value = '';
      render();
    } catch (e) {
      feedback.textContent = e.message;
    } finally {
      file.disabled = false;
    }
  };
  search.oninput = render;
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  render();
  dialog.showModal();
}

const projectDialog = $('#project-dialog'),
  projectForm = $('#project-form');
function slugify(name) {
  const value = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 70);
  return /^[a-z]/.test(value) ? value : 'project-' + (value || projects.length + 1);
}
function editProject(project = null, imported = null) {
  const fields = projectForm.elements;
  projectForm.reset();
  projectDialog.querySelector('h2').textContent = project ? 'Project details' : 'New project';
  projectDialog.querySelector('[role=alert]').textContent = '';
  fields.title.value = project?.title || imported?.name || '';
  fields.slug.value = project?.id || '';
  fields.slug.disabled = !!project;
  fields.slug.placeholder = fields.title.value ? slugify(fields.title.value) : 'my-project';
  fields.title.oninput = () => (fields.slug.placeholder = slugify(fields.title.value));
  fields.subtitle.value = project?.type || '';
  fields.description.value = project?.description || '';
  fields.section.value = project?.section || 'selected';
  fields.visible.checked = project?.visible ?? true;
  for (const check of fields.groups) check.checked = project?.groups.includes(check.value) || false;
  let cover = project?.cover || imported?.cover || 'c744e.webp';
  const renderCover = () => ($('#project-cover').src = cover.startsWith('/') ? cover : '/assets/' + cover);
  renderCover();
  $('#choose-cover').onclick = () =>
    pickMedia('image', (m) => {
      cover = m.url.replace(/^\/assets\//, '');
      renderCover();
    });
  $('#remove-project').hidden = !project?.studioProject;
  $('#remove-project').onclick = () => {
    if (
      !project?.studioProject ||
      !confirm('Remove this project from the site draft? You can undo this before publishing.')
    )
      return;
    projects = projects.filter((p) => p.id !== project.id);
    delete design[project.id];
    projectDialog.close();
    mark();
    openPage('');
  };
  projectForm.onsubmit = (e) => {
    e.preventDefault();
    const title = fields.title.value.trim(),
      id = fields.slug.value || slugify(title);
    if (
      !title ||
      (!project && (['home', 'prototype', 'constructor'].includes(id) || projects.some((p) => p.id === id)))
    ) {
      projectDialog.querySelector('[role=alert]').textContent = 'Enter a title and a unique project slug.';
      return;
    }
    const next = {
      ...(project || { studioProject: true }),
      id,
      title,
      type: fields.subtitle.value.trim(),
      description: fields.description.value.trim(),
      section: fields.section.value,
      groups: new FormData(projectForm).getAll('groups'),
      visible: fields.visible.checked,
      cover,
    };
    if (project?.cover !== cover) delete next.crop;
    if (project) Object.assign(project, next);
    else projects.push(next);
    projectDialog.close();
    if (imported) {
      // Use the ordinary gallery as the insertion point. The whole operation
      // becomes a single undo step after the new page has rendered.
      frame.addEventListener('load', () => insertFrame(imported.tree, 'append'), { once: true });
    } else mark();
    openPage(id);
  };
  projectDialog.showModal();
}
$('#new-project').onclick = () => editProject();
$('#page-settings').onclick = () => editProject(projects.find((p) => p.id === page));

const importer = $('#import-dialog'),
  source = $('#figma-source'),
  options = $('#import-options'),
  framePicker = $('#figma-frame'),
  insert = $('#insert'),
  feedback = $('#import-status'),
  placement = $('#placement'),
  skip = $('#skip-artwork input');
let candidates = [],
  remote = null,
  conversion = null,
  generation = 0;
function resetImport() {
  generation++;
  conversion = null;
  remote = null;
  candidates = [];
  options.hidden = true;
  insert.disabled = true;
  feedback.textContent = '';
}
function openImport() {
  resetImport();
  source.reset();
  skip.checked = false;
  placement.value = 'append';
  placement.querySelector('[value=inside]').disabled = !selected?.matches(container);
  importer.showModal();
}
$('#import-figma').onclick = openImport;
source.oninput = resetImport;
importer.onclose = resetImport;
function addOption(n, i) {
  framePicker.add(
    new Option(
      String(n.name || 'Untitled') + ' · ' + Math.round(n.absoluteBoundingBox?.width || 0) + ' px',
      String(i),
    ),
  );
}
async function inspectFrame() {
  const ticket = ++generation;
  insert.disabled = true;
  conversion = null;
  feedback.textContent = 'Reading layers…';
  const summary = $('#import-summary');
  summary.replaceChildren();
  try {
    let node = candidates[Number(framePicker.value)];
    if (remote && !remote.node) {
      const result = await request('figma.php', { file: remote.file, node: node.id });
      if (ticket !== generation) return;
      node = result.document;
    }
    conversion = FigmaImport.convert(node);
    const { count, texts, assets, warnings } = conversion;
    note(count + ' layers · ' + texts + ' text · ' + assets.length + ' artwork', summary);
    for (const message of warnings) note(message, summary);
    if (assets.length) {
      if (!remote)
        note('JSON has no image bytes. Replace the marked placeholders in the media picker.', summary);
      else note('Artwork will be copied to the private library when added.', summary);
    }
    $('#skip-artwork').hidden = !remote || !assets.length;
    skip.checked = !remote || assets.length > 30;
    if (remote && assets.length > 30)
      note('Choose a smaller frame to download up to 30 images at once.', summary);
    feedback.textContent = '';
    insert.disabled = false;
  } catch (e) {
    feedback.textContent = e.message;
  }
}
framePicker.onchange = inspectFrame;
source.onsubmit = async (e) => {
  e.preventDefault();
  resetImport();
  const ticket = generation;
  feedback.textContent = 'Inspecting design…';
  try {
    const file = source.elements.json.files[0];
    let data;
    if (file) {
      if (file.size > 8 * 1024 * 1024) throw Error('Select JSON up to 8 MiB.');
      data = JSON.parse(await file.text());
    } else {
      remote = FigmaImport.parseLink(source.elements.link.value);
      data = await request('figma.php', remote);
    }
    if (ticket !== generation) return;
    candidates = FigmaImport.frames(data);
    framePicker.replaceChildren();
    candidates.forEach(addOption);
    options.hidden = false;
    await inspectFrame();
  } catch (e) {
    if (ticket === generation)
      feedback.textContent = e instanceof SyntaxError ? 'Choose a valid Figma REST JSON file.' : e.message;
  }
};
function insertFrame(tree, mode) {
  const main = doc.querySelector('main');
  const parent =
    mode === 'inside' ? selected : mode === 'append' && page ? doc.querySelector('.gallery') : main;
  if (!parent?.isConnected || !parent.matches(container)) throw Error('Select a container and retry.');
  if (mode === 'replace') {
    for (const el of [...main.children]) if (!el.matches('footer,dialog')) record(el).deleted = true;
  }
  const item = { id: tree.id, type: 'Frame', tree, parent: key(parent) };
  (changes().__elements ??= {})[item.id] = item;
  const footer = parent === main && main.querySelector(':scope > footer');
  const path = '[data-design-id=' + item.id + ']';
  if (footer) (changes().__moves ??= {})[path] = { parent: key(main), before: key(footer) };
  mark();
  build();
  const el = runtime.lookup(doc, path);
  if (el) {
    select(el);
    el.scrollIntoView({ block: 'center' });
  }
}
insert.onclick = async () => {
  if (!conversion || !doc) return;
  const ticket = generation,
    mode = placement.value;
  if (
    mode === 'replace' &&
    !confirm('Hide the existing body on this page and insert the frame? Navigation and footer will stay.')
  )
    return;
  insert.disabled = true;
  try {
    const { tree, assets } = conversion;
    let images = {};
    if (assets.length && remote && !skip.checked) {
      feedback.textContent = 'Saving artwork to the private library…';
      const data = await request('figma.php', {
        file: remote.file,
        assets: assets.map(({ kind, node }) => ({ kind, node })),
      });
      if (ticket !== generation) return;
      images = data.images;
      if (assets.some((a) => !images[a.node]))
        throw Error('Some artwork is unavailable. Retry or select placeholders.');
      for (const m of Object.values(images)) if (!media.some((x) => x.url === m.url)) media.unshift(m);
    }
    for (const art of assets) {
      const m = Object.hasOwn(images, art.node) ? images[art.node] : null;
      if (m) art.tree.attrs.src = m.url;
      else {
        art.tree.style.backgroundColor = '#e1e4eb';
        art.tree.attrs.alt = 'Replace artwork · ' + art.tree.name;
        art.tree.name = art.tree.attrs.alt;
      }
    }
    if (mode === 'new') {
      importer.close();
      editProject(null, { tree, name: tree.name, cover: Object.values(images)[0]?.url });
    } else {
      insertFrame(tree, mode);
      importer.close();
    }
  } catch (e) {
    if (ticket === generation) {
      feedback.textContent = e.message;
      insert.disabled = false;
    }
  }
};

async function loadDraft() {
  $('.workspace').inert = true;
  try {
    const r = await request('api.php');
    design = normalize(r.design);
    version = r.version;
    media = r.media;
    projects = r.projects;
    homepage = r.homepage;
    baseline = snapshot();
    ready = true;
    syncHistory();
    frame.addEventListener(
      'load',
      () => {
        $('.workspace').inert = false;
        if (!doc?.querySelector('#main')) return;
        status.textContent = 'Private draft';
        if (params.has('import')) openImport();
        else if (params.has('new')) editProject();
      },
      { once: true },
    );
    openPage(page);
  } catch (e) {
    status.textContent = e.message;
  }
}
loadDraft();
