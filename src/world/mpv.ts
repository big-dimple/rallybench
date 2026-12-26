/** Share the MPV conversion between the mesh cooker and the wet side windows.
 * Wheel centres, floor, dashboard and the wiper's swept area stay in place. */
function smooth(a: number, b: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function mpvPoint([x, y, z]: readonly number[]) {
  const rear = smooth(.26, 1.59, -y), up = smooth(.75, 1.47, z);
  const side = smooth(.3, .7, Math.abs(x)), back = smooth(.28, -.38, y);
  const dz = up * (.153 * back + .084 * rear);
  const dy = -.125 * smooth(1.43, 1.78, -y) - rear * (.09 * smooth(.61, .88, z) + .245 * up);
  return [x + Math.sign(x) * side * up * back * .054, y + dy, z + dz];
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
