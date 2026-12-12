// Convert only known Figma REST fields. The result uses the same editable
// layer tree as native duplicates. No HTML, CSS text or embeds are imported.
globalThis.FigmaImport = (() => {
  function parseLink(input) {
    let url;
    try {
      url = new URL(input.trim());
    } catch {}
    const path = url?.pathname.match(/^\/(?:design|file|proto)\/([a-z0-9]{5,100})(?:\/|$)/i);
    if (!path || !['www.figma.com', 'figma.com'].includes(url.hostname) || url.protocol !== 'https:')
      throw Error('Paste a Figma design or frame link.');
    const node = (url.searchParams.get('node-id') || '').replaceAll('-', ':');
    if (node && !/^(?:I?\d+:\d+)(?:;\d+:\d+)*$/.test(node)) throw Error('Copy the link to a frame in Figma.');
    return { file: path[1], node };
  }
  function frames(json) {
    const roots = json?.nodes ? Object.values(json.nodes).map((n) => n?.document) : [json?.document || json];
    const found = [];
    function collect(node, depth = 0) {
      if (!node || node.visible === false || depth > 5) return;
      if (['DOCUMENT', 'CANVAS', 'SECTION'].includes(node.type)) {
        for (const child of node.children || []) collect(child, depth + 1);
      } else if (['FRAME', 'GROUP', 'COMPONENT', 'COMPONENT_SET', 'INSTANCE'].includes(node.type))
        found.push(node);
    }
    roots.forEach((n) => collect(n));
    if (!found.length) throw Error('Choose a frame, group or component with visible layers.');
    return found;
  }
  const round = (n) => Math.round(n * 1000) / 1000;
  const number = (n, fallback = 0) =>
    Number.isFinite(n) ? Math.min(100000, Math.max(-100000, n)) : fallback;
  const color = (c, alpha = 1) =>
    'rgba(' +
    [c.r, c.g, c.b].map((n) => Math.round(255 * number(n))).join(',') +
    ',' +
    round(number(c.a, 1) * number(alpha, 1)) +
    ')';
  const uid = () => 'd' + crypto.randomUUID().replaceAll('-', '');
  function convert(root) {
    const ref = root?.absoluteBoundingBox;
    if (!(ref?.width > 0 && ref.height > 0) || !Number.isFinite(ref.width + ref.height))
      throw Error('This frame has no bounds. Use the REST file or nodes response.');
    const assets = [],
      warnings = new Set(),
      layerIds = new Map(),
      destinations = [];
    let count = 0,
      texts = 0;
    const unit = (n) => round((number(n) / ref.width) * 100) + 'cqw';
    const pct = (n, total) => round((number(n) / Math.max(1, total)) * 100) + '%';
    const spacing = (n) => 'min(' + number(n) + 'px, ' + unit(n) + ')';
    const align = {
      MIN: 'flex-start',
      MAX: 'flex-end',
      CENTER: 'center',
      SPACE_BETWEEN: 'space-between',
      BASELINE: 'baseline',
    };
    function layer(n, parent, depth = 0) {
      if (n.visible === false || n.opacity === 0) return null;
      if (depth > 32 || ++count > 700)
        throw Error('Select a smaller frame (up to 700 visible layers, 32 levels deep).');
      const b = n.absoluteBoundingBox,
        p = parent?.absoluteBoundingBox;
      if (!b || ![b.x, b.y, b.width, b.height].every(Number.isFinite)) {
        warnings.add('Layers without geometry were skipped.');
        return null;
      }
      const fills = (Array.isArray(n.fills) ? n.fills : []).filter((f) => f.visible !== false);
      const photo = fills.find((f) => f.type === 'IMAGE');
      const children = (n.children || []).filter((child) => child.visible !== false);
      const raster =
        !!(photo && !children.length) ||
        ['VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'LINE', 'POLYGON', 'REGULAR_POLYGON'].includes(n.type) ||
        children.some((c) => c.isMask);
      const text = n.type === 'TEXT' && !raster;
      const auto = ['HORIZONTAL', 'VERTICAL'].includes(n.layoutMode) && !raster;
      const flow =
        parent &&
        ['HORIZONTAL', 'VERTICAL'].includes(parent.layoutMode) &&
        n.layoutPositioning !== 'ABSOLUTE';
      const actions =
        n.interactions
          ?.filter((i) => !i.trigger || i.trigger.type === 'ON_CLICK')
          .flatMap((i) => i.actions || []) || [];
      const link = n.style?.hyperlink?.url || actions.find((a) => a.type === 'URL')?.url;
      const target = n.style?.hyperlink?.nodeID || actions.find((a) => a.type === 'NODE')?.destinationId;
      const clickable = PortfolioDesign.safeLink(link) || !!target;
      const attrs = {},
        style = { position: 'relative', boxSizing: 'border-box', margin: '0px', minWidth: '0px' };
      const tree = {
        id: uid(),
        tag: raster ? 'img' : clickable ? 'a' : text ? 'p' : 'div',
        name: String(n.name || n.type).slice(0, 100),
        attrs,
        style,
        children: [],
      };
      if (n.id) layerIds.set(n.id, tree.id);
      if (clickable && !raster) {
        if (target) destinations.push({ target, attrs });
        else attrs.href = link;
      }
      if (!parent) {
        style.width = '100%';
        if (!auto) style.aspectRatio = round(b.width) + ' / ' + round(b.height);
      } else if (flow) {
        const row = parent.layoutMode === 'HORIZONTAL';
        const fill = n.layoutSizingHorizontal === 'FILL' || (n.layoutAlign === 'STRETCH' && !row);
        if (row && (fill || n.layoutGrow === 1)) style.flex = '1 1 0%';
        else if (fill) style.width = '100%';
        else if (n.layoutSizingHorizontal !== 'HUG')
          style.width = pct(b.width, p.width - (parent.paddingLeft || 0) - (parent.paddingRight || 0));
        style.maxWidth = '100%';
        if (!auto && !text && b.width > 0 && b.height > 0)
          style.aspectRatio = round(b.width) + ' / ' + round(b.height);
        if (!auto && !text && !style.width && !style.flex) style.width = spacing(b.width);
        if (n.layoutSizingVertical === 'FIXED' && auto) style.minHeight = spacing(b.height);
      } else {
        Object.assign(style, {
          position: 'absolute',
          left: pct(b.x - p.x, p.width),
          top: pct(b.y - p.y, p.height),
          width: pct(b.width, p.width),
          height: pct(b.height, p.height),
        });
      }
      if (n.clipsContent) style.overflow = 'hidden';
      if (auto) {
        Object.assign(style, {
          display: 'flex',
          flexDirection: n.layoutMode === 'HORIZONTAL' ? 'row' : 'column',
          justifyContent: align[n.primaryAxisAlignItems] || 'flex-start',
          alignItems: align[n.counterAxisAlignItems] || 'flex-start',
          gap: spacing(Math.max(0, number(n.itemSpacing))),
          padding: ['Top', 'Right', 'Bottom', 'Left'].map((side) => spacing(n['padding' + side])).join(' '),
        });
        if (n.layoutWrap === 'WRAP') style.flexWrap = 'wrap';
      }
      if (raster) {
        attrs.alt = tree.name;
        // Keep the original fill bitmap so changing the box can reveal
        // pixels beyond Figma's crop. Only complex artwork needs a render.
        const useFill =
          !!photo?.imageRef && !children.length && !['VECTOR', 'BOOLEAN_OPERATION'].includes(n.type);
        style.objectFit = useFill ? (photo.scaleMode === 'FIT' ? 'contain' : 'cover') : 'fill';
        if (useFill && n.cornerRadius) style.borderRadius = unit(n.cornerRadius);
        if (useFill && n.type === 'ELLIPSE') style.borderRadius = '50%';
        assets.push({ node: useFill ? photo.imageRef : n.id, tree, kind: useFill ? 'fill' : 'render' });
        if (children.length) warnings.add('Masks and compound artwork are imported as single images.');
        if (clickable) {
          const wrapped = { ...tree, id: uid(), tag: 'a', attrs: {}, children: [tree] };
          if (target) destinations.push({ target, attrs: wrapped.attrs });
          else wrapped.attrs.href = link;
          tree.style = { width: '100%', height: '100%', objectFit: 'fill' };
          return wrapped;
        }
        return tree;
      }
      if (Number.isFinite(n.opacity)) style.opacity = String(n.opacity);
      if (n.type === 'ELLIPSE') style.borderRadius = '50%';
      else if (n.rectangleCornerRadii?.length === 4)
        style.borderRadius = n.rectangleCornerRadii.map(unit).join(' ');
      else if (n.cornerRadius) style.borderRadius = unit(n.cornerRadius);
      const solid = fills.find((f) => f.type === 'SOLID' && f.color);
      if (solid) style[text ? 'color' : 'backgroundColor'] = color(solid.color, solid.opacity);
      const gradient = fills.find((f) => f.type === 'GRADIENT_LINEAR');
      if (gradient?.gradientStops?.length > 1 && !text) {
        const [a, z] = gradient.gradientHandlePositions || [];
        const angle = a && z ? 90 + (Math.atan2(z.y - a.y, z.x - a.x) * 180) / Math.PI : 180;
        style.backgroundImage =
          'linear-gradient(' +
          round(angle) +
          'deg,' +
          gradient.gradientStops.map((s) => color(s.color) + ' ' + pct(s.position, 1)).join(',') +
          ')';
      }
      const stroke = n.strokes?.find((s) => s.visible !== false && s.type === 'SOLID');
      if (stroke?.color)
        style.border = unit(n.strokeWeight || 1) + ' solid ' + color(stroke.color, stroke.opacity);
      const shadow = n.effects?.find((e) => e.visible !== false && e.type === 'DROP_SHADOW');
      if (shadow?.color)
        style.boxShadow = [
          unit(shadow.offset?.x),
          unit(shadow.offset?.y),
          unit(shadow.radius),
          unit(shadow.spread),
          color(shadow.color),
        ].join(' ');
      if (text) {
        texts++;
        const t = n.style || {};
        tree.children.push(String(n.characters ?? '').slice(0, 20000));
        const size = number(t.fontSize, 16);
        const font = /^[\p{L}\d _-]{1,70}$/u.test(t.fontFamily || '') ? t.fontFamily : 'Inter';
        style.fontFamily = '"' + font + '", Inter, sans-serif';
        style.fontWeight = String(number(t.fontWeight, 400));
        style.fontSize = flow
          ? 'clamp(' + Math.min(14, size) + 'px, ' + unit(size) + ', ' + size + 'px)'
          : unit(size);
        style.lineHeight = String(round(t.lineHeightPx && size ? t.lineHeightPx / size : 1.2));
        style.whiteSpace = 'pre-wrap';
        style.overflowWrap = 'anywhere';
        style.textAlign =
          { CENTER: 'center', RIGHT: 'right', JUSTIFIED: 'justify' }[t.textAlignHorizontal] || 'left';
        if (t.letterSpacing && size) style.letterSpacing = round(t.letterSpacing / size) + 'em';
        if (t.italic) style.fontStyle = 'italic';
        if (t.textCase === 'UPPER') style.textTransform = 'uppercase';
        if (t.textDecoration === 'UNDERLINE') style.textDecoration = 'underline';
        if (n.characterStyleOverrides?.length) warnings.add('Mixed text runs use the layer’s main style.');
      } else {
        if (photo) {
          const image = {
            id: uid(),
            name: tree.name + ' background',
            tag: 'img',
            attrs: { alt: '' },
            style: {
              position: 'absolute',
              left: '0%',
              top: '0%',
              width: '100%',
              height: '100%',
              objectFit: photo.scaleMode === 'FIT' ? 'contain' : 'cover',
            },
            children: [],
          };
          tree.children.push(image);
          assets.push({ node: photo.imageRef, tree: image, kind: 'fill' });
        }
        for (const child of children) {
          const next = layer(child, n, depth + 1);
          if (next) tree.children.push(next);
        }
      }
      if (n.rotation) warnings.add('Rotations use bounding boxes. Check the preview.');
      if (n.interactions?.length && !clickable)
        warnings.add('Prototype actions need web links in the inspector.');
      return tree;
    }
    const inner = layer(root, null);
    if (!inner) throw Error('The frame has no visible content.');
    const tree = {
      id: uid(),
      name: String(root.name || 'Figma frame').slice(0, 100),
      tag: 'section',
      style: {
        width: '100%',
        maxWidth: round(ref.width) + 'px',
        margin: '0 auto',
        containerType: 'inline-size',
      },
      children: [inner],
    };
    for (const { target, attrs } of destinations) {
      const id = layerIds.get(target);
      if (id) attrs.href = '#layer-' + id;
      else warnings.add('Links outside this frame need a destination in the inspector.');
    }
    return { tree, count, texts, assets, warnings: [...warnings] };
  }
  return { parseLink, frames, convert };
})();
