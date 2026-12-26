// Tells when someone laughs, from two signals: the mouth (face points) and the chest line.
// The mouth says when. The chest says whether the body joined in, but only if a real recording showed it can tell.

// Checked against one recording of one person, 10 real laughs and 10 fake. `npm run laugh-test`, then `npm run score`, checks the chest on yours.
export const SETTINGS = {
  wider: 1.12, // mouth width against your straight face
  opener: 0.06, // extra lip gap, as a share of the distance between the eyes
  letGo: 0.5, // a laugh lasts until the mouth is back under this share of both, so it can't flicker at the edge
  holdS: 0.35, // shorter than this is a twitch
  steady: 0.08, // a straight face may change this much, as a share of its width, while it is being learned
  calmS: 0.3, // back to normal this long before a new laugh can start. At 0.5 a leftover grin hid the next laugh
  chestShake: 2.5, // how many times shakier than a resting chest
  chestCanTell: false, // the recording got 6 of 10 right on laughs it wasn't tuned on. It needs 8
};

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
/** The middle 80% of a list, from low to high. */
const spread = (list) => { const s = [...list].sort((a, b) => a - b); return s[Math.floor(s.length * 0.9)] - s[Math.floor(s.length * 0.1)]; };
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Mouth size from the 478 MediaPipe face points, as shares of the distance between the outer eye corners. */
export function measureMouth(points) {
  if (!(points?.length >= 468)) return null;
  const eyes = gap(points[33], points[263]);
  if (!eyes) return null;
  return { width: gap(points[61], points[291]) / eyes, open: gap(points[13], points[14]) / eyes };
}

/** How shaky the chest line is in its shakiest second: the line minus its own 0.3 s average, so slow breathing drops out. */
export function shake(points, from, to) {
  const near = points.filter((p) => p.t >= from - 0.15 && p.t <= to + 0.15);
  const fast = near.filter((p) => p.t >= from && p.t <= to).map((p) => {
    const around = near.filter((q) => Math.abs(q.t - p.t) <= 0.15);
    return { t: p.t, v: p.v - around.reduce((sum, q) => sum + q.v, 0) / around.length };
  });
  let most = null;
  for (let start = from; start + 1 <= to + 1e-6; start += 0.25) {
    const second = fast.filter((p) => p.t >= start && p.t < start + 1);
    if (second.length < 11) continue; // too few points to see something that shakes 4 or 5 times a second
    most = Math.max(most ?? 0, Math.sqrt(second.reduce((sum, p) => sum + p.v ** 2, 0) / second.length));
  }
  return most;
}

export class LaughDetector {
  constructor(settings = {}) {
    this.s = { ...SETTINGS, ...settings };
    this.chestPoints = [];
    this.learning = [];
    this.lately = [];
    this.neutral = null;
    this.rest = null;
    this.laughs = []; // when each laugh began
    this.laughing = false;
    this.near = 0; // how close your mouth is to a laugh, 0 to 1
    this.lastMouth = -Infinity;
  }

  /** Call after a few seconds of straight face. False if it hasn't seen enough yet. */
  learn(from, to) {
    const seen = this.learning.filter((m) => m.t >= from && m.t <= to);
    if (seen.length < 30) return false;
    if (spread(seen.map((m) => m.width)) > this.s.steady * median(seen.map((m) => m.width)) || spread(seen.map((m) => m.open)) > this.s.opener) return false;
    this.neutral = { width: median(seen.map((m) => m.width)), open: median(seen.map((m) => m.open)) };
    this.learnChest(from, to);
    this.learning = [];
    return true;
  }

  /** How shaky the chest is at rest. The chest line can start many seconds after the face, so this can be tried again later. */
  learnChest(from, to) {
    const seconds = [];
    for (let t = from; t + 1 <= to; t++) seconds.push(shake(this.chestPoints, t, t + 1));
    this.rest = median(seconds.filter((v) => v !== null)) || null;
    return this.rest !== null;
  }

  /** If you smiled while it was learning, two steady seconds of a narrower mouth become your straight face. */
  #relearn(t, width, open) {
    this.lately.push({ t, width, open });
    if (t - this.lately[0].t < 2) return;
    const widths = this.lately.map((m) => m.width), usual = median(widths);
    if (this.lately.length >= 20 && usual < this.neutral.width * 0.95 && spread(widths) < this.s.steady * usual / 2) {
      this.neutral = { width: usual, open: Math.min(this.neutral.open, median(this.lately.map((m) => m.open))) };
    }
    while (this.lately.length && t - this.lately[0].t >= 2) this.lately.shift();
  }

  mouth(t, { width, open }) {
    if (!(t > this.lastMouth)) return;
    if (t - this.lastMouth > 1) { this.since = null; this.laughing = false; } // the face was gone
    this.lastMouth = t;
    if (!this.neutral) { this.learning.push({ t, width, open }); return; }
    this.#relearn(t, width, open);
    const wide = (width / this.neutral.width - 1) / (this.s.wider - 1), opened = (open - this.neutral.open) / this.s.opener;
    this.near = Math.min(1, Math.max(0, (wide + Math.min(opened, 1)) / 2));
    const share = this.laughing ? this.s.letGo : 1;
    if (width > this.neutral.width * (1 + (this.s.wider - 1) * share) && open > this.neutral.open + this.s.opener * share) {
      this.since ??= t;
      this.lastWide = t;
      if (!this.laughing && t - this.since >= this.s.holdS) { this.laughing = true; this.laughs.push(this.since); }
    } else if (!this.laughing) {
      this.since = null;
    } else if (t - this.lastWide >= this.s.calmS) {
      this.laughing = false;
      this.since = null;
    }
  }

  chest(t, v) {
    if (!Number.isFinite(v) || !(t > (this.chestPoints.at(-1)?.t ?? -Infinity))) return;
    this.chestPoints.push({ t, v });
    while (t - this.chestPoints[0].t > 30) this.chestPoints.shift();
  }

  /** How many times shakier than at rest, or null when it can't be known. */
  chestTimes(from, to) {
    const now = shake(this.chestPoints, from, to);
    return now === null || !this.rest ? null : now / this.rest;
  }

  /** true, false, or null for "don't know". Null must never be held against anyone. */
  chestLaughed(from, to) {
    const times = this.s.chestCanTell ? this.chestTimes(from, to) : null;
    return times === null ? null : times >= this.s.chestShake;
  }
}
