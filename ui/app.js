import { LaughDetector } from '../src/laugh.js';
import { EARLY_OK_S, ENDING, LAUGH_WINDOW_S, ROUNDS, STRAIGHT_WINDOW_S, WARNINGS, judge, review } from '../src/rounds.js';
import { openCamera } from './camera.js';
import { drawChest } from './chest-line.js';
import { Person, ease, mouthPath } from './people.js';

const $ = (id) => document.getElementById(id);
const now = () => Date.now() / 1000;

const LEARN_S = 6; // straight face before Greg lets you in
const CHEST_WAIT_S = 20; // the chest line can start late. After this long, Greg starts without it
const PROBLEM_S = 1; // shorter camera warnings are flicker
const CALM_S = 1; // quiet needed before the next round, so one laugh can't cost you two
const LATE_S = 1; // a laugh and the chest line reach the game this late
const LAUGH_ON_S = 3; // how long everyone keeps laughing with you
const PRACTICE_S = 20;

let game = null; // the call you're in: { stop: AbortController, closeCamera, detector, laughs, ... }
let muted = false;
let audio = null;
let lastMode = null;
let plays = 0; // each new game, someone else forgets to laugh. Nothing is saved.
const TEAM = ['dave', 'priyanka', 'tomasz', 'odile'];
const sounds = new Set();

/** Plays a sound from ui/sound. Returns a function that fades it out fast. */
function sound(name, volume, loop = false) {
  const s = new Audio(`sound/${name}.ogg`);
  Object.assign(s, { volume, loop, muted });
  sounds.add(s);
  const end = () => { s.pause(); sounds.delete(s); };
  s.onended = end;
  s.play().catch(end);
  return () => {
    const fade = setInterval(() => { if (s.volume > volume / 4) s.volume -= volume / 4; else { clearInterval(fade); end(); } }, 10);
  };
}
const silence = () => { for (const s of sounds) s.pause(); sounds.clear(); };
const yourMouth = { w: 15, open: 0, curve: 0 };

const lobbyGreg = new Person('greg');
$('lobby').append(lobbyGreg.el);

/** Waits, or stops the whole call if you left. */
function wait(seconds) {
  const { signal } = game.stop;
  return new Promise((done, stopped) => {
    if (signal.aborted) { stopped(signal.reason); return; }
    const leave = () => { clearTimeout(timer); stopped(signal.reason); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', leave); done(); }, seconds * 1000);
    signal.addEventListener('abort', leave, { once: true });
  });
}

/** Someone says a line: voice, caption and mouth together. Without sound it takes about as long as reading it. */
async function say(person, name, text) {
  const { signal } = game.stop;
  signal.throwIfAborted();
  $('caption').textContent = text;
  person.talking = true;
  person.el.classList.add('speaking');
  audio = new Audio(`voice/${name}.ogg`);
  audio.muted = muted;
  const playing = audio;
  try {
    const spoken = await new Promise((done) => {
      playing.onended = () => done(true);
      playing.onerror = () => done(false);
      signal.addEventListener('abort', () => { playing.pause(); done(true); }, { once: true });
      playing.play().catch(() => done(false));
    });
    if (!spoken) await wait(text.length * 0.06);
    signal.throwIfAborted();
  } finally {
    person.talking = false;
    person.el.classList.remove('speaking');
  }
}

async function hr(text, more, knock = true) {
  if (knock) { sound('hr', 0.8); await wait(0.6); }
  const note = document.createElement('div');
  note.className = 'note';
  for (const [tag, words] of [['strong', 'HR'], ['p', text], ['p', more]]) {
    if (!words) continue;
    const el = document.createElement(tag);
    el.textContent = words;
    note.append(el);
  }
  $('hr').replaceChildren(note);
}

const team = () => game.team.filter((p) => !p.gone);

async function playRound(round) {
  let stopLaugh = null;
  // Let a laugh from the last round finish first.
  for (let calm = 0, i = 0; calm < CALM_S && i < 50; i++) { await wait(0.2); calm = game.isLaughing() ? 0 : calm + 0.2; }
  game.blind = false;
  $('hr').replaceChildren();
  const start = now();
  let punch = null, stopClock = null;
  game.hush = true; // laughing now is a mistake
  game.stared = false;
  if (round.id === 'again') game.greg.el.classList.add('closer');
  for (const [i, line] of round.lines.entries()) {
    if (line.punch) { punch = now(); game.hush = false; }
    await say(game.greg, `${round.id}-${i}`, line.say);
    if (!round.laugh) stopClock ??= sound('clock', 0.4, true);
    if (line.takesDog) game.greg.el.classList.add('dogless');
    if (line.sound) { await wait(1); sound(line.sound, 0.35); }
    if (line.wait) await wait(line.wait - (line.sound ? 1 : 0));
  }
  if (round.laugh) {
    const from = now(), rest = () => wait(Math.max(0, from + LAUGH_WINDOW_S - now()));
    // If you laugh first, everyone joins in at once.
    while (!game.isLaughing() && now() - from < 0.5) await wait(0.05);
    game.greg.el.classList.remove('closer');
    game.greg.set('laugh');
    stopLaugh = sound(`team-laugh_${1 + (ROUNDS.indexOf(round) % 3)}`, 0.6);
    for (const p of team()) if (p !== game.quiet) { p.set('laugh'); await wait(0.15); }
    if (!game.quiet.gone) {
      // One person isn't laughing. Everyone else stops the moment that costs them their job.
      await wait(1.6);
      stopLaugh();
      sound('leave', 1);
      game.quiet.leave();
      $('caption').textContent = `${game.quiet.name} has left the company.`;
      await wait(0.25);
      [game.greg, ...team()].forEach((p) => p.set('flat'));
      stopLaugh = null;
    }
    await rest();
  } else {
    game.greg.set('sad');
    await wait(STRAIGHT_WINDOW_S);
  }
  const end = now();
  await wait(LATE_S);
  // The team laughs for as long as you do.
  if (stopLaugh) for (let i = 0; game.isLaughing() && i < LAUGH_ON_S * 5; i++) await wait(0.2);
  game.hush = false;
  stopLaugh?.();
  stopClock?.();
  [game.greg, ...team()].forEach((p) => p.set('flat'));

  const laughed = game.laughs().find((t) => t >= punch - EARLY_OK_S && t <= end);
  const won = round.laugh && laughed && !game.laughs().some((t) => t >= start && t < punch - EARLY_OK_S);
  if (game.blind && !won) {
    await hr("We can't see you. Attendance is mandatory.", `${game.problem ?? "I can't see your face."} Greg will start that one again.`);
    while (game.isBlind()) await wait(0.5);
    await wait(3);
    return playRound(round);
  }
  const chestOf = (read) => (laughed && round.laugh ? read(laughed, Math.max(end, laughed + 1.5)) : null);
  const seen = { start, punch, end, laughs: game.laughs() };
  game.review.push([round.about, review(round, { ...seen, times: chestOf(game.chestTimes) })]);
  return judge(round, { ...seen, chest: chestOf(game.chestLaughed) });
}

/** One laugh that can't cost you anything, so you know it works before it counts. */
async function practice() {
  await hr('Quick test before Greg starts. Laugh now.', game.detector ? 'Open your mouth, like you mean it.' : 'Hold the space bar.');
  const until = now() + PRACTICE_S;
  while (!game.laughs().length) {
    if (game.detector && now() > until) throw new Error("I couldn't see you laugh. Add some light and face the screen, or join without a camera.");
    await wait(0.1);
  }
  await hr('Got it. Greg is ready.', '', false);
  while (game.isLaughing()) await wait(0.1);
  await wait(1.5);
}

function progress(item, mistakes) {
  const left = WARNINGS - mistakes;
  $('progress').textContent = `Item ${item} of ${ROUNDS.length}. ${left ? `${left} warning${left === 1 ? '' : 's'} left.` : 'No warnings left.'}`;
}

async function playCall() {
  await wait(0.8);
  await practice();
  plays++;
  let mistakes = 0;
  for (const [i, round] of ROUNDS.entries()) {
    progress(i + 1, mistakes);
    const verdict = await playRound(round);
    if (!verdict.ok && ++mistakes > WARNINGS) return fired(verdict.text);
    progress(i + 1, mistakes);
    await hr(verdict.text, verdict.ok ? '' : 'This is your only warning.');
    await wait(verdict.ok ? 2.4 : 3.2);
  }
  $('progress').textContent = '';
  await ending();
}

async function fired(reason) {
  await hr(reason, 'Please return your lanyard.');
  await wait(2.2);
  game.over = true;
  sound('leave', 1);
  $('you').querySelector('.tile').classList.add('gone');
  $('your-name').textContent = 'You have left the company.';
  await wait(1.4);
  finish('You have left the company.', reason, 'Reapply');
}

async function ending() {
  $('hr').replaceChildren();
  const warren = new Person('warren');
  game.warren = warren;
  game.quiet.el.replaceWith(warren.el);
  sound('join', 0.8);
  $('caption').textContent = "Greg's boss has joined the call.";
  await wait(2.5);
  for (const [i, line] of ENDING.entries()) {
    await say(warren, `ending-${i}`, line.say);
    if (line.wait) await wait(line.wait);
  }
  await wait(0.4);
  warren.set('laugh');
  game.greg.set('laugh');
  team().forEach((p) => p.set('laugh'));
  const stopLaugh = sound('team-laugh_2', 0.6);
  await wait(0.8);
  // Greg is a cartoon: this flat line is drawn, not measured.
  const flat = document.createElement('p');
  flat.className = 'flatline';
  flat.textContent = "Greg's chest (drawn, he's a cartoon)";
  game.greg.el.append(flat);
  await wait(1.4);
  stopLaugh();
  [warren, ...team()].forEach((p) => p.set('flat'));
  await wait(1.2); // Greg laughs alone
  await hr("Greg, your face laughed. Your chest didn't.");
  await wait(0.8);
  game.greg.set('flat');
  await wait(2);
  flat.remove();
  sound('leave', 1);
  game.greg.leave();
  await wait(2.5);
  finish('Greg has left the company.', 'You still work here.', 'Play again');
}

function finish(title, text, button) {
  turnOffCamera();
  $('caption').textContent = '';
  $('over-title').textContent = title;
  $('over-text').textContent = text;
  $('over-review').replaceChildren(...game.review.flat().map((words, i) => {
    const el = document.createElement(i % 2 ? 'dd' : 'dt');
    el.textContent = words;
    return el;
  }));
  $('again').textContent = game.detector ? `${button} with the camera` : button;
  $('progress').textContent = '';
  $('over').hidden = false;
  $('over-title').focus();
}

function turnOffCamera() {
  game?.closeCamera?.();
  if (game) game.closeCamera = null;
}

/** Back to the first screen, with the camera off. */
function toLobby(message = '') {
  game?.stop.abort(new DOMException('Left the call', 'AbortError'));
  turnOffCamera();
  silence();
  game = null;
  $('call').hidden = true;
  $('lobby').hidden = false;
  $('status').textContent = message;
  $('join').disabled = false;
  $('join').focus();
}

function newGame() {
  $('join').disabled = true;
  // Whoever left in your last games is still gone, until the team runs out.
  const team = TEAM.map((id) => new Person(id)), turn = plays % TEAM.length;
  team.slice(0, turn).forEach((p) => p.leave());
  return { stop: new AbortController(), team, quiet: team[turn], greg: new Person('greg'), points: [], marks: [], review: [], blind: false };
}

function enterCall() {
  $('stage').replaceChildren(game.greg.el);
  $('team').replaceChildren(...game.team.map((p) => p.el));
  $('hr').replaceChildren();
  $('caption').textContent = '';
  $('over').hidden = true;
  $('you').querySelector('.tile').classList.remove('gone');
  $('you').classList.toggle('keys', !game.detector);
  $('progress').textContent = '';
  $('chest-label').textContent = game.detector ? 'Your chest, live. White is where you laughed.' : 'Hold the space bar to laugh.';
  $('lobby').hidden = true;
  $('call').hidden = false;
  $('call-title').focus();
}

async function start(prepare) {
  lastMode = prepare;
  const mine = game = newGame();
  try {
    await prepare(mine);
    if (game !== mine) return;
    enterCall();
    await playCall();
  } catch (e) {
    if (game === mine) toLobby(e.message);
  }
}

const withCamera = async (g) => {
  $('status').textContent = 'Starting the camera.';
  const d = g.detector = new LaughDetector();
  let lastSeen = 0, problemSince = null;
  Object.assign(g, {
    laughs: () => d.laughs,
    isLaughing: () => d.laughing,
    isBlind: () => now() - lastSeen > 1.5,
    chestLaughed: (from, to) => d.chestLaughed(from, to),
    chestTimes: (from, to) => d.chestTimes(from, to),
  });
  const close = await openCamera({
    signal: g.stop.signal,
    onMouth: (t, mouth) => {
      lastSeen = now();
      g.mouth = mouth;
      d.mouth(t, mouth);
      if (d.laughing) {
        if (g.marks.at(-1)?.from !== d.laughs.at(-1)) g.marks.push({ from: d.laughs.at(-1) });
        g.marks.at(-1).to = t;
      }
    },
    onChest: (t, v) => { g.points.push({ t, v }); d.chest(t, v); },
    onPicture: (text) => { problemSince = text ? problemSince ?? now() : null; g.problem = text; },
    onFail: (message) => { if (game === g) toLobby(`The camera stopped: ${message}`); },
  });
  g.closeCamera = close;
  const opened = now();
  const status = (text) => { if ($('status').textContent !== text) $('status').textContent = text; };

  for (let from = now(), hint = ''; !d.neutral;) {
    await wait(0.25);
    if (g.problem && now() - problemSince > PROBLEM_S) { status(g.problem); from = now(); continue; }
    if (g.isBlind()) { if (now() - opened > 3) status("I can't see your face. Add some light and face the screen."); from = now(); continue; }
    const left = Math.ceil(from + LEARN_S - now());
    status(`${hint}Keep a straight face. Greg lets you in in ${Math.max(left, 1)}.`);
    if (left > 0 || d.learn(from, now())) continue;
    hint = 'Your mouth moved. ';
    from = now();
  }
  for (let from = now(); !d.rest && now() - opened < CHEST_WAIT_S;) {
    status('Waiting for your chest line. Breathe normally.');
    await wait(1);
    if (now() - from >= LEARN_S) d.learnChest(now() - LEARN_S, now());
  }
};

const withKeys = async (g) => {
  g.keyLaughs = [];
  Object.assign(g, { laughs: () => g.keyLaughs, isLaughing: () => Boolean(g.keyDown), isBlind: () => false, chestLaughed: () => null, chestTimes: () => null });
};
function key(down) {
  if (!game?.keyLaughs || game.keyDown === down) return;
  game.keyDown = down;
  if (down) game.keyLaughs.push(now());
}
// During a call the space bar only ever laughs, even with a button selected. Enter still presses buttons.
const laughKey = (e) => e.code === 'Space' && game?.keyLaughs && !$('call').hidden && $('over').hidden;
addEventListener('keydown', (e) => { if (laughKey(e)) { e.preventDefault(); key(true); } });
addEventListener('keyup', (e) => { if (e.code !== 'Space') return; if (laughKey(e)) e.preventDefault(); key(false); });
addEventListener('blur', () => key(false));

/** Your cartoon mouth: your real one, measured against your straight face. */
function yourGoal() {
  if (game.keyLaughs) return game.keyDown ? { w: 34, open: 26, curve: 1 } : { w: 18, open: 0, curve: 0 };
  const rest = game.detector.neutral;
  if (!game.mouth || !rest) return { w: 18, open: 0, curve: 0 };
  const wide = game.mouth.width / rest.width, open = Math.max(0, game.mouth.open - rest.open);
  return { w: 18 * Math.min(2, Math.max(0.6, wide ** 2.5)), open: Math.min(32, open * 100), curve: Math.min(1, Math.max(-0.6, (wide - 1) * 6)) };
}

/** Greg stops mid-word and looks at you. */
function stare() {
  const g = game, line = audio;
  g.stared = true;
  if (!line || line.paused || line.ended) return;
  line.pause();
  g.greg.talking = false;
  setTimeout(() => { if (game === g && !g.stop.signal.aborted) { g.greg.talking = true; line.play().catch(() => line.onerror?.()); } }, 1200);
}

function frame() {
  const t = performance.now() / 1000;
  if (!game) lobbyGreg.frame(t);
  else if (!$('call').hidden) {
    [game.greg, game.warren, ...game.team].forEach((p) => p?.frame(t));
    const from = now(), lost = Boolean(game.closeCamera) && game.isBlind(), laughing = game.isLaughing();
    if (lost) game.blind = true;
    ease(yourMouth, yourGoal(), 0.4);
    $('your-lips').setAttribute('d', mouthPath(yourMouth));
    if (!game.over) {
      const label = lost ? game.problem ?? "I can't see your face." : laughing ? 'Laugh counted' : game.detector ? 'You, picture hidden' : 'You, no camera';
      if ($('your-name').textContent !== label) $('your-name').textContent = label;
      $('you').querySelector('.tile').classList.toggle('speaking', laughing && !lost);
    }
    // Before a punchline or in a sad story, everyone looks at whoever is about to laugh.
    const caught = Boolean(game.hush && (laughing || (game.closeCamera && game.detector.near > 0.6)));
    if (game.hush && laughing && !game.stared) stare();
    [game.greg, ...game.team].forEach((p) => p.el.classList.toggle('looking', caught));
    game.points = game.points.filter((p) => from - p.t < 12);
    game.marks = game.marks.filter((m) => from - m.to < 12);
    // Your shoulders move with your chest.
    const values = game.points.map((p) => p.v), low = Math.min(...values), span = Math.max(...values) - low;
    game.lift = (game.lift ?? 0) + ((span > 0 ? (values.at(-1) - low) / span : 0.5) - (game.lift ?? 0)) * 0.35;
    $('your-body').setAttribute('transform', `translate(0 ${(10 - 14 * game.lift).toFixed(2)})`);
    drawChest($('chest'), game.points, '#ffd166', 12, from, game.marks);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

$('join').onclick = () => start(withCamera);
// Also the way out if the camera setup isn't working.
$('join-keys').onclick = () => { if (game) toLobby(); start(withKeys); };
$('leave').onclick = () => toLobby();
$('again').onclick = () => { toLobby(); start(lastMode); };
$('mute').onclick = () => {
  muted = !muted;
  if (audio) audio.muted = muted;
  for (const s of sounds) s.muted = muted;
  $('mute').setAttribute('aria-pressed', muted);
  $('mute').textContent = muted ? 'Unmute' : 'Mute';
};
