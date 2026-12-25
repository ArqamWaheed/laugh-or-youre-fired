// Turns a laugh-test recording into one honest answer: can the chest line tell a real laugh from a fake one?
import { LaughDetector } from './laugh.js';

const LOOK_BACK = [5, 0.5]; // a mark covers this many seconds before the key was pressed, not the press itself
const PASS = 0.8;

export function score(lines) {
  const rest = lines.find((l) => l.k === 'rest');
  if (!rest) return { problem: 'No straight-face part in this recording. Wait for the buttons to light up before you laugh.' };
  const detector = new LaughDetector();
  const marks = [];
  const ordered = [...lines].sort((a, b) => (a.k === 'rest' ? a.to : a.t) - (b.k === 'rest' ? b.to : b.t));
  for (const l of ordered) {
    if (l.k === 'mouth') detector.mouth(l.t, l);
    else if (l.k === 'chest') detector.chest(l.t, l.v);
    else if (l.k === 'rest' && !detector.learn(l.from, l.to)) return { problem: 'The camera barely saw a face in the straight-face part.' };
    else if (l.k === 'mark') {
      const from = l.t - LOOK_BACK[0], to = l.t - LOOK_BACK[1];
      marks.push({ kind: l.kind, times: detector.chestTimes(from, to), mouth: detector.laughs.some((t) => t >= from && t <= to) });
    }
  }
  const usable = marks.filter((m) => m.times !== null);
  // Every second laugh of each kind sets the number. The others, never used for that, check it.
  const tune = [], check = [], seen = {};
  for (const m of usable) (((seen[m.kind] = (seen[m.kind] ?? 0) + 1) % 2) ? tune : check).push(m);
  const kinds = (list) => new Set(list.map((m) => m.kind)).size;
  const right = (list, limit) => list.filter((m) => (m.times >= limit) === (m.kind === 'real')).length;
  const result = { marks: marks.length, noChest: marks.length - usable.length, mouthSaw: marks.filter((m) => m.mouth).length, all: marks };
  if (check.length < 10 || kinds(tune) < 2 || kinds(check) < 2) return { ...result, problem: 'Too few usable laughs. It needs 10 real and 10 fake.' };

  const sizes = [...new Set(tune.map((m) => m.times))].sort((a, b) => a - b);
  const limits = sizes.slice(1).map((v, i) => (v + sizes[i]) / 2);
  const limit = limits.reduce((best, l) => (right(tune, l) > right(tune, best) ? l : best), limits[0]);
  const correct = right(check, limit);
  return { ...result, limit, tuned: [right(tune, limit), tune.length], checked: [correct, check.length], chestCanTell: correct / check.length >= PASS };
}
