/** Five enamel inserts in a bevelled metal surround. Reuse the removed pod's
 * vertex and index slots so suspension, seam and dent indices stay stable. */
export function fitBadge(node, vb, ib, damage, arrays, encode) {
  const pod = damage.parts.indexOf('pod'), shell = damage.parts.indexOf('body');
  const {part, room, room_in} = arrays;
  const indices = [], data = new DataView(vb.buffer, vb.byteOffset, vb.byteLength);
  let next = 0;
  function vertex(p, normal, finish) {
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
    data.setUint16(at + 16, 65000 + finish * 85, true);
    data.setUint16(at + 18, 65535, true);
    part[id] = shell;
    room[id] = room_in[id] = 170;
    indices.push(id);
  }
  function face(a, b, c, finish, side) {
    const u = b.map((v, i) => v-a[i]), v = c.map((q, i) => q-a[i]);
    const n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
    if (side*n[1] < 0) { face(a, c, b, finish, side); return; }
    for (const p of [a, b, c]) vertex(p, n, finish);
  }
  // The outer blades sweep up, the two inner ones and the keystone form
  // the point. Each piece has a dark return, a polished double chamfer,
  // an inset gasket, and a convex ruby face with a raised longitudinal ridge.
  const pieces = [
    [[-16,-3], [0,5], [16,-3], [0,-48]],
    ...[-1,1].flatMap(sign => [
      [[18,-4],[83,26],[55,-27],[3,-49]],
      [[87,28],[158,57],[125,1],[60,-25]],
    ].map(wing => wing.map(([x,z]) => [sign*x,z])))
  ];
  for (const side of [1,-1]) {
    const scale = side === 1 ? .001 : .000685;
    const anchor = side === 1 ? 1.95 : 2.014, centre = side === 1 ? .611 : .846;
    for (const poly of pieces) {
      const [x,z] = [0,1].map(k => poly.reduce((s,p)=>s+p[k],0) / poly.length);
      const point = (a,b,y) => [scale*a, side*(anchor + (y - 3.1*(a/158)**2)*scale), centre+scale*b];
      const ring = (factor,y) => poly.map(([a,b]) => point(x+(a-x)*factor, z+(b-z)*factor,y));
      const bands = [[1,-28],[1,6],[.977,9],[.906,10],[.862,8.9],[.818,11.2]];
      const paint = [0,1,2,0,3];
      let outer = ring(...bands[0]);
      for (let k=0;k<paint.length;k++) {
        const inner = ring(...bands[k+1]);
        for (let i=0;i<4;i++) {
          const j=(i+1)%4;
          face(outer[i],inner[i],inner[j],paint[k],side);
          face(outer[i],inner[j],outer[j],paint[k],side);
        }
        outer=inner;
      }
      for (let i=0;i<4;i++) {
        face(outer[i],outer[(i+1)%4],point(x,z,14.3),i===0 ? 4 : i===2 ? 6 : 5,side);
      }
    }
  }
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
