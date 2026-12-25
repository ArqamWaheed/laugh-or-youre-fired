// Speaks every line in src/rounds.js into ui/voice, with Piper (https://github.com/OHF-Voice/piper1-gpl) and ffmpeg.
// node scripts/make-voice.js <folder with en_US-norman-medium.onnx and en_US-joe-medium.onnx>
import { execFile } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { ENDING, ROUNDS } from '../src/rounds.js';

const run = promisify(execFile);
const LOUDNESS = -18; // LUFS
const models = process.argv[2];
if (!models) { console.error('Where are the voices? node scripts/make-voice.js <folder>'); process.exit(1); }
const out = path.join(import.meta.dirname, '../ui/voice');
mkdirSync(out, { recursive: true });

async function speak([name, text, voice, slow]) {
  const wav = path.join(out, `${name}.wav`);
  const piper = run('piper', ['-m', path.join(models, `${voice}.onnx`), '-f', wav, '--length-scale', String(slow)]);
  piper.child.stdin.end(text);
  await piper;
  // Trim Piper's silence at both ends, so the punchline is timed from the first word.
  const trim = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse';
  // ffmpeg's one-pass loudnorm gets short lines badly wrong, so measure first, then set the level.
  const { stderr } = await run('ffmpeg', ['-i', wav, '-af', `${trim},${trim},loudnorm=print_format=json`, '-f', 'null', '-']);
  const gain = LOUDNESS - Number(stderr.match(/"input_i" : "(.+?)"/)[1]);
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-af', `${trim},${trim},volume=${gain}dB,alimiter=limit=0.8:level=false`, '-ar', '48000', '-c:a', 'libopus', '-b:a', '48k', path.join(out, `${name}.ogg`)]);
  rmSync(wav);
}

const jobs = [
  ...ROUNDS.flatMap((r) => r.lines.map((l, i) => [`${r.id}-${i}`, l.say, 'en_US-norman-medium', r.id === 'again' ? 1.35 : r.laugh ? 1.05 : 1.2])),
  ...ENDING.map((l, i) => [`ending-${i}`, l.say, 'en_US-joe-medium', 1]),
];
// Three at a time: each Piper loads its own copy of the voice.
await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await speak(jobs.shift()); }));
