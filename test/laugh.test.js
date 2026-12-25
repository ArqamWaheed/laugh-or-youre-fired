import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LaughDetector, measureMouth, shake } from '../src/laugh.js';
import { score } from '../src/score.js';

const STRAIGHT = { width: 0.56, open: 0.01 }, LAUGH = { width: 0.7, open: 0.2 };
const breath = (t) => Math.sin((2 * Math.PI * t) / 4) + 0.01 * Math.sin(t * 57);
// A real laugh shakes the chest about 4.6 times a second.
const shaking = (t, from, to, size = 0.2) => (t >= from && t < to ? size * Math.sin(2 * Math.PI * 4.6 * t) : 0);
const during = (t, list) => list.some(([from, to]) => t >= from && t < to);

/** 5 s of straight face to learn from, then whatever `face` and `chest` say. */
function run({ seconds = 20, face = () => STRAIGHT, chest = breath, settings } = {}) {
  const d = new LaughDetector(settings);
  for (let i = 0; i < seconds * 30; i++) {
    const t = i / 30;
    if (i === 150) assert.ok(d.learn(0, 5));
    d.mouth(t, face(t));
    d.chest(t, chest(t));
  }
  return d;
}
const laughAt = (...list) => (t) => (during(t, list) ? LAUGH : STRAIGHT);

test('a straight face is not a laugh', () => assert.deepEqual(run().laughs, []));

test('a laugh is timed from when it began, and counted once', () => {
  const { laughs } = run({ face: laughAt([10, 12]) });
  assert.equal(laughs.length, 1);
  assert.ok(Math.abs(laughs[0] - 10) < 0.05);
});

test('a twitch, an open mouth or a closed smile is not a laugh', () => {
  assert.deepEqual(run({ face: laughAt([10, 10.2]) }).laughs, []);
  assert.deepEqual(run({ face: (t) => (t > 10 ? { ...STRAIGHT, open: 0.3 } : STRAIGHT) }).laughs, []);
  assert.deepEqual(run({ face: (t) => (t > 10 ? { ...LAUGH, open: 0.01 } : STRAIGHT) }).laughs, []);
});

test('a short dip in one laugh is still one laugh, and a later one is new', () => {
  assert.equal(run({ face: laughAt([10, 11], [11.2, 12]) }).laughs.length, 1);
  assert.equal(run({ face: laughAt([10, 11], [13, 14]) }).laughs.length, 2);
});

test('a mouth wobbling at the edge of a laugh is one laugh', () => {
  const edge = (t) => ({ width: 0.56 * (t < 10.5 || t % 0.8 > 0.6 ? 1.14 : 1.08), open: 0.08 });
  assert.equal(run({ face: (t) => (during(t, [[10, 14]]) ? edge(t) : STRAIGHT) }).laughs.length, 1);
});

test('it will not learn from a face it hardly saw', () => {
  const d = new LaughDetector();
  for (let i = 0; i < 10; i++) d.mouth(i / 30, STRAIGHT);
  assert.equal(d.learn(0, 5), false);
});

test('the chest shakes in a real laugh, at any scale or upside down, and not in a deep breath', () => {
  for (const scale of [1, -1, 0.002]) {
    const d = run({ chest: (t) => scale * (breath(t) + shaking(t, 10, 12)) });
    assert.ok(d.chestTimes(10, 12) > 5, `scale ${scale}`);
  }
  assert.ok(run({ chest: (t) => breath(t) * (t > 10 ? 3 : 1) }).chestTimes(10, 14) < 5);
});

test('the chest is only used once it has earned it, and a missing line is never a no', () => {
  const chest = (t) => breath(t) + shaking(t, 10, 12);
  assert.equal(run({ chest }).chestLaughed(10, 12), null);
  const on = run({ chest, settings: { chestCanTell: true } });
  assert.equal(on.chestLaughed(10, 12), true);
  assert.equal(on.chestLaughed(14, 16), false);
  assert.equal(on.chestLaughed(25, 27), null);
  assert.equal(shake([], 0, 2), null);
});

test('the mouth is measured against the eyes, so distance does not matter', () => {
  const face = (size) => {
    const p = Array.from({ length: 478 }, () => ({ x: 0, y: 0 }));
    p[263] = { x: 100 * size, y: 0 }; p[61] = { x: 20 * size, y: 80 }; p[291] = { x: 80 * size, y: 80 }; p[14] = { x: 0, y: 10 * size };
    return p;
  };
  assert.deepEqual(measureMouth(face(1)), measureMouth(face(2)));
  assert.equal(measureMouth([]), null);
});

/** A made-up laugh test: 10 real and 10 fake, 10 s apart. */
function recording(fakeShake) {
  const lines = [{ k: 'rest', from: 0, to: 15 }], laughs = [];
  for (let i = 0; i < 20; i++) laughs.push({ at: 20 + i * 10, kind: i % 3 === 0 || i > 13 ? 'real' : 'fake' });
  while (laughs.filter((l) => l.kind === 'real').length > 10) laughs.findLast((l) => l.kind === 'real').kind = 'fake';
  for (let i = 0; i < 225 * 30; i++) {
    const t = i / 30, now = laughs.find((l) => t >= l.at && t < l.at + 2);
    lines.push({ k: 'mouth', t, ...(now ? LAUGH : STRAIGHT) });
    lines.push({ k: 'chest', t, v: breath(t) + (now ? shaking(t, now.at, now.at + 2, now.kind === 'real' ? 0.2 : fakeShake) : 0) });
  }
  for (const l of laughs) lines.push({ k: 'mark', t: l.at + 3, kind: l.kind });
  return lines;
}

test('the laugh test says yes when the chest differs, and no when it does not', () => {
  const yes = score(recording(0.01));
  assert.deepEqual([yes.marks, yes.mouthSaw, yes.chestCanTell], [20, 20, true]);
  assert.equal(score(recording(0.2)).chestCanTell, false);
});

test('the laugh test refuses to answer from too little', () => {
  assert.ok(score([]).problem);
  const lines = recording(0.01).filter((l) => l.k !== 'mark' || l.t < 100);
  assert.match(score(lines).problem, /Too few/);
});
