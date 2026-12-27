// After npm run build. Exercise the actual HTML entry, including old shared URLs.
import assert from 'node:assert/strict';
import { preview } from 'vite';
import { openBrowser } from './browser.mjs';

const server = await preview({ preview: { host: '127.0.0.1', port: 0, strictPort: true } });
const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/';
let session;
try {
  session = await openBrowser({ on: 'local', copy: false });
  for (const [name, ua, width, height, gpu, search] of [
    ['phone', 'Linux; Android 14; PLK110', 393, 674, true, '?renderInfo=1'],
    ['landscape', 'iPhone; CPU iPhone OS 17_0 like Mac OS X', 844, 390, false, ''],
    ['tablet', 'Macintosh; Intel Mac OS X 10_15', 768, 1024, true, '?pc=1&test=1'],
    ['small', 'Android', 320, 568, false, '?auto=1'],
  ]) {
    const page = await session.browser.newPage(), requests = [], errors = [];
    page.on('request', r => requests.push(new URL(r.url()).pathname));
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewport({ width, height, isMobile: true, hasTouch: true });
    await page.setUserAgent('Mozilla/5.0 (' + ua + ') AppleWebKit/537.36 Safari/537.36');
    await page.evaluateOnNewDocument(gpu => {
      Object.defineProperties(navigator, {
        maxTouchPoints: { value: 5 },
        gpu: { get() { window.gpuRead = true; return gpu ? {} : undefined; } },
        clipboard: { value: { writeText: async text => { window.copied = text; } } },
        share: { value: gpu ? async data => { window.shared = data.url; } : undefined },
      });
    }, gpu);
    await page.goto(url + search, { waitUntil: 'load' });
    await page.waitForSelector('.handheld .photo.on', { timeout: 6000 });
    await page.evaluate(() => document.fonts.ready);
    assert.deepEqual(await page.evaluate(() => [
      document.querySelector('h1').innerText, !!document.querySelector('canvas'),
      !!window.gpuRead, !!window.__app, document.body.scrollWidth > innerWidth,
      document.querySelector('.follow').getBoundingClientRect().bottom > innerHeight,
      document.querySelector('.share').hidden,
    ]), ['请在电脑上打开', false, false, false, false, false, !gpu]);
    if (process.env.SHOT_DIR) {
      await page.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished)));
      await page.screenshot({ path: process.env.SHOT_DIR + '/handoff-' + name + '.jpg', quality: 95 });
    }
    await page.tap('.follow');
    await page.waitForFunction(() => !!window.copied, { timeout: 3000 });
    assert.equal(await page.evaluate(() => window.copied), url);
    if (gpu) {
      await page.tap('.share');
      await page.waitForFunction(() => !!window.shared, { timeout: 3000 });
      assert.equal(await page.evaluate(() => window.shared), url);
    }
    assert.deepEqual(requests.filter(p => p.startsWith('/assets/')), ['/assets/ui/still.avif']);
    assert.ok(!requests.some(p => p.startsWith('/code/main-')));
    assert.deepEqual(errors, []);
    console.log('PASS', name, 'PC handoff, clean URL, no game or GPU');
    await page.close();
  }
} finally {
  await session?.close();
  await server.close();
}
