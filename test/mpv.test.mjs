/** Run with node --test test/mpv.test.mjs after rebaking the car. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { parsePack } from '../src/core/pack.ts';
import { mpvFrame, mpvPoint } from '../src/world/mpv.ts';

const assets = new URL('../public/assets/', import.meta.url);
function pack(folder, name) {
  const url = new URL(folder + '/' + name + '.pack', assets);
  return parsePack(new Uint8Array(readFileSync(url)), url.pathname);
}

test('complete car with the full driver rig and 4K cockpit, compressed secondary maps', () => {
  const list = folder => readdirSync(new URL(folder + '/', assets)).sort();
  const size = (folder, name) => statSync(new URL(folder + '/' + name, assets)).size;
  const bytes = (folder, names) => names.reduce((sum, name) => sum + size(folder, name), 0);
  const names = list('mpv');
  assert.deepEqual(names, list('car'));
  // Spend the image budget on what the driver sees. The large directional
  // light maps have much lower spatial detail than the instrument lettering.
  const lighting = names.filter(name => /_(prt|ind|fill)/.test(name));
  assert.ok(bytes('mpv', lighting) * 3 < bytes('car', lighting));
  assert.ok(bytes('mpv', names) < 41_000_000);
  for (const name of ['cabin_base.avif', 'driver_base.avif', 'exterior_base.avif']) {
    const data = readFileSync(new URL('mpv/' + name, assets));
    const box = data.indexOf('ispe');
    assert.ok(box > 0);
    assert.deepEqual([data.readUInt32BE(box+8), data.readUInt32BE(box+12)], [4096,4096]);
  }
});

test('all 23 steering poses, gloves, fabric, skeleton and grip targets are bit-identical', () => {
  const original = readFileSync(new URL('car/driver.pack', assets));
  const driver = readFileSync(new URL('mpv/driver.pack', assets));
  assert.ok(driver.equals(original));
  assert.equal(parsePack(driver).meta.morph.angles.length, 23);
});

test('deformed glass stays perpendicular to its normal and preserves the original seams', async () => {
  const panes = JSON.parse(readFileSync(new URL('rain/panes.json', assets))).vertices;
  for (let k = 0; k < panes.length; k += 9) {
    const p = panes.slice(k, k + 3), n = panes.slice(k + 3, k + 6);
    if (!Math.hypot(...n)) continue;
    const t = [-n[1], n[0], 0], frame = mpvFrame(p);
    const a = frame.normal(n), b = frame.tangent(t);
    assert.ok(Math.abs(a.reduce((s,v,i) => s + v*b[i], 0)) < 1e-8);
    assert.ok(Math.abs(Math.hypot(...a)-1) < 1e-8);
  }
  // Exposed interior panels use the same coordinates as the regular body.
  function panel(folder) {
    const node = pack(folder, 'exterior').meta.nodes[0];
    return pack(folder, 'hurt').get('extra').then(bytes => {
      const u = new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
      return Array.from({length:u.length / 10}, (_,i) =>
        node.lo.map((lo,k) => lo + u[10*i+k] * node.size[k] / 65535));
    });
  }
  const src = await panel('car'), dst = await panel('mpv');
  assert.equal(src.length, dst.length);
  for (const [id,p] of src.entries()) {
    assert.ok(mpvPoint(p).every((x,k) => Math.abs(x - dst[id][k]) < .00004), 'seam ' + id);
  }
});

test('roof and tail change without moving the running gear or restoring removed parts at distance', async () => {
  const original = pack('car', 'exterior'), car = pack('mpv', 'exterior');
  const [body, ...gear] = car.meta.nodes, [base, ...originalGear] = original.meta.nodes;
  assert.deepEqual(gear, originalGear);
  assert.ok(body.size[2] > base.size[2] + .12);
  assert.ok(body.lo[1] < base.lo[1] - .1);
  for (const p of [[0, .58, .83], [.72, .34, 1.29], [-.7, -1.2, .28]]) {
    assert.deepEqual(mpvPoint(p), p);
  }
  const damage = pack('mpv', 'hurt'), parts = await damage.get('part'), omit = new Set(car.meta.omitParts);
  assert.deepEqual([...omit].map(i => damage.meta.parts[i]), ['pod', 'spoiler', 'aux0', 'aux1', 'aux2', 'aux3']);
  const indices = await car.get('ib'), count = car.entry('vb').rawBytes / 20;
  for (const draw of body.draws) {
    assert.equal(draw.count % 3, 0);
    if (/^(aux|stickers)/.test(draw.name)) assert.equal(draw.count, 0);
    for (let i = draw.first; i < draw.first + draw.count; ++i) {
      const id = indices[i];
      if (id >= count || id >= parts.length || omit.has(parts[id])) assert.fail(draw.name + ' vertex ' + id);
    }
  }
});

test('all five badge inserts survive the LOD switch and the damaged shell swap', async () => {
  const car = pack('mpv', 'exterior'), damage = pack('mpv', 'hurt');
  const vb = await car.bytes('vb'), words = new Uint16Array(vb.buffer);
  const indices = await car.get('ib'), broken = await damage.get('ib');
  const badge = id => id < vb.length/20 && words[id*10+9] === 65535 && words[id*10+8] >= 65000;
  for (const name of ['body', 'body_far']) {
    const draw = car.meta.nodes[0].draws.find(item => item.name === name);
    const ids = indices.slice(draw.first, draw.first + draw.count).filter(badge);
    // Four edges with a raised rim, two bevel triangles on each side and a face.
    assert.equal(ids.length, 5 * 4 * 5 * 3);
    const parts = damage.meta.draws.find(item => item.name === name).parts;
    const dented = parts.filter(([part]) => part === 0).flatMap(([,start,n]) =>
      Array.from(broken.slice(start, start+n).filter(badge)));
    assert.deepEqual(dented.sort((a,b)=>a-b), Array.from(ids).sort((a,b)=>a-b));
  }
});
