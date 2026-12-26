/** Local time-card identity. Preserve existing names and the per-browser driver ID. */
import { cleanName } from '../net/name';

export interface Driver { name: string; id: string; entered: boolean }
const KEY = 'trollvei84.driver';

const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
/** For people who do not want to think of a name. */
const names = [
  '油门踩到外婆家', '先到先夹肉', '红烧肉留一块', '饿到挂五挡',
  '油箱空了肚子也空', '全村等我上菜', '汤别凉了', '土鸡煲领航员',
  '饭点不堵车', '我给蹄髈占个座', '带着饭盒跑拉力', '弯道超筷',
  '米饭再来一桶', '咸肉菜饭追风手', '冲着酱鸭来的', '最后一块锅巴',
];
export function dinnerName(except = '') {
  const options = names.filter(name => name !== except);
  return options[random(1)[0] % options.length];
}

export function loadDriver(): Driver {
  let o: any = null; try { o = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { /* private window */ }
  return { name: cleanName(o?.name) || dinnerName(), id: /^[0-9a-f]{32}$/.test(o?.id) ? o.id : [...random(16)].map(b => b.toString(16).padStart(2, '0')).join(''), entered: o?.entered === true };
}
export function saveDriver(d: Driver) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* private window */ } }
