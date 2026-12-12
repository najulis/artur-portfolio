const test = require('node:test');
const assert = require('node:assert/strict');
require('../design-runtime.js');
require('../admin/design/figma.js');
const fixture = require('./figma-frame.json');
const frame = () => structuredClone(FigmaImport.frames(fixture)[0]);

test('Figma design and selection links are parsed without accepting arbitrary hosts', () => {
  assert.deepEqual(FigmaImport.parseLink('https://www.figma.com/design/abc123/Test?node-id=2-1'), {
    file: 'abc123',
    node: '2:1',
  });
  assert.deepEqual(FigmaImport.parseLink('https://figma.com/file/abc123/Test'), { file: 'abc123', node: '' });
  for (const bad of [
    'https://figma.com.example.com/design/abc123',
    'http://figma.com/design/abc123',
    'https://figma.com/design/abc123/Test?node-id=../../',
  ]) {
    assert.throws(() => FigmaImport.parseLink(bad));
  }
});

test('both node and whole-file JSON convert to native text, links, artwork and nested geometry', () => {
  const doc = { document: { type: 'DOCUMENT', children: [{ type: 'CANVAS', children: [frame()] }] } };
  const result = FigmaImport.convert(FigmaImport.frames(doc)[0]);
  const inner = result.tree.children[0];
  assert.equal(result.count, 6);
  assert.equal(result.texts, 2);
  assert.equal(result.assets.length, 1);
  assert.equal(result.assets[0].node, 'abc123');
  assert.equal(result.assets[0].kind, 'fill');
  assert.equal(inner.style.display, 'flex');
  assert.equal(inner.style.flexDirection, 'column');
  assert.equal(inner.children[0].children[0], 'An editable headline');
  assert.equal(inner.children[1].children[0].style.borderRadius, '50%');
  assert.equal(inner.children[1].children[1].style.width, '50%');
  assert.equal(inner.children[2].attrs.href, 'mailto:studio@example.test');
  assert.equal(inner.children.length, 3);
  assert.notEqual(result.tree.id, FigmaImport.convert(frame()).tree.id);
});

test('hyperlinks within a frame target the generated DOM ID and hidden layers stay out', () => {
  const n = frame();
  n.children[2].style.hyperlink = { type: 'NODE', nodeID: '2:2' };
  const [title, , link] = FigmaImport.convert(n).tree.children[0].children;
  assert.equal(link.attrs.href, '#layer-' + title.id);
  n.children[2].style.hyperlink = { type: 'URL', url: 'javascript:alert(1)' };
  assert.equal(FigmaImport.convert(n).tree.children[0].children[2].tag, 'p');
});

test('freeform frame proportions scale with the container and excessive imports fail early', () => {
  const n = frame();
  n.layoutMode = 'NONE';
  const { tree } = FigmaImport.convert(n);
  assert.equal(tree.style.containerType, 'inline-size');
  assert.equal(tree.children[0].style.aspectRatio, '800 / 540');
  assert.equal(tree.children[0].children[0].style.left, '5%');
  n.children = Array(701).fill(n.children[0]);
  assert.throws(() => FigmaImport.convert(n), /smaller frame/);
  assert.throws(() => FigmaImport.convert({ type: 'FRAME' }), /bounds/);
});

test('the renderer limits links, media and style declarations', () => {
  for (const value of [
    'javascript:x',
    '//example.org',
    'data:text/html,test',
    '/\\elsewhere',
    '\nhttps://unsafe.test',
  ]) {
    assert.equal(PortfolioDesign.safeLink(value), false);
  }
  for (const value of ['#about', '?project=walk15', 'index.html#work', 'tel:+370', 'https://example.test/']) {
    assert.equal(PortfolioDesign.safeLink(value), true);
  }
  const url = '/admin/media-file.php?id=' + 'a'.repeat(32);
  assert.equal(PortfolioDesign.safeMedia(url), false);
  assert.equal(PortfolioDesign.safeMedia(url, true), true);
  assert.equal(PortfolioDesign.safeMedia('assets/../file.png'), false);
  assert.equal(PortfolioDesign.safeStyle('backgroundImage', 'url(https://example.test)'), false);
  assert.equal(PortfolioDesign.safeStyle('backgroundImage', 'linear-gradient(90deg,red,blue)'), true);
  assert.equal(PortfolioDesign.safeStyle('cssText', 'display:none'), false);
});
