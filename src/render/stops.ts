/** Two landmarks in the stage's own prop pass. Positions are road coordinates
 * so the glass, wet reflections, depth and atmospheric light all see them. */
import type { Track } from '../world/track';
import { STOPS } from '../world/stops';

type P = [number, number, number];
type Tile = [number, number, number, number];
const inn: Tile = [4,4,1436,319], bus: Tile = [4,336,1436,651];
const fresh: Tile = [5,668,699,838], route: Tile = [720,668,1435,838];
const flag: Tile = [1455,5,1664,803], timetable: Tile = [1686,5,2042,804];
const [oak, bark, pine, tile, teal, red, gold, rind, green, canvas, cord, iron] =
  Array.from({length:12},(_,i): Tile => [170*i+9,862,170*i+161,1014]);
const oct = ([x,y,z]: P, k: number) => {
  const s = Math.abs(x)+Math.abs(y)+Math.abs(z);
  const f = (a:number,b:number) => Math.round(k*(z>=0?a/s:(a<0?-1:1)*(1-Math.abs(b)/s)));
  return [f(x,y), f(y,x)];
};
const sub = (a:P,b:P): P => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross = (a:P,b:P): P => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function stops(track: Track, vb: Uint8Array, wh: Uint8Array, ib: Uint8Array) {
  const xyz: P[] = [], data:number[] = [], at:number[] = [], indices:number[] = [];
  const nodes = [];
  for (const {village,sign,s,d} of STOPS) {
    const begin = xyz.length, start = indices.length;
    const origin = track.toWorld(s,d), h = track.sample(s).heading;
    const cs = Math.cos(h)*sign, sn = Math.sin(h)*sign;
    // Front of the sign faces the approaching driver and the road shoulder.
    const world = ([x,y,z]:P): P => {
      const a=-.6*x+.8*y, b=-.8*x-.6*y;
      return [origin.x+cs*a+sn*b,origin.y-sn*a+cs*b,origin.z+z];
    };
    function quad(A:P,B:P,C:P,D:P,t:Tile,ao=1) {
      const points = [A,B,C,D].map(world);
      const right = sub(points[1],points[0]), up = sub(points[3],points[0]);
      const n = oct(cross(right,up),32767), tx = oct(right,127), id = xyz.length+vb.length/20;
      for (const [k,q] of points.entries()) {
        xyz.push(q);
        const x = (k===0||k===3)?t[0]:t[2], y=k<2?t[3]:t[1];
        const a=q[0]-origin.x,b=q[1]-origin.y;
        const height=q[2]-origin.z;
        data.push(Math.round(63*ao*Math.min(1,.61+Math.max(0,height)*.49)),n[0],n[1],tx[0],tx[1],Math.round(x*65535/2048),Math.round(y*65535/1024));
        at.push(Math.round((s+sign*(sn*a+cs*b))*20),Math.round((d+sign*(cs*a-sn*b))*200),Math.round(height*100),village ? 300 : t===red ? 20300 : 10300);
      }
      indices.push(id,id+1,id+2,id,id+2,id+3);
    }
    function box(x:number,y:number,z:number,w:number,l:number,b:number,mat:Tile,face=mat,back=mat) {
      const X=x+w/2,Y=y+l/2,Z=z+b/2; x-=w/2;y-=l/2;z-=b/2;
      const a:P=[x,y,z],c:P=[X,Y,z],e:P=[x,y,Z],g:P=[X,Y,Z];
      const u:P=[X,y,z],v:P=[x,Y,z],r:P=[X,y,Z],t:P=[x,Y,Z];
      quad(a,u,r,e,face);quad(c,v,t,g,back);quad(v,a,e,t,mat,.85);quad(u,c,g,r,mat,.85);
      quad(e,r,g,t,mat);quad(v,c,u,a,mat,.55);
    }
    // Lathed lanterns and pumpkins, with ridges between the vertical gores.
    function bulb(x:number,y:number,z:number,w:number,b:number,mat:Tile) {
      const point = (i:number,j:number):P => {
        const a=i*Math.PI/10, f=(j-3)*.47;
        const r=w*Math.cos(f)*(i%2 ? .91:1);
        return [x+Math.cos(a)*r,y+Math.sin(a)*r,z+Math.sin(f)*b];
      };
      for(let i=0;i<20;i++) for(let j=0;j<6;j++)
        quad(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),mat,.68+.32*j/5);
    }
    const beam = village ? teal : oak;
    for(const x of [-1.32,1.32]) {
      box(x,0,1.10,.15,.17,3.3,beam);
      box(x,0,.22,.24,.25,.78,tile);
      box(x,0,2.52,.22,1.05,.13,beam);
    }
    box(0,0,2.06,3,.22,.76,beam,village ? bus : inn,village ? bus : inn);
    box(0,-.015,1.665,3.13,.28,.085,beam);
    box(0,0,2.48,3.33,.32,.13,beam);
    if (village) {
      // The enamel sign, bus timetable, boarded back, slatted bench and fascia.
      box(0,0,2.63,3.62,1.52,.14,teal);
      box(0,-.745,2.60,3.64,.06,.14,canvas);
      for(let i=0;i<12;i++) box(0,.35,.84+i*.064,2.77,.08,.057,pine);
      for(const x of [-.7,.62]) box(x,0,.22,.12,.47,.48,teal);
      for(let j=0;j<4;j++) box(-.15,-.35+j*.13,.495,2.21,.114,.073,pine);
      box(-.22,.29,1.22,1.62,.079,.395,teal,route);
      box(1,-.16,1.045,.51,.085,1.13,teal,timetable);
      box(1,-.16,.18,.06,.06,.97,teal);
      // Rolled tin roof with short brackets and a seam down each panel.
      for(let j=-5;j<=5;j++) box(j*.316,0,2.714,.032,1.52,.032,teal);
      for(const x of [-1.32,1.32]) {
        box(x,-.22,2.42,.08,.46,.075,iron);
        box(x,-.1,1.585,.196,.21,.08,pine);
      }
    } else {
      for(const k of [-1,1]) {
        for(let j=0;j<7;j++) box(0,k*(.06+j*.108),2.84-j*.043,3.63,.14,.08,tile);
        box(0,k*.727,2.51,3.65,.092,.08,bark);
      }
      box(0,0,2.9,3.8,.17,.13,tile);
      for(let i=-9;i<=9;i++) for(let j=0;j<7;j++) box(i*.183,-.06-j*.108,2.894-j*.043,.071,.14,.056,iron);
      for(const k of [-1,1]) {
        const x=k*1.14;
        box(x,-.4,1.68,.012,.012,.57,cord);
        bulb(x,-.4,1.37,.225,.271,red);
        for(const j of [-1,1]) box(x,-.4,1.37+j*.258,.157,.133,.055,gold);
        for(let j=-2;j<=2;j++) box(x+j*.011,-.4,.995,.009,.022,.213-.011*Math.abs(j),cord);
      }
      // Farm stand tucked under the eaves. Open slatted crates, brass tacks.
      box(0,-.01,.48,2.48,.74,.122,bark);
      for(const k of [-1,1]) box(k*.97,-.02,.13,.18,.57,.65,oak);
      for(const j of [-1,0,1]) {
        const x=j*.77;
        for(const dy of [-.3,.3]) for(const z of [.595,.724]) box(x,dy,z,.73,.036,.106,pine);
        for(const dx of [-.34,.34]) box(x+dx,0,.65,.05,.62,.26,oak);
        for(const i of [-1,1]) for(const k of [-1,1]) {
          bulb(x+i*.161,k*.14,.785,.165,.132,(j+i+k)%3===0?green:rind);
          box(x+i*.161,k*.14,.92,.03,.03,.08,green);
        }
      }
      box(0,-.407,.432,1.36,.06,.336,oak,fresh);
      box(-1.72,-.04,1.2,.058,.057,3.09,oak);
      box(-1.72,-.09,1.51,.41,.04,1.59,cord,flag,flag);
    }
    const lo=[origin.x-4,origin.y-4,origin.z-1],size=[8,8,5];
    const draws=[0,1].map(lod=>({kind:'opaque' as const,lod,first:ib.length/4+start,count:indices.length-start,node:0}));
    nodes.push({name:village?'village':'kitchen',lo,size,draws});
    for(let i=begin;i<xyz.length;i++) for(let k=0;k<3;k++) xyz[i][k]=Math.round((xyz[i][k]-lo[k])/size[k]*65535);
  }
  function join(a:Uint8Array,b:Uint8Array) {const out=new Uint8Array(a.length+b.length);out.set(a);out.set(b,a.length);return out;}
  const verts=new DataView(new ArrayBuffer(20*xyz.length));
  for(let i=0;i<xyz.length;i++) {
    const k=i*20,j=i*7;
    for(let a=0;a<3;a++) verts.setUint16(k+a*2,xyz[i][a],true);
    verts.setUint16(k+6,data[j],true);
    verts.setInt16(k+8,data[j+1],true);verts.setInt16(k+10,data[j+2],true);
    verts.setInt8(k+12,data[j+3]);verts.setInt8(k+13,data[j+4]);verts.setInt8(k+14,-127);
    verts.setUint16(k+16,data[j+5],true);verts.setUint16(k+18,data[j+6],true);
  }
  return {nodes,vertices:join(vb,new Uint8Array(verts.buffer)),places:join(wh,new Uint8Array(Int16Array.from(at).buffer)),faces:join(ib,new Uint8Array(Uint32Array.from(indices).buffer))};
}
