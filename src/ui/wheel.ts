import { h } from './dom';
import { channels, isWheel, wheelProfile, readWheel, saveWheel, travel, valid, type Profile } from '../game/wheel';

const steps = [
  '把方向盘回正，依次踩下并松开每个踏板，然后捕获空位。',
  '把方向盘打死到最左边并保持。',
  '把方向盘打死到最右边并保持。',
  '回正方向盘，油门踩到底并保持。',
  '松开油门，刹车踩到底并保持。',
  '松开踏板，按住升挡拨片。',
  '松开其他按键，按住降挡拨片。',
  '按住一个按键作为手刹。',
  '按住一个按键用于联机语音对讲。',
  '检查进度条，回正方向盘并松开所有踏板后保存。',
];
const buttons = ['up', 'down', 'hand', 'talk'] as const;

export function wheelPage(close: () => void) {
  const device = h('select'), message = h('p', 'wheel-message'), prompt = h('h2'), count = h('small');
  device.setAttribute('aria-label', '方向盘设备');
  const next = h('button', 'wheel-next'), skip = h('button', '', '跳过'), restart = h('button', '', '重新来过');
  const forget = h('button', '', '忘掉此方向盘'), back = h('button', '', '返回');
  const rows = h('div', 'wheel-bars'), actions = h('div', 'wheel-actions', next, skip, restart, forget);
  const bars = ['转向', '油门', '刹车'].map(label => {
    const line = h('i'), text = h('b');
    rows.append(h('div', '', label, h('span', '', line), text));
    return (x: number, center = false) => {
      const pct = Math.round(100 * x);
      line.style.width = Math.abs(pct) / (center ? 2 : 1) + '%';
      line.style.left = (center ? 50 + Math.min(0, pct / 2) : 0) + '%';
      text.textContent = pct + '%';
    };
  });
  const keys = h('p', 'wheel-keys');
  const el = h('section', 'page plate wheel-setup', h('div', 'body',
    h('header', '', h('h1', '', '方向盘校准'), back), device, count, prompt, rows, keys, message, actions,
    h('small', '', '使用拨片换挡请在设置里把变速箱切到「手动挡」。发车前回正方向盘并松开踏板。')));
  message.setAttribute('role', 'status');
  let step = 0, rest: number[] = [], draft: Partial<Profile> = {}, list = '';
  const pads = () => Array.from(navigator.getGamepads?.() ?? []).filter((g): g is Gamepad => !!g?.connected);
  const selected = () => pads().find(g => g.index === Number(device.value));
  function start() {
    const g = selected(), profile = wheelProfile();
    draft = g ? { id: g.id, axes: g.axes.length, buttons: g.buttons.length } : {};
    show(g && profile && g.id === profile.id && g.axes.length === profile.axes && g.buttons.length === profile.buttons ? -1 : 0);
  }
  function show(i: number) {
    step = i;
    count.textContent = i < 0 ? '已校准' : `第 ${i + 1} / ${steps.length} 步`;
    prompt.textContent = i < 0 ? '试试转动方向盘、踩踏板和按按钮看响应。' : steps[i];
    next.textContent = i < 0 ? '重新校准' : i === 9 ? '保存' : '捕获';
    skip.hidden = i < 5 || i > 8; restart.hidden = i <= 0; forget.hidden = !wheelProfile();
    message.textContent = device.value ? '保持动作，点击「捕获」或按 Enter。' : '插上方向盘并任意按一个键，浏览器需将其识别为手柄设备。';
    if (i === 9 || i < 0) message.textContent = '转动方向盘并踩下踏板检查行程。';
  }
  function capture() {
    const g = selected();
    if (!g || g.id !== draft.id || g.axes.length !== draft.axes || g.buttons.length !== draft.buttons) return start();
    const now = channels(g), error = (text: string) => { message.textContent = text; };
    if (step < 0) return show(0);
    if (step === 0) rest = now;
    else if (step <= 4) {
      const t = travel(rest, now, step <= 2 ? g.axes.length : now.length);
      if (!t) return error('没有检测到清晰行程，请将控制器保持在行程尽头。');
      if (step === 1) draft.left = t;
      if (step === 2) {
        if (t.channel !== draft.left!.channel || (t.end - t.rest) * (draft.left!.end - t.rest) >= 0) return error('请使用同一转向轴，向相反方向打满。');
        draft.right = t;
      }
      if (step >= 3 && t.channel === draft.left!.channel) return error('请先回正方向盘，再捕获踏板。');
      if (step === 3) draft.gas = t;
      if (step === 4) {
        draft.brake = t;
        if (!valid(draft as Profile)) return error('请松开油门，只踩刹车。');
      }
    } else if (step < 9) {
      const pressed = g.buttons.flatMap((b, i) => b.pressed ? [i] : []);
      if (pressed.length !== 1) return error('请只按住一个按键，或选择「跳过」。');
      const candidate = { ...draft, [buttons[step - 5]]: pressed[0] };
      if (!valid(candidate as Profile)) return error('这个按键已分配，请换一个或选择「跳过」。');
      draft = candidate;
    } else {
      const p = draft as Profile;
      if (!valid(p)) return error('校准尚未完成，请选择「重新来过」。');
      const r = readWheel(p, g);
      if (r.gas || r.brake || r.up || r.down || r.hand || r.talk || Math.abs(r.steer) > .12) return error('请回正方向盘并松开所有控制器后保存。');
      const saved = saveWheel(p);
      start(); message.textContent = saved ? '已保存到这台设备。' : '浏览器存储不可用，校准仅在本次访问中有效。';
      return;
    }
    show(step + 1);
  }
  function update() {
    const all = pads(), signature = JSON.stringify(all.map(g => [g.index, g.id, g.axes.length, g.buttons.length]));
    if (signature !== list) {
      list = signature;
      const preferred = all.find(g => wheelProfile()?.id === g.id) ?? all.find(isWheel) ?? all[0];
      device.replaceChildren(...all.map(g => new Option(g.id, String(g.index))));
      if (preferred) device.value = String(preferred.index);
      else device.append(new Option('等待方向盘连接…', ''));
      next.disabled = device.disabled = !preferred;
      start();
    }
    const g = all.find(g => g.index === Number(device.value)), p = step < 0 ? wheelProfile() : draft as Profile;
    const r = g && p && valid(p) ? readWheel(p, g) : null;
    bars[0](r?.steer ?? 0, true); bars[1](r?.gas ?? 0); bars[2](r?.brake ?? 0);
    keys.textContent = r ? [r.up && '升挡', r.down && '降挡', r.hand && '手刹', r.talk && '对讲'].filter(Boolean).join('   ·   ') :
      g ? channels(g).slice(0, g.axes.length).map((x, i) => 'A' + (i + 1) + '  ' + x.toFixed(2)).join('    ') : '';
  }
  device.onchange = start; back.onclick = close; next.onclick = capture;
  skip.onclick = () => show(step + 1);
  restart.onclick = () => { start(); show(0); };
  forget.onclick = () => { const saved = saveWheel(null); start(); if (!saved) message.textContent = '浏览器存储不可用，已在本次访问中清除校准。'; };
  return { name: 'wheel', el, open() { update(); next.focus(); }, update, nav() { return true; } };
}
