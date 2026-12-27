/** Each veg.pack rectangle contains four columns and two rows of tree views.
 * Coordinates are in pixels of the source page. The phone atlas is smaller,
 * while the physical size, centre and page index stay the same. */
export interface TreeView {
  x: number; y: number; w: number; h: number; page: number;
  lo: number[]; size: number[]; center: number[]; azimuth0?: number; radius: number;
}

export function treeAtlasData(views: TreeView[], sourcePage: number, texture: { width: number; height: number }) {
  const sx = texture.width / sourcePage, sy = texture.height / sourcePage;
  const data = new Float32Array(Math.max(1, views.length) * 16);
  views.forEach((m, i) => data.set([
    m.x * sx, m.y * sy, m.w * sx, m.h * sy,
    ...m.lo, m.page, ...m.size, m.azimuth0 ?? 0, ...m.center, m.radius,
  ], i * 16));
  return data;
}
