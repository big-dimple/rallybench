/** Everything that lies on the picture during the drive. update() only moves things and switches classes; texts change a few times per corner. */
import { LEG, LEGS } from '../game/stage';
import type { RaceView } from '../game/race';
import type { HudState } from '../types';
import { ledsOn } from './dash';
import { Counter, Digits } from './digits';
import { StartClock } from './clock';
import { Flag, Txt, h, markup } from './dom';
import { bend } from './drawings';
import { clock, delta, distance, speed, unitName, type Units } from './format';
import type { Place, StageMap } from './map';
import type { VoiceDesk } from '../net/voice';
import { RaceLine } from './race';
import { hint } from './widgets';
import { drivingTip, plainBend, slowForBend } from './guidance';

const DARK = 10, REV0 = 2000, REV1 = 5200;                                                              // rev bar: 10 plain segments up to the first shift light, then the 10 lights of the dash
const MAP = 250, WARN = 150;                                                                            // width of the map in 1/100 rem; a pace note's bar is full at this distance in metres
/** The keys that a new driver has to know. */
export const driveHints = () => [hint('W / ↑', '油门', 'RT'), hint('S / ↓', '刹车', 'LT'), hint('A D / ← →', '转向', '左摇杆'), hint('R', '回到赛道 +5 秒', 'Y'), hint('Esc', '暂停', 'Menu')];
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export class Hud {
  readonly el = h('div', 'hud');
  units: Units = 'km/h';
  /** the player holds a gamepad: the texts name its buttons */
  pad = false;
  guidance = true;
  touchscreen = false;
  automatic = true;
  readonly pauseButton = h('button', 'mouse-pause', h('i'), '暂停');
  private pauseUntil = 0;
  private stillSince = -1;
  private tip = new Txt();
  private tipBox = h('div', 'drive-tip', this.tip.node);
  private launch = hint('W / ↑', '按住起步', 'RT');
  private braking = false;
  private guided = false;
  private nBrake = new Txt();

  showPause() { this.pauseUntil = performance.now() + 1500; }
  /** the opponent of an online race */
  race: RaceView | null = null; /** how he is called */ mate = ''; /** talking to him */ voice: VoiceDesk | null = null; /** a search for an opponent that goes on during the drive */ readonly quest = new Txt(); private line2: RaceLine | null = null; private dot: HTMLElement | null = null;
  // time
  private time = new Counter('9:59.9'); private pen = new Txt(); private penOn: Flag; private bestLine = h('div', 'best'); private best = new Txt(); private noBest = new Flag(this.bestLine, 'none'); private split = h('div', 'split'); private sName = new Txt(); private sTime = new Txt(); private sDelta = new Txt(); private sOn = new Flag(this.split, 'on'); private sFast = new Flag(this.split, 'fast'); private seen = 0; private lineEnd = -1; private before = 0; private fined = 0;
  // speed, gear, revs
  private speed = new Digits(3); private unit = new Txt(); private gear = new Txt(); private segs: HTMLElement[] = []; private lit = 0; private shift: Flag;
  // corner
  private note = h('div', 'note'); private nOn = new Flag(this.note, 'on'); private nLeft = new Flag(this.note, 'left'); private nTight = new Flag(this.note, 'tight'); private nPlain = new Flag(this.note, 'plain'); private nGrade = new Txt(); private nText = new Txt(); private nNext = new Txt(); private nDist = new Txt(); private bar = h('i'); private arrow = markup('<svg class="arrow" viewBox="0 0 100 100"></svg>'); private drawn = -1; private lastBar = -1; private text = '';
  // map
  private seat = new Txt(); private handoff = new Txt(); private turnInfo = new Txt(); private route = new Txt(); private lastLeg?: number; private map = h('div', 'map'); private car = h('i', 'car'); private togo = new Txt(); private stage: StageMap | null = null; private pos: Place = { x: 0, y: 0, a: 0 }; private lastS = -1; private done: SVGPathElement | null = null; private doneAt = -1;
  // alarm, start, replay
  private alarm = h('div', 'alarm'); private aOn = new Flag(this.alarm, 'on'); private aText = new Txt(); private aHelp = new Txt(); private offSince = -1; private backEnd = -1; private more = 0;
  private start = new StartClock(); private keys = h('div', 'startkeys'); private kOn = new Flag(this.keys, 'on'); private open = false; private replay = h('div', 'replay'); private rOn = new Flag(this.replay, 'on'); private rTime = new Txt(); private rRate = new Txt(); private touched = 0;

  constructor() {
    const txt = (cls: string, t: Txt) => { const e = h('span', cls); e.append(t.node); return e; };
    const pen = txt('penalty', this.pen); this.penOn = new Flag(pen, 'on'); this.bestLine.append('最佳 ', this.best.node); this.split.append(txt('name', this.sName), txt('t', this.sTime), txt('d', this.sDelta));
    const gear = txt('gear', this.gear), rev = h('div', 'rev'); this.shift = new Flag(gear, 'now');
    for (let i = 0; i < 20; i++) { const s = h('i', i < DARK ? '' : i < DARK + 5 ? 'g' : i > DARK + 7 ? 'r' : 'a'); this.segs.push(s); rev.append(s); }
    this.note.append(this.arrow, txt('grade', this.nGrade), h('div', 'words', txt('text', this.nText), txt('next', this.nNext), txt('braking', this.nBrake)), h('div', 'ahead', h('span', 'track', this.bar), txt('dist', this.nDist)));
    this.alarm.append(h('div', 'tape'), h('div', 'words', txt('big', this.aText), txt('small', this.aHelp)), h('div', 'tape')); this.start.el.append(h('div','handoff',txt('turn-info',this.turnInfo),txt('turn-title',this.handoff))); this.map.append(this.car, txt('route', this.route), txt('togo', this.togo));
    this.pauseButton.type = 'button';
    this.pauseButton.title = '暂停比赛 (Esc)';
    this.pauseButton.tabIndex = -1;
    this.keys.append(this.launch, hint('A D / ← →', '转向', '左摇杆'), hint('S / ↓', '刹车', 'LT'), hint('Esc', '暂停', 'Menu')); this.replay.append(h('b', '', '回放'), txt('t', this.rTime), hint('← →', '快进快退', '摇杆'), hint('Space', '暂停', 'A'), hint('C', '切换视角', 'X'), hint('Esc', '成绩单', 'Menu'), txt('rate', this.rRate));
    this.el.append(h('div', 'shade'), txt('seat-state', this.seat), h('div', 'stage', h('div', 'now', this.time.el, pen), this.split, this.bestLine, txt('quest', this.quest)), this.note, this.map, h('div', 'cluster', rev, gear, h('div', 'v', this.speed.el, txt('unit', this.unit))), this.alarm, this.start.el, this.keys, this.tipBox, this.pauseButton, this.replay);
  }

  setMap(m: StageMap) {
    this.stage = m; const k = MAP / m.w, H = m.h * k; let t = '';
    for (const s of [m.start, ...m.splits, m.finish]) { m.at(s, this.pos); const u = Math.sin(this.pos.a) * 6.5, v = Math.cos(this.pos.a) * 6.5, x = this.pos.x * k, y = this.pos.y * k; t += `<path class="tick" d="M${(x + u).toFixed(1)} ${(y - v).toFixed(1)}L${(x - u).toFixed(1)} ${(y + v).toFixed(1)}"/>`; }
    this.map.querySelector('svg')?.remove(); this.map.prepend(markup(`<svg viewBox="-10 -10 ${(MAP + 20).toFixed(1)} ${(H + 20).toFixed(1)}" style="width:${(MAP + 20) / 100}rem;height:${((H + 20) / 100).toFixed(3)}rem"><path class="under" d="${m.path(k, 0, m.length)}"/><path class="out" d="${m.path(k, m.finish, m.length)}"/><path class="line" d="${m.path(k, 0, m.finish)}"/><path class="done"/>${t}</svg>`)); this.done = this.map.querySelector('.done'); this.lastS = this.doneAt = -1;
  }

  /** The opponent: a line below the clock and a second dot on the map. */
  private duel(v: RaceView, s: HudState) {
    if (!this.line2) { this.line2 = new RaceLine(this.voice); const st = this.el.querySelector('.stage')!; st.classList.add('two'); st.append(this.line2.el); this.dot = h('i', 'car his'); this.map.insertBefore(this.dot, this.car); } this.line2.update(v, s.time, s.phase === 'drive', this.mate || undefined);
    if (this.stage) { const k = MAP / this.stage.w / 100; this.stage.at(v.progress * this.stage.length, this.pos); this.dot!.style.transform = `translate(${(this.pos.x * k).toFixed(4)}rem,${(this.pos.y * k).toFixed(4)}rem)`; this.dot!.style.opacity = v.left ? '0' : ''; }
  }
  /** Somebody pressed a key or moved the mouse: the replay shows its keys again. */
  touch() { this.touched = performance.now(); }

  /** The line below the clock: a split, a penalty, the finish. */
  private line(name: string, time: string, diff: string, fast: boolean, end: number) { this.sName.set(name); this.sTime.set(time); this.sDelta.set(diff); this.sFast.set(fast); this.lineEnd = end; }

  /** rate = speed of the replay: less than 1 in slow motion, 0 while it is held, ±4 while it is wound */
  update(s: HudState, rate = 1) {
    const drive = s.phase === 'drive', go = s.phase === 'countdown', end = s.phase === 'finish';
    this.seat.set(s.seat === 'loading' ? '完整座舱加载中，可继续驾驶' : s.seat === 'failed' ? '座舱加载中断，可重新切换视角' : '');
    const pause = (drive || (go && !s.leg)) && !s.seat && performance.now() < this.pauseUntil;
    this.pauseButton.classList.toggle('on', pause);
    if (s.phase === 'replay') { const on = performance.now() - this.touched < 5000; this.rOn.set(on); if (on) { this.rTime.set(clock(s.time, 1, true)); this.rRate.set(!rate ? '已暂停' : Math.abs(rate) > 1 ? `${rate < 0 ? '−' : ''}${Math.round(Math.abs(rate))}×` : rate < .9 ? '慢动作' : ''); } return; } this.rOn.set(false); if (this.race) this.duel(this.race, s);
    if (s.time < this.before) this.lineEnd = this.backEnd = -1; this.before = s.time;                     // a new run
    // start: the clock says GO for another second, the first pace note takes its place
    if (go) this.open = !s.leg && s.countdown <= 1; else if (!drive || s.time > .9) this.open = false; this.start.set(go ? s.countdown : this.open ? 0 : null); this.kOn.set(go && !s.leg && this.guidance);
    const ready = (s.controls?.throttle ?? 0) > .1 && (s.controls?.brake ?? 0) < .1 && (s.controls?.handbrake ?? 0) < .1;
    if (go && !s.leg) {
      this.launch.classList.toggle('ready', ready);
      const label = ready ? '保持油门' : '按住起步';
      if (this.launch.lastElementChild!.textContent !== label) this.launch.lastElementChild!.textContent = label;
    }
    const stop = go && (s.leg === 1 || s.leg === 2);
    this.start.el.classList.toggle('stop', stop);
    this.handoff.set(!stop ? '' : s.leg === 1 ? '饭友还在村口，回去接他' : '人齐了，去土菜馆开饭');
    this.turnInfo.set(stop ? '已自动调头  ·  ' + (ready ? '保持油门' : this.touchscreen ? '按住油门出发' : '按住 ' + (this.pad ? 'RT' : 'W 或 ↑') + ' 起步') : '');
    // time
    this.time.set(Math.min(s.time, 599.9) * 10); this.penOn.set(s.penalties > 0); if (s.penalties > 0) this.pen.set(`+${s.penalties.toFixed(0)} 秒`); this.noBest.set(!s.best); if (s.best) this.best.set(clock(s.best));
    let n = 0; for (let i = 0; i < s.splits.length; i++) if (s.splits[i].time > 0) n++;
    if (n !== this.seen) { if (n > this.seen && (drive || go)) { const q = s.splits[n - 1]; this.line(s.leg === undefined ? `分段 ${n}` : LEGS[n - 1], clock(q.time), q.delta === null ? '' : delta(q.delta), (q.delta ?? 0) < 0, s.time + 5); } this.seen = n; }
    // a penalty: the car stands on the road again, or it drives on after a cut that has gained time
    const more = s.penalties - this.fined; if (more) { this.fined = s.penalties; if (more > 0 && drive) { if (s.speed < 3) { this.more = more; this.backEnd = s.time + 2.5; } else this.line('切弯罚时', '', `+${more.toFixed(0)} 秒`, false, s.time + 4); } }
    if (end && s.result) { const r = s.result, d = r.previousBest === null ? 0 : r.time - r.previousBest; this.line(s.leg === undefined ? '完赛' : '到店开饭', clock(r.time), r.previousBest === null ? '' : delta(d), d < 0, Infinity); }
    this.sOn.set(end || (drive && s.time < this.lineEnd));
    // speed, gear, revs
    this.speed.set(speed(s.speed, this.units)); this.unit.set(unitName(this.units)); this.gear.set(s.gear > 0 ? String(s.gear) : s.gear < 0 ? 'R' : 'N');
    const leds = ledsOn(s.rpm), lit = leds ? DARK + leds : Math.max(0, Math.min(DARK, Math.ceil((s.rpm - REV0) / (REV1 - REV0) * DARK)));
    while (this.lit < lit) this.segs[this.lit++].classList.add('on'); while (this.lit > lit) this.segs[--this.lit].classList.remove('on'); this.shift.set(leds > 8 && s.gear > 0 && s.gear < 6);
    this.corner(drive && !this.open && !s.wrongWay && !s.offRoad ? s.note : null, s.speed);
    // map: the dot moves smoothly, the line behind it grows every 8 metres
    if (this.lastLeg !== s.leg) {
      this.lastLeg = s.leg;
      this.lastS = this.doneAt = -1;
    }
    const toTurn = s.leg === undefined ? Infinity : s.toGo - (LEGS.length - 1 - s.leg) * LEG;
    const nearTurn = drive && toTurn <= 165;
    this.route.set(s.leg === undefined ? '' : nearTurn ? Math.ceil(toTurn) + ' 米到' + (s.leg === 0 ? '菜馆 · 自动调头接人' : s.leg === 1 ? '村口 · 接人后自动调头' : '菜馆 · 到店开饭') : (s.leg + 1) + ' / ' + LEGS.length + '  ·  ' + LEGS[s.leg]);
    const at = s.progress * (this.stage?.length ?? 0);
    if (this.stage && Math.abs(at - this.lastS) > .3) {
      const k = MAP / this.stage.w / 100; this.lastS = at; this.stage.at(at, this.pos); this.car.style.transform = `translate(${(this.pos.x * k).toFixed(4)}rem,${(this.pos.y * k).toFixed(4)}rem)`;
      const d = Math.floor(at / 8); if (d !== this.doneAt) { this.doneAt = d; const { start, finish } = this.stage, here = Math.max(start, Math.min(finish, d * 8));
        this.done!.setAttribute('d', s.leg === 1 ? this.stage.path(k * 100, here, finish) : this.stage.path(k * 100, start, here)); }
    }
    this.togo.set('还剩 ' + distance(s.toGo, this.units));
    // alarm
    if (s.offRoad && drive) { if (this.offSince < 0) this.offSince = s.time; } else this.offSince = -1;
    const lost = this.offSince >= 0 && (s.time - this.offSince > (this.guidance ? 1.15 : 2.5) || s.stuck);
    const back = s.time < this.backEnd, key = this.pad ? 'Y' : 'R';
    const alarm = drive && (s.wrongWay || lost || back);
    this.aOn.set(alarm);
    if (drive && s.wrongWay) {
      this.aText.set('方向反了');
      this.aHelp.set(this.touchscreen ? '掉头继续，或暂停后选「回到赛道」' : `掉头继续，或按 ${key} 回到赛道（+5 秒）`);
    } else if (lost) {
      this.aText.set(s.stuck ? '车卡住了' : '驶离赛道');
      this.aHelp.set(this.touchscreen ? '沿路肩开回来，或暂停后选「回到赛道」' : `沿路肩开回来，或按 ${key} 复位（+5 秒）`);
    } else if (back) {
      this.aText.set('已回到赛道');
      this.aHelp.set(`罚时 +${this.more.toFixed(0)} 秒` + (s.speed < 1 && this.guidance ? this.touchscreen ? '  ·  按住油门起步' : '  ·  按住 ' + (this.pad ? 'RT' : 'W 或 ↑') + ' 起步' : ''));
    }
    if (!drive || s.speed > .65) this.stillSince = -1;
    else if (this.stillSince < 0 || this.stillSince > s.time) this.stillSince = s.time;
    const still = this.stillSince < 0 ? 0 : s.time - this.stillSince;
    this.tip.set(!alarm && this.guidance && !s.seat ? drivingTip(s, still, this.pad, this.automatic, this.touchscreen) : '');
    this.el.classList.toggle('recovering', alarm);
  }

  private corner(q: HudState['note'], speed: number) {
    this.nOn.set(!!q);
    if (!q) { this.braking = false; return; }
    if (q.text !== this.text || this.guidance !== this.guided) {
      this.text = q.text; this.guided = this.guidance; this.braking = false;
      const [now, next] = (this.guidance ? plainBend(q.text) : q.text).split(/\s+接\s+/);
      this.nText.set(upper(now)); this.nNext.set(next ? '接 ' + next : '');
      this.note.classList.toggle('guided', this.guidance);
    }
    this.braking = this.guidance && slowForBend(q, speed, this.braking);
    this.nBrake.set(this.braking ? '入弯前减速' : '');
    if (q.grade !== this.drawn) { this.drawn = q.grade; this.arrow.innerHTML = bend(q.grade); this.nGrade.set(q.grade > 1 ? String(q.grade) : ''); this.nPlain.set(q.grade <= 1); this.nTight.set(q.grade === 1 || q.grade === 2); }
    this.nLeft.set(q.side < 0); this.nDist.set(q.distance > 5 ? Math.round(q.distance / 10) * 10 + ' 米' : this.guidance && q.grade ? '入弯' : '');
    const b = Math.round(Math.min(1, q.distance / WARN) * 160) / 160; if (b !== this.lastBar) { this.lastBar = b; this.bar.style.transform = `scaleX(${b})`; }
  }
}
