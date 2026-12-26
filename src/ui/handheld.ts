/** Small fallback for mobile browsers without WebGPU. No stage downloads. */
import './typeface.css';
import './handheld.css';
import { h } from './dom';
import { sign } from './sign';

const img = new Image(); img.alt = ''; img.className = 'photo'; img.onload = () => img.classList.add('on'); img.src = 'assets/ui/still.avif?v=86';
const title = h('div', 'title', sign(592, 108, 42), h('span', '', '淀山湖土菜馆之路'));
const address = location.origin + location.pathname;
/** The first thing to do is a sign, the second one is only written below it. */
const act = (tag: 'a' | 'button', first: boolean, ...words: (Node | string)[]) => h(tag, first ? 'follow' : 'share', ...(first ? [sign(560, 96), h('span', '', ...words)] : words)), told = h('b', '', 'share' in navigator ? '分享游戏链接' : '复制链接');
const share = act('button', true, told) as HTMLButtonElement; share.type = 'button'; let back = 0;
const say = (t: string) => { const old = told.textContent; clearTimeout(back); told.textContent = t; back = window.setTimeout(() => { told.textContent = old; back = 0; }, 2000); };
const copy = () => { const ok = () => say('已复制'), byHand = () => { const f = h('input'); f.value = address; f.readOnly = true; share.after(f); f.focus(); f.select(); let done = false; try { done = document.execCommand('copy'); } catch { /* not allowed */ } if (done) { f.remove(); ok(); } }; if (navigator.clipboard) navigator.clipboard.writeText(address).then(ok, byHand); else byHand(); };
share.addEventListener('click', () => { if (back) return; if ('share' in navigator) navigator.share({ title: document.title, url: address }).catch(e => { if (e?.name !== 'AbortError') copy(); }); else copy(); });
document.getElementById('view')?.remove(); document.documentElement.classList.add('handheld');
document.body.append(h('main', '', img, title, h('div', 'words', h('h1', '', '当前浏览器不支持 WebGPU'), h('p', '', '如果在应用内打开，请换用系统浏览器。仍无法启动时，可以把链接发到其他设备。'), share)));
document.fonts.ready.then(() => { (window as any).__ready = true; });
