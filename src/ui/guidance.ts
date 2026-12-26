import type { HudState } from '../types.ts';

type Note = NonNullable<HudState['note']>;

/** Keep the original radio shorthand for experienced drivers. */
export function plainBend(text: string) {
  return text.replace(/发卡([左右])/g, '$1发卡弯')
    .replace(/([左右])([2-6])( 长弯)?/g, (_, side, grade, long) =>
      side + (+grade <= 3 ? '急弯' : long ? '长弯' : +grade >= 5 ? '缓弯' : '弯') + (long && +grade <= 3 ? ' 较长' : ''))
    .replace(' 放宽', ' 逐渐变缓').replace(' 收紧', ' 越来越急');
}

/** Advisory only. Give time to react before the turn, then clear the cue.
 * Hysteresis prevents the tip from flickering as the speed changes. */
export function slowForBend(q: Note, speed: number, braking: boolean) {
  if (!q.grade || q.grade > 4 || q.distance < 4) return false;
  const target = [0, 14, 17, 20, 23][q.grade]; // m/s
  return speed > target + (braking ? 0 : 2)
    && q.distance < speed * 1.6 + (speed * speed - target * target) / 9 + (braking ? 18 : 0);
}

/** One prompt at a time. Warnings about leaving the road have priority
 * and live in the normal alarm area, above this unobtrusive strip. */
export function drivingTip(s: HudState, stopped: number, pad: boolean, automatic: boolean, touch = false) {
  const gas = pad ? 'RT' : 'W 或 ↑', brake = pad ? 'LT' : 'S 或 ↓', hand = pad ? ' A 键' : '空格键';
  const c = s.controls;
  if (s.phase !== 'drive' || s.wrongWay || s.offRoad) return '';
  if (touch) {
    if (s.stuck) return '车卡住了？暂停后选「回到赛道」';
    if (s.gear < 0) return '倒车中，按油门切回前进';
    return stopped >= 1.35 && (!c || c.throttle < .1) ? '按住右侧油门起步' : '';
  }
  if (s.speed < 3 && c && c.handbrake > .4) return '松开' + hand + '，解除手刹';
  if (s.stuck) return '车卡住了？按 ' + (pad ? 'Y' : 'R') + ' 回到赛道（+5 秒）';
  if (s.gear < 0) return automatic ? '正在倒车，松开 ' + brake + '，按住 ' + gas + ' 前进' : '倒挡中，按 ' + (pad ? 'RB' : 'E') + ' 升挡';
  if (stopped < 1.35) return '';
  if (!automatic && !s.gear) return '空挡中，按 ' + (pad ? 'RB' : 'E') + ' 挂入一挡';
  if (c && c.brake > .25) return '松开 ' + brake + '，再按住 ' + gas + ' 前进';
  return !c || c.throttle < .1 ? '按住 ' + gas + ' 起步' : '';
}
