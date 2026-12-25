import { openCamera } from './camera.js';
import { drawChest } from './chest-line.js';

const $ = (id) => document.getElementById(id);
const now = () => Date.now() / 1000;
const GOAL = 10, GAP_S = 5, REST_S = 15; // laughs of each kind, the least time between two marks, and the straight face at the start

let unsaved = [], points = [], counts, step = '', problem = null, running = false, ready = false, lastMark = 0, timers = [];

const note = (line) => unsaved.push(line);
const save = () => { if (unsaved.length) window.laptop.log(unsaved.splice(0)); };
const show = () => { $('hint').textContent = problem ? `${problem} ${step}` : step; };
const say = (text) => { step = text; show(); };

function setReady(on) {
  ready = on;
  $('real').disabled = $('fake').disabled = !on;
}

function mark(kind) {
  if (!ready) return;
  if (now() - lastMark < GAP_S) { $('counts').textContent = `Too soon, not counted. Leave ${GAP_S} seconds between laughs.`; return; }
  lastMark = now();
  note({ k: 'mark', t: lastMark, kind });
  counts[kind]++;
  const done = counts.real >= GOAL && counts.fake >= GOAL;
  $('counts').textContent = `${counts.real} of ${GOAL} real, ${counts.fake} of ${GOAL} fake.${done ? ' That is enough. Close the window.' : ''}`;
}

function stopped(message) {
  timers.forEach(clearTimeout);
  running = false;
  setReady(false);
  save();
  problem = null;
  $('start').disabled = false;
  say(message);
}

function draw() {
  points = points.filter((p) => now() - p.t < 12);
  drawChest($('line'), points, '#ffd166');
  if (running) requestAnimationFrame(draw);
}

$('start').onclick = async () => {
  $('start').disabled = true;
  unsaved = []; points = []; counts = { real: 0, fake: 0 }; lastMark = 0;
  say('Starting the camera.');
  try {
    await openCamera({
      onMouth: (t, mouth) => note({ k: 'mouth', t, ...mouth }),
      onChest: (t, v) => { points.push({ t, v }); note({ k: 'chest', t, v }); },
      onPicture: (text, code) => { note({ k: 'picture', t: now(), code }); problem = text; show(); },
      onFail: (message) => stopped(`The camera stopped: ${message} Start again for a new recording.`),
    });
    const file = await window.laptop.startLog();
    running = true;
    draw();
    let from = now();
    // The chest line can start many seconds after the camera, so the straight-face part waits for it.
    timers = [setInterval(save, 1000), setInterval(() => {
      if (ready) return;
      const flowing = points.length > 0 && now() - points.at(-1).t < 2;
      if (problem || !flowing) { from = now(); say(flowing ? '' : 'Waiting for your chest line. It can take half a minute.'); return; }
      const left = Math.ceil(from + REST_S - now());
      if (left > 0) { say(`Keep a straight face for ${left} more seconds.`); return; }
      note({ k: 'rest', from, to: now() });
      setReady(true);
      say(`Recording to ${file}. Laugh, then press R or F. Close the window when you're done.`);
    }, 500)];
  } catch (e) {
    stopped(e.message);
  }
};
$('real').onclick = () => mark('real');
$('fake').onclick = () => mark('fake');
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.key.toLowerCase() === 'r') mark('real');
  if (e.key.toLowerCase() === 'f') mark('fake');
});
addEventListener('beforeunload', save);
