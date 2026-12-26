/** Support both fullscreen APIs, and only advertise a reversible action. */
type FullDocument = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?(): Promise<void> | void;
};
type FullRoot = HTMLElement & { webkitRequestFullscreen?(): Promise<void> | void };

export function isFull(d: FullDocument = document) {
  return !!(d.fullscreenElement || d.webkitFullscreenElement);
}
export function canFull(d: FullDocument = document) {
  const root = d.documentElement as FullRoot;
  if (typeof root.requestFullscreen === 'function' && typeof d.exitFullscreen === 'function') {
    return d.fullscreenEnabled !== false;
  }
  return d.webkitFullscreenEnabled !== false &&
    typeof root.webkitRequestFullscreen === 'function' && typeof d.webkitExitFullscreen === 'function';
}

/** Called synchronously by the user's tap, before transient activation expires. */
export async function toggleFull(touch: boolean, d: FullDocument = document): Promise<boolean> {
  if (!canFull(d)) return false;
  const root = d.documentElement as FullRoot;
  const keyboard = (d.defaultView?.navigator as (Navigator & {
    keyboard?: { unlock?(): void; lock?(keys: string[]): Promise<void> };
  }) | undefined)?.keyboard;
  try {
    if (isFull(d)) {
      if (!touch) keyboard?.unlock?.();
      if (d.fullscreenElement && d.exitFullscreen) await d.exitFullscreen();
      else await d.webkitExitFullscreen!();
    } else {
      if (typeof root.requestFullscreen === 'function' && typeof d.exitFullscreen === 'function') await root.requestFullscreen({ navigationUI: 'hide' });
      else await root.webkitRequestFullscreen!();
      if (!touch) keyboard?.lock?.(['Escape'])?.catch(() => {});
    }
    return true;
  } catch {
    return false;
  }
}
