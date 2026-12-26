/** The pages that do not need the running game: loading screen, controls, time card, and the page for browsers that cannot show the stage. */
import { LEG, LEGS, TOUR } from '../game/stage';
import type { HudState } from '../types';
import { Txt, h, markup } from './dom';
import { clock, delta, distance, speed, unitName, type Units } from './format';
import type { StageMap } from './map';
import { paper } from './paper';
import { asText } from './results';
import { BigMap, keptRoad } from './roadmap';
import { driveHints } from './hud';
import { sign } from './sign';
import { count, type Standing } from './times';
import { keys, pads } from './widgets';

const p = (cls: string, ...t: (string | Node)[]) => h('p', cls, ...t);

/** The road sign that is the title of the game: place and distance, as on the yellow signs beside Norwegian roads. */
export function titleSign(): HTMLElement { const e = h('div', 'titlesign'); e.append(sign(592, 108, 42), h('span', 'place', '淀山湖土菜馆之路')); return e; }

/** Frame of the film as background; stays away when the file is missing. */
function still(): HTMLElement { const e = h('div', 'still'), img = new Image(); img.alt = ''; img.onload = () => { e.append(img); requestAnimationFrame(() => e.classList.add('on')); }; img.src = 'assets/ui/still.avif?v=86'; return e; }

// ------------------------------------------------------------------ loading
export interface LoadPage { el: HTMLElement; set(progress: number, step: string, detail?: string): void; setMap(m: StageMap): void; tick(): void; /** Enter was pressed: true = it was meant for this page */ ok(): boolean }
/** The other player of an online race, while both pages load (Arrival in race.ts). */
export interface LoadMate { /** what stands beside the own figure */ readonly el: HTMLElement; /** start numbers: the own one, his */ readonly numbers: readonly [string, string]; /** his disc is on the drawing */ readonly met: boolean; /** the drawing, told before the first tick; he moves on it by himself */ draws(big: BigMap): void; /** below the keys: how to get away from here */ readonly quit?: HTMLElement; tick(dt: number): void; ok(): boolean }

/** mate = the page of a race: whoever else comes into the picture, and how far he is, is his business */
export function loadPage(mate: LoadMate | null = null): LoadPage {
  const step = new Txt(), detail = new Txt(), pct = new Txt(), name = h('b', 'step'), more = h('span', 'detail'), num = h('b', 'pct'), no = new Txt(), plate = h('b', 'number'), big = new BigMap(!!mate); name.append(step.node); more.append(detail.node); num.append(pct.node, h('small', '', '%')); plate.append(no.node);
  const el = h('section', mate ? 'load two' : 'load', still(), h('header', '', titleSign(), p('sub', mate ? '双车赛段 · 湿滑柏油' : '三段赴宴 · 4.47 公里  /  短途试跑 · 1.49 公里')), big.el, h('div', 'state', mate ? plate : null, num, h('div', '', name, more)), mate?.el ?? null, h('footer', 'hints', ...driveHints()), mate?.quit ?? null); let last = performance.now();
  const road = mate && keptRoad(); if (road) big.setMap(road, true); mate?.draws(big);
  return {
    el, ok: () => mate?.ok() ?? false,
    set(f, s, more) { big.own.target = Math.max(big.own.target, Math.min(1, f)); if (s) step.set(s); if (more !== undefined) detail.set(more); },
    setMap(m) { big.setMap(m); },
    tick() {
      const now = performance.now(), dt = Math.min(.1, (now - last) / 1000); last = now;
      if (mate && big.his) { mate.tick(dt); big.met = mate.met; el.classList.toggle('both', mate.met); const [a, b] = mate.numbers; big.own.no.set(a); no.set(a); big.his.no.set(b); }
      big.tick(dt); pct.set(String(Math.floor(big.own.shown * 100 + 1e-6)));
    },
  };
}

// ------------------------------------------------------------------ controls
export type Keys = [group: string, rows: [what: string, keys: string, pad: string][]];
const CONTROLS: Keys[] = [
  ['驾驶操控', [['油门', '↑ / W', 'RT'], ['刹车 / 停稳后倒车', '↓ / S', 'LT'], ['转向', '← → / A D', '左摇杆'], ['手刹', 'Space', 'A'], ['升挡 / 降挡', 'E Q / Shift Z', 'RB LB'], ['回到赛道（+5 秒）', 'R', 'Y']]],
  ['视角与显示', [['切换视角', 'C', 'X'], ['向后看', 'V', 'B'], ['转动视角 / 缩放', '鼠标拖拽 / 滚轮', '右摇杆'], ['开关仪表盘', 'H', ''], ['全屏', 'F', '']]],
  ['赛段', [['暂停', 'Esc / P', 'Menu'], ['重跑（需确认）', 'Enter', 'View']]]];
/** race = nothing stands still there and nobody starts again: other words, and the keys that only two need (more) */
export function controlsPage(race = false, more: Keys[1] = []): HTMLElement {
  const body = h('div', more.length ? 'body dense' : 'body', h('header', '', h('h2', '', '按键说明'), h('span', 'th', '键盘'), h('span', 'th', '手柄')));
  for (const [g, rows] of race ? [...CONTROLS.slice(0, 2), ['在线联机', [['菜单（不暂停）', 'Esc / P', 'Menu'], ...more]] satisfies Keys] : CONTROLS) { const f = h('div', 'group', h('h3', '', g)); for (const [a, k, b] of rows) f.append(h('span', 'name', a), keys(k), b ? pads(b) : h('span')); body.append(f); } return body;
}

// ------------------------------------------------------------------ paper: the time card
const head = (left: string, line: string | Node, right: Node) => h('header', '', h('div', '', h('h2', '', left), p('', line)), right);
/** Something that was stamped or written on the form; n = number of the row, so that the ink is worn differently everywhere. */
export const inked = <E extends HTMLElement>(e: E, n: number): E => { e.classList.add('inked'); e.style.setProperty('--n', String(n)); return e; };
/** A stamped time: the form has a box for every figure, colon and point are printed. */
export function figures(t: string, n: number): Node[] {
  return [...t].map(c => { if (!/[0-9A-Z]/.test(c)) return h('span', 'pt', c); return h('span', 'fig', inked(h('b', '', c), n)); });
}

/** world(): fills in the place in the table of the world as soon as it is known, null = the table cannot be reached. known = the driver's best run is another one. */
export function card(s: HudState, map: StageMap | null, units: Units, driver = '', ranked = false): { el: HTMLElement; text: string; world(w: Standing | null, known?: boolean): void } {
  const r = s.result ?? { time: s.time, splits: [], penalties: 0, best: false, previousBest: null, topSpeed: 0 }, tour = s.leg !== undefined, way = tour ? TOUR : LEG, whole = r.splits.length === (tour ? LEGS.length - 1 : map?.splits.length ?? 3), best = r.best ? r.time : r.previousBest, rows = h('div', 'rows', h('span', 'th', '计时点'), h('span', 'th', '用时'), h('span', 'th', '差值')); let n = 0;
  const row = (cls: string, a: string, b: string, time: Node[], diff: Node | string) => { rows.append(h('span', 'name ' + cls, a, h('small', '', b)), h('span', 'time ' + cls, ...time), h('span', 'diff ' + cls, typeof diff !== 'string' ? diff : diff ? inked(h('b', '', diff), n) : null)); n++; };
  r.splits.forEach((t, i) => { const d = s.splits[i]?.delta; row('', tour ? LEGS[i] : `分段 ${i + 1}`, tour ? distance(LEG * (i + 1), units) : map ? distance(map.splits[i] - map.start, units) : '', figures(clock(t, 2, true), n), d == null ? '' : delta(d)); }); if (r.penalties) row('red', '罚时', '', [inked(h('b', '', `+${r.penalties.toFixed(0)} 秒`), n)], h('small', '', '已计入总用时'));
  row('total', tour ? '到店开饭' : '冲线完赛', distance(way, units), figures(clock(r.time, 2, true), n), r.previousBest !== null ? delta(r.time - r.previousBest) : '');
  const foot = (a: string, b: string) => h('div', '', h('small', '', a), h('b', '', b)), stamp = r.best ? h('div', 'stamp', r.previousBest === null ? '首次完赛' : '破纪录啦') : null; stamp?.style.setProperty('--n', String(n + 1)); const place = ranked ? [foot('全球排名', ''), foot('距榜首', ''), foot('距前一名', '')] : [];
  paper(document.documentElement); const el = h('div', 'paper card', head('计时卡', driver ? h('span', 'who', '车手', inked(h('bdi', '', driver), 3)) : '秋林拉力', h('span', 'box', '86')), rows, h('div', 'foot', foot('极速', `${speed(r.topSpeed, units)} ${unitName(units)}`), foot('均速', whole ? `${speed(way / Math.max(1, r.time - r.penalties), units)} ${unitName(units)}` : '–'), foot('最佳成绩', best === null ? '–' : clock(best, 2, true)), ...place), h('footer', '', tour ? '淀山湖土菜馆之路 · 三段赴宴' : '淀山湖土菜馆之路 · 短途试跑'), stamp);
  const fill = (i: number, a: string, b: string) => { place[i].firstElementChild!.textContent = a; place[i].lastElementChild!.replaceChildren(...b ? [inked(h('span', '', b), i + 5)] : []); };
  return { el, text: asText(r, way, units, driver), world(w, known = false) {
    if (!ranked) return; if (!w) { place[0].replaceChildren(h('small', 'later', '当前连不上世界榜，成绩仅保存在本机。')); place[1].remove(); place[2].remove(); return; }
    fill(0, known ? '全球最佳排名' : '全球排名', `${count(w.place)} / ${count(w.of)}`); fill(1, '距榜首', w.first ? delta(w.first) : '–'); fill(2, !w.next ? '距前一名' : w.next.top ? `距前 ${w.next.place}` : `距第 ${count(w.next.place)} 名`, w.next ? delta(w.next.behind) : '–'); if (stamp && !known && w.place === 1 && w.of > 1) stamp.textContent = '世界第一';
  } };
}

// ------------------------------------------------------------------ the browser draws with the slow one of two graphics cards
/** Chrome on Windows does not follow the wish for the fast card (crbug.com/369219127); only the settings of Windows help. */
export function slowGpuNote(name: string): HTMLElement {
  const way = h('span', 'path'); for (const w of ['Windows 设置', '系统', '显示', '图形']) way.append(h('span', '', w)); const card = name.replace(/\s*\((TM|R|C)\)/gi, '').trim();
  return h('aside', 'gpu', p('', `浏览器当前正在使用 ${card || '核显'}。如果有独显想跑更流畅：`), way, p('', '添加你的浏览器，选「高性能」，然后重启浏览器即可。'));
}

// ------------------------------------------------------------------ cannot run
export function fatalPage(title: string, text: string[], reason = ''): HTMLElement {
  const again = h('button', 'again', '重试'); again.type = 'button'; again.addEventListener('click', () => location.reload()); const body = h('div', 'words', h('h1', '', title || '这个浏览器暂时跑不动'));
  if (title) for (const t of text) { if (t) body.append(p('', t)); }
  else {
    body.append(p('', '游戏需要电脑版浏览器支持 WebGPU，并提供足够的贴图槽。'),
      p('small', '请开启浏览器的硬件加速，更新显卡驱动后重试。'));
  }
  if (reason) body.append(p('small', reason)); body.append(again); return h('section', 'fatal', still(), h('div', 'tape'), body, h('div', 'tape'));
}
