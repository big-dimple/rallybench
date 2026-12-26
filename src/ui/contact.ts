/** Contact between the two cars of an online race: it is chosen before the start and stays the same until the finish. The three places of the switch, the drawing of what it comes to, the field on the paper, and which choice was the last one on this computer. */
import type { RaceView } from '../game/race';
import { contactOf, type Contact } from '../net/contact';
import type { SeekView } from '../net/seek';
import { Flag, Txt, h } from './dom';
import { contactSign } from './drawings';

/** The places of the switch. */
export const PLACES: readonly (readonly [Contact, string])[] = [['auto', '自动'], ['on', '开'], ['off', '关']];
const does = (on: boolean) => (on ? '允许车身碰撞' : '幽灵穿透，不碰撞');
/** The line that belongs to a place of the switch. */
export const means = (t: Contact) => (t === 'auto' ? '网络延迟低时自动开启碰撞' : does(t === 'on'));

const KEY = 'trollvei84.contact';
/** The last choice on this computer. */
export const loadContact = (): Contact => { try { return contactOf(localStorage.getItem(KEY)); } catch { return 'auto'; } };
export const saveContact = (t: Contact) => { try { if (t === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, t); } catch { /* then it is Auto again the next time */ } };

/** Somebody was found: what is known already about the contact in the race with him. own = what was chosen here; whoever wants none gets none. */
export const agreed = (own: Contact | null, v: SeekView): Contact | null => v.contact ?? (own === 'off' ? 'off' : null);

/** The drawing: two cars that hit each other, or drive through each other. */
export class Cars { readonly el = h('span', 'cars'); private last: boolean | null = null; set(on: boolean) { if (on === this.last) return; this.last = on; this.el.replaceChildren(contactSign(on)); } }
/** The drawing and two words, in one line. */
export class Mark { readonly el: HTMLElement; private cars = new Cars(); private word = new Txt(); constructor() { const w = h('span', 'word'); w.append(this.word.node); this.el = h('span', 'mark', this.cars.el, w); } set(on: boolean) { this.cars.set(on); this.word.set(on ? '允许碰撞' : '禁止碰撞'); } }

/** What has changed since the last picture without the player's doing: he has chosen something else, or the connection has and "Auto" comes to something else now. */
export type Change = '' | 'he' | 'line';
/** ms that the line to the other one is measured before a number is shown: the first ones are far too high while the game is still busy with loading. */
const STEADY = 1000;
/** On the start list and on the sheet after the race: what holds for the race that comes, who has chosen it, and how good the line to the other one is. */
export class Field {
  /** since when the line has been measured, 0 = not yet */ static since = 0;
  readonly el: HTMLElement; private cars = new Cars(); private title = new Txt(); private who = new Txt(); private line = new Txt(); private late: Flag; private there = false; private choice: Contact | '' = ''; private on = true; private own: Contact | '' = ''; private back = false;
  constructor() { const p = (cls: string, t: Txt) => { const e = h('p', cls); e.append(t.node); return e; }, line = p('line', this.line); this.late = new Flag(line, 'late'); this.el = h('div', 'contact', this.cars.el, h('div', '', p('big', this.title), p('who', this.who), line)); }
  /** The player has chosen this himself: no reason to point at it. */
  chosen(t: Contact) { this.own = t; }
  /** name = the other one. Tells what has changed: everybody has to notice that. */
  update(v: RaceView, name: string): Change {
    const c = v.choice, on = v.touch, here = v.there !== 'nobody', shown = here || c !== 'auto', new_ = c !== this.choice, why: Change = !here || !this.there ? '' : new_ ? (c === this.own ? '' : 'he') : on !== this.on ? 'line' : ''; if (new_) { this.back = why === 'he' && c === 'auto'; this.own = ''; } this.there = here; this.choice = c; this.on = on; if (!v.ping || !here) Field.since = 0; else if (!Field.since) Field.since = performance.now(); const known = !!Field.since && performance.now() - Field.since > STEADY;
    this.el.dataset.is = shown ? (on ? 'on' : 'off') : 'none'; if (!shown) return ''; const slow = on && !v.fit && known;
    this.cars.set(on); this.title.set(on ? '允许碰撞' : '禁止碰撞'); this.who.set(this.back ? `${name} 已将碰撞设为自动` : v.touchBy === 'he' ? `${name} 已切换碰撞设置：${c === 'on' ? '开' : c === 'off' ? '关' : '自动'}` : c !== 'auto' ? does(on) : on ? '自动：当前允许车身碰撞' : '自动：当前延迟较高，禁止车身碰撞');
    this.late.set(slow); this.line.set(!here ? '' : !known ? '正在测量网络延迟' : `延迟 ${Math.round(v.ping)} 毫秒${slow ? '：碰撞反馈可能滞后' : v.direct ? '' : '，经服务器中继'}`); if (why) { this.el.classList.remove('changed'); void this.el.offsetWidth; this.el.classList.add('changed'); } return why;
  }
}
/** The same for the headline of the room, when "ready" has to be said once more because of it. */
export const changed = (why: Change, v: RaceView, name: string) => (why === 'he' ? (v.choice === 'auto' ? `${name} 已将碰撞设为自动，当前为${v.touch ? '开启' : '关闭'}。` : `${name} 已切换碰撞设置：${v.choice === 'on' ? '开' : '关'}。`) : v.touch ? '当前网络良好，已开启车身碰撞。' : '当前网络延迟较高，已关闭车身碰撞。');
