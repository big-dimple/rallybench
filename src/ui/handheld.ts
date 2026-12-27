/** Phones and tablets only load this page, even with WebGPU. */
import './typeface.css';
import './handheld.css';
import { h } from './dom';
import { sign } from './sign';

const img = new Image(); img.alt = ''; img.className = 'photo'; img.onload = () => img.classList.add('on'); img.onerror = () => { img.onerror = null; img.src = './preview.jpg?v=86'; };
img.src = 'assets/ui/still.avif?v=86';
const title = h('div', 'title', sign(592, 108, 42), h('span', '', '淀山湖土菜馆之路'));
const address = location.origin + location.pathname;
const caption = h('span', '', '复制游戏链接');
const copy = h('button', 'follow', sign(560, 96), caption);
copy.type = 'button';
caption.setAttribute('aria-live', 'polite');
const link = h('input');
link.readOnly = true;
link.value = address;
link.setAttribute('aria-label', '游戏链接');
link.hidden = true;
let timer = 0;
copy.onclick = async () => {
  try {
    await navigator.clipboard.writeText(address);
  } catch {
    link.hidden = false;
    link.focus();
    link.select();
    try { if (!document.execCommand('copy')) return; } catch { return; }
    link.hidden = true;
  }
  caption.textContent = '链接已复制';
  clearTimeout(timer);
  timer = window.setTimeout(() => { caption.textContent = '复制游戏链接'; }, 2000);
};
const share = h('button', 'share', '分享链接到电脑');
share.type = 'button';
share.hidden = typeof navigator.share !== 'function';
share.onclick = async () => {
  try { await navigator.share({ title: document.title, url: address }); }
  catch (e) { if ((e as Error).name !== 'AbortError') copy.click(); }
};

document.getElementById('view')?.remove();
document.documentElement.classList.add('handheld');
const words = h('div', 'words', h('h1', '', '请在电脑上打开'),
  h('p', '', '这场拉力赛仅支持电脑。把链接发到电脑，在支持 WebGPU 的浏览器里用键盘或手柄开车。'),
  copy, link, share);
document.body.append(h('main', '', img, title, words));
document.fonts.ready.then(() => { (window as any).__ready = true; });
