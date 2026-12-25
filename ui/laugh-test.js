import { openCamera } from './camera.js';
import { drawChest } from './chest-line.js';

const $ = (id) => document.getElementById(id);
const now = () => Date.now() / 1000;
const counts = { real: 0, fake: 0 };
let unsaved = [], points = [], running = false;

const note = (line) => unsaved.push(line);
const save = () => { if (unsaved.length) window.laptop.log(unsaved.splice(0)); };
const say = (text) => { $('hint').textContent = text; };

function mark(kind) {
  if (!running) return;
  note({ k: 'mark', t: now(), kind });
  counts[kind]++;
  $('counts').textContent = `${counts.real} real, ${counts.fake} fake.`;
}

function draw() {
  points = points.filter((p) => now() - p.t < 12);
  drawChest($('line'), points, '#ffd166');
  if (running) requestAnimationFrame(draw);
}

$('start').onclick = async () => {
  $('start').disabled = true;
  say('Starting the camera.');
  try {
    await openCamera({
      onMouth: (t, mouth) => note({ k: 'mouth', t, ...mouth }),
      onChest: (t, v) => { points.push({ t, v }); note({ k: 'chest', t, v }); },
      onPicture: (problem, code) => { note({ k: 'picture', t: now(), code }); if (running) say(problem ?? 'Recording.'); },
      onFail: (message) => { running = false; save(); $('real').disabled = $('fake').disabled = true; $('start').disabled = false; say(`The camera stopped: ${message}`); },
    });
    const file = await window.laptop.startLog();
    running = true;
    draw();
    say('Keep a straight face for 15 seconds.');
    const from = now();
    setTimeout(() => {
      if (!running) return;
      note({ k: 'rest', from, to: now() });
      $('real').disabled = $('fake').disabled = false;
      say(`Recording to ${file}. Close the window when you're done.`);
    }, 15000);
    setInterval(save, 1000);
  } catch (e) {
    say(e.message);
    $('start').disabled = false;
  }
};
$('real').onclick = () => mark('real');
$('fake').onclick = () => mark('fake');
addEventListener('keydown', (e) => {
  if (e.repeat || $('real').disabled) return;
  if (e.key.toLowerCase() === 'r') mark('real');
  if (e.key.toLowerCase() === 'f') mark('fake');
});
addEventListener('beforeunload', save);
