/** Two local time sheets. Old scores remain on the sprint sheet. */
import { TOP, placeOf, type Board } from '../net/rules';
import { LEG, LEGS, TOUR } from '../game/stage';
import { h } from './dom';
import { clock, delta, distance, speed, unitName, type Units } from './format';
import { paper } from './paper';
import { day, entries, type Entry } from './results';
import { hint, type Nav } from './widgets';

/** A line of the sheet, in seconds and metres per second. */
interface Line { place: number; name: string; time: number; splits: number[]; pen: number; top: number; gear: string; help?: number; date: number; mine: boolean; ok: boolean }
const ROWS = 10, COLUMNS = ['', '车手', '用时', '差值', '变速箱', '转向辅助', '日期'];
/** 5310 → "5,310" */
export const count = (n: number) => n.toLocaleString('en-GB');

/** Where a run stands in the world. first, next: seconds behind the best run and behind the one in front; top: the next one is the last of the printed table, not the neighbour. */
export interface Standing { place: number; of: number; first: number; next: { place: number; behind: number; top: boolean } | null }
export function standing(b: Board, time: number, tag: string): Standing {
  const place = placeOf(b, time, tag), others = b.top.filter(l => l.tag !== tag), far = place > TOP + 1, l = far ? b.top[TOP - 1] : others.filter(o => o.time <= time).at(-1) ?? others[0]; return { place, of: Math.max(b.n, place), first: place > 1 ? (time - b.top[0].time) / 1000 : 0, next: l ? { place: far ? TOP : place > 1 ? place - 1 : 2, behind: (time - l.time) / 1000, top: far } : null };
}

export class TimesPage {
  readonly name = 'besttimes'; readonly el: HTMLElement; private tour = true; private tabs: HTMLButtonElement[]; private list = h('div', 'lines'); private rail = h('i', 'rail'); private foot = h('div', 'foot'); private about = h('span'); private note = h('p', 'none'); private lines: Line[] = []; private rows: HTMLElement[] = []; private at = 0;

  /** mark = the run that somebody has just driven */
  constructor(private o: { units: Units; mark: Entry | null; back: Node; close(): void }) {
    paper(document.documentElement); const tab = (t: string, tour: boolean) => { const b = h('button', 'tab', t); b.type = 'button'; b.tabIndex = -1; b.addEventListener('click', () => this.show(tour)); return b; };
    this.tabs = [tab('三段赴宴', true), tab('短途试跑', false)]; const table = h('div', 'table', h('div', 'line th', ...COLUMNS.map(c => h('span', '', c))), this.list, this.note, this.rail); this.list.addEventListener('scroll', () => this.scrolled());
    this.el = h('section', 'page besttimes', h('div', 'tabs', ...this.tabs), h('div', 'paper sheet', h('header', '', h('div', '', h('h2', '', '成绩榜'), h('p', '', this.about)), h('span', 'box', 'AE86')), table, this.foot), h('footer', 'hints', hint('↑ ↓', '选择', '摇杆'), hint('← →', '切换榜单', '摇杆'), o.back)); this.el.tabIndex = -1;
    this.show(o.mark ? !!o.mark.tour : true);
  }
  open() { this.el.focus({ preventScroll: true }); this.choose(this.at, true); }
  nav(n: Nav): boolean {
    if (n === 'left' || n === 'right') { if (this.tour !== (n === 'left')) this.show(n === 'left'); } else if (n === 'up') this.choose(this.at - 1, true); else if (n === 'down') this.choose(this.at + 1, true); else this.o.close(); return true;
  }

  private fromHere(): Line[] { const m = this.o.mark; return entries(this.tour).map((e, i) => ({ place: i + 1, name: e.name ?? '', time: e.time, splits: e.splits, pen: e.penalties, top: e.topSpeed, gear: e.gearbox, help: e.help === undefined ? undefined : Math.round(e.help * 100), date: e.date, mine: !!m && !!m.tour === this.tour && e.date === m.date, ok: false })); }

  private show(tour: boolean) {
    this.tour = tour;
    this.tabs.forEach((t, i) => t.classList.toggle('on', tour === !i));
    this.lines = this.fromHere();
    const best = this.lines[0]?.time ?? 0;
    const line = (l: Line | null, place: string, cls = '') => h('div', 'line ' + cls + (l?.mine ? ' mark' : ''), h('span', '', place), h('span', 'driver', l ? h('bdi', '', l.name) : null), ...(l ? [h('span', '', h('b', 'inked', clock(l.time, 2, true))), h('span', '', l.time > best ? delta(l.time - best) : ''), h('span', '', l.gear === 'manual' ? '手动挡' : '自动挡'), h('span', '', l.help === undefined ? '' : l.help ? l.help + ' %' : '关'), h('span', '', day(l.date))] : COLUMNS.slice(2).map(() => h('span'))));
    this.rows = this.lines.map((l, i) => { const e = line(l, String(l.place)); (e.querySelector('.inked') as HTMLElement).style.setProperty('--n', String(i % 17)); e.addEventListener('pointermove', () => { if (this.at !== i) this.choose(i); }); return e; }); const blank = Array.from({ length: Math.max(0, ROWS - this.rows.length) }, (_, i) => line(null, this.rows.length + i < ROWS ? String(this.rows.length + i + 1) : '')); this.list.replaceChildren(...this.rows, ...blank); this.list.scrollTop = 0;
    this.about.textContent = '淀山湖土菜馆之路 · ' + distance(tour ? TOUR : LEG, this.o.units) + ' · 本机前十';
    this.note.replaceChildren(...(this.lines.length ? [] : [h('span', '', '这条路还没有成绩'), h('span', '', '跑完一趟，就能留下你的名字。')]));
    const i = this.lines.findIndex(l => l.mine); this.choose(Math.max(0, i), true); if (i > 0) { this.list.scrollTop = this.rows[Math.max(0, i - 4)].offsetTop - this.list.offsetTop; this.scrolled(); }
  }
  private scrolled() { const L = this.list, all = L.scrollHeight, seen = L.clientHeight; this.rail.style.display = all > seen + 2 ? '' : 'none'; this.rail.style.top = L.offsetTop + L.scrollTop / all * seen + 'px'; this.rail.style.height = seen / all * seen + 'px';
  }
  private choose(i: number, scroll = false) {
    this.at = Math.max(0, Math.min(this.rows.length - 1, i)); this.rows.forEach((r, k) => r.classList.toggle('sel', k === this.at)); const r = this.rows[this.at], l = this.lines[this.at], cell = (a: string, b: string) => h('div', '', h('small', '', a), h('b', '', b));
    if (scroll && r) { const L = this.list, top = r.offsetTop - L.offsetTop; if (top < L.scrollTop) L.scrollTop = top; else if (top + r.offsetHeight > L.scrollTop + L.clientHeight) L.scrollTop = top + r.offsetHeight - L.clientHeight; } this.scrolled();
    this.foot.replaceChildren(...[0, 1, 2].map(k => cell(this.tour ? LEGS[k] : `分段 ${k + 1}`, l && this.tour && k === 2 ? clock(l.time - l.pen, 2, true) : l?.splits[k] ? clock(l.splits[k], 2, true) : '–')), cell('罚时', l?.pen ? `+${l.pen} 秒` : '–'), cell('极速', l?.top ? `${speed(l.top, this.o.units)} ${unitName(this.o.units)}` : '–'), h('span', 'ok', l?.ok ? '已核验' : ''));
  }
}
