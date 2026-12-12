const canvasSelection = (() => {
  const stage = $('#stage'),
    viewport = $('#viewport'),
    space = $('#canvas-space');
  let width = 1440,
    zoom = 1,
    fit = true,
    overlay = null,
    gesture = null,
    chosen = new Set(),
    guide = null,
    raf = 0;
  function scale() {
    if (fit) zoom = Math.min(1, Math.max(0.15, (stage.clientWidth - 48) / width));
    const height = Math.max(500, (stage.clientHeight - 48) / zoom);
    viewport.style.width = width + 'px';
    viewport.style.height = height + 'px';
    viewport.style.transform = 'scale(' + zoom + ')';
    space.style.width = width * zoom + 'px';
    space.style.height = height * zoom + 'px';
    $('#zoom-value').textContent = Math.round(zoom * 100) + '%';
  }
  for (const b of document.querySelectorAll('[data-width]'))
    b.addEventListener('click', () => {
      width = Number(b.dataset.width);
      for (const d of document.querySelectorAll('[data-width]'))
        d.setAttribute('aria-pressed', String(d === b));
      scale();
      scope = width === 390 ? 'mobile' : width === 768 ? 'tablet' : 'style';
      // Read inherited CSS after the iframe has adopted the new breakpoint.
      requestAnimationFrame(() => {
        if (selected?.isConnected) refreshSelection();
      });
    });
  $('#zoom-in').onclick = () => {
    fit = false;
    zoom = Math.min(2, zoom + 0.1);
    scale();
  };
  $('#zoom-out').onclick = () => {
    fit = false;
    zoom = Math.max(0.15, zoom - 0.1);
    scale();
  };
  $('#zoom-fit').onclick = () => {
    fit = true;
    scale();
  };
  new ResizeObserver(scale).observe(stage);
  scale();
  let pan = null;
  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 1) return;
    e.preventDefault();
    pan = { x: e.clientX, y: e.clientY, left: stage.scrollLeft, top: stage.scrollTop };
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', (e) => {
    if (pan) {
      stage.scrollLeft = pan.left + pan.x - e.clientX;
      stage.scrollTop = pan.top + pan.y - e.clientY;
    }
  });
  stage.addEventListener('pointerup', () => (pan = null));
  function box(el) {
    return imageFrame(el).getBoundingClientRect();
  }
  // A rotated portrait needs an oriented overlay, not the axis-aligned
  // bounding box. Keep the matrix in iframe coordinates at every zoom.
  function geometry(el) {
    const target = imageFrame(el),
      rect = box(target);
    const c = frame.contentWindow.getComputedStyle(target);
    const matrix = new DOMMatrixReadOnly(c.transform === 'none' ? undefined : c.transform);
    const rotated = frameMedia(target).length && matrix.is2D && !matrix.isIdentity;
    const w = rotated ? parseFloat(c.width) : rect.width,
      h = rotated ? parseFloat(c.height) : rect.height;
    const rotation = rotated
      ? new DOMMatrixReadOnly([matrix.a, matrix.b, matrix.c, matrix.d, 0, 0])
      : new DOMMatrixReadOnly();
    return { w, h, left: rect.left + (rect.width - w) / 2, top: rect.top + (rect.height - h) / 2, rotation };
  }
  function refresh() {
    if (!overlay || !doc) return;
    overlay.replaceChildren();
    for (const b of layers.children) b.classList.toggle('active', chosen.has(b.layer) && !b.dataset.pseudo);
    if (preview) return;
    for (const el of chosen) {
      if (!el.isConnected) continue;
      const r = geometry(el),
        outline = doc.createElement('div');
      Object.assign(outline.style, {
        position: 'fixed',
        pointerEvents: 'none',
        boxShadow: '0 0 0 1px #3478f6',
        left: r.left + 'px',
        top: r.top + 'px',
        width: r.w + 'px',
        height: r.h + 'px',
        transform: r.rotation.toString(),
      });
      overlay.append(outline);
      if (el !== selected) continue;
      const size = doc.createElement('span');
      size.dataset.canvasTool = 'size';
      size.style.cssText =
        'position:absolute;left:50%;bottom:calc(100% + 10px);transform:translateX(-50%);white-space:nowrap;font:500 12px/1.5 system-ui;color:#fff;background:#2468de;padding:1px 6px;border-radius:4px';
      size.textContent = Math.round(r.w) + ' × ' + Math.round(r.h);
      if (r.top < 30) {
        size.style.bottom = 'auto';
        size.style.top = 'calc(100% + 11px)';
      }
      outline.append(size);
      for (const dir of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']) {
        const h = doc.createElement('div');
        h.dataset.canvasTool = 'handle';
        h.dataset.direction = dir;
        h.style.cssText =
          'position:absolute;touch-action:none;width:11px;height:11px;background:white;border:1px solid #3478f6;pointer-events:auto;cursor:' +
          dir +
          '-resize;left:' +
          (dir.includes('w') ? 0 : dir.includes('e') ? 100 : 50) +
          '%;top:' +
          (dir.includes('n') ? 0 : dir.includes('s') ? 100 : 50) +
          '%;transform:translate(-50%,-50%)';
        h.addEventListener('pointerdown', (e) => start(e, el, dir));
        outline.append(h);
      }
    }
    if (guide) {
      const g = doc.createElement('div');
      g.style.cssText =
        'position:fixed;pointer-events:none;background:#f04d88;' +
        (guide.axis === 'x'
          ? 'left:' + guide.value + 'px;top:0;width:1px;height:100%'
          : 'top:' + guide.value + 'px;left:0;height:1px;width:100%');
      overlay.append(g);
    }
  }
  function queue() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(refresh);
  }
  function start(e, el, dir) {
    e.preventDefault();
    e.stopPropagation();
    el = imageFrame(el);
    const r = geometry(el),
      c = frame.contentWindow.getComputedStyle(el);
    doc.documentElement.setPointerCapture?.(e.pointerId);
    gesture = {
      el,
      dir,
      x: e.clientX,
      y: e.clientY,
      w: r.w,
      h: r.h,
      rotation: r.rotation,
      cx: r.left + r.w / 2,
      cy: r.top + r.h / 2,
      parent: el.offsetParent?.getBoundingClientRect(),
      left: parseFloat(c.left) || 0,
      top: parseFloat(c.top) || 0,
      position: c.position === 'static' ? 'relative' : c.position,
    };
  }
  function snap(v, axis, el) {
    if (!$('#snap').checked) return v;
    let best = Math.round(v / 8) * 8,
      dist = 5;
    if (axis === 'x')
      for (const column of doc.querySelectorAll('[data-canvas-tool=columns] > i')) {
        const r = column.getBoundingClientRect();
        for (const edge of [r.left, r.right])
          if (Math.abs(v - edge) < dist) {
            best = edge;
            dist = Math.abs(v - edge);
            guide = { axis, value: edge };
          }
      }
    for (const other of entries) {
      if (other === el || el.contains(other) || other.contains(el)) continue;
      const r = box(other);
      for (const n of axis === 'x'
        ? [r.left, r.right, r.left + r.width / 2]
        : [r.top, r.bottom, r.top + r.height / 2]) {
        if (Math.abs(n - v) < dist) {
          best = n;
          dist = Math.abs(n - v);
          guide = { axis, value: n };
        }
      }
    }
    return best;
  }
  function move(e) {
    if (!gesture) return;
    const g = gesture;
    const { x: dx, y: dy } = g.rotation.inverse().transformPoint({ x: e.clientX - g.x, y: e.clientY - g.y });
    if (!g.moved) {
      if (Math.hypot(dx, dy) < 1) return;
      resizeFit(g.el);
      g.moved = true;
    }
    let w = g.w + (g.dir.includes('e') ? dx : g.dir.includes('w') ? -dx : 0),
      h = g.h + (g.dir.includes('s') ? dy : g.dir.includes('n') ? -dy : 0);
    guide = null;
    const r = box(g.el);
    if (g.rotation.isIdentity && g.dir.includes('w')) w = r.right - snap(r.right - w, 'x', g.el);
    if (g.rotation.isIdentity && g.dir.includes('n')) h = r.bottom - snap(r.bottom - h, 'y', g.el);
    if (g.rotation.isIdentity && g.dir.includes('e')) w = snap(r.left + w, 'x', g.el) - r.left;
    if (g.rotation.isIdentity && g.dir.includes('s')) h = snap(r.top + h, 'y', g.el) - r.top;
    if (e.shiftKey) {
      if (Math.abs(dx) > Math.abs(dy)) h = (w * g.h) / g.w;
      else w = (h * g.w) / g.h;
    }
    w = Math.max(8, w);
    h = Math.max(8, h);
    const delta = g.rotation.transformPoint({
      x: (w - g.w) * (g.dir.includes('w') ? -0.5 : g.dir.includes('e') ? 0.5 : 0),
      y: (h - g.h) * (g.dir.includes('n') ? -0.5 : g.dir.includes('s') ? 0.5 : 0),
    });
    const left = g.left + delta.x - (w - g.w) / 2,
      top = g.top + delta.y - (h - g.h) / 2;
    const fluid = g.position === 'absolute' && frameMedia(g.el).length && g.parent?.width && g.parent?.height;
    const x = (n) => (fluid ? (100 * n) / g.parent.width + '%' : n + 'px');
    const y = (n) => (fluid ? (100 * n) / g.parent.height + '%' : n + 'px');
    const values = {
      boxSizing: 'border-box',
      width: x(w),
      height: y(h),
      maxWidth: 'none',
      position: g.position,
      left: x(left),
      top: y(top),
    };
    if (g.el.matches('.cover,.portrait')) {
      const parent = g.el.parentElement;
      const pc = frame.contentWindow.getComputedStyle(parent);
      const available = parent.clientWidth - parseFloat(pc.paddingLeft) - parseFloat(pc.paddingRight);
      if (available > 0) values.width = (100 * w) / available + '%';
      values.height = 'auto';
      values.aspectRatio = w + ' / ' + h;
    }
    applyLayout(g.el, values);
    if (frameMedia(g.el).length) {
      // A centered grid/flex parent can move the element again during
      // reflow. Compensate so the handle stays directly under the pointer.
      const actual = box(g.el);
      const ox = g.cx + delta.x - actual.left - actual.width / 2;
      const oy = g.cy + delta.y - actual.top - actual.height / 2;
      if (Math.abs(ox) > 0.1 || Math.abs(oy) > 0.1)
        applyLayout(g.el, { left: x(left + ox), top: y(top + oy) });
    }
    queue();
    e.preventDefault();
  }
  function finish() {
    if (!gesture) return;
    const el = selected;
    gesture = null;
    guide = null;
    mark();
    select(el);
    queue();
  }
  function selection() {
    return [...chosen].filter((el) => el.isConnected && el.ownerDocument === doc);
  }
  function targets() {
    const items = [...new Set(selection().map(imageFrame))];
    return items.filter((el) => !items.some((other) => other !== el && other.contains(el)));
  }
  function refreshSelection() {
    if (!selected) return;
    const previous = inspector.scrollTop;
    showInspector();
    controls();
    inspector.scrollTop = previous;
    queue();
  }
  function selectMany(list) {
    const next = new Set(list);
    if (!next.has(selected)) select(list[0] || null);
    chosen = next;
    if (selected) controls();
    queue();
  }
  function toggleLayer(el) {
    const list = selection();
    selectMany(list.includes(el) ? list.filter((item) => item !== el) : [...list, el]);
  }
  function offset(el, axis, delta) {
    if (Math.abs(delta) < 0.001) return;
    const c = frame.contentWindow.getComputedStyle(el);
    const position = c.position === 'static' ? 'relative' : c.position;
    const value = (c.position === 'static' ? 0 : parseFloat(c[axis]) || 0) + delta;
    const parent = el.offsetParent;
    const basis = axis === 'left' ? parent?.clientWidth : parent?.clientHeight;
    // Keep absolute artwork and Figma layers responsive inside their parent.
    const unit = position === 'absolute' && basis ? (value * 100) / basis + '%' : value + 'px';
    applyLayout(el, { position, [axis]: unit });
  }
  function bulk(action) {
    const list = targets();
    if (!list.length) return;
    if (action === 'front' || action === 'back') {
      for (const el of list) {
        const current = frame.contentWindow.getComputedStyle(el).position;
        applyLayout(el, {
          zIndex: action === 'front' ? '999' : '0',
          position: current === 'static' ? 'relative' : current,
        });
      }
    } else {
      const horizontal = ['left', 'center', 'right', 'spaceX'].includes(action);
      const axis = horizontal ? 'left' : 'top',
        end = horizontal ? 'right' : 'bottom',
        size = horizontal ? 'width' : 'height';
      const items = list.map((el) => ({ el, r: box(el) })).sort((a, b) => a.r[axis] - b.r[axis]);
      const bounds =
        items.length === 1 ? [list[0].parentElement.getBoundingClientRect()] : items.map((item) => item.r);
      const low = Math.min(...bounds.map((r) => r[axis])),
        high = Math.max(...bounds.map((r) => r[end]));
      if (action.startsWith('space')) {
        if (items.length < 3) return;
        const gap = (high - low - items.reduce((sum, { r }) => sum + r[size], 0)) / (items.length - 1);
        let cursor = low;
        for (const { el, r } of items) {
          offset(el, axis, cursor - r[axis]);
          cursor += r[size] + gap;
        }
      } else {
        const fraction = action === axis ? 0 : action === end ? 1 : 0.5;
        for (const { el, r } of items) offset(el, axis, low + fraction * (high - low - r[size]) - r[axis]);
      }
    }
    mark();
    refreshSelection();
  }
  function keys(e) {
    if (
      preview ||
      !doc ||
      e.defaultPrevented ||
      e.target.closest?.('input,select,textarea,[contenteditable]') ||
      document.querySelector('dialog[open]')
    )
      return;
    if (e.ctrlKey || e.metaKey || e.altKey) {
      if (selected && (e.metaKey || e.ctrlKey) && e.altKey && ['KeyC', 'KeyV'].includes(e.code)) {
        e.preventDefault();
        if (e.code === 'KeyC') copyStyle();
        else pasteStyle(copiedStyle);
      }
      return;
    }
    if (e.key.toLowerCase() === 'g' && !e.repeat) {
      e.preventDefault();
      $('#guides').value = $('#guides').value === '0' ? (width > 1000 ? '12' : width > 700 ? '6' : '4') : '0';
      guideColumns();
      return;
    }
    if (!selected || !['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const axis = ['ArrowLeft', 'ArrowRight'].includes(e.key) ? 'left' : 'top';
    const delta = (e.shiftKey ? 10 : 1) * (['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 1);
    for (const el of targets()) offset(el, axis, delta);
    mark();
    queue();
  }
  document.addEventListener('keydown', keys);
  function guideColumns() {
    if (!doc) return;
    doc.querySelector('[data-canvas-tool=columns]')?.remove();
    const count = Number($('#guides').value);
    if (!count || preview) return;
    const grid = doc.createElement('div');
    grid.dataset.canvasTool = 'columns';
    grid.style.cssText =
      'position:fixed;inset:0 var(--gutter);pointer-events:none;z-index:2147483645;display:grid;gap:var(--gap);grid-template-columns:repeat(' +
      count +
      ',minmax(0,1fr))';
    for (let i = 0; i < count; i++) {
      const column = doc.createElement('i');
      column.style.cssText = 'background:#6f4beb0c;border-inline:1px solid #6f4beb45';
      grid.append(column);
    }
    doc.body.append(grid);
  }
  $('#guides').onchange = guideColumns;

  function group() {
    const list = targets();
    if (
      list.some((el) => el.matches('main,body>header')) ||
      list.length < 2 ||
      !list.every((el) => el.parentElement === list[0].parentElement)
    ) {
      status.textContent = 'Select two or more sibling layers';
      return;
    }
    const parent = list[0].parentElement,
      id = 'd' + crypto.randomUUID().replaceAll('-', ''),
      item = { id, type: 'Frame', parent: key(parent) },
      changes = (design[page || 'home'] ??= {});
    (changes.__elements ??= {})[id] = item;
    const wrapper = createElement(item);
    wrapper.style.padding = '0';
    wrapper.style.minHeight = '0';
    parent.insertBefore(wrapper, list[0]);
    (changes.__moves ??= {})[key(wrapper)] = { parent: key(parent), before: key(list[0]) };
    for (const el of list) {
      changes.__moves[key(el)] = { parent: key(wrapper), before: null };
      wrapper.append(el);
    }
    Object.assign((record(wrapper).style ??= {}), { padding: '0', minHeight: '0' });
    mark();
    build();
    select(wrapper);
  }
  function ungroup() {
    const el = selected;
    if (!el?.dataset.designId || !el.children.length) return;
    const parent = el.parentElement,
      changes = (design[page || 'home'] ??= {});
    for (const child of [...el.children]) {
      if (!child.dataset.designId && !child.dataset.designOriginal) continue;
      (changes.__moves ??= {})[key(child)] = { parent: key(parent), before: key(el) };
      parent.insertBefore(child, el);
    }
    record(el).deleted = true;
    el.style.display = 'none';
    el.dataset.designDeleted = '1';
    mark();
    build();
    select(parent);
  }
  function autoLayout(direction) {
    if (!selected) return;
    const el = selected;
    applyLayout(el, { display: 'flex', flexDirection: direction, gap: '16px', alignItems: 'stretch' });
    mark();
    showInspector();
    controls();
    queue();
  }
  let arrangeOpen = false;
  function controls() {
    inspector.querySelector('.arrange')?.remove();
    const count = targets().length;
    const panel = document.createElement('details');
    panel.className = 'arrange';
    panel.open = arrangeOpen || count > 1;
    panel.ontoggle = () => {
      if (panel.isConnected && count === 1) arrangeOpen = panel.open;
    };
    const summary = document.createElement('summary');
    summary.textContent = count > 1 ? 'Arrange · ' + count + ' layers' : 'Arrange & align';
    panel.append(summary);
    const bar = document.createElement('div');
    bar.className = 'canvas-align';
    for (const [label, action] of [
      ['Left', 'left'],
      ['Center', 'center'],
      ['Right', 'right'],
      ['Top', 'top'],
      ['Middle', 'middle'],
      ['Bottom', 'bottom'],
      ['Space X', 'spaceX'],
      ['Space Y', 'spaceY'],
      ['Front', 'front'],
      ['Back', 'back'],
    ]) {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = () => bulk(action);
      if (action.startsWith('space')) {
        b.disabled = count < 3;
        b.title =
          'Distribute three or more layers with equal ' +
          (action === 'spaceX' ? 'horizontal' : 'vertical') +
          ' gaps';
      }
      bar.append(b);
    }
    for (const [label, fn] of [
      ['Group', group],
      ['Ungroup', ungroup],
      ['Horizontal stack', () => autoLayout('row')],
      ['Vertical stack', () => autoLayout('column')],
    ]) {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = fn;
      if (fn === group) b.disabled = count < 2;
      if (fn === ungroup) b.disabled = !selected?.dataset.designId || !selected.children.length;
      bar.append(b);
    }
    panel.append(bar);
    note(
      count === 1
        ? 'Align to the parent. Shift-click more layers to align them together.'
        : 'Select three or more layers for equal gaps.',
      panel,
    );
    inspector.prepend(panel);
  }
  window.addEventListener('design-selection', () => {
    chosen = new Set(selected ? [selected] : []);
    if (selected) controls();
    queue();
  });
  window.addEventListener('design-changed', queue);
  window.addEventListener('design-inspector-refresh', refreshSelection);
  window.addEventListener('design-toggle-layer', (e) => toggleLayer(e.detail));
  frame.addEventListener('load', () => {
    chosen.clear();
    if (!doc) return;
    doc.addEventListener('keydown', keys);
    guideColumns();
    overlay = doc.createElement('div');
    overlay.dataset.canvasTool = 'overlay';
    overlay.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647';
    doc.body.append(overlay);
    let marquee = null,
      rect = null;
    doc.addEventListener(
      'pointerdown',
      (e) => {
        if (preview || !e.shiftKey || e.altKey || e.button !== 0 || e.target.closest?.('[data-canvas-tool]'))
          return;
        marquee = { x: e.clientX, y: e.clientY, moved: false };
      },
      true,
    );
    doc.addEventListener(
      'pointermove',
      (e) => {
        if (!marquee) return;
        const m = marquee;
        if (Math.hypot(e.clientX - m.x, e.clientY - m.y) < 5 && !m.moved) return;
        m.moved = true;
        if (!rect) {
          rect = doc.createElement('div');
          rect.dataset.canvasTool = 'marquee';
          rect.style.cssText =
            'position:fixed;pointer-events:none;border:1px solid #3478f6;background:#3478f622;z-index:2147483647';
          doc.body.append(rect);
        }
        Object.assign(rect.style, {
          left: Math.min(m.x, e.clientX) + 'px',
          top: Math.min(m.y, e.clientY) + 'px',
          width: Math.abs(e.clientX - m.x) + 'px',
          height: Math.abs(e.clientY - m.y) + 'px',
        });
        e.preventDefault();
      },
      true,
    );
    doc.addEventListener(
      'pointerup',
      (e) => {
        if (!marquee) return;
        const m = marquee;
        marquee = null;
        if (!m.moved) return;
        const bounds = rect.getBoundingClientRect();
        rect.remove();
        rect = null;
        const hits = entries.filter((el) => {
          const r = box(el);
          return (
            r.width > 0 &&
            r.height > 0 &&
            r.left >= bounds.left &&
            r.right <= bounds.right &&
            r.top >= bounds.top &&
            r.bottom <= bounds.bottom
          );
        });
        if (hits.length) {
          selectMany(hits.filter((el) => !hits.some((other) => other !== el && other.contains(el))));
        }
        queue();
        doc.addEventListener(
          'click',
          (ev) => {
            ev.preventDefault();
            ev.stopImmediatePropagation();
          },
          { capture: true, once: true },
        );
      },
      true,
    );
    doc.addEventListener('pointermove', move, true);
    doc.addEventListener('pointerup', finish, true);
    doc.addEventListener('pointercancel', finish, true);
    doc.addEventListener('load', queue, true);
    doc.addEventListener('scroll', queue, true);
    frame.contentWindow.addEventListener('resize', queue);
    doc.addEventListener(
      'click',
      (e) => {
        if (!e.shiftKey || preview || e.target.closest?.('[data-canvas-tool]')) return;
        const el = e.target.closest(selector);
        if (!el) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        toggleLayer(el);
      },
      true,
    );
  });
  $('#preview').addEventListener('click', () => {
    guideColumns();
    queue();
  });
  return selection;
})();
