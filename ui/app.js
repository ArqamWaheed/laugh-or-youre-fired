import { LaughDetector } from '../src/laugh.js';
import { ENDING, LAUGH_WINDOW_S, ROUNDS, STRAIGHT_WINDOW_S, WARNINGS, judge } from '../src/rounds.js';
import { openCamera } from './camera.js';
import { drawChest } from './chest-line.js';
import { Person, ease, mouthPath } from './people.js';

const $ = (id) => document.getElementById(id);
const now = () => Date.now() / 1000;

const LEARN_S = 6; // straight face before Greg lets you in
const CHEST_LATE_S = 1; // the chest line can arrive this late

let game = null; // the call you're in: { stop: AbortController, closeCamera, detector, laughs, ... }
let muted = false;
let audio = null;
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

function hr(text, more) {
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
  // Let a laugh from the last round finish first.
  for (let i = 0; game.isLaughing() && i < 25; i++) await wait(0.2);
  game.blind = false;
  $('hr').replaceChildren();
  const start = now();
  let punch = null;
  for (const [i, line] of round.lines.entries()) {
    if (line.punch) punch = now();
    await say(game.greg, `${round.id}-${i}`, line.say);
    if (line.wait) await wait(line.wait);
  }
  if (round.laugh) {
    await wait(0.5);
    game.greg.set('laugh');
    // Dave never laughs. He's gone after the first joke.
    for (const p of team()) if (p.name !== 'Dave') { p.set('laugh'); await wait(0.15); }
    await wait(LAUGH_WINDOW_S - 1);
  } else {
    game.greg.set('sad');
    await wait(STRAIGHT_WINDOW_S);
  }
  const end = now();
  if (game.usesChest) await wait(CHEST_LATE_S);
  [game.greg, ...team()].forEach((p) => p.set('flat'));

  if (game.blind) {
    hr("We can't see you. Attendance is mandatory.", 'Sit back in front of the camera. Greg will start that one again.');
    while (game.isBlind()) await wait(0.5);
    await wait(3);
    return playRound(round);
  }
  const laughed = game.laughs().find((t) => t >= punch && t <= end);
  const chest = laughed && round.laugh ? game.chestLaughed(laughed, Math.max(end, laughed + 1.5)) : null;
  return judge(round, { start, punch, end, laughs: game.laughs(), chest });
}

async function playCall() {
  await wait(1.2);
  let mistakes = 0;
  for (const round of ROUNDS) {
    const verdict = await playRound(round);
    const dave = game.team.find((p) => p.name === 'Dave');
    if (!dave.gone) { dave.leave(); $('caption').textContent = 'Dave has left the company.'; await wait(2); }
    if (!verdict.ok && ++mistakes > WARNINGS) return fired(verdict.text);
    hr(verdict.text, verdict.ok ? '' : 'This is your only warning.');
    await wait(3.2);
  }
  await ending();
}

async function fired(reason) {
  hr(reason, 'Please return your lanyard.');
  await wait(2.2);
  $('you').querySelector('.tile').classList.add('gone');
  $('your-name').textContent = 'You have left the company.';
  await wait(1.4);
  finish('You have left the company.', reason, 'Reapply');
}

async function ending() {
  $('hr').replaceChildren();
  const warren = new Person('warren');
  game.warren = warren;
  game.team.find((p) => p.name === 'Dave').el.replaceWith(warren.el);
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
  // Greg is a cartoon: this flat line is drawn, not measured.
  $('chest-label').textContent = "Greg's chest (drawn, he's a cartoon)";
  game.gregLine = true;
  await wait(3);
  hr("Greg, your face laughed. Your chest didn't.");
  await wait(3);
  game.greg.leave();
  [warren, ...team()].forEach((p) => p.set('flat'));
  await wait(2.5);
  finish('Greg has left the company.', 'You still work here.', 'Play again');
}

function finish(title, text, button) {
  turnOffCamera();
  $('caption').textContent = '';
  $('over-title').textContent = title;
  $('over-text').textContent = text;
  $('again').textContent = button;
  $('over').hidden = false;
  $('over-title').focus();
}

async function turnOffCamera() {
  const close = game?.closeCamera;
  if (close) { game.closeCamera = null; await close(); }
}

/** Back to the first screen, with the camera off. */
async function toLobby(message = '') {
  const old = game;
  old?.stop.abort(new DOMException('Left the call', 'AbortError'));
  await turnOffCamera();
  if (game !== old) return;
  game = null;
  $('call').hidden = true;
  $('lobby').hidden = false;
  $('status').textContent = message;
  $('join').disabled = $('join-keys').disabled = false;
  $('join').focus();
}

function newGame() {
  $('join').disabled = $('join-keys').disabled = true;
  return { stop: new AbortController(), team: ['dave', 'priyanka', 'tomasz', 'odile'].map((id) => new Person(id)), greg: new Person('greg'), points: [], blind: false };
}

function enterCall() {
  $('stage').replaceChildren(game.greg.el);
  $('team').replaceChildren(...game.team.map((p) => p.el));
  $('hr').replaceChildren();
  $('caption').textContent = '';
  $('over').hidden = true;
  $('you').querySelector('.tile').classList.remove('gone');
  $('your-name').textContent = 'Camera off';
  $('chest-label').textContent = game.detector ? 'Your chest, live' : 'No camera, so no chest line. Hold the space bar to laugh.';
  $('lobby').hidden = true;
  $('call').hidden = false;
  document.activeElement?.blur(); // so the space bar laughs instead of pressing a button
}

async function start(prepare) {
  const mine = game = newGame();
  try {
    await prepare(mine);
    if (game !== mine) return;
    enterCall();
    await playCall();
  } catch (e) {
    if (game === mine && e.name !== 'AbortError') await toLobby(e.message);
  }
}

const withCamera = async (g) => {
  $('status').textContent = 'Starting the camera.';
  const d = g.detector = new LaughDetector();
  let problem = null, lastSeen = 0;
  Object.assign(g, {
    usesChest: d.s.chestCanTell,
    laughs: () => d.laughs,
    isLaughing: () => d.laughing,
    isBlind: () => now() - lastSeen > 1.5,
    chestLaughed: (from, to) => d.chestLaughed(from, to),
  });
  const close = await openCamera({
    onMouth: (t, mouth) => { lastSeen = now(); g.mouth = mouth; d.mouth(t, mouth); },
    onChest: (t, v) => { g.points.push({ t, v }); d.chest(t, v); },
    onPicture: (text) => { problem = text; },
    onFail: (message) => { if (game === g) toLobby(`The camera stopped: ${message}`); },
  });
  g.closeCamera = close;
  if (g.stop.signal.aborted) { await turnOffCamera(); await close(); return; }

  for (let from = now(); ;) {
    await wait(0.25);
    if (problem) { $('status').textContent = problem; from = now(); continue; }
    $('status').textContent = 'Greg will let you in soon. Keep a straight face.';
    if (now() - from < LEARN_S) continue;
    if (d.learn(from, now())) return;
    from = now();
  }
};

const withKeys = async (g) => {
  g.keyLaughs = [];
  Object.assign(g, { usesChest: false, laughs: () => g.keyLaughs, isLaughing: () => Boolean(g.keyDown), isBlind: () => false, chestLaughed: () => null });
};
function key(down) {
  if (!game?.keyLaughs || game.keyDown === down) return;
  game.keyDown = down;
  if (down) game.keyLaughs.push(now());
}
addEventListener('keydown', (e) => { if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); key(true); } });
addEventListener('keyup', (e) => { if (e.code === 'Space') key(false); });
addEventListener('blur', () => key(false));

/** Your cartoon mouth: your real one, measured against your straight face. */
function yourGoal() {
  if (game.keyLaughs) return game.keyDown ? { w: 34, open: 26, curve: 1 } : { w: 18, open: 0, curve: 0 };
  const rest = game.detector.neutral;
  if (!game.mouth || !rest) return { w: 18, open: 0, curve: 0 };
  const wide = game.mouth.width / rest.width, open = Math.max(0, game.mouth.open - rest.open);
  return { w: 18 * Math.min(2, Math.max(0.6, wide ** 2.5)), open: Math.min(32, open * 100), curve: Math.min(1, Math.max(-0.6, (wide - 1) * 6)) };
}

function frame() {
  const t = performance.now() / 1000;
  if (!game) lobbyGreg.frame(t);
  else if (!$('call').hidden) {
    [game.greg, game.warren, ...game.team].forEach((p) => p?.frame(t));
    if (game.closeCamera && game.isBlind()) game.blind = true;
    ease(yourMouth, yourGoal(), 0.4);
    $('your-lips').setAttribute('d', mouthPath(yourMouth));
    const from = now();
    game.points = game.points.filter((p) => from - p.t < 12);
    drawChest($('chest'), game.gregLine ? [{ t: from - 12 + 0.01, v: 0 }, { t: from, v: 0 }] : game.points, '#ffd166', 12, from);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

$('join').onclick = () => start(withCamera);
$('join-keys').onclick = () => start(withKeys);
$('leave').onclick = () => toLobby();
$('again').onclick = () => toLobby();
$('mute').onclick = () => {
  muted = !muted;
  if (audio) audio.muted = muted;
  $('mute').setAttribute('aria-pressed', muted);
  $('mute').textContent = muted ? 'Unmute Greg' : 'Mute Greg';
  $('mute').blur();
};
