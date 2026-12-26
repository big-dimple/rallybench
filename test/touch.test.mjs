import test from 'node:test';
import assert from 'node:assert/strict';
import { Input } from '../src/game/input.ts';
import { TouchDrive } from '../src/game/touch.ts';
import { isHandheld, forced } from '../src/ui/device.ts';
import { drivingTip } from '../src/ui/guidance.ts';
import { Game } from '../src/game/game.ts';
import { loadTrack } from './physics.lib.ts';

test('phone, tablet and touch-capable PC choose the intended layout', () => {
  assert.ok(isHandheld({ userAgent: 'Android', maxTouchPoints: 5 }));
  assert.ok(isHandheld({ userAgent: 'Macintosh', maxTouchPoints: 5 }));
  assert.ok(!isHandheld({ userAgent: 'Windows NT', maxTouchPoints: 5 }));
  assert.ok(!isHandheld({ userAgent: 'Macintosh', maxTouchPoints: 0 }));
  assert.ok(!forced('?pc=0'));
  assert.ok(forced('?pc=1'));
});

test('two fingers can steer and swap pedals, with independent releases and no cross-bank stealing', () => {
  const input = new Input(), t = input.touch;
  const state = () => {
    input.poll(.016);
    const { steer, throttle, brake } = input.drive;
    return [steer, throttle, brake];
  };
  t.press(19, 'gas');
  t.press(2, 'left');
  assert.deepEqual(state(), [-1,1,0]);
  t.slide(2, 'right');
  t.slide(19, 'brake');
  assert.deepEqual(state(), [1,0,1]);
  t.slide(19, 'left');
  assert.deepEqual(state(), [1,0,1]);
  t.release(2);
  assert.deepEqual(state(), [0,0,1]);
  input.clear();
  t.slide(19, 'gas');
  assert.deepEqual(state(), [0,0,0]);
  t.release(19);
  assert.deepEqual(state(), [0,0,0]);
});

test('a second finger wins on the same side, older releases never cancel the current action', () => {
  const t = new TouchDrive();
  t.press(1, 'gas'); t.press(2, 'brake');
  assert.deepEqual([t.gas, t.brake], [0,1]);
  t.release(1);
  assert.deepEqual([t.gas, t.brake], [0,1]);
  t.press(3, 'right'); t.press(4, 'left');
  assert.equal(t.steer, -1);
  t.release(4);
  assert.equal(t.steer, 1);
  t.clear();
  assert.deepEqual([t.steer,t.gas,t.brake], [0,0,0]);
});

test('touch hints never refer to an absent keyboard, gamepad or handbrake button', () => {
  const state = { phase: 'drive', speed: 0, gear: 1, controls: { throttle: 0, brake: 0, handbrake: 0 } };
  const hint = () => drivingTip(state, 3, false, true, true);
  assert.match(hint(), /油门/);
  state.gear = -1;
  assert.match(hint(), /倒车/);
  state.stuck = true;
  assert.match(hint(), /暂停/);
  assert.doesNotMatch(hint(), /[A-Z↑↓]|手刹/);
  state.offRoad = true;
  assert.equal(hint(), '');
});

test('real car launches on the touch pedal, pause cancels held input and all mobile views stay light', async () => {
  const g = new Game(await loadTrack());
  g.counts = false;
  g.start(true);
  g.input.touch.press(4, 'gas');
  for (let i=0; i<69; i++) g.update(.1);
  assert.equal(g.phase, 'drive');
  assert.ok(g.car.speed > 1);
  g.pause();
  g.update(.05);
  assert.equal(g.input.drive.throttle, 0);
  for (const mode of ['chase','bonnet','windshield']) {
    g.changeTouchView();
    assert.equal(g.camera, mode);
  }
  g.resume();
  g.update(.05);
  assert.equal(g.hud.leg, 0);
  assert.equal(g.hud.penalties, 0);
  assert.equal(g.input.drive.throttle, 0);
});
