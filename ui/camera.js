import { MetricType, SmartSpectraSDK } from '@smartspectra/node-sdk/renderer';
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

/**
 * Starts the camera. Times are in seconds. Returns a function that turns it off.
 * onMouth(t, mouth), onChest(t, value), onPicture(problem or null), onFail(message)
 */
export async function openCamera({ onMouth, onChest, onPicture, onFail }) {
  const apiKey = await window.laptop.apiKey();
  if (!apiKey) throw new Error('No Presage key yet. Copy .env.example to .env, add your key and restart.');

  let sdk, stream, closed = false;
  const last = {};
  async function close() {
    if (closed) return;
    closed = true;
    try { await sdk?.stop(); } catch { /* already stopped */ }
    sdk?.destroy();
    stream?.getTracks().forEach((track) => track.stop());
  }

  try {
    // Many webcams only give 30 pictures a second at 960x540 or smaller sizes.
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: 960, height: 540, frameRate: 30 } });
    sdk = new SmartSpectraSDK({ apiKey, requestedMetrics: WANTED, enableTelemetry: false });
    sdk.useMediaStream(stream);
    sdk.on('metrics', (bytes) => {
      if (closed) return;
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
    sdk.on('validationStatus', (code) => { if (!closed) onPicture(code === 0 ? null : PICTURE[code] ?? 'The camera needs a moment.', code); });
    sdk.on('error', async (_code, message) => { if (closed) return; await close(); onFail(message); });
    await sdk.start();
    return close;
  } catch (e) {
    await close();
    throw e;
  }
}
