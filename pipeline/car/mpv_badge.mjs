import { LIFT } from '../../src/world/mpv.ts';

/** Five enamel inserts in a bevelled metal surround. Reuse the removed pod's
 * vertex and index slots so suspension, seam and dent indices stay stable. */
export function fitBadge(node, vb, ib, damage, arrays, encode) {
  const pod = damage.parts.indexOf('pod'), shell = damage.parts.indexOf('body');
  const {part, room, room_in} = arrays;
  const indices = [], data = new DataView(vb.buffer, vb.byteOffset, vb.byteLength);
  let next = 0, active = shell;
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
    const t = encode(normal[0] || normal[1] ? [normal[1], -normal[0], 0] : [1, 0, 0], 127);
    data.setInt8(at + 12, t[0]);
    data.setInt8(at + 13, t[1]);
    // Tangent handedness is always +/-1 on the original mesh. Zero marks the plate.
    data.setInt8(at + 14, finish === null ? 0 : 127);
    data.setInt8(at + 15, active);
    // Reserved top edge of the UV atlas. See van_trim in car.wgsl.
    data.setUint16(at + 16, finish === null ? Math.round(p[3]*65535) : finish < 0 ? 64000 - finish * 64 : 65000 + finish * 85, true);
    data.setUint16(at + 18, finish === null ? Math.round(p[4]*65535) : 65535, true);
    part[id] = active;
    room[id] = room_in[id] = 170;
    indices.push(id);
  }
  function face(a, b, c, finish, side) {
    const u = b.map((v, i) => v-a[i]), v = c.map((q, i) => q-a[i]);
    const n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
    const dot = Array.isArray(side) ? side.reduce((s,k,i)=>s+k*n[i],0) : side*n[1];
    if (dot < 0) { face(a, c, b, finish, side); return; }
    for (const p of [a, b, c]) vertex(p, n, finish);
  }
  // All profiles below are in millimetres. Mount the grille on the same
  // bow as the headlamps. Each section is swept from the centre to the lamp.
  // Negative finish IDs are reserved for the grille, positive ones for enamel.
  const mesh = -1, seal = -2, smoke = -3, nickel = -4, bright = -5, satin = -6;
  const bow = (x,z) => 1949 - .000096*x*x - .061*(z-550);
  const front = (x,z,depth) => [x*.001, (bow(x,z)+depth)*.001, z*.001];
  function sweep(sections, finishes) {
    for (let s=1; s<sections.length; s++) {
      const a=sections[s-1], b=sections[s];
      for (const [i,finish] of finishes.entries()) {
        face(a[i],b[i],b[i+1],finish,1);
        face(a[i],b[i+1],a[i+1],finish,1);
      }
    }
  }
  for (const side of [-1,1]) {
    // Rolled stainless rim, rubber reveal, recessed expanded-metal screen.
    const ribs = [[0,544,670],[80,544,670],[155,544,671],[230,545,671],
      [315,545,671],[391,545,671],[431,546,671],[442,550,670],[449,558,667],[452,569,662]];
    sweep(ribs.map(([x,lo,hi]) => {
      const f=(z,y)=>front(x*side,z,y);
      return [f(lo,-16),f(lo,3),f(lo+3,6),f(lo+7,6),f(lo+10,0),
        f(hi-12,0),f(hi-9,6),f(hi-5,7),f(hi-1,5),f(hi,-16)];
    }),[seal,nickel,smoke,seal,mesh,seal,satin,bright,smoke]);
    // Two folded vanes. The upper one carries a narrow sky reflection,
    // the lower one tapers to a point where it meets the central cradle.
    const blade = (stations,upper) => sweep(stations.map(([x,z,h])=>{
      const f=(t,y)=>front(x*side,z+t*h,y);
      return [f(-.52,-2),f(-.49,6),f(-.38,10),f(.12,11),f(.36,10),f(.49,6),f(.52,-2)];
    }),[seal,smoke,upper ? nickel : smoke,satin,bright,smoke]);
    blade([[84,605,15],[140,622,19],[186,634,21],[252,638,23],
      [328,638,24],[402,638,24],[449,638,23]],true);
    blade([[40,564,7],[95,577,11],[150,592,14],[218,596,15],
      [301,596,16],[399,596,16],[449,596,16]],false);
    // Black-chrome backing follows the outline of the five diamonds. Its
    // return buries the inner ends of the blades instead of crossing the logo.
    sweep([[0,554,630],[25,558,623],[68,577,642],[105,593,657],[131,629,660],[143,651,660]]
      .map(([x,lo,hi])=>[front(x*side,lo,-2),front(x*side,lo,13),
        front(x*side,lo+3,15),front(x*side,hi-3,15),front(x*side,hi,12),front(x*side,hi,-2)]),
      [seal,smoke,seal,smoke,seal]);
  }

  // Equal-width tooling around every stone, including the acute wing tips.
  // Inset each edge along its inward normal and intersect its two neighbours.
  function inset(poly, distance) {
    const wind = Math.sign(poly.reduce((s,[x,z],i)=>{
      const [a,b]=poly[(i+1)%4]; return s+x*b-z*a;
    },0));
    const normals=poly.map(([x,z],i)=>{
      const [a,b]=poly[(i+1)%4], k=wind/Math.hypot(a-x,b-z);
      return [(z-b)*k,(a-x)*k];
    });
    return poly.map(([x,z],i)=>{
      const [u,v]=normals[(i+3)%4], [a,b]=normals[i];
      const k=distance/(1+u*a+v*b);
      return [x+k*(a+u),z+k*(b+v)];
    });
  }
  const pieces = [
    [[0,15],[24,3],[0,-46],[-24,3]],
    ...[-1,1].flatMap(sign => [
      [[28,3],[85,27],[61,-19],[5,-45]],
      [[90,29],[155,55],[127,9],[66,-17]],
    ].map(wing => wing.map(([x,z]) => [sign*x,z])))
  ];
  for (const side of [1,-1]) {
    const scale = side === 1 ? .89 : .645;
    const point = (x,z,depth) => side===1
      ? front(x*scale,606+z*scale,15+depth*scale)
      : [x*scale*.001,-1.769-(depth-3.1*(x/155)**2)*scale*.001,.846+z*scale*.001];
    for (const poly of pieces) {
      const ring=(d,y)=>inset(poly,d).map(([a,b])=>point(a,b,y));
      const bands=[[0,-22],[0,2],[1.4,4],[3.3,4.8],[4.1,4.2],[5.1,5.6]];
      const paint=[0,1,2,0,3];
      let outer=ring(...bands[0]);
      for (let k=0;k<paint.length;k++) {
        const inner=ring(...bands[k+1]);
        for (let i=0;i<4;i++) {
          const j=(i+1)%4;
          face(outer[i],inner[i],inner[j],paint[k],side);
          face(outer[i],inner[j],outer[j],paint[k],side);
        }
        outer=inner;
      }
      const [x,z] = [0,1].map(k=>poly.reduce((s,p)=>s+p[k],0)/4);
      for (let i=0;i<4;i++) {
        face(outer[i],outer[(i+1)%4],point(x,z,7.7),i===0 ? 4 : i===2 ? 6 : 5,side);
      }
    }
  }
  // The lip and sill extensions are part of the matching removable panels.
  // Vertices come from the old lamps, so no seam or suspension ID changes.
  const groups = [[shell,0,indices.length]];
  const carbon = -7, red = -8;
  function panel(name, build) {
    active = damage.parts.indexOf(name);
    if (active < 0) throw new Error('Unknown attachment ' + name);
    const first = indices.length;
    build();
    groups.push([active,first,indices.length-first]);
  }
  function loft(rows, finishes, directions) {
    for (const row of rows) for (const p of row) p[2] -= LIFT;
    for (let i=1;i<rows.length;i++) {
      const a=rows[i-1],b=rows[i];
      for (const [j,mat] of finishes.entries()) {
        face(a[j],b[j],b[j+1],mat,directions[j]);
        face(a[j],b[j+1],a[j+1],mat,directions[j]);
      }
    }
  }
  const up=[0,0,1], down=[0,0,-1];
  // Tubular rock sliders and impact guards, bolted to their own panels.
  function tube(points,r,axis,mat=carbon) {
    const rows=points.map(([x,y,z])=>Array.from({length:9},(_,i)=>{
      const a=Math.PI*i/4,u=r*Math.cos(a),v=r*Math.sin(a);
      return axis===0?[x,y+u,z+v]:[x+u,y,z+v];
    }));
    const dirs=Array.from({length:8},(_,i)=>{
      const a=Math.PI*(i+.5)/4,u=Math.cos(a),v=Math.sin(a);
      return axis===0?[0,u,v]:[u,0,v];
    });
    loft(rows,Array(8).fill(mat),dirs);
  }
  panel('bumperF',()=>{
    const guard=[[-.81,1.938,.462],[-.63,2.027,.441],[-.398,2.066,.438],[0,2.092,.436],
      [.398,2.066,.438],[.63,2.027,.441],[.81,1.938,.462]];
    tube(guard,.044,0);
    for(const sign of [-1,1]){
      const v=(x,y,z)=>[sign*x,y,z];
      const rows=[[0,2.036],[.23,2.03],[.42,2.015],[.49,1.985]].map(([x,y])=>[
        v(x,y,.457),v(x,y+.023,.434),v(x,y+.006,.365),v(x,y-.105,.307),v(x,y-.30,.30)]);
      loft(rows,[smoke,satin,smoke,carbon],[up,[0,1,0],[0,1,0],down]);
      const end=[[.77,1.949],[.84,1.87],[.926,1.74],[.945,1.66]].map(([x,y])=>[
        v(x-.05,y-.035,.522),v(x,y,.482),v(x,y-.017,.396),v(x-.054,y-.046,.358)]);
      loft(end,[smoke,carbon,smoke],[up,[sign,1,0],down]);
    }
  });
  for (const sign of [-1,1]) {
    panel(sign<0?'skirtL':'skirtR',()=>{
      tube([[.79*sign,-.77,.368],[.934*sign,-.60,.343],[.934*sign,.62,.343],[.79*sign,.765,.368]],.036,1);
    });
  }
  panel('body',()=>{
    for(const sign of [-1,1]){
      // Roof rails with low returns into the factory rain gutters.
      tube([[.558*sign,-1.24,1.595],[.558*sign,-1.12,1.745],[.558*sign,.012,1.76],[.558*sign,.16,1.60]],.025,1);
    }
    for(const y of [-.99,-.27]) tube([[-.567,y,1.782],[.567,y,1.782]],.023,0);
    const bars=[[-.545,-.20,1.755],[.545,-.20,1.755]];
    loft(bars.map(([x,y,z])=>[[x,y-.06,z+.085],[x,y+.020,z+.085],[x,y+.04,z+.066],[x,y+.04,z+.012],[x,y+.015,z],[x,y-.06,z]]),
      [carbon,smoke,carbon,smoke,carbon],[up,[0,1,0],[0,1,0],[0,1,0],down]);
    for(let i=0;i<12;i++){
      const x=-.477+i*.0867;
      loft([x-.034,x+.034].map(u=>[[u,-.159,1.814],[u,-.154,1.808],[u,-.154,1.783],[u,-.16,1.778]]),
        [smoke,bright,smoke],[up,[0,1,0],down]);
    }
  });
  // The plate sits in a rolled lip over an elastomer mount. Its lacquered
  // face has independent UVs, mirrored between the two ends of the car.
  function plate(side, y, z) {
    const ring = (w, h, chamfer, depth) => [
      [-w+chamfer,h],[w-chamfer,h],[w,h-chamfer],[w,-h+chamfer],
      [w-chamfer,-h],[-w+chamfer,-h],[-w,-h+chamfer],[-w,h-chamfer],
    ].map(([x,d]) => [x,side*(y+depth),z+d,.5-side*x*.4/w,.5-d*.4/h]);
    const rims = [
      ring(.248,.071,.009,-.044), ring(.248,.071,.009,-.006),
      ring(.245,.068,.008,.001), ring(.241,.064,.007,.002),
      ring(.238,.061,.006,0),
    ];
    for (let j=1; j<rims.length; j++) {
      const a=rims[j-1], b=rims[j], mat=[seal,seal,nickel,smoke,seal][j];
      for (let i=0;i<8;i++) {
        const k=(i+1)%8;
        const dir=[a[i][0]+a[k][0],side*.01,a[i][2]+a[k][2]-2*z];
        face(a[i],a[k],b[k],mat,j===1 ? dir : side);
        face(a[i],b[k],b[i],mat,j===1 ? dir : side);
      }
    }
    const p=rims.at(-1);
    for (let i=1; i<7; i++) face(p[0],p[i],p[i+1],null,side);
  }
  panel('bumperF',()=>plate(1,2.041,.471));
  panel('body',()=>plate(-1,1.804,.698));
  // Share a single set of indices between the two crash resolutions.
  const slot = damage.draws.find(d=>d.name==='body_rest').parts.find(r=>r[0]===pod);
  if (!slot || slot[2]<indices.length) throw new Error('Trim exceeds crash index budget');
  arrays.ib.set(indices,slot[1]);
  // The restored roof spoiler needs its original far triangles. Compact the
  // body draws inside their old range, leaving every wheel and hub untouched.
  const sorted = node.draws.slice().sort((a,b)=>a.first-b.first);
  const stock = ib.slice();
  const end = Math.max(...sorted.map(d=>d.first+d.count));
  let nextIndex = sorted[0].first;
  for (const draw of sorted) {
    const first = nextIndex;
    ib.set(stock.subarray(draw.first,draw.first+draw.count),first);
    draw.first = first;
    nextIndex += draw.count;
    if (draw.name !== 'body' && draw.name !== 'body_far') continue;
    ib.set(indices,nextIndex);
    draw.count += indices.length;
    nextIndex += indices.length;
    const pieces = damage.draws.find(d=>d.name===draw.name).parts;
    const at = pieces.findIndex(r=>r[0]===pod);
    if (at<0) throw new Error('No spare draw in '+draw.name);
    pieces.splice(at,1,...groups.map(([part,start,count])=>[part,slot[1]+start,count]));
  }
  if (nextIndex>end) throw new Error('Body draws reach the wheel buffers');
  ib.fill(0,nextIndex,end);
}
