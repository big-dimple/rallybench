/** Best times of this browser and the result as text. */
import type { RunResult } from '../types';
import { clock, delta, speed, unitName, type Units } from './format';

/** name, help: missing in lists of the first version */
export interface Entry { tour?: boolean; time: number; splits: number[]; penalties: number; topSpeed: number; gearbox: 'auto' | 'manual'; date: number; name?: string; help?: number }
const KEY = 'trollvei84.times', MAX = 10;

export function entries(tour = false): Entry[] {
  try { const a = JSON.parse(localStorage.getItem(tour ? KEY + '.tour' : KEY) ?? '[]'); return Array.isArray(a) ? a.filter(e => Number.isFinite(e?.time) && Array.isArray(e.splits)).sort((x, y) => x.time - y.time).slice(0, MAX) : []; } catch { return []; }
}

export function addEntry(e: Entry) { try { localStorage.setItem(e.tour ? KEY + '.tour' : KEY, JSON.stringify([...entries(e.tour), e].sort((x, y) => x.time - y.time).slice(0, MAX))); } catch { /* private window */ } }

export const day = (t: number) => new Date(t).toLocaleDateString('zh-CN', { year: 'numeric', month: 'short', day: 'numeric' });

/** The time card as plain text, for the clipboard. */
export function asText(r: RunResult, way: number, units: Units, name = ''): string {
  const best = r.previousBest !== null ? `（${r.best ? '新纪录，' : ''}${delta(r.time - r.previousBest)}）` : '';
  return [`淀山湖土菜馆之路 · ${(way / 1000).toFixed(2)} 公里`, name && `车手 ${name}`, `用时 ${clock(r.time, 2, true)}${best}`, r.splits.length ? `分段 ${r.splits.map(t => clock(t, 2, true)).join('  ')}` : '', r.penalties ? `罚时 +${r.penalties.toFixed(0)} 秒` : '', `极速 ${speed(r.topSpeed, units)} ${unitName(units)}`, location.protocol === 'https:' ? location.origin + location.pathname : ''].filter(Boolean).join('\n');
}
