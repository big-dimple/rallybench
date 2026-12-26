/** Run with node --test test/tour.test.mjs. Uses the packaged road and the normal 480 Hz physics. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/game.ts';
import { START, FINISH, LEG, TOUR, paceNotes } from '../src/game/stage.ts';
import { Ghost, loadBest, saveBest } from '../src/game/tape.ts';
import { STOPS, position, supports } from '../src/world/stops.ts';
import { stops } from '../src/render/stops.ts';
import { loadTrack } from './physics.lib.ts';

const track = await loadTrack();
const close = (a, b, tolerance = .1) => assert.ok(Math.abs(a - b) < tolerance, a + ' vs ' + b);
function runUntil(g, done, seconds) {
  for (let i = 0; i < seconds * 20 && !done(); i++) g.update(.05);
  assert.ok(done(), 'unexpected stop at ' + g.car.s);
}

test('one uninterrupted tour, two untimed turnarounds, and three legs on the replay', () => {
  const g = new Game(track);
  g.counts = false;
  g.start(true);
  g.auto = true;
  g.update(0);
  close(g.hud.toGo, 4470);
  for (const leg of [1, 2]) {
    runUntil(g, () => g.hud.leg === leg, 90);
    assert.equal(g.phase, 'countdown');
    assert.equal(g.hud.result, null);
    assert.equal(g.hud.splits.length, leg);
    assert.equal(g.view.shot, leg === 1 ? 'farm-gate' : 'pickup');
    close(g.hud.toGo, TOUR - leg * LEG);
    close(g.car.s, leg === 1 ? FINISH : START);
    const t = g.hud.time;
    g.pause();
    g.update(.1);
    g.resume();
    for (let i = 0; i < 12; i++) g.update(.1);
    close(g.hud.time, t);
    runUntil(g, () => g.phase === 'drive', 2);
    for (let i = 0; i < 25; i++) g.update(.1);
    assert.ok(g.hud.toGo < TOUR - leg * LEG - 5);
    assert.equal(g.hud.wrongWay, false);
    if (leg === 2) assert.equal(g.weather.rain, 0);
  }
  runUntil(g, () => g.phase === 'finish', 90);
  assert.equal(g.hud.toGo, 0);
  assert.equal(g.hud.result.penalties, 0);
  const total = g.hud.result.time;
  close(g.time - total, 5 + 2 + 2);
  const ghost = Ghost.from(g.tape, g.t0, g.tape.seconds, g.turns, 2);
  close(ghost.seconds, total, .2);
  g.replay();
  for (let i = 0; i < 2; i++) {
    g.playT = g.turns[i] + 1;
    g.update(0);
    assert.equal(g.hud.leg, i + 1);
    close(g.hud.time, g.hud.result.splits[i]);
  }
  g.endReplay();
  g.restart();
  g.update(0);
  assert.equal(g.hud.leg, 0);
  close(g.hud.toGo, TOUR);
  assert.equal(g.hud.splits.length, 0);
});

test('return notes swap sides and a reset points down the return leg', () => {
  const there = paceNotes(track).filter(n => n.grade);
  const back = paceNotes(track, true).filter(n => n.grade).reverse();
  assert.equal(there.length, back.length);
  there.forEach((n, i) => {
    assert.equal(back[i].side, -n.side);
    assert.equal(back[i].grade, n.grade);
    assert.equal(back[i].s0, track.length - n.s1);
    assert.equal(back[i].s1, track.length - n.s0);
  });
  const g = new Game(track);
  g.start(true);
  g.auto = true;
  runUntil(g, () => g.hud.leg === 1 && g.car.s < 1250, 100);
  const before = g.car.s;
  g.reset();
  g.update(0);
  assert.ok(g.car.s > before);
  assert.equal(g.hud.penalties, 5);
  runUntil(g, () => g.car.s < before - 10, 5);
  assert.equal(g.hud.wrongWay, false);
  g.toMenu();
  g.start(false);
  g.auto = true;
  g.update(0);
  assert.equal(g.hud.leg, undefined);
  close(g.hud.toGo, LEG);
  runUntil(g, () => g.phase === 'finish', 90);
  assert.equal(g.hud.splits.length, 3);
  assert.equal(g.hud.result.penalties, 0);
});

test('legacy best and tour best are independent', () => {
  const storage = new Map();
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    setItem: (k, v) => storage.set(k, v), getItem: k => storage.get(k),
  }});
  try {
    const sprint = { time: 64, splits: [12, 29, 52], ghost: null };
    const tour = { time: 204, splits: [65, 132], ghost: null };
    storage.set('trollvei84.best', JSON.stringify(sprint));
    assert.equal(loadBest(true), null);
    saveBest(tour, true);
    assert.deepEqual(loadBest(), sprint);
    assert.deepEqual(loadBest(true), tour);
  } finally {
    if (prior) Object.defineProperty(globalThis, 'localStorage', prior);
    else delete globalThis.localStorage;
  }
});

test('a slow or failed seat request never blocks driving or undoes a later camera choice', async () => {
  const g = new Game(track);
  g.counts=false;
  let tries = 0, finish, reject;
  g.loadSeat = () => {
    tries++;
    return new Promise((ok,fail)=>{ finish=ok; reject=fail; });
  };
  g.start(true);
  g.auto=true;
  runUntil(g,()=>g.phase==='drive',7);
  assert.equal(g.camera,'windshield');
  assert.equal(tries,0);
  g.camera='cockpit';
  g.requestSeat();
  g.requestSeat();
  assert.equal(tries,1);
  const start=g.hud.toGo;
  for(let i=0;i<24;i++) g.update(.1);
  assert.ok(g.hud.toGo<start);
  assert.equal(g.cams.windshield,true);
  reject(new Error('offline'));
  await Promise.resolve();
  assert.equal(g.hud.seat,'failed');
  assert.equal(g.camera,'windshield');
  g.camera='cockpit';
  g.requestSeat();
  assert.equal(tries,2);
  g.camera='chase';
  finish();
  await Promise.resolve();
  g.update(.1);
  assert.equal(g.camera,'chase');
  assert.equal(g.view.mode,'chase');
  g.camera='cockpit';
  g.requestSeat();
  g.update(.1);
  assert.equal(g.cams.windshield,false);
  assert.equal(tries,2);
});

test('only the posts and bench are solid, on the banks beyond both ditches', () => {
  const added = track.solids.slice(-8);
  assert.deepEqual(STOPS.map(site => supports(site).length), [2, 1, 5]);
  for (const site of STOPS) {
    const ground = track.height(site.s, site.d);
    assert.ok(ground > track.height(site.s, Math.sign(site.d) * 4) + .2);
    for (const foot of supports(site)) {
      const { s, d } = position(site, foot.x, foot.y);
      const p = track.toWorld(s, d), solid = added.shift();
      assert.equal(solid.kind, 'fixed');
      assert.ok(Math.abs(d) - foot.r > 4.8);
      close(solid.x, p.x, .001);
      close(solid.y, p.y, .001);
      close(solid.r, foot.r, .001);
      close(solid.top, ground + foot.top, .001);
      assert.ok(solid.top > p.z);
    }
  }
  assert.equal(added.length, 0);
});

test('both detail levels keep the signs and bench planted in the packaged terrain', () => {
  // Append behind existing stage geometry, as the renderer does.
  const mesh = stops(track, new Uint8Array(60), new Uint8Array(24), new Uint8Array(12));
  const indices = new Uint32Array(mesh.faces.buffer);
  const words = new Uint16Array(mesh.vertices.buffer);
  const places = new Int16Array(mesh.places.buffer);
  assert.equal(places.length / 4, words.length / 10);
  assert.deepEqual(mesh.nodes.map(n => n.name), ['inn', 'stop', 'seat']);
  let first = 3;
  for (const node of mesh.nodes) {
    const [near, far] = node.draws;
    assert.equal(near.lod, 0);
    assert.deepEqual(far, { ...near, lod: 1 });
    assert.equal(near.first, first);
    assert.ok(near.count > 0 && near.count % 3 === 0);
    first += near.count;
    let lowest = Infinity, highest = -Infinity;
    for (const i of new Set(indices.subarray(near.first, first))) {
      assert.ok(i >= 3 && i < places.length / 4);
      const s = places[4 * i] / 20, d = places[4 * i + 1] / 200;
      const h = places[4 * i + 2] / 100;
      const p = track.toWorld(s, d);
      [p.x, p.y, p.z + h].forEach((value, k) =>
        close(node.lo[k] + node.size[k] * words[i * 10 + k] / 65535, value, .04));
      lowest = Math.min(lowest, h);
      highest = Math.max(highest, h);
    }
    assert.ok(lowest < -.1, node.name + ' must reach below the bank');
    assert.ok(highest > (node.name === 'seat' ? .38 : 1.8));
  }
  assert.equal(first, indices.length);
});
