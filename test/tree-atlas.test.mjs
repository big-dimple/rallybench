import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsePack } from '../src/core/pack.ts';
import { treeAtlasData } from '../src/render/treeAtlas.ts';

const asset = name => readFileSync(new URL('../public/assets/' + name, import.meta.url));
const { impostors, impostorPage, impostorPages } = parsePack(asset('veg/veg.pack')).meta;

// AVIF spatial extents include all the stacked array layers.
function pageSize(folder, name) {
  const bytes = asset(folder + 'veg/imp_' + name + '.avif');
  const offset = bytes.indexOf('ispe');
  assert.ok(offset > 0);
  return { width: bytes.readUInt32BE(offset+8), height: bytes.readUInt32BE(offset+12) / impostorPages };
}

for (const folder of ['', 'mobile/']) {
  test((folder || 'desktop/') + 'all eight views of each tree stay inside the correct atlas page', () => {
    const size = pageSize(folder, 'base');
    assert.deepEqual(pageSize(folder, 'nrm'), size);
    assert.deepEqual(pageSize(folder, 'ao'), size);
    const data = treeAtlasData(impostors, impostorPage, size);
    assert.ok(impostors.length > 0);
    for (const [index,m] of impostors.entries()) {
      const start = index*16;
      const [x,y,w,h] = data.subarray(start,start+4);
      assert.ok(x >= 0 && y >= 0 && x+w <= size.width && y+h <= size.height, m.name);
      assert.deepEqual(data.slice(start+4,start+16),
        new Float32Array([...m.lo,m.page,...m.size,m.azimuth0 ?? 0,...m.center,m.radius]));
      for (let k=0; k<8; k++) {
        const u = ((k & 3)+.5)/4, v = ((k >> 2)+.5)/2;
        assert.equal((x+u*w)/size.width, (m.x+u*m.w)/impostorPage, m.name);
        assert.equal((y+v*h)/size.height, (m.y+v*m.h)/impostorPage, m.name);
      }
    }
  });
}
