// Run after npm run build with CHROME pointing at a WebGPU-capable browser.
// Do not use ?test, ?auto or ?shot here. They bypass the handheld renderer.
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { preview } from 'vite';
import { openBrowser } from './browser.mjs';

const server = await preview({ preview: { host: '127.0.0.1', port: 0, strictPort: true } });
const url = 'http://127.0.0.1:' + server.httpServer.address().port;
let session;
try {
  session = await openBrowser({ on: 'local', copy: false, w: 900, h: 1000 });
  const modes = ['none', 'pipeline', 'white', 'basic', 'small', 'decoder', 'images'];
  for (const failure of process.argv.length > 2 ? process.argv.slice(2) : modes) {
    assert.ok(modes.includes(failure), 'Unknown test mode');
    console.log('Checking mobile ground', failure);
    // Isolate Cache Storage so the fault injector sees the actual request.
    const context = await session.browser.createBrowserContext();
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.setViewport({ width: 393, height: 674, isMobile: true, hasTouch: true, deviceScaleFactor: 1.4 });
    await page.setUserAgent('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/135.0.0.0 Mobile Safari/537.36');
    const maps = new Set();
    page.on('request', request => maps.add(new URL(request.url()).pathname.split('/assets/').pop()));
    const brokenMaps = failure === 'images' ? 6 : failure === 'decoder' ? 1 : 0;
    if (brokenMaps) {
      await page.setRequestInterception(true);
      page.on('request', request => {
        const path = new URL(request.url()).pathname;
        const corrupt = failure === 'images' ? path.startsWith('/assets/stage/tex/') && path.endsWith('.avif')
          : path === '/assets/stage/tex/road_agg_c.avif';
        if (!corrupt) return request.continue();
        // Preserve the length so the transport succeeds and the decoder fails.
        return request.respond({ status: 200, contentType: 'image/avif', body: Buffer.alloc(statSync('public' + path).size) });
      });
    }
    await page.evaluateOnNewDocument(mode => {
      Object.defineProperty(navigator, 'deviceMemory', {get: () => mode === 'small' ? 2 : 8});
      const request = GPUAdapter.prototype.requestDevice;
      GPUAdapter.prototype.requestDevice = function (options) {
        const requiredFeatures = options.requiredFeatures.filter(f => !['texture-compression-bc', 'timestamp-query', 'shader-f16', 'subgroups'].includes(f));
        return request.call(this, { ...options, requiredFeatures, requiredLimits: { ...options.requiredLimits, maxSampledTexturesPerShaderStage: 24 } });
      };
      GPU.prototype.getPreferredCanvasFormat = () => 'rgba8unorm';
      const gpu = GPUDevice.prototype;
      const pipeline = gpu.createRenderPipelineAsync;
      gpu.createRenderPipelineAsync = function (desc) {
        const entry = desc.fragment?.entryPoint;
        if ((mode === 'pipeline' && entry === 'road_fs') ||
            (mode === 'basic' && (entry === 'road_fs' || entry === 'road_mobile'))) {
          return Promise.reject(new Error('Simulated road pipeline failure'));
        }
        return pipeline.call(this, desc);
      };
      const shader = gpu.createShaderModule;
      gpu.createShaderModule = function (desc) {
        if (mode === 'white' && desc.label === 'ground') {
          desc = { ...desc, code: desc.code.replace(/@fragment fn road_fs\([\s\S]*?\}/,
            '@fragment fn road_fs(i: RoadIn) -> @location(0) vec4f { return vec4f(1.); }') };
        }
        return shader.call(this, desc);
      };
    }, failure);
    await page.goto(url + '/?cam=chase' + (failure === 'images' ? '&renderInfo=1' : ''), { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__ready || window.__fail, { timeout: 150000 });
    assert.equal(await page.evaluate(() => window.__fail), undefined);
    await page.waitForSelector('.menu .item', { visible: true });
    const start = await page.evaluateHandle(() => [...document.querySelectorAll('.menu button')].find(b => b.innerText.includes('发车去吃饭')));
    await start.asElement().tap();
    await page.waitForFunction(() => __app.game.phase === 'countdown');
    if (failure === 'white') {
      await page.waitForFunction(() => __app.scene.parts.get('ground')?.reduced, { timeout: 15000 });
    }
    await page.waitForFunction(() => __app.game.phase === 'drive');
    const actual = await page.evaluate(() => {
      const scene = __app.scene, ground = scene.parts.get('ground');
      return [scene.R.mobilePicture, !!scene.R.film && scene.R.useFilm, ground?.ready, ground?.basic, ground?.reduced, ground?.triangles > 0,
        scene.R.worldOnly, scene.R.directWorld, scene.missing];
    });
    assert.deepEqual(actual, [true, true, true, failure === 'basic', ['basic','white','pipeline'].includes(failure), true, false, false, []]);
    assert.ok(maps.has('stage/tex/noise.avif') && maps.has('stage/tex/road_agg_n.avif'));
    assert.equal(maps.has('mobile/stage/tex/road_agg_c.avif'), failure === 'small');
    assert.equal(maps.has('mobile/stage/surfaces.pack'), !!brokenMaps);
    assert.equal(await page.evaluate(() => __app.scene.parts.get('ground').recoveredMaps.length), brokenMaps);
    assert.equal(await page.evaluate(() => document.body.innerText.includes('R3 ·')), failure === 'images');
    assert.equal(await page.evaluate(() => __app.scene.R.film.quality), failure === 'small' ? 0 : 1);
    {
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
    if (failure === 'none') {
      // Replay a recorded side impact on the wet road. Include the frame
      // where the detached parts and airborne fragments enter the view.
      const hit = await page.evaluate(async () => {
        const a = __app, s = a.scene, r = s.R, g = a.game;
        s.parts.get('probes').options.mirror = true;
        await a.damaged;
        g.t0 = 0;
        g.demo(377);
        for (let j = 0; j < 90; j++) {
          if (j === 52) g.strike('front:18:.55,right:13:.32');
          g.update(1/60);
        }
        g.replay();
        g.watch = 'chase';
        g.playT = .85;
        g.cams.jump();
        let invalid = 0;
        for (let j = 0; j < 12; j++) {
          g.update(1/60);
          a.time += 1/60;
          s.draw(g, g.hud, a.settings, a.time, 1/60);
          await s.done();
          if (j !== 3 && j !== 9) continue;
          const {data} = await r.read(r.hdr);
          for (let p = 0; p < data.length; p += 4) {
            // Half-float exponents of all ones denote NaN or infinity.
            if ((data[p] & 0x7c00) === 0x7c00 || (data[p+1] & 0x7c00) === 0x7c00 ||
                (data[p+2] & 0x7c00) === 0x7c00) invalid++;
          }
        }
        return { phase: g.phase, bursts: g.damage.state.bursts.length, invalid };
      });
      assert.equal(hit.phase, 'replay');
      assert.ok(hit.bursts > 0);
      assert.equal(hit.invalid, 0, 'Non-finite pixels during impact replay');
      console.log('PASS impact replay', hit);
    }
    assert.deepEqual(errors, []);
    console.log('PASS mobile ground', failure);
    await context.close();
  }
} finally {
  await session?.close();
  await server.close();
}
