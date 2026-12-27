// Run after npm run build with CHROME pointing at a WebGPU-capable browser.
// Do not use ?test, ?auto or ?shot here. They bypass the handheld renderer.
import assert from 'node:assert/strict';
import { preview } from 'vite';
import { openBrowser } from './browser.mjs';

const server = await preview({ preview: { host: '127.0.0.1', port: 0, strictPort: true } });
const url = 'http://127.0.0.1:' + server.httpServer.address().port;
let session;
try {
  session = await openBrowser({ on: 'local', copy: false, w: 900, h: 1000 });
  const modes = ['none', 'pipeline', 'white'];
  for (const failure of process.argv.length > 2 ? process.argv.slice(2) : modes) {
    assert.ok(modes.includes(failure), 'Expected none, pipeline or white');
    console.log('Checking mobile ground', failure);
    const page = await session.browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.setViewport({ width: 393, height: 674, isMobile: true, hasTouch: true, deviceScaleFactor: 1.4 });
    await page.setUserAgent('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/135.0.0.0 Mobile Safari/537.36');
    await page.evaluateOnNewDocument(mode => {
      const gpu = GPUDevice.prototype;
      const pipeline = gpu.createRenderPipelineAsync;
      gpu.createRenderPipelineAsync = function (desc) {
        if (mode === 'pipeline' && desc.fragment?.entryPoint === 'road_mobile') {
          return Promise.reject(new Error('Simulated road pipeline failure'));
        }
        return pipeline.call(this, desc);
      };
      const shader = gpu.createShaderModule;
      gpu.createShaderModule = function (desc) {
        if (mode === 'white' && desc.label === 'ground') {
          desc = { ...desc, code: desc.code.replace(/@fragment fn road_mobile\([\s\S]*?\n\}/,
            '@fragment fn road_mobile(i: RoadIn) -> @location(0) vec4f { return vec4f(1.); }') };
        }
        return shader.call(this, desc);
      };
    }, failure);
    await page.goto(url + '/?cam=chase', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__ready || window.__fail, { timeout: 150000 });
    assert.equal(await page.evaluate(() => window.__fail), undefined);
    await page.waitForSelector('.menu .item', { visible: true });
    const start = await page.evaluateHandle(() => [...document.querySelectorAll('.menu button')].find(b => b.innerText.includes('发车去吃饭')));
    await start.asElement().tap();
    await page.waitForFunction(() => __app.game.phase === 'countdown');
    if (failure === 'white') {
      await page.waitForFunction(() => __app.scene.parts.get('ground')?.basic, { timeout: 15000 });
    }
    await page.waitForFunction(() => __app.game.phase === 'drive');
    const actual = await page.evaluate(() => {
      const scene = __app.scene, ground = scene.parts.get('ground');
      return [scene.R.mobilePicture, ground?.ready, ground?.basic, ground?.triangles > 0,
        scene.R.worldOnly, scene.R.directWorld, scene.missing];
    });
    assert.deepEqual(actual, [true, true, failure !== 'none', true, false, false, []]);
    if (failure === 'none') {
      // Compare the same stretch of wet road with and without its live
      // mirror. A working probe alone cannot catch a material that ignores it.
      const changed = await page.evaluate(async () => {
        const a = __app, s = a.scene, r = s.R, g = a.game, probes = s.parts.get('probes');
        cancelAnimationFrame(a.raf);
        await s.done();
        g.demo(388); g.auto = false; g.camera = 'chase'; a.stand(388);
        const frame = r.frame;
        const render = async mirror => {
          probes.options.mirror = mirror;
          r.frame = frame; // same subpixel jitter
          r.reset = true;
          s.draw(g, g.hud, a.settings, a.time, 0);
          await s.done();
          if (probes.mirrored !== mirror) throw Error('Unexpected mirror state');
          return r.read(r.t.color);
        };
        await render(true);
        const live = await render(true), flat = await render(false);
        let n = 0, count = 0;
        // Compare green in the lower third, before fog, TAA and UI. Half
        // an exponent step in positive float16 leaves room for sampling noise.
        for (let i = Math.floor(live.h * 2 / 3) * live.w * 4; i < live.data.length; i += 4) {
          if (live.data[i+3] !== 0x3c00) continue;
          count++;
          if (Math.abs(live.data[i+1] - flat.data[i+1]) > 512) n++;
        }
        return n / count;
      });
      console.log('Road reflection affects', (100 * changed).toFixed(1), '% of lower scenery');
      assert.ok(changed > .01, 'No visible puddle reflection in chase view');
    }
    assert.deepEqual(errors, []);
    console.log('PASS mobile ground', failure);
    await page.close();
  }
} finally {
  await session?.close();
  await server.close();
}
