/** Small enamel and timber markers. The normal stage prop pipeline handles
 * light, mist, reflections and occlusion. All measurements are in metres. */
import type { Track } from '../world/track';
import { STOPS, position, supports } from '../world/stops.ts';

type P = [number, number, number];
type UV = [number, number];
type Tile = [number, number, number, number];
const board:Tile=[16,16,1006,291], plate:Tile=[1042,16,1516,656];
const pine:Tile=[16,326,986,567], bark:Tile=[12,630,236,1010];
const steel:Tile=[1053,737,1484,992], end:Tile=[270,770,475,979];

function oct([x,y,z]:P, k:number) {
  const s=Math.abs(x)+Math.abs(y)+Math.abs(z);
  const f=(a:number,b:number)=>Math.round(k*(z>=0 ? a/s : (a<0?-1:1)*(1-Math.abs(b)/s)));
  return [f(x,y),f(y,x)];
}
const sub=(a:P,b:P):P=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a:P,b:P):P=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const uv=(t:Tile,u:number,v:number):UV=>[t[0]+(t[2]-t[0])*u,t[3]-(t[3]-t[1])*v];
const join=(a:Uint8Array,b:Uint8Array)=>{
  const out=new Uint8Array(a.length+b.length);
  out.set(a); out.set(b,a.length); return out;
};

export function stops(track:Track,vb:Uint8Array,wh:Uint8Array,ib:Uint8Array) {
  const xyz:P[]=[], data:number[]=[], at:number[]=[], indices:number[]=[];
  const nodes=[];
  for(const site of STOPS) {
    const begin=xyz.length, start=indices.length;
    const origin=track.toWorld(site.s,site.d);
    const ground=(x:number,y:number)=>{
      const {s,d}=position(site,x,y);
      return track.height(s,d)-origin.z;
    };
    const world=([x,y,z]:P):P=>{
      const {s,d}=position(site,x,y), p=track.toWorld(s,d);
      return [p.x,p.y,origin.z+z];
    };
    // Flat faces and hard chamfers have separate tangent bases, including
    // the endgrain. World-space normals match the original 20-byte format.
    function face(points:P[], coords:UV[], ao=1, direction?:P) {
      const p=points.map(world);
      const u=sub(p[1],p[0]), v=sub(p[p.length-1],p[0]);
      const n=oct(cross(u,v),32767),t=oct(direction ?? u,127);
      const id=xyz.length+vb.byteLength/20;
      for(const [i,q] of p.entries()) {
        const [x,y]=points[i], {s,d}=position(site,x,y);
        const above=q[2]-track.height(s,d);
        const sky=ao*Math.min(1,.43+Math.max(0,above)*1.06);
        xyz.push(q);
        data.push(Math.round(63*sky),n[0],n[1],t[0],t[1],
          Math.round(coords[i][0]*65535/1536),Math.round(coords[i][1]*65535/1024));
        at.push(Math.round(s*20),Math.round(d*200),Math.round(above*100),310);
      }
      for(let k=1;k<p.length-1;k++) indices.push(id,id+k,id+k+1);
    }
    const quad=(a:P,b:P,c:P,d:P,m:Tile,ao=1)=>
      face([a,b,c,d],[uv(m,0,0),uv(m,1,0),uv(m,1,1),uv(m,0,1)],ao);
    // Rounded outlines with a real rolled edge. UVs on the lettering are
    // continuous all the way around the corners and stop before the bevel.
    function panel(x:number,y:number,z:number,w:number,h:number,depth:number,
                   radius:number,bevel:number,material:Tile,back:Tile,tilt=0) {
      const outline=(inset:number,offset:number)=>{
        const points:P[]=[];
        for(let corner=0;corner<4;corner++) for(let i=0;i<=5;i++){
          const angle=Math.PI*.5*(corner+i/5);
          const a=(corner===0||corner===3?1:-1)*(w/2-radius)+(radius-inset)*Math.cos(angle);
          const b=(corner<2?1:-1)*(h/2-radius)+(radius-inset)*Math.sin(angle);
          points.push([x+a,y+offset,z+b+a*tilt]);
        }
        return points;
      };
      const front=outline(bevel,-depth/2), edge=outline(0,-depth/2+bevel);
      const rear=outline(0,depth/2);
      const proj=(p:P,m:Tile)=>uv(m,.5+(p[0]-x)/w,.5+(p[2]-z-(p[0]-x)*tilt)/h);
      const right=sub(world([1,0,tilt]),world([0,0,0]));
      face(front,front.map(q=>proj(q,material)),1,right);
      for(let i=0;i<front.length;i++) {
        const j=(i+1)%front.length;
        const rim=[front[i],edge[i],edge[j],front[j]];
        face(rim,rim.map(q=>proj(q,material)),.9);
        quad(edge[i],rear[i],rear[j],edge[j],back,.84);
      }
      rear.reverse();
      face(rear,rear.map(q=>proj(q,back)),.79,right);
    }
    function post(x:number,y:number,r:number,z:number,mat:Tile,foot=ground(x,y)-.15) {
      const timber=mat===bark;
      const sections=timber?11:16;
      const point=(j:number,k:number):P=>{
        const a=j*2*Math.PI/sections;
        const radius=r*(timber ? 1+.052*Math.sin(3*a+.32*x)+.029*Math.cos(5*a+2*k) : 1);
        return [x+Math.cos(a)*radius,y+Math.sin(a)*radius,k?z:foot];
      };
      const cap:P[]=[];
      for(let i=0;i<sections;i++) {
        const a=i/sections,b=(i+1)/sections;
        face([point(i,0),point(i+1,0),point(i+1,1),point(i,1)],
          [uv(mat,a,0),uv(mat,b,0),uv(mat,b,1),uv(mat,a,1)],.91);
        cap.push(point(i,1));
      }
      face(cap,cap.map(q=>uv(timber?end:steel,.5+(q[0]-x)/(r*2.2),.5+(q[1]-y)/(r*2.2))));
    }
    function pin(x:number,y:number,z:number,r:number) {
      panel(x,y,z,2*r,2*r,.007,r*.93,.002,steel,steel);
    }

    if(site.kind==='inn') {
      for(const f of supports(site)) post(f.x,f.y,f.r,f.top,bark);
      // One split plank, rain-darkened, pinned to two peeled log stakes.
      const slope=-.016;
      panel(0,0,1.575,2.09,.581,.087,.042,.009,board,pine,slope);
      for(const x of [-.856,.856]) for(const z of [1.349,1.801]) pin(x,-.046,z+x*slope,.018);
    } else if(site.kind==='stop') {
      const f=supports(site)[0];
      post(f.x,f.y,f.r,f.top,steel);
      post(f.x,f.y,.057,.28,steel);
      panel(0,0,1.837,.716,.966,.025,.078,.005,plate,steel);
      for(const z of [1.435,2.242]) {
        pin(0,-.016,z,.014);
        post(0,f.y,.048,z+.021,steel,z-.021);
      }
    } else {
      // Two rain-worn boards on short stumps, set back on the bank.
      for(const x of [-.526,.526]) post(x,0,.135,.37,bark);
      for(const [i,y] of [-.102,.102].entries()) {
        const X=.753-i*.018, Y=.094;
        const plank:Tile=[27+i*37,328+100*i,952,419+100*i];
        const a:P=[-X,y-Y,.37], b:P=[X,y-Y,.37], c:P=[X,y+Y,.37], d:P=[-X,y+Y,.37];
        const top=([x,y]:P):P=>[x,y,.453+i*.004+.009*x];
        const [A,B,C,D]=[a,b,c,d].map(top);
        quad(A,B,C,D,plank,.94); quad(a,b,B,A,plank,.78); quad(c,d,D,C,plank,.76);
        quad(b,c,C,B,end,.77); quad(d,a,A,D,end,.78); quad(d,c,b,a,plank,.43);
      }
    }
    const lo=[origin.x-2,origin.y-2,origin.z-1],size=[4,4,4];
    const draws=[0,1].map(lod=>({kind:'opaque' as const,lod,first:ib.byteLength/4+start,count:indices.length-start,node:0}));
    nodes.push({name:site.kind,lo,size,draws});
    for(let i=begin;i<xyz.length;i++) for(let k=0;k<3;k++)
      xyz[i][k]=Math.round((xyz[i][k]-lo[k])/size[k]*65535);
  }
  const verts=new DataView(new ArrayBuffer(20*xyz.length));
  for(let i=0;i<xyz.length;i++) {
    const k=i*20,j=i*7;
    for(let a=0;a<3;a++) verts.setUint16(k+a*2,xyz[i][a],true);
    verts.setUint16(k+6,data[j],true);
    verts.setInt16(k+8,data[j+1],true); verts.setInt16(k+10,data[j+2],true);
    verts.setInt8(k+12,data[j+3]); verts.setInt8(k+13,data[j+4]); verts.setInt8(k+14,-127);
    verts.setUint16(k+16,data[j+5],true); verts.setUint16(k+18,data[j+6],true);
  }
  return {nodes, vertices:join(vb,new Uint8Array(verts.buffer)), places:join(wh,new Uint8Array(Int16Array.from(at).buffer)),
          faces:join(ib,new Uint8Array(Uint32Array.from(indices).buffer))};
}
