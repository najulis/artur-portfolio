// Offline browser regression. Requests are fulfilled from this checkout and
// an in-memory draft, without contacting or changing an actual portfolio.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const page = await browser.newPage({ viewport: { width: 1500, height: 940 } });
  page.setDefaultTimeout(6500);
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  let draft = { ...JSON.parse(read('portfolio-content.json')), version: 1, media: [], design: {} };
  const base = 'http://localhost:18641';
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url()),
      file = url.pathname;
    if (url.origin !== base) return route.abort();
    if (file === '/admin/design/') {
      const body = read('admin/design/index.php').replace(/<\?[\s\S]*?\?>/g, '');
      return route.fulfill({ contentType: 'text/html', body });
    }
    if (file === '/admin/preview/') {
      const body = read('index.html').replace('<head>', '<head><base href="/">');
      return route.fulfill({ contentType: 'text/html', body });
    }
    if (file === '/admin/design/api.php') {
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON();
        assert.equal(body.version, draft.version);
        draft = { ...draft, ...body, version: draft.version + 1 };
      }
      return route.fulfill({ json: draft });
    }
    if (file.startsWith('/videos/')) return route.fulfill({ status: 204 });
    const local = path.join(root, file);
    if (!local.startsWith(root + path.sep) || !fs.existsSync(local)) return route.abort();
    return route.fulfill({ path: local });
  });
  try {
    await page.goto(base + '/admin/design/');
    const f = page.frameLocator('#canvas');
    await f.locator('h1').waitFor();
    await page.uncheck('#snap');
    const wait = (ms) => page.waitForTimeout(ms);
    async function inspect(sel) {
      return f
        .locator(sel)
        .first()
        .evaluate((img) => {
          const box = img.closest('.cover,.fig-media,.portrait') || img;
          const overlay = document.querySelector('[data-canvas-tool=overlay] > div');
          const rect = (x) =>
            x
              ? [
                  x.getBoundingClientRect().left,
                  x.getBoundingClientRect().top,
                  x.getBoundingClientRect().width,
                  x.getBoundingClientRect().height,
                ].map((n) => Number(n.toFixed(2)))
              : [];
          return {
            frame: rect(box),
            img: rect(img),
            overlay: rect(overlay),
            fit: getComputedStyle(img).objectFit,
          };
        });
    }
    const same = (a, b, tolerance = 1.5) => {
      assert.ok(a.length);
      assert.equal(a.length, b.length);
      a.forEach((v, i) => assert(Math.abs(v - b[i]) < tolerance, a + ' vs ' + b));
    };
    async function drag(sel, corner, dx, dy) {
      const img = f.locator(sel).first();
      await img.waitFor();
      await img.evaluate((el) => el.parentElement.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await wait(180);
      const target = await img.locator('..').boundingBox();
      await page.mouse.click(target.x + target.width / 2, target.y + target.height / 2);
      await wait(160);
      const before = await inspect(sel);
      assert.equal(before.overlay.length, 4);
      same(before.frame, before.overlay);
      const handle = f.locator('[data-direction=' + corner + ']');
      const hb = await handle.boundingBox();
      const x = hb.x + hb.width / 2,
        y = hb.y + hb.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 10 });
      await page.mouse.up();
      await wait(220);
      const after = await inspect(sel);
      assert.equal(after.fit, 'fill');
      same(after.frame, after.img);
      same(after.frame, after.overlay);
      const h2 = await handle.boundingBox();
      assert(
        Math.abs(h2.x - hb.x - dx) < 2 && Math.abs(h2.y - hb.y - dy) < 2,
        JSON.stringify({ hb, h2, dx, dy }),
      );
      await page.click('#save');
      await page.waitForFunction(() => document.querySelector('#status').textContent === 'Draft saved');
      await page.reload();
      await img.waitFor();
      await wait(280);
      const saved = await inspect(sel);
      same(saved.img, saved.frame);
      same(saved.img.slice(2), after.frame.slice(2));
      console.log(sel, 'resize and reload ok');
    }
    await drag('.cover.crop img', 'se', -68, -24);
    const cover = f.locator('.cover.crop img').first();
    await cover.click();
    await cover.evaluate((img) => img.decode());
    const sizing = page.getByLabel('Image sizing');
    await sizing.selectOption('contain');
    assert.equal((await inspect('.cover.crop img')).fit, 'contain');
    await page.getByText('Use original proportions', { exact: true }).click();
    const [frameRatio, sourceRatio] = await cover.evaluate((img) => [
      img.parentElement.offsetWidth / img.parentElement.offsetHeight,
      img.naturalWidth / img.naturalHeight,
    ]);
    assert.ok(Math.abs(frameRatio - sourceRatio) < 0.01);
    await sizing.selectOption('');
    await f.locator('.portrait img[data-design-original]').waitFor();
    await drag('.portrait img', 'nw', 46, 37);
    await page.selectOption('#page', 'walk15');
    await f.locator('.project-hero[data-design-original]').waitFor();
    await wait(250);
    const gallery = '.fig-media.crop.is-zoomable img';
    await drag(gallery, 'se', -29, 23);

    await page.click('#import-figma');
    await page.setInputFiles('#figma-source input[type=file]', path.join(__dirname, 'figma-frame.json'));
    await page.click('#figma-source button');
    await page.click('#insert');
    await f.getByText('An editable headline').click();
    await page.fill('#inspector textarea', 'Edited layer');
    await page.click('#save');
    await page.waitForFunction(() => document.querySelector('#status').textContent === 'Draft saved');
    await page.reload();
    await f.getByText('Edited layer').waitFor();

    console.log('Figma import and edit persisted');
    // Guides are editor-only. Crop presets and focus are real design edits.
    await page.selectOption('#page', '');
    await f.locator('.hero[data-design-original]').waitFor();
    await page.selectOption('#guides', '6');
    const columns = f.locator('[data-canvas-tool=columns] > i');
    await columns.first().waitFor();
    assert.equal(await columns.count(), 6);
    await page.click('#preview');
    assert.equal(await columns.count(), 0);
    await page.click('#preview');
    await cover.click();
    await page.locator('.ratios').getByText('1:1', { exact: true }).click();
    await page.click('.focus-tool summary');
    const pad = page.locator('.focus-pad');
    await pad.locator('img').evaluate((img) => img.decode());
    await pad.scrollIntoViewIfNeeded();
    const focusBox = await pad.boundingBox();
    await page.mouse.click(focusBox.x + focusBox.width * 0.25, focusBox.y + focusBox.height * 0.75);
    const focus = await cover.evaluate((img) => getComputedStyle(img).objectPosition);
    assert.equal(focus, '25% 75%');
    const square = await inspect('.cover.crop img');
    assert.equal(square.fit, 'cover');
    assert(Math.abs(square.frame[2] - square.frame[3]) < 1);
    same(square.frame, square.img);
    await page.locator('.ratios').getByText('16:9', { exact: true }).click();
    assert.equal(await cover.evaluate((img) => img.style.objectPosition), focus);
    await page.click('#save');
    await page.waitForFunction(() => document.querySelector('#status').textContent === 'Draft saved');
    await page.reload();
    await cover.waitFor();
    assert.equal(await cover.evaluate((img) => img.style.objectPosition), focus);
    assert.equal(await columns.count(), 0);
    console.log('Guides, aspect ratios and crop focus persisted as expected');

    // Named styles survive page changes but don't replace the destination text.
    await f.locator('.intro').click();
    await page.fill('input[data-property="color"]', '#015abb');
    await page.selectOption('.style-actions select', 'Type');
    await page.click('#copy-style');
    await page.click('.style-library summary');
    await page.fill('.style-library input', 'Ocean');
    await page.getByText('Save style', { exact: true }).click();
    const tags = f.locator('.tag');
    await tags.nth(0).click();
    await page.click('#paste-style');
    const color = (el) => getComputedStyle(el).color;
    assert.equal(await tags.nth(0).evaluate(color), 'rgb(1, 90, 187)');
    await tags.nth(1).click();
    await page.locator('.preset button').first().click();
    assert.equal(await tags.nth(1).evaluate(color), 'rgb(1, 90, 187)');
    assert.equal(await tags.nth(1).textContent(), 'Empath');
    await page.click('#save');
    await page.waitForFunction(() => document.querySelector('#status').textContent === 'Draft saved');
    await page.reload();
    await f.locator('.hero[data-design-original]').waitFor();
    assert.equal(Object.values(draft.design.__styles)[0].name, 'Ocean');
    assert.equal(await tags.nth(1).evaluate(color), 'rgb(1, 90, 187)');
    console.log('Copy, paste and named styles ok');

    // Keyboard and multi-selection operate on visible frame boundaries.
    await page.click('#add-section');
    await page.click('.starter.gallery');
    const art = f.locator('section[data-layer="Artwork triptych"] img');
    await art.first().waitFor();
    await wait(600);
    const xs = () => art.evaluateAll((images) => images.map((img) => img.getBoundingClientRect().x));
    const startX = await xs();
    await art.nth(1).click();
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('ArrowRight');
    assert.equal((await xs())[1] - startX[1], 11);
    await art.first().click({ modifiers: ['Shift'] });
    await art.last().click({ modifiers: ['Shift'] });
    await page.getByText('Space X', { exact: true }).click();
    const gaps = await art.evaluateAll((images) =>
      images
        .slice(1)
        .map((el, i) => el.getBoundingClientRect().left - images[i].getBoundingClientRect().right),
    );
    assert(Math.abs(gaps[0] - gaps[1]) < 0.2);
    await page.getByText('Top', { exact: true }).click();
    const ys = await art.evaluateAll((images) => images.map((img) => img.getBoundingClientRect().y));
    assert(Math.max(...ys) - Math.min(...ys) < 0.2);
    await page.click('#save');
    await page.waitForFunction(() => document.querySelector('#status').textContent === 'Draft saved');
    await page.reload();
    await art.first().waitFor();
    assert.equal(await art.count(), 3);
    await page.click('#add-section');
    await page.click('.starter.feature');
    await f.locator('section[data-layer="Project feature"]').waitFor();
    await page.click('[data-width="390"]');
    await wait(250);
    assert.equal(await page.inputValue('[data-property="padding"]'), '20px');
    assert(
      await art
        .first()
        .evaluate((el) => el.closest('section').scrollWidth <= el.closest('section').clientWidth),
    );
    console.log('Starter sections, nudging, distribution and alignment ok');

    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
