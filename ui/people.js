// The cartoon people on the call. Everyone shares one mouth, so yours and Greg's move the same way.

const HAIR = {
  bald: '<ellipse cx="117" cy="88" rx="13" ry="25"/><ellipse cx="203" cy="88" rx="13" ry="25"/>',
  short: '<path d="M112 88c-8-46 18-62 48-62s56 16 48 62c-8-22-20-32-48-32s-40 10-48 32z"/>',
  bun: '<circle cx="160" cy="22" r="17"/><path d="M110 98c-10-52 18-70 50-70s60 18 50 70c-6-30-24-42-50-42s-44 12-50 42z"/>',
  long: '<path d="M104 150c-12-80 6-124 56-124s68 44 56 124h-20c10-50 2-88-36-88s-46 38-36 88z"/>',
  side: '<path d="M110 90c-6-44 14-66 52-66 34 0 52 22 48 62-10-10-14-22-16-30-22 12-60 8-72 6-4 8-8 16-12 28z"/>',
};

const PEOPLE = {
  greg: { name: 'Greg', wall: '#7c9a86', skin: '#e3a98a', hair: 'bald', hairColor: '#8a8d88', shirt: '#dfe7e4', tie: '#7d2f3a',
    extra: '<path d="M134 119q26-15 52 0-6-20-26-15-20-5-26 15z" fill="#8a8d88"/>', room: '<path d="M22 24h62v44H22z" fill="#e9e2c8"/><path d="M27 29h52v34H27z" fill="#9db8a6"/><g class="dog"><ellipse cx="53" cy="50" rx="13" ry="12" fill="#b9783f"/><path d="M41 43q-7 1-6 15 7 1 8-9zM65 43q7 1 6 15-7 1-8-9z" fill="#7b4a22"/><circle cx="48" cy="48" r="1.8"/><circle cx="58" cy="48" r="1.8"/><ellipse cx="53" cy="54" rx="3.4" ry="2.4"/></g>' },
  dave: { name: 'Dave', wall: '#4f6f8f', skin: '#f0c4a4', hair: 'side', hairColor: '#5a3b26', shirt: '#2d3e50', room: '<path d="M242 0h58v96h-58z" fill="#a9c6dc"/><path d="M269 0h4v96h-4z" fill="#4f6f8f"/>' },
  priyanka: { name: 'Priyanka', wall: '#b5654a', skin: '#a86f4c', hair: 'long', hairColor: '#241a1c', shirt: '#e6b04c', room: '<path d="M14 70h70v7H14z" fill="#7a3d2b"/><path d="M22 40h9v30h-9zM34 46h8v24h-8zM46 38h11v32H46z" fill="#f0d3b8"/>' },
  tomasz: { name: 'Tomasz', wall: '#87804a', skin: '#f3cfb4', hair: 'short', hairColor: '#c08a3e', shirt: '#6d3f5b', glasses: true, room: '<circle cx="266" cy="42" r="22" fill="#f2ecd6"/><path d="M266 42V28M266 42l10 6" stroke="#4a4526" stroke-width="3" stroke-linecap="round"/>' },
  odile: { name: 'Odile', wall: '#5f5475', skin: '#7b4d36', hair: 'bun', hairColor: '#18130f', shirt: '#8cc0b0', room: '<path d="M250 200v-50h36v50z" fill="#c98f5f"/><path d="M268 152c-30-20-26-52-22-62 14 14 20 34 22 62zM268 152c26-22 26-44 20-56-12 12-18 30-20 56z" fill="#7fb08b"/>' },
  warren: { name: 'Warren', wall: '#2e3f5c', skin: '#d99c7c', hair: 'side', hairColor: '#e8e6df', shirt: '#1d2430', tie: '#ffd166', room: '<path d="M0 0h320v70H0z" fill="#88a4c4"/><path d="M20 70V30h26v40M58 70V14h22v56M246 70V22h24v48M282 70V38h22v32" fill="#5d7796"/>' },
};

/** A mouth `w` half-widths wide, `open` tall, with corners up (1) or down (-1). */
export function mouthPath({ w, open, curve }) {
  const y = -curve * 7, top = curve * 7 - open * 0.15, bottom = curve * 7 + open * 2;
  return `M${-w} ${y}Q0 ${top} ${w} ${y}Q0 ${bottom} ${-w} ${y}Z`;
}

const MOUTHS = {
  flat: { w: 15, open: 0, curve: 0 },
  sad: { w: 14, open: 0, curve: -0.8 },
  laugh: { w: 25, open: 20, curve: 1 },
};
const mouthSvg = '<g class="mouth"><path class="lips"/></g>';

export class Person {
  constructor(id) {
    const p = PEOPLE[id];
    const hair = `<g fill="${p.hairColor}">${HAIR[p.hair]}</g>`;
    this.mood = 'flat';
    this.talking = false;
    this.now = { ...MOUTHS.flat };
    this.el = document.createElement('figure');
    this.el.className = 'tile';
    this.el.innerHTML = `<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <path d="M0 0h320v200H0z" fill="${p.wall}"/><g class="room">${p.room}</g>
      <g class="body">
        <path d="M76 200c4-36 34-48 64-52h40c30 4 60 16 64 52z" fill="${p.shirt}"/>
        <path d="M142 132h36v22q-18 14-36 0z" fill="${p.skin}"/>
        ${p.tie ? `<path d="M153 160h14l6 40h-26z" fill="${p.tie}"/>` : ''}
        ${p.hair === 'bald' ? hair : ''}
        <ellipse cx="160" cy="92" rx="47" ry="54" fill="${p.skin}"/>
        ${p.hair === 'bald' ? '' : hair}
        <g class="eyes"><circle cx="142" cy="88" r="4.5"/><circle cx="178" cy="88" r="4.5"/></g>
        <g class="eyes-shut"><path d="M135 90q7-9 14 0M171 90q7-9 14 0"/></g>
        <path class="brows" d="M133 74q9-5 17-1M170 73q8-4 17 1" fill="none" stroke="${p.hairColor}" stroke-width="4" stroke-linecap="round"/>
        ${p.glasses ? '<g fill="none" stroke="#33302a" stroke-width="3"><circle cx="142" cy="88" r="14"/><circle cx="178" cy="88" r="14"/><path d="M156 88h8"/></g>' : ''}
        ${p.extra ?? ''}
        <g transform="translate(160 125)">${mouthSvg}</g>
      </g></svg>
      <figcaption>${p.name}</figcaption>`;
    this.name = p.name;
    this.lips = this.el.querySelector('.lips');
  }

  set(mood) { this.mood = mood; this.el.dataset.mood = mood; }

  leave(text = `${this.name} has left the company.`) {
    this.gone = true;
    this.el.classList.add('gone');
    this.el.querySelector('figcaption').textContent = text;
  }

  frame(t) {
    if (this.gone) return;
    const goal = this.talking ? { w: 17, open: 3 + 9 * Math.abs(Math.sin(t * 11) * Math.sin(t * 4.3)), curve: 0.15 } : MOUTHS[this.mood];
    ease(this.now, goal);
    this.lips.setAttribute('d', mouthPath(this.now));
  }
}

export function ease(now, goal, share = 0.3) {
  for (const k in goal) now[k] += (goal[k] - now[k]) * share;
}
