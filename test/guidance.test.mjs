/** Run with node --test test/guidance.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/game.ts';
import { Input } from '../src/game/input.ts';
import { paceNotes } from '../src/game/stage.ts';
import { plainBend, slowForBend, drivingTip } from '../src/ui/guidance.ts';
import { loadTrack } from './physics.lib.ts';

const track = await loadTrack();

test('the novice notes keep the direction, links, crests and jumps on both legs', () => {
  for (const reverse of [false, true]) {
    for (const q of paceNotes(track, reverse)) {
      const text = plainBend(q.text);
      assert.doesNotMatch(text, /[1-6]/);
      if (q.grade) assert.equal(text[0], q.side < 0 ? '左' : '右');
      for (const word of ['发卡', '接', '过坡', '飞跳']) {
        assert.equal(text.includes(word), q.text.includes(word));
      }
    }
  }
  assert.equal(plainBend('左4 长弯 接 发卡右'), '左长弯 接 右发卡弯');
  assert.equal(plainBend('右2 收紧'), '右急弯 越来越急');
});

test('advice to brake is conditional on the speed and distance, with hysteresis', () => {
  const corner = { grade: 2, distance: 25 };
  assert.equal(slowForBend(corner, 21, false), true);
  assert.equal(slowForBend(corner, 18, false), false);
  assert.equal(slowForBend(corner, 18, true), true);
  assert.equal(slowForBend(corner, 14, true), false);
  assert.equal(slowForBend({ ...corner, distance: 160 }, 21, false), false);
  assert.equal(slowForBend({ ...corner, distance: 0 }, 21, true), false);
  assert.equal(slowForBend({ ...corner, grade: 0 }, 32, false), false);
});

test('start and recovery prompts respect driver input, gear, controls and more urgent warnings', () => {
  const s = { phase: 'drive', speed: 0, gear: 1, controls: { throttle: 0, brake: 0, handbrake: 0 } };
  const tip = (pad = false, auto = true) => drivingTip(s, 2, pad, auto);
  assert.equal(drivingTip(s, .3, false, true), '');
  assert.match(tip(), /W.*↑/);
  assert.match(tip(true), /RT/);
  s.controls.throttle = 1;
  assert.equal(tip(), '');
  s.controls.handbrake = 1;
  assert.match(tip(true), /A.*手刹/);
  s.controls.handbrake = 0;
  s.gear = -1;
  assert.match(tip(true), /LT.*RT/);
  assert.match(tip(false, false), /E.*升挡/);
  s.stuck = true;
  assert.match(tip(true), /Y.*5 秒/);
  s.offRoad = true;
  assert.equal(tip(), '');
  s.offRoad = false;
  s.phase = 'replay';
  assert.equal(tip(), '');
});

function dispatch(target, type, data = {}) {
  target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), data));
}
test('Enter and loss of focus freeze a live stage without discarding time, penalties or position', () => {
  const g = new Game(track), win = new EventTarget();
  g.input.attach(win);
  g.start(true);
  for (let i = 0; i < 55; i++) g.update(.1);
  g.reset();
  dispatch(win, 'keydown', { code: 'KeyW' });
  for (let i = 0; i < 28; i++) g.update(.1);
  for (const [event, code, reason] of [['keydown', 'Enter', 'restart'], ['blur', '', 'away']]) {
    const { time, toGo } = g.hud;
    dispatch(win, event, { code });
    g.update(.05);
    assert.equal(g.phase, 'pause');
    assert.equal(g.hud.pauseReason, reason);
    assert.equal(g.hud.penalties, 5);
    assert.equal(g.hud.leg, 0);
    assert.equal(g.hud.time, time);
    assert.equal(g.hud.toGo, toGo);
    assert.equal(g.input.has('KeyW'), false);
    dispatch(win, 'focus');
    g.resume();
    g.update(.1);
    assert.equal(g.phase, 'drive');
    assert.ok(g.hud.time > time);
    assert.equal(g.hud.pauseReason, undefined);
  }
  g.input.dispose();
});

test('a pad can hold the trigger to start without also applying the menu button as a handbrake', () => {
  const win = new EventTarget(), input = new Input();
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  const pad = { index: 0, mapping: 'standard', id: 'Standard Pad', connected: true, buttons, axes: [0,0,0,0] };
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => [pad] } });
  try {
    input.attach(win);
    input.enabled = false;
    input.poll(.02);
    input.enabled = true;
    buttons[0] = { pressed: true, value: 1 };
    buttons[7] = { pressed: true, value: .8 };
    input.poll(.02);
    assert.ok(input.drive.throttle > .7);
    assert.equal(input.drive.handbrake, 0);
    buttons[0] = { pressed: false, value: 0 };
    input.poll(.02);
    buttons[0] = { pressed: true, value: 1 };
    input.poll(.02);
    assert.equal(input.drive.handbrake, 1);
    pad.connected = false;
    dispatch(win, 'gamepaddisconnected', { gamepad: pad });
    input.poll(.02);
    assert.ok(input.actions.has('away'));
    assert.equal(input.drive.throttle, 0);
  } finally {
    input.dispose();
    if (prior) Object.defineProperty(globalThis, 'navigator', prior);
    else delete globalThis.navigator;
  }
});

test('holding Menu to resume cannot pause again, even with a second controller connected', () => {
  const input = new Input();
  const pads = [0, 1].map(index => ({
    index, id: 'Standard Pad', connected: true, axes: [0,0,0,0], mapping: 'standard',
    buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
  }));
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => pads } });
  try {
    const menu = pressed => { pads[1].buttons[9] = { pressed, value: Number(pressed) }; input.poll(.02); };
    menu(false);
    menu(true);
    assert.ok(input.actions.has('pause'));
    input.enabled = false;
    menu(true);
    input.enabled = true;
    menu(true);
    assert.ok(!input.actions.has('pause'));
    menu(false);
    menu(true);
    assert.ok(input.actions.has('pause'));
    menu(true);
    assert.ok(!input.actions.has('pause'));
  } finally {
    if (prior) Object.defineProperty(globalThis, 'navigator', prior);
    else delete globalThis.navigator;
  }
});
