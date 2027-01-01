/* MelonSquish – Squishy-Spielplatz */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const INK = '#2b1b52';
const euro = n => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};

/* ================= Produkte (Beispieldaten – Preise und Angaben anpassen) ================= */
const PRODUCTS = [
  { id: 'melo', name: 'Melo Melone', tag: 'Der Chef vom Spielplatz', cat: 'frucht', crack: true, price: 6.99,
    shape: 'round', color: '#3ecf6b', pattern: 'stripes', pcolor: '#1f9d4b', topper: 'stem', crackColor: '#ff4f7b',
    desc: 'Außen grün gestreift, innen melonenrot. Drück Melo fest und schau zu, wie rote Risse über seinen Bauch flitzen.',
    size: 'ca. 7 cm', look: 'Grün mit roten Rissen', stats: [4, 5, 3] },
  { id: 'erdbi', name: 'Knacki Erdbeere', tag: 'Süß und knackig', cat: 'frucht', crack: true, price: 5.99,
    shape: 'berry', color: '#ff4d6d', pattern: 'seeds', pcolor: '#ffe08a', topper: 'leaf', crackColor: '#fff3b0',
    desc: 'Die frechste Erdbeere der Welt. Beim Drücken bekommt sie helle Sahne-Risse.',
    size: 'ca. 6 cm', look: 'Rot mit Sahne-Rissen', stats: [5, 4, 3] },
  { id: 'drachi', name: 'Drachi Knack-Ei', tag: 'Was schlüpft da wohl?', cat: 'fantasie', crack: true, price: 8.99,
    shape: 'egg', color: '#8b5cf6', pattern: 'spots', pcolor: '#6d3fe0', ears: 'horns', crackColor: '#7df9ff',
    desc: 'Ein echtes Drachen-Ei mit kleinen Hörnern. Die Risse leuchten eisblau, als würde gleich ein Drache schlüpfen.',
    size: 'ca. 8 cm', look: 'Lila mit Eis-Rissen', stats: [3, 5, 4] },
  { id: 'mieze', name: 'Mieze Mochi', tag: 'Schnurrt beim Knuddeln', cat: 'tier', crack: false, price: 4.99,
    shape: 'round', color: '#ffb8d9', ears: 'cat',
    desc: 'Superweich wie ein Marshmallow. Mieze geht ganz langsam wieder in Form, wenn du sie loslässt.',
    size: 'ca. 6 cm', look: 'Rosa', stats: [5, 0, 5] },
  { id: 'baerli', name: 'Bärli Brumm', tag: 'Voll mit Honig-Rissen', cat: 'tier', crack: true, price: 7.49,
    shape: 'round', color: '#c98a4b', pattern: 'muzzle', pcolor: '#f6dcb6', ears: 'bear', crackColor: '#ffe14d',
    desc: 'Bärli liebt Honig so sehr, dass er goldgelb knackt. Perfekt zum Kuscheln und Quetschen.',
    size: 'ca. 7 cm', look: 'Braun mit Honig-Rissen', stats: [4, 4, 4] },
  { id: 'hasi', name: 'Hasi Hüpf', tag: 'Hüpft am höchsten', cat: 'tier', crack: false, price: 5.49,
    shape: 'egg', color: '#fff3e0', ears: 'bunny',
    desc: 'Lange Ohren, weicher Bauch. Hasi ist ein Soft-Squishy und fühlt sich an wie eine kleine Wolke.',
    size: 'ca. 8 cm', look: 'Cremeweiß', stats: [5, 0, 4] },
  { id: 'wolki', name: 'Wolki Wattewolke', tag: 'Regnet Regenbögen', cat: 'fantasie', crack: true, price: 6.49,
    shape: 'cloud', color: '#cfeeff', crackColor: 'rainbow',
    desc: 'Wolki sieht ganz brav aus. Aber drück mal zu: Dann blitzen Regenbogen-Risse durch die Wolke!',
    size: 'ca. 7 cm', look: 'Hellblau mit Regenbogen-Rissen', stats: [5, 4, 3] },
  { id: 'funkel', name: 'Funkel Stern', tag: 'Leuchtet bei jedem Knack', cat: 'fantasie', crack: true, price: 6.99,
    shape: 'star', color: '#ffd23f', crackColor: '#ff5fa8',
    desc: 'Ein Stern direkt vom Himmel gefallen. Seine pinken Risse funkeln wie ein Feuerwerk.',
    size: 'ca. 7 cm', look: 'Gelb mit pinken Rissen', stats: [3, 5, 3] },
  { id: 'frosti', name: 'Frosti Pinguin', tag: 'Cool bis in die Flossen', cat: 'tier', crack: true, price: 7.99,
    shape: 'egg', color: '#3b4a7a', pattern: 'belly', pcolor: '#ffffff', mouth: 'beak', crackColor: '#9be7ff',
    desc: 'Frosti kommt vom Südpol. Wenn du ihn drückst, knackt er wie dünnes Eis.',
    size: 'ca. 8 cm', look: 'Dunkelblau mit Eis-Rissen', stats: [4, 5, 3] },
  { id: 'zitroni', name: 'Zitroni Sauer', tag: 'Macht gute Laune', cat: 'frucht', crack: false, price: 4.99,
    shape: 'round', color: '#ffe14d', topper: 'stem',
    desc: 'Sauer macht lustig! Zitroni ist extra weich und der beste Freund für die Hosentasche.',
    size: 'ca. 6 cm', look: 'Zitronengelb', stats: [5, 0, 4] },
  { id: 'blubb', name: 'Blubb Blaubeere', tag: 'Klein, rund, knackig', cat: 'frucht', crack: true, price: 5.99,
    shape: 'round', color: '#5b6ee1', topper: 'crown', crackColor: '#d9c2ff',
    desc: 'Blubb ist die kleinste Beere im Korb und knackt trotzdem am lautesten.',
    size: 'ca. 5 cm', look: 'Blau mit lila Rissen', stats: [4, 4, 2] },
  { id: 'galaxi', name: 'Galaxi Kugel', tag: 'Der Mega-Cracker', cat: 'fantasie', crack: true, price: 9.99,
    shape: 'round', color: '#2b2350', pattern: 'stars', pcolor: '#ffffff', face: '#ffffff', crackColor: 'rainbow',
    desc: 'Ein ganzes Weltall in deiner Hand. Die Regenbogen-Risse sehen aus wie Sternschnuppen.',
    size: 'ca. 8 cm', look: 'Nachtblau mit Regenbogen-Rissen', stats: [3, 5, 5] },
  { id: 'kirschi', name: 'Kirschi Kirsche', tag: 'Rot, rund und frech', cat: 'frucht', crack: true, price: 5.49,
    shape: 'round', color: '#e21f3d', topper: 'stem', crackColor: '#ffd6de',
    desc: 'Glänzt wie eine echte Kirsche. Beim Drücken laufen zarte rosa Risse über die ganze Kugel.',
    size: 'ca. 6 cm', look: 'Kirschrot mit rosa Rissen', stats: [4, 4, 4] },
  { id: 'orangi', name: 'Orangi Saftig', tag: 'Riecht nach Sommer', cat: 'frucht', crack: true, price: 5.99,
    shape: 'round', color: '#ff9a2e', pattern: 'spots', pcolor: '#ffb459', topper: 'leaf', crackColor: '#fff3b0',
    desc: 'Die sonnigste Orange im Obstkorb. Ihre Risse leuchten hell wie Saft im Glas.',
    size: 'ca. 7 cm', look: 'Orange mit gelben Rissen', stats: [4, 4, 3] },
  { id: 'foxi', name: 'Foxi Fuchs', tag: 'Schlau und superweich', cat: 'tier', crack: false, price: 5.49,
    shape: 'round', color: '#ff8a3c', pattern: 'muzzle', pcolor: '#fff3df', ears: 'cat',
    desc: 'Foxi hat spitze Ohren und eine weiße Schnauze. Er knackt nicht, dafür ist er extra knuddelig.',
    size: 'ca. 7 cm', look: 'Fuchsrot mit weißer Schnauze', stats: [5, 1, 4] },
  { id: 'polli', name: 'Polli Eisbär', tag: 'Knackt wie Eis', cat: 'tier', crack: true, price: 7.49,
    shape: 'round', color: '#f4f9ff', pattern: 'muzzle', pcolor: '#dcecff', ears: 'bear', crackColor: '#49bfff',
    desc: 'Schneeweiß und kugelrund. Drückst du Polli, sieht er aus wie knackendes Eis auf einem See.',
    size: 'ca. 8 cm', look: 'Weiß mit eisblauen Rissen', stats: [4, 5, 4] },
  { id: 'hoernli', name: 'Hörnli Einhorn', tag: 'Glitzert in allen Farben', cat: 'fantasie', crack: true, price: 8.99,
    shape: 'egg', color: '#ffc9ea', pattern: 'stars', pcolor: '#ffffff', ears: 'horns', crackColor: 'rainbow',
    desc: 'Ein Einhorn zum Drücken! Die goldenen Hörnchen bleiben, die Risse leuchten wie ein Regenbogen.',
    size: 'ca. 8 cm', look: 'Rosa mit Regenbogen-Rissen', stats: [3, 5, 5] },
  { id: 'monsti', name: 'Monsti Glibber', tag: 'Gruselig lieb', cat: 'fantasie', crack: true, price: 6.49,
    shape: 'berry', color: '#8be04e', pattern: 'spots', pcolor: '#62bd2c', ears: 'horns', crackColor: '#c58cff',
    desc: 'Das netteste Monster der Welt. Seine lila Risse sehen aus wie kleine Blitze.',
    size: 'ca. 7 cm', look: 'Giftgrün mit lila Rissen', stats: [4, 5, 3] },
  { id: 'kueki', name: 'Küki Küken', tag: 'Piep, piep, drück mich', cat: 'tier', crack: false, price: 4.99,
    shape: 'egg', color: '#ffe14d', pattern: 'belly', pcolor: '#fff6c2', mouth: 'beak',
    desc: 'Frisch geschlüpft und flauschig weich. Küki passt in jede Jackentasche.',
    size: 'ca. 6 cm', look: 'Gelb mit hellem Bauch', stats: [5, 1, 5] },
  { id: 'traumi', name: 'Traumi Traumwolke', tag: 'Für süße Träume', cat: 'fantasie', crack: true, price: 6.99,
    shape: 'cloud', color: '#c9a6ff', crackColor: '#ffffff',
    desc: 'Eine lila Wolke zum Einschlafen. Beim Drücken funkeln weiße Risse wie Sterne am Abend.',
    size: 'ca. 9 cm', look: 'Lila mit weißen Rissen', stats: [5, 4, 4] }
];
const BY = Object.fromEntries(PRODUCTS.map(p => [p.id, p]));
const CATS = { alle: 'Alle', crack: 'Cracking', soft: 'Soft', frucht: 'Früchte', tier: 'Tiere', fantasie: 'Fantasie' };

/* ================= Squishy zeichnen ================= */
const starPath = (() => {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = (-90 + 36 * i) * Math.PI / 180, r = i % 2 ? 56 : 88;
    d += (i ? 'L' : 'M') + (100 + r * Math.cos(a)).toFixed(1) + ' ' + (112 + r * Math.sin(a)).toFixed(1);
  }
  return d + 'Z';
})();
const SHAPES = {
  round: 'M100 40C150 40 175 75 175 115C175 160 145 180 100 180C55 180 25 160 25 115C25 75 50 40 100 40Z',
  egg: 'M100 28C140 28 168 80 168 122C168 162 140 182 100 182C60 182 32 162 32 122C32 80 60 28 100 28Z',
  berry: 'M100 45C150 35 180 70 172 110C165 150 130 185 100 185C70 185 35 150 28 110C20 70 50 35 100 45Z',
  cloud: 'M55 178C22 178 12 146 34 128C20 98 46 72 72 82C82 46 126 44 138 78C166 68 190 98 172 126C194 144 182 178 150 178Z',
  star: starPath
};
const CRACKS = [
  'M20 90L55 100L70 80L100 95L125 75L150 98L185 88', 'M55 100L48 130L72 150L60 185', 'M100 95L95 125L72 150',
  'M95 125L125 140L150 98', 'M125 140L135 170L110 190', 'M70 80L62 50L85 30', 'M125 75L120 45L140 28',
  'M125 140L165 150L185 135', 'M48 130L18 140', 'M100 95L100 60L85 30', 'M95 125L100 160L110 190'
];
let uid = 0;
function squishySVG(p) {
  const id = 'q' + (++uid), d = SHAPES[p.shape], fc = p.face || INK;
  const st = `stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"`;
  let back = '', top = '', pat = '', front = '';
  if (p.ears === 'cat') back = `<path d="M42 78L46 22L92 50Z" fill="${p.color}" ${st}/><path d="M158 78L154 22L108 50Z" fill="${p.color}" ${st}/><path d="M54 60L56 38L74 50Z" fill="#ff7aa8"/><path d="M146 60L144 38L126 50Z" fill="#ff7aa8"/>`;
  if (p.ears === 'bear') back = `<circle cx="50" cy="54" r="22" fill="${p.color}" ${st}/><circle cx="150" cy="54" r="22" fill="${p.color}" ${st}/><circle cx="50" cy="54" r="10" fill="#f6dcb6"/><circle cx="150" cy="54" r="10" fill="#f6dcb6"/>`;
  if (p.ears === 'bunny') back = `<ellipse cx="76" cy="34" rx="14" ry="34" fill="${p.color}" ${st} transform="rotate(-10 76 34)"/><ellipse cx="124" cy="34" rx="14" ry="34" fill="${p.color}" ${st} transform="rotate(10 124 34)"/><ellipse cx="76" cy="36" rx="6" ry="22" fill="#ff9cc2" transform="rotate(-10 76 36)"/><ellipse cx="124" cy="36" rx="6" ry="22" fill="#ff9cc2" transform="rotate(10 124 36)"/>`;
  if (p.ears === 'horns') back = `<path d="M72 56L60 20L90 42Z" fill="#ffd23f" ${st}/><path d="M128 56L140 20L110 42Z" fill="#ffd23f" ${st}/>`;
  if (p.topper === 'stem') top = `<path d="M100 44C100 32 106 24 114 20" fill="none" stroke="#7a4a21" stroke-width="7" stroke-linecap="round"/><path d="M112 24C128 8 148 16 150 32C134 36 120 34 112 24Z" fill="#4fd66f" ${st} stroke-width="4"/>`;
  if (p.topper === 'leaf') top = `<path d="M100 44V26" stroke="#2a8f47" stroke-width="7" stroke-linecap="round"/><path d="M100 60C88 42 68 40 54 50C66 30 86 28 100 40C114 28 134 30 146 50C132 40 112 42 100 60Z" fill="#3ebd5d" ${st} stroke-width="4"/>`;
  if (p.topper === 'crown') top = `<path d="M82 46L86 28L100 40L114 28L118 46Z" fill="#3d4fc0" ${st} stroke-width="4"/>`;
  if (p.pattern === 'stripes') pat = [38, 68, 100, 132, 162].map((x, i) => `<path d="M${x} 20Q${x + (i < 2 ? -14 : i > 2 ? 14 : 0)} 110 ${x} 200" fill="none" stroke="${p.pcolor}" stroke-width="11"/>`).join('');
  if (p.pattern === 'seeds') pat = [[60, 80], [100, 72], [140, 80], [48, 112], [152, 112], [70, 150], [100, 162], [130, 150], [100, 100]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="3.5" ry="5.5" fill="${p.pcolor}"/>`).join('');
  if (p.pattern === 'spots') pat = [[62, 70, 12], [140, 84, 15], [50, 132, 10], [150, 148, 12], [104, 54, 8], [96, 166, 11]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${p.pcolor}"/>`).join('');
  if (p.pattern === 'stars') pat = [[55, 78, 4], [142, 66, 5], [45, 130, 3], [156, 128, 4], [100, 58, 3], [78, 160, 4], [128, 164, 3], [100, 92, 2]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${p.pcolor}"/>`).join('');
  if (p.pattern === 'belly') front = `<ellipse cx="100" cy="132" rx="50" ry="52" fill="${p.pcolor}"/>`;
  if (p.pattern === 'muzzle') front = `<ellipse cx="100" cy="128" rx="30" ry="22" fill="${p.pcolor}"/>`;
  const rainbow = p.crackColor === 'rainbow';
  const cracks = p.crack ? `<g class="sq-cracks" fill="none" stroke="${rainbow ? `url(#${id}g)` : p.crackColor}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">${CRACKS.map(c => `<path pathLength="1" d="${c}"/>`).join('')}</g>` : '';
  const eye = x => `<circle cx="${x}" cy="112" r="9" fill="${fc}"/>` + (fc === INK ? `<circle cx="${x + 3}" cy="109" r="3" fill="#fff"/>` : `<circle cx="${x + 1}" cy="113" r="4.5" fill="${INK}"/>`);
  const mouth = p.mouth === 'beak'
    ? `<path class="mouth-smile" d="M91 123H109L100 135Z" fill="#ff9838" ${st} stroke-width="3.5"/>`
    : `<path class="mouth-smile" d="M90 125Q100 137 110 125" fill="none" stroke="${fc}" stroke-width="4.5" stroke-linecap="round"/>`;
  const delay = (-Math.random() * 4).toFixed(2);
  return `<svg class="sq" viewBox="0 0 200 200" role="img" aria-label="${p.name}">
<defs><clipPath id="${id}"><path d="${d}"/></clipPath><radialGradient id="${id}s" gradientUnits="userSpaceOnUse" cx="70" cy="62" r="150"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#1a0b3d" stop-opacity=".42"/></radialGradient>${rainbow ? `<linearGradient id="${id}g" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#ff5fa8"/><stop offset=".25" stop-color="#ffd23f"/><stop offset=".5" stop-color="#63dd7c"/><stop offset=".75" stop-color="#5fb8ff"/><stop offset="1" stop-color="#c58cff"/></linearGradient>` : ''}</defs>
<g class="sq-turn">${back}
<path d="${d}" fill="${p.color}" ${st}/>
<g clip-path="url(#${id})">${pat}<g class="sq-front">${front}</g><rect width="200" height="200" fill="url(#${id}s)"/>${cracks}<ellipse cx="66" cy="66" rx="22" ry="10" fill="#fff" opacity=".7" transform="rotate(-30 66 66)"/><circle cx="94" cy="52" r="4.5" fill="#fff" opacity=".65"/></g>
<path d="${d}" fill="none" ${st}/>${top}
<g class="sq-face"><ellipse cx="60" cy="130" rx="11" ry="7" fill="#ff6f9f" opacity=".7"/><ellipse cx="140" cy="130" rx="11" ry="7" fill="#ff6f9f" opacity=".7"/>
<g class="eye-open" style="animation-delay:${delay}s">${eye(78)}${eye(122)}</g>
<g class="eye-shut" fill="none" stroke="${fc}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M70 105L86 112L70 119"/><path d="M130 105L114 112L130 119"/></g>
${mouth}<ellipse class="mouth-o" cx="100" cy="130" rx="7" ry="9" fill="#8a2247" stroke="${fc}" stroke-width="3.5"/></g>
<g class="sq-back" style="visibility:hidden"><rect x="80" y="100" width="40" height="28" rx="8" fill="#fff" stroke="${INK}" stroke-width="3.5" stroke-dasharray="5 4"/><text x="100" y="120" text-anchor="middle" font-size="15" font-weight="700" fill="${INK}" font-family="inherit">MS</text></g>
</g></svg>`;
}
/* So tun, als würde sich das Squishy drehen */
function setTurn(svg, deg) {
  if (!svg) return;
  const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  const t = `translate(${(100 + 34 * s).toFixed(1)} 0) scale(${Math.max(c, .001).toFixed(3)} 1) translate(-100 0)`;
  for (const g of svg.querySelectorAll('.sq-face,.sq-front')) { g.setAttribute('transform', t); g.style.visibility = c > .08 ? 'visible' : 'hidden'; }
  const b = svg.querySelector('.sq-back');
  b.setAttribute('transform', `translate(${(100 - 34 * s).toFixed(1)} 0) scale(${Math.max(-c, .001).toFixed(3)} 1) translate(-100 0)`);
  b.style.visibility = c < -.08 ? 'visible' : 'hidden';
  svg.querySelector('.sq-turn').setAttribute('transform', `translate(100 0) scale(${(1 - .1 * Math.abs(s)).toFixed(3)} 1) translate(-100 0)`);
}
const tint = p => `color-mix(in srgb, ${p.color} 26%, white)`;

/* ================= Ton ================= */
const Snd = {
  on: store.get('ms_sound3', true), ctx: null, wait: false,
  ac() {
    if (!this.ctx) { const A = window.AudioContext || window.webkitAudioContext; if (A) { const c = this.ctx = new A();
      // lauter Hauptregler mit Begrenzer, damit alles gut hörbar ist und nichts kratzt
      const lim = c.createDynamicsCompressor(); this.out = c.createGain(); this.out.gain.value = 2.4; this.out.connect(lim).connect(c.destination);
      const b = c.createBufferSource(); b.buffer = c.createBuffer(1, 1, 22050); b.connect(c.destination); b.start(0); } } if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); return this.ctx; },
  tone(f1, f2, dur = .15, type = 'sine', vol = .18) {
    if (!this.on) return; const c = this.ac(); if (!c) return;
    if (c.state !== 'running') {                  // Browser hat den Ton noch nicht freigegeben: kurz warten, dann spielen
      if (!this.wait) { this.wait = true; c.resume().then(() => { this.wait = false; this.tone(f1, f2, dur, type, vol); }, () => { this.wait = false; }); }
      return;
    }
    vol = Math.min(.5, vol * 1.5);
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur);
  },
  crack() {
    if (!this.on) return; const c = this.ac(); if (!c) return;
    for (let i = 0; i < 6; i++) {
      const len = Math.floor(c.sampleRate * .03), buf = c.createBuffer(1, len, c.sampleRate), ch = buf.getChannelData(0);
      for (let j = 0; j < len; j++) ch[j] = (Math.random() * 2 - 1) * (1 - j / len);
      const src = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = rand(1500, 4000); g.gain.value = rand(.15, .35);
      src.buffer = buf; src.connect(f).connect(g).connect(this.out); src.start(c.currentTime + i * rand(.02, .045));
    }
  },
  /* Squishy-Sprache: pro Silbe ein weiches, fröhliches Quietschen. Der Satz steht in der Sprechblase. */
  lastSay: 0,
  say(text) {
    if (!this.on || performance.now() - this.lastSay < 1200) return;
    this.lastSay = performance.now();
    const n = Math.max(2, Math.min(6, (text.match(/[aeiouäöüy]+/gi) || []).length)), base = rand(620, 760);
    for (let k = 0; k < n; k++) setTimeout(() => {
      const last = k === n - 1, f = base * (1 + [0, .26, .12, .34, .19, .4][k] + rand(-.03, .03));
      this.tone(f, f * (last ? 1.45 : 1.12), last ? .2 : .1, 'sine', .13);      // weicher Grundton, am Ende fröhlich nach oben
      this.tone(f * 2, f * 2 * (last ? 1.45 : 1.12), last ? .14 : .07, 'triangle', .03);
    }, k * 125);
  },
  squish() { this.tone(520, 180, .16, 'sine', .2); },
  pop() { this.tone(300, 900, .12, 'triangle', .2); },
  yay() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, f, .16, 'triangle', .16), i * 90)); }
};
const soundBtn = $('#soundBtn');
/* Der Browser erlaubt Ton erst nach dem ersten Tippen oder Tastendruck: dann sofort freischalten */
for (const ev of ['pointerdown', 'touchend', 'keydown', 'click']) addEventListener(ev, () => { if (Snd.on) Snd.ac(); }, { capture: true, passive: true });
function paintSound() { soundBtn.textContent = Snd.on ? '🔊' : '🔇'; soundBtn.setAttribute('aria-pressed', Snd.on); }
soundBtn.onclick = () => { Snd.on = !Snd.on; store.set('ms_sound3', Snd.on); paintSound(); Snd.pop(); toast(Snd.on ? 'Ton ist an 🔊' : 'Ton ist aus 🔇'); };
paintSound();

/* ================= Teilchen & Toast ================= */
const COLORS = ['#ff5fa8', '#ffd23f', '#4fd66f', '#3fa9ff', '#8b5cf6', '#ff9838'];
function burst(x, y, n = 18, chars) {
  for (let i = 0; i < n; i++) {
    const b = document.createElement('span'), a = rand(0, Math.PI * 2), dist = rand(50, 150);
    b.className = 'bit' + (chars ? ' txt' : '');
    if (chars) b.textContent = pick(chars); else b.style.background = pick(COLORS);
    b.style.left = x + 'px'; b.style.top = y + 'px';
    b.style.setProperty('--dx', Math.cos(a) * dist + 'px'); b.style.setProperty('--dy', Math.sin(a) * dist - 40 + 'px');
    b.style.setProperty('--rot', rand(-400, 400) + 'deg');
    document.body.append(b); setTimeout(() => b.remove(), 1000);
  }
}
const burstAt = (el, n, chars) => { const r = el.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, n, chars); };
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400); }

/* ================= Korb ================= */
let cart = store.get('ms_cart', {});
for (const k of Object.keys(cart)) if (!BY[k]) delete cart[k];
const cartEl = $('#cart'), veil = $('#veil');
function cartCount() { return Object.values(cart).reduce((a, b) => a + b, 0); }
function paintCart() {
  store.set('ms_cart', cart);
  $('#cartCount').textContent = cartCount();
  const list = $('#cartList'), ids = Object.keys(cart);
  let sum = 0;
  if (!ids.length) list.innerHTML = `<div class="cart-empty">${squishySVG(BY.melo)}Dein Korb ist noch leer.<br>Such dir ein Squishy aus!</div>`;
  else list.innerHTML = ids.map(id => {
    const p = BY[id], q = cart[id]; sum += p.price * q;
    return `<div class="citem">${squishySVG(p)}<div><b>${p.name}</b><div class="citem-q"><button data-q="-1" data-id="${id}" aria-label="Eins weniger">−</button><span>${q}</span><button data-q="1" data-id="${id}" aria-label="Eins mehr">+</button></div></div><span class="citem-p">${euro(p.price * q)}</span></div>`;
  }).join('');
  $('#cartTotal').textContent = euro(sum);
  $('#checkout').disabled = !ids.length; $('#checkout').style.opacity = ids.length ? 1 : .5;
}
function addToCart(id, n = 1, from) {
  cart[id] = Math.min(20, (cart[id] || 0) + n); paintCart();
  const b = $('#cartBtn'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump');
  Snd.yay(); toast(`Juhu! ${BY[id].name} hüpft in deinen Korb.`);
  if (from) burstAt(from, 20);
}
$('#cartList').onclick = e => {
  const b = e.target.closest('[data-q]'); if (!b) return;
  const id = b.dataset.id; cart[id] += +b.dataset.q; if (cart[id] <= 0) delete cart[id]; else cart[id] = Math.min(20, cart[id]);
  Snd.pop(); paintCart();
};
function openCart(o) { cartEl.hidden = veil.hidden = !o; if (o) $('#cartClose').focus(); }
$('#cartBtn').onclick = () => { paintCart(); openCart(true); Snd.pop(); };
$('#cartClose').onclick = veil.onclick = () => openCart(false);
document.addEventListener('keydown', e => { if (e.key === 'Escape') openCart(false); });

/* ---- Kasse: erst einen Erwachsenen holen ---- */
const dlg = $('#dlg');
function showDlg(html) { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); }
dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
$('#checkout').onclick = () => {
  if (!cartCount()) return;
  const a = 6 + Math.floor(Math.random() * 4), b = 6 + Math.floor(Math.random() * 4);
  showDlg(`<div class="dlg-big">🧑‍🤝‍🧑</div><h3>Hol einen Erwachsenen!</h3><p>Bezahlen dürfen nur Große. Bitte lass Mama, Papa oder einen anderen Erwachsenen diese Aufgabe lösen:</p>
    <p><b style="font-size:1.6rem">${a} × ${b} = ?</b></p><form id="gateForm"><input id="gateIn" inputmode="numeric" autocomplete="off" aria-label="Ergebnis"><div class="dlg-row"><button type="button" class="btn" data-close>Zurück</button><button class="btn btn-green">Weiter</button></div></form>`);
  $('#gateForm').onsubmit = e => {
    e.preventDefault();
    if (+$('#gateIn').value === a * b) showDlg(`<div class="dlg-big">🎉</div><h3>Fast geschafft!</h3><p>Das ist noch ein Vorschau-Shop. Hier wird später die echte Kasse mit Adresse und Bezahlung angeschlossen.</p><p><b>Dein Korb: ${cartCount()} Squishys für ${$('#cartTotal').textContent}</b></p><div class="dlg-row"><button class="btn btn-yellow" data-close>Alles klar</button></div>`);
    else { $('#gateIn').value = ''; $('#gateIn').focus(); toast('Das stimmt noch nicht. Frag einen Erwachsenen!'); }
  };
};
document.addEventListener('click', e => {
  const a = e.target.closest('[data-info]'); if (!a) return; e.preventDefault();
  showDlg(`<div class="dlg-big">🚧</div><h3>${a.dataset.info}</h3><p>Diese Seite wird gerade noch gebaut. Hier steht bald der Text zu „${a.dataset.info}“.</p><div class="dlg-row"><button class="btn btn-yellow" data-close>Okay</button></div>`);
});

/* ================= Produktkarten ================= */
function cardHTML(p) {
  return `<a class="card" href="#/squishy/${p.id}" style="--tint:${tint(p)}" data-id="${p.id}">
    <span class="badge ${p.crack ? '' : 'soft'}">${p.crack ? 'Cracking' : 'Soft'}</span>
    <span class="card-sq">${squishySVG(p)}</span><h3>${p.name}</h3><span class="card-price">${euro(p.price)}</span>
    <button class="card-add" data-add="${p.id}" aria-label="${p.name} in den Korb">+</button></a>`;
}
function wireCards(root) {
  for (const c of $$('.card', root)) {
    const svg = $('.sq', c), p = BY[c.dataset.id];
    c.addEventListener('pointerenter', () => { if (p.crack) svg.classList.add('cracked'); });
    c.addEventListener('pointerleave', () => svg.classList.remove('cracked'));
  }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-add]'); if (!b) return;
  e.preventDefault(); e.stopPropagation(); addToCart(b.dataset.add, 1, b);
});
let filter = 'alle';
function paintGrid() {
  const list = PRODUCTS.filter(p => filter === 'alle' || (filter === 'crack' ? p.crack : filter === 'soft' ? !p.crack : p.cat === filter));
  $('#grid').innerHTML = list.map(cardHTML).join(''); wireCards($('#grid'));
}
$('#chips').innerHTML = Object.entries(CATS).map(([k, v]) => `<button class="chip" data-f="${k}" aria-pressed="${k === 'alle'}">${v}</button>`).join('');
$('#chips').onclick = e => {
  const b = e.target.closest('.chip'); if (!b) return; filter = b.dataset.f; Snd.pop();
  $$('.chip').forEach(c => c.setAttribute('aria-pressed', c === b)); paintGrid();
};

/* ================= Kleinkram auf der Startseite ================= */
$('#logoSq').innerHTML = squishySVG(BY.melo); $('#footSq').innerHTML = squishySVG(BY.melo);
$('#year').textContent = new Date().getFullYear();
{ const words = ['KNACK!', '✦', 'QUIETSCH!', '✦', 'BOING!', '✦', 'DRÜCK MICH!', '✦', 'CRACK!', '✦', 'SQUISH!', '✦'];
  $('#marquee').innerHTML = [...words, ...words, ...words, ...words].map(w => `<span>${w}</span>`).join(''); }
$('#steps').innerHTML = [
  ['Drücken', 'Nimm dein Squishy in die Hand und drück fest zu.', 'squeezing'],
  ['Knack!', 'Die Knack-Haut bekommt bunte Risse. Jedes Mal ein neues Muster!', 'cracked'],
  ['Loslassen', 'Lass los und schau zu, wie es langsam wieder rund wird.', '']
].map(([h, t, cls], i) => `<article class="step"><div class="step-n">${i + 1}</div><div class="step-sq ${cls}">${squishySVG(BY.melo)}</div><h3>${h}</h3><p>${t}</p></article>`).join('');
{ // Der mittlere Schritt knackt immer wieder
  const s = $$('.step-sq');
  setInterval(() => { s[0].classList.toggle('squeezing'); s[1].classList.toggle('cracked'); }, 1400);
}

/* ================= Spielplatz ================= */
const scene = $('#world'), ballEl = $('#ball'), trampEl = $('#tramp'), sunEl = $('#sun');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SAYS = ['Quietsch!', 'Drück mich!', 'Hui!', 'Hihi!', 'Fang mich!', 'Boing!', 'Juhu!', 'Spiel mit!'];
const AW = 118, G = 2300, LANE = 118;
let W = scene.clientWidth, trampX = W * .775, swingX = 0;
const actors = [];
const ball = { x: W * .4, h: 200, vx: 120, vy: 0 };

/* ---- Spielgeräte: Hüpfburgen, Schaukeln, Rutsche ---- */
const castles = [], seats = [], slide = { x: 0, busy: null }, tramp = { busy: null };
/* ---- Räumlich gezeichnet: Hüpfburg (hinten + vorne) und Trampolin ---- */
function castleSVG(k, part) {
  const [c1, c2, c3] = k === 'a' ? ['#ff5fa8', '#ffd23f', '#8b5cf6'] : ['#3fa9ff', '#a6f28f', '#ff9838'];
  const id = 'c' + k + part, o = `stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"`;
  const defs = `<defs><linearGradient id="${id}g" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>
<linearGradient id="${id}v" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".65"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient>
<linearGradient id="${id}f" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".42"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
<pattern id="${id}n" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0H12M0 0V12" stroke="${INK}" stroke-opacity=".4" stroke-width="1.5"/></pattern></defs>`;
  const tower = (x, y, w, h) => {
    let b = ''; for (let yy = y + 30; yy < y + h - 10; yy += 56) b += `<rect x="${x}" y="${yy}" width="${w}" height="28" fill="${c2}"/>`;
    const r = `x="${x}" y="${y}" width="${w}" height="${h}" rx="${w / 2}"`;
    return `<clipPath id="${id}t${x}"><rect ${r}/></clipPath><rect ${r} fill="${c1}"/><g clip-path="url(#${id}t${x})">${b}<rect ${r} fill="url(#${id}g)"/></g><rect ${r} fill="none" ${o}/>
<path d="M${x - 5} ${y + 16}Q${x + w / 2} ${y - w * 1.3} ${x + w + 5} ${y + 16}Z" fill="${c3}" ${o}/><path d="M${x + w / 2} ${y - w * .5}v-24l20 8-20 8" fill="${c1}" ${o} stroke-width="2.5"/>`;
  };
  if (part === 'back') {
    let seams = '';
    for (let i = 0; i < 6; i += 2) seams += `<path d="M${68 + 164 * i / 6} 178L${68 + 164 * (i + 1) / 6} 178L${16 + 268 * (i + 1) / 6} 238L${16 + 268 * i / 6} 238Z" fill="${c1}" fill-opacity=".6"/>`;
    return `<svg viewBox="0 0 300 280" aria-hidden="true">${defs}
<rect x="66" y="62" width="168" height="116" fill="#eaf8ff" fill-opacity=".6" ${o}/><rect x="66" y="62" width="168" height="116" fill="url(#${id}n)"/>
${tower(54, 44, 28, 136)}${tower(218, 44, 28, 136)}
<rect x="62" y="52" width="176" height="22" rx="11" fill="${c3}" ${o}/><rect x="62" y="52" width="176" height="22" rx="11" fill="url(#${id}v)"/>
<path d="M16 112L68 70V178L16 238Z" fill="${c1}" ${o}/><path d="M16 112L68 70V178L16 238Z" fill="#000" fill-opacity=".24"/>
<path d="M284 112L232 70V178L284 238Z" fill="${c1}" ${o}/><path d="M284 112L232 70V178L284 238Z" fill="#fff" fill-opacity=".12"/>
<path d="M68 178H232L284 238H16Z" fill="${c2}" ${o}/>${seams}<path d="M68 178H232L284 238H16Z" fill="url(#${id}f)"/><path d="M68 178H232L284 238H16Z" fill="none" ${o}/></svg>`;
  }
  let bands = ''; for (let x = 34; x < 280; x += 56) bands += `<rect x="${x}" y="228" width="28" height="38" fill="${c2}"/>`;
  const lip = 'x="8" y="228" width="284" height="38" rx="19"';
  return `<svg viewBox="0 0 300 280" aria-hidden="true">${defs}
<rect x="24" y="44" width="252" height="26" rx="13" fill="${c3}" ${o}/><rect x="24" y="44" width="252" height="26" rx="13" fill="url(#${id}v)"/>
${tower(0, 40, 42, 214)}${tower(258, 40, 42, 214)}
<path d="M108 262H192L206 280H94Z" fill="${c3}" ${o}/>
<clipPath id="${id}l"><rect ${lip}/></clipPath><rect ${lip} fill="${c1}"/><g clip-path="url(#${id}l)">${bands}<rect ${lip} fill="url(#${id}v)"/></g><rect ${lip} fill="none" ${o}/></svg>`;
}
const TRAMP_SVG = (() => {
  const pole = (x, y1, y2) => `<path d="M${x} ${y1}V${y2}" stroke="${INK}" stroke-width="11" stroke-linecap="round"/><path d="M${x} ${y1}V${y2}" stroke="url(#tpo)" stroke-width="6" stroke-linecap="round"/>`;
  const leg = d => `<path d="${d}" stroke="${INK}" stroke-width="10" stroke-linecap="round"/><path d="${d}" stroke="#cfd7e6" stroke-width="5" stroke-linecap="round"/>`;
  return `<svg viewBox="0 0 200 210" aria-hidden="true"><defs>
<radialGradient id="tm" cx=".5" cy=".3" r=".8"><stop offset="0" stop-color="#5d5c78"/><stop offset="1" stop-color="#14121f"/></radialGradient>
<linearGradient id="tp" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#a5dcff"/><stop offset=".5" stop-color="#2f8fe6"/><stop offset="1" stop-color="#1b5fae"/></linearGradient>
<linearGradient id="tpo" gradientUnits="userSpaceOnUse" x1="0" x2="200"><stop offset="0" stop-color="#7be07a"/><stop offset="1" stop-color="#2fa04c"/></linearGradient>
<pattern id="tn" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M0 0H9M0 0V9" stroke="${INK}" stroke-opacity=".4" stroke-width="1.2"/></pattern></defs>
<ellipse cx="100" cy="198" rx="94" ry="11" fill="rgba(15,60,25,.38)"/>
<path d="M8 150V48A92 26 0 0 1 192 48V150A92 28 0 0 0 8 150Z" fill="#fff" fill-opacity=".22"/><path d="M8 150V48A92 26 0 0 1 192 48V150A92 28 0 0 0 8 150Z" fill="url(#tn)"/>
<path d="M8 48A92 26 0 0 1 192 48" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round"/><path d="M8 48A92 26 0 0 1 192 48" fill="none" stroke="#3fbf5c" stroke-width="5" stroke-linecap="round"/>
${pole(56, 26, 128)}${pole(144, 26, 128)}${pole(8, 48, 152)}${pole(192, 48, 152)}
${leg('M52 166L48 186')}${leg('M148 166L152 186')}${leg('M18 160L12 198')}${leg('M182 160L188 198')}${leg('M100 182V206')}
<ellipse cx="100" cy="159" rx="94" ry="28" fill="#164f94" stroke="${INK}" stroke-width="3.5"/>
<ellipse cx="100" cy="150" rx="94" ry="28" fill="url(#tp)" stroke="${INK}" stroke-width="3.5"/>
<ellipse cx="100" cy="150" rx="79" ry="22.5" fill="#e6ecf6" stroke="#7f8aa3" stroke-width="6" stroke-dasharray="1.5 4"/>
<g class="tramp-mat"><ellipse cx="100" cy="150" rx="70" ry="19" fill="url(#tm)" stroke="${INK}" stroke-width="3"/><ellipse cx="100" cy="150" rx="32" ry="8" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/></g>
<path d="M20 138A94 28 0 0 1 118 122" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="3.5" stroke-linecap="round"/></svg>`;
})();
function mk(cls, html = '', parent = scene) { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; parent.append(d); return d; }
function layoutPark() {
  castles[0].x = 10; castles[1].x = W - castles[1].w - 10;
  for (const c of castles) c.back.style.left = c.front.style.left = c.x + 'px';
  swingX = W * .43; slide.set.style.left = swingX + 'px';
  slide.x = W * .235; slide.el.style.left = slide.x + 'px';
  trampX = W * .745; trampEl.style.left = trampX + 'px';
}
{
  for (const [w, k] of [[280, 'a'], [230, 'b']]) {
    const back = mk('castle', castleSVG(k, 'back')), front = mk('castle-front', castleSVG(k, 'front'));
    back.style.width = front.style.width = w + 'px';
    castles.push({ w, s: w / 300, back, front, count: 0, x: 0 });
  }
  trampEl.innerHTML = TRAMP_SVG;
  const set = mk('swingset', '<i class="leg l1"></i><i class="leg l2"></i><i class="leg r1"></i><i class="leg r2"></i><i class="bar"></i>');
  for (const off of [70, 165, 260]) {
    const s = mk('swing', '<i class="rope"></i><i class="plank"></i>', set); s.style.left = off - 30 + 'px';
    seats.push({ el: s, off, th: rand(-.25, .25), v: 0, rider: null });
  }
  slide.set = set;
  slide.el = mk('slide', '<i class="ladder"></i><i class="deck"></i><i class="chute"></i>');
  layoutPark();
}
function jig(c) { for (const e of [c.back, c.front]) { e.classList.remove('jig'); void e.offsetWidth; e.classList.add('jig'); } }

function makeActor(p) {
  const el = document.createElement('button');
  el.className = 'actor'; el.setAttribute('aria-label', `${p.name} ansehen`);
  el.innerHTML = `<span class="actor-tag">${p.name}</span><span class="actor-bubble"></span><span class="actor-jump"><span class="actor-body">${squishySVG(p)}</span></span><span class="actor-shadow"></span>`;
  scene.append(el);
  const a = { p, el, jump: $('.actor-jump', el), body: $('.actor-body', el), svg: $('.sq', el), bub: $('.actor-bubble', el), sh: $('.actor-shadow', el),
    x: rand(10, Math.max(20, W - AW - 10)), lane: Math.random() * .9, laneT: Math.random() * .9, y: 0, vy: 0, dir: 1, state: 'idle', t: rand(.2, 2.5),
    target: 0, speed: rand(55, 100), cool: rand(0, 4), kick: 0, spin: 0, air: 0, z: -1, base: 0, zf: 0, cookie: null, c: null, seat: null };
  el.addEventListener('click', e => { e.stopPropagation(); Snd.squish(); location.hash = '#/squishy/' + p.id; });
  actors.push(a); place(a);
}
function place(a) {
  if (a.state === 'swing') return;
  const s = 1.12 - .42 * a.lane, z = a.zf || 220 - Math.round(a.lane * 100);
  a.el.style.transform = `translate3d(${a.x.toFixed(1)}px,${(-a.lane * LANE + a.base).toFixed(1)}px,0) scale(${s.toFixed(3)})`;
  if (z !== a.z) { a.z = z; a.el.style.zIndex = z; }
  // In der Luft zieht sich das Squishy lang, je schneller desto mehr
  const st = a.y < 0 ? Math.min(1.2, 1 + Math.abs(a.vy) / 5500) : 1;
  a.jump.style.transform = a.y || a.spin ? `translateY(${a.y.toFixed(1)}px) rotate(${a.spin.toFixed(0)}deg) scale(${(1 / st).toFixed(3)},${st.toFixed(3)})` : '';
  a.sh.style.transform = `scale(${Math.max(.35, 1 + a.y / 320).toFixed(2)})`;
  a.sh.style.opacity = a.base ? 0 : 1;
}
function say(a, txt) { a.bub.textContent = txt; a.bub.classList.add('show'); clearTimeout(a.bt); a.bt = setTimeout(() => a.bub.classList.remove('show'), 1500); }
function face(a, dir) { if (a.dir !== dir || a.turn !== dir) { a.dir = dir; a.turn = dir; setTurn(a.svg, dir * 30); } }
function walkTo(a, x, state = 'walk') { a.target = Math.max(0, Math.min(W - AW, x)); a.state = state; a.body.classList.add('walking'); face(a, a.target > a.x ? 1 : -1); }
function roam(a) { walkTo(a, rand(0, W - AW)); a.laneT = Math.random() * .9; }
function stop(a, t) { a.state = 'idle'; a.t = t ?? rand(.6, 2.2); a.body.classList.remove('walking'); a.turn = 0; setTurn(a.svg, 0); }
function hop(a, v) { if (a.y === 0) { a.vy = -v; a.air = 0; } }
function crackNow(a) {
  a.state = 'crack'; a.t = 3.2; a.body.classList.remove('walking'); a.turn = 0; setTurn(a.svg, 0);
  a.body.classList.add('squeezing'); a.svg.classList.add('cracked'); say(a, 'KNACK!');
  if (inView) burstAt(a.el, 8, ['✦', '✧', '⭐']);
  setTimeout(() => a.body.classList.remove('squeezing'), 520);
}
function choose(a) {
  const r = Math.random(), free = a.cool <= 0;
  if (r < .25) roam(a);
  else if (r < .32) { hop(a, rand(600, 820)); a.t = 1; if (Math.random() < .5) say(a, pick(['Hui!', 'Boing!', 'Juhu!'])); }
  else if (r < .41 && a.p.crack) crackNow(a);
  else if (r < .47) walkTo(a, ball.x - AW / 2);
  else if (r < .66 && free) {
    const c = pick(castles);
    if (c.count < 3) { c.count++; a.c = c; a.laneT = .92; walkTo(a, c.x + c.w / 2 - AW / 2 + rand(-40, 40), 'toCastle'); } else roam(a);
  } else if (r < .78 && free) {
    const s = seats.filter(s => !s.rider);
    if (s.length) { const t = pick(s); t.rider = a; a.seat = t; a.laneT = .5; walkTo(a, swingX + t.off - AW / 2, 'toSwing'); } else roam(a);
  } else if (r < .86 && free && !slide.busy) { slide.busy = a; a.laneT = .75; walkTo(a, slide.x + 29 - AW / 2, 'toSlide'); }
  else if (r < .96 && free && !tramp.busy) { tramp.busy = a; a.laneT = .69; walkTo(a, trampX - AW / 2, 'toTramp'); }
  else { a.t = rand(1, 2); say(a, pick(SAYS)); }
}
/* Hüpfburg: reinspringen, ein paar Mal hüpfen, wieder rausspringen */
function launch(a, v) { a.y = -1; a.vy = -v; a.air = 0; a.airT = 2 * v / G; }
function castleSpot(a) {
  const c = a.c, d = Math.random();           // d = wie weit hinten in der Burg
  a.laneC = 1 + .22 * d; a.baseT = -(150 + c.s * (44 + 56 * d) - 18 - a.laneC * LANE);
  a.zf = 110 - Math.round(d * 10); a.tx = c.x + c.s * rand(50 + 52 * d, 250 - 52 * d) - AW / 2;
}
function enterCastle(a) {
  a.state = 'castle'; a.body.classList.remove('walking'); a.turn = 0; setTurn(a.svg, 0);
  a.n = 3 + Math.floor(Math.random() * 2); a.exit = false; castleSpot(a); launch(a, 900); say(a, pick(['Rein da!', 'Juhu!', 'Hüpf!']));
}
function castleLand(a) {
  const c = a.c;
  if (a.exit) { c.count--; a.c = null; a.base = 0; a.zf = 0; a.exit = false; a.cool = 7; a.laneT = rand(.2, .8); stop(a, .4); return; }
  jig(c); a.n--;
  if (a.n > 0) { castleSpot(a); launch(a, rand(760, 1000)); a.spinning = Math.random() < .3; if (Math.random() < .35) say(a, pick(['Höher!', 'Boing!', 'Wuiii!', 'Hihi!'])); }
  else { a.exit = true; a.baseT = 0; a.laneC = .92; a.zf = 0; a.tx = a.x + rand(-30, 30); launch(a, 820); say(a, pick(['Und raus!', 'Tschüss!', 'Nochmal!'])); }
}
/* Trampolin: draufspringen, jedes Mal höher, am Ende ein Salto */
function boing() { trampEl.classList.remove('boing'); void trampEl.offsetWidth; trampEl.classList.add('boing'); }
function trampLand(a) {
  boing(); a.n++;
  if (a.n <= 4) { launch(a, 680 + a.n * 135); a.spinning = a.n >= 3; if (a.n === 3) say(a, 'Wuiiii!'); if (a.n === 1) say(a, 'Boing!'); }
  else { tramp.busy = null; a.cool = 7; a.laneT = rand(.15, .6); walkTo(a, a.x + pick([-1, 1]) * rand(150, 230)); launch(a, 430); }
}
/* Schaukel: echtes Pendel, das Squishy gibt Schwung */
function mount(a) {
  const s = a.seat; a.state = 'swing'; a.t = rand(6, 10); a.body.classList.remove('walking'); a.turn = 0; setTurn(a.svg, 0);
  s.el.append(a.el); a.el.classList.add('riding'); a.el.style.transform = ''; a.el.style.zIndex = ''; a.z = -1; a.jump.style.transform = '';
  s.v += .9; say(a, 'Hui!');
}
function swings(dt) {
  for (const s of seats) {
    const a = s.rider && s.rider.state === 'swing' ? s.rider : null;
    let acc = -9 * Math.sin(s.th) - .35 * s.v;
    if (a && a.t > 1.6 && Math.abs(s.th) < .8) acc += 2.6 * Math.sign(s.v || 1);
    if (a && a.t <= 1.6) acc -= 1.8 * s.v;
    s.v += acc * dt; s.th += s.v * dt; s.el.style.transform = `rotate(${s.th.toFixed(3)}rad)`;
    if (a && (a.t <= 0 && Math.abs(s.th) < .12 || a.t < -3)) {
      scene.append(a.el); a.el.classList.remove('riding'); s.rider = null; a.seat = null;
      a.x = swingX + s.off - AW / 2; a.lane = a.laneT = .5; a.y = -30; a.vy = -480; a.cool = 6; stop(a, .6); say(a, pick(['Nochmal!', 'Juhu!'])); place(a);
    }
  }
}
/* Rutsche: Leiter hoch, kurz warten, runtersausen */
function slideStep(a, dt) {
  a.t += dt; const x0 = slide.x + 52 - AW / 2;
  if (a.ph === 0) { const k = Math.min(1, a.t / 1.3); a.base = -128 * k; if (k >= 1) { a.ph = 1; a.t = 0; a.body.classList.remove('walking'); a.x = x0; face(a, 1); say(a, 'Juhu!'); } }
  else if (a.ph === 1) { if (a.t > .45) { a.ph = 2; a.t = 0; } }
  else {
    const k = Math.min(1, a.t / .85), e = k * k; a.x = x0 + 168 * e; a.base = -128 * (1 - e);
    if (k >= 1) { a.base = 0; a.zf = 0; slide.busy = null; a.cool = 6; a.y = -1; a.vy = -380; a.laneT = a.lane; stop(a, .5); }
  }
}
function arrive(a) {
  const s = a.state;
  if (s === 'fetch') { if (a.cookie) { a.cookie.remove(); a.cookie = null; say(a, 'Mjam!'); hop(a, 620); burstAt(a.el, 6, ['💖', '💛', '🍪']); Snd.pop(); } stop(a); }
  else if (s === 'toCastle') enterCastle(a);
  else if (s === 'toSwing') { a.lane = .5; mount(a); }
  else if (s === 'toTramp') { a.lane = .69; a.state = 'tramp'; a.body.classList.remove('walking'); a.turn = 0; setTurn(a.svg, 0); a.n = 0; trampLand(a); }
  else if (s === 'toSlide') { a.lane = .75; a.state = 'slide'; a.ph = 0; a.t = 0; a.zf = 165; }
  else stop(a);
}
function update(a, dt) {
  a.cool -= dt; a.kick -= dt;
  if (a.state === 'swing') { a.t -= dt; return; }
  if (a.y < 0 || a.vy < 0) {
    a.vy += G * dt; a.y += a.vy * dt; a.air += dt;
    if (a.spinning) a.spin = Math.min(360, a.air / (a.airT || .9) * 360);
    if (a.y >= 0) {
      a.y = 0; a.vy = 0; a.spin = 0; a.spinning = false; a.body.classList.add('land'); setTimeout(() => a.body.classList.remove('land'), 280);
      if (a.state === 'castle') castleLand(a); else if (a.state === 'tramp') trampLand(a);
    }
  }
  const st = a.state;
  if (st === 'idle') { a.t -= dt; if (a.t <= 0 && a.y === 0) choose(a); }
  else if (st === 'crack') { a.t -= dt; if (a.t <= 0) { a.svg.classList.remove('cracked'); stop(a, rand(.4, 1.2)); } }
  else if (st === 'castle') { const k = Math.min(1, dt * 7); a.base += (a.baseT - a.base) * k; a.lane += (a.laneC - a.lane) * k; a.x += (a.tx - a.x) * Math.min(1, dt * 2.5); }
  else if (st === 'tramp') { /* hüpft auf der Stelle */ }
  else if (st === 'slide') slideStep(a, dt);
  else {
    const fast = st === 'fetch', dx = a.target - a.x, step = a.speed * (fast ? 2.6 : st === 'walk' ? 1 : 1.3) * dt;
    a.lane += (a.laneT - a.lane) * Math.min(1, dt * (st === 'walk' ? .7 : 2));
    if (Math.abs(dx) <= step) { a.x = a.target; arrive(a); }
    else {
      a.x += Math.sign(dx) * step;
      if (st === 'walk' && a.y === 0) {
        if (Math.random() < dt * .22) hop(a, 480);
      }
    }
  }
  // Ball kicken
  const bx = ball.x + 23, cx = a.x + AW / 2, s2 = a.state;
  if (a.kick <= 0 && ball.h < 70 && Math.abs(cx - bx) < 46 && (s2 === 'idle' || s2 === 'walk' || s2 === 'fetch')) {
    const d = bx >= cx ? 1 : -1; ball.vx = d * rand(160, 380); ball.vy = rand(480, 780); a.kick = 1.4; hop(a, 400);
  }
  place(a);
}
function updateBall(dt) {
  ball.vy -= 1500 * dt; ball.h += ball.vy * dt; ball.x += ball.vx * dt;
  if (ball.h < 0) { ball.h = 0; ball.vy = Math.abs(ball.vy) * .62; if (ball.vy < 70) ball.vy = 0; ball.vx *= .8; }
  if (ball.x < 0) { ball.x = 0; ball.vx = Math.abs(ball.vx); }
  if (ball.x > W - 46) { ball.x = W - 46; ball.vx = -Math.abs(ball.vx); }
  ballEl.style.transform = `translate3d(${ball.x.toFixed(1)}px,${(-ball.h).toFixed(1)}px,0) rotate(${(ball.x * 2.4).toFixed(0)}deg)`;
}
const isFree = a => (a.state === 'idle' || a.state === 'walk') && !a.cookie;
scene.addEventListener('click', e => {
  const r = scene.getBoundingClientRect(), x = e.clientX - r.left;
  const free = actors.filter(isFree);
  if (!free.length) return;
  const c = document.createElement('span'); c.className = 'cookie'; c.textContent = '🍪';
  c.style.left = x - 18 + 'px'; c.style.bottom = rand(30, 90) + 'px'; scene.append(c); Snd.pop();
  const a = free.reduce((m, b) => Math.abs(b.x + AW / 2 - x) < Math.abs(m.x + AW / 2 - x) ? b : m);
  a.cookie = c; walkTo(a, x - AW / 2, 'fetch'); say(a, 'Keks!!');
});
/* Sonne kitzeln: alle freuen sich */
sunEl.addEventListener('click', e => {
  e.stopPropagation(); sunEl.classList.remove('laugh'); void sunEl.offsetWidth; sunEl.classList.add('laugh');
  Snd.yay(); burstAt(sunEl, 16, ['☀️', '✨', '🌟']);
  for (const a of actors) if (isFree(a) && a.y === 0) { hop(a, rand(500, 820)); if (Math.random() < .45) say(a, pick(['Sonne!', 'Schön warm!', 'Juhu!'])); }
});
/* Ballons steigen auf und lassen sich zerplatzen */
let pops = 0;
setInterval(() => {
  if (use3d || cur || !inView || document.hidden || calm || $$('.balloon', scene).length > 4) return;
  const b = document.createElement('button'); b.className = 'balloon'; b.setAttribute('aria-label', 'Ballon platzen lassen');
  b.style.left = rand(4, 94) + '%'; b.style.setProperty('--c', pick(COLORS)); b.style.animationDuration = rand(11, 16) + 's';
  b.onclick = e => { e.stopPropagation(); Snd.pop(); burstAt(b, 14); b.remove(); pops++; if (pops % 5 === 0) toast(`Peng! Schon ${pops} Ballons geplatzt!`); };
  b.onanimationend = () => b.remove(); scene.append(b);
}, 3800);
let inView = true;
new IntersectionObserver(es => { inView = es[0].isIntersecting; }).observe(scene);
addEventListener('resize', () => { W = scene.clientWidth; layoutPark(); for (const a of actors) a.x = Math.min(a.x, W - AW); });
[...PRODUCTS].sort(() => Math.random() - .5).forEach(makeActor);

/* ================= Kaufseite ================= */
const home = $('#home'), view = $('#product');
let cur = null, homeScroll = 0, cameFromHome = false;
const stage = { angle: 0, auto: true, pin: '', drag: false, count: 0, healT: 0, resumeT: 0 };
const METERS = ['Weichheit', 'Knack-Faktor', 'Langsam zurück'];

function showProduct(p) {
  if (!view.hidden && cur === p) return;
  if (view.hidden) homeScroll = scrollY;
  cur = p; home.hidden = true; view.hidden = false; openCart(false);
  document.title = `${p.name} – MelonSquish`;
  const views = [['front', 'Von vorne'], ['side', 'Von der Seite'], ['back', 'Von hinten'], ['top', 'Von oben'], ['squeeze', 'Gequetscht']];
  if (p.crack) views.push(['crack', 'Gecrackt']);
  const rel = PRODUCTS.filter(o => o !== p).sort((a, b) => (b.cat === p.cat) - (a.cat === p.cat) || Math.random() - .5).slice(0, 3);
  view.style.setProperty('--tint', tint(p));
  view.innerHTML = `<div class="pp">
  <a class="btn pp-back" href="#/" id="ppBack">← Zurück zum Spielplatz</a>
  <div class="pp-main">
    <div class="stage-wrap">
      <div class="stage" id="stage" tabindex="0" role="button" aria-label="${p.name} drücken oder drehen">
        <div class="rays"></div><div class="glow"></div><div class="podium"></div>
        <span class="twinkle" style="left:10%;top:20%">✦</span><span class="twinkle" style="right:12%;top:30%;animation-delay:-.6s">✦</span>
        <span class="twinkle" style="left:16%;bottom:28%;animation-delay:-1.1s">✦</span><span class="twinkle" style="right:18%;bottom:34%;animation-delay:-.3s">✦</span>
        <div class="stage-sq" id="stageSq">${squishySVG(p)}</div>
        <div class="stage-hint"><span>Drück mich! Oder zieh mich zum Drehen.</span></div>
        <div class="stage-count" id="stageCount" hidden></div>
      </div>
      <div class="views" id="views">${views.map(([k, l]) => `<button class="view" data-v="${k}" aria-pressed="false"><span class="view-pic ${k === 'top' ? 'tilt' : ''} ${k === 'squeeze' ? 'squeezing' : ''} ${k === 'crack' ? 'cracked' : ''}">${squishySVG(p)}</span>${l}</button>`).join('')}
        <button class="view" data-v="auto" aria-pressed="true"><span class="view-pic" style="font-size:2rem">🔄</span>Dreh dich!</button></div>
    </div>
    <div class="info">
      <span class="badge ${p.crack ? '' : 'soft'}">${p.crack ? 'Cracking Squishy' : 'Soft Squishy'}</span>
      <h1>${p.name}</h1><p class="info-tag">${p.tag}</p>
      <div class="info-price">${euro(p.price)}</div><p class="info-tax">inkl. MwSt., zzgl. Versand</p>
      <p class="info-desc">${p.desc}</p>
      <div class="meters">${METERS.map((m, i) => `<div class="meter"><span>${m}</span><span class="dots" role="img" aria-label="${p.stats[i]} von 5">${[1, 2, 3, 4, 5].map(n => `<i class="${n <= p.stats[i] ? 'on' : ''}"></i>`).join('')}</span></div>`).join('')}</div>
      <ul class="facts"><li><small>Größe</small><b>${p.size}</b></li><li><small>Farbe</small><b>${p.look}</b></li><li><small>Für wen</small><b>Kinder ab 5 Jahren</b></li><li><small>Art</small><b>${p.crack ? 'Knack-Haut mit Rissen' : 'Extra weich, ohne Risse'}</b></li></ul>
      <div class="buy"><div class="qty"><button id="qMinus" aria-label="Weniger">−</button><output id="qOut">1</output><button id="qPlus" aria-label="Mehr">+</button></div>
      <button class="btn btn-green btn-big" id="buyBtn">In den Korb 🛒</button></div>
    </div>
  </div>
  <div class="related"><h2>Die wollen mitspielen</h2><div class="grid">${rel.map(cardHTML).join('')}</div></div></div>`;
  wireCards(view); scrollTo(0, 0);

  const st = $('#stage'), sq = $('#stageSq'), svg = $('.sq', sq);
  Object.assign(stage, { angle: 0, pitch: 0, auto: true, pin: '', drag: false, count: 0, svg, sq });
  const thumbs = { front: 0, side: 62, back: 180 };
  for (const b of $$('.view', view)) if (b.dataset.v in thumbs) setTurn($('.sq', b), thumbs[b.dataset.v]);
  const mark = v => $$('.view', view).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
  const clearPin = () => { stage.pin = ''; stage.pitch = 0; sq.classList.remove('tilt', 'squeezing', 'cracked'); };
  const press = () => {
    sq.classList.add('squeezing'); stage.count++;
    if (p.crack) { sq.classList.add('cracked'); Snd.crack(); burstAt(sq, 10, ['✦', '✧', '⭐']); } else { Snd.squish(); burstAt(sq, 6, ['💖', '💗']); }
    const c = $('#stageCount'); c.hidden = false; c.textContent = `${stage.count}× gedrückt!`;
    clearTimeout(stage.healT);
  };
  const release = () => {
    if (stage.pin !== 'squeeze') sq.classList.remove('squeezing');
    clearTimeout(stage.healT); stage.healT = setTimeout(() => { if (stage.pin !== 'crack') sq.classList.remove('cracked'); }, 2600);
  };
  $('#views').onclick = e => {
    const b = e.target.closest('.view'); if (!b) return; const v = b.dataset.v; Snd.pop(); clearPin(); mark(v);
    stage.auto = v === 'auto';
    if (v in thumbs) stage.angle = thumbs[v];
    else if (v !== 'auto') { stage.angle = 0; stage.pin = v; sq.classList.add(v === 'top' ? 'tilt' : v === 'squeeze' ? 'squeezing' : 'cracked'); if (v === 'crack') Snd.crack(); if (v === 'squeeze') Snd.squish(); }
    setTurn(svg, stage.angle);
  };
  let sx = 0, sy = 0, sa = 0, sp = 0, down = false;
  st.addEventListener('pointerdown', e => { down = true; stage.drag = false; sx = e.clientX; sy = e.clientY; sa = stage.angle; sp = stage.pitch; st.setPointerCapture(e.pointerId); press(); });
  st.addEventListener('pointermove', e => {
    if (!down) return; const dx = e.clientX - sx;
    if (!stage.drag && Math.abs(dx) > 8) { stage.drag = true; stage.auto = false; clearPin(); mark(''); }
    if (stage.drag) { stage.angle = sa + dx * .9; stage.pitch = Math.max(-12, Math.min(62, sp + (e.clientY - sy) * .4)); setTurn(svg, stage.angle); }
  });
  const up = () => { if (!down) return; down = false; release(); };
  st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  st.addEventListener('keydown', e => {
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); press(); setTimeout(release, 250); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { stage.auto = false; mark(''); stage.angle += e.key === 'ArrowLeft' ? -20 : 20; setTurn(svg, stage.angle); }
  });
  let q = 1; const qo = $('#qOut');
  $('#qMinus').onclick = () => { q = Math.max(1, q - 1); qo.textContent = q; Snd.pop(); };
  $('#qPlus').onclick = () => { q = Math.min(10, q + 1); qo.textContent = q; Snd.pop(); };
  $('#buyBtn').onclick = e => addToCart(p.id, q, e.currentTarget);
  $('#ppBack').onclick = e => { if (cameFromHome) { e.preventDefault(); history.back(); } };
}
function showHome() {
  if (view.hidden) return false;
  view.hidden = true; view.innerHTML = ''; home.hidden = false; cur = null; document.title = 'MelonSquish – Der Squishy-Spielplatz';
  W = scene.clientWidth; return true;
}
function route() {
  const h = location.hash, m = h.match(/^#\/squishy\/([\w-]+)$/);
  if (m && BY[m[1]]) { cameFromHome = routed; showProduct(BY[m[1]]); routed = true; return; }
  const was = showHome(); routed = true;
  const el = h.length > 1 && !h.startsWith('#/') && document.getElementById(h.slice(1));
  if (document.body.classList.contains('gm')) { panel(el && PANELS[el.id] ? el.id : null, true); scrollTo(0, 0); return; }
  if (el) el.scrollIntoView(); else if (was) scrollTo(0, homeScroll);
}
/* Im Spiel sind Shop, Spielhalle und Co. Fenster, die über der Welt aufgehen */
const PANELS = { shop: ['🛍️', 'Shop'], crack: ['💥', 'So crackt\'s'], spiel: ['🎮', 'Spielhalle'], box: ['🎁', 'Box'], eltern: ['👪', 'Eltern'], info: ['ℹ️', 'Info'] };
let openP = null;
function panel(id, fromRoute) {
  if (id && !document.body.classList.contains('gm')) { location.hash = '#' + id; return; }
  for (const k in PANELS) { const e = document.getElementById(k); if (e) e.classList.toggle('open', k === id); }
  for (const b of $$('.gmenu button')) b.setAttribute('aria-pressed', b.dataset.p === id);
  const pv = $('#pveil'); if (pv) pv.hidden = !id;
  if (id && id !== openP) { Snd.pop(); const e = document.getElementById(id); e.scrollTop = 0; }
  openP = id || null;
  if (!fromRoute && !cur) history.replaceState(null, '', id ? '#' + id : '#/');
}
function gameMode() {
  document.body.classList.add('gm');
  $('.foot').id = 'info';
  const pv = document.createElement('div'); pv.id = 'pveil'; pv.className = 'pveil'; pv.hidden = true; pv.onclick = () => panel(null); document.body.append(pv);
  for (const k in PANELS) { const e = document.getElementById(k), x = document.createElement('button'); x.className = 'pclose'; x.setAttribute('aria-label', 'Fenster schließen'); x.textContent = '✕'; x.onclick = () => panel(null); e.prepend(x); }
  const m = document.createElement('nav'); m.className = 'gmenu'; m.setAttribute('aria-label', 'Spiel-Menü');
  m.innerHTML = Object.entries(PANELS).map(([k, [i, l]]) => `<button data-p="${k}" aria-pressed="false"><span>${i}</span>${l}</button>`).join('');
  m.onclick = e => { const b = e.target.closest('button'); if (b) panel(openP === b.dataset.p ? null : b.dataset.p); };
  document.body.append(m);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && openP) panel(null); });
  route();
}
let routed = false;
addEventListener('hashchange', route);

/* ================= Crack-Spiel ================= */
const game = { run: false, score: 0, t: 0, iv: 0, p: BY.melo, best: store.get('ms_best', 0) };
const gSq = $('#gameSq');
function gamePaint() { $('#gameTime').textContent = Math.ceil(game.t); $('#gameScore').textContent = game.score; $('#gameBest').textContent = game.best; }
function gameSet(p) { game.p = p; gSq.innerHTML = squishySVG(p); gSq.style.background = tint(p); }
gameSet(BY.melo); game.t = 10; gamePaint();
$('#gameStart').onclick = () => {
  if (game.run) return;
  gameSet(pick(PRODUCTS.filter(p => p.crack))); game.run = true; game.score = 0; game.t = 10; gamePaint(); Snd.yay();
  $('#gameMsg').textContent = `Los! Drück ${game.p.name}, so schnell du kannst!`; $('#gameStart').disabled = true; $('#gameStart').style.opacity = .5;
  const end = performance.now() + 10000;
  game.iv = setInterval(() => {
    game.t = Math.max(0, (end - performance.now()) / 1000); gamePaint();
    if (game.t <= 0) {
      clearInterval(game.iv); game.run = false; $('#gameStart').disabled = false; $('#gameStart').style.opacity = 1; $('#gameStart').textContent = 'Nochmal!';
      const s = game.score, rank = s >= 60 ? 'Du bist ein echter Crack-Meister!' : s >= 35 ? 'Wow, ein Knack-Profi!' : s >= 15 ? 'Super gequetscht!' : 'Guter Anfang. Gleich nochmal!';
      const rec = s > game.best; if (rec) { game.best = s; store.set('ms_best', s); }
      $('#gameMsg').textContent = `${s} Knacks! ${rank}${rec ? ' Neuer Rekord!' : ''}`; gamePaint(); Snd.yay(); burstAt(gSq, rec ? 50 : 26);
      setTimeout(() => $('.sq', gSq).classList.remove('cracked'), 1500);
    }
  }, 100);
};
gSq.addEventListener('pointerdown', e => {
  e.preventDefault();
  const svg = $('.sq', gSq); svg.classList.add('squeezing'); setTimeout(() => svg.classList.remove('squeezing'), 110);
  if (!game.run) { Snd.squish(); return; }
  game.score++; svg.classList.add('cracked'); Snd.crack(); gamePaint();
  if (game.score % 5 === 0) burst(e.clientX, e.clientY, 6, ['✦', '⭐', 'KNACK!']);
});
gSq.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); gSq.dispatchEvent(new PointerEvent('pointerdown', { clientX: 0, clientY: 0 })); } });

/* ================= Überraschungs-Box ================= */
const gift = $('#gift'); let giftBusy = false;
function shakeGift() {
  if (giftBusy) return; giftBusy = true; const out = $('#boxOut');
  out.hidden = true; gift.classList.remove('open'); gift.classList.add('shake'); Snd.tone(200, 260, .9, 'square', .05);
  setTimeout(() => {
    gift.classList.remove('shake'); gift.classList.add('open'); const p = pick(PRODUCTS);
    out.innerHTML = `${squishySVG(p)}<h3>Es ist ${p.name}!</h3><a class="btn btn-green" href="#/squishy/${p.id}">Anschauen</a>`;
    out.hidden = false; Snd.yay(); burstAt(gift, 34); giftBusy = false; $('#giftBtn').textContent = 'Nochmal schütteln!';
  }, 1000);
}
gift.onclick = $('#giftBtn').onclick = shakeGift;

/* ================= Spielhalle: Reiter ================= */
$('#tabs').onclick = e => {
  const b = e.target.closest('.tab'); if (!b) return; Snd.pop();
  $$('.tab').forEach(t => t.setAttribute('aria-selected', t === b));
  $$('.gpanel').forEach(p => p.hidden = p.id !== 'g-' + b.dataset.g);
};
const shuffle = () => Math.random() - .5;

/* ================= Memory ================= */
const memo = { open: [], moves: 0, found: 0, lock: false, best: store.get('ms_memo', 0) };
function memoMsg(t) { $('#memoMsg').textContent = t + (memo.best ? ` Rekord: ${memo.best} Züge.` : ''); }
function memoNew() {
  const ps = [...PRODUCTS].sort(shuffle).slice(0, 6), deck = [...ps, ...ps].sort(shuffle);
  $('#memo').innerHTML = deck.map(p => `<button class="mcard" data-id="${p.id}" aria-label="Karte umdrehen"><span class="mc-in"><span class="mc-back">?</span><span class="mc-face" style="background:${tint(p)}">${squishySVG(p)}</span></span></button>`).join('');
  Object.assign(memo, { open: [], moves: 0, found: 0, lock: false }); memoMsg('Finde immer zwei gleiche Squishys!');
}
$('#memoNew').onclick = () => { Snd.pop(); memoNew(); };
$('#memo').onclick = e => {
  const c = e.target.closest('.mcard'); if (!c || memo.lock || c.classList.contains('up')) return;
  c.classList.add('up'); Snd.pop(); memo.open.push(c);
  if (memo.open.length < 2) return;
  const [a, b] = memo.open; memo.open = []; memo.moves++;
  if (a.dataset.id === b.dataset.id) {
    memo.found++; for (const x of [a, b]) { x.classList.add('done'); $('.sq', x).classList.add('cracked'); }
    Snd.crack(); burstAt(b, 10);
    if (memo.found === 6) {
      const rec = !memo.best || memo.moves < memo.best; if (rec) { memo.best = memo.moves; store.set('ms_memo', memo.best); }
      memoMsg(`Geschafft in ${memo.moves} Zügen!${rec ? ' Neuer Rekord!' : ''}`); Snd.yay(); burstAt($('#memo'), 50);
    } else memoMsg(`Super! ${BY[a.dataset.id].name} gefunden. ${memo.moves} Züge.`);
  } else {
    memo.lock = true; memoMsg(`${memo.moves} Züge. Weiter suchen!`);
    setTimeout(() => { a.classList.remove('up'); b.classList.remove('up'); memo.lock = false; }, 850);
  }
};
memoNew();

/* ================= Fang mich! ================= */
const fang = { run: false, score: 0, end: 0, start: 0, tm: 0, iv: 0, best: store.get('ms_fang', 0) };
$('#holes').innerHTML = Array.from({ length: 9 }, () => '<button class="hole" aria-label="Loch"><span class="hole-pop"></span></button>').join('');
const holes = $$('.hole');
function fangPaint() { $('#fangTime').textContent = fang.run ? Math.ceil((fang.end - performance.now()) / 1000) : 20; $('#fangScore').textContent = fang.score; $('#fangBest').textContent = fang.best; }
function fangSpawn() {
  if (!fang.run) return;
  const el = pick(holes.filter(h => !h.classList.contains('up'))), sec = (performance.now() - fang.start) / 1000;
  if (el) {
    const bad = Math.random() < .18;
    $('.hole-pop', el).innerHTML = bad ? '<span class="bad">🌵</span>' : squishySVG(pick(PRODUCTS));
    el.dataset.k = bad ? 'bad' : 'ok'; el.classList.add('up');
    setTimeout(() => { el.classList.remove('up'); el.dataset.k = ''; }, Math.max(520, 1150 - sec * 28));
  }
  fang.tm = setTimeout(fangSpawn, Math.max(260, rand(420, 780) - sec * 14));
}
$('#fangStart').onclick = () => {
  if (fang.run) return; fang.run = true; fang.score = 0; fang.start = performance.now(); fang.end = fang.start + 20000; Snd.yay();
  $('#fangMsg').textContent = 'Tippe die Squishys an! Aber Finger weg vom Kaktus!'; $('#fangStart').style.opacity = .5;
  fangSpawn();
  fang.iv = setInterval(() => {
    if (performance.now() >= fang.end) {
      fang.run = false; clearInterval(fang.iv); clearTimeout(fang.tm); $('#fangStart').style.opacity = 1; $('#fangStart').textContent = 'Nochmal!';
      const rec = fang.score > fang.best; if (rec) { fang.best = fang.score; store.set('ms_fang', fang.best); }
      $('#fangMsg').textContent = `${fang.score} Squishys gefangen!${rec ? ' Neuer Rekord!' : ''}`; Snd.yay(); burstAt($('#holes'), rec ? 50 : 24);
    }
    fangPaint();
  }, 200);
};
$('#holes').addEventListener('pointerdown', e => {
  const h = e.target.closest('.hole'); if (!h || !fang.run || !h.dataset.k) return;
  if (h.dataset.k === 'ok') { fang.score++; const s = $('.sq', h); s.classList.add('squeezing', 'cracked'); Snd.crack(); burst(e.clientX, e.clientY, 6, ['✦', '⭐', '💖']); }
  else { fang.score = Math.max(0, fang.score - 2); Snd.tone(220, 80, .3, 'sawtooth', .12); toast('Autsch, ein Kaktus! 2 Punkte weg.'); }
  h.dataset.k = ''; setTimeout(() => h.classList.remove('up'), 140); fangPaint();
});
fangPaint();

/* ================= Hüpf-Lauf ================= */
const run = { on: false, y: 0, vy: 0, obs: [], score: 0, speed: 300, next: 0, best: store.get('ms_run', 0) };
const runEl = $('#run'), runP = $('#runP');
runP.innerHTML = squishySVG(BY.melo);
function runPaint(t) { $('#runMsg').textContent = t || `Punkte: ${run.score}   Rekord: ${run.best}`; }
function runStart() {
  for (const o of run.obs) o.el.remove();
  runP.innerHTML = squishySVG(pick(PRODUCTS)); setTurn($('.sq', runP), 30); $('.sq', runP).parentNode.classList.add('walking');
  Object.assign(run, { on: true, y: 0, vy: 0, obs: [], score: 0, speed: 300, next: .9 }); runPaint(); Snd.yay();
}
function runJump() { if (!run.on) return runStart(); if (run.y === 0) { run.vy = 900; Snd.tone(320, 640, .12, 'triangle', .15); } }
function runTick(dt) {
  run.vy -= 2600 * dt; run.y = Math.max(0, run.y + run.vy * dt); if (run.y === 0) run.vy = 0;
  const st = run.y > 0 ? Math.min(1.18, 1 + Math.abs(run.vy) / 6000) : 1;
  runP.style.transform = `translateY(${-run.y.toFixed(1)}px) scale(${(1 / st).toFixed(3)},${st.toFixed(3)})`;
  run.speed += dt * 9; run.next -= dt;
  if (run.next <= 0) {
    const big = Math.random() < .4, el = document.createElement('span'); el.className = 'run-o'; el.textContent = big ? '🌵' : pick(['🍄', '🪨', '🌱']);
    el.style.fontSize = (big ? 60 : 42) + 'px'; runEl.append(el);
    run.obs.push({ el, x: runEl.clientWidth + 20, w: big ? 44 : 36, h: big ? 58 : 40 }); run.next = rand(.85, 1.7) * 330 / run.speed + .35;
  }
  for (const o of run.obs) {
    o.x -= run.speed * dt; o.el.style.transform = `translateX(${o.x.toFixed(1)}px)`;
    if (o.x < 122 && o.x + o.w > 76 && run.y < o.h - 12) {
      run.on = false; const s = $('.sq', runP); s.classList.add('squeezing', 'cracked'); s.parentNode.classList.remove('walking'); Snd.crack(); Snd.tone(300, 90, .4, 'sawtooth', .1);
      const rec = run.score > run.best; if (rec) { run.best = run.score; store.set('ms_run', run.best); burstAt(runEl, 40); }
      runPaint(`Aua! ${run.score} Punkte.${rec ? ' Neuer Rekord!' : ''} Tippe für nochmal.`); return;
    }
  }
  while (run.obs.length && run.obs[0].x < -70) { run.obs.shift().el.remove(); run.score++; runPaint(); if (run.score % 10 === 0) Snd.yay(); }
}
runEl.addEventListener('pointerdown', e => { e.preventDefault(); runJump(); });
runEl.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'Enter') { e.preventDefault(); runJump(); } });
runPaint('Tippe hier oder drück die Leertaste zum Hüpfen!');

/* ================= Los geht's ================= */
/* Schnittstelle für den 3D-Spielplatz (play3d.js) */
let use3d = false;
window.MS = { squishySVG, addToCart, panel, gameMode, get panelOpen() { return !!openP; }, PRODUCTS, Snd, rand, pick, burst, toast, COLORS, isOpen: () => !!cur, stop2d() { use3d = true; },
  stage: () => cur ? { p: cur, el: document.getElementById('stage'), sq: stage.sq, st: stage } : null };

paintGrid(); paintCart(); route();
let last = performance.now();
function loop(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (!document.hidden) {
    if (cur) { if (stage.auto && !stage.drag) { stage.angle = (stage.angle + 50 * dt) % 360; setTurn(stage.svg, stage.angle); } }
    else if (inView && !calm && !use3d) { for (const a of actors) update(a, dt); swings(dt); updateBall(dt); }
    if (run.on) runTick(dt);
  }
  requestAnimationFrame(loop);
}
if (calm) { for (const a of actors) place(a); updateBall(0); }
requestAnimationFrame(loop);
})();
