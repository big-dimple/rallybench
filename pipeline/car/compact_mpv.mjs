/** Build the wide-body rally hatch from the localized master packs.
 * Node >=22.18. Keep the native rig, UVs, all LODs and damage subdivision IDs.
 * Regenerate with python pipeline/car/compact_mpv.py, python pipeline/car/mpv_finish.py, then node pipeline/car/compact_mpv.mjs.
 */
import fs from 'node:fs';
import { fitBadge } from './mpv_badge.mjs';
import { mpvFrame, mpvPoint, HUB_Z, LIFT, TYRE_SCALE } from '../../src/world/mpv.ts';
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
  if (extra) {
    // Reserve space inside the same quantization box for the roof bar and skid plate.
    max[2]=Math.max(max[2],1.89-LIFT);
    min[2] = Math.min(.13,min[2]);
    max[1] = Math.max(2.145,max[1]);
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
// Retain the baked spokes, mud and sidewalls. Thicken the sidewall inside the
// new tyre radius without moving the contact patch or the suspension pivots.
function rallyWheels(nodes, vb, ib) {
  const bytes = new DataView(vb.buffer, vb.byteOffset, vb.byteLength);
  function rim(r) {
    const t = Math.max(0, Math.min(1, (r-.205)/.108));
    return r * (1 - .055*(1-t*t*(3-2*t)));
  }
  for (const n of nodes.filter(n=>n.name.startsWith('wheel_'))) {
    const ids = new Set();
    for (const d of n.draws) for (const i of ib.subarray(d.first,d.first+d.count)) ids.add(i);
    // Widen towards the outer arch. Preserve clearance to the strut.
    const width = 1.47;
    if (n.pivot[0] < 0) n.lo[0] -= (width-1)*n.size[0];
    n.size[0] *= width;
    for (const id of ids) {
      const at = id*20;
      const [y,z] = [1,2].map(k=>n.lo[k]+n.size[k]*bytes.getUint16(at+2*k,true)/65535-n.pivot[k]);
      const r = Math.hypot(y,z), a = r ? y/r : 1, b = r ? z/r : 0;
      const radial = (rim(r+.00001)-rim(r-.00001))/.00002;
      const hoop = r ? rim(r)/r : radial;
      if (radial<=0) throw new Error('Folded sidewall');
      // Transform the tangent by the surface derivative, the normal by
      // its inverse transpose. Axial, radial and hoop form an orthogonal basis.
      function project([x,y,z], normal) {
        const along = (y*a+z*b)*(normal ? 1/radial : radial);
        const around = (z*a-y*b)*(normal ? 1/hoop : hoop);
        return [x*(normal ? 1/width : width),along*a-around*b,along*b+around*a];
      }
      const N=unpack(bytes.getInt16(at+8,true)/32767,bytes.getInt16(at+10,true)/32767);
      const T=unpack(bytes.getInt8(at+12)/127,bytes.getInt8(at+13)/127);
      encode(project(N,true),32767).forEach((v,k)=>bytes.setInt16(at+8+2*k,v,true));
      encode(project(T,false),127).forEach((v,k)=>bytes.setInt8(at+12+k,v));
      for (const k of [1,2]) {
        const p = n.pivot[k]+hoop*(k===1?y:z);
        bytes.setUint16(at+k*2,Math.round(65535*(p-n.lo[k])/n.size[k]),true);
      }
    }
  }
}

// Retire the donor model's separate chrome letters and engine insignia.
// They are two isolated groups on the tailgate, outside the paint surface.
// Check all three corners so a changed donor mesh cannot open a body seam.
function removeTailScripts(node, vb, ib, damage, broken) {
  const u = new Uint16Array(vb.buffer, vb.byteOffset, vb.byteLength/2);
  const tags = new Uint8Array(vb.length/20);
  for (let i=0; i<tags.length; i++) {
    const coord = k => node.lo[k] + node.size[k]*u[i*10+k]/65535;
    const x = Math.abs(coord(0)), y = coord(1), z = coord(2);
    if (x>.250 && x<.408 && y< -1.70 && z>.66 && z<.77) tags[i] = 1;
  }
  function compact(indices, first, count) {
    let end = first;
    for (let i=first; i<first+count; i+=3) {
      const a = tags[indices[i]] || 0, b = tags[indices[i+1]] || 0, c = tags[indices[i+2]] || 0;
      if (a !== b || b !== c) throw new Error('Tail script touches a body seam');
      if (a) continue;
      for (let k=0; k<3; k++) indices[end++] = indices[i+k];
    }
    indices.fill(0,end,first+count);
    return end-first;
  }
  for (const name of ['body_rest', 'body_far']) {
    const draw = node.draws.find(d=>d.name===name);
    const shell = damage.draws.find(d=>d.name===name).parts.find(r=>r[0]===damage.parts.indexOf('body'));
    const old = draw.count, hurt = shell[2];
    draw.count = compact(ib,draw.first,draw.count);
    shell[2] = compact(broken,shell[1],shell[2]);
    if (old-draw.count !== hurt-shell[2] || old===draw.count) throw new Error('Mismatched tail scripts in '+name);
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
    // Remove the four auxiliary lamps, their pod and the mounting cups
    // using the original part map, without re-indexing the fracture mesh.
    const omit = ['pod', 'spoiler', 'aux0', 'aux1', 'aux2', 'aux3'].map(part => damage.meta.parts.indexOf(part));
    if (omit.includes(-1)) throw new Error('Missing exterior part in damage map');
    p.meta.omitParts = omit;
    removeTailScripts(node, vb, ib, damage.meta, arrays.ib);
    for (const d of node.draws) {
      let end = d.first;
      for (let j=d.first;j<d.first+d.count;j+=3) {
        if (omit.includes(parts[ib[j]]) || d.name.startsWith('stickers')) continue;
        ib[end++]=ib[j]; ib[end++]=ib[j+1]; ib[end++]=ib[j+2];
      }
      // Keep the wheel draws intact when compacting the body.
      ib.fill(0,end,d.first+d.count);
      d.count=end-d.first;
    }
    for (const n of p.meta.nodes.slice(1)) {
      if(n.name.startsWith('wheel_')){
        for (let k=1;k<=2;k++) { n.lo[k]=n.pivot[k]+(n.lo[k]-n.pivot[k])*TYRE_SCALE; n.size[k]*=TYRE_SCALE; }
      }
      const dz=n.name.startsWith('flap_') ? .13-LIFT : HUB_Z-.325;
      n.lo[2]+=dz;n.pivot[2]+=dz;
    }
    rallyWheels(p.meta.nodes,vb,ib);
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
