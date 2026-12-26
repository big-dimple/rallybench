import test from 'node:test';
import assert from 'node:assert/strict';
import { lightLayers } from '../src/render/lightLayers.ts';
import { shortLight } from '../src/render/short.ts';

test('layered light keeps channel order, occlusion, signed coefficients and ground layers', () => {
  const words = new Uint32Array(48 * 3 * 7);
  for (let i=0; i<words.length; i++) {
    words[i] = ((8+i%8)<<27) | (((i*29)%512)<<18) | (((i*17)%512)<<9) | (i%512);
  }
  const packed = shortLight(words, [48,3,7]);
  const image = lightLayers(packed);
  assert.equal(image.length,72*3*7*4);
  for (const [i,w] of packed.entries()) {
    assert.equal(image[4*i+3],255);
    for (let j=0; j<3; j++) {
      const expected = ((w >>> (j*9)) & 511) * 2 ** ((w >>> 27)-24);
      const decoded = (image[i*4+j]/255)**2;
      assert.ok(Math.abs(expected-decoded) < .004);
    }
  }
  assert.deepEqual(lightLayers(new Uint32Array([0,0xffffffff])),
    new Uint8Array([0,0,0,255,255,255,255,255]));
});
