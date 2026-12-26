/** Five enamel inserts in a bevelled metal surround. Reuse the removed pod's
 * vertex and index slots so suspension, seam and dent indices stay stable. */
export function fitBadge(node, vb, ib, damage, arrays, encode) {
  const pod = damage.parts.indexOf('pod'), shell = damage.parts.indexOf('body');
  const {part, room, room_in} = arrays;
  const indices = [], data = new DataView(vb.buffer, vb.byteOffset, vb.byteLength);
  let next = 0;
  function vertex(p, normal, red) {
    while (next < vb.length / 20 && part[next] !== pod) next++;
    if (next >= vb.length / 20) throw new Error('No spare pod vertex');
    const id = next++, at = id * 20;
    for (let k = 0; k < 3; k++) {
      const q = (p[k] - node.lo[k]) / node.size[k];
      if (q < 0 || q > 1) throw new Error('Badge outside body bounds');
      data.setUint16(at + k*2, Math.round(q * 65535), true);
    }
    data.setUint16(at + 6, 0, true);
    const n = encode(normal, 32767);
    data.setInt16(at + 8, n[0], true);
    data.setInt16(at + 10, n[1], true);
    const t = encode([normal[1], -normal[0], 0], 127);
    data.setInt8(at + 12, t[0]);
    data.setInt8(at + 13, t[1]);
    data.setInt8(at + 14, 127);
    data.setInt8(at + 15, shell);
    // Reserved top edge of the UV atlas. See van_trim in car.wgsl.
    data.setUint16(at + 16, red ? 65535 : 65000, true);
    data.setUint16(at + 18, 65535, true);
    part[id] = shell;
    room[id] = room_in[id] = 170;
    indices.push(id);
  }
  function face(a, b, c, red) {
    const u = b.map((v, i) => v-a[i]), v = c.map((q, i) => q-a[i]);
    const n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
    if (n[1] < 0) { face(a, c, b, red); return; }
    for (const p of [a, b, c]) vertex(p, n, red);
  }
  // X and height are in millimetres from the centre of the grille.
  function insert(points) {
    const [x, z] = [0, 1].map(k => points.reduce((s, p) => s + p[k], 0) / points.length);
    const ring = (scale, y) => points.map(([a, b]) =>
      [(x+(a-x)*scale)/1000, y, .61+(z+(b-z)*scale)/1000]);
    const base = ring(1, 1.935), edge = ring(.987, 1.967), inner = ring(.898, 1.970);
    for (let i = 0; i < points.length; i++) {
      const j = (i+1) % points.length;
      for (const [a, b] of [[base, edge], [edge, inner]]) {
        face(a[i], b[i], b[j], false);
        face(a[i], b[j], a[j], false);
      }
      face(inner[i], inner[j], [x/1000, 1.9725, .61+z/1000], true);
    }
  }
  for (const sign of [-1, 1]) {
    for (const wing of [
      [[61,20], [131,55], [103,2], [37,-30]],
      [[3,-6], [57,18], [33,-31], [10,-42]],
    ]) insert(wing.map(([x,z]) => [sign*x, z]));
  }
  insert([[0,-9], [7,-40], [0,-48], [-7,-40]]);
  for (const name of ['body', 'body_far']) {
    const draw = node.draws.find(d => d.name === name);
    const cap = Math.min(...node.draws.filter(d => d.first > draw.first).map(d => d.first), ib.length);
    if (draw.first + draw.count + indices.length > cap) throw new Error('No room in ' + name);
    ib.set(indices, draw.first + draw.count);
    draw.count += indices.length;
    const group = damage.draws.find(d => d.name === name).parts.find(r => r[0] === pod);
    if (group[2] < indices.length) throw new Error('No room in damaged ' + name);
    arrays.ib.set(indices, group[1]);
    group[0] = shell;
    group[2] = indices.length;
  }
}
