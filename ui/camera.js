import { MetricType, SmartSpectraErrorCode, SmartSpectraSDK } from '@smartspectra/node-sdk/renderer';
import { Metrics } from '@smartspectra/node-sdk/messages';
import { measureMouth } from '../src/laugh.js';

// Nothing else is asked for. With pulse, heart-rate variability or breathing rate, the SDK sends readings to an AI service by itself.
const WANTED = [MetricType.CHEST_BREATHING, MetricType.FACE_LANDMARKS];

const PICTURE = {
  1: "I can't see your face.", 2: 'I see more than one person.', 3: 'Move to the middle.', 4: 'Move a little closer or further away.',
  5: "It's too dark.", 6: "It's too bright.", 7: "I can't see your chest. Tilt the screen down or sit back.", 10: 'The camera is settling.',
  11: 'The camera is too slow. Close other apps or add light.', 12: 'Hold still for a moment.', 13: "You're too close.", 14: "You're too far away.",
  15: 'Your face is too high in the picture.', 16: 'Your face is too low in the picture.', 17: 'Face the screen.',
};
const BLOCKED = {
  NotAllowedError: "The camera is blocked. Allow it in your computer's settings, or join without a camera.",
  NotFoundError: 'No camera found. Plug one in, or join without a camera.',
  NotReadableError: 'Another app is using the camera. Close it and try again.',
};
const FAILED = {
  [SmartSpectraErrorCode.kAuthenticationFailed]: "Presage didn't accept the key. Check it in .env and restart.",
  [SmartSpectraErrorCode.kCreditExhausted]: 'Presage says this key has no credits left.',
  [SmartSpectraErrorCode.kNetworkError]: "Presage couldn't be reached. Check your internet connection.",
  [SmartSpectraErrorCode.kSustainedLowFrameRate]: 'The camera is too slow. Add light, close other apps and join again.',
};
const FIRST_S = 30, QUIET_S = 5; // silence allowed before the first reading, and after it

const VIDEO = { width: 960, height: 540, aspectRatio: 16 / 9, frameRate: 30 }; // many webcams only reach 30 pictures a second at this size
const pause = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));

/** The SDK sets a webcam to manual light and focus, and some webcams stay that way. This puts them back. */
async function automatic(track) {
  const can = track.getCapabilities?.() ?? {};
  const advanced = ['exposureMode', 'whiteBalanceMode', 'focusMode'].filter((m) => can[m]?.includes('continuous')).map((m) => ({ [m]: 'continuous' }));
  if (advanced.length) await track.applyConstraints({ advanced }).catch(() => {});
  return advanced.length > 0;
}

// The SDK has one shared line to the main process, so a new session must wait until the last one has let go.
let closing = Promise.resolve();

/**
 * Starts the camera. Times are in seconds. Returns a function that turns it off.
 * onMouth(t, mouth), onChest(t, value), onPicture(problem or null, code), onFail(message)
 */
export async function openCamera({ onMouth, onChest, onPicture, onFail, signal }) {
  const apiKey = await window.laptop.apiKey();
  if (!apiKey) throw new Error('No Presage key yet. Copy .env.example to .env, add your key and restart.');
  await closing;
  signal?.throwIfAborted();

  let sdk, stream, watch, closed = false, heard = Date.now(), quiet = FIRST_S;
  const last = {};
  function close() {
    if (closed) return closing;
    closed = true;
    clearInterval(watch);
    closing = (async () => {
      const tracks = stream?.getTracks() ?? [];
      // Camera off first. The SDK can take seconds to finish.
      await Promise.race([Promise.all(tracks.map(automatic)), pause(0.3)]);
      tracks.forEach((track) => track.stop());
      try { await sdk?.stop(); } catch { /* already stopped */ }
      sdk?.destroy();
    })();
    return closing;
  }
  const fail = (message) => { if (!closed) { close(); onFail(message); } };
  const alive = () => { heard = Date.now(); quiet = QUIET_S; };

  try {
    try {
      // The camera's own picture, not a resized one: the SDK misreads those.
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...VIDEO, resizeMode: { exact: 'none' } } });
    } catch (e) {
      if (e.name !== 'OverconstrainedError') throw e;
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: VIDEO });
    }
    if (await automatic(stream.getVideoTracks()[0])) await pause(1.5); // time to adjust to the light
    signal?.throwIfAborted();
    sdk = new SmartSpectraSDK({ apiKey, requestedMetrics: WANTED, enableTelemetry: false });
    sdk.useMediaStream(stream);
    sdk.on('metrics', (bytes) => {
      if (closed) return;
      alive();
      const m = Metrics.decode(bytes);
      // Packets can repeat points, so only newer ones count.
      const fresh = (name, list = []) => list
        .map((item) => ({ item, t: Number(item.timestamp) / 1e6 }))
        .filter(({ t }) => t > (last[name] ?? 0) && (last[name] = t));
      for (const { item, t } of fresh('mouth', m.face?.landmarks)) {
        const mouth = measureMouth(item.value);
        if (mouth) onMouth(t, mouth);
      }
      for (const { item, t } of fresh('chest', m.breathing?.upperTrace)) onChest(t, item.value);
    });
    sdk.on('validationStatus', (code) => {
      if (closed) return;
      alive();
      onPicture(code === 0 ? null : PICTURE[code] ?? 'The camera needs a moment.', code);
    });
    sdk.on('error', (code, message) => fail(FAILED[code] ?? message));
    await sdk.start();
    signal?.throwIfAborted();
    heard = Date.now();
    watch = setInterval(() => { if (Date.now() - heard > quiet * 1000) fail('The camera feed stopped. Join again.'); }, 500);
    return close;
  } catch (e) {
    close();
    throw BLOCKED[e.name] ? new Error(BLOCKED[e.name]) : e;
  }
}
