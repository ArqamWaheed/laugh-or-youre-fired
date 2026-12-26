// The script, and what happens to you. `wait` is the silence after a line, in seconds. `sound` is what you hear in it.

const PIZZA = 'A pizza can feed a family of four.';

export const ROUNDS = [
  { id: 'pizza', about: 'The pizza joke', laugh: true, lines: [
    { say: "Before the layoffs, a little joke.", wait: 0.7 },
    { say: "What's the difference between this company and a pizza?", wait: 1.1 },
    { say: PIZZA, punch: true },
  ] },
  { id: 'family', about: 'The family joke', laugh: true, lines: [
    { say: "We're a family here.", wait: 0.9 },
    { say: "That's why nobody's getting paid.", punch: true },
  ] },
  { id: 'divorce', about: "Greg's divorce", laugh: false, caught: "You laughed at Greg's divorce.", lines: [
    { say: 'My wife left me on Sunday.', wait: 2 },
    { say: 'She took the dog.', wait: 2.6, takesDog: true, sound: 'cough' },
    { say: 'The dog looked relieved.' },
  ] },
  { id: 'pension', about: 'Your pension', laugh: false, caught: 'You laughed at your own pension.', lines: [
    { say: "We've replaced your pension with a ping pong table.", wait: 2 },
    { say: "That's not the joke. The joke is next." },
  ] },
  { id: 'birthday', about: "Greg's birthday", laugh: false, caught: "You laughed at Greg's birthday.", lines: [
    { say: "It's my birthday today.", wait: 1.4 },
    { say: "Nobody said anything. It's fine.", wait: 2.8, sound: 'pingpong' },
    { say: "I bought my own cake. It says 'Team'." },
  ] },
  { id: 'again', about: 'The pizza joke, again', laugh: true, lines: [
    { say: 'Some of you missed the pizza one.', wait: 1 },
    { say: "What's the difference. Between this company. And a pizza?", wait: 1.8 },
    { say: PIZZA, punch: true },
  ] },
];

export const ENDING = [
  { say: "Quick one from me. What's the difference between this company and a pizza?", wait: 1.1 },
  { say: PIZZA },
];

export const LAUGH_WINDOW_S = 4; // after the punchline
export const STRAIGHT_WINDOW_S = 2.5; // after the last sad line
export const EARLY_OK_S = 0.3; // people start to laugh as the punchline starts
export const WARNINGS = 1; // mistakes HR forgives

/**
 * What HR makes of one round. `laughs` are the times you began to laugh.
 * chest is true, false, or null when it isn't known. Null is never held against you.
 */
export function judge(round, { start, punch, end, laughs, chest = null }) {
  const mine = laughs.filter((t) => t >= start && t <= end);
  if (!round.laugh) {
    return mine.length ? { ok: false, text: round.caught } : { ok: true, text: 'Correct. That was not a joke.' };
  }
  if (mine.some((t) => t < punch - EARLY_OK_S)) return { ok: false, text: 'You laughed before the punchline. Greg noticed.' };
  if (!mine.length) return { ok: false, text: "You didn't laugh. Greg noticed." };
  if (chest === false) return { ok: false, text: "Your face laughed. Your chest didn't. HR would like a word." };
  return { ok: true, text: 'Convincing. You may keep your dental.' };
}

/** One line of your performance review: what was measured, not whether you meant it. `times` is the chest against its resting shake, or null. */
export function review(round, { start, punch, end, laughs, times = null }) {
  const mine = laughs.filter((t) => t >= start && t <= end);
  if (!round.laugh) return mine.length ? 'You laughed.' : 'Straight face.';
  if (mine.some((t) => t < punch - EARLY_OK_S)) return 'You laughed too early.';
  if (!mine.length) return 'No laugh.';
  const shook = times === null ? '' : ` Your chest shook ${times.toFixed(1)} times as much as at rest.`;
  return `Laughed ${Math.max(0, mine[0] - punch).toFixed(1)} s into the punchline.${shook}`;
}
