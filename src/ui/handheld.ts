/** The page for phones and tablets: says where the game can be played and hands the address over to the PC. It stands alone: nothing of the game is loaded. */
import './typeface.css';
import './handheld.css';
import { cleanCode } from '../net/code';
import { h } from './dom';
import { sign } from './sign';

const img = new Image(); img.alt = ''; img.className = 'photo'; img.onload = () => img.classList.add('on'); img.src = 'assets/ui/still.avif';
const title = h('div', 'title', sign(592, 108, 42), h('span', '', '淀山湖土菜馆之路'));
const room = cleanCode(new URLSearchParams(location.search).get('race')), address = location.origin + location.pathname + (room && '?race=' + room);
/** The first thing to do is a sign, the second one is only written below it. */
const act = (tag: 'a' | 'button', first: boolean, ...words: (Node | string)[]) => h(tag, first ? 'follow' : 'share', ...(first ? [sign(560, 96), h('span', '', ...words)] : words)), told = h('b', '', 'share' in navigator ? '把链接发到电脑上开玩' : '复制链接');
const share = act('button', true, told) as HTMLButtonElement; share.type = 'button'; let back = 0;
const say = (t: string) => { const old = told.textContent; clearTimeout(back); told.textContent = t; back = window.setTimeout(() => { told.textContent = old; back = 0; }, 2000); };
const copy = () => { const ok = () => say('已复制'), byHand = () => { const f = h('input'); f.value = address; f.readOnly = true; share.after(f); f.focus(); f.select(); let done = false; try { done = document.execCommand('copy'); } catch { /* not allowed */ } if (done) { f.remove(); ok(); } }; if (navigator.clipboard) navigator.clipboard.writeText(address).then(ok, byHand); else byHand(); };
share.addEventListener('click', () => { if (back) return; if ('share' in navigator) navigator.share({ title: document.title, url: address }).catch(e => { if (e?.name !== 'AbortError') copy(); }); else copy(); });
document.getElementById('view')?.remove(); document.documentElement.classList.add('handheld');
document.body.append(h('main', '', img, title, h('div', 'words', ...(room ? [h('h1', '', '收到一封联机邀约'), h('p', '', '本游戏仅支持电脑端 WebGPU，在电脑浏览器打开这个链接即可进房。'), share] : [h('h1', '', '请移步电脑端体验'), h('p', '', '这款 WebGPU 拉力游戏需要键盘或手柄，手机端仅作展示提示。把链接发到电脑上打开就能跑！'), share]))));
document.fonts.ready.then(() => { (window as any).__ready = true; });
