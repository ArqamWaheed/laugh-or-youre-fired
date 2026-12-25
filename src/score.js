// Turns a laugh-test recording into one honest answer: can the chest line tell a real laugh from a fake one?
import { LaughDetector } from './laugh.js';

const LOOK_BACK = [5, 0.5]; // a mark covers this many seconds before the key was pressed, not the press itself
const PASS = 0.8; // of the real ones and of the fake ones, so lopsided marks can't pass by luck
const EACH = 5; // of each kind, in each half

export function score(lines) {
  const rest = lines.find((l) => l.k === 'rest');
  if (!rest) return { problem: 'No straight-face part in this recording. Wait for the buttons to light up before you laugh.' };
  const detector = new LaughDetector();
  const marks = [];
  let before = -Infinity;
  const ordered = [...lines].sort((a, b) => (a.k === 'rest' ? a.to : a.t) - (b.k === 'rest' ? b.to : b.t));
  for (const l of ordered) {
    if (l.k === 'mouth') detector.mouth(l.t, l);
    else if (l.k === 'chest') detector.chest(l.t, l.v);
    else if (l.k === 'rest' && !detector.learn(l.from, l.to)) return { problem: 'The camera barely saw a face in the straight-face part.' };
    else if (l.k === 'mark') {
      // Never reach back into the laugh before this one.
      const from = Math.max(l.t - LOOK_BACK[0], before), to = l.t - LOOK_BACK[1];
      before = l.t;
      marks.push({ kind: l.kind, times: detector.chestTimes(from, to), mouth: detector.laughs.some((t) => t >= from && t <= to) });
    }
  }
  const usable = marks.filter((m) => m.times !== null);
  // Every second laugh of each kind sets the number. The others, never used for that, check it.
  const tune = [], check = [], seen = {};
  for (const m of usable) (((seen[m.kind] = (seen[m.kind] ?? 0) + 1) % 2) ? tune : check).push(m);
  const of = (list, kind) => list.filter((m) => m.kind === kind);
  const enough = (list) => of(list, 'real').length >= EACH && of(list, 'fake').length >= EACH;
  const right = (list, limit) => list.filter((m) => (m.times >= limit) === (m.kind === 'real')).length;
  const result = { marks: marks.length, noChest: marks.length - usable.length, mouthSaw: marks.filter((m) => m.mouth).length, all: marks };
  if (!enough(tune) || !enough(check)) return { ...result, problem: 'Too few usable laughs. It needs 10 real and 10 fake.' };

  const sizes = [...new Set(tune.map((m) => m.times))].sort((a, b) => a - b);
  const limits = sizes.slice(1).map((v, i) => (v + sizes[i]) / 2);
  const limit = limits.reduce((best, l) => (right(tune, l) > right(tune, best) ? l : best), limits[0]);
  const correct = right(check, limit);
  const passes = (kind) => right(of(check, kind), limit) / of(check, kind).length >= PASS;
  return { ...result, limit, tuned: [right(tune, limit), tune.length], checked: [correct, check.length], chestCanTell: passes('real') && passes('fake') };
}
