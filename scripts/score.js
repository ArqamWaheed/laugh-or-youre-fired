// npm run score -- sessions/<file>.jsonl
import { readFileSync } from 'node:fs';
import { score } from '../src/score.js';

const file = process.argv[2];
if (!file) { console.error('Which recording? npm run score -- sessions/<file>.jsonl'); process.exit(1); }
const r = score(readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
if (r.all) {
  console.table(r.all.map((m) => ({ marked: m.kind, 'chest, times rest': m.times?.toFixed(2) ?? 'unknown', 'mouth saw it': m.mouth })));
  console.log(`${r.marks} laughs marked. The mouth rule saw ${r.mouthSaw}. ${r.noChest} had no usable chest line.`);
}
if (r.problem) { console.log(r.problem); process.exit(1); }
console.log(`Set on ${r.tuned[1]} laughs, ${r.tuned[0]} right. Checked on ${r.checked[1]} others, ${r.checked[0]} right.`);
console.log(r.chestCanTell
  ? `The chest can tell. In src/laugh.js set chestShake to ${r.limit.toFixed(2)} and chestCanTell to true.`
  : 'The chest cannot tell well enough. Leave chestCanTell false: the game judges the mouth and the timing.');
