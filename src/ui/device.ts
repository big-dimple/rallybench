/**
 * Choose the PC handoff before accessing WebGPU or loading the game.
 * Windows, ChromeOS and a Mac are always let in, with or without a mouse and a touch screen. An iPad calls itself Macintosh, but no Mac has a touch screen; an Android tablet may call itself a Linux PC, but it has fingers only.
 */
export function isHandheld(n: any = navigator, media = (q: string) => matchMedia(q).matches): boolean {
  const ua: string = n.userAgent ?? '', touch: number = n.maxTouchPoints ?? 0; if (/Windows NT|CrOS/.test(ua)) return false; if (n.userAgentData?.mobile || /Android|HarmonyOS|iPhone|iPad|iPod|Windows Phone|Mobile Safari/.test(ua)) return true;
  if (/Macintosh/.test(ua)) return touch > 1; return touch > 0 && media('(pointer: coarse)') && !media('(any-pointer: fine)');
}
/** Layout overrides for renderer tools only. They do not bypass the public entry page. */
export const forced = (search = location.search) => /[?&](pc=1(&|$)|film=|shot=|s=|auto=|keys=|test=)/.test(search);

/** Used by internal renderer and control tests that load the game directly. */
export const touchLayout = () => typeof navigator !== 'undefined' && typeof location !== 'undefined' && isHandheld() && !forced();
