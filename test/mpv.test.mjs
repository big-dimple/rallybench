/** Run with node --test test/mpv.test.mjs after rebaking the car. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { closeUp, roadVersion } from '../src/core/vehicleFiles.ts';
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
  const names = list('mpv').filter(n => n !== 'road');
  assert.deepEqual(names, list('car'));
  // Spend the image budget on what the driver sees. The large directional
  // light maps have much lower spatial detail than the instrument lettering.
  const lighting = names.filter(name => /_(prt|ind|fill)/.test(name));
  assert.ok(bytes('mpv', lighting) * 3 < bytes('car', lighting));
  const road = list('mpv/road');
  const deferred = names.filter(n => closeUp('mpv/'+n));
  assert.deepEqual(road, deferred);
  assert.equal(roadVersion('mpv/exterior.pack'), 'mpv/exterior.pack');
  assert.equal(roadVersion('mpv/driver.pack'), 'mpv/road/driver.pack');
  assert.equal(roadVersion('mpv/cabin.pack'), 'mpv/cabin.pack');
  assert.ok(bytes('mpv', names) + bytes('mpv/road', road) < 41_000_000);
  assert.ok(bytes('mpv', deferred) - bytes('mpv/road', road) > 20_000_000);
  for (const name of ['cabin_base.avif', 'driver_base.avif', 'exterior_base.avif']) {
    const data = readFileSync(new URL('mpv/' + name, assets));
    const box = data.indexOf('ispe');
    assert.ok(box > 0);
    assert.deepEqual([data.readUInt32BE(box+8), data.readUInt32BE(box+12)], [4096,4096]);
  }
});

test('windshield and exterior views retain the original distant mesh, visor and skeleton', async () => {
  const full = pack('mpv','driver'), road = pack('mpv/road','driver');
  assert.deepEqual(Object.keys(road.entries),['vb','ib']);
  assert.equal(road.meta.morph, undefined);
  assert.deepEqual(road.meta.body, full.meta.body);
  const [a,b] = await Promise.all([full.all('vb','ib'),road.all('vb','ib')]);
  for (const [i, node] of full.meta.nodes.entries()) {
    const selected = node.draws.filter(d=>d.lod===1);
    assert.deepEqual(road.meta.nodes[i].draws.map(d=>d.name),selected.map(d=>d.name));
    for (const [j,d] of selected.entries()) {
      const lod = road.meta.nodes[i].draws[j];
      assert.equal(lod.count,d.count);
      // Meshopt can rotate the first corner of a triangle, never its winding.
      for(let k=0;k<d.count;k+=3) {
        const same = (shift) => {
          for (let corner=0;corner<3;corner++) {
            const src=20*a.ib[d.first+k+corner], dst=20*b.ib[lod.first+k+(corner+shift)%3];
            for(let l=0;l<20;l++) if(a.vb[src+l]!==b.vb[dst+l]) return false;
          }
          return true;
        };
        if (!same(0) && !same(1) && !same(2)) assert.fail(d.name+' changed at '+k);
      }
    }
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

test('both five-piece grille and tail badges survive the LOD switch and the damaged shell swap', async () => {
  const car = pack('mpv', 'exterior'), damage = pack('mpv', 'hurt');
  const vb = await car.bytes('vb'), words = new Uint16Array(vb.buffer);
  const indices = await car.get('ib'), broken = await damage.get('ib');
  const badge = id => id < vb.length/20 && words[id*10+9] === 65535 && words[id*10+8] >= 65000;
  for (const name of ['body', 'body_far']) {
    const draw = car.meta.nodes[0].draws.find(item => item.name === name);
    const ids = indices.slice(draw.first, draw.first + draw.count).filter(badge);
    // Five rings and four raised facets on each enamel insert.
    assert.equal(ids.length, 2 * 5 * 4 * 11 * 3);
    const tones = new Set(ids.map(id => words[id*10+8]));
    assert.equal(tones.size, 7);
    const back = ids.filter(id => words[id*10+1] < 32768);
    assert.equal(back.length, ids.length / 2);
    const parts = damage.meta.draws.find(item => item.name === name).parts;
    const dented = parts.filter(([part]) => part === 0).flatMap(([,start,n]) =>
      Array.from(broken.slice(start, start+n).filter(badge)));
    assert.deepEqual(dented.sort((a,b)=>a-b), Array.from(ids).sort((a,b)=>a-b));
  }
});
