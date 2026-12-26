/** Rasterize helmet UVs to cylindrical coordinates in car space.
 * The same logo often crosses several rotated atlas islands. A 2-texel
 * gutter lets mipmaps follow the design without leaking the old letters. */
import fs from 'node:fs';
import { parsePack } from '../../src/core/pack.ts';

const pack = parsePack(new Uint8Array(fs.readFileSync(new URL('../../public/assets/car/driver.pack', import.meta.url))));
const head = pack.meta.nodes.find(n => n.name === 'head');
const {vb, ib} = await pack.all('vb', 'ib');
const words = new Uint16Array(vb.buffer);
const W = 4096;
function vertex(id) {
  const p = head.lo.map((lo, k) => lo + head.size[k]*words[10*id+k]/65535);
  return [words[10*id+8]*W/65535-.5, words[10*id+9]*W/65535-.5, ...p];
}
const map = new Float32Array(W*W*2), distance = new Float32Array(W*W).fill(5);
for (const draw of head.draws) {
  if (draw.lod || draw.name.includes('visor')) continue;
  for (let i=draw.first; i<draw.first+draw.count; i+=3) {
    const A=vertex(ib[i]), B=vertex(ib[i+1]), C=vertex(ib[i+2]);
    const [a,b]=A, [c,d]=B, [e,f]=C;
    const det=(d-f)*(a-e)+(e-c)*(b-f);
    if (Math.abs(det)<.001) continue;
    const left=Math.max(0,Math.floor(Math.min(a,c,e)-2)), right=Math.min(W-1,Math.ceil(Math.max(a,c,e)+2));
    const top=Math.max(0,Math.floor(Math.min(b,d,f)-2)), bottom=Math.min(W-1,Math.ceil(Math.max(b,d,f)+2));
    for (let y=top; y<=bottom; y++) for (let x=left; x<=right; x++) {
      const u=((d-f)*(x-e)+(e-c)*(y-f))/det, v=((f-b)*(x-e)+(a-e)*(y-f))/det;
      const l=Math.max(0,u), m=Math.max(0,v), r=Math.max(0,1-u-v), total=l+m+r;
      const at=k=>(A[k]*l+B[k]*m+C[k]*r)/total;
      const gap=(at(0)-x)**2+(at(1)-y)**2, id=y*W+x;
      if (gap>=distance[id]) continue;
      distance[id]=gap;
      map[id*2]=1260+399*Math.atan2(at(2)+.365,-at(3)-.402);
      map[id*2+1]=(1.32-at(4))*3100;
    }
  }
}
process.stdout.write(new Uint8Array(map.buffer));
