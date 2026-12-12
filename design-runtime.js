// The editor, private preview and static site all replay the same declarative edits.
globalThis.PortfolioDesign = (() => {
  const selector = 'main, main *, body > header, body > header *';
  const properties = [
    'fontFamily',
    'fontSize',
    'fontWeight',
    'fontStyle',
    'lineHeight',
    'letterSpacing',
    'textDecoration',
    'whiteSpace',
    'overflowWrap',
    'textTransform',
    'color',
    'backgroundColor',
    'padding',
    'margin',
    'gap',
    'width',
    'maxWidth',
    'height',
    'borderRadius',
    'textAlign',
    'objectFit',
    'objectPosition',
    'display',
    'position',
    'top',
    'right',
    'bottom',
    'left',
    'opacity',
    'transform',
    'transformOrigin',
    'zIndex',
    'border',
    'boxShadow',
    'overflow',
    'alignItems',
    'justifyContent',
    'flexDirection',
    'flexWrap',
    'flex',
    'alignSelf',
    'gridTemplateColumns',
    'backgroundImage',
    'backgroundSize',
    'backgroundPosition',
    'minWidth',
    'minHeight',
    'maxHeight',
    'aspectRatio',
    'visibility',
    'boxSizing',
    'containerType',
    'pointerEvents',
  ];
  const types = {
    Section: 'section',
    Frame: 'div',
    Text: 'p',
    Heading: 'h2',
    Image: 'img',
    Video: 'video',
    Button: 'a',
    Rectangle: 'div',
    Divider: 'hr',
    Grid: 'div',
    Stack: 'div',
    SVG: 'svg',
    'Project grid': 'div',
  };
  const tags = new Set([
    ...Object.values(types),
    'h1',
    'h3',
    'h4',
    'h5',
    'h6',
    'article',
    'header',
    'footer',
    'nav',
    'aside',
    'span',
    'strong',
    'em',
    'small',
    'ul',
    'ol',
    'li',
    'br',
    'figure',
    'figcaption',
    'button',
    'picture',
    'rect',
    'path',
    'circle',
    'g',
    'line',
  ]);
  const idPattern = /^[a-z][a-z0-9_-]{0,80}$/i;
  const pathPattern = /^\[data-design-(?:original|id)=[a-z][a-z0-9_-]{0,80}\]$/i;
  const marker = /::(before|after|marker)$/;
  const key = (el) =>
    el.dataset.designId
      ? '[data-design-id=' + el.dataset.designId + ']'
      : '[data-design-original=' + el.dataset.designOriginal + ']';
  const lookup = (doc, path) => (pathPattern.test(path) ? doc.querySelector(path) : null);

  function safeLink(value) {
    if (typeof value !== 'string' || value.length > 2048 || /[\x00-\x1f\\]/.test(value)) return false;
    return /^(?:https?:\/\/[^/\s]|mailto:|tel:|#|\?|\/(?!\/)|(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:pdf|html)(?:$|[#?]))/i.test(
      value,
    );
  }
  function safeMedia(value, privateView = false) {
    return (
      typeof value === 'string' &&
      ((/^\/?(?:assets|videos)\/(?:[\w.-]+\/)*[\w.-]+\.(?:avif|gif|jpe?g|png|webp|mp4|mov|webm)$/i.test(
        value,
      ) &&
        !value.includes('..')) ||
        (privateView && /^\/admin\/media-file\.php\?id=[a-f0-9]{32}$/.test(value)))
    );
  }
  function safeStyle(prop, value, pseudo = false) {
    if (
      !(properties.includes(prop) || (pseudo && prop === 'content')) ||
      typeof value !== 'string' ||
      value.length > 1200
    )
      return false;
    return !/[\\{};@]|\/\*|(?:url|image|image-set|cross-fade|paint|element|expression|attr|src)\s*\(/i.test(
      value,
    );
  }
  function styles(target, values, pseudo = false) {
    for (const [prop, value] of Object.entries(values || {}))
      if (safeStyle(prop, value, pseudo)) target[prop] = value;
  }
  function hash(path) {
    let n = 2166136261;
    for (const c of path) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
    return 'o' + (n >>> 0).toString(16);
  }
  // Start paths at named sections and project IDs so filtering, reordering and
  // switching gallery breakpoints cannot silently retarget edits to another card.
  function identify(doc, legacy = false) {
    for (const el of doc.querySelectorAll(selector)) {
      if (el.dataset.designOriginal || el.dataset.designId || el.closest('[data-canvas-tool]')) continue;
      const parts = [];
      for (let node = el; node && node !== doc.body; node = node.parentElement) {
        if (!legacy && (node.dataset.studioKey || node.dataset.designId)) {
          parts.unshift(node.dataset.studioKey || node.dataset.designId);
          break;
        }
        let i = 1;
        for (let prev = node.previousElementSibling; prev; prev = prev.previousElementSibling)
          if (!prev.dataset.designId) i++;
        parts.unshift(node.tagName.toLowerCase() + ':nth-child(' + i + ')');
      }
      el.dataset.designOriginal = hash('body>' + parts.join('>'));
    }
  }
  function href(value, privateView) {
    if (!safeLink(value)) return null;
    if (privateView && /^(?:\/?index\.html|\/)?(?:\?|#|$)/.test(value) && !value.startsWith('#'))
      return '/admin/preview/' + value.replace(/^\/?(?:index\.html)?/, '');
    return value;
  }
  function setLink(el, value, privateView) {
    const target = href(value, privateView);
    if (el.tagName === 'A') {
      if (target) el.setAttribute('href', target);
      return;
    }
    if (!el.dataset.designId) return;
    if (!target) {
      if (el.dataset.designLink) {
        delete el.dataset.designLink;
        el.removeAttribute('tabindex');
        el.removeAttribute('role');
        el.onclick = null;
        el.onkeydown = null;
      }
      return;
    }
    el.dataset.designLink = target;
    el.tabIndex = 0;
    el.setAttribute('role', 'link');
    el.onclick = (event) => {
      if (event.defaultPrevented) return;
      event.stopPropagation();
      if (target.startsWith('#')) el.ownerDocument.getElementById(target.slice(1))?.scrollIntoView();
      else el.ownerDocument.defaultView.location.assign(target);
    };
    el.onkeydown = (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        el.click();
      }
    };
  }
  function media(el, value, privateView) {
    if (!['IMG', 'VIDEO'].includes(el.tagName) || !safeMedia(value, privateView)) return;
    if (el.tagName === 'VIDEO' && el.closest('.video-player'))
      el.closest('.video-player').dataset.source = value;
    if (el.getAttribute('src') !== value) el.setAttribute('src', value);
  }
  function restoreTree(doc, tree, privateView = false, depth = 0) {
    if (!tree || depth > 48 || !tags.has(tree.tag) || !idPattern.test(tree.id)) return doc.createTextNode('');
    const svg = ['svg', 'path', 'rect', 'circle', 'g', 'line'].includes(tree.tag);
    const el = svg
      ? doc.createElementNS('http://www.w3.org/2000/svg', tree.tag)
      : doc.createElement(tree.tag);
    el.dataset.designId = tree.id;
    el.id = 'layer-' + tree.id;
    if (typeof tree.name === 'string') el.dataset.layer = tree.name.slice(0, 120);
    for (const [k, v] of Object.entries(tree.attrs || {})) {
      if (typeof v !== 'string') continue;
      if (k === 'href' && tree.tag === 'a' && href(v, privateView))
        el.setAttribute('href', href(v, privateView));
      else if (k === 'src') media(el, v, privateView);
      else if (k === 'poster' && tree.tag === 'video' && safeMedia(v, privateView)) el.poster = v;
      else if (k === 'style') {
        const style = doc.createElement('div').style;
        style.cssText = v;
        for (const prop of properties) if (style[prop]) styles(el.style, { [prop]: style[prop] });
      } else if (
        /^(class|alt|title|width|height|viewBox|d|x|y|cx|cy|r|controls|loop|muted|playsinline|aria-label)$/.test(
          k,
        )
      )
        el.setAttribute(k, v);
      else if (['fill', 'stroke'].includes(k) && /^(#[\da-f]+|[a-z]+)$/i.test(v)) el.setAttribute(k, v);
    }
    styles(el.style, tree.style);
    if (tree.tag === 'img') el.loading = 'lazy';
    if (tree.tag === 'video') el.controls = true;
    if (tree.tag === 'a' && tree.newTab) {
      el.target = '_blank';
      el.rel = 'noopener noreferrer';
    }
    if (Array.isArray(tree.children))
      for (const child of tree.children)
        el.append(
          typeof child === 'string'
            ? doc.createTextNode(child)
            : restoreTree(doc, child, privateView, depth + 1),
        );
    return el;
  }
  function createElement(doc, item, projects, privateView = false) {
    if (item.tree) return restoreTree(doc, item.tree, privateView);
    const el =
      item.type === 'SVG'
        ? doc.createElementNS('http://www.w3.org/2000/svg', 'svg')
        : doc.createElement(types[item.type] || 'div');
    el.dataset.designId = item.id;
    if (item.name) el.dataset.layer = item.name;
    switch (item.type) {
      case 'Project grid':
        el.className = 'grid';
        el.dataset.projectGrid = '1';
        for (const p of projects.filter(
          (p) => p.visible !== false && (!item.category || p.groups?.includes(item.category)),
        )) {
          const a = doc.createElement('a'),
            img = doc.createElement('img'),
            title = doc.createElement('h3');
          a.className = 'card';
          a.dataset.studioKey = item.id + '-' + p.id;
          a.href = href('?project=' + encodeURIComponent(p.id), privateView);
          media(img, p.cover.startsWith('/') ? p.cover : 'assets/' + p.cover, privateView);
          img.style.width = '100%';
          img.alt = p.title;
          img.loading = 'lazy';
          title.textContent = p.title;
          a.append(img, title);
          el.append(a);
        }
        break;
      case 'SVG': {
        el.setAttribute('viewBox', '0 0 100 100');
        const rect = doc.createElementNS('http://www.w3.org/2000/svg', 'rect');
        rect.setAttribute('width', '100');
        rect.setAttribute('height', '100');
        rect.setAttribute('fill', 'currentColor');
        el.append(rect);
        el.style.width = '100px';
        break;
      }
      case 'Image':
        el.src = 'assets/c744e.webp';
        el.alt = 'New image';
        el.style.width = '200px';
        break;
      case 'Video':
        el.controls = true;
        el.playsInline = true;
        el.style.width = '100%';
        break;
      case 'Button':
        el.textContent = 'Button';
        el.href = '#contact';
        el.className = 'button';
        break;
      case 'Text':
      case 'Heading':
        el.textContent = item.type === 'Text' ? 'New text' : 'New heading';
        break;
      case 'Rectangle':
        Object.assign(el.style, { width: '160px', height: '100px', backgroundColor: '#d3ccc2' });
        break;
      case 'Grid':
        Object.assign(el.style, {
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 1fr)',
          gap: '24px',
          minHeight: '60px',
        });
        break;
      case 'Stack':
        Object.assign(el.style, { display: 'flex', flexDirection: 'column', gap: '16px', minHeight: '60px' });
        break;
      case 'Section':
      case 'Frame':
        Object.assign(el.style, { padding: '24px', minHeight: '60px' });
        break;
    }
    return el;
  }

  function rules(doc, changes) {
    let sheet = doc.getElementById('design-pseudo-rules');
    if (!sheet) {
      sheet = doc.createElement('style');
      sheet.id = 'design-pseudo-rules';
      doc.head.append(sheet);
    }
    sheet.textContent = '';
    const css = sheet.sheet;
    for (const [path, r] of Object.entries(changes)) {
      const pseudo = marker.test(path);
      if (!pathPattern.test(path.replace(marker, '')) || !r) continue;
      if (pseudo) {
        const i = css.insertRule(path + '{}', css.cssRules.length);
        styles(css.cssRules[i].style, r.style, true);
      }
      for (const [mode, query] of [
        ['tablet', '(min-width:701px) and (max-width:1000px)'],
        ['mobile', '(max-width:700px)'],
      ]) {
        if (!r[mode]) continue;
        const i = css.insertRule('@media ' + query + '{' + path + '{}}', css.cssRules.length);
        const style = css.cssRules[i].cssRules[0].style;
        styles(style, r[mode], pseudo);
        for (const name of Array.from(style))
          style.setProperty(name, style.getPropertyValue(name), 'important');
      }
    }
  }
  function apply(doc, design, page, projects, privateView = false) {
    const data = design[page] || {};
    const changes = { ...design.__shared, ...data };
    identify(doc, !!data.__legacy);
    for (const item of Object.values(data.__elements || {})) {
      if (!item || !idPattern.test(item.id) || lookup(doc, '[data-design-id=' + item.id + ']')) continue;
      const parent = lookup(doc, item.parent);
      if (parent) parent.append(createElement(doc, item, projects, privateView));
    }
    if (data.__elements) identify(doc, !!data.__legacy);
    for (const [path, m] of Object.entries(data.__moves || {})) {
      const el = lookup(doc, path),
        parent = lookup(doc, m?.parent),
        before = lookup(doc, m?.before);
      if (!el || !parent || el === doc.querySelector('main') || el.contains(parent) || el === before)
        continue;
      const sibling = before?.parentElement === parent ? before : null;
      if (el.parentElement !== parent || el.nextElementSibling !== sibling) parent.insertBefore(el, sibling);
    }
    rules(doc, changes);
    for (const [path, r] of Object.entries(changes)) {
      const el = lookup(doc, path);
      if (!el || !r) continue;
      if (r.deleted) {
        el.style.setProperty('display', 'none', 'important');
        el.dataset.designDeleted = '1';
        continue;
      }
      if (typeof r.text === 'string' && !el.children.length && el.textContent !== r.text)
        el.textContent = r.text;
      if (typeof r.name === 'string') el.dataset.layer = r.name;
      if (typeof r.alt === 'string' && el.tagName === 'IMG') el.alt = r.alt;
      if (r.href) setLink(el, r.href, privateView);
      if (el.tagName === 'A') {
        if (typeof r.newTab === 'boolean') {
          el.target = r.newTab ? '_blank' : '_self';
          el.rel = 'noopener noreferrer';
        }
      }
      styles(el.style, r.style);
      if (r.src) media(el, r.src, privateView);
    }
  }
  return {
    selector,
    key,
    lookup,
    properties,
    types,
    identify,
    createElement,
    restoreTree,
    apply,
    rules,
    safeStyle,
    safeLink,
    safeMedia,
    href,
    setLink,
    media,
  };
})();
