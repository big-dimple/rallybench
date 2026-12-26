/** The search for an opponent whom nobody knows (src/net/seek.ts), as the player sees it: the choice between a stranger and a friend, the page of the search, the question when somebody was found in the middle of something else.
 *
 * The search is composed like the loading screen of a race: title and road sign above, the big stage map in the middle, the two start numbers below. So nothing jumps when one follows the other. */
import type { SeekView, Seeker } from '../net/seek';
import type { Contact } from '../net/contact';
import { agreed } from './contact';
import { Flag, Txt, h } from './dom';
import { Lights } from './lights';
import type { StageMap } from './map';
import { titleSign } from './pages';
import { BigMap } from './roadmap';
import { List, Plate, cap, enter, type Nav } from './widgets';

/** After so many seconds the page says that it can take a while; seconds without a line to the server until it says so; seconds that a piece of news stays. */
const LONG = 40, CUT = 3, NEWS = 7;
/** How long the search has taken: 0:42. */
export const waited = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
/** Is there a search? */
export const seeks = (v: SeekView) => v.state !== 'off';
/** 76 人在线，3 人匹配中，2 场比赛进行中 */
export const crowd = (v: { online: number; looking: number; races?: number }, mine = true) => [v.online ? v.online.toLocaleString('zh-CN') + ' 人在线' : '', !v.online && !v.looking ? '' : mine && v.looking < 2 ? '暂时没有其他人匹配' : v.looking ? v.looking.toLocaleString('zh-CN') + ' 人匹配中' : '', v.races ? `${v.races.toLocaleString('zh-CN')} 场比赛进行中` : ''].filter(Boolean).join('，');

/** What the place of the opponent says while he is looked for. The same on the loading screen of a race (Arrival) and on the page of the search. */
export class Quest {
  private state = ''; private since = 0; private news = 0; private clock = 0;
  private long: Flag; constructor(private plate: Plate) { this.long = new Flag(plate.el, 'long'); }
  /** own = what was chosen here for the contact between the cars */
  tick(v: SeekView, dt: number, no: string, own: Contact | null = null) {
    this.clock += dt; if (v.state !== this.state) { if (v.news === 'lost' && v.state === 'looking' && (this.state === 'found' || this.state === 'go')) this.news = this.clock + NEWS; this.state = v.state; this.since = this.clock; } const P = this.plate, cut = v.state === 'line' && this.clock - this.since > CUT, hit = v.state === 'found' || v.state === 'go', both = agreed(own, v);
    P.el.dataset.seek = cut ? 'cut' : v.state; this.long.set(v.name.length > 12);
    if (hit) P.set(no, '', '', v.name, (v.state === 'go' ? '双方已同意，准备发车' : v.me && !v.he ? '已找到对手，等待你回答' : v.he ? '对手已同意' : '已找到对手') + (both && both !== 'auto' && both !== own ? '，碰撞' + (both === 'on' ? '开启' : '关闭') : ''));
    else P.set('?', waited(v.time), '', cut ? '连接中断' : '正在匹配对手', cut ? '正在尝试重新连接服务器' : v.state === 'line' ? '正在询问服务器' : this.clock < this.news ? `${v.name} 已离开，继续匹配` : crowd(v), true);
  }
}

/** Seconds that are left, as a line that runs out. */
export class Rest {
  readonly el: HTMLElement; private line = h('i'); private left = new Txt(); private all = 0; private on: Flag;
  constructor() { const b = h('b'); b.append(this.left.node); this.el = h('div', 'rest', h('span', '', this.line), b); this.on = new Flag(this.el, 'on'); }
  set(left: number) { this.on.set(left > 0); if (left <= 0) { this.all = 0; return; } this.all = Math.max(this.all, Math.ceil(left)); this.left.set(`${Math.ceil(left)} 秒`); this.line.style.transform = `scaleX(${(left / this.all).toFixed(4)})`; }
}

/** Number discs at the end of a road sign: who drives. */
export const discs = (...no: string[]) => h('span', 'discs', ...no.map((n, i) => h('b', 'number' + (n === '?' ? ' open' : i ? ' his' : ''), n)));

export interface SearchDesk { seek: Seeker; /** name of the driver */ me: string; /** what was chosen for the contact between the cars, null = not known here */ contact: Contact | null; map: StageMap | null; /** the stage while the search goes on, null = not here */ drive: (() => void) | null; stop(): void }
/** The page of the search. big, lights = the drawing of the loading screen, when the page comes right after it. */
export class SearchPage {
  readonly name = 'search'; readonly el: HTMLElement; private own = new Plate(''); private his = new Plate('mate'); private quest = new Quest(this.his); private list: List; private word = new Txt(); private last = performance.now(); private actions: HTMLElement;
  constructor(private o: SearchDesk, private big = new BigMap(true), private lights = new Lights(big), kept = false) {
    const say = h('p', 'word'); say.append(this.word.node); this.list = new List([...(o.drive ? [{ label: '边驾驶边等待', run: () => { if (!this.hit) o.drive!(); } }] : []), { label: '停止匹配', run: () => o.stop() }], 520, 72, it => (it.label === '停止匹配' ? cap('Esc', 'B') : enter()));
    this.actions = h('div', 'actions', this.list.el, say); this.el = h('section', 'page load two search' + (kept ? ' kept' : ''), h('header', '', titleSign(), h('p', 'sub', '第 7 特殊赛段 · 湿滑柏油 · 双车加宽')), big.el, this.own.el, this.his.el, this.actions);
    if (o.map) big.setMap(o.map, true); big.own.pace = 1.5; big.own.target = 0; this.live();
  }
  /** Somebody was found: nothing to choose any more. */
  private get hit() { const s = this.o.seek.view.state; return s === 'found' || s === 'go'; }
  live() {
    const now = performance.now(), dt = Math.min(.1, (now - this.last) / 1000), v = this.o.seek.view, B = this.big, [a, b] = v.side ? ['17', '84'] : ['84', '17']; this.last = now; this.quest.tick(v, dt, b, this.o.contact); this.own.set(a, '', '', this.o.me, (this.hit ? '你' : '你的车号 ' + a) + (this.o.contact && this.o.contact !== 'auto' ? '，碰撞' + (this.o.contact === 'on' ? '开启' : '关闭') : '')); B.own.no.set(a); B.his!.no.set(b); B.met = this.lights.met; this.el.classList.toggle('both', B.met); this.el.classList.toggle('hit', this.hit); B.tick(dt); this.lights.tick(v, dt);
    this.word.set(this.hit ? '' : v.state === 'line' ? '' : !this.o.drive ? (v.time > LONG ? '匹配可能需要一些时间，请耐心等待。' : '') : v.time > LONG ? '匹配可能需要一些时间。驾驶时会继续匹配，找到对手后会询问你。' : '驾驶时会继续匹配对手。');
  }
  open() { this.list.select(this.list.index); }
  nav(n: Nav): boolean { if (n === 'back') { this.o.stop(); return true; } return !this.hit && this.list.nav(n); }
}
