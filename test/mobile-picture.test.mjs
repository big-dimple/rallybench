import test from 'node:test';
import assert from 'node:assert/strict';
import { canFull, isFull, toggleFull } from '../src/ui/fullscreen.ts';
import { washedOut } from '../src/render/pictureCheck.ts';

test('touch fullscreen is reversible, hides browser navigation and accepts system exit', async () => {
  const d = {
    fullscreenEnabled: true, fullscreenElement: null,
    documentElement: { requestFullscreen: opts => {
      assert.equal(opts.navigationUI, 'hide');
      d.fullscreenElement = d.documentElement;
    } },
    exitFullscreen() { this.fullscreenElement = null; },
  };
  assert.equal(canFull(d),true);
  assert.equal(await toggleFull(true,d),true);
  assert.equal(isFull(d),true);
  assert.equal(await toggleFull(true,d),true);
  assert.equal(isFull(d),false);
  d.fullscreenEnabled = false;
  assert.equal(canFull(d),false);
  d.fullscreenEnabled = true;
  d.documentElement.requestFullscreen = () => Promise.reject(new Error('permission denied'));
  assert.equal(await toggleFull(true,d),false);
  assert.equal(isFull(d),false);
});

test('legacy fullscreen is offered only if the user can also leave it', async () => {
  const d = { documentElement: { webkitRequestFullscreen() { d.webkitFullscreenElement = this; } } };
  assert.equal(canFull(d),false);
  d.webkitExitFullscreen = () => { d.webkitFullscreenElement = null; };
  assert.equal(canFull(d),true);
  assert.equal(await toggleFull(true,d),true);
  assert.equal(isFull(d),true);
  await toggleFull(true,d);
  assert.equal(isFull(d),false);
});

test('uniformly clipped output is distinguished from a bright sky, headlights and a single blown channel', () => {
  const pixels = new Uint8Array(12 * 256);
  assert.equal(washedOut(pixels),false);
  pixels.fill(253,0,6*256); // sky
  pixels.fill(255,9*256,11*256); // two bright lights
  assert.equal(washedOut(pixels),false);
  pixels.fill(244);
  for (let j=0;j<pixels.length;j+=4) pixels[j+3] = 0;
  assert.equal(washedOut(pixels),true);
  for (let j=0;j<pixels.length;j+=4) pixels[j+1] = 120;
  assert.equal(washedOut(pixels),false);
});

test('clipped trees, grey road and yellow verges are detected in both swap-chain formats', () => {
  const patches = [
    [224,224,224], [20,22,21], [254,254,254],
    [255,255,255], [253,253,253], [255,255,255],
    [253,254,170], [236,238,237], [247,246,156],
    [226,227,226], [236,238,237], [226,170,53],
  ];
  for (const bgra of [false,true]) {
    const pixels = new Uint8Array(12*256);
    patches.forEach(([r,g,b],i) => {
      for (let x=0; x<16; x++) pixels.set(bgra ? [b,g,r,255] : [r,g,b,255],256*i+x*4);
    });
    assert.equal(washedOut(pixels),true);
    pixels.fill(40,6*256,9*256); // road and shoulders back in shade
    assert.equal(washedOut(pixels),false);
  }
});
