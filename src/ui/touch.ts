import type { TouchDrive, TouchKey } from '../game/touch.ts';
import { h, markup } from './dom';
import './touch.css';

export class TouchLayer {
  readonly el = h('div', 'road-touch');
  private buttons = new Map<TouchKey, HTMLButtonElement>();
  private active = new Set<number>();
  private events = new AbortController();
  private landscape = matchMedia('(orientation: landscape)');
  private canDrive = false;

  constructor(private controls: TouchDrive, pause: () => void, leaveReplay: () => void) {
    const make = (key: TouchKey, label: string, path?: string) => {
      const b = h('button', 'pedal ' + key, path ? markup('<svg viewBox="0 0 36 36" aria-hidden="true"><path d="' + path + '"/></svg>') : label);
      b.type = 'button'; b.dataset.key = key; b.setAttribute('aria-label', label);
      this.buttons.set(key, b);
      b.onpointerdown = e => {
        if (!this.canDrive || e.button !== 0) return;
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        this.active.add(e.pointerId);
        this.controls.press(e.pointerId, key); this.paint();
      };
      b.onpointermove = e => {
        if (!this.active.has(e.pointerId)) return;
        const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLButtonElement>('.pedal');
        if (target && this.el.contains(target)) {
          this.controls.slide(e.pointerId, target.dataset.key as TouchKey);
          this.paint();
        }
      };
      const release = (e: PointerEvent) => {
        if (!this.active.delete(e.pointerId)) return;
        this.controls.release(e.pointerId); this.paint();
      };
      b.onpointercancel = b.onpointerup = b.onlostpointercapture = release;
      return b;
    };
    const stop = h('button', 'touch-pause', h('i'));
    stop.type = 'button'; stop.setAttribute('aria-label', '暂停比赛');
    stop.onclick = () => { if (this.canDrive) { this.clear(); pause(); } };
    const exit = h('button', 'touch-return', '返回成绩单');
    exit.type = 'button'; exit.onclick = leaveReplay;
    this.el.append(h('div', 'steer-pair', make('left', '左转', 'M23 6 11 18 23 30'), make('right', '右转', 'M13 6 25 18 13 30')),
      h('div', 'pedal-pair', make('brake', '刹车'), make('gas', '油门')), stop, exit);
    this.el.oncontextmenu = e => e.preventDefault();
    const opts = { signal: this.events.signal };
    const interrupt = () => { this.clear(); if (this.canDrive) pause(); };
    window.addEventListener('blur', interrupt, opts);
    window.addEventListener('pagehide', interrupt, opts);
    document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt(); }, opts);
    this.landscape.addEventListener('change', interrupt, opts);
  }
  update(driving: boolean, reverse: boolean) {
    if (this.canDrive !== driving) {
      this.canDrive = driving;
      if (!driving) this.clear();
    }
    const b = this.buttons.get('brake')!, label = reverse ? '倒车' : '刹车';
    if (b.textContent !== label) { b.textContent = label; b.setAttribute('aria-label', label); }
  }
  private paint() {
    const { steer, gas, brake } = this.controls;
    for (const [key, b] of this.buttons) {
      const active = key === 'gas' ? gas : key === 'brake' ? brake : key === 'left' ? steer < 0 : steer > 0;
      b.classList.toggle('held', !!active);
    }
  }
  private clear() { this.active.clear(); this.controls.clear(); this.paint(); }
  dispose() { this.events.abort(); this.clear(); this.el.remove(); }
}
