/** Run with node --test test/tour.test.mjs. Uses the packaged road and the normal 480 Hz physics. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/game.ts';
import { START, FINISH, LEG, TOUR, paceNotes } from '../src/game/stage.ts';
import { Ghost, loadBest, saveBest } from '../src/game/tape.ts';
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

test('the bus stop and the produce stand have solid supports off the race line',()=>{
  for(const [s,d] of [[10.65,4.15],[1498.3,-4.2]]) {
    const pos=track.toWorld(s,d), centre=track.toWorld(s,0);
    const supports=track.solids.filter(q=>q.kind==='fixed' && Math.hypot(q.x-pos.x,q.y-pos.y)<1.46);
    assert.ok(supports.length>=9);
    assert.ok(supports.every(q=>Math.hypot(q.x-centre.x,q.y-centre.y)-q.r>2.8));
  }
});
