/** The entry form: the name on the time card. Works with keyboard, gamepad, mouse and touch. */
import { cleanName } from '../net/name';
import { h } from './dom';
import { dinnerName, type Driver } from './driver';
import { Letters } from './letters';
import { paper } from './paper';
import { sign } from './sign';
import { hint, type Nav } from './widgets';

const REMOVE = '清除我在世界榜上的成绩';
const TURN = [hint('', '选字', '摇杆'), hint('', '下一位', 'A'), hint('', '删除', 'X'), hint('', '完成', 'B')];

export interface EntryEvents { /** what stands on the big sign, else "Start stage" */ text?: string; /** a finished name, and the form is done */ save(name: string): void; /** the big sign was used and everything is there */ go(): void; back(): void }

export class EntryForm {
  readonly name = 'entry'; readonly el: HTMLElement; readonly field: Letters;
  private go: HTMLElement; private quiet = h('button', 'quiet', REMOVE); private rule = h('p', 'rule', h('span', '', '2～16 位汉字、字母或数字'), h('span', '', '昵称同步到前后车牌，仅存本机')); private keys = h('footer', 'hints'); private index = 1;

  /** first = in front of the first start, else the form only changes the name; `about` = printed lines: what is driven */
  constructor(private driver: Driver, readonly first: boolean, about: [string, string][], private on: EntryEvents, private typing: boolean, /** takes the runs of this browser out of the table of the world; missing = there are none */ private wipe?: () => Promise<boolean>) {
    paper(document.documentElement); this.field = new Letters(driver.entered ? driver.name : '', driver.name, () => this.check());
    this.field.refused = () => { this.rule.classList.remove('bad'); void this.rule.offsetWidth; this.rule.classList.add('bad'); this.shown = performance.now(); };
    const sheet = h('div', 'paper form', h('header', '', h('div', '', h('h2', '', '车手改名'), h('p', '', '淀山湖土菜馆之路')), h('span', 'box', '86')), h('p', 'th', '车手昵称'), this.field.el, this.rule, h('div', 'foot', ...about.map(([a, b]) => h('div', '', h('small', '', a), h('b', '', b)))), h('div', 'stamp', '已登记'));
    if (first) this.wipe = undefined; this.quiet.type = 'button'; if (!this.wipe) this.quiet.textContent = '换个饭友昵称';
    this.quiet.addEventListener('click', () => {
      if (this.wipe) { void this.remove(this.wipe); return; }
      this.field.input.value = dinnerName(this.result);
      this.field.input.dispatchEvent(new Event('input'));
      this.select(1);
    }); this.quiet.addEventListener('pointermove', () => this.select(2));
    this.go = this.big(); this.el = h('section', 'page side entry', sheet, this.go, this.quiet, this.keys); this.select(1); this.hints();
  }

  /** The road sign starts the stage or saves the driver name. */
  private big(): HTMLElement {
    const text = h('span'), e = h('button', 'go', sign(this.first ? 420 : 300, 96), text);
    e.type = 'button'; text.append(this.first ? this.on.text ?? '发车' : '保存'); e.addEventListener('click', () => this.enter());
    e.addEventListener('pointermove', () => this.select(1)); return e;
  }
  /** The name that counts: what is written, or the neutral one when nothing is. '' = not finished */
  private get result() { return this.field.value.trim() ? cleanName(this.field.value) : this.driver.name; }
  private check() { if (!this.field) return; this.rule.classList.toggle('bad', performance.now() - this.shown < 600 || (!!this.field.value && !this.result && !this.field.turning && this.bad)); if (this.result) this.bad = false; }
  private bad = false; /** when a sign was refused */ private shown = -1e4;

  private enter() { const n = this.result; if (!n) { this.bad = true; this.check(); this.select(0); return; } this.on.save(n); this.on.go(); }

  /** Asks once more, then the runs are gone. */
  private async remove(wipe: () => Promise<boolean>) { const q = this.quiet; if (!this.sure) { this.sure = true; q.textContent = '再按一次永久删除'; return; } this.sure = false; q.textContent = '删除中…'; q.textContent = await wipe() ? '已删除你的成绩' : '暂时连不上世界榜，稍后再试'; }
  private sure = false;

  // ------------------------------------------------------------------ choosing
  private select(i: number) { this.index = i; this.go.classList.toggle('sel', i === 1); this.quiet.classList.toggle('sel', i === 2); this.field.el.classList.toggle('sel', i === 0); }
  open() { if (this.typing) { this.field.input.focus({ preventScroll: true }); this.field.input.select(); } else this.go.focus({ preventScroll: true }); }
  /** A letter came while something else had the cursor: it belongs to the name. */
  write() { if (document.activeElement !== this.field.input) { this.field.input.focus({ preventScroll: true }); this.field.go(99); } if (this.index !== 1) this.select(1); }
  /** Is the cursor of the keyboard in the name? */
  get writing() { return document.activeElement === this.field.input; }
  private hints() { const t = this.field.turning; this.keys.replaceChildren(...t ? TURN : [hint('↑ ↓', '选择', '摇杆'), hint('Enter', '确认', 'A'), hint('Esc', '返回', 'B')]); }
  nav(n: Nav, pad = false): boolean {
    if (this.field.turning) { if (!this.field.nav(n)) { this.select(1); this.hints(); } return true; }
    const last = this.quiet.hidden ? 1 : 2; if (n === 'back') this.on.back(); else if (n === 'up') this.select((this.index + last) % (last + 1)); else if (n === 'down') this.select((this.index + 1) % (last + 1)); else if (n !== 'ok') return false;
    else if (this.index === 0) { if (pad) { this.field.turn(true); this.hints(); } else this.select(1); } else if (this.index === 1) this.go.click(); else this.quiet.click();
    if (n === 'up' || n === 'down') { if (!pad && this.index === 0) this.field.input.focus({ preventScroll: true }); } return true;
  }
}
