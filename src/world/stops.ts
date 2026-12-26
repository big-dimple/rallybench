/** Local axes of the roadside markers. s follows the stage, d is the distance
 * to its right. The two markers face approaching traffic, the seat faces the
 * road. The verge falls into a drainage ditch around |d| = 4 m. */
export const STOPS = [
  {kind:'inn', s:1498.25, d:-5.46, angle:.39},
  {kind:'stop', s:9.69, d:5.21, angle:.59},
  {kind:'seat', s:12.15, d:5.38, angle:.05},
] as const;
export type Marker = typeof STOPS[number];

export function position(site: Marker, x: number, y: number) {
  const c = Math.cos(site.angle)*Math.sign(site.d);
  const a = Math.sin(site.angle)*Math.sign(site.d);
  return {s:site.s-c*x-a*y, d:site.d-a*x+c*y};
}

/** Foot and top of each real support. Keep the ditch and the space between
 * the posts open. The bench has a continuous solid seat. */
export function supports(site: Marker) {
  switch (site.kind) {
    case 'inn': return [-.856,.856].map(x=>({x,y:.115,r:.078,top:1.94}));
    case 'stop': return [{x:0,y:.052,r:.04,top:2.39}];
    case 'seat': return [-.60,-.30,0,.30,.60].map(x=>({x,y:0,r:.192,top:.46}));
  }
}
