export const CAR_NAME = '五菱审车';

/** These files have an original-LOD companion under mpv/road. The crash
 * solver always uses the full cabin and wheel geometry, even on first open. */
export const closeUp = (path: string) =>
  /^mpv\/(?:driver\.pack|(?:driver|cabin|wheel)_(?:base|nrm|orm|prt[0-7])\.avif)$/.test(path);
export const roadVersion = (path: string) => closeUp(path) ? path.replace('mpv/', 'mpv/road/') : path;
