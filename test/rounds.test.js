import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { ENDING, ROUNDS, judge, review } from '../src/rounds.js';

const joke = ROUNDS[0], sad = ROUNDS.find((r) => r.id === 'divorce');
const at = (laughs, more) => ({ start: 0, punch: 5, end: 10, laughs, ...more });

test('a joke needs a laugh after the punchline', () => {
  assert.equal(judge(joke, at([6])).ok, true);
  assert.match(judge(joke, at([])).text, /didn't laugh/);
  assert.match(judge(joke, at([4])).text, /before the punchline/);
  assert.equal(judge(joke, at([4, 6])).ok, false);
  assert.equal(judge(joke, at([4.8])).ok, true);
});

test('a laugh left over from the round before does not count', () => {
  assert.equal(judge(sad, at([-1])).ok, true);
  assert.equal(judge(joke, at([-1])).ok, false);
});

test('a sad round needs a straight face', () => {
  assert.equal(judge(sad, at([])).ok, true);
  assert.equal(judge(sad, at([3])).text, "You laughed at Greg's divorce.");
});

test('only a chest that is known to be still gets you in trouble', () => {
  assert.match(judge(joke, at([6], { chest: false })).text, /Your chest didn't/);
  assert.equal(judge(joke, at([6], { chest: null })).ok, true);
  assert.equal(judge(joke, at([6], { chest: true })).ok, true);
});

test('the review says what was measured, and leaves out a chest it could not read', () => {
  assert.equal(review(joke, at([6.24], { times: 3.41 })), 'Laughed 1.2 s into the punchline. Your chest shook 3.4 times as much as at rest.');
  assert.equal(review(joke, at([4.8])), 'Laughed 0.0 s into the punchline.');
  assert.equal(review(joke, at([4, 6], { times: 3 })), 'You laughed too early.');
  assert.equal(review(joke, at([-1])), 'No laugh.');
  assert.equal(review(sad, at([3])), 'You laughed.');
  assert.equal(review(sad, at([])), 'Straight face.');
});

test('every joke has one punchline, every sad round has none, and every line has a recording', () => {
  for (const r of ROUNDS) {
    assert.equal(r.lines.filter((l) => l.punch).length, r.laugh ? 1 : 0, r.id);
    assert.equal(Boolean(r.caught), !r.laugh, r.id);
    assert.ok(r.about, r.id);
    r.lines.forEach((_, i) => assert.ok(existsSync(new URL(`../ui/voice/${r.id}-${i}.ogg`, import.meta.url)), `${r.id}-${i}`));
  }
  ENDING.forEach((_, i) => assert.ok(existsSync(new URL(`../ui/voice/ending-${i}.ogg`, import.meta.url))));
});
