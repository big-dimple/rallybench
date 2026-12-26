/** Run with node --test test/mpv.test.mjs after rebaking the car. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { closeUp, roadVersion } from '../src/core/vehicleFiles.ts';
import { parsePack } from '../src/core/pack.ts';
import { Loading, partOf } from '../src/app/loading.ts';
import { plateLines } from '../src/render/plate.ts';
import { HUB_Z, LIFT, TYRE_SCALE, mpvFrame, mpvPoint } from '../src/world/mpv.ts';

const assets = new URL('../public/assets/', import.meta.url);

test('the file queue and both exterior renderers share the displayed car name', async () => {
  const name = '五菱审车';
  for (const file of ['mpv/exterior.pack', 'mpv/road/driver.pack', 'car/hurt.pack']) {
    assert.equal(partOf(file), name);
  }
  const steps = [];
  const loader = new Loading((_, step) => steps.push(step));
  await loader.run(name, 1, () => Promise.resolve());
  assert.ok(steps.includes(name));
  assert.equal(steps.includes('面包车'), false);
});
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

test('raised body, guards and off-road tyres keep their contact patch and suspension travel', async () => {
  const original = pack('car', 'exterior'), car = pack('mpv', 'exterior');
  const [body, ...gear] = car.meta.nodes, [base, ...originalGear] = original.meta.nodes;
  for (const [i,node] of gear.entries()) {
    const old = originalGear[i];
    const dz = node.name.startsWith('flap_') ? .13-LIFT : HUB_Z-.325;
    assert.deepEqual(node.draws, old.draws);
    assert.deepEqual(node.pivot, [old.pivot[0],old.pivot[1],old.pivot[2]+dz]);
    if (!node.name.startsWith('wheel_')) {
      assert.deepEqual(node.size,old.size);
      assert.deepEqual(node.lo,[old.lo[0],old.lo[1],old.lo[2]+dz]);
      continue;
    }
    assert.equal(node.size[0],old.size[0]*1.47);
    for (const k of [1,2]) {
      assert.equal(node.size[k],old.size[k]*TYRE_SCALE);
      const lo = old.pivot[k]+(old.lo[k]-old.pivot[k])*TYRE_SCALE;
      assert.equal(node.lo[k],k===2 ? lo+dz : lo);
    }
    assert.ok(Math.abs(node.pivot[2]+LIFT-.325*TYRE_SCALE) < 1e-6);
  }
  assert.ok(body.size[0] > base.size[0] + .05);
  assert.equal(body.lo[1], base.lo[1]);
  const [,hatch,roof] = mpvPoint([0,-1.31,1.40]);
  assert.ok(hatch < -1.42 && hatch > -1.44 && roof > 1.44 && roof < 1.45);
  for (const p of [[0, .58, .83], [0, .34, 1.29], [0, -1.2, .28]]) {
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

test('the radiator screen, surround and folded vanes share the body in every draw', async () => {
  const car = pack('mpv', 'exterior'), damage = pack('mpv', 'hurt');
  const vb = await car.bytes('vb'), words = new Uint16Array(vb.buffer, vb.byteOffset, vb.byteLength / 2);
  const parts = await damage.get('part'), whole = await car.get('ib'), dent = await damage.get('ib');
  const shell = damage.meta.parts.indexOf('body');
  const grille = i => i < vb.length / 20 && words[i*10+9] === 65535
    && words[i*10+8] >= 64064 && words[i*10+8] < 65000 && parts[i] === shell
    && car.meta.nodes[0].lo[1] + car.meta.nodes[0].size[1]*words[i*10+1]/65535 > 1.90;
  let near;
  for (const name of ['body', 'body_far']) {
    const draw = car.meta.nodes[0].draws.find(d => d.name === name);
    const ids = Array.from(whole.subarray(draw.first, draw.first + draw.count).filter(grille)).sort((a,b) => a-b);
    assert.deepEqual(new Set(ids.map(i => (words[i*10+8] - 64000) / 64)), new Set([1,2,3,4,5,6]));
    const {lo,size} = car.meta.nodes[0];
    assert.ok(ids.every(i => parts[i] === shell && lo[1] + size[1]*words[i*10+1]/65535 > 1.90));
    if (near) assert.deepEqual(ids, near);
    near = ids;
    const ranges = damage.meta.draws.find(d => d.name === name).parts;
    const damaged = ranges.filter(([p]) => p === shell).flatMap(([,first,count]) =>
      Array.from(dent.subarray(first, first+count).filter(grille)));
    assert.deepEqual(damaged.sort((a,b) => a-b), ids);
  }
});

test('nameplates face the reader at both ends and stay with their own damaged panels', async () => {
  const car = pack('mpv','exterior'), damage = pack('mpv','hurt');
  const vb = await car.bytes('vb'), ib = await car.get('ib'), hurt = await damage.get('ib');
  const words = new Uint16Array(vb.buffer,vb.byteOffset,vb.byteLength/2);
  const parts = await damage.get('part'), node = car.meta.nodes[0];
  const plate = id => id < vb.length/20 && vb[id*20+14] === 0;
  const point = (id,k) => node.lo[k] + node.size[k]*words[id*10+k]/65535;
  let near;
  for (const name of ['body','body_far']) {
    const draw = node.draws.find(d => d.name === name);
    const faces = ib.slice(draw.first,draw.first+draw.count).filter(plate).sort();
    assert.equal(faces.length, 36);
    if (near) assert.deepEqual(faces, near);
    near = faces;
    const ranges = damage.meta.draws.find(d => d.name === name).parts;
    for (const [side,panel,z] of [[1,'bumperF',.471],[-1,'body',.698]]) {
      const part = damage.meta.parts.indexOf(panel);
      const ids = Array.from(faces.filter(i => side * point(i,1) > 1.78));
      assert.equal(ids.length, 18);
      for (const id of ids) {
        assert.equal(parts[id],part);
        assert.ok(Math.abs(words[id*10+8]/65535 - (.5 - side * .4 * point(id,0)/.238)) < .0002);
        assert.ok(Math.abs(words[id*10+9]/65535 - (.5 - .4 * (point(id,2)-z)/.061)) < .0002);
      }
      const damaged = ranges.filter(r => r[0] === part).flatMap(([,start,count]) =>
        Array.from(hurt.subarray(start,start+count).filter(plate)));
      assert.deepEqual(damaged.sort((a,b) => a-b),ids);
    }
  }
});

test('a nickname keeps whole Han characters and accented letters on one or two rows', () => {
  const measure = s => Array.from(s).reduce((w,c) => w + (/\p{M}/u.test(c) ? 0 : /\p{Script=Han}/u.test(c) ? 2 : 1),0);
  assert.deepEqual(plateLines('沪A-86老王',measure,16),['沪A-86老王']);
  assert.deepEqual(plateLines('淀山湖土菜馆今晚红烧肉给我留一块',measure,16),['淀山湖土菜馆今晚','红烧肉给我留一块']);
  assert.deepEqual(plateLines('阿Q\u0301小王',measure,5),['阿Q\u0301','小王']);
});
