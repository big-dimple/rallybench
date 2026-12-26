/** Build the higher-roof family rally car from the localized master packs.
 * Node >=22.18. Keep the native rig, UVs, all LODs and damage subdivision IDs.
 * Regenerate with python pipeline/car/compact_mpv.py, python pipeline/car/mpv_finish.py, then node pipeline/car/compact_mpv.mjs.
 */
import fs from 'node:fs';
import { fitBadge } from './mpv_badge.mjs';
import { mpvFrame, mpvPoint } from '../../src/world/mpv.ts';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { MeshoptEncoder } from 'meshoptimizer';
import { parsePack } from '../../src/core/pack.ts';
const assets = path.resolve(import.meta.dirname, '../../public/assets');
const src = path.join(assets,'car'), dst = path.join(assets,'mpv');
fs.mkdirSync(dst,{recursive:true});
await MeshoptEncoder.ready;
const load = name => parsePack(new Uint8Array(fs.readFileSync(path.join(src, name + '.pack'))), name);
async function save(name, pack, replace) {
  const chunks = [], arrays = {};
  let offset = 0;
  for (const [key, old] of Object.entries(pack.entries)) {
    const entry = {...old, offset};
    let raw = replace[key] ?? await pack.bytes(key);
    entry.rawBytes = raw.byteLength;
    if (entry.codec === 'mvgz') {
      entry.count = raw.byteLength / entry.stride;
      raw = MeshoptEncoder.encodeVertexBuffer(raw, entry.count, entry.stride);
    } else if (entry.codec === 'migz') {
      entry.count = raw.byteLength / entry.stride;
      raw = MeshoptEncoder.encodeIndexBuffer(raw, entry.count, entry.stride);
    }
    const bytes = entry.codec === 'raw' ? raw : gzipSync(raw, {level: 9});
    entry.bytes = bytes.byteLength;
    arrays[key] = entry;
    chunks.push(bytes);
    offset += bytes.length;
  }
  const header = Buffer.from(JSON.stringify({meta:pack.meta, arrays}));
  const prefix = Buffer.alloc(8);
  prefix.write('VPK1'); prefix.writeUInt32LE(header.length,4);
  const out = Buffer.concat([prefix,header,...chunks]);
  fs.writeFileSync(path.join(dst,name+'.pack'),out);
  console.log(name,out.length);
}

// Octahedral encoding matches car.wgsl and the packed vertex format.
function unpack(x, y) {
  const z = 1 - Math.abs(x) - Math.abs(y);
  return [x + (x < 0 ? -1 : 1) * Math.min(z, 0), y + (y < 0 ? -1 : 1) * Math.min(z, 0), z];
}
function encode([x, y, z], max) {
  const scale = Math.abs(x) + Math.abs(y) + Math.abs(z);
  if (!scale) throw new Error('Degenerate vertex basis');
  const fold = (a, b) => z >= 0 ? a / scale : (a < 0 ? -1 : 1) * (1 - Math.abs(b) / scale);
  return [Math.round(fold(x, y) * max), Math.round(fold(y, x) * max)];
}

function remap(node, vb, ib, extra) {
  const seen = new Set();
  for (const d of node.draws) for (let j = d.first; j < d.first + d.count; j++) seen.add(ib[j]);
  // The damage pack fills the back of the shell with faces only exposed
  // when panels tear away. They share the exterior body's quantization box.
  const bytes = extra ? Buffer.concat([vb, extra]) : vb;
  for (let i = vb.length / 20; i < bytes.length / 20; i++) seen.add(i);
  const words = new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
  const normals = new Int16Array(bytes.buffer, bytes.byteOffset, words.length);
  const tangents = new Int8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const points = new Map(), min = [9, 9, 9], max = [-9, -9, -9];
  for (const id of seen) {
    const offset = id * 10;
    const q = node.lo.map((v, k) => v + node.size[k] * words[offset + k] / 65535);
    const p = mpvPoint(q);
    points.set(id, p);
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], p[k]);
      max[k] = Math.max(max[k], p[k]);
    }
    if (p.every((v, k) => v === q[k])) continue;
    const frame = mpvFrame(q), n = offset + 4, t = offset * 2 + 12;
    const normal = unpack(normals[n] / 32767, normals[n+1] / 32767);
    const tangent = unpack(tangents[t] / 127, tangents[t+1] / 127);
    normals.set(encode(frame.normal(normal), 32767), n);
    tangents.set(encode(frame.tangent(tangent), 127), t);
  }
  node.lo = min;
  node.size = max.map((x, k) => x - min[k]);
  for (const [id, p] of points) for (let k = 0; k < 3; k++) {
    words[id*10+k] = Math.round((p[k] - min[k]) * 65535 / node.size[k]);
  }
  if (extra) {
    vb.set(bytes.subarray(0, vb.length));
    extra.set(bytes.subarray(vb.length));
  }
}
const damage = load('hurt');
const arrays = await damage.all('extra', 'part', 'room', 'room_in', 'ib');
const {part: parts, extra} = arrays;
for (const name of ['exterior','cabin']) {
  const p=load(name), vb=await p.bytes('vb'), ib=await p.get('ib'), node=p.meta.nodes.find(n=>n.name==='body');
  if (!node || p.entry('vb').stride !== 20) throw new Error('Unexpected body layout in ' + name);
  remap(node, vb, ib, name === 'exterior' ? extra : null);
  if (name==='exterior') {
    // Remove the four auxiliary lamps, their pod, the mounting cups and rally wing
    // using the original part map, without re-indexing the fracture mesh.
    const omit = ['pod', 'spoiler', 'aux0', 'aux1', 'aux2', 'aux3'].map(part => damage.meta.parts.indexOf(part));
    if (omit.includes(-1)) throw new Error('Missing exterior part in damage map');
    p.meta.omitParts = omit;
    for (const d of node.draws) {
      let end = d.first;
      for (let j=d.first;j<d.first+d.count;j+=3) {
        if (omit.includes(parts[ib[j]]) || d.name.startsWith('stickers')) continue;
        ib[end++]=ib[j]; ib[end++]=ib[j+1]; ib[end++]=ib[j+2];
      }
      // Keep the old buffer offsets, including other LOD and wheel draws.
      ib.fill(0,end,d.first+d.count);
      d.count=end-d.first;
    }
    fitBadge(node, vb, ib, damage.meta, arrays, encode);
  }
  await save(name,p,{vb,ib:new Uint8Array(ib.buffer)});
}
await save('hurt', damage, {...arrays, ib: new Uint8Array(arrays.ib.buffer)});
// Keep all 23 poses and grip targets intact, including fabric and glove normals.
for (const file of ['wheel.pack','under.pack','driver.pack','pano.pack']) fs.copyFileSync(path.join(src,file),path.join(dst,file));
console.log('mpv bytes',fs.readdirSync(dst).reduce((s,n)=>s+fs.statSync(path.join(dst,n)).size,0));

// Re-index the artist's existing exterior-view driver. Keep the skeleton,
// vertex weights, visor and gloves. The 23 close-up poses stay in driver.pack.
const driver = load('driver');
const sv = await driver.bytes('vb'), si = await driver.get('ib');
const index = new Map(), faces = [];
for (const node of driver.meta.nodes) {
  node.draws = node.draws.filter(d => d.lod === 1);
  if (!node.draws.length) throw Error('No road mesh for ' + node.name);
  for (const d of node.draws) {
    const start = d.first;
    d.first = faces.length; d.lod = 0;
    for (const id of si.subarray(start, start + d.count)) {
      if (!index.has(id)) index.set(id, index.size);
      faces.push(index.get(id));
    }
  }
}
const vertices = new Uint8Array(index.size * 20);
for (const [id,k] of index) vertices.set(sv.subarray(id * 20, id * 20 + 20), k * 20);
delete driver.meta.morph;
delete driver.entries.morph_pos;
delete driver.entries.morph_nrm;
driver.entries.vb.shape = [index.size, 20];
driver.entries.ib.shape = [faces.length];
fs.mkdirSync(path.join(dst,'road'), {recursive:true});
await save('road/driver', driver, {vb:vertices, ib:new Uint8Array(Uint32Array.from(faces).buffer)});
