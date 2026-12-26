/** One continuous body surface for the exterior, cabin, damaged panels and
 * wet glass. World units are metres. Positive Y points toward the radiator. */
function smooth(a: number, b: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Raise the chassis as a unit, keeping cockpit, wiper path and driver rig in register.
export const LIFT = .166;
export const TYRE_SCALE = 1.18;
export const HUB_Z = .325 * TYRE_SCALE - LIFT;

export function mpvPoint([x, y, z]: readonly number[]) {

  const ax=Math.abs(x), flank=smooth(.66,.89,ax);
  const roof=smooth(.86,1.45,z);
  const back=smooth(-.07,-1.50,y);
  const fender=.09*flank*smooth(.55,.38,Math.abs(Math.abs(y)-1.23))*smooth(.95,.77,z);
  const step=smooth(.68,.83,ax)*smooth(.38,.26,z)*smooth(.94,.74,Math.abs(y));
  const rise=smooth(.54,.24,z)*smooth(1.54,1.87,y);
  const hood=smooth(.72,.9,y)*smooth(1.82,1.24,y)*smooth(.64,.77,z);
  return [x+Math.sign(x)*(fender+.039*roof*smooth(.38,.65,ax)+.031*step),y-.124*back*roof-.093*rise,z+.047*roof*smooth(.32,-.22,y)+.039*hood+.054*rise];
}

/** Local derivatives of the same deformation used for the sheet metal and
 * windows. The tangent follows J, the normal follows its inverse transpose.
 * Only evaluated during the offline build and once per rain pane at load. */
export function mpvFrame(p: readonly number[]) {
  const step = .0001;
  function column(i: number) {
    const a = [...p], b = [...p];
    a[i] -= step;
    b[i] += step;
    const lo = mpvPoint(a);
    return mpvPoint(b).map((v, k) => (v - lo[k]) / (2 * step));
  }
  const x = column(0), y = column(1), z = column(2);
  function cross(a: number[], b: number[]) {
    return [a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0]];
  }
  function project(v: number[], a: number[], b: number[], c: number[]) {
    const u = a.map((n, i) => n*v[0] + b[i]*v[1] + c[i]*v[2]);
    const len = Math.hypot(...u);
    return len ? u.map(n => n / len) : u;
  }
  return {
    tangent: (v: number[]) => project(v, x, y, z),
    normal: (v: number[]) => project(v, cross(y, z), cross(z, x), cross(x, y)),
  };
}
