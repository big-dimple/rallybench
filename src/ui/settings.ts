/** The rows of the settings page, and the place where the settings are kept between visits. */
import { DEFAULT_SETTINGS, type Settings } from '../types';
import { clamp } from './format';
import { VOICE_ROWS } from './voice_rows';

const KEY = 'trollvei84.settings';
/** Graphics and sharpness follow from the measurement at the start until somebody chooses them. Before that they are not kept: a visit while the computer was busy would set them for good. The first version kept them with every other change (no `v` in the entry); of those only what the measurement cannot have chosen counts. */
let own = false;
export const chosen = () => own;

/** Settings of the last visit, or the defaults. Unknown or damaged values are ignored. */
export function loadSettings(): Settings {
  const s: any = { ...DEFAULT_SETTINGS };
  try { const o = JSON.parse(localStorage.getItem(KEY) ?? '{}'); own = o.v === 2 ? 'quality' in o : o.quality === 'ultra' || (o.maxPixels ?? 2560) !== 2560; for (const r of ROWS) if (r.key in o && r.valid(o[r.key]) && (own || (r.key !== 'quality' && r.key !== 'maxPixels'))) s[r.key] = o[r.key]; } catch { /* private window */ }
  return s;
}
/** before = what they were: tells whether somebody has just chosen the graphics or the sharpness */
export function saveSettings(s: Settings, before = s) { own ||= s.quality !== before.quality || s.maxPixels !== before.maxPixels; const { quality, maxPixels, ...rest } = s; try { localStorage.setItem(KEY, JSON.stringify({ v: 2, ...(own ? s : rest) })); } catch { /* private window */ } }

interface Base { key: keyof Settings; label: string; help: string; group?: string }
export interface Choice extends Base { kind: 'choice'; options: [value: any, label: string][]; valid(v: any): boolean }
export interface Scale extends Base { kind: 'scale'; min: number; max: number; step: number; text(v: number): string; valid(v: any): boolean }
export type Row = Choice | Scale;

const choice = (key: keyof Settings, label: string, options: [any, string][], help: string, group?: string): Choice => ({ kind: 'choice', key, label, options, help, group, valid: v => options.some(o => o[0] === v) });
const scale = (key: keyof Settings, label: string, min: number, max: number, step: number, text: (v: number) => string, help: string, group?: string): Scale => ({ kind: 'scale', key, label, min, max, step, text, help, group, valid: v => typeof v === 'number' && v >= min && v <= max });
const percent = (v: number) => v < .005 ? '关' : Math.round(v * 100) + ' %';

export const ROWS: Row[] = [
  choice('quality', '画质档位', [['low', '低'], ['medium', '中'], ['high', '高'], ['ultra', '极致']], '画质越高，路面和树木的细节越清楚。帧率偏低时可调至中或低。', '画面'),
  choice('nativeResolution', '渲染分辨率', [[false, '自适应'], [true, '原生']], '自适应会根据帧率调整分辨率。原生按屏幕像素绘制，受长边上限约束，显卡负担更高。'),
  choice('maxPixels', '长边上限', [[1280, '1280 px'], [1600, '1600 px'], [1920, '1920 px'], [2560, '2560 px'], [3840, '3840 px']], '画布长边最多使用多少像素。画面卡顿时可降低上限。'),
  scale('motionBlur', '动态模糊', 0, 1, .1, percent, '默认 30%。调低后，高速过弯时路边的景物更清楚。'),
  scale('grain', '胶片颗粒', 0, 1, .1, percent, '默认 10%。调到 0 可关闭胶片噪点。'),
  scale('fov', '视野 FOV', 50, 90, 2, v => v + '°', '原作短片机位为 66°。'),
  scale('cameraShake', '镜头抖动', 0, 1, .1, percent, '机位刚性固定在防滚架上随车身震动。'),
  choice('gearbox', '变速箱', [['auto', '自动挡'], ['manual', '手动挡']], '6 速变速箱，手动模式需自己换挡。', '驾驶'),
  choice('guidance', '新手提示', [[true, '开'], [false, '关']], '提示起步、过弯和脱困。关闭后恢复数字路书。'),
  scale('steeringHelp', '转向辅助', 0, 1, .1, percent, '侧滑时帮你修正方向。觉得车尾容易甩出去，可以调高一点。'),
  choice('units', '速度单位', [['km/h', '公里/时'], ['mph', '英里/时']], '车速与距离单位。'),
  choice('ghost', '幽灵车', [[true, '开'], [false, '关']], '把你的最佳成绩投影成一台光影幽灵车陪跑。'),
  choice('hud', '仪表盘', [[true, '开'], [false, '关']], '关掉后只留车、路和冲线时间，沉浸拉满。'),
  scale('volume', '总音量', 0, 1, .1, percent, '全局声音大小。', '音效'),
  scale('engineVolume', '引擎声浪', 0, 1, .1, percent, '发动机、涡轮泄压、变速箱啸叫。'),
  scale('effectsVolume', '路噪与雨声', 0, 1, .1, percent, '轮胎抓地、碎石打底盘、涉水与雨刮声。'), ...VOICE_ROWS,
];

/** One step to the left or right; choices stop at the ends. */
export function change(s: Settings, r: Row, dir: number): Settings {
  const v: any = s[r.key]; let n: any;
  if (r.kind === 'choice') { const i = r.options.findIndex(o => o[0] === v); n = r.options[clamp(i + dir, 0, r.options.length - 1)][0]; }
  else n = clamp(Math.round((Math.round(v / r.step) + dir) * r.step * 1000) / 1000, r.min, r.max);
  return { ...s, [r.key]: n };
}
