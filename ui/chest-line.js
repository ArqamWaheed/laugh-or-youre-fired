/** Draws the last few seconds of a chest line. Points are {t, v}, newest last. Marked stretches {from, to} are white. */
export function drawChest(canvas, points, color, seconds = 12, now = Date.now() / 1000, marks = []) {
  const g = canvas.getContext('2d'), { width: w, height: h } = canvas;
  g.clearRect(0, 0, w, h);
  const seen = points.filter((p) => now - p.t < seconds);
  if (seen.length < 2) return;
  const values = seen.map((p) => p.v), low = Math.min(...values), span = Math.max(...values) - low;
  g.strokeStyle = color; g.lineWidth = 4; g.lineJoin = 'round';
  const line = (list) => {
    g.beginPath();
    list.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](w * (1 - (now - p.t) / seconds), span ? h * (0.9 - (0.8 * (p.v - low)) / span) : h / 2));
    g.stroke();
  };
  line(seen);
  g.strokeStyle = '#ffffff'; g.lineWidth = 7;
  for (const m of marks) line(seen.filter((p) => p.t >= m.from && p.t <= m.to));
}
