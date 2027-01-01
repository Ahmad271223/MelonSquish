/* MelonSquish – die Squishy-Welt in echtem 3D (three.js): ein Spiel zum Herumlaufen.
   Lädt die 3D-Bibliothek aus dem Netz. Klappt das nicht, bleibt der gezeichnete Spielplatz aus app.js. */
(async () => {
'use strict';
const MS = window.MS, world = document.getElementById('world');
if (!MS || !world || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
let THREE;
try {
  const t = document.createElement('canvas');
  if (!(t.getContext('webgl2') || t.getContext('webgl'))) throw new Error('kein WebGL');
  THREE = await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js');
} catch (e) { console.info('3D nicht verfügbar, der gezeichnete Spielplatz bleibt.', e); return; }

const { PRODUCTS, Snd, rand, pick, burst, toast, COLORS } = MS;
const INK = '#2b1b52', G = 22, TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ================= Grundgerüst ================= */
const canvas = document.createElement('canvas'); canvas.className = 'gl keep';
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(46, 2, .1, 900);

const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const tex = (c, rx, ry) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rx) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); } return t; };
const soft = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .7, ...o });
const glossy = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: .36, clearcoat: .55, clearcoatRoughness: .35, ...o });
function add(geo, material, x = 0, y = 0, z = 0, parent = scene, shadow = true) {
  const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = shadow; parent.add(m); return m;
}

/* Himmel als echte Kuppel; sie spiegelt sich auch in glänzenden Sachen */
{ const c = cv(8, 512), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#1d7fe8'); gr.addColorStop(.3, '#4aa9f5'); gr.addColorStop(.46, '#a9dcfb'); gr.addColorStop(.5, '#e9f6ff'); gr.addColorStop(.53, '#bfe3b4'); gr.addColorStop(1, '#6fbf73');
  g.fillStyle = gr; g.fillRect(0, 0, 8, 512);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), new THREE.MeshBasicMaterial({ map: tex(c), side: THREE.BackSide, fog: false, toneMapped: false }));
  scene.add(dome);
  const es = new THREE.Scene(), dim = dome.clone(); dim.material = dome.material.clone(); dim.material.color.set('#6f6f6f'); es.add(dim); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0, 1, 1000).texture; pm.dispose(); }
scene.fog = new THREE.Fog('#dff0fb', 60, 260);

/* Licht: Himmelslicht + Sonne mit echten Schatten, die Sonne wandert mit dir mit */
scene.add(new THREE.HemisphereLight('#ffffff', '#7fd68a', .75));
const sunLight = new THREE.DirectionalLight('#fff0c2', 3.1);
sunLight.position.set(14, 22, 9); sunLight.castShadow = true;
Object.assign(sunLight.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 80 });
sunLight.shadow.camera.updateProjectionMatrix(); sunLight.shadow.mapSize.set(4096, 4096); sunLight.shadow.bias = -.0006; sunLight.shadow.normalBias = .04; sunLight.shadow.radius = 3;
scene.add(sunLight, sunLight.target);

/* ================= Die Welt: Boden, Hügel, Gras, Wege, Bäume ================= */
const WORLD_R = 47, platforms = [], solids = [];
let ENV = { id: 'hub', g: 1, sp: 1, cx: 0, cz: 0, R: WORLD_R };
const ZONES = [
  { id: 'play', name: 'Spielplatz', x: 0, z: -1, r: 13, icon: '🛝', found: true },
  { id: 'beach', name: 'Sonnenstrand', x: 31, z: 3, r: 12, icon: '🏖️' },
  { id: 'candy', name: 'Zuckerland', x: -31, z: 2, r: 12, icon: '🍭' },
  { id: 'berg', name: 'Kletterberg', x: 0, z: -33, r: 11, icon: '⛰️' },
  { id: 'rummel', name: 'Rummelplatz', x: -17, z: 27, r: 11, icon: '🎠' },
  { id: 'laden', name: 'Squishy-Laden', x: 18, z: 25, r: 8, icon: '🏪' },
  { id: 'park', name: 'Trampolin-Park', x: 25, z: -24, r: 9, icon: '🤸' },
  { id: 'tor', name: 'Portal-Platz', x: -28, z: -23, r: 8, icon: '🌀' }
];
const Z = Object.fromEntries(ZONES.map(z => [z.id, z]));
/* Wo die Squishys zu Hause sind und herumlaufen */
const HOMES = [
  { play: true, x0: -11, x1: 11, z0: 1.2, z1: 6.2 }, { x0: 21, x1: 26, z0: -4, z1: 10 }, { x0: -37, x1: -25, z0: 6, z1: 11 },
  { x0: -6, x1: 6, z0: -24, z1: -21 }, { x0: -25, x1: -10, z0: 17, z1: 20 }, { x0: 10, x1: 17, z0: 16, z1: 20 }
];
function noiseTex(base, spots, n, rx, big = 12) {
  const c = cv(256, 256), g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < n; i++) { g.fillStyle = pick(spots); g.globalAlpha = rand(.12, .45); g.beginPath(); g.arc(rand(0, 256), rand(0, 256), rand(1.5, big), 0, TAU); g.fill(); }
  return tex(c, rx, rx);
}
const hillH = (x, z) => { const d = Math.hypot(x, z); if (d < 480) return 0; const t = Math.min(1, (d - 480) / 80); return t * t * (3 - 2 * t) * (10 + 5 * Math.sin(x * .07) * Math.cos(z * .06) + 3 * Math.sin(x * .19 + z * .13)); };
const ground = (() => {
  const g = new THREE.PlaneGeometry(1300, 1300, 170, 170); g.rotateX(-Math.PI / 2); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, hillH(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const m = add(g, soft('#ffffff', { map: noiseTex('#4fb85a', ['#45a650', '#5cc465', '#3f9d4b', '#62c96a'], 2600, 44, 5), roughness: 1 }), 0, 0, 0, scene, false);
  m.receiveShadow = true; m.userData.kind = 'ground'; return m;
})();
const sandTex = noiseTex('#f1d9a0', ['#e6c988', '#f8e7bd', '#dcbc78'], 700, 6);
const flat = (geo, m, x, z, y = .03) => { const o = add(geo, m, x, y, z, scene, false); o.rotation.x = -Math.PI / 2; o.receiveShadow = true; o.userData.kind = 'ground'; return o; };
const paths = [];
for (const z of ZONES) {
  if (z.id === 'play') continue;
  const d = Math.hypot(z.x, z.z), len = d - z.r * .55 - 9, a = Math.atan2(z.x, z.z), mx = Math.sin(a) * (9 + len / 2), mz = Math.cos(a) * (9 + len / 2);
  const s = flat(new THREE.PlaneGeometry(2.8, len), soft('#ffffff', { map: sandTex, roughness: 1 }), mx, mz, .025); s.rotation.z = a;
  paths.push({ ax: Math.sin(a) * 9, az: Math.cos(a) * 9, bx: Math.sin(a) * (9 + len), bz: Math.cos(a) * (9 + len) });
}
const nearPath = (x, z) => paths.some(p => { const vx = p.bx - p.ax, vz = p.bz - p.az, t = clamp(((x - p.ax) * vx + (z - p.az) * vz) / (vx * vx + vz * vz), 0, 1); return Math.hypot(x - p.ax - vx * t, z - p.az - vz * t) < 1.7; });
const noGrass = (x, z) => nearPath(x, z) || Math.hypot(x - Z.beach.x, z - Z.beach.z) < 12.6 || Math.hypot(x - Z.candy.x, z - Z.candy.z) < 11.6 || Math.hypot(x - Z.rummel.x, z - Z.rummel.z) < 10.1 || Math.hypot(x - Z.laden.x, z - Z.laden.z) < 5.5;
{ // Tausende echte Grashalme
  const blade = new THREE.ConeGeometry(.035, .3, 3); blade.translate(0, .15, 0);
  const N = 18000, im = new THREE.InstancedMesh(blade, soft('#ffffff', { roughness: 1 }), N), d = new THREE.Object3D(), col = new THREE.Color(); let n = 0, tries = 0;
  while (n < N && tries++ < N * 4) {
    const a = rand(0, TAU), r = Math.sqrt(Math.random()) * 60, x = Math.cos(a) * r, z = Math.sin(a) * r; if (noGrass(x, z)) continue;
    d.position.set(x, hillH(x, z), z); d.rotation.set(rand(-.3, .3), rand(0, TAU), rand(-.3, .3)); d.scale.set(1, rand(.55, 1.5), 1); d.updateMatrix();
    im.setMatrixAt(n, d.matrix); im.setColorAt(n, col.setHSL(rand(.3, .37), rand(.5, .7), rand(.3, .46))); n++;
  }
  im.count = n; im.receiveShadow = true; scene.add(im);
}
function makeTree(x, z, s) {
  const t = new THREE.Group(); t.position.set(x, hillH(x, z), z); t.scale.setScalar(s); t.rotation.y = rand(0, TAU); scene.add(t);
  add(new THREE.CylinderGeometry(.2, .34, 2.4, 9), soft('#7d5229', { roughness: 1 }), 0, 1.2, 0, t);
  for (const [lx, ly, lz, r, c] of [[0, 3.2, 0, 1.4, '#3f9d4b'], [.9, 2.7, .3, 1.05, '#4fb257'], [-.85, 2.8, -.25, 1, '#47a852'], [.1, 4.1, .1, .95, '#62c466'], [-.2, 3, .9, .9, '#4fb257']])
    add(new THREE.IcosahedronGeometry(r, 2), soft(c, { roughness: 1, flatShading: true }), lx, ly, lz, t);
  solids.push({ x, z, r: .35 * s });
}
for (let i = 0; i < 34; i++) { const a = i / 34 * TAU + rand(-.05, .05), r = rand(50, 58); makeTree(Math.cos(a) * r, Math.sin(a) * r, rand(1.2, 2)); }
for (let i = 0, n = 0; i < 300 && n < 22; i++) {
  const a = rand(0, TAU), r = rand(15, 45), x = Math.cos(a) * r, z = Math.sin(a) * r;
  if (nearPath(x, z) || ZONES.some(q => Math.hypot(x - q.x, z - q.z) < q.r + 2.5)) continue; makeTree(x, z, rand(.9, 1.4)); n++;
}
{ const stem = soft('#3aad52'), mid = soft('#ffd23f');
  for (let i = 0; i < 150; i++) {
    const x = rand(-46, 46), z = rand(-46, 46); if (noGrass(x, z)) continue;
    const f = new THREE.Group(); f.position.set(x, 0, z); scene.add(f);
    add(new THREE.CylinderGeometry(.015, .015, .26, 5), stem, 0, .13, 0, f, false);
    const pm = soft(pick(['#ffffff', '#ff8fc4', '#ffe98a', '#c9a6ff', '#ff6b6b']));
    for (let k = 0; k < 5; k++) add(new THREE.SphereGeometry(.06, 8, 6), pm, Math.cos(k * 1.257) * .075, .28, Math.sin(k * 1.257) * .075, f, false);
    add(new THREE.SphereGeometry(.05, 8, 6), mid, 0, .29, 0, f, false);
  } }


/* Regenbogen, Wolken, Sonne */
['#ff6b8b', '#ffa24c', '#ffe15a', '#63dd7c', '#5fb8ff', '#b08cff'].forEach((col, i) => {
  const r = add(new THREE.TorusGeometry(62 - i * 2.2, 1.15, 8, 80, Math.PI), new THREE.MeshBasicMaterial({ color: col, fog: false, transparent: true, opacity: .85 }), -50, -4, -150, scene, false);
});
const clouds = [];
for (let i = 0; i < 16; i++) {
  const c = new THREE.Group(); c.position.set(rand(-95, 95), rand(24, 38), rand(-110, 60)); c.scale.setScalar(rand(1.6, 3.4)); scene.add(c);
  const m = soft('#ffffff', { roughness: 1, emissive: '#bcdcf5', emissiveIntensity: .35 });
  for (const [x, y, r] of [[0, 0, 1.3], [1.4, -.2, 1], [-1.4, -.15, 1.05], [.6, .6, .95], [-.6, .5, .85], [2.4, -.4, .7], [-2.4, -.4, .7]]) add(new THREE.SphereGeometry(r, 14, 10), m, x, y, rand(-.5, .5), c, false);
  clouds.push({ g: c, v: rand(.25, .7) });
}
const sun = (() => {
  const c = cv(256, 256), g = c.getContext('2d');
  let gr = g.createRadialGradient(128, 128, 50, 128, 128, 128); gr.addColorStop(0, 'rgba(255,236,130,.95)'); gr.addColorStop(1, 'rgba(255,236,130,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  gr = g.createRadialGradient(108, 104, 6, 128, 128, 66); gr.addColorStop(0, '#fffbd0'); gr.addColorStop(.6, '#ffd23f'); gr.addColorStop(1, '#ffa51a');
  g.fillStyle = gr; g.beginPath(); g.arc(128, 128, 64, 0, TAU); g.fill(); g.lineWidth = 5; g.strokeStyle = INK; g.stroke();
  g.fillStyle = INK; for (const x of [106, 150]) { g.beginPath(); g.arc(x, 120, 8, 0, TAU); g.fill(); }
  g.fillStyle = '#fff'; for (const x of [109, 153]) { g.beginPath(); g.arc(x, 117, 3, 0, TAU); g.fill(); }
  g.fillStyle = 'rgba(255,120,80,.6)'; for (const x of [92, 164]) { g.beginPath(); g.ellipse(x, 140, 11, 7, 0, 0, TAU); g.fill(); }
  g.lineCap = 'round'; g.lineWidth = 6; g.beginPath(); g.arc(128, 132, 22, .25 * Math.PI, .75 * Math.PI); g.stroke();
  const r = cv(512, 512), h = r.getContext('2d'); h.translate(256, 256);
  for (let i = 0; i < 16; i++) { h.rotate(TAU / 16); const lg = h.createLinearGradient(0, 70, 0, 250); lg.addColorStop(0, 'rgba(255,232,110,.9)'); lg.addColorStop(1, 'rgba(255,232,110,0)');
    h.fillStyle = lg; h.beginPath(); h.moveTo(-16, 70); h.lineTo(16, 70); h.lineTo(i % 2 ? 26 : 12, 250); h.lineTo(i % 2 ? -26 : -12, 250); h.fill(); }
  const grp = new THREE.Group(); grp.position.set(62, 52, -150); scene.add(grp);
  const rays = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(r), fog: false, depthWrite: false, transparent: true })); rays.scale.setScalar(60); grp.add(rays);
  const disc = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(c), fog: false, depthWrite: false, transparent: true })); disc.scale.setScalar(27); disc.userData.kind = 'sun'; grp.add(disc);
  return { grp, rays, disc, pop: 0 };
})();

/* ================= Squishys als 3D-Körper ================= */
const SH = {
  round: { sx: .66, sy: .58, sz: .62, tf: () => 1 },
  egg: { sx: .6, sy: .72, sz: .58, tf: t => 1 - .3 * Math.pow(t, 1.6) },
  berry: { sx: .68, sy: .68, sz: .62, tf: t => 1 - .45 * Math.pow(1 - t, 1.7) },
  cloud: { sx: .54, sy: .5, sz: .54, tf: () => 1 },
  star: { flat: .3, sy: .72 }
};
function bodyGeo(s) {
  const g = new THREE.SphereGeometry(1, 44, 30), p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = s.tf((y + 1) / 2);
    p.setXYZ(i, x * s.sx * f, y * s.sy, z * s.sz * f);
    const l = Math.hypot(x / s.sx, y / s.sy, z / s.sz) || 1; n.setXYZ(i, x / s.sx / l, y / s.sy / l, z / s.sz / l);
  }
  return g;
}
function starGeo() {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .4 : .7; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: .28, bevelEnabled: true, bevelThickness: .16, bevelSize: .15, bevelSegments: 8, curveSegments: 4 });
  g.center(); const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 1.8 + .5, p.getY(i) / 1.8 + .5);
  return g;
}
/* Legt ein Teil (Auge, Wange, Mund) passend auf die Vorderseite des Körpers */
const Z1 = new THREE.Vector3(0, 0, 1);
function stick(o, s, x, y, lift = 0) {
  if (s.flat) { o.position.set(x, y, s.flat + lift); return; }
  const f = s.tf((y / s.sy + 1) / 2), q = 1 - (x / (s.sx * f)) ** 2 - (y / s.sy) ** 2, z = s.sz * f * Math.sqrt(Math.max(.02, q));
  const n = new THREE.Vector3(x / (s.sx * f) ** 2, y / s.sy ** 2, z / (s.sz * f) ** 2).normalize();
  o.position.set(x, y, z).addScaledVector(n, lift); o.quaternion.setFromUnitVectors(Z1, n);
}
function bodyTex(p) {
  if (!p.pattern) return null;
  const c = cv(512, 256), g = c.getContext('2d'); g.fillStyle = p.color; g.fillRect(0, 0, 512, 256); g.fillStyle = g.strokeStyle = p.pcolor;
  if (p.pattern === 'stripes') { g.lineWidth = 17; for (let k = 0; k < 10; k++) { const x = k * 51.2 + 12; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 14, 80, x - 14, 170, x, 256); g.stroke(); } }
  if (p.pattern === 'seeds') for (let y = 46, r = 0; y < 230; y += 38, r++) for (let x = (r % 2) * 22 + 10; x < 512; x += 44) { g.beginPath(); g.ellipse(x, y, 3.5, 7, 0, 0, TAU); g.fill(); }
  if (p.pattern === 'spots') for (let i = 0; i < 30; i++) { g.beginPath(); g.arc(rand(0, 512), rand(20, 236), rand(8, 20), 0, TAU); g.fill(); }
  if (p.pattern === 'stars') for (let i = 0; i < 80; i++) { g.beginPath(); g.arc(rand(0, 512), rand(10, 246), rand(1.2, 4), 0, TAU); g.fill(); }
  if (p.pattern === 'belly') { g.beginPath(); g.ellipse(128, 150, 62, 86, 0, 0, TAU); g.fill(); }
  if (p.pattern === 'muzzle') { g.beginPath(); g.ellipse(128, 152, 36, 30, 0, 0, TAU); g.fill(); }
  return tex(c);
}
function crackTex(p) {
  const c = cv(512, 256), g = c.getContext('2d'), lines = [];
  const grow = (x, y, a, len, depth) => {
    const pts = [[x, y]];
    for (let i = 0; i < len; i++) {
      a += rand(-.8, .8); x += Math.cos(a) * rand(14, 26); y = clamp(y + Math.sin(a) * rand(10, 20), 16, 240); pts.push([x, y]);
      if (depth < 2 && Math.random() < .34) grow(x, y, a + pick([-1, 1]) * rand(.7, 1.4), 3 + Math.floor(rand(0, 4)), depth + 1);
    }
    lines.push(pts);
  };
  for (let i = 0; i < 11; i++) grow(rand(0, 512), rand(40, 216), rand(0, TAU), 6 + Math.floor(rand(0, 5)), 0);
  let style = p.crackColor;
  if (style === 'rainbow') { style = g.createLinearGradient(0, 0, 512, 256); ['#ff5fa8', '#ffd23f', '#63dd7c', '#5fb8ff', '#c58cff', '#ff5fa8', '#ffd23f', '#63dd7c', '#5fb8ff'].forEach((col, i, a) => style.addColorStop(i / (a.length - 1), col)); }
  g.lineCap = g.lineJoin = 'round';
  for (const [w, st] of [[7, style], [1.8, 'rgba(255,255,255,.85)']]) {
    g.lineWidth = w; g.strokeStyle = st;
    for (const pts of lines) for (const off of [-512, 0, 512]) { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x + off, y)); g.stroke(); }
  }
  return tex(c);
}
function makeSquishy(p) {
  const s = SH[p.shape], cy = p.shape === 'star' ? .78 : s.sy;
  const root = new THREE.Group(), jump = new THREE.Group(), squash = new THREE.Group();
  jump.position.y = cy; squash.position.y = -cy; root.add(jump); jump.add(squash);
  const body = new THREE.Group(); body.position.y = cy; squash.add(body);
  const map = bodyTex(p), bm = glossy(map ? '#ffffff' : p.color, { map });
  const shellMat = p.crack ? new THREE.MeshBasicMaterial({ map: crackTex(p), transparent: true, opacity: 0, depthWrite: false }) : null;
  const shells = [];
  const part = (geo, x = 0, y = 0, z = 0) => {
    add(geo, bm, x, y, z, body);
    if (shellMat) { const sh = add(geo, shellMat, x, y, z, body, false); sh.scale.setScalar(1.012); sh.visible = false; shells.push(sh); }
  };
  if (p.shape === 'cloud') {
    part(bodyGeo(s));
    for (const [x, y, z, r] of [[-.5, -.08, 0, .36], [.5, -.08, 0, .38], [-.25, .32, -.03, .34], [.27, .28, -.02, .31], [0, -.05, -.3, .42]]) part(new THREE.SphereGeometry(r, 24, 18), x, y, z);
  } else part(p.shape === 'star' ? starGeo() : bodyGeo(s));

  // Gesicht
  const fc = p.face || INK, k = (s.sx || .66) / .66, faceM = glossy(fc, { roughness: .2 });
  const eyes = [];
  for (const sx of [-1, 1]) {
    const e = new THREE.Group(); stick(e, s, sx * .2 * k, .05, -.01); body.add(e); eyes.push(e);
    const ball = add(new THREE.SphereGeometry(.078, 18, 14), faceM, 0, 0, 0, e, false); ball.scale.z = .55;
    add(new THREE.SphereGeometry(fc === INK ? .026 : .04, 10, 8), new THREE.MeshBasicMaterial({ color: fc === INK ? '#ffffff' : INK }), .028, .03, .036, e, false);
    const ch = new THREE.Mesh(new THREE.CircleGeometry(.08, 20), new THREE.MeshBasicMaterial({ color: '#ff6f9f', transparent: true, opacity: .6, depthWrite: false }));
    stick(ch, s, sx * .37 * k, -.12, .006); ch.scale.y = .65; body.add(ch);
  }
  if (p.mouth === 'beak') { const b = add(new THREE.ConeGeometry(.07, .16, 12).rotateX(Math.PI / 2), soft('#ff9838'), 0, 0, 0, body, false); stick(b, s, 0, -.1, .05); }
  else { const m = add(new THREE.TorusGeometry(.065, .017, 8, 18, Math.PI).rotateZ(Math.PI), faceM, 0, 0, 0, body, false); stick(m, s, 0, -.1, .004); }

  // Ohren, Hörner, Stiele
  const top = s.sy, col = glossy(p.color);
  if (p.ears === 'cat') for (const sx of [-1, 1]) { const e = add(new THREE.ConeGeometry(.17, .32, 14), col, sx * .36, top * .84, 0, body); e.rotation.z = -sx * .45; add(new THREE.ConeGeometry(.09, .2, 10), soft('#ff7aa8'), 0, -.02, .08, e, false); }
  if (p.ears === 'bear') for (const sx of [-1, 1]) { const e = add(new THREE.SphereGeometry(.18, 18, 14), col, sx * .44, top * .8, 0, body); const i = add(new THREE.SphereGeometry(.1, 14, 10), soft('#f6dcb6'), 0, 0, .11, e, false); i.scale.z = .5; }
  if (p.ears === 'bunny') for (const sx of [-1, 1]) { const e = add(new THREE.CapsuleGeometry(.1, .46, 8, 14), col, sx * .2, top + .22, 0, body); e.rotation.z = -sx * .16; const i = add(new THREE.CapsuleGeometry(.05, .34, 6, 10), soft('#ff9cc2'), 0, 0, .065, e, false); i.scale.z = .5; }
  if (p.ears === 'horns') for (const sx of [-1, 1]) { const e = add(new THREE.ConeGeometry(.09, .28, 12), glossy('#ffd23f'), sx * .24, top * .92, 0, body); e.rotation.z = -sx * .4; }
  if (p.topper === 'stem') { const st = add(new THREE.CylinderGeometry(.03, .04, .22, 8), soft('#7a4a21'), .03, top + .08, 0, body); st.rotation.z = -.35; const lf = add(new THREE.SphereGeometry(1, 14, 10), soft('#4fd66f'), .2, top + .17, 0, body); lf.scale.set(.17, .025, .09); lf.rotation.z = .3; }
  if (p.topper === 'leaf') { add(new THREE.CylinderGeometry(.03, .035, .16, 8), soft('#2a8f47'), 0, top + .06, 0, body); for (let i = 0; i < 6; i++) { const h = new THREE.Group(); h.position.y = top - .03; h.rotation.y = i * TAU / 6; body.add(h); const lf = add(new THREE.SphereGeometry(1, 12, 8), soft('#3ebd5d'), .19, 0, 0, h); lf.scale.set(.2, .03, .09); lf.rotation.z = -.5; } }
  if (p.topper === 'crown') for (let i = 0; i < 5; i++) { const a = i * TAU / 5, cn = add(new THREE.ConeGeometry(.06, .16, 8), soft('#3d4fc0'), Math.cos(a) * .12, top + .03, Math.sin(a) * .12, body); cn.rotation.set(Math.sin(a) * .5, 0, -Math.cos(a) * .5); }
  root.userData.kind = 'actor';
  return { root, jump, squash, eyes, shellMat, shells };
}

/* ================= Spielgeräte ================= */
function stripeTex(c1, c2, rx, ry, vertical) {
  const c = cv(64, 64), g = c.getContext('2d'); g.fillStyle = c1; g.fillRect(0, 0, 64, 64); g.fillStyle = c2;
  vertical ? g.fillRect(0, 0, 32, 64) : g.fillRect(0, 0, 64, 32); return tex(c, rx, ry);
}
const netMat = (rx, ry) => { const c = cv(64, 64), g = c.getContext('2d'); g.strokeStyle = 'rgba(43,27,82,.55)'; g.lineWidth = 3; g.strokeRect(0, 0, 64, 64);
  return new THREE.MeshBasicMaterial({ map: tex(c, rx, ry), transparent: true, side: THREE.DoubleSide, depthWrite: false }); };
const caps = (r, len, m, x, y, z, parent, axis) => { const c = add(new THREE.CapsuleGeometry(r, len, 8, 16), m, x, y, z, parent); if (axis === 'x') c.rotation.z = Math.PI / 2; if (axis === 'z') c.rotation.x = Math.PI / 2; return c; };

/* Hüpfburg: vorne offen, man sieht hinein */
const castles = [];
function makeCastle(x, z, w, d, c1, c2, c3) {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  const h = .7, m1 = glossy(c1), m3 = glossy(c3);
  add(new THREE.BoxGeometry(w, h, d), glossy('#ffffff', { map: stripeTex(c2, c1, 4, 1, true) }), 0, h / 2, 0, g);
  caps(.4, w - .8, m1, 0, .42, d / 2, g, 'x');
  for (const sx of [-1, 1]) caps(.3, d - .7, m1, sx * w / 2, 1, 0, g, 'z');
  caps(.3, w - .7, m1, 0, 1, -d / 2, g, 'x');
  const tw = glossy('#ffffff', { map: stripeTex(c1, c2, 1, 4) });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    add(new THREE.CylinderGeometry(.42, .46, 3.7, 20), tw, sx * w / 2, 1.85, sz * d / 2, g);
    add(new THREE.ConeGeometry(.6, .95, 20), m3, sx * w / 2, 4.15, sz * d / 2, g);
    add(new THREE.CylinderGeometry(.02, .02, .6, 6), soft(INK), sx * w / 2, 4.9, sz * d / 2, g, false);
    add(new THREE.BoxGeometry(.42, .24, .02), soft(c1), sx * w / 2 + .22, 5.05, sz * d / 2, g, false);
  }
  for (const sz of [-1, 1]) caps(.2, w - .6, m3, 0, 3.5, sz * d / 2, g, 'x');
  for (const sx of [-1, 1]) caps(.2, d - .6, m3, sx * w / 2, 3.5, 0, g, 'z');
  add(new THREE.PlaneGeometry(w - .8, 2.3), netMat(w * 2, 5), 0, 2.2, -d / 2, g, false);
  for (const sx of [-1, 1]) { const n = add(new THREE.PlaneGeometry(d - .8, 2.3), netMat(d * 2, 5), sx * w / 2, 2.2, 0, g, false); n.rotation.y = Math.PI / 2; }
  const ramp = add(new THREE.BoxGeometry(1.7, .12, 1.3), m3, 0, .3, d / 2 + .85, g); ramp.rotation.x = .48;
  castles.push({ g, x, z, w, d, h, count: 0, j: 0, jv: 0 });
}
makeCastle(-8.6, -4.6, 5.2, 4.2, '#ff5fa8', '#ffd23f', '#8b5cf6');
makeCastle(8.8, -4.8, 4.6, 3.8, '#3fa9ff', '#a6f28f', '#ff9838');

/* Trampolin mit Sprungtuch, Polster, Beinen und Netz hinten */
const tramp = { x: 5.2, z: -.4, y: .75, busy: null, dip: 0, dv: 0 };
{ const g = new THREE.Group(), R = 1.4; g.position.set(tramp.x, 0, tramp.z); scene.add(g);
  const pad = add(new THREE.TorusGeometry(R, .17, 14, 48), glossy('#2f8fe6'), 0, tramp.y, 0, g); pad.rotation.x = Math.PI / 2;
  const springs = add(new THREE.CylinderGeometry(R - .08, R - .08, .03, 48), soft('#dfe6f2', { metalness: .5, roughness: .4 }), 0, tramp.y - .03, 0, g);
  tramp.mat = add(new THREE.CylinderGeometry(R - .3, R - .3, .04, 48), soft('#1b1a28', { roughness: .85 }), 0, tramp.y, 0, g);
  const metal = soft('#cfd7e6', { metalness: .7, roughness: .3 }), green = glossy('#3fbf5c');
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + .3; add(new THREE.CylinderGeometry(.05, .05, tramp.y, 8), metal, Math.cos(a) * R, tramp.y / 2, Math.sin(a) * R, g); }
  for (let i = 0; i < 5; i++) { const a = Math.PI + i * Math.PI / 4; add(new THREE.CylinderGeometry(.06, .06, 1.9, 10), green, Math.cos(a) * (R + .08), tramp.y + .95, Math.sin(a) * (R + .08), g); }
  add(new THREE.CylinderGeometry(R + .08, R + .08, 1.7, 40, 1, true, Math.PI / 2, Math.PI), netMat(18, 7), 0, tramp.y + .95, 0, g, false);
  const ring = add(new THREE.TorusGeometry(R + .08, .045, 8, 40, Math.PI), green, 0, tramp.y + 1.85, 0, g); ring.rotation.x = -Math.PI / 2; }

/* Schaukel mit drei Sitzen: echtes Pendel */
const swing = { x: 0, z: -3.6, y: 3.5 }, seats = [];
{ const red = glossy('#ef4b43', { metalness: .3 }), g = new THREE.Group(); g.position.set(swing.x, 0, swing.z); scene.add(g);
  caps(.09, 6.6, red, 0, swing.y, 0, g, 'x');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = add(new THREE.CylinderGeometry(.08, .08, 3.78, 10), red, sx * 3.25, swing.y / 2, sz * .7, g); l.rotation.x = -sz * .38; }
  const rope = soft('#8a5a2b'), plank = glossy('#f0a92b');
  for (const off of [-1.95, 0, 1.95]) {
    const pv = new THREE.Group(); pv.position.set(off, swing.y, 0); g.add(pv);
    for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(.022, .022, 2.55, 6), rope, sx * .3, -1.275, 0, pv);
    add(new THREE.BoxGeometry(.85, .07, .34), plank, 0, -2.55, 0, pv);
    seats.push({ pv, off, th: rand(-.3, .3), v: 0, rider: null });
  } }

/* Rutsche mit Leiter */
const slide = { x: -5.2, z: -.9, H: 2.1, busy: null };
{ const g = new THREE.Group(); g.position.set(slide.x, 0, slide.z); scene.add(g);
  const wood = soft('#b77a40'), yel = glossy('#ffd23f'), blue = glossy('#3fa9ff');
  for (const sz of [-1, 1]) { add(new THREE.CylinderGeometry(.05, .05, slide.H + .9, 8), wood, 0, (slide.H + .9) / 2, sz * .32, g); add(new THREE.CylinderGeometry(.05, .05, slide.H + .9, 8), wood, 1.1, (slide.H + .9) / 2, sz * .5, g); }
  for (let i = 1; i <= 6; i++) { const r = add(new THREE.CylinderGeometry(.04, .04, .64, 8), wood, 0, i * .32, 0, g); r.rotation.x = Math.PI / 2; }
  add(new THREE.BoxGeometry(1.2, .1, 1.05), yel, .58, slide.H, 0, g);
  const ang = Math.atan2(slide.H - .2, 3.3), L = Math.hypot(slide.H - .2, 3.3), ch = new THREE.Group(); ch.position.set(1.15 + 1.65, (slide.H + .2) / 2, 0); ch.rotation.z = -ang; g.add(ch);
  add(new THREE.BoxGeometry(L, .08, .95), blue, 0, 0, 0, ch); for (const sz of [-1, 1]) add(new THREE.BoxGeometry(L, .3, .07), blue, 0, .13, sz * .47, ch); }

/* Ball */
const ball = { x: -1, y: 3, z: 3.5, vx: 2, vy: 0, vz: .5, r: .36 };
{ const c = cv(256, 128), g = c.getContext('2d'); ['#ff5fa8', '#fff', '#3fa9ff', '#fff', '#ffd23f', '#fff'].forEach((col, i) => { g.fillStyle = col; g.fillRect(i * 256 / 6, 0, 256 / 6 + 1, 128); });
  ball.m = add(new THREE.SphereGeometry(ball.r, 28, 20), glossy('#ffffff', { map: tex(c) }), 0, 0, 0); }

/* ================= Orte zum Entdecken ================= */
const spinners = [], movers = [], obby = [];
const plat = o => (platforms.push(o), o);
// Spielplatz: Hüpfburgen und Trampolin tragen und federn auch dich
for (const c of castles) {
  plat({ type: 'box', x: c.x, z: c.z, w: c.w - .5, d: c.d - .3, top: c.h, bounce: 7.5, castle: c });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) solids.push({ x: c.x + sx * c.w / 2, z: c.z + sz * c.d / 2, r: .5 });
}
plat({ type: 'cyl', x: tramp.x, z: tramp.z, r: 1.62, top: tramp.y });
plat({ type: 'cyl', x: tramp.x, z: tramp.z, r: 1.22, top: tramp.y, bounce: 11, tramp: true });
plat({ type: 'box', x: slide.x + .58, z: slide.z, w: 1.2, d: 1.05, top: slide.H + .05, bottom: slide.H - .1 });

/* ---- Sonnenstrand mit Badesee ---- */
const water = { x: Z.beach.x + 3.5, z: Z.beach.z + 1, r: 6.8 };
{ const b = Z.beach;
  flat(new THREE.CircleGeometry(12.5, 56), soft('#ffffff', { map: sandTex, roughness: 1 }), b.x, b.z, .03);
  flat(new THREE.CircleGeometry(water.r + .9, 48), soft('#cfae6c', { roughness: 1 }), water.x, water.z, .05);
  const wc = cv(128, 128), g = wc.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) { g.strokeStyle = pick(['#a0a0a0', '#606060', '#c0c0c0']); g.lineWidth = rand(1, 3); g.beginPath(); const x = rand(0, 128), y = rand(0, 128); g.moveTo(x, y); g.quadraticCurveTo(x + 10, y + rand(-4, 4), x + 20, y); g.stroke(); }
  water.bump = tex(wc, 5, 5); water.bump.colorSpace = THREE.NoColorSpace;
  water.m = flat(new THREE.CircleGeometry(water.r, 48), new THREE.MeshPhysicalMaterial({ color: '#1f9be0', transparent: true, opacity: .8, roughness: .05, metalness: .2, bumpMap: water.bump, bumpScale: 1.4, clearcoat: 1 }), water.x, water.z, .09);
  const palm = (x, z, lean) => {
    const g2 = new THREE.Group(); g2.position.set(x, 0, z); g2.rotation.y = rand(0, TAU); scene.add(g2); let px = 0, py = 0; const tm = soft('#a8743c', { roughness: 1 });
    for (let i = 0; i < 8; i++) { const s = add(new THREE.CylinderGeometry(.2 - .012 * i, .24 - .012 * i, .64, 9), tm, px, py + .3, 0, g2); s.rotation.z = -i * .05 * lean; px += i * .03 * lean; py += .58; }
    const top = new THREE.Group(); top.position.set(px, py, 0); g2.add(top); const lm = soft('#2fa04c', { side: THREE.DoubleSide, roughness: .8 });
    for (let i = 0; i < 9; i++) { const h = new THREE.Group(); h.rotation.y = i * TAU / 9; top.add(h); const lf = add(new THREE.SphereGeometry(1, 10, 6), lm, 1.2, -.28, 0, h); lf.scale.set(1.35, .05, .3); lf.rotation.z = -.5; }
    for (let i = 0; i < 3; i++) add(new THREE.SphereGeometry(.15, 10, 8), soft('#5a3a1c'), Math.cos(i * 2.1) * .22, -.18, Math.sin(i * 2.1) * .22, top);
    solids.push({ x, z, r: .32 });
  };
  palm(b.x - 7, b.z - 7, 1); palm(b.x - 9.5, b.z + 2, 1.4); palm(b.x - 5, b.z + 9, .8); palm(b.x + 6, b.z - 8.5, 1.2); palm(b.x + 3, b.z + 10, 1);
  for (const [x, z, c1, c2] of [[b.x - 6, b.z - 2.5, '#ff5fa8', '#ffffff'], [b.x - 5.5, b.z + 4.5, '#3fa9ff', '#ffe14d'], [b.x - 1, b.z - 8.5, '#ff9838', '#ffffff']]) {
    add(new THREE.CylinderGeometry(.05, .05, 2.5, 8), soft('#e9e9e9'), x, 1.25, z);
    add(new THREE.ConeGeometry(1.7, .7, 16), glossy('#ffffff', { map: stripeTex(c1, c2, 8, 1, true), roughness: .6, clearcoat: 0 }), x, 2.6, z);
    const tw = add(new THREE.BoxGeometry(1.1, .04, 2.1), soft(c1), x + 1.3, .07, z + .4); tw.rotation.y = rand(-.4, .4);
    solids.push({ x, z, r: .15 });
  }
  const sc = new THREE.Group(); sc.position.set(b.x - 2.5, 0, b.z + 7.5); scene.add(sc); const sm = soft('#e4c684', { map: sandTex, roughness: 1 });
  add(new THREE.CylinderGeometry(.95, 1.1, .8, 18), sm, 0, .4, 0, sc); add(new THREE.CylinderGeometry(.5, .55, .7, 14), sm, 0, 1.15, 0, sc); add(new THREE.ConeGeometry(.55, .6, 14), sm, 0, 1.8, 0, sc);
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + .7; add(new THREE.CylinderGeometry(.26, .3, 1.1, 10), sm, Math.cos(a), .55, Math.sin(a), sc); add(new THREE.ConeGeometry(.32, .45, 10), sm, Math.cos(a), 1.32, Math.sin(a), sc); }
  solids.push({ x: b.x - 2.5, z: b.z + 7.5, r: 1.2 });
  const raft = add(new THREE.BoxGeometry(2.6, .26, 1.9), soft('#b77a40', { map: noiseTex('#b77a40', ['#9a6230', '#cf9458'], 200, 1), roughness: .9 }), water.x, .2, water.z);
  const rp = plat({ type: 'box', x: water.x, z: water.z, w: 2.6, d: 1.9, top: .34, dx: 0, dz: 0 });
  movers.push(t => { const nx = water.x + Math.sin(t * .35) * 3.2, nz = water.z + Math.cos(t * .27) * 2.6; rp.dx = nx - rp.x; rp.dz = nz - rp.z; rp.x = nx; rp.z = nz; raft.position.set(nx, .2 + Math.sin(t * 1.7) * .03, nz); });
  water.raft = rp;
  const ring = add(new THREE.TorusGeometry(.55, .2, 12, 28), glossy('#ffffff', { map: stripeTex('#ff5fa8', '#ffffff', 8, 1, true) }), water.x - 3, .2, water.z + 3); ring.rotation.x = Math.PI / 2;
  movers.push(t => { ring.position.set(water.x - 3 + Math.sin(t * .4) * 1.2, .2 + Math.sin(t * 2) * .03, water.z + 3 + Math.cos(t * .33)); ring.rotation.z = t * .2; });
}

/* ---- Zuckerland ---- */
{ const c = Z.candy;
  flat(new THREE.CircleGeometry(11.5, 56), soft('#ffffff', { map: noiseTex('#ffd3e8', ['#ffc1de', '#ffe6f2', '#ffb3d6'], 500, 5), roughness: .9 }), c.x, c.z, .03);
  const pin = (c1, c2) => { const k = cv(128, 128), g = k.getContext('2d'); for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? c1 : c2; g.beginPath(); g.moveTo(64, 64); g.arc(64, 64, 92, i * TAU / 12, (i + 1) * TAU / 12); g.fill(); } return tex(k); };
  for (const [x, z, h, c1, c2] of [[-7, -6, 3.2, '#ff5fa8', '#ffffff'], [-9, 1, 4, '#3fa9ff', '#ffe14d'], [-4, -9, 2.6, '#8b5cf6', '#ffffff'], [5, -8, 3.6, '#ff9838', '#ffe14d'], [-8.5, 6, 2.8, '#4fd66f', '#ffffff'], [8.5, 6.5, 3.4, '#ff5fa8', '#ffe14d']]) {
    add(new THREE.CylinderGeometry(.07, .07, h, 8), soft('#ffffff'), c.x + x, h / 2, c.z + z);
    const m = glossy('#ffffff', { map: pin(c1, c2) }), hd = add(new THREE.CylinderGeometry(.85, .85, .24, 36), [glossy(c1), m, m], c.x + x, h + .6, c.z + z); hd.rotation.x = Math.PI / 2; hd.rotation.z = rand(0, 3);
    solids.push({ x: c.x + x, z: c.z + z, r: .14 });
  }
  for (const [x, z, ry] of [[-2, 9, .4], [3, 9.5, -.3], [9.5, -3, 1.8], [-10, -3, 1.2]]) {
    const g = new THREE.Group(); g.position.set(c.x + x, 0, c.z + z); g.rotation.y = ry; scene.add(g); const m = glossy('#ffffff', { map: stripeTex('#ef3b45', '#ffffff', 1, 7) });
    add(new THREE.CylinderGeometry(.17, .17, 2.6, 14), m, 0, 1.3, 0, g); const hk = add(new THREE.TorusGeometry(.5, .17, 12, 20, Math.PI), glossy('#ffffff', { map: stripeTex('#ef3b45', '#ffffff', 7, 1, true) }), .5, 2.6, 0, g);
    solids.push({ x: c.x + x, z: c.z + z, r: .22 });
  }
  for (const [x, z, r, col] of [[-3, 1, 1, '#ff5fa8'], [-1, 4.2, .9, '#4fd66f'], [2.2, 5.6, 1.05, '#ffd23f'], [5.4, 4, .9, '#3fa9ff'], [6.2, .8, 1, '#8b5cf6'], [-5.2, 4.6, .85, '#ff9838']]) {
    const m = new THREE.MeshPhysicalMaterial({ color: col, roughness: .15, clearcoat: 1, transparent: true, opacity: .92, emissive: col, emissiveIntensity: .12 });
    const gd = add(new THREE.SphereGeometry(r, 28, 14, 0, TAU, 0, Math.PI / 2), m, c.x + x, 0, c.z + z); gd.scale.y = .95;
    plat({ type: 'cyl', x: c.x + x, z: c.z + z, r: r * .8, top: r * .85, bounce: 12.5, mesh: gd });
  }
  // Riesentorte mit drei Stufen zum Hochhüpfen
  const kx = c.x + 1.5, kz = c.z - 2.8, sprinkle = noiseTex('#ff8fc4', ['#ffffff', '#ffe14d', '#3fa9ff', '#4fd66f', '#8b5cf6'], 260, 3);
  for (const [r, top, col, map] of [[3.3, 1.1, '#ffe9c9', null], [2.25, 2.15, '#ffffff', sprinkle], [1.25, 3.15, '#7a4a21', null]]) {
    add(new THREE.CylinderGeometry(r, r, 1.1, 40), glossy(col, { map, roughness: .6 }), kx, top - .55, kz);
    const ic = add(new THREE.TorusGeometry(r - .08, .16, 10, 40), glossy(col === '#7a4a21' ? '#ffffff' : '#ff8fc4'), kx, top, kz); ic.rotation.x = Math.PI / 2;
    plat({ type: 'cyl', x: kx, z: kz, r, top });
  }
  add(new THREE.SphereGeometry(.3, 16, 12), glossy('#e21f3d'), kx + .5, 3.45, kz + .3);
  Z.candy.cake = { x: kx, z: kz };
  const arch = add(new THREE.TorusGeometry(2.5, .75, 18, 40), glossy('#ffffff', { map: sprinkle }), c.x + 10.6, 2.3, c.z - .4); arch.rotation.y = Math.atan2(c.x, c.z);
}

/* ---- Kletterberg mit Sprung-Parcours ---- */
{ const m = Z.berg, rockT = noiseTex('#8d8478', ['#7a7166', '#a39a8c', '#6a6258', '#b3aa9c'], 600, 3), rock = soft('#ffffff', { map: rockT, roughness: 1, flatShading: true });
  const cg = new THREE.ConeGeometry(4.6, 9.6, 11, 5), p = cg.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + .14 * Math.sin(x * 3.1 + y * 1.7) * Math.cos(z * 2.3 + y); p.setXYZ(i, x * f, y, z * f); }
  cg.computeVertexNormals(); add(cg, rock, m.x, 4.8, m.z); solids.push({ x: m.x, z: m.z, r: 3.1, h: 4 });
  for (let i = 0; i < 12; i++) add(new THREE.IcosahedronGeometry(rand(.5, 1.2), 0), rock, m.x + Math.cos(i * 1.9) * rand(4.5, 8.5), .25, m.z + Math.sin(i * 1.9) * rand(4.5, 8.5)).rotation.set(i, i * 2, i * 3);
  for (let i = 0; i < 11; i++) {
    const a = Math.PI / 2 - i * .62, r = 5.7 - i * .13, top = .9 + i * .82, x = m.x + Math.cos(a) * r, z = m.z + Math.sin(a) * r;
    add(new THREE.CylinderGeometry(1.3, 1.05, .5, 9), rock, x, top - .25, z); add(new THREE.CylinderGeometry(.22, .34, top - .5, 7), rock, x, (top - .5) / 2, z);
    const gr = add(new THREE.CylinderGeometry(1.24, 1.3, .08, 9), soft('#58c463', { roughness: 1 }), x, top - .02, z);
    plat({ type: 'cyl', x, z, r: 1.3, top, bottom: top - .5 }); obby.push({ x, z, top });
  }
  const sy = .9 + 11 * .82;
  add(new THREE.CylinderGeometry(1.8, 1.4, .6, 12), rock, m.x, sy - .3, m.z); add(new THREE.CylinderGeometry(1.74, 1.8, .08, 12), soft('#58c463', { roughness: 1 }), m.x, sy - .02, m.z);
  plat({ type: 'cyl', x: m.x, z: m.z, r: 1.8, top: sy, bottom: sy - .6 }); m.summit = sy;
  add(new THREE.CylinderGeometry(.05, .05, 2.6, 8), soft('#e9e9e9'), m.x - 1.1, sy + 1.3, m.z - .6); add(new THREE.BoxGeometry(1, .6, .03), soft('#ff5fa8'), m.x - .58, sy + 2.3, m.z - .6);
}

/* ---- Rummelplatz mit Karussell und Riesenrad ---- */
{ const r = Z.rummel;
  flat(new THREE.CircleGeometry(10, 56), soft('#ffffff', { map: noiseTex('#e9e3f2', ['#d9d0e8', '#f5f1fa', '#cfc5e0'], 500, 6), roughness: .9 }), r.x, r.z, .03);
  const cx = r.x - 3.2, cz = r.z + 1.5, cg = new THREE.Group(); cg.position.set(cx, 0, cz); scene.add(cg);
  add(new THREE.CylinderGeometry(3.3, 3.4, .4, 44), glossy('#ffffff', { map: stripeTex('#ef4b43', '#ffd23f', 12, 1, true) }), 0, .2, 0, cg);
  add(new THREE.CylinderGeometry(.3, .3, 3.6, 16), glossy('#ffd23f', { metalness: .5 }), 0, 2.1, 0, cg);
  add(new THREE.ConeGeometry(3.8, 1.5, 44), glossy('#ffffff', { map: stripeTex('#ef4b43', '#ffffff', 12, 1, true) }), 0, 4.5, 0, cg); add(new THREE.SphereGeometry(.28, 14, 10), glossy('#ffd23f', { metalness: .6 }), 0, 5.35, 0, cg);
  const riders = [];
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6; add(new THREE.CylinderGeometry(.05, .05, 3.4, 8), soft('#ffe98a', { metalness: .6, roughness: .3 }), Math.cos(a) * 2.4, 2.1, Math.sin(a) * 2.4, cg);
    const h = add(new THREE.SphereGeometry(.42, 18, 14), glossy(COLORS[i % COLORS.length]), Math.cos(a) * 2.4, 1.2, Math.sin(a) * 2.4, cg); h.scale.set(1, .85, 1.25); h.rotation.y = -a; riders.push(h); }
  const cp = plat({ type: 'cyl', x: cx, z: cz, r: 3.25, top: .4, spin: .75 });
  movers.push((t, dt) => { cg.rotation.y += cp.spin * dt; riders.forEach((h, i) => { h.position.y = 1.2 + Math.sin(t * 2.2 + i * 1.6) * .3; }); });
  const fx = r.x + 5, fz = r.z - 3.5, steel = soft('#e7ecf5', { metalness: .7, roughness: .3 }), wh = new THREE.Group(); wh.position.set(fx, 6.6, fz); scene.add(wh);
  const cabs = [];
  for (const dz of [-.55, .55]) { add(new THREE.TorusGeometry(4.7, .1, 8, 56), steel, 0, 0, dz, wh); for (let i = 0; i < 8; i++) { const s = add(new THREE.CylinderGeometry(.05, .05, 4.7, 6), steel, Math.cos(i * TAU / 8 + Math.PI / 2) * 2.35, Math.sin(i * TAU / 8 + Math.PI / 2) * 2.35, dz, wh); s.rotation.z = i * TAU / 8; } }
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8, cb = new THREE.Group(); cb.position.set(Math.cos(a) * 4.7, Math.sin(a) * 4.7, 0); wh.add(cb);
    add(new THREE.BoxGeometry(1, .75, .95), glossy(COLORS[i % COLORS.length]), 0, -.55, 0, cb); add(new THREE.ConeGeometry(.8, .4, 4), glossy('#ffffff'), 0, .05, 0, cb).rotation.y = Math.PI / 4; cabs.push(cb); }
  add(new THREE.CylinderGeometry(.3, .3, 1.5, 14), glossy('#ef4b43'), 0, 0, 0, wh).rotation.x = Math.PI / 2;
  for (const dz of [-.95, .95]) for (const sx of [-1, 1]) { const l = add(new THREE.CylinderGeometry(.12, .14, 7.3, 10), glossy('#ef4b43'), fx + sx * 1.55, 3.3, fz + dz); l.rotation.z = sx * .43; solids.push({ x: fx + sx * 3, z: fz + dz, r: .25 }); }
  movers.push((t, dt) => { wh.rotation.z += dt * .22; for (const cb of cabs) cb.rotation.z = -wh.rotation.z; }); Z.rummel.wheel = { wh, cabs, fx, fz };
  for (const [x, z, c1] of [[r.x + 6.5, r.z + 4.5, '#3fa9ff'], [r.x - 7.5, r.z - 5, '#ff5fa8']]) {
    add(new THREE.BoxGeometry(2.6, 1.2, 1.6), glossy('#ffffff', { map: stripeTex(c1, '#ffffff', 6, 1, true) }), x, .6, z); add(new THREE.ConeGeometry(2.4, 1.3, 4), glossy(c1), x, 3.05, z).rotation.y = Math.PI / 4;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new THREE.CylinderGeometry(.05, .05, 2.4, 6), soft('#e9e9e9'), x + sx * 1.25, 1.2, z + sz * .75);
    plat({ type: 'box', x, z, w: 2.6, d: 1.6, top: 1.2 });
  }
}

/* ---- Squishy-Laden ---- */
const shop = { x: Z.laden.x + 1.5, z: Z.laden.z + 2 };
{ const ry = Math.atan2(-shop.x, -shop.z), g = new THREE.Group(); g.position.set(shop.x, 0, shop.z); g.rotation.y = ry; scene.add(g);
  add(new THREE.BoxGeometry(7, 3.6, 5), soft('#ffffff', { map: noiseTex('#fff3df', ['#f7e6c9', '#fffaf0'], 300, 2), roughness: .9 }), 0, 1.8, 0, g);
  const roof = add(new THREE.ConeGeometry(5.6, 2.6, 4), glossy('#ff5fa8', { roughness: .6 }), 0, 4.9, 0, g); roof.rotation.y = Math.PI / 4; roof.scale.z = .78;
  add(new THREE.BoxGeometry(1.5, 2.5, .12), glossy('#8b5cf6'), 0, 1.25, 2.52, g); add(new THREE.SphereGeometry(.09, 10, 8), glossy('#ffd23f', { metalness: .7 }), .5, 1.25, 2.62, g);
  for (const sx of [-1, 1]) { add(new THREE.BoxGeometry(1.7, 1.5, .1), new THREE.MeshPhysicalMaterial({ color: '#9fdcff', roughness: .05, metalness: .3, clearcoat: 1 }), sx * 2.25, 2, 2.52, g); add(new THREE.BoxGeometry(1.9, .14, .3), soft('#ffffff'), sx * 2.25, 1.2, 2.6, g); }
  const aw = add(new THREE.BoxGeometry(7.2, .1, 1.5), glossy('#ffffff', { map: stripeTex('#ff5fa8', '#ffffff', 9, 1, true), roughness: .7, clearcoat: 0 }), 0, 3.25, 3.15, g); aw.rotation.x = .3;
  const sc = cv(512, 128), sg = sc.getContext('2d'); sg.fillStyle = '#ffd23f'; sg.fillRect(0, 0, 512, 128); sg.fillStyle = INK; sg.font = '700 76px Fredoka, "Arial Rounded MT Bold", sans-serif'; sg.textAlign = 'center'; sg.textBaseline = 'middle'; sg.fillText('SQUISHYS', 256, 68);
  add(new THREE.BoxGeometry(4, .98, .15), [glossy('#ffd23f'), glossy('#ffd23f'), glossy('#ffd23f'), glossy('#ffd23f'), soft('#ffffff', { map: tex(sc), roughness: .5 }), glossy('#ffd23f')], 0, 4.5, 3.3, g);
  add(new THREE.BoxGeometry(4.3, 1.25, .1), glossy('#2b1b52'), 0, 4.5, 3.22, g); for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(.07, .07, 1, 8), glossy('#2b1b52'), sx * 1.7, 3.55, 3.22, g);
  plat({ type: 'cyl', x: shop.x, z: shop.z, r: 3.3, top: 3.6 });
  shop.dx = shop.x + Math.sin(ry) * 4.6; shop.dz = shop.z + Math.cos(ry) * 4.6;
}


/* ================= Beschriftungen (Sprechblasen, Namen) ================= */
const lbl = cls => { const d = document.createElement('div'); d.className = 'lbl keep ' + cls; world.append(d); return d; };
const tag = lbl('tag'), V = new THREE.Vector3();
let cw = 1, chh = 1;
function toScreen(obj, up, out) { obj.getWorldPosition(V); V.y += up; V.project(camera); out.x = (V.x * .5 + .5) * cw; out.y = (-V.y * .5 + .5) * chh; return V.z < 1; }
const P2 = { x: 0, y: 0 };
function burstAt(obj, up, n, chars) { toScreen(obj, up, P2); const r = canvas.getBoundingClientRect(); burst(r.left + P2.x, r.top + P2.y, n, chars); }

/* ================= Die Squishys leben ================= */
const actors = [], SAYS = ['Quietsch!', 'Drück mich!', 'Hui!', 'Hihi!', 'Fang mich!', 'Boing!', 'Juhu!', 'Spiel mit!'];
const FREE = { idle: 1, walk: 1, ball: 1 };
[...PRODUCTS].sort(() => Math.random() - .5).forEach((p, i) => {
  const m = makeSquishy(p), home = HOMES[i < 9 ? 0 : 1 + (i - 9) % 5]; scene.add(m.root);
  const a = { p, ...m, home, x: rand(home.x0, home.x1), z: rand(home.z0, home.z1), y: 0, vy: 0, hvx: 0, hvz: 0, landY: 0, air: false, airT: 1, airt: 0, flip: false,
    head: 0, headT: rand(-.4, .4), state: 'idle', t: rand(.3, 3), tx: 0, tz: 0, speed: rand(1.7, 2.7), cool: rand(0, 5), kick: 0,
    s: 1, sv: 0, co: 0, ct: 0, bub: lbl(''), bt: 0, c: null, seat: null, cookie: null };
  m.root.scale.setScalar(1.2); m.root.userData.actor = a; actors.push(a);
});
function say(a, txt) { a.bub.textContent = txt; a.bub.classList.add('show'); a.bt = 1.6; }
function leap(a, tx, tz, v, landY = 0) {
  const T = (v + Math.sqrt(Math.max(0, v * v - 2 * G * (landY - a.y)))) / G;
  a.vy = v; a.hvx = (tx - a.x) / T; a.hvz = (tz - a.z) / T; a.landY = landY; a.air = true; a.airT = T; a.airt = 0;
}
function idle(a, t) {
  if (a === P) { Object.assign(a, { state: 'player', grounded: true, vx: 0, vy: 0, vz: 0, jumps: 0, on: null, flip: false }); return; }
  a.state = 'idle'; a.t = t ?? rand(.6, 2.2); a.headT = rand(-.5, .5); a.flip = false;
}
function walkTo(a, x, z, state = 'walk') { a.tx = x; a.tz = z; a.state = state; if (!a.air) step(a); }
function roam(a) { const h = a.home; walkTo(a, rand(h.x0, h.x1), rand(h.z0, h.z1)); }
function step(a) {
  const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
  if (d < .3) return arrive(a);
  a.headT = Math.atan2(dx, dz);
  const fast = a.state === 'fetch', v = fast ? 3.6 : 3, len = Math.min(d, a.speed * (fast ? 2.3 : 1.2) * 2 * v / G);
  leap(a, a.x + dx / d * len, a.z + dz / d * len, v, 0);
}
function crackNow(a) { a.state = 'crack'; a.t = 3.2; a.ct = 1; a.sv = -5; a.headT = 0; say(a, 'KNACK!'); burstAt(a.root, .8, 8, ['✦', '✧', '⭐']); }
function choose(a) {
  const r = Math.random(), free = a.cool <= 0;
  if (!a.home.play) {                           // an den anderen Orten: herumlaufen, hüpfen, knacken, plaudern
    if (r < .45) roam(a); else if (r < .62) { leap(a, a.x, a.z, rand(6, 8), 0); a.t = 1.2; } else if (r < .76 && a.p.crack) crackNow(a); else { a.t = rand(1, 2.5); if (r > .88) say(a, pick(SAYS)); }
    return;
  }
  if (r < .25) roam(a);
  else if (r < .32) { leap(a, a.x, a.z, rand(6, 8), 0); a.t = 1.2; if (Math.random() < .5) say(a, pick(['Hui!', 'Boing!', 'Juhu!'])); }
  else if (r < .41 && a.p.crack) crackNow(a);
  else if (r < .47) walkTo(a, clamp(ball.x, -11, 11), clamp(ball.z, .8, 6.4), 'ball');
  else if (r < .66 && free) { const c = pick(castles); if (c.count < 3) { c.count++; a.c = c; walkTo(a, c.x + rand(-.9, .9), c.z + c.d / 2 + 1.7, 'toCastle'); } else roam(a); }
  else if (r < .78 && free) { const s = seats.filter(s => !s.rider && s.off); /* der mittlere Sitz bleibt für dich frei */ if (s.length) { const t = pick(s); t.rider = a; a.seat = t; walkTo(a, swing.x + t.off, swing.z + 1.5, 'toSwing'); } else roam(a); }
  else if (r < .86 && free && !slide.busy) { slide.busy = a; walkTo(a, slide.x - .75, slide.z, 'toSlide'); }
  else if (r < .96 && free && !tramp.busy) { tramp.busy = a; walkTo(a, tramp.x + rand(-.6, .6), tramp.z + 2.5, 'toTramp'); }
  else { a.t = rand(1, 2); say(a, pick(SAYS)); }
}
const castleSpot = c => [c.x + rand(-(c.w / 2 - 1.15), c.w / 2 - 1.15), c.z + rand(-(c.d / 2 - 1.05), c.d / 2 - .95)];
function arrive(a) {
  const s = a.state;
  if (s === 'fetch') { if (a.cookie) { scene.remove(a.cookie.m); cookies.splice(cookies.indexOf(a.cookie), 1); a.cookie = null; say(a, 'Mjam!'); burstAt(a.root, 1, 6, ['💖', '💛', '🍪']); Snd.pop(); leap(a, a.x, a.z, 6.5, 0); } idle(a, 1); }
  else if (s === 'toCastle') { const [x, z] = castleSpot(a.c); a.state = 'castle'; a.n = 3 + Math.floor(Math.random() * 2); a.exit = false; a.headT = Math.atan2(x - a.x, z - a.z); leap(a, x, z, 9.5, a.c.h); say(a, pick(['Rein da!', 'Juhu!', 'Hüpf!'])); }
  else if (s === 'toTramp') { a.state = 'tramp'; a.n = 0; a.off = false; a.headT = Math.PI; leap(a, tramp.x, tramp.z, 8.5, tramp.y); }
  else if (s === 'toSwing') { a.state = 'mount'; a.headT = 0; leap(a, swing.x + a.seat.off, swing.z, 6.5, .98); }
  else if (s === 'toSlide') { a.state = 'slide'; a.ph = 0; a.t = 0; a.headT = Math.PI / 2; }
  else idle(a);
}
function onLand(a) {
  const s = a.state;
  if (s === 'castle') {
    const c = a.c; c.jv -= 4;
    if (a.exit) { c.count--; a.c = null; a.cool = 7; return idle(a, .5); }
    if (--a.n > 0) { const [x, z] = castleSpot(c); a.flip = Math.random() < .3; a.headT = Math.random() < .5 ? 0 : Math.atan2(x - a.x, z - a.z); leap(a, x, z, rand(8, 10.5), c.h); if (Math.random() < .35) say(a, pick(['Höher!', 'Boing!', 'Wuiii!', 'Hihi!'])); }
    else { a.exit = true; a.flip = false; a.headT = 0; leap(a, c.x + rand(-1, 1), c.z + c.d / 2 + 1.9, 8.5, 0); say(a, pick(['Und raus!', 'Tschüss!', 'Nochmal!'])); }
  } else if (s === 'tramp') {
    tramp.dv += 5;
    if (a.off) { tramp.busy = null; a.cool = 7; return idle(a, .5); }
    if (++a.n <= 4) { a.flip = a.n >= 3; a.headT = 0; leap(a, tramp.x, tramp.z, 5.5 + a.n * 1.6, tramp.y); if (a.n === 1) say(a, 'Boing!'); if (a.n === 3) say(a, 'Wuiiii!'); }
    else { a.off = true; a.flip = false; leap(a, tramp.x + pick([-1, 1]) * 2.7, tramp.z + 1.7, 6.5, 0); }
  } else if (s === 'mount') {
    const st = a.seat; st.pv.add(a.root); a.root.position.set(0, -2.5, 0); a.root.rotation.y = 0; a.head = a.headT = 0; a.state = 'swing'; a.t = rand(6, 10); st.v += .9; say(a, 'Hui!');
  } else if (s === 'free') idle(a, rand(.3, 1));
  else if (s !== 'idle' && s !== 'crack' && s !== 'slide') step(a);
}
function slideStep(a, dt) {
  a.t += dt; const H = slide.H;
  if (a.ph === 0) { const k = Math.min(1, a.t / 1.3); a.x = slide.x - .45; a.y = (H + .05) * k; a.s = 1 + Math.sin(a.t * 14) * .06; if (k >= 1) { a.ph = 1; a.t = 0; } }
  else if (a.ph === 1) { const k = Math.min(1, a.t / .4); a.x = slide.x - .45 + 1.05 * k; if (k >= 1 && a.t > .75) { a.ph = 2; a.t = 0; say(a, 'Juhu!'); } }
  else { const k = Math.min(1, a.t / .85), e = k * k; a.x = slide.x + .6 + 3.9 * e; a.y = (H + .05) * (1 - e) + .2 * e;
    if (k >= 1) { slide.busy = null; a.cool = 7; a.state = 'free'; leap(a, a.x + 1.2, a.z + .4, 4, 0); } }
}
function updateActor(a, dt) {
  a.cool -= dt; a.kick -= dt;
  if (a.shellMat) { a.co += (a.ct - a.co) * Math.min(1, dt * 7); a.shellMat.opacity = a.co; const v = a.co > .02; if (a.shells[0].visible !== v) for (const s of a.shells) s.visible = v; }
  if (a.bt > 0 && (a.bt -= dt) <= 0) a.bub.classList.remove('show');
  if (a.state === 'swing') { a.t -= dt; a.squash.scale.set(1, 1, 1); a.jump.rotation.x = 0; a.jump.position.y = a.cy; a.root.position.set(0, -2.5, 0); a.root.rotation.set(0, 0, 0); return; }
  if (a.state === 'player') updatePlayer(a, dt);
  else if (a.air) {
    a.airt += dt; a.vy -= G * dt; a.y += a.vy * dt; a.x += a.hvx * dt; a.z += a.hvz * dt;
    if (a.vy < 0 && a.y <= a.landY) { const hit = -a.vy; a.y = a.landY; a.air = false; a.vy = 0; a.sv -= hit * .3; a.jump.rotation.x = 0; onLand(a); if (a.state === 'swing') return; }
  } else if (a.state === 'idle') { if ((a.t -= dt) <= 0) choose(a); }
  else if (a.state === 'crack') { if ((a.t -= dt) <= 0) { a.ct = 0; idle(a, rand(.4, 1.2)); } }
  else if (a.state === 'slide') slideStep(a, dt);
  // Quetschen und Strecken wie echtes Gummi
  const up = a.air || a.state === 'player' && !a.grounded, press = a.state === 'crack' && a.t > 2.6 || a.crackT > 2.25;
  const want = up ? 1 + Math.min(.22, Math.abs(a.vy) * .02) : press ? .6 : 1;
  a.sv += ((want - a.s) * 240 - a.sv * 15) * dt; a.s = clamp(a.s + a.sv * dt, .45, 1.5);
  const w = 1 / Math.sqrt(a.s); a.squash.scale.set(w, a.s, w);
  const squint = a.state === 'crack' && a.t > 2.2 || a.crackT > 2 ? .25 : 1; if (a.eyes[0].scale.y !== squint) for (const e of a.eyes) e.scale.y = squint;
  let dh = a.headT - a.head; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); a.head += dh * Math.min(1, dt * 9);
  a.root.position.set(a.x, a.y, a.z); a.root.rotation.y = a.head;
  if (a.flip && a.air) a.jump.rotation.x = a.airt / a.airT * TAU;
}
function updateSwings(dt) {
  for (const s of seats) {
    const a = s.rider && s.rider.state === 'swing' ? s.rider : null;
    let acc = -9 * Math.sin(s.th) - .35 * s.v;
    if (a && a.t > 1.6 && Math.abs(s.th) < .85) acc += 2.7 * Math.sign(s.v || 1);
    if (a && a.t <= 1.6) acc -= 1.8 * s.v;
    s.v += acc * dt; s.th += s.v * dt; s.pv.rotation.x = s.th;
    if (a && (a.t <= 0 && Math.abs(s.th) < .12 || a.t < -3)) {
      scene.add(a.root); s.rider = null; a.seat = null; a.x = swing.x + s.off; a.z = swing.z; a.y = .98; a.cool = 7; a.state = 'free';
      leap(a, a.x, swing.z + 2.4, 5.5, 0); say(a, pick(['Nochmal!', 'Juhu!']));
    }
  }
}
function updateBall(dt) {
  ball.vy -= G * dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.z += ball.vz * dt;
  if (ball.y < ball.r) { ball.y = ball.r; ball.vy = Math.abs(ball.vy) * .62; if (ball.vy < 1) ball.vy = 0; ball.vx *= .86; ball.vz *= .86; }
  if (Math.abs(ball.x) > 12.5) { ball.x = Math.sign(ball.x) * 12.5; ball.vx *= -1; }
  if (ball.z < .4) { ball.z = .4; ball.vz = Math.abs(ball.vz); } if (ball.z > 7) { ball.z = 7; ball.vz = -Math.abs(ball.vz); }
  ball.m.position.set(ball.x, ball.y, ball.z); ball.m.rotation.z -= ball.vx * dt / ball.r; ball.m.rotation.x += ball.vz * dt / ball.r;
  for (const a of everyone) {
    if (a.kick > 0 || !FREE[a.state] && a.state !== 'fetch' || ball.y > 1) continue;
    const dx = ball.x - a.x, dz = ball.z - a.z, d = Math.hypot(dx, dz);
    if (d < 1) { const k = rand(3, 6) / (d || 1); ball.vx = dx * k + rand(-1, 1); ball.vz = dz * k + rand(-1, 1); ball.vy = rand(5, 8.5); a.kick = 1.4; }
  }
}
/* Squishys schubsen sich sanft auseinander, statt ineinander zu stehen */
function separate(dt) {
  for (let i = 0; i < actors.length; i++) for (let j = i + 1; j < actors.length; j++) {
    const a = actors[i], b = actors[j]; if (!FREE[a.state] || !FREE[b.state]) continue;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d < 1.25 && d > .001) { const p = (1.25 - d) * dt * 2.2 / d; a.x -= dx * p; a.z -= dz * p; b.x += dx * p; b.z += dz * p; }
  }
}

/* Kekse und Ballons */
const cookies = [], balloons = [];
function dropCookie(x, z) {
  const free = actors.filter(a => FREE[a.state] && !a.cookie); if (!free.length) return;
  const m = add(new THREE.CylinderGeometry(.24, .24, .08, 18), soft('#c98a4b'), x, 5, z);
  for (let i = 0; i < 6; i++) add(new THREE.SphereGeometry(.04, 8, 6), soft('#5a3a1c'), rand(-.15, .15), .04, rand(-.15, .15), m, false);
  const c = { m, y: 5, vy: 0 }; cookies.push(c); Snd.pop();
  const a = free.reduce((q, b) => Math.hypot(b.x - x, b.z - z) < Math.hypot(q.x - x, q.z - z) ? b : q);
  a.cookie = c; walkTo(a, x, z, 'fetch'); say(a, 'Keks!!');
}
let balloonT = 2, pops = 0;
function spawnBalloon() {
  const g = new THREE.Group(); g.position.set(P.x + rand(-15, 15), -.5, P.z + rand(-16, 6)); g.userData.kind = 'balloon'; scene.add(g);
  const b = add(new THREE.SphereGeometry(.42, 22, 16), glossy(pick(COLORS), { roughness: .15, clearcoat: 1 }), 0, 0, 0, g); b.scale.y = 1.2;
  add(new THREE.ConeGeometry(.07, .1, 8), b.material, 0, -.53, 0, g, false);
  add(new THREE.CylinderGeometry(.008, .008, 1.3, 4), soft(INK), 0, -1.2, 0, g, false);
  const o = { g, v: rand(.8, 1.4), ph: rand(0, 6) }; g.userData.b = o; balloons.push(o);
}
function popBalloon(o) {
  burstAt(o.g, 0, 14); Snd.pop(); scene.remove(o.g); balloons.splice(balloons.indexOf(o), 1);
  if (++pops % 5 === 0) toast(`Peng! Schon ${pops} Ballons geplatzt!`);
}

/* ================= Du spielst mit: eigenes Squishy steuern ================= */
FREE.player = 1;
const keys = {}, joy = { x: 0, y: 0, jump: false };
let jumpQ = false, active = false, time = 0, music = true;
const sfx = {
  jump: () => Snd.tone(320, 660, .13, 'triangle', .12), boing: () => Snd.tone(150, 540, .24, 'sine', .22), land: () => Snd.tone(150, 70, .1, 'sine', .16),
  star: () => { Snd.tone(988, 988, .09, 'triangle', .15); setTimeout(() => Snd.tone(1319, 1319, .18, 'triangle', .15), 85); },
  splash: () => { Snd.tone(520, 110, .32, 'sine', .14); Snd.tone(900, 200, .2, 'triangle', .06); }
};
const P = { x: 0, z: 10, y: 0, vx: 0, vy: 0, vz: 0, hvx: 0, hvz: 0, landY: 0, air: false, airT: 1, airt: 0, flip: false, head: Math.PI, headT: Math.PI,
  state: 'player', t: 0, s: 1, sv: 0, co: 0, ct: 0, bub: lbl(''), bt: 0, cool: 0, kick: 0, seat: null, cookie: null,
  grounded: true, jumps: 0, on: null, gt: 0, flipT: -1, crackT: 0, swim: false, home: HOMES[0], bounces: 0 };
function setPlayer(p) {
  if (P.preSet) P.preSet(); if (P.root) freeSquishy(P);
  const m = makeSquishy(p); Object.assign(P, m, { p, cy: m.jump.position.y, co: 0, ct: 0 });
  m.root.scale.setScalar(1.2); m.root.userData.kind = 'me'; scene.add(m.root); m.root.position.set(P.x, P.y, P.z);
  try { localStorage.setItem('ms_me', p.id); } catch {}
  if (P.onSet) P.onSet();
}
{ let id = 'melo'; try { id = localStorage.getItem('ms_me') || id; } catch {} setPlayer(PRODUCTS.find(p => p.id === id) || PRODUCTS[0]); }
const everyone = [...actors, P];
MS.game = { P, ZONES, scene, keys, get cam() { return cam; } };

function support(x, z, y) {
  let h = 0, pp = null;
  for (const p of platforms) {
    if (p.top > y + .45 || p.top < h) continue;
    if (p.type === 'cyl' ? Math.hypot(x - p.x, z - p.z) <= p.r : Math.abs(x - p.x) <= p.w / 2 && Math.abs(z - p.z) <= p.d / 2) { h = p.top; pp = p; }
  }
  return { h, p: pp };
}
function blocked(x, z, y) {
  for (const p of platforms) {
    if (p.top <= y + .45 || (p.bottom ?? 0) >= y + 1.1) continue;
    if (p.type === 'cyl' ? Math.hypot(x - p.x, z - p.z) <= p.r + .3 : Math.abs(x - p.x) <= p.w / 2 + .3 && Math.abs(z - p.z) <= p.d / 2 + .3) return true;
  }
  return false;
}
function knack() {
  if (P.state !== 'player') return;
  P.sv = -6.5; P.crackT = 2.6; Snd.squish(); quest('knack');
  if (P.p.crack) { P.ct = 1; Snd.crack(); burstAt(P.root, .8, 10, ['✦', '✧', '⭐']); say(P, 'CRUNCH!'); Snd.say('Crunch!'); } else { burstAt(P.root, .8, 6, ['💖', '💗']); say(P, 'Quietsch!'); }
}
function updatePlayer(a, dt) {
  if (ENV.ride) return ENV.ride(a, dt);
  let ix = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0) + joy.x, iz = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0) + joy.y;
  const il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; }
  const az = cam.az, sp = (a.swim ? 3.6 : 6.4) * (a.turbo || 1) * ENV.sp, wx = ix * Math.cos(az) + iz * Math.sin(az), wz = -ix * Math.sin(az) + iz * Math.cos(az);
  const k = Math.min(1, dt * (a.grounded ? 12 : 4.5));
  a.vx += (wx * sp - a.vx) * k; a.vz += (wz * sp - a.vz) * k;
  if (a.grounded && a.on) {                       // Karussell und Floß nehmen dich mit
    const o = a.on;
    if (o.spin) { const th = o.spin * dt, dx = a.x - o.x, dz = a.z - o.z; a.x = o.x + dx * Math.cos(th) + dz * Math.sin(th); a.z = o.z - dx * Math.sin(th) + dz * Math.cos(th); a.head += th; a.headT += th; }
    if (o.dx !== undefined) { a.x += o.dx; a.z += o.dz; }
  }
  const nx = a.x + a.vx * dt, nz = a.z + a.vz * dt;
  if (!blocked(nx, a.z, a.y)) a.x = nx; else a.vx = 0;
  if (!blocked(a.x, nz, a.y)) a.z = nz; else a.vz = 0;
  for (const s of solids) { const dx = a.x - s.x, dz = a.z - s.z, d = Math.hypot(dx, dz), m = s.r + .55; if (d < m && d > .001 && a.y < (s.h ?? 99)) { a.x = s.x + dx / d * m; a.z = s.z + dz / d * m; } }
  const dr = Math.hypot(a.x - ENV.cx, a.z - ENV.cz); if (dr > ENV.R) { a.x = ENV.cx + (a.x - ENV.cx) * ENV.R / dr; a.z = ENV.cz + (a.z - ENV.cz) * ENV.R / dr; }
  if (jumpQ && ENV.dive) jumpQ = false;
  if (jumpQ) {
    jumpQ = false;
    if (a.grounded || a.jumps < maxJumps) { const second = !a.grounded || a.jumps > 0; a.vy = (second ? 8.8 : 9.6) * jumpMul(); if (second) a.flipT = 0; a.jumps = second ? Math.max(2, a.jumps + 1) : 1; a.grounded = false; a.on = null; a.sv += 3; sfx.jump(); onJump(a); }
  }
  const y0 = a.y; if (ENV.dive) { a.vy += ((keys[' '] || joy.jump ? 5.5 : -1.7) - a.vy) * Math.min(1, dt * 5); if (a.y > 15 && a.vy > 0) a.vy = 0; } else a.vy -= G * ENV.g * dt; a.y += a.vy * dt;
  const sup = support(a.x, a.z, y0);
  if (a.vy <= 0 && a.y <= sup.h) {
    a.y = sup.h; const p = sup.p;
    if (p && p.bounce) {
      a.vy = p.bounce * (keys[' '] || joy.jump ? 1.3 : 1) * comboBoost(); a.sv -= 4; a.jumps = 1; a.grounded = false; a.on = null; sfx.boing(); a.bounces++; onBounce(a, p);
      if (p.castle) p.castle.jv -= 4; if (p.tramp) tramp.dv += 5; if (p.mesh) { p.mesh.scale.y = .6; }
    } else {
      if (!a.grounded) { a.sv -= Math.min(9, -a.vy) * .3; if (a.vy < -7) sfx.land(); onLandP(); landFx(a, a.vy); }
      a.vy = 0; a.grounded = true; a.jumps = 0; a.on = p;
    }
  } else if (a.y > sup.h + .03) { a.grounded = false; a.on = null; }
  const inW = a.y < .2 && Math.hypot(a.x - water.x, a.z - water.z) < water.r;
  if (inW && !a.swim) { sfx.splash(); burstAt(a.root, .3, 10, ['💦', '💧']); say(a, 'Platsch!'); }
  a.swim = inW;
  if (il > .1) a.headT = Math.atan2(a.vx, a.vz);
  if (il > .1 && a.grounded) a.gt += dt * 13;
  a.jump.position.y = a.cy + (a.grounded && il > .1 ? Math.abs(Math.sin(a.gt)) * .17 : 0) + (a.swim ? Math.sin(time * 3) * .05 - .3 : 0);
  if (a.flipT >= 0) { a.flipT += dt / .62; a.jump.rotation.x = Math.min(1, a.flipT) * TAU; if (a.flipT >= 1) { a.flipT = -1; a.jump.rotation.x = 0; } }
  if (a.crackT > 0 && (a.crackT -= dt) <= 0) a.ct = 0;
}

/* ---- Sterne sammeln ---- */
const stars = [];
{ const geo = starGeo(); geo.scale(.5, .5, .5);
  const sm = new THREE.MeshStandardMaterial({ color: '#ffd23f', emissive: '#ffae00', emissiveIntensity: .7, roughness: .25, metalness: .5 });
  const star = (x, y, z, big) => { const m = add(geo, sm, x, y, z); if (big) m.scale.setScalar(2); stars.push({ m, x, y, z, big, ph: rand(0, 6) }); };
  for (const q of ZONES) for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + q.x, r = q.r * (q.id === 'beach' ? .82 : q.id === 'laden' ? .95 : .6); star(q.x + Math.cos(a) * r, 1.1, q.z + Math.sin(a) * r); }
  for (const o of obby) star(o.x, o.top + 1.2, o.z);
  star(Z.berg.x, Z.berg.summit + 1.8, Z.berg.z, true);
  for (const c of castles) star(c.x, 3, c.z);
  star(tramp.x, 4.6, tramp.z); star(Z.candy.cake.x, 4.4, Z.candy.cake.z, true);
  for (const p of platforms) if (p.mesh) star(p.x, p.top + 3, p.z);
  star(water.x, 1.3, water.z); star(slide.x + .58, slide.H + 1.3, slide.z); star(Z.rummel.x - 3.2, 1.5, Z.rummel.z + 3.6); star(shop.dx, 1.1, shop.dz);
}
let got = 0, found = 1;

/* ---- Anzeige im Spiel ---- */
const ui = (cls, html) => { const d = document.createElement('div'); d.className = cls + ' keep'; d.innerHTML = html; world.append(d); return d; };
const ghud = ui('ghud', `<div class="g-card"><span>Du bist</span><b id="gMe"></b><button id="gSwap" title="Taste C">Wechseln</button><button id="gBuy">Ansehen</button></div>
<div class="g-stats"><span>⭐ <b id="gStars">0</b> / ${stars.length}</span><span>📍 <b id="gPlaces">1</b> / ${ZONES.length}</span></div>`);
const banner = ui('g-banner', ''), help = ui('g-help', '<b>Klick ins Spiel!</b> WASD oder Pfeile: laufen · Leertaste: springen (2×) · E: mitmachen · Q: knacken · Maus ziehen: umsehen');
const joyEl = ui('g-joy', '<i></i>');
const btns = ui('g-btns', '<button class="g-act" id="gAct" hidden></button><button id="gKnack" aria-label="Knacken">💥</button><button class="g-jump" id="gJump" aria-label="Springen">⬆</button>');
const hud = ui('hud', '<button class="round-btn" data-h="in" aria-label="Näher ran">+</button><button class="round-btn" data-h="out" aria-label="Weiter weg">−</button><button class="round-btn" data-h="music" aria-label="Musik an oder aus">🎵</button><button class="round-btn" data-h="full" aria-label="Vollbild">⛶</button>');
const q = id => world.querySelector('#' + id), hero = world.closest('.hero');
const paintMe = () => { q('gMe').textContent = P.p.name; };
paintMe();
let bannerT = 0;
function showBanner(txt) { banner.textContent = txt; banner.classList.add('show'); bannerT = 3; }
function wake() { if (active) return; active = true; if (!Snd.on) document.getElementById('soundBtn').click(); setTimeout(() => talk(P), 500); hero.classList.add('playing'); help.classList.add('on'); Snd.ac && Snd.ac(); }
q('gSwap').onclick = () => { if (P.state !== 'player') return; wake(); setPlayer(PRODUCTS[(PRODUCTS.indexOf(P.p) + 1) % PRODUCTS.length]); paintMe(); Snd.pop(); burstAt(P.root, .8, 12); say(P, 'Tadaa!'); };
q('gBuy').onclick = () => { Snd.squish(); location.hash = '#/squishy/' + P.p.id; };
q('gKnack').onclick = () => { wake(); knack(); };
q('gJump').addEventListener('pointerdown', e => { e.preventDefault(); wake(); jumpQ = true; joy.jump = true; });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) q('gJump').addEventListener(ev, () => { joy.jump = false; });
let action = null;
q('gAct').onclick = () => { wake(); doAction(); };
hud.onclick = e => {
  const b = e.target.closest('[data-h]'); if (!b) return; const h = b.dataset.h; Snd.pop();
  if (h === 'in') cam.r = clamp(cam.r - 2.5, 5, 22); if (h === 'out') cam.r = clamp(cam.r + 2.5, 5, 22);
  if (h === 'music') { music = !music; b.classList.toggle('off', !music); toast(music ? 'Musik an' : 'Musik aus'); }
  if (h === 'full') { if (document.fullscreenElement) document.exitFullscreen(); else if (hero.requestFullscreen) hero.requestFullscreen().then(() => { try { const l = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); if (l && l.catch) l.catch(() => {}); } catch {} }).catch(() => {}); else toast('Dreh dein Handy quer 📱'); }
};
{ let id = null;
  const set = e => { const r = joyEl.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2, d = Math.hypot(dx, dy) || 1, m = Math.min(1, d / 46);
    joy.x = dx / d * m; joy.y = dy / d * m; joyEl.firstChild.style.transform = `translate(${joy.x * 34}px,${joy.y * 34}px)`; };
  joyEl.addEventListener('pointerdown', e => { e.preventDefault(); wake(); id = e.pointerId; joyEl.setPointerCapture(id); set(e); });
  joyEl.addEventListener('pointermove', e => { if (e.pointerId === id) set(e); });
  const end = e => { if (e.pointerId !== id) return; id = null; joy.x = joy.y = 0; joyEl.firstChild.style.transform = ''; };
  joyEl.addEventListener('pointerup', end); joyEl.addEventListener('pointercancel', end); }
const GAME_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'e', 'q', 'c']);
addEventListener('keydown', e => {
  if (!active || MS.isOpen() || MS.panelOpen || !vis || e.metaKey || e.ctrlKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  const k = e.key.toLowerCase(); if (!GAME_KEYS.has(k)) return; e.preventDefault();
  if (!e.repeat) { if (k === ' ') jumpQ = true; if (k === 'e') doAction(); if (k === 'q') knack(); if (k === 'c') q('gSwap').click(); }
  keys[k] = true;
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
document.addEventListener('pointerdown', e => { if (!world.contains(e.target)) { active = false; help.classList.remove('on'); for (const k in keys) keys[k] = false; } });

/* Squishys reden mit dir: Sprechblase und echte Stimme */
let talkN = 0, talkT = 4;
function talk(a) { const t = talkN++ % 2 ? 'Crunch mich!' : 'Spiel mit mir!'; say(a, t); a.bt = 2.6; Snd.say(t); talkT = rand(6, 10); }
function doAction() {
  if (action && action.k === 'off') { P.t = Math.min(P.t, 0); return; }
  if (!action || P.state !== 'player') return; Snd.pop(); if (action.fn) { action.fn(); return; }
  if (action.p) { MS.panel(action.p); active = false; help.classList.remove('on'); for (const k in keys) keys[k] = false; }
  if (action.k === 'slide' && !slide.busy) { quest('slide'); slide.busy = P; P.state = 'slide'; P.ph = 0; P.t = 0; P.z = slide.z; P.x = slide.x - .45; P.y = 0; P.headT = Math.PI / 2; P.jump.position.y = P.cy; }
  if (action.k === 'swing') { const s = action.seat; if (s.rider) return; quest('swing'); s.rider = P; P.seat = s; P.state = 'mount'; P.headT = 0; P.jump.position.y = P.cy; leap(P, swing.x + s.off, swing.z, 6.5, .98); }
}
/* Was rund um dich passiert: Sterne, Orte, Mitmach-Knopf, Squishys begrüßen */
function playerWorld(dt) {
  P.root.getWorldPosition(V); const px = V.x, py = V.y, pz = V.z;
  for (const s of stars) {
    if (s.got) continue;
    s.m.rotation.y += dt * 2; s.m.position.y = s.y + Math.sin(time * 2 + s.ph) * .15;
    if (Math.hypot(px - s.x, py + .7 - s.y, pz - s.z) < (s.big ? 1.9 : 1.35)) {
      s.got = true; scene.remove(s.m); got += s.big ? 1 : 1; q('gStars').textContent = got; sfx.star(); burstAt(P.root, 1, s.big ? 26 : 8, ['⭐', '✨']); onStar(s);
      if (s.big) showBanner('🌟 Riesen-Stern gefunden!');
      if (got === stars.length) { showBanner('🏆 Alle Sterne gesammelt! Du bist Squishy-Meister!'); Snd.yay(); burstAt(P.root, 1, 60); }
    }
  }
  for (const z of ZONES) if (!z.found && Math.hypot(px - z.x, pz - z.z) < z.r) {
    z.found = true; found++; q('gPlaces').textContent = found; showBanner(`${z.icon} ${z.name} entdeckt!`); Snd.yay(); earn(20); burstAt(P.root, 1, 24);
    if (found === ZONES.length) setTimeout(() => showBanner('🗺️ Alle Orte entdeckt! Super Entdecker!'), 3200);
  }
  if (bannerT > 0 && (bannerT -= dt) <= 0) banner.classList.remove('show');
  if (active && (talkT -= dt) <= 0) {            // ab und zu ruft dich das Squishy, das am nächsten steht
    let best = null, bd = 12; for (const a of actors) { const d = Math.hypot(a.x - px, a.z - pz); if (d < bd && FREE[a.state]) { bd = d; best = a; } }
    if (best) talk(best); else talkT = 2;
  }
  let act = null;
  if (P.state === 'player') {
    if ((act = rideAct(px, pz))) { /* Fahrgeschäft hat Vorrang */ }
    else if (Math.hypot(px - shop.dx, pz - shop.dz) < 2.2) act = { k: 'shop', t: '🏪 In den Laden gehen', fn: () => goArea('laden') };
    else if (!slide.busy && Math.hypot(px - (slide.x - .7), pz - slide.z) < 1.7) act = { k: 'slide', t: '🛝 Rutschen!' };
    else if (Math.hypot(px - Z.rummel.x, pz - Z.rummel.z) < Z.rummel.r * .8) act = { k: 'spiel', p: 'spiel', t: '🎮 Spielhalle' };
    else if (Math.hypot(px - Z.candy.x, pz - Z.candy.z) < Z.candy.r * .8) act = { k: 'box', p: 'box', t: '🎁 Überraschungs-Box' };
    else if (Math.hypot(px - Z.berg.x, pz - Z.berg.z) < 3 && P.y > 6) act = { k: 'crack', p: 'crack', t: '💥 So crackt\'s' };
    else for (const s of seats) if (!s.rider && Math.hypot(px - swing.x - s.off, pz - swing.z) < 2.1) { act = { k: 'swing', t: '🪢 Schaukeln!', seat: s }; break; }
    for (const a of actors) {
      if (!FREE[a.state]) continue; const dx = a.x - px, dz = a.z - pz, d = Math.hypot(dx, dz);
      if (d < 1.3 && d > .001) { a.x += dx / d * (1.3 - d); a.z += dz / d * (1.3 - d); if (a.cool <= 0 && !a.air) { a.cool = 4; onBump(a); talk(a); a.state = 'idle'; a.t = 1; leap(a, a.x, a.z, 6, 0); Snd.squish(); } }
    }
  } else if (P.state === 'swing') act = { k: 'off', t: 'Leertaste: abspringen' };
  if (RIDE.on) act = RIDE.act;
  if (!act && P.state === 'player' && !RIDE.on) act = extraAct(px, pz);
  if ((act && act.t) !== (action && action.t)) { const b = q('gAct'); b.hidden = !act; if (act) b.textContent = act.t + (act.k === 'off' ? '' : '  (E)'); }
  action = act;
}

/* ================= Kamera folgt dir, ziehen zum Umsehen ================= */
const cam = { az: 0, el: .36, r: 10.5 }, tgt = new THREE.Vector3(0, 1.5, 10), SUN_OFF = new THREE.Vector3(14, 22, 9);
function placeCamera(dt) {
  if (ENV.fp) return fpCam(dt);
  P.root.getWorldPosition(V); V.y += 1.5; tgt.lerp(V, Math.min(1, dt * 7));
  const r = cam.r * (camera.aspect < 1 ? 1.2 : 1);
  camera.position.set(tgt.x + r * Math.sin(cam.az) * Math.cos(cam.el), Math.max(.5, tgt.y + r * Math.sin(cam.el)), tgt.z + r * Math.cos(cam.az) * Math.cos(cam.el));
  camera.lookAt(tgt);
  sunLight.target.position.copy(tgt); sunLight.position.copy(tgt).add(SUN_OFF);
}
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
function hit(e) {
  const r = canvas.getBoundingClientRect(); mouse.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(mouse, camera);
  for (const h of ray.intersectObjects([...actors.map(a => a.root), ...balloons.map(b => b.g), sun.disc, ground], true)) {
    let o = h.object; while (o && !o.userData.kind) o = o.parent;
    if (o) return { kind: o.userData.kind, o, point: h.point };
  }
  return null;
}
let down = null, hover = null;
canvas.addEventListener('pointerdown', e => { wake(); if (down) return; if (e.pointerType === 'touch') e.preventDefault(); down = { id: e.pointerId, x: e.clientX, y: e.clientY, az: cam.az, el: cam.el, drag: false }; try { canvas.setPointerCapture(e.pointerId); } catch {} });
canvas.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
canvas.addEventListener('pointermove', e => {
  if (down) {
    if (e.pointerId !== down.id) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (!down.drag && Math.hypot(dx, dy) > 7) { down.drag = true; world.classList.add('dragging'); }
    if (down.drag) { cam.az = down.az - dx * .006; cam.el = clamp(down.el + dy * .004, ENV.fp ? -.95 : .06, 1.2); }
    return;
  }
  const h = hit(e); hover = h && h.kind === 'actor' ? h.o.userData.actor : null;
  canvas.style.cursor = h && (h.kind === 'actor' || h.kind === 'balloon' || h.kind === 'sun') ? 'pointer' : '';
});
canvas.addEventListener('pointerleave', () => { hover = null; });
const endDrag = e => {
  if (!down || e.pointerId !== down.id) return; const d = down; down = null; world.classList.remove('dragging');
  if (d.drag || e.type === 'pointercancel') return;
  const h = hit(e); if (!h) return;
  if (h.kind === 'actor') { Snd.squish(); Snd.say('Crunch mich!'); location.hash = '#/squishy/' + h.o.userData.actor.p.id; }
  else if (h.kind === 'balloon') popBalloon(h.o.userData.b);
  else if (h.kind === 'sun') {
    sun.pop = 1; Snd.yay(); burstAt(P.root, 1.5, 16, ['☀️', '✨', '🌟']);
    for (const a of actors) if (FREE[a.state] && !a.air) { a.state = 'idle'; a.t = 1.4; leap(a, a.x, a.z, rand(6, 9), 0); if (Math.random() < .45) say(a, pick(['Sonne!', 'Schön warm!', 'Juhu!'])); }
  } else if (h.kind === 'ground' && Math.hypot(h.point.x, h.point.z) < WORLD_R) dropCookie(h.point.x, h.point.z);
};
canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
const zoneLbl = ZONES.map(z => { const d = lbl('sign'); d.textContent = `${z.icon} ${z.name}`; return d; });
const NOTES = [523, 659, 784, 659, 880, 784, 659, 587, 523, 587, 659, 784, 1047, 880, 784, 659];
let noteI = 0;
setInterval(() => { if (!active || !music || !vis || document.hidden || MS.isOpen() || !Snd.on) return; const f = NOTES[noteI++ % NOTES.length]; Snd.tone(f, f, .3, 'triangle', .028); if (noteI % 4 === 1) Snd.tone(f / 4, f / 4, .5, 'sine', .04); }, 290);


/* ================= Kaufseite: das Squishy als 3D-Körper auf der Bühne ================= */
const S3 = { el: null, m: null, s: 1, sv: 0, co: 0, w: 0, t: 0 };
{ S3.canvas = document.createElement('canvas'); S3.canvas.className = 'stage-gl';
  S3.r = new THREE.WebGLRenderer({ canvas: S3.canvas, antialias: true, alpha: true });
  S3.r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); S3.r.shadowMap.enabled = true; S3.r.shadowMap.type = THREE.PCFSoftShadowMap;
  S3.scene = new THREE.Scene(); S3.cam = new THREE.PerspectiveCamera(30, 1, .1, 50);
  S3.scene.add(new THREE.HemisphereLight('#ffffff', '#ffe9a8', 1.25));
  const key = new THREE.DirectionalLight('#ffffff', 2.8); key.position.set(3, 6, 4.5); key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: 1, far: 20 }); key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -.0006; key.shadow.normalBias = .03;
  const rim = new THREE.DirectionalLight('#fff3c4', 1.4); rim.position.set(-4, 3, -4);
  S3.scene.add(key, rim);
  S3.podMat = glossy('#ffffff', { roughness: .5 });
  add(new THREE.CylinderGeometry(1.2, 1.28, .2, 56), S3.podMat, 0, -.1, 0, S3.scene);
  add(new THREE.CylinderGeometry(1.34, 1.4, .1, 56), soft(INK), 0, -.25, 0, S3.scene, false); }
function freeSquishy(m) {
  m.root.removeFromParent();
  m.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
}
function stageFrame(dt) {
  const st = MS.stage(); if (!st || !st.el) return;
  if (S3.el !== st.el) {                       // neue Kaufseite: Squishy austauschen
    if (S3.m) freeSquishy(S3.m);
    S3.el = st.el; S3.m = makeSquishy(st.p); S3.m.root.scale.setScalar(1.3); S3.scene.add(S3.m.root);
    S3.podMat.color.set(st.p.color).lerp(new THREE.Color('#ffffff'), .6);
    Object.assign(S3, { s: 1, sv: 0, co: 0, w: 0 });
    st.el.insertBefore(S3.canvas, st.sq); st.el.classList.add('has3d');
  }
  const w = st.el.clientWidth; if (w && w !== S3.w) { S3.w = w; S3.r.setSize(w, w, false); }
  const m = S3.m, cl = st.sq.classList, squeeze = cl.contains('squeezing'), cracked = cl.contains('cracked');
  S3.t += dt;
  // Drücken: zusammenquetschen und beim Loslassen nachfedern
  const want = squeeze ? .6 : 1 + Math.sin(S3.t * 2.2) * .015;
  S3.sv += ((want - S3.s) * 260 - S3.sv * 13) * dt; S3.s = clamp(S3.s + S3.sv * dt, .45, 1.45);
  const k = 1 / Math.sqrt(S3.s); m.squash.scale.set(k, S3.s, k);
  const sq = squeeze ? .25 : 1; for (const e of m.eyes) e.scale.y = sq;
  if (m.shellMat) { S3.co += ((cracked ? 1 : 0) - S3.co) * Math.min(1, dt * (cracked ? 9 : 2.5)); m.shellMat.opacity = S3.co; for (const sh of m.shells) sh.visible = S3.co > .02; }
  m.root.rotation.y = st.st.angle * Math.PI / 180;
  const el = (10 + (cl.contains('tilt') ? 58 : st.st.pitch || 0)) * Math.PI / 180;
  S3.el2 = (S3.el2 ?? el) + (el - (S3.el2 ?? el)) * Math.min(1, dt * 9);
  S3.cam.position.set(0, .82 + Math.sin(S3.el2) * 5.6, Math.cos(S3.el2) * 5.6); S3.cam.lookAt(0, .82, 0);
  S3.r.render(S3.scene, S3.cam);
}

/* ================= Start ================= */
MS.stop2d(); world.classList.add('is3d'); world.prepend(canvas); MS.gameMode();
/* ================= Mehr Spiel: Trampolin-Park, Kombos, Münzen, Level, Aufgaben, Welten, Modi ================= */
const store2 = { get() { try { return JSON.parse(localStorage.getItem('ms_game')) || {}; } catch { return {}; } }, set(v) { try { localStorage.setItem('ms_game', JSON.stringify(v)); } catch {} } };
const SAVE = Object.assign({ coins: 0, best: {}, world: 'tag', quests: null, qn: 3 }, store2.get());
const LEVELS = [0, 40, 120, 250, 450, 700, 1000];
for (let i = 7; i < 50; i++) LEVELS.push(LEVELS[i - 1] + 300 + (i - 6) * 60);
const PRIZES = [null, null, ['✨', 'Glitzer-Spur', 'Beim Laufen fliegen Funken.'], ['🦘', 'Dreifach-Sprung', 'Du kannst 3× in der Luft springen.'], ['👑', 'Goldene Krone', 'Dein Squishy trägt eine Krone.'], ['⚡', 'Turbo-Lauf', 'Du läufst viel schneller.'], ['🌈', 'Regenbogen-Spur', 'Deine Spur leuchtet in allen Farben.'], ['🏆', 'Squishy-Meister', 'Riesen-Feuerwerk bei jeder Kombo.']];
const levelOf = c => LEVELS.filter(v => v <= c).length;
if (SAVE.xp == null) SAVE.xp = SAVE.coins;
let lvl = levelOf(SAVE.xp), maxJumps = 2;

/* ---- Funken in 3D ---- */
const FXN = 420, fxPos = new Float32Array(FXN * 3).fill(-999), fxCol = new Float32Array(FXN * 3), fxV = new Float32Array(FXN * 3), fxL = new Float32Array(FXN);
let fxI = 0;
const dotTex = (() => { const c = cv(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, '#fff'); gr.addColorStop(.45, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return tex(c); })();
const fxGeo = new THREE.BufferGeometry(); fxGeo.setAttribute('position', new THREE.BufferAttribute(fxPos, 3)); fxGeo.setAttribute('color', new THREE.BufferAttribute(fxCol, 3));
const fxPts = new THREE.Points(fxGeo, new THREE.PointsMaterial({ size: .42, map: dotTex, vertexColors: true, transparent: true, depthWrite: false, fog: false })); fxPts.frustumCulled = false; scene.add(fxPts);
const tmpC = new THREE.Color();
function puff(x, y, z, n, cols, sp = 4, up = 5) {
  for (let i = 0; i < n; i++) { const k = fxI++ % FXN, a = rand(0, TAU), s = rand(.3, 1) * sp;
    fxPos[k * 3] = x; fxPos[k * 3 + 1] = y; fxPos[k * 3 + 2] = z; fxV[k * 3] = Math.cos(a) * s; fxV[k * 3 + 1] = rand(.3, 1) * up; fxV[k * 3 + 2] = Math.sin(a) * s; fxL[k] = rand(.5, 1.1);
    tmpC.set(pick(cols)); fxCol[k * 3] = tmpC.r; fxCol[k * 3 + 1] = tmpC.g; fxCol[k * 3 + 2] = tmpC.b; }
}
/* ---- Ringe, die beim Hüpfen aufgehen ---- */
const rings = []; let ringI = 0;
for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(.82, 1, 40), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, fog: false })); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); rings.push({ m, t: 1 }); }
function ringAt(x, y, z, col, big = 1) { const r = rings[ringI++ % rings.length]; r.m.position.set(x, y, z); r.m.material.color.set(col); r.t = 0; r.big = big; r.m.visible = true; }
/* ---- Zahlen, die hochfliegen ---- */
function popText(txt, cls = '') { if (!toScreen(P.root, 2.3, P2)) return; const d = document.createElement('div'); d.className = 'g-pop keep ' + cls; d.textContent = txt; d.style.left = P2.x + rand(-30, 30) + 'px'; d.style.top = P2.y + 'px'; world.append(d); setTimeout(() => d.remove(), 1100); }

/* ---- Trampolin-Park: fünf große Trampoline und Münzen in der Luft ---- */
const park = Z.park, tramps = [], airCoins = [];
function makeTramp(x, z, R, col, bounce) {
  const g = new THREE.Group(), y = .8; g.position.set(x, 0, z); scene.add(g);
  const pad = add(new THREE.TorusGeometry(R, .2, 14, 56), glossy(col), 0, y, 0, g); pad.rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(R - .1, R - .1, .03, 56), soft('#dfe6f2', { metalness: .5, roughness: .4 }), 0, y - .03, 0, g);
  const mat = add(new THREE.CylinderGeometry(R - .32, R - .32, .04, 56), soft('#1b1a28', { roughness: .85 }), 0, y, 0, g);
  const st = add(new THREE.CircleGeometry(R * .42, 5), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .55 }), 0, y + .03, 0, g, false); st.rotation.x = -Math.PI / 2;
  const metal = soft('#cfd7e6', { metalness: .7, roughness: .3 });
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8; add(new THREE.CylinderGeometry(.06, .06, y, 8), metal, Math.cos(a) * R, y / 2, Math.sin(a) * R, g); }
  const tr = { mat, st, y, dip: 0, dv: 0, x, z, R, col }; tramps.push(tr);
  plat({ type: 'cyl', x, z, r: R - .12, top: y, bounce, tr });
  return tr;
}
{ const big = makeTramp(park.x, park.z, 2.9, '#ff5fa8', 13.5);
  ['#ffd23f', '#5fb8ff', '#63dd7c', '#c58cff'].forEach((c, i) => { const a = i * TAU / 4 + .8; makeTramp(park.x + Math.cos(a) * 5.9, park.z + Math.sin(a) * 5.9, 1.75, c, 11.5); });
  const cg = new THREE.CylinderGeometry(.42, .42, .09, 24); cg.rotateX(Math.PI / 2);
  const cm = new THREE.MeshStandardMaterial({ color: '#ffd23f', emissive: '#ff9d00', emissiveIntensity: .6, metalness: .7, roughness: .25 });
  const coin = (x, y, z) => { const m = add(cg, cm, x, y, z); airCoins.push({ m, x, y, z, t: 0 }); };
  [4.2, 6.6, 9.2, 12.2, 15.5].forEach(h => coin(big.x, h, big.z));
  for (const t of tramps.slice(1)) { coin(t.x, 4, t.z); coin(t.x, 6.3, t.z); coin((t.x + big.x) / 2, 5.2, (t.z + big.z) / 2); }
  /* Fahnen am Eingang */
  for (const s of [-1, 1]) { const a = Math.atan2(-park.x, -park.z), px = park.x + Math.sin(a) * 8.6 + Math.cos(a) * s * 2.2, pz = park.z + Math.cos(a) * 8.6 - Math.sin(a) * s * 2.2;
    add(new THREE.CylinderGeometry(.08, .08, 4.6, 10), soft('#ffffff'), px, 2.3, pz); const f = add(new THREE.PlaneGeometry(1.3, .8), new THREE.MeshStandardMaterial({ color: s < 0 ? '#ff5fa8' : '#ffd23f', side: THREE.DoubleSide }), px + .7, 4.1, pz); movers.push(t => { f.rotation.y = Math.sin(t * 3 + s) * .35; }); }
}

/* ---- Krone als Belohnung ---- */
const crown = new THREE.Group();
{ const gold = new THREE.MeshStandardMaterial({ color: '#ffd23f', metalness: .85, roughness: .22, emissive: '#b97a00', emissiveIntensity: .35 });
  add(new THREE.CylinderGeometry(.26, .23, .16, 20, 1, true), gold, 0, 0, 0, crown).material.side = THREE.DoubleSide;
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6; add(new THREE.ConeGeometry(.07, .2, 8), gold, Math.cos(a) * .245, .17, Math.sin(a) * .245, crown); add(new THREE.SphereGeometry(.04, 8, 6), glossy(i % 2 ? '#ff5fa8' : '#5fb8ff'), Math.cos(a) * .245, .29, Math.sin(a) * .245, crown); } }
function dress() { if (P.wear) P.wear(); }
P.preSet = () => { if (P.jump) for (const c of [...P.jump.children]) if (c.isGroup && c.userData.hat) P.jump.remove(c); }; P.onSet = dress;
function applyPrizes() { maxJumps = lvl >= 3 ? 3 : 2; P.turbo = lvl >= 5 ? 1.28 : 1; dress(); }

/* ---- Münzen, Level, Aufgaben ---- */
const QUESTS = [['star', 5, 'Sammle 5 Sterne', 20], ['bounce', 15, 'Hüpfe 15× auf Trampolin oder Hüpfburg', 25], ['combo', 5, 'Schaffe eine 5er-Kombo', 30], ['knack', 5, 'Knacke 5× (Taste Q)', 15], ['bump', 4, 'Begrüße 4 Squishys', 20],
  ['coin', 6, 'Fang 6 Münzen im Trampolin-Park', 30], ['slide', 1, 'Rutsche einmal', 15], ['mode', 1, 'Spiele einen Spiel-Modus', 30], ['star', 15, 'Sammle 15 Sterne', 40], ['swing', 1, 'Schaukle einmal', 15], ['combo', 10, 'Schaffe eine 10er-Kombo', 60], ['bounce', 40, 'Hüpfe 40×', 40]];
if (!Array.isArray(SAVE.quests) || SAVE.quests.some(m => !QUESTS[m.i])) SAVE.quests = [{ i: 0, p: 0 }, { i: 1, p: 0 }, { i: 2, p: 0 }];
const questBox = ui('g-quests', ''), lvBox = document.createElement('div');
lvBox.className = 'g-stats g-lv'; lvBox.innerHTML = '<span>🪙 <b id="gCoins">0</b></span><span>Level <b id="gLv">1</b></span><i class="g-bar"><i id="gBar"></i></i>'; ghud.append(lvBox);
const rowBox = document.createElement('div'); rowBox.className = 'g-row'; rowBox.innerHTML = '<button data-o="mode">🎮 Modus</button><button data-o="world">🌍 Welt</button><button data-o="fashion">👗 Outfit</button><button data-o="book">👤 Profil</button>'; ghud.append(rowBox);
function paintGame() {
  q('gCoins').textContent = SAVE.coins; q('gLv').textContent = lvl;
  const a = LEVELS[lvl - 1], b = LEVELS[lvl]; q('gBar').style.width = (b ? clamp((SAVE.xp - a) / (b - a), 0, 1) * 100 : 100) + '%';
  questBox.innerHTML = '<h4>Aufgaben</h4>' + SAVE.quests.map(m => { const d = QUESTS[m.i]; return `<p><span>${d[2]}</span><b>${Math.min(m.p, d[1])}/${d[1]} · ${d[3]} 🪙</b><i><i style="width:${Math.min(1, m.p / d[1]) * 100}%"></i></i></p>`; }).join('');
}
let saveT = 0;
function earn(n, quiet) {
  if (n <= 0) return; SAVE.coins += n; SAVE.xp += n; saveT = .6; if (!quiet) popText('+' + n + ' 🪙');
  const nl = levelOf(SAVE.xp);
  if (nl > lvl) { lvl = nl; const pz = PRIZES[lvl]; applyPrizes(); showBanner(`🎉 Level ${lvl}!` + (pz ? ` Neu: ${pz[0]} ${pz[1]}` : '')); Snd.yay(); burstAt(P.root, 1, 50); puff(P.x, P.y + 1, P.z, 80, COLORS, 7, 9); }
  paintGame();
}
function quest(type, v = 1, isMax) {
  stat(type, v, isMax); dquest(type, v, isMax);
  let ch = false;
  for (const m of SAVE.quests) { const d = QUESTS[m.i]; if (d[0] !== type || m.p >= d[1]) continue; m.p = isMax ? Math.max(m.p, v) : m.p + v; ch = true;
    if (m.p >= d[1]) { const done = d; setTimeout(() => { showBanner(`✅ Geschafft: ${done[2]}!`); Snd.yay(); earn(done[3]); }, 500);
      setTimeout(() => { let n = SAVE.qn; while (SAVE.quests.some(o => o.i === n % QUESTS.length)) n++; m.i = n % QUESTS.length; m.p = 0; SAVE.qn = n + 1; saveT = .1; paintGame(); }, 2600); } }
  if (ch) { saveT = .6; paintGame(); }
}

/* ---- Trampolin: Kombos mit Effekten ---- */
let fovKick = 0; P.combo = 0;
function comboBoost() { return 1 + Math.min(P.combo, 9) * .075; }
function onBounce(a, p) {
  const c = ++P.combo, pts = Math.min(c, 10), col = p.tr ? p.tr.col : pick(COLORS);
  if (p.tr) p.tr.dv += 5 + Math.min(c, 8) * .6;
  ringAt(a.x, p.top + .08, a.z, col, 1 + Math.min(c, 8) * .18); if (c >= 3) ringAt(a.x, p.top + .1, a.z, '#ffffff', .6);
  puff(a.x, p.top + .2, a.z, 10 + Math.min(c, 10) * 3, c >= 5 ? COLORS : [col, '#ffffff', '#ffd23f'], 3 + c * .25, 5 + c * .5);
  Snd.tone(380 * (1 + Math.min(c, 12) * .09), 760 * (1 + Math.min(c, 12) * .09), .16, 'triangle', .1);
  fovKick = Math.min(9, 2 + c); if (c >= 2 && a.flipT < 0) a.flipT = 0;
  earn(pts, true); popText(c >= 2 ? `${c}× Kombo  +${pts} 🪙` : `+${pts} 🪙`, c >= 5 ? 'hot' : '');
  if (c === 5 || c === 10 || (c > 10 && c % 10 === 0)) { showBanner(c >= 10 ? `🔥 ${c}er-Kombo! Wahnsinn!` : '⚡ 5er-Kombo! Super!'); Snd.yay(); burstAt(a.root, 1, lvl >= 7 ? 70 : 30); puff(a.x, a.y + 1, a.z, lvl >= 7 ? 140 : 60, COLORS, 8, 10); earn(c, true); }
  quest('bounce'); quest('combo', c, true);
  if (mode.id === 'tramp') addScore(c);
}
function onLandP() { if (P.combo >= 3) popText(`Kombo vorbei: ${P.combo}×`); P.combo = 0; }
function onBump(a) { earn(2, true); collect(a.p.id); quest('bump'); if (mode.id === 'fang') { addScore(1); a.cool = 1.4; puff(a.x, 1, a.z, 16, COLORS); } }
function onStar(s) { earn(s.big ? 25 : 5); quest('star'); puff(s.x, s.y, s.z, s.big ? 50 : 18, ['#ffd23f', '#fff6c2', '#ffae00'], 4, 5); if (mode.id === 'stars') addScore(s.big ? 3 : 1); }

/* ---- Welten: gleiche Orte, anderes Wetter und Licht ---- */
const dome = scene.children.find(c => c.geometry && c.geometry.parameters && c.geometry.parameters.radius === 420), hemi = scene.children.find(c => c.isHemisphereLight), grass = scene.children.find(c => c.isInstancedMesh);
const greenTex = ground.material.map, snowTex = noiseTex('#f4f9ff', ['#e3eefb', '#ffffff', '#d5e4f5'], 900, 30, 9);
const WORLDS = {
  tag: { n: 'Sonnentag', i: '☀️', sky: ['#1d7fe8', '#4aa9f5', '#a9dcfb', '#e9f6ff', '#bfe3b4', '#6fbf73'], fog: ['#dff0fb', 60, 260], hemi: ['#ffffff', '#7fd68a', .75], sun: ['#fff0c2', 3.1], disc: '#ffffff', cl: .35 },
  abend: { n: 'Abendrot', i: '🌅', sky: ['#33266f', '#a84a8c', '#ff8f5a', '#ffd9a0', '#c9a884', '#7fa86c'], fog: ['#ffc7a0', 55, 240], hemi: ['#ffd0b8', '#7f9a70', .62], sun: ['#ff9148', 2.5], disc: '#ffb070', cl: .2 },
  nacht: { n: 'Sternennacht', i: '🌙', sky: ['#040720', '#0b1242', '#1a2866', '#2f3d7c', '#24402f', '#1c3628'], fog: ['#131b44', 45, 210], hemi: ['#93a8ff', '#2a4460', .5], sun: ['#aac2ff', 1.25], disc: '#dfe6ff', cl: .05, night: true },
  winter: { n: 'Winterland', i: '❄️', sky: ['#5f9bd6', '#9cc5ee', '#d6e8f9', '#f4faff', '#e9f1f9', '#dfe9f2'], fog: ['#eef5fb', 40, 200], hemi: ['#ffffff', '#cfe0f0', .95], sun: ['#ffffff', 2.3], disc: '#ffffff', cl: .45, snow: true }
};
const skyPts = (() => { const n = 700, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = rand(0, TAU), e = rand(.08, 1.5), r = 390; p[i * 3] = Math.cos(a) * Math.cos(e) * r; p[i * 3 + 1] = Math.sin(e) * r; p[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.6, map: dotTex, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false, color: '#fff' })); m.visible = false; scene.add(m); return m; })();
const AIRN = 700, airPos = new Float32Array(AIRN * 3), airPh = new Float32Array(AIRN);
for (let i = 0; i < AIRN; i++) { airPos[i * 3] = rand(-22, 22); airPos[i * 3 + 1] = rand(0, 18); airPos[i * 3 + 2] = rand(-22, 22); airPh[i] = rand(0, 6); }
const airGeo = new THREE.BufferGeometry(); airGeo.setAttribute('position', new THREE.BufferAttribute(airPos, 3));
const airPts = new THREE.Points(airGeo, new THREE.PointsMaterial({ size: .22, map: dotTex, transparent: true, depthWrite: false, color: '#fff', fog: false })); airPts.frustumCulled = false; airPts.visible = false; scene.add(airPts);
let wcur = WORLDS.tag;
function setWorld(id, quiet) {
  if (ENV.id !== 'hub') { SAVE.world = WORLDS[id] ? id : 'tag'; return goArea('hub'); }
  const w = WORLDS[id] || WORLDS.tag; wcur = w; SAVE.world = WORLDS[id] ? id : 'tag'; saveT = .2;
  const c = dome.material.map.image, g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, c.height); [0, .3, .46, .5, .53, 1].forEach((s, i) => gr.addColorStop(s, w.sky[i])); g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height); dome.material.map.needsUpdate = true;
  scene.fog.color.set(w.fog[0]); scene.fog.near = w.fog[1]; scene.fog.far = w.fog[2];
  hemi.color.set(w.hemi[0]); hemi.groundColor.set(w.hemi[1]); hemi.intensity = w.hemi[2]; sunLight.color.set(w.sun[0]); sunLight.intensity = w.sun[1];
  ground.material.map = w.snow ? snowTex : greenTex; ground.material.needsUpdate = true; if (grass) grass.visible = !w.snow;
  sun.disc.material.color.set(w.disc); sun.rays.visible = !w.night; skyPts.visible = !!w.night;
  for (const cl of clouds) cl.g.children[0].material.emissiveIntensity = w.cl;
  airPts.visible = !!(w.snow || w.night); airPts.material.color.set(w.night ? '#fff27a' : '#ffffff'); airPts.material.size = w.night ? .3 : .22;
  if (!quiet) { showBanner(`${w.i} ${w.n}`); Snd.yay(); }
}

/* ---- Spiel-Modi mit Zeit und Punkten ---- */
const MODES = {
  free: { n: 'Freies Spielen', i: '🌈', d: 'Lauf herum, wie du willst. Ohne Zeit.' },
  stars: { n: 'Sternen-Jagd', i: '⭐', d: 'Alle Sterne sind wieder da. Wie viele schaffst du in 60 Sekunden?', T: 60, mul: 3 },
  tramp: { n: 'Trampolin-Meister', i: '🤸', d: 'Hüpf im Trampolin-Park. Lange Kombos bringen viele Punkte! 45 Sekunden.', T: 45, mul: 1 },
  fang: { n: 'Fang die Squishys', i: '🏃', d: 'Stups in 45 Sekunden so viele Squishys an, wie du kannst.', T: 45, mul: 4 }
};
const mode = { id: 'free', t: 0, score: 0 };
const modeBar = ui('g-mode', '<b id="gmName"></b><span>⏱ <b id="gmTime">0</b></span><span>Punkte <b id="gmScore">0</b></span><button id="gmStop">Beenden</button>');
const pickBox = ui('g-pick', ''); pickBox.hidden = true;
function addScore(n) { mode.score += n; q('gmScore').textContent = mode.score; const s = q('gmScore'); s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump'); }
function startMode(id) {
  closePick(); wake(); if (ENV.id !== 'hub') goArea('hub', true); const m = MODES[id];
  if (id === 'free') { mode.id = 'free'; modeBar.classList.remove('on'); showBanner('🌈 Freies Spielen'); return; }
  mode.id = id; mode.t = m.T; mode.score = 0; mode.warn = 6; P.combo = 0; q('gmName').textContent = m.i + ' ' + m.n; q('gmScore').textContent = 0; q('gmTime').textContent = m.T; modeBar.classList.add('on');
  if (id === 'stars') { for (const s of stars) if (s.got) { s.got = false; scene.add(s.m); } got = 0; q('gStars').textContent = 0; }
  if (id === 'tramp' && P.state === 'player') { P.x = park.x; P.z = park.z + 6.4; P.y = 0; P.vx = P.vy = P.vz = 0; P.grounded = true; cam.az = 0; }
  showBanner(`${m.i} ${m.n}: Los geht's!`); Snd.yay(); quest('mode');
}
function endMode(stopped) {
  const id = mode.id, m = MODES[id]; if (id === 'free') return; mode.id = 'free'; modeBar.classList.remove('on');
  if (stopped) { showBanner('Modus beendet'); return; }
  const best = SAVE.best[id] || 0, rec = mode.score > best, win = mode.score * m.mul; if (rec) SAVE.best[id] = mode.score; saveT = .1;
  Snd.yay(); burstAt(P.root, 1, rec ? 70 : 30); puff(P.x, P.y + 1, P.z, 90, COLORS, 7, 9); earn(win, true);
  openPick('end', `<div class="g-end"><div class="g-big">${m.i}</div><h3>${m.n} vorbei!</h3><p class="g-score">${mode.score} Punkte</p><p>${rec ? '🏆 Neuer Rekord!' : 'Dein Rekord: ' + best}</p><p class="g-win">+${win} 🪙</p><div class="g-two"><button data-m="${id}">Nochmal!</button><button data-x="1">Fertig</button></div></div>`);
}
function closePick() { pickBox.hidden = true; }
function openPick(kind, html) {
  let h = '<button class="g-x" data-x="1" aria-label="Schließen">✕</button>';
  if (kind === 'mode') h += '<h3>Wähle einen Modus</h3><div class="g-cards">' + Object.entries(MODES).map(([k, m]) => `<button data-m="${k}" class="${mode.id === k ? 'on' : ''}"><i>${m.i}</i><b>${m.n}</b><span>${m.d}</span>${m.T ? `<em>Rekord: ${SAVE.best[k] || 0}</em>` : ''}</button>`).join('') + '</div>';
  if (kind === 'world') h += '<h3>Squishy-Welt: Wetter</h3><div class="g-cards">' + Object.entries(WORLDS).map(([k, w]) => `<button data-w="${k}" class="w-${k} ${SAVE.world === k ? 'on' : ''}"><i>${w.i}</i><b>${w.n}</b></button>`).join('') + '</div>';
  if (kind === 'prize') h += `<h3>Deine Preise</h3><p class="g-sub">Sammle Münzen 🪙 mit Sternen, Kombos, Aufgaben und Modi. Du hast ${SAVE.coins} 🪙 und bist Level ${lvl}.</p><div class="g-prizes">` + PRIZES.map((p, i) => p ? `<div class="${lvl >= i ? 'on' : ''}"><i>${lvl >= i ? p[0] : '🔒'}</i><b>Level ${i}: ${p[1]}</b><span>${lvl >= i ? p[2] : 'Ab ' + LEVELS[i - 1] + ' 🪙'}</span></div>` : '').join('') + '</div>';
  if (kind === 'world') h += '<h3 class="g-h2">Abenteuer-Welten</h3><div class="g-cards">' + Object.values(AREAS).map(a => `<button data-a="${a.id}" class="${ENV.id === a.id ? 'on' : ''}"><i>${a.i}</i><b>${a.n}</b><span>${a.d}</span></button>`).join('') + '</div>';
  if (kind === 'fashion') h += styleHTML();
  if (kind === 'map') h += mapHTML();
  if (kind === 'cable') h += cableHTML();
  if (kind === 'emote') h += emoteHTML();
  if (kind === 'phone') h += phoneHTML(); if (kind === 'egg') h += eggHTML(); if (kind === 'pets') h += petsHTML(); if (kind === 'skill') h += skillHTML(); if (kind === 'fab') h += fabHTML();
  if (kind === 'book') h += bookHTML(html);
  if (kind === 'end') h += html;
  pickBox.innerHTML = '<div class="g-pick-in k-' + kind + '">' + h + '</div>'; pickBox.hidden = false; hero.classList.add('playing'); Snd.pop();
}
pickBox.onclick = e => { const b = e.target.closest('button'); if (e.target === pickBox) return closePick(); if (!b) return; if (pick2(b)) return;
  if (b.dataset.m) startMode(b.dataset.m); else if (b.dataset.w) { setWorld(b.dataset.w); closePick(); wake(); } else closePick(); };
rowBox.onclick = e => { const b = e.target.closest('button'); if (b) openPick(b.dataset.o); };
q('gmStop').onclick = () => endMode(true);

let trailT = 0, hue = 0;
function extras(dt) {
  /* Funken */
  for (let k = 0; k < FXN; k++) { if (fxL[k] <= 0) continue; fxL[k] -= dt; const j = k * 3; if (fxL[k] <= 0) { fxPos[j + 1] = -999; continue; } fxV[j + 1] -= 9 * dt; fxPos[j] += fxV[j] * dt; fxPos[j + 1] += fxV[j + 1] * dt; fxPos[j + 2] += fxV[j + 2] * dt; }
  fxGeo.attributes.position.needsUpdate = true; fxGeo.attributes.color.needsUpdate = true;
  for (const r of rings) { if (!r.m.visible) continue; r.t += dt * 1.9; if (r.t >= 1) { r.m.visible = false; continue; } const s = (.6 + r.t * 3.4) * r.big; r.m.scale.set(s, s, 1); r.m.material.opacity = (1 - r.t) * .85; }
  for (const t of tramps) { t.dv += (-t.dip * 300 - t.dv * 10) * dt; t.dip += t.dv * dt; t.mat.position.y = t.st.position.y = t.y - clamp(t.dip, -.2, .5); t.st.position.y += .03; t.st.rotation.z += dt * .6; }
  for (const c of airCoins) {
    if (c.t > 0) { if ((c.t -= dt) <= 0) c.m.visible = true; continue; }
    c.m.rotation.y += dt * 3; c.m.position.y = c.y + Math.sin(time * 2 + c.x) * .12;
    if (Math.hypot(P.x - c.x, P.y + .7 - c.y, P.z - c.z) < 1.25) { c.t = 7; c.m.visible = false; sfx.star(); earn(3); quest('coin'); puff(c.x, c.y, c.z, 16, ['#ffd23f', '#fff6c2'], 3, 4); if (mode.id === 'tramp') addScore(2); }
  }
  if (fovKick > 0 || camera.fov !== 46) { fovKick = Math.max(0, fovKick - dt * 14); camera.fov = 46 + fovKick; camera.updateProjectionMatrix(); }
  /* Spur als Belohnung */
  if (lvl >= 2 && P.state === 'player' && Math.hypot(P.vx, P.vz) > 2 && (trailT -= dt) <= 0) { trailT = .045; hue = (hue + .04) % 1; tmpC.setHSL(hue, 1, .62); puff(P.x, P.y + .15, P.z, 1, [lvl >= 6 ? '#' + tmpC.getHexString() : pick(['#ffd23f', '#ffffff', '#ffe98a'])], .6, 1.6); }
  /* Schnee oder Glühwürmchen rund um dich */
  if (airPts.visible) { const night = wcur.night, dir = wcur.bub ? -1 : 1;
    for (let i = 0; i < AIRN; i++) { const j = i * 3; if (night) { airPos[j] += Math.sin(time * .7 + airPh[i]) * dt * .6; airPos[j + 1] += Math.cos(time * .9 + airPh[i]) * dt * .4; airPos[j + 2] += Math.cos(time * .6 + airPh[i] * 2) * dt * .6; } else { airPos[j + 1] -= (1.6 + (airPh[i] % 1)) * dt * dir; airPos[j] += Math.sin(time + airPh[i]) * dt * .5; }
      if (airPos[j + 1] < 0) airPos[j + 1] += 18; if (airPos[j + 1] > 18) airPos[j + 1] -= 18; }
    airGeo.attributes.position.needsUpdate = true; airPts.position.set(P.x, 0, P.z); }
  if (wcur.night) skyPts.material.opacity = .75 + Math.sin(time * 2) * .2;
  /* Zeit im Modus */
  if (mode.id !== 'free' && active && !MS.panelOpen && pickBox.hidden) { mode.t -= dt; const s = Math.max(0, Math.ceil(mode.t)); if (q('gmTime').textContent !== String(s)) { q('gmTime').textContent = s; if (s <= 5 && s > 0) Snd.tone(880, 880, .08, 'square', .05); modeBar.classList.toggle('hurry', s <= 5); } if (mode.t <= 0) endMode(); }
  if (saveT > 0 && (saveT -= dt) <= 0) store2.set(SAVE);
}
addEventListener('keydown', e => { if (e.key === 'Escape' && !pickBox.hidden) closePick(); if (active && !MS.isOpen() && !MS.panelOpen && e.key.toLowerCase() === 'm' && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) openPick('mode'); });
addEventListener('pagehide', () => store2.set(SAVE));
applyPrizes(); paintGame(); setWorld(SAVE.world, true);
MS.game.mode = mode; MS.game.startMode = startMode; MS.game.setWorld = setWorld; MS.game.earn = earn; MS.game.openPick = openPick;

/* ================= Abenteuer-Welten, Portale, Schatztruhen, Outfits, Spieleland ================= */
if (SAVE.xp == null) SAVE.xp = SAVE.coins; SAVE.hats = SAVE.hats || {}; SAVE.done = SAVE.done || {};
lvl = levelOf(SAVE.xp);
QUESTS.push(['chest', 3, 'Öffne 3 Schatztruhen', 30], ['game', 2, 'Gewinne 2 Spiele im Spieleland', 40], ['pearl', 8, 'Sammle 8 Perlen unter Wasser', 35], ['rock', 10, 'Schieß 10 Brocken im Weltall ab', 40], ['chest', 8, 'Öffne 8 Schatztruhen', 60]);
const HUB = ENV;
let OX = 0, OZ = 0;
const bx = (x, y, z, w, h, d, m) => { const o = add(new THREE.BoxGeometry(w, h, d), m, OX + x, y + h / 2, OZ + z); o.userData.p = plat({ type: 'box', x: OX + x, z: OZ + z, w, d, top: y + h, bottom: y }); return o; };
const cy = (x, y, z, r, h, m, extra) => { const o = add(new THREE.CylinderGeometry(r, r * .9, h, 22), m, OX + x, y + h / 2, OZ + z); o.userData.p = plat(Object.assign({ type: 'cyl', x: OX + x, z: OZ + z, r, top: y + h, bottom: y }, extra)); return o; };
const stairs = (x, y, z, dx, dz, n, w, m, rise = .38, run = .8) => { for (let i = 0; i < n; i++) bx(x + dx * run * i, y + rise * (i + 1) - .3, z + dz * run * i, dx ? run : w, .3, dz ? run : w, m); };
const floorOf = (R, t) => { const o = add(new THREE.CircleGeometry(R, 64), soft('#ffffff', { map: t, roughness: 1 }), OX, .01, OZ, scene, false); o.rotation.x = -Math.PI / 2; o.receiveShadow = true; o.userData.kind = 'floor'; return o; };
function sign3(txt, x, y, z, s = 3.4, bg = '#ffffff') { const c = cv(512, 128), g = c.getContext('2d'); g.fillStyle = bg; g.strokeStyle = INK; g.lineWidth = 8; g.beginPath(); if (g.roundRect) g.roundRect(6, 6, 500, 116, 50); else g.rect(6, 6, 500, 116); g.fill(); g.stroke(); g.fillStyle = INK; g.font = '700 58px Fredoka, "Arial Rounded MT Bold", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 256, 68, 470);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(c), fog: false })); sp.scale.set(s, s / 4, 1); sp.position.set(x, y, z); scene.add(sp); return sp; }
function tree2(x, z, s, cols = ['#2f7d3b', '#3f9d4b', '#4fb257'], trunk = '#6b4423') { const t = new THREE.Group(); t.position.set(OX + x, 0, OZ + z); t.scale.setScalar(s); t.rotation.y = rand(0, TAU); scene.add(t);
  add(new THREE.CylinderGeometry(.22, .36, 2.6, 8), soft(trunk, { roughness: 1 }), 0, 1.3, 0, t);
  for (const [lx, ly, lz, r] of [[0, 3.3, 0, 1.45], [.8, 2.8, .3, 1], [-.8, 2.9, -.3, 1], [0, 4.3, 0, .95]]) add(new THREE.IcosahedronGeometry(r, 1), soft(pick(cols), { roughness: 1, flatShading: true }), lx, ly, lz, t);
  solids.push({ x: OX + x, z: OZ + z, r: .36 * s }); }

/* ---- Sachen zum Einsammeln ---- */
const items = [];
function item(m, x, y, z, r, on, o) { m.position.set(x, y, z); scene.add(m); const it = Object.assign({ m, x, y, z, r, on, live: true, spin: 2.5 }, o); items.push(it); return it; }
function killItem(it) { if (!it.live) return; it.live = false; scene.remove(it.m); }
const G_COIN = new THREE.CylinderGeometry(.42, .42, .09, 20); G_COIN.rotateX(Math.PI / 2);
const M_GOLD = new THREE.MeshStandardMaterial({ color: '#ffd23f', emissive: '#ff9d00', emissiveIntensity: .6, metalness: .7, roughness: .25 });
const G_STAR = starGeo(); G_STAR.scale(.5, .5, .5);
const G_BALL = new THREE.SphereGeometry(.5, 18, 14), G_RING = new THREE.TorusGeometry(1.25, .14, 10, 36), G_PEARL = new THREE.SphereGeometry(.28, 16, 12);
const M_PEARL = new THREE.MeshPhysicalMaterial({ color: '#fff4fb', roughness: .15, clearcoat: 1, emissive: '#ff9fd0', emissiveIntensity: .35 });
const mk = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = true; return o; };
const coinItem = (x, y, z, n = 3) => item(mk(G_COIN, M_GOLD), x, y, z, 1.25, it => { killItem(it); sfx.star(); earn(n); puff(it.x, it.y, it.z, 14, ['#ffd23f', '#fff6c2'], 3, 4); });

/* ---- Schatztruhen ---- */
const chests = []; let chestN = 0;
const M_WOOD = soft('#9a5a2c', { roughness: .8 }), M_WOOD2 = soft('#6b3d1c', { roughness: .9 });
function chest(x, y, z, big) {
  const g = new THREE.Group(), s = big ? 1.5 : 1; g.position.set(x, y, z); g.scale.setScalar(s); g.rotation.y = rand(-.6, .6); scene.add(g);
  add(new THREE.BoxGeometry(1, .55, .66), big ? glossy('#c0392b') : M_WOOD, 0, .28, 0, g);
  for (const bxp of [-.36, .36]) add(new THREE.BoxGeometry(.09, .58, .69), M_GOLD, bxp, .28, 0, g);
  add(new THREE.BoxGeometry(.16, .2, .08), M_GOLD, 0, .44, .35, g);
  const lid = new THREE.Group(); lid.position.set(0, .55, -.33); g.add(lid);
  const lg = new THREE.CylinderGeometry(.33, .33, 1, 16, 1, false, 0, Math.PI); lg.rotateZ(Math.PI / 2); lg.rotateY(Math.PI);
  add(lg, big ? glossy('#c0392b') : M_WOOD2, 0, 0, .33, lid);
  for (const bxp of [-.36, .36]) { const b = new THREE.CylinderGeometry(.345, .345, .09, 16, 1, false, 0, Math.PI); b.rotateZ(Math.PI / 2); b.rotateY(Math.PI); add(b, M_GOLD, bxp, 0, .33, lid); }
  const glow = add(new THREE.SphereGeometry(.3, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff3a0', transparent: true, opacity: 0, fog: false }), 0, .5, 0, g, false);
  chests.push({ g, lid, glow, x, y, z, big, open: false, a: 0 });
}
function openChest(c) {
  c.open = true; chestN++; q('gCh').textContent = chestN; Snd.pop(); Snd.yay(); quest('chest');
  puff(c.x, c.y + .8, c.z, c.big ? 90 : 40, ['#ffd23f', '#fff6c2', '#ff5fa8', '#5fb8ff'], 5, 8); ringAt(c.x, c.y + .1, c.z, '#ffd23f', 1.4);
  const free = Object.keys(HATS).filter(k => !SAVE.hats[k] && HATS[k][2] > 0);
  if (free.length && (c.big || Math.random() < .3)) { const k = pick(free); SAVE.hats[k] = 1; SAVE.hat = k; dress(); showBanner(`🎁 Schatz! Neues Outfit: ${HATS[k][0]} ${HATS[k][1]}`); earn(c.big ? 40 : 10); }
  else { const n = Math.round(c.big ? rand(80, 120) : rand(15, 40)); showBanner(`🎁 Schatz gefunden! +${n} Münzen`); earn(n); }
  burstAt(P.root, 1, c.big ? 50 : 20, ['🪙', '✨', '💎']);
}

/* ---- Outfits ---- */
const HATS = { krone: ['👑', 'Krone', 0], party: ['🥳', 'Partyhut', 30], blume: ['🌸', 'Blume', 25], schleife: ['🎀', 'Schleife', 40], cowboy: ['🤠', 'Cowboyhut', 60], zauber: ['🧙', 'Zauberhut', 80], pirat: ['🏴‍☠️', 'Piratenhut', 90], propeller: ['🚁', 'Propeller-Mütze', 100], halo: ['😇', 'Heiligenschein', 120], helm: ['🧑‍🚀', 'Astronauten-Helm', 150] };
const hatG = { krone: crown }; let propeller = null;
{ const G = () => new THREE.Group(), cone = (r, h, m, x, y, z, p) => add(new THREE.ConeGeometry(r, h, 16), m, x, y, z, p);
  let g = hatG.party = G(); cone(.2, .5, glossy('#ff5fa8'), 0, .25, 0, g); add(new THREE.SphereGeometry(.07, 10, 8), glossy('#ffd23f'), 0, .52, 0, g); add(new THREE.TorusGeometry(.2, .03, 8, 20), glossy('#5fb8ff'), 0, .02, 0, g).rotation.x = Math.PI / 2;
  g = hatG.blume = G(); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; add(new THREE.SphereGeometry(.1, 10, 8), glossy('#ff8fc7'), Math.cos(a) * .13, .1, Math.sin(a) * .13, g).scale.y = .5; } add(new THREE.SphereGeometry(.09, 10, 8), glossy('#ffd23f'), 0, .12, 0, g); g.rotation.z = -.35; g.position.x = .18;
  g = hatG.schleife = G(); for (const s of [-1, 1]) { const c = cone(.16, .3, glossy('#ff5fa8'), s * .17, .14, 0, g); c.rotation.z = s * Math.PI / 2; } add(new THREE.SphereGeometry(.08, 10, 8), glossy('#ff2f8f'), 0, .14, 0, g);
  g = hatG.cowboy = G(); const br = soft('#8a5a2b'); add(new THREE.CylinderGeometry(.46, .46, .04, 24), br, 0, .03, 0, g); add(new THREE.CylinderGeometry(.19, .24, .26, 20), br, 0, .17, 0, g); add(new THREE.CylinderGeometry(.245, .245, .05, 20), soft('#3a2412'), 0, .08, 0, g);
  g = hatG.zauber = G(); const pu = glossy('#7a4fe0'); add(new THREE.CylinderGeometry(.42, .42, .04, 24), pu, 0, .03, 0, g); cone(.24, .68, pu, 0, .38, 0, g); add(new THREE.TorusGeometry(.2, .035, 8, 20), M_GOLD, 0, .12, 0, g).rotation.x = Math.PI / 2;
  g = hatG.pirat = G(); const bl = soft('#1d1a26'); add(new THREE.CylinderGeometry(.3, .3, .2, 20, 1, false, 0, Math.PI), bl, 0, .12, 0, g).rotation.y = -Math.PI / 2; add(new THREE.BoxGeometry(.72, .06, .18), bl, 0, .04, 0, g); add(new THREE.SphereGeometry(.06, 8, 6), soft('#ffffff'), 0, .15, .3, g);
  g = hatG.propeller = G(); add(new THREE.SphereGeometry(.3, 18, 10, 0, TAU, 0, Math.PI / 2), glossy('#ff4b4b'), 0, 0, 0, g); add(new THREE.CylinderGeometry(.03, .03, .16, 8), soft('#333'), 0, .36, 0, g); propeller = G(); propeller.position.y = .44; g.add(propeller); for (const s of [0, 1]) add(new THREE.BoxGeometry(.5, .02, .1), glossy(s ? '#ffd23f' : '#5fb8ff'), 0, 0, 0, propeller).rotation.y = s * Math.PI / 2;
  g = hatG.halo = G(); add(new THREE.TorusGeometry(.26, .04, 10, 30), new THREE.MeshBasicMaterial({ color: '#fff1a0' }), 0, .3, 0, g, false).rotation.x = Math.PI / 2;
  g = hatG.helm = G(); add(new THREE.SphereGeometry(1, 28, 20), new THREE.MeshPhysicalMaterial({ color: '#cfefff', transparent: true, opacity: .24, roughness: .05, clearcoat: 1, depthWrite: false }), 0, 0, 0, g, false); add(new THREE.TorusGeometry(.72, .09, 10, 30), soft('#e8eef7', { metalness: .6, roughness: .3 }), 0, -.7, 0, g).rotation.x = Math.PI / 2; add(new THREE.CylinderGeometry(.035, .035, .35, 8), soft('#e8eef7'), .35, 1.08, 0, g); add(new THREE.SphereGeometry(.09, 10, 8), glossy('#ff4b4b'), .35, 1.28, 0, g); }
for (const k in hatG) hatG[k].userData.hat = 1;
const owns = k => k === 'krone' ? lvl >= 4 : !!SAVE.hats[k];
P.wear = () => {
  for (const k in hatG) if (hatG[k].parent) hatG[k].parent.remove(hatG[k]);
  if (!P.jump) return; const b = new THREE.Box3().setFromObject(P.jump), inv = P.root.scale.y || 1, top = (b.max.y - P.root.position.y) / inv - P.jump.position.y;
  const k = ENV.dive || ENV.id === 'space' ? 'helm' : owns(SAVE.hat) ? SAVE.hat : null; if (!k) return;
  const h = hatG[k]; if (k === 'helm') { const mid = (b.max.y + b.min.y) / 2, half = Math.max(b.max.y - b.min.y, b.max.x - b.min.x, b.max.z - b.min.z) / 2 / inv; h.position.y = (mid - P.root.position.y) / inv - P.jump.position.y; h.scale.setScalar(half * 1.2); } else h.position.y = top - .04; P.jump.add(h);
};
function fashionHTML() { return `<h3>Dein Outfit</h3><p class="g-sub">Du hast ${SAVE.coins} 🪙. Outfits findest du auch in Schatztruhen!</p><div class="g-cards g-hats"><button data-f="" class="${!SAVE.hat ? 'on' : ''}"><i>🚫</i><b>Ohne</b></button>` +
  Object.entries(HATS).map(([k, h]) => `<button data-f="${k}" class="${SAVE.hat === k && owns(k) ? 'on' : ''} ${owns(k) ? '' : 'lock'}"><i>${h[0]}</i><b>${h[1]}</b><em>${owns(k) ? (SAVE.hat === k ? 'An' : 'Anziehen') : h[2] ? h[2] + ' 🪙' : 'Ab Level 4'}</em></button>`).join('') + '</div>'; }
function pick2(b) {
  const d = b.dataset; if (pick3(b)) return true;
  if (d.a) { closePick(); wake(); goArea(d.a); return true; }
  if (d.r) { closePick(); startRocket(); return true; }
  if (d.g) { closePick(); startGame(+d.g); return true; }
  if (d.w) return stylePick(d.w);
  if (d.tp) return mapGo(d.tp);
  if (d.q) return qAct(d.q);
  if (d.em) { closePick(); emote(d.em); return true; }
  if (d.cb) { closePick(); wake(); cableGo(d.cb); return true; }
  if (d.f !== undefined) { const k = d.f;
    if (k && !owns(k)) { const pr = HATS[k][2]; if (!pr) { toast('Die Krone gibt es ab Level 4.'); return true; } if (SAVE.coins < pr) { toast(`Dir fehlen noch ${pr - SAVE.coins} Münzen.`); Snd.tone(200, 120, .2, 'sine', .1); return true; } SAVE.coins -= pr; SAVE.hats[k] = 1; Snd.yay(); burstAt(P.root, 1, 30); }
    SAVE.hat = k; saveT = .1; dress(); paintGame(); { const sc = pickBox.querySelector('.g-pick-in'), y = sc ? sc.scrollTop : 0; openPick('fashion'); const s2 = pickBox.querySelector('.g-pick-in'); if (s2) s2.scrollTop = y; } return true; }
  return false;
}

/* ---- Welten: jede hat eigenes Licht, eigene Regeln und eigene Sachen ---- */
const AREAS = {
  sky: { n: 'Wolken-Treppen', i: '☁️', d: 'Treppen bis in den Himmel', c: [-1500, 1500], g: 1, sp: 1, s: [0, 24], th: { sky: ['#2f8df0', '#6fb8fa', '#c4e6fd', '#ffffff', '#f2f8ff', '#dcecff'], fog: ['#eaf5ff', 50, 260], hemi: ['#ffffff', '#cfe6ff', 1], sun: ['#fff4d0', 2.8] } },
  space: { n: 'Weltall', i: '🚀', d: 'Schweben, Rakete fliegen und schießen', c: [1500, 0], g: .36, sp: 1, s: [0, 26], th: { sky: ['#02030f', '#060824', '#0c1040', '#151a55', '#0c1040', '#05061a'], fog: ['#05061a', 90, 420], hemi: ['#9fb0ff', '#3a3f66', .7], sun: ['#ffffff', 2.4], night: true, calm: true } },
  water: { n: 'Unterwasser', i: '🌊', d: 'Tauchen mit Taucher-Helm, Perlen suchen', c: [-1500, 0], g: 1, sp: .75, dive: true, s: [0, 24], th: { sky: ['#bff3ff', '#4fc3e8', '#1f8fc4', '#176fa6', '#125a8c', '#0d466f'], fog: ['#1f86b8', 6, 62], hemi: ['#bfeaff', '#2a6f8f', 1], sun: ['#bfe9ff', 1.9], bub: true } },
  wald: { n: 'Abenteuer-Wald', i: '🌲', d: 'Finde 4 Schlüssel und öffne die Tore', c: [0, 1500], g: 1, sp: 1, s: [0, 34], th: { sky: ['#2f7fd0', '#79b9ee', '#cfe9d6', '#e9f6e0', '#9fcf9a', '#4f9a55'], fog: ['#b5dcae', 22, 130], hemi: ['#f0ffe8', '#4f8f55', .8], sun: ['#ffe9b0', 2.6] } },
  wueste: { n: 'Wüste', i: '🏜️', d: 'Kletter auf die große Pyramide', c: [0, -1500], g: 1, sp: 1, s: [0, 30], th: { sky: ['#2a8ae8', '#7cc0f5', '#fde7b8', '#fff3d6', '#f1d9a0', '#e0bd78'], fog: ['#fbe9c4', 45, 230], hemi: ['#fff6e0', '#e8c888', .9], sun: ['#fff0c0', 3.3] } },
  spiel: { n: 'Spieleland', i: '🎪', d: '30 Spiele zum Gewinnen', c: [1500, 1500], g: 1, sp: 1, s: [0, 30], th: { sky: ['#7a4fe0', '#b08cff', '#ffc2e0', '#fff3fa', '#ffe0f0', '#ffc2e0'], fog: ['#ffe6f4', 55, 260], hemi: ['#ffffff', '#ffc2e0', .95], sun: ['#fff0d0', 2.8] } }
};
for (const k in AREAS) { const a = AREAS[k]; a.id = k; a.cx = a.c[0]; a.cz = a.c[1]; a.R = 38; }
function theme(w) {
  wcur = w; const c = dome.material.map.image, g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, c.height); [0, .3, .46, .5, .53, 1].forEach((s, i) => gr.addColorStop(s, w.sky[i])); g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height); dome.material.map.needsUpdate = true;
  scene.fog.color.set(w.fog[0]); scene.fog.near = w.fog[1]; scene.fog.far = w.fog[2]; hemi.color.set(w.hemi[0]); hemi.groundColor.set(w.hemi[1]); hemi.intensity = w.hemi[2]; sunLight.color.set(w.sun[0]); sunLight.intensity = w.sun[1];
  skyPts.visible = !!w.night; airPts.visible = !!(w.bub || (w.night && !w.calm)); airPts.material.color.set(w.night ? '#fff27a' : '#ffffff'); airPts.material.size = w.bub ? .16 : .3;
}
let portalCool = 0;
function goArea(id, quiet) {
  if (P.state !== 'player' || ENV.ride && RIDE.on) return; if (rk.on) endRocket(true); if (game.on) endGame(false, true); if (mode.id !== 'free') endMode(true);
  const a = AREAS[id], was = ENV.id; portalCool = 1.6; P.vx = P.vy = P.vz = 0; P.combo = 0; P.grounded = false; cam.az = 0;
  if (a) { ENV = a; P.x = a.cx + a.s[0]; P.z = a.cz + a.s[1]; P.y = a.dive ? 1.5 : .1; theme(a.th); }
  else { ENV = HUB; P.x = was === 'laden' ? shop.dx : Z.tor.x; P.z = was === 'laden' ? shop.dz : Z.tor.z; P.y = .1; setWorld(SAVE.world, true); }
  tgt.set(P.x, 1.5, P.z); P.headT = Math.PI; dress(); Snd.tone(300, 1200, .5, 'sine', .12); puff(P.x, 1, P.z, 60, COLORS, 6, 7);
  if (!quiet) showBanner(a ? `${a.i} ${a.n}` : '🏡 Zurück in der Squishy-Welt');
  if (a && id === 'spiel') setTimeout(() => showBanner(`🎪 ${Object.keys(SAVE.done).length} von 30 Spielen geschafft`), 3300);
}
const portals = [];
function portal(x, z, col, label, target, faceX, faceZ) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(faceX - x, faceZ - z); scene.add(g);
  add(new THREE.TorusGeometry(1.7, .24, 12, 40), glossy(col), 0, 1.75, 0, g);
  const d = add(new THREE.CircleGeometry(1.55, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .5, side: THREE.DoubleSide, fog: false }), 0, 1.75, 0, g, false);
  const d2 = add(new THREE.RingGeometry(.5, 1.2, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .55, side: THREE.DoubleSide, fog: false }), 0, 1.75, .02, g, false);
  movers.push((t, dt) => { d2.rotation.z += dt * 1.4; d.material.opacity = .42 + Math.sin(t * 3 + x) * .12; });
  sign3(label, x, 4.3, z, 3.6); portals.push({ x, z, target });
}
{ const t = Z.tor, list = Object.values(AREAS), cols = ['#9bd8ff', '#7a4fe0', '#1f9fd0', '#3f9d4b', '#e8a53a', '#ff5fa8'];
  flat(new THREE.CircleGeometry(7.6, 48), soft('#ffffff', { map: noiseTex('#d8c8ff', ['#c3b0f5', '#eee4ff', '#b8a2ee'], 500, 4), roughness: 1 }), t.x, t.z, .03);
  list.forEach((a, i) => { const an = i * TAU / 6 + .5; portal(t.x + Math.cos(an) * 6.2, t.z + Math.sin(an) * 6.2, cols[i], `${a.i} ${a.n}`, a.id, t.x, t.z); });
  list.forEach((a, i) => portal(a.cx + a.s[0] + 6.5, a.cz + a.s[1] + 1.5, '#ffd23f', '🏡 Zurück', 'hub', a.cx, a.cz)); }

/* ---- ☁️ Wolken-Treppen ---- */
{ const A = AREAS.sky; OX = A.cx; OZ = A.cz; floorOf(46, noiseTex('#ffffff', ['#eaf4ff', '#f7fbff', '#dcecfb'], 500, 10, 16));
  const pastel = ['#ff9fc9', '#ffd77a', '#9fe6a8', '#9fd2ff', '#c9a8ff'], S = 9, cor = [[-S / 2, S / 2], [S / 2, S / 2], [S / 2, -S / 2], [-S / 2, -S / 2]], rise = .38, FL = 10;
  add(new THREE.CylinderGeometry(1.5, 1.8, FL * 7 * rise, 20), glossy('#ffffff'), OX, FL * 7 * rise / 2, OZ); solids.push({ x: OX, z: OZ, r: 1.7 });
  for (let k = 0; k < FL; k++) { const a = cor[k % 4], b = cor[(k + 1) % 4], h = k * 7 * rise, m = glossy(pastel[k % 5]), alongX = a[1] === b[1];
    for (let i = 1; i <= 6; i++) { const t = i / 7; bx(a[0] + (b[0] - a[0]) * t, h + i * rise - .3, a[1] + (b[1] - a[1]) * t, alongX ? S / 7 + .05 : 2.3, .3, alongX ? 2.3 : S / 7 + .05, m); }
    bx(b[0], h + 7 * rise - .3, b[1], 2.6, .3, 2.6, glossy('#ffffff')); if (k % 3 === 1) coinItem(OX + b[0], h + 7 * rise + 1.2, OZ + b[1], 5); }
  const top = FL * 7 * rise, e = cor[FL % 4]; A.top = top;
  cy(0, top - .4, 0, 3.6, .4, glossy('#ffd23f')); bx(e[0] / 2, top - .3, e[1] / 2, 2.2, .3, 2.2, glossy('#ffffff')); chest(OX, top, OZ, true); sign3('🏆 Ganz oben!', OX, top + 3.2, OZ, 4);
  for (let i = 0; i < 7; i++) { const an = i * TAU / 7, r = 17, o = cy(Math.cos(an) * r, 0, Math.sin(an) * r, 2, .9, soft('#ffffff', { roughness: 1 }), { bounce: 13 }); o.userData.p.mesh = o; o.scale.y = .95; coinItem(OX + Math.cos(an) * r, 5.2, OZ + Math.sin(an) * r); }
  for (let i = 0; i < 13; i++) { const an = 2.2 + i * .33, r = 27 - i * .25, y = .8 + i * .75, o = cy(Math.cos(an) * r, y - .4, Math.sin(an) * r, i === 12 ? 2.6 : 1.45, .4, glossy(pastel[i % 5]));
    if (i === 5 || i === 9) { const p = o.userData.p, x0 = p.x, ph = i; movers.push(t => { const nx = x0 + Math.sin(t * .9 + ph) * 2.2; p.dx = nx - p.x; p.dz = 0; p.x = nx; o.position.x = nx; }); }
    if (i === 12) chest(OX + Math.cos(an) * r, y, OZ + Math.sin(an) * r); else if (i % 3 === 0) coinItem(OX + Math.cos(an) * r, y + 1.3, OZ + Math.sin(an) * r); }
  chest(OX - 22, 0, OZ + 16); chest(OX + 24, 0, OZ - 12);
  for (let i = 0; i < 14; i++) { const an = rand(0, TAU), r = rand(30, 44), c = add(new THREE.SphereGeometry(rand(2, 4), 12, 8), soft('#ffffff', { roughness: 1 }), OX + Math.cos(an) * r, rand(.3, 1.2), OZ + Math.sin(an) * r, scene, false); c.scale.y = .5; } }

/* ---- 🚀 Weltall ---- */
const rocketG = new THREE.Group(), rk = { on: false }, rocks = [], shots = [];
{ const A = AREAS.space; OX = A.cx; OZ = A.cz; floorOf(46, noiseTex('#8d90a8', ['#75788f', '#a3a6bd', '#63667c'], 900, 8, 14));
  for (let i = 0; i < 22; i++) { const an = rand(0, TAU), r = rand(4, 40), c = flat(new THREE.CircleGeometry(rand(1, 3), 20), soft('#5d6076', { roughness: 1 }), OX + Math.cos(an) * r, OZ + Math.sin(an) * r, .03); }
  const rock = soft('#9a8fb5', { roughness: 1, flatShading: true }), cr = ['#7dffea', '#ff8fe0', '#a0a8ff'];
  for (let i = 0; i < 16; i++) { const an = rand(0, TAU), r = rand(10, 36), x = Math.cos(an) * r, z = Math.sin(an) * r; if (Math.abs(x) < 4 && z > 0) continue; const c = add(new THREE.ConeGeometry(rand(.3, .6), rand(1.2, 2.8), 5), new THREE.MeshStandardMaterial({ color: pick(cr), emissive: pick(cr), emissiveIntensity: .7, roughness: .2 }), OX + x, 1, OZ + z); c.rotation.z = rand(-.3, .3); solids.push({ x: OX + x, z: OZ + z, r: .5, h: 2 }); }
  const st = [[9, 1.6, 14], [14, 3.4, 8], [13, 5.2, 1], [8, 7, -5], [2, 8.6, -9]];
  for (const [x, y, z] of st) { const o = cy(x, y - .7, z, 1.9, .7, rock); coinItem(OX + x, y + 1.4, OZ + z); }
  cy(0, 8.4, -15, 3.6, .6, glossy('#dfe6f2', { metalness: .6 })); A.pad = { x: OX, y: 9, z: OZ - 15 };
  { const o = cy(-9, 3.4, 6, 2.2, .5, glossy('#8cff9f', { emissive: '#3fbf5c', emissiveIntensity: .4 })), p = o.userData.p, x0 = p.x; add(new THREE.SphereGeometry(1, 16, 10, 0, TAU, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: '#bfeaff', transparent: true, opacity: .4 }), 0, .25, 0, o, false); movers.push(t => { const nx = x0 + Math.sin(t * .6) * 7; p.dx = nx - p.x; p.dz = 0; p.x = nx; o.position.x = nx; }); }
  cy(-16, 11.4, -8, 2, .6, rock); chest(OX - 16, 12, OZ - 8, true); cy(-12, 7, -2, 1.6, .6, rock);
  chest(OX + 20, 0, OZ + 12); chest(OX - 22, 0, OZ - 18); chest(OX + 3, 9, OZ - 16);
  const pl = (r, col, x, y, z, em) => add(new THREE.SphereGeometry(r, 32, 22), new THREE.MeshStandardMaterial({ color: col, emissive: em, emissiveIntensity: .45, roughness: .8, fog: false }), OX + x, y, OZ + z, scene, false);
  pl(34, '#3f8fe8', -120, 70, -190, '#1f4f9f'); const sat = pl(18, '#f0b060', 150, 90, -140, '#9a5a1a'); const ring = add(new THREE.TorusGeometry(30, 2.2, 6, 60), new THREE.MeshBasicMaterial({ color: '#ffe0a0', fog: false }), 0, 0, 0, sat, false); ring.rotation.x = 1.2; ring.scale.z = .1; pl(9, '#ff7f9f', 60, 120, 120, '#9f2f5f');
  /* Rakete */
  const body = glossy('#ffffff'), red = glossy('#ff4b4b');
  add(new THREE.CylinderGeometry(.62, .62, 2.6, 24), body, 0, 1.9, 0, rocketG); add(new THREE.ConeGeometry(.62, 1.2, 24), red, 0, 3.8, 0, rocketG); add(new THREE.CylinderGeometry(.42, .62, .5, 20), soft('#555b6e', { metalness: .6 }), 0, .45, 0, rocketG);
  add(new THREE.SphereGeometry(.3, 16, 12), new THREE.MeshPhysicalMaterial({ color: '#5fb8ff', roughness: .1, clearcoat: 1 }), 0, 2.4, .5, rocketG);
  for (let i = 0; i < 3; i++) { const an = i * TAU / 3, f = add(new THREE.BoxGeometry(.1, 1.1, .8), red, Math.cos(an) * .8, .8, Math.sin(an) * .8, rocketG); f.rotation.y = -an + Math.PI / 2; }
  rk.flame = add(new THREE.ConeGeometry(.4, 1.4, 14), new THREE.MeshBasicMaterial({ color: '#ffb02e', fog: false }), 0, -.5, 0, rocketG, false); rk.flame.rotation.x = Math.PI; rk.flame.visible = false;
  rocketG.position.set(A.pad.x - 1.2, A.pad.y, A.pad.z - .6); scene.add(rocketG); sign3('🚀 Rakete', A.pad.x - 1.2, A.pad.y + 6, A.pad.z - .6, 3.4);
  const rg = new THREE.IcosahedronGeometry(1, 1), sg = new THREE.SphereGeometry(.22, 10, 8), sm = new THREE.MeshBasicMaterial({ color: '#7dffea', fog: false });
  for (let i = 0; i < 18; i++) { const m = new THREE.Mesh(rg, soft(pick(['#9a8fb5', '#b58f8f', '#8fa5b5']), { roughness: 1, flatShading: true })); m.visible = false; scene.add(m); rocks.push({ m, live: false }); }
  for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(sg, sm); m.visible = false; m.scale.z = 3; scene.add(m); shots.push({ m, live: false }); } }
function startRocket() {
  if (ENV.id !== 'space' || rk.on || P.state !== 'player') return; const A = AREAS.space;
  Object.assign(rk, { on: true, x: 0, y: 0, t: 45, score: 0, cd: 0, st: 0, cam: [cam.az, cam.el, cam.r] }); cam.az = 0; cam.el = .14; cam.r = 14; ENV.ride = ride; rk.flame.visible = true; rocketG.rotation.x = -Math.PI / 2;
  q('gmName').textContent = '🚀 Raketen-Flug'; q('gmScore').textContent = 0; q('gmTime').textContent = 45; modeBar.classList.add('on'); showBanner('🚀 Los! Leertaste: schießen'); Snd.tone(120, 900, 1, 'sawtooth', .08);
}
function ride(a, dt) {
  const A = AREAS.space, ix = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0) + joy.x, iy = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0) - joy.y;
  rk.x = clamp(rk.x + ix * 11 * dt, -9, 9); rk.y = clamp(rk.y + iy * 9 * dt, -5, 5);
  a.x = A.cx + rk.x; a.y = 70 + rk.y + .55; a.z = A.cz; a.vx = a.vy = a.vz = 0; a.grounded = false; a.headT = Math.PI; a.jump.position.y = a.cy; a.jump.rotation.x = 0;
  rocketG.position.set(a.x, a.y - .55, a.z + 2); rocketG.rotation.z = -ix * .35; rk.flame.scale.y = 1 + Math.sin(time * 40) * .3;
  rk.cd -= dt; if ((keys[' '] || joy.jump || jumpQ) && rk.cd <= 0) { rk.cd = .2; const s = shots.find(o => !o.live); if (s) { s.live = true; s.m.visible = true; s.m.position.set(a.x, a.y - .3, a.z - 2.4); Snd.tone(1400, 500, .08, 'square', .04); } } jumpQ = false;
  if ((rk.st -= dt) <= 0) { rk.st = rand(.28, .55); const r = rocks.find(o => !o.live); if (r) { r.live = true; r.m.visible = true; r.r = rand(.8, 1.7); r.m.scale.setScalar(r.r); r.v = rand(20, 30); r.m.position.set(A.cx + rand(-9.5, 9.5), 70 + rand(-5, 5.5), A.cz - 115); } }
  for (const s of shots) if (s.live) { s.m.position.z -= 75 * dt; if (s.m.position.z < A.cz - 120) { s.live = false; s.m.visible = false; } }
  for (const r of rocks) { if (!r.live) continue; const p = r.m.position; p.z += r.v * dt; r.m.rotation.x += dt; r.m.rotation.y += dt * .7;
    for (const s of shots) if (s.live && Math.abs(s.m.position.z - p.z) < 3 && Math.hypot(s.m.position.x - p.x, s.m.position.y - p.y) < r.r + .35) { s.live = r.live = false; s.m.visible = r.m.visible = false; rk.score++; q('gmScore').textContent = rk.score; quest('rock'); puff(p.x, p.y, p.z, 26, ['#ffd23f', '#ff8f4c', '#ffffff'], 7, 4); Snd.tone(220, 60, .18, 'sawtooth', .08); break; }
    if (r.live && Math.abs(p.z - a.z) < 1.6 && Math.hypot(p.x - a.x, p.y - a.y) < r.r + .8) { r.live = false; r.m.visible = false; rk.score = Math.max(0, rk.score - 1); q('gmScore').textContent = rk.score; shake = .5; puff(p.x, p.y, p.z, 30, ['#ff4b4b', '#ffb02e'], 6, 4); Snd.tone(160, 50, .3, 'sawtooth', .12); say(a, 'Autsch!'); }
    if (r.live && p.z > a.z + 14) { r.live = false; r.m.visible = false; } }
  rk.t -= dt; const s = Math.max(0, Math.ceil(rk.t)); if (q('gmTime').textContent !== String(s)) q('gmTime').textContent = s; if (rk.t <= 0) endRocket();
}
function endRocket(stopped) {
  if (!rk.on) return; const A = AREAS.space; rk.on = false; ENV.ride = null; rk.flame.visible = false; rocketG.rotation.set(0, 0, 0); rocketG.position.set(A.pad.x - 1.2, A.pad.y, A.pad.z - .6); modeBar.classList.remove('on');
  for (const o of [...rocks, ...shots]) { o.live = false; o.m.visible = false; }
  [cam.az, cam.el, cam.r] = rk.cam; P.x = A.pad.x + 1.5; P.y = A.pad.y; P.z = A.pad.z + 1; P.vy = 0; tgt.set(P.x, P.y + 1.5, P.z); if (stopped) return;
  const best = SAVE.best.rocket || 0, rec = rk.score > best, win = rk.score * 3; if (rec) SAVE.best.rocket = rk.score; Snd.yay(); earn(win, true); saveT = .1;
  openPick('end', `<div class="g-end"><div class="g-big">🚀</div><h3>Raketen-Flug vorbei!</h3><p class="g-score">${rk.score} Treffer</p><p>${rec ? '🏆 Neuer Rekord!' : 'Dein Rekord: ' + best}</p><p class="g-win">+${win} 🪙</p><div class="g-two"><button data-r="1">Nochmal!</button><button data-x="1">Fertig</button></div></div>`);
}

/* ---- 🌊 Unterwasser ---- */
{ const A = AREAS.water; OX = A.cx; OZ = A.cz; floorOf(46, noiseTex('#e8d49a', ['#d9c080', '#f3e3b5', '#c9ae6c'], 800, 9));
  const rockM = soft('#6f7f8f', { roughness: 1, flatShading: true }), cc = ['#ff6b8b', '#ffa24c', '#ff5fa8', '#c58cff', '#ffd23f', '#63dd7c'];
  for (let i = 0; i < 46; i++) { const an = rand(0, TAU), r = rand(5, 42), x = OX + Math.cos(an) * r, z = OZ + Math.sin(an) * r;
    if (i % 2) { const h = rand(1.8, 5), w = add(new THREE.ConeGeometry(.16, h, 6), soft(pick(['#2f9d5b', '#3fbf6c', '#1f7d4b']), { roughness: 1 }), x, h / 2, z, scene, false); w.rotation.z = rand(-.15, .15); const ph = rand(0, 6); if (i < 22) movers.push(t => { w.rotation.z = Math.sin(t * 1.2 + ph) * .14; }); }
    else { const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g); const col = glossy(pick(cc)); for (let k = 0; k < 4; k++) add(new THREE.SphereGeometry(rand(.25, .55), 10, 8), col, rand(-.5, .5), rand(.2, .9), rand(-.5, .5), g); } }
  const tow = [[10, 6, 2.2, 2.4], [14, 1, 1.9, 4.6], [18, -5, 1.9, 6.8], [14, -11, 2.4, 9]];
  for (const [x, z, r, h] of tow) add(new THREE.CylinderGeometry(r * .8, r * 1.15, h, 7), rockM, OX + x, h / 2, OZ + z).userData.p = plat({ type: 'cyl', x: OX + x, z: OZ + z, r, top: h, bottom: 0 });
  chest(OX + 14, 9, OZ - 11, true);
  const wood = soft('#7a4a22', { roughness: 1 }); bx(-15, 0, -8, 11, 2.2, 4.4, wood); bx(-19.5, 2.2, -8, 2, 1.4, 4.4, wood); add(new THREE.CylinderGeometry(.18, .22, 7, 8), wood, OX - 14, 5.7, OZ - 8); const sail = add(new THREE.PlaneGeometry(3.6, 3), new THREE.MeshStandardMaterial({ color: '#f3ead2', side: THREE.DoubleSide, roughness: 1 }), OX - 14, 6.4, OZ - 7.9); sail.rotation.y = .2;
  chest(OX - 12, 2.2, OZ - 8); chest(OX - 24, 0, OZ + 14); chest(OX + 26, 0, OZ + 8); chest(OX + 2, 0, OZ - 28);
  let pn = 0; for (let i = 0; i < 20; i++) { const an = i * 2.4, r = 6 + (i * 7 % 28); item(mk(G_PEARL, M_PEARL), OX + Math.cos(an) * r, 1 + (i * 5 % 12), OZ + Math.sin(an) * r, 1.2, it => { killItem(it); sfx.star(); earn(4); quest('pearl'); puff(it.x, it.y, it.z, 16, ['#ffffff', '#ffc2e0', '#bfeaff'], 3, 3); if (++pn === 20) { showBanner('🦪 Alle 20 Perlen! +100 Münzen'); earn(100); Snd.yay(); } else popText(`Perle ${pn}/20`); }, { spin: 1 }); }
  const fish = []; for (let i = 0; i < 16; i++) { const g = new THREE.Group(), col = glossy(pick(cc)); const b = add(new THREE.SphereGeometry(.4, 12, 10), col, 0, 0, 0, g, false); b.scale.set(1.5, .9, .5); const tl = add(new THREE.ConeGeometry(.3, .5, 4), col, -.75, 0, 0, g, false); tl.rotation.z = -Math.PI / 2; tl.scale.z = .3; add(new THREE.SphereGeometry(.06, 6, 6), soft('#111'), .42, .1, .17, g, false); scene.add(g); fish.push({ g, r: rand(6, 34), y: rand(1.5, 12), v: rand(.12, .32) * (i % 2 ? 1 : -1), ph: rand(0, 6) }); }
  movers.push(t => { if (ENV.id !== 'water') return; for (const f of fish) { const a = t * f.v + f.ph; f.g.position.set(A.cx + Math.cos(a) * f.r, f.y + Math.sin(t + f.ph) * .5, A.cz + Math.sin(a) * f.r); f.g.rotation.y = -a - (f.v > 0 ? Math.PI / 2 : -Math.PI / 2); } }); }

/* ---- 🌲 Abenteuer-Wald mit Toren und Schlüsseln ---- */
const gates = [];
{ const A = AREAS.wald; OX = A.cx; OZ = A.cz; floorOf(46, noiseTex('#3f8f47', ['#35803d', '#4a9d52', '#2c6f35'], 1800, 12, 6));
  const pathM = soft('#ffffff', { map: noiseTex('#b98d5a', ['#a67c4c', '#c99f6c'], 400, 3), roughness: 1 }); const pth = add(new THREE.PlaneGeometry(4, 76), pathM, OX, .03, OZ, scene, false); pth.rotation.x = -Math.PI / 2; pth.receiveShadow = true;
  const wood = soft('#7a4a22', { roughness: 1 }), wood2 = soft('#9a6a3a', { roughness: 1 }), keep = [];
  const G_KEY = new THREE.TorusGeometry(.28, .09, 8, 18);
  const keyAt = (x, y, z, i) => { const g = new THREE.Group(); g.add(mk(G_KEY, M_GOLD)); const s = mk(new THREE.BoxGeometry(.1, .6, .1), M_GOLD); s.position.y = -.5; g.add(s); const t = mk(new THREE.BoxGeometry(.26, .1, .1), M_GOLD); t.position.set(.13, -.7, 0); g.add(t);
    item(g, OX + x, y, OZ + z, 1.3, it => { killItem(it); openGate(i); }); keep.push([x, z, 4]); };
  [20, 6, -8, -22].forEach((z, i) => { bx(-21.5, 0, z, 39.6, 9, .9, wood); bx(21.5, 0, z, 39.6, 9, .9, wood); const door = bx(0, 0, z, 3.4, 9, .6, glossy(['#ff5fa8', '#ffd23f', '#5fb8ff', '#63dd7c'][i])); add(new THREE.TorusGeometry(2.1, .3, 10, 24, Math.PI), wood2, OX, 9, OZ + z); sign3(`🔒 Tor ${i + 1}`, OX, 11.6, OZ + z, 3.2); gates.push({ door, p: door.userData.p, open: false, y: 0 }); });
  for (let i = 0; i < 4; i++) cy(-8 - i * 2.6, 0, 28, 1.15, 1.1 + i * 1.05, wood2); keyAt(-15.8, 5.6, 28, 0);
  { const o = cy(9, 0, 13, 1.6, 1.2, glossy('#ff4b4b'), { bounce: 13 }); o.userData.p.mesh = o; o.scale.y = .95; for (let k = 0; k < 5; k++) add(new THREE.SphereGeometry(.2, 8, 6), soft('#fff'), OX + 9 + Math.cos(k * 1.3) * 1, 1.2, OZ + 13 + Math.sin(k * 1.3) * 1, scene, false); cy(14, 3.9, 12, 2.1, .5, wood2); add(new THREE.CylinderGeometry(.4, .5, 3.9, 8), wood, OX + 14, 1.95, OZ + 12); keyAt(14, 5.6, 12, 1); }
  stairs(-6, 0, -1, -1, 0, 10, 2.4, wood2); bx(-16.4, 3.5, -1, 4.4, .3, 4.4, wood2); add(new THREE.CylinderGeometry(.5, .6, 3.5, 8), wood, OX - 16.4, 1.75, OZ - 1); bx(-16.4, 3.5, 2.6, 1.6, .25, 3, wood); bx(-16.4, 3.5, 5.6, 3, .3, 3, wood2); keyAt(-16.4, 5, 5.6, 2);
  [[6, -15, 1.2], [9.5, -12.5, 2.4], [13, -15, 3.6], [16.5, -17.5, 4.8]].forEach(([x, z, h]) => cy(x, h - .5, z, 1.4, .5, wood2)); keyAt(16.5, 6.1, -17.5, 3);
  chest(OX, 0, OZ - 31, true); chest(OX - 8, 0, OZ - 30); chest(OX + 8, 0, OZ - 30); chest(OX + 19, 0, OZ + 28); chest(OX - 21, 0, OZ + 12); chest(OX + 20, 0, OZ - 2); chest(OX - 18, 0, OZ - 15); sign3('💎 Schatz-Lichtung', OX, 4.5, OZ - 34, 4.6);
  keep.push([6.5, 35.5, 4], [9, 13, 4], [-12, 28, 7], [-11, -1, 8], [11, -15, 8], [0, -31, 10]);
  let n = 0, tries = 0; while (n < 64 && tries++ < 900) { const x = rand(-37, 37), z = rand(-37, 37); if (Math.hypot(x, z) > 37.5 || Math.abs(x) < 3.6 || [20, 6, -8, -22].some(g => Math.abs(z - g) < 2.2) || keep.some(k => Math.hypot(x - k[0], z - k[1]) < k[2])) continue; tree2(x, z, rand(1.3, 2.3)); n++; }
  for (let i = 0; i < 24; i++) { const x = rand(-36, 36), z = rand(-36, 36); if (Math.abs(x) < 3) continue; add(new THREE.CylinderGeometry(.07, .09, .4, 6), soft('#f3ead2'), OX + x, .2, OZ + z, scene, false); const c = add(new THREE.SphereGeometry(.26, 10, 8, 0, TAU, 0, Math.PI / 2), glossy(pick(['#ff4b4b', '#ffa24c', '#c58cff'])), OX + x, .38, OZ + z, scene, false); } }
function openGate(i) { const g = gates[i]; if (!g || g.open) return; g.open = true; const k = platforms.indexOf(g.p); if (k >= 0) platforms.splice(k, 1); Snd.yay(); showBanner(i === 3 ? '🔑 Letztes Tor offen! Hol den Schatz!' : `🔑 Schlüssel gefunden! Tor ${i + 1} ist offen`); earn(15); burstAt(P.root, 1, 26, ['🔑', '✨']); shake = .3; }

/* ---- 🏜️ Wüste mit Pyramide ---- */
{ const A = AREAS.wueste; OX = A.cx; OZ = A.cz; const sand = noiseTex('#efd08a', ['#e2bd70', '#f7e0a8', '#d6ac5c'], 900, 10); floorOf(46, sand);
  const stone = soft('#ffffff', { map: noiseTex('#e6c074', ['#d4aa5a', '#f0d290', '#c79a4a'], 300, 2), roughness: 1 }), PZ = -8, N = 8;
  for (let i = 0; i < N; i++) bx(0, i * 1.3, PZ, 26 - i * 3, 1.3, 26 - i * 3, stone);
  for (let j = 0; j < 24; j++) bx(0, 0, PZ + 13 - .5 * j - .25 + .5, 3.2, .4334 * (j + 1), .5, soft('#f7e6b8', { roughness: 1 }));
  chest(OX, N * 1.3, OZ + PZ, true); sign3('👑 Pyramiden-Spitze', OX, N * 1.3 + 3.4, OZ + PZ, 4.6);
  [[19, 14, 1.2], [22, 11, 2.3], [25, 14, 3.4], [22, 17.5, 4.5], [26, 20, 5.6]].forEach(([x, z, h], i) => { add(new THREE.CylinderGeometry(1.15, 1.25, h, 12), stone, OX + x, h / 2, OZ + z).userData.p = plat({ type: 'cyl', x: OX + x, z: OZ + z, r: 1.2, top: h, bottom: 0 }); if (i === 4) chest(OX + x, h, OZ + z); else coinItem(OX + x, h + 1.3, OZ + z); });
  const cg = soft('#3f9d5b', { roughness: .9 }); for (let i = 0; i < 18; i++) { const an = rand(0, TAU), r = rand(18, 37), x = Math.cos(an) * r, z = Math.sin(an) * r; if (Math.abs(x) < 4 && z > 0 || Math.hypot(x - 22, z - 15) < 7 || Math.hypot(x + 20, z - 14) < 8) continue; const g = new THREE.Group(), h = rand(1.8, 3.2); g.position.set(OX + x, 0, OZ + z); scene.add(g); caps(.32, h, cg, 0, h / 2 + .3, 0, g); caps(.2, .7, cg, .55, h * .6, 0, g); caps(.2, .5, cg, -.5, h * .45, 0, g); solids.push({ x: OX + x, z: OZ + z, r: .45, h: h + .6 }); }
  flat(new THREE.CircleGeometry(5.5, 40), new THREE.MeshPhysicalMaterial({ color: '#3fb8e8', roughness: .08, transparent: true, opacity: .85 }), OX - 20, OZ + 14, .04);
  for (const [x, z] of [[-26, 12], [-22, 20], [-15, 17], [-17, 9]]) tree2(x, z, 1.5, ['#4fb257', '#63c466'], '#9a7a4a'); chest(OX - 24, 0, OZ + 17); chest(OX + 28, 0, OZ - 14); chest(OX - 20, 0, OZ - 24);
  for (let i = 0; i < 10; i++) { const an = rand(0, TAU), r = rand(26, 44), d = add(new THREE.SphereGeometry(rand(4, 8), 14, 8), soft('#ffffff', { map: sand, roughness: 1 }), OX + Math.cos(an) * r, -1, OZ + Math.sin(an) * r, scene, false); d.scale.y = .28; if (r < 30) { d.position.x = OX + Math.cos(an) * 40; d.position.z = OZ + Math.sin(an) * 40; } } }

/* ---- 🎪 Spieleland: 30 Spiele (6 Arten in 5 Stufen) ---- */
const GT = [['coins', '🪙', 'Münz-Jagd', '#ffd23f'], ['ballon', '🎈', 'Ballon-Platzen', '#ff5fa8'], ['sterne', '🌟', 'Sternen-Regen', '#5fb8ff'], ['ringe', '⭕', 'Ring-Lauf', '#63dd7c'], ['kombo', '🤸', 'Kombo-Meister', '#c58cff'], ['melone', '🍉', 'Melonen-Regen', '#ff8f4c']];
const game = { on: false }, pads = [];
{ const A = AREAS.spiel; OX = A.cx; OZ = A.cz;
  const c = cv(256, 256), g = c.getContext('2d'); ['#ffe0f0', '#fff6c2', '#d9f3ff', '#e2ffd9'].forEach((col, i) => { g.fillStyle = col; g.fillRect(i % 2 * 128, (i >> 1) * 128, 128, 128); }); floorOf(46, tex(c, 9, 9));
  makeTramp(OX, OZ, 2.7, '#c58cff', 12);
  for (let n = 0; n < 30; n++) { const inner = n < 12, an = inner ? n * TAU / 12 : (n - 12) * TAU / 18 + .17, r = inner ? 16.5 : 24, x = OX + Math.cos(an) * r, z = OZ + Math.sin(an) * r, t = GT[n % 6];
    const m = add(new THREE.CylinderGeometry(1.4, 1.5, .16, 28), glossy(t[3]), x, .08, z); const sg = sign3(`${n + 1} ${t[1]}`, x, 2.5, z, 2.2, SAVE.done[n] ? '#b8ffb8' : '#ffffff'); pads.push({ x, z, m, n, sg }); if (SAVE.done[n]) m.material.color.set('#ffd23f'); }
  for (let i = 0; i < 12; i++) { const an = i * TAU / 12 + .26, x = OX + Math.cos(an) * 32, z = OZ + Math.sin(an) * 32; add(new THREE.CylinderGeometry(.1, .1, 5, 8), soft('#fff'), x, 2.5, z); const b = add(G_BALL, glossy(COLORS[i % COLORS.length]), x, 5.4, z); b.scale.setScalar(1.6); solids.push({ x, z, r: .3 }); }
  chest(OX + 29, 0, OZ + 22); chest(OX - 30, 0, OZ - 20); chest(OX + 5, 0, OZ - 34); }
const gname = n => `Spiel ${n + 1}: ${GT[n % 6][1]} ${GT[n % 6][2]}`;
function gpos(r0, r1) { const A = AREAS.spiel, an = rand(0, TAU), r = rand(r0, r1); return [A.cx + Math.cos(an) * r, A.cz + Math.sin(an) * r]; }
function ghit(it) { killItem(it); game.have++; sfx.star(); puff(it.x, it.m.position.y, it.z, 16, COLORS, 4, 4); }
function gspawn(type) {
  const L = game.L;
  if (type === 'coins') { const [x, z] = gpos(4, 13); game.tmp.push(item(mk(G_COIN, M_GOLD), x, 1, z, 1.25, ghit)); }
  if (type === 'ballon') { const [x, z] = gpos(4, 13), b = mk(G_BALL, glossy(pick(COLORS))); game.tmp.push(item(b, x, rand(2.3, 2.5 + L * .34), z, 1.15, it => { ghit(it); Snd.pop(); }, { spin: 0, bob: 1 })); }
  if (type === 'sterne') { const x = clamp(P.x + rand(-8, 8), AREAS.spiel.cx - 14, AREAS.spiel.cx + 14), z = clamp(P.z + rand(-8, 8), AREAS.spiel.cz - 14, AREAS.spiel.cz + 14); game.tmp.push(item(mk(G_STAR, M_GOLD), x, 15, z, 1.3, ghit, { vy: -(2.6 + L * .5), miss: killItem })); ringAt(x, .1, z, '#ffd23f', .7); }
  if (type === 'ringe') { let x, z, k = 0; do { [x, z] = gpos(4, 13); } while (k++ < 20 && Math.hypot(x - P.x, z - P.z) < 6); const m = mk(G_RING, new THREE.MeshBasicMaterial({ color: '#63ff8c', fog: false })); m.rotation.y = rand(0, 3); game.tmp.push(item(m, x, L > 2 && game.have % 2 ? 2.9 : 1.5, z, 1.5, it => { ghit(it); if (game.have < game.need) gspawn('ringe'); }, { spin: 1.5 })); }
  if (type === 'melone') { const x = P.x + rand(-2.6, 2.6), z = P.z + rand(-2.6, 2.6), m = mk(new THREE.SphereGeometry(.6, 14, 10), glossy('#2f9d4b')); game.tmp.push(item(m, x, 16, z, 1.15, it => { killItem(it); game.hearts--; shake = .5; puff(it.x, 1, it.z, 30, ['#ff4b4b', '#ff8fa8'], 5, 5); Snd.tone(180, 60, .3, 'sawtooth', .12); say(P, 'Autsch!'); q('gmName').textContent = gname(game.n) + ' ' + '❤️'.repeat(Math.max(0, game.hearts)); }, { vy: -(7 + L), miss: it => { killItem(it); puff(it.x, .3, it.z, 12, ['#ff6b8b', '#2f9d4b'], 4, 3); } })); ringAt(x, .1, z, '#ff4b4b', .8); }
}
function startGame(n) {
  if (ENV.id !== 'spiel' || game.on || P.state !== 'player') return; const type = GT[n % 6][0], L = Math.floor(n / 6) + 1;
  Object.assign(game, { on: true, n, type, L, have: 0, tmp: [], st: 0, hearts: 3, shown: -1 }); P.combo = 0;
  const cfg = { coins: [8 + 3 * L, 34], ballon: [6 + 2 * L, 38], sterne: [5 + 2 * L, 45], ringe: [5 + L, 20 + 3 * L], kombo: [3 + 2 * L, 45], melone: [15 + 5 * L, 15 + 5 * L] }[type]; game.need = cfg[0]; game.t = cfg[1];
  if (type === 'coins' || type === 'ballon') for (let i = 0; i < game.need; i++) gspawn(type); if (type === 'ringe') gspawn('ringe');
  q('gmName').textContent = gname(n) + (type === 'melone' ? ' ❤️❤️❤️' : ''); modeBar.classList.add('on'); Snd.yay();
  showBanner({ coins: 'Sammle alle Münzen!', ballon: 'Spring hoch und platze alle Ballons!', sterne: 'Fang die Sterne, bevor sie landen!', ringe: 'Lauf durch alle Ringe!', kombo: `Schaffe eine ${game.need}er-Kombo auf dem Trampolin!`, melone: 'Weich den Melonen aus!' }[type]);
}
function endGame(win, quiet) {
  if (!game.on) return; game.on = false; for (const it of game.tmp) killItem(it); modeBar.classList.remove('on'); if (quiet) return;
  if (!win) { showBanner('⏱ Fast geschafft! Probier es nochmal.'); Snd.tone(300, 150, .4, 'sine', .12); return; }
  const first = !SAVE.done[game.n], n = first ? 15 + 10 * game.L : 5; SAVE.done[game.n] = 1; saveT = .1; const p = pads[game.n]; p.m.material.color.set('#ffd23f');
  const cnt = Object.keys(SAVE.done).length; showBanner(`🏆 ${GT[game.n % 6][2]} geschafft! (${cnt}/30)`); Snd.yay(); burstAt(P.root, 1, 50); puff(P.x, P.y + 1, P.z, 90, COLORS, 7, 9); earn(n); quest('game');
  if (first && cnt === 30) setTimeout(() => { showBanner('👑 Alle 30 Spiele geschafft! +300 Münzen'); earn(300); Snd.yay(); }, 3200);
}
function gameFrame(dt) {
  const g = game; g.t -= dt;
  if (g.type === 'sterne' && (g.st -= dt) <= 0) { g.st = 1.25 - g.L * .13; gspawn('sterne'); }
  if (g.type === 'melone' && (g.st -= dt) <= 0) { g.st = Math.max(.28, .85 - g.L * .11); gspawn('melone'); }
  if (g.type === 'kombo') g.have = Math.max(g.have, P.combo);
  if (g.type === 'melone') g.have = Math.min(g.need, Math.floor(g.need - g.t));
  const s = Math.max(0, Math.ceil(g.t)); if (q('gmTime').textContent !== String(s)) q('gmTime').textContent = s;
  if (g.shown !== g.have) { g.shown = g.have; q('gmScore').textContent = g.have + '/' + g.need; }
  if (g.type === 'melone') { if (g.hearts <= 0) endGame(false); else if (g.t <= 0) endGame(true); }
  else if (g.have >= g.need) endGame(true); else if (g.t <= 0) endGame(false);
}

/* ---- Truhen in der Squishy-Welt ---- */
chest(-12, 0, 9); chest(12.5, 0, 10); chest(0, 0, -10); chest(Z.beach.x + 6, 0, Z.beach.z + 8.5); chest(Z.candy.x - 6, 0, Z.candy.z + 7); chest(Z.berg.x + 1.2, Z.berg.summit, Z.berg.z, true); chest(Z.rummel.x - 6, 0, Z.rummel.z + 5); chest(Z.laden.x + 5, 0, Z.laden.z + 4); chest(park.x, 0, park.z - 8); chest(Z.tor.x, 0, Z.tor.z - 3);
{ const s = document.createElement('span'); s.innerHTML = `🎁 <b id="gCh">0</b> / ${chests.length}`; ghud.querySelector('.g-stats').append(s); }

/* ---- Mitmach-Knopf für Rakete und Spiele ---- */
function extraAct(px, pz) {
  { const sa = ENV.R > 120 && !RIDE.on && !(ENV.id === 'land' && LD.build) ? siteAct(px, pz) : null; if (sa) return sa; }
  if (ENV.id === 'sport') return sportAct(px, pz);
  if (ENV.id === 'fabrik') return fabAct(px, pz);
  if (ENV.id === 'laden') return storeAct(px, pz);
  if (ENV.id === 'hafen') return hafenAct(px, pz);
  if (ENV.id === 'land') return landAct(px, pz);
  if (ENV.id === 'space' && !rk.on) { const sa = shipAct(px, pz) || hafenAct(px, pz) || pumpAct(px, pz) || tubeAct(px, pz); if (sa) return sa; }
  if (ENV.id === 'sky' && P.y < 2.5 && Math.hypot(px - LIFT.x, pz - LIFT.z) < 3) return { k: 'lift', t: '☁️ Mit dem Wolken-Aufzug zum Schloss', fn: liftGo };
  if (ENV.id === 'space' && !rk.on) { const p = AREAS.space.pad; if (Math.hypot(px - p.x, pz - p.z) < 3.4 && P.y > p.y - 1) return { k: 'rk', t: '🚀 Rakete starten', fn: startRocket }; }
  if (ENV.id === 'spiel' && !game.on) for (const p of pads) if (Math.hypot(px - p.x, pz - p.z) < 1.6) return { k: 'g' + p.n, t: `▶ ${gname(p.n)} · Stufe ${Math.floor(p.n / 6) + 1}`, fn: () => startGame(p.n) };
  return null;
}

/* ---- Echtes Spielgefühl: Staub, Wackeln, Schritte ---- */
let shake = 0, stepT = 0;
function onJump(a) { puff(a.x, a.y + .1, a.z, 8, ['#ffffff', '#e8e0d0'], 2.2, 1.2); }
function landFx(a, v) { if (v < -5) { puff(a.x, a.y + .1, a.z, Math.min(26, 6 - v * 1.2), ENV.id === 'space' ? ['#c9cbe0', '#ffffff'] : ['#ffffff', '#e8e0d0', '#d8c8a8'], 3.2, 1.4); ringAt(a.x, a.y + .06, a.z, '#ffffff', .5); if (v < -13) shake = Math.min(.5, -v / 50); } }
function postCam(dt) {
  if (shake > 0) { shake = Math.max(0, shake - dt * 1.6); camera.position.x += Math.sin(time * 71) * shake * .35; camera.position.y += Math.cos(time * 83) * shake * .35; }
  dome.position.copy(camera.position); skyPts.position.copy(camera.position);
}
function extras2(dt) {
  portalCool -= dt;
  if (portalCool <= 0 && P.state === 'player' && !rk.on && P.y < 2.5) for (const p of portals) if (Math.abs(P.x - p.x) < 1.5 && Math.abs(P.z - p.z) < 1.5 && Math.hypot(P.x - p.x, P.z - p.z) < 1.25) { goArea(p.target); break; }
  for (let i = items.length; i--;) { const it = items[i]; if (!it.live) { items.splice(i, 1); continue; }
    if (it.vy) { it.m.position.y += it.vy * dt; if (it.m.position.y < .35) { it.miss(it); continue; } } else if (it.bob) it.m.position.y = it.y + Math.sin(time * 2 + it.x) * .18;
    if (it.spin) it.m.rotation.y += it.spin * dt;
    if (Math.abs(P.x - it.x) < 3 && Math.hypot(P.x - it.x, P.y + .7 - it.m.position.y, P.z - it.z) < it.r) it.on(it); }
  for (const c of chests) { if (!c.open) { if (Math.abs(P.x - c.x) < 2 && Math.hypot(P.x - c.x, P.y - c.y, P.z - c.z) < (c.big ? 2.1 : 1.6)) openChest(c); else c.g.scale.y = c.g.scale.x * (1 + Math.sin(time * 4 + c.x) * .03); }
    else if (c.a < 1) { c.a = Math.min(1, c.a + dt * 2.2); c.lid.rotation.x = -1.9 * (1 - Math.pow(1 - c.a, 3)); c.glow.material.opacity = Math.sin(c.a * Math.PI) * .8; c.glow.scale.setScalar(1 + c.a * 2.5); } }
  for (const g of gates) if (g.open && g.y > -9.2) { g.y -= dt * 5; g.door.position.y = 4.5 + g.y; }
  if (propeller && propeller.parent) propeller.rotation.y += dt * 18;
  if (game.on && active && !MS.panelOpen && pickBox.hidden) gameFrame(dt);
  if (P.state === 'player' && P.grounded && !ENV.dive && Math.hypot(P.vx, P.vz) > 3 && (stepT -= dt) <= 0) { stepT = .26; Snd.tone(rand(150, 190), 90, .04, 'sine', .035); puff(P.x, P.y + .05, P.z, 1, ['#ffffff'], .8, .7); }
  if (ENV.dive && Math.random() < dt * 6) puff(P.x + rand(-.3, .3), P.y + 1.3, P.z, 1, ['#dff6ff'], .3, -2.5);
}
q('gmStop').onclick = () => RIDE.on === 'ship' ? shipEnd() : rk.on ? endRocket(true) : game.on ? endGame(false, true) : endMode(true);
applyPrizes(); paintGame();
Object.assign(MS.game, { goArea, AREAS, startGame, startRocket, game, rk, chests, items, gates, HATS, SAVE, dress, }); Object.defineProperty(MS.game, 'env', { get: () => ENV });

/* ================= Profil, Sammlung, Mein Zimmer, Tages-Geschenk, Erfolge, Feste ================= */
SAVE.st = SAVE.st || {}; SAVE.col = SAVE.col || {}; SAVE.sec = SAVE.sec || {}; SAVE.ach = SAVE.ach || {}; SAVE.seen = SAVE.seen || {}; SAVE.room = Object.assign({ wall: '#ffd9ec', deko: {} }, SAVE.room);
const TITLES = [[1, 'Neuling'], [5, 'Squishy-Fan'], [10, 'Squishy-Sammler'], [20, 'Squishy-Meister'], [50, 'Squishy-Legende']];
const titleOf = l => TITLES.filter(t => t[0] <= l).pop()[1];
const RAR = [['Normal', '#dfe6f2', 10], ['Selten', '#9bd8ff', 20], ['Episch', '#d9b8ff', 40], ['Legendär', '#ffd23f', 80]];
const rarOf = (() => { const o = [...PRODUCTS].sort((a, b) => b.price - a.price), m = {}; o.forEach((p, i) => { m[p.id] = i < 2 ? 3 : i < 6 ? 2 : i < 12 ? 1 : 0; }); return id => m[id] || 0; })();
function stat(type, v = 1, isMax) { SAVE.st[type] = isMax ? Math.max(SAVE.st[type] || 0, v) : (SAVE.st[type] || 0) + v; if (type === 'star' && FEST) earn(5, true); }
function collect(id, quiet) {
  if (SAVE.col[id]) return; SAVE.col[id] = 1; saveT = .2; const p = PRODUCTS.find(o => o.id === id), r = RAR[rarOf(id)]; if (quiet || !p) return;
  setTimeout(() => { showBanner(`🧸 Neu in deiner Sammlung: ${p.name} (${r[0]})`); Snd.yay(); earn(r[2]); }, 900);
}
collect(P.p.id, true);
const st = k => SAVE.st[k] || 0, cnt = o => Object.keys(o).length;
const ACH = [['⭐', 'Erster Stern', () => st('star') >= 1], ['🌟', '50 Sterne gesammelt', () => st('star') >= 50], ['🎁', '10 Truhen geöffnet', () => st('chest') >= 10], ['💎', '30 Truhen geöffnet', () => st('chest') >= 30],
  ['🤸', '10er-Kombo', () => st('combo') >= 10], ['🚀', '30 Brocken abgeschossen', () => st('rock') >= 30], ['🎪', '10 Spiele gewonnen', () => cnt(SAVE.done) >= 10], ['👑', 'Alle 30 Spiele gewonnen', () => cnt(SAVE.done) >= 30],
  ['🧸', '10 Squishys gesammelt', () => cnt(SAVE.col) >= 10], ['📚', 'Alle Squishys gesammelt', () => cnt(SAVE.col) >= PRODUCTS.length], ['🤫', 'Alle 6 Geheim-Squishys', () => cnt(SAVE.sec) >= 6], ['🗺️', 'Alle Welten besucht', () => cnt(SAVE.seen) >= 7],
  ['🔟', 'Level 10 erreicht', () => lvl >= 10], ['🔥', '7 Tage in Folge gespielt', () => (SAVE.streak || 0) >= 7], ['🏠', '5 Deko-Sachen im Zimmer', () => cnt(SAVE.room.deko) >= 5], ['👗', '5 Outfits', () => cnt(SAVE.hats) >= 5], ['🦪', '20 Perlen gefunden', () => st('pearl') >= 20], ['💥', '50× geknackt', () => st('knack') >= 50]];

/* ---- Feste nach Datum ---- */
const FEST = (() => { const d = new Date(), m = d.getMonth() + 1, t = d.getDate(); if (m === 10) return ['🎃', 'Halloween-Fest']; if (m === 12 || (m === 1 && t <= 6)) return ['❄️', 'Winter-Fest']; if (m === 2 && t <= 14) return ['💖', 'Valentins-Fest']; if (m === 3 || m === 4) return ['🐣', 'Frühlings-Fest']; return null; })();

/* ---- Tages-Geschenk und Tages-Aufgaben ---- */
const dayKey = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
let dailyChecked = false, giftToday = 0;
function checkDaily() {
  const now = new Date(), today = dayKey(now); if (SAVE.day === today) return;
  const y = new Date(now); y.setDate(y.getDate() - 1); SAVE.streak = SAVE.day === dayKey(y) ? (SAVE.streak || 0) + 1 : 1; SAVE.day = today;
  const seed = now.getDate() + now.getMonth() * 31, a = seed % QUESTS.length, b = (seed * 7 + 3) % QUESTS.length, c = (seed * 13 + 5) % QUESTS.length;
  SAVE.daily = [...new Set([a, b, c])].map(i => ({ i, p: 0 }));
  giftToday = (20 + 10 * Math.min(SAVE.streak, 7)) * (FEST ? 2 : 1); saveT = .1;
  setTimeout(() => { earn(giftToday, true); Snd.yay(); burstAt(P.root, 1, 40, ['🎁', '🪙', '✨']); openPick('book', 'heute'); }, 1500);
}
function dquest(type, v = 1, isMax) {
  for (const m of SAVE.daily || []) { const d = QUESTS[m.i]; if (!d || d[0] !== type || m.p >= d[1]) continue; m.p = isMax ? Math.max(m.p, v) : m.p + v; saveT = .6;
    if (m.p >= d[1]) setTimeout(() => { showBanner(`☀️ Tages-Aufgabe geschafft: ${d[2]}!`); Snd.yay(); earn(d[3] * 2); }, 1200); }
}

/* ---- Geheim-Squishys: in jeder Abenteuer-Welt ist einer versteckt ---- */
const SECRETS = { sky: [-30, 1, -20, 3], space: [30, 1, -24, 7], water: [-19.5, 4.4, -8, 11], wald: [-31, 1, -30, 14], wueste: [0, 1, -31, 17], spiel: [-34, 1, 10, 19] };
for (const k in SECRETS) { if (SAVE.sec[k]) continue; const [x, y, z, pi] = SECRETS[k], A = AREAS[k], m = makeSquishy(PRODUCTS[pi % PRODUCTS.length]); m.root.scale.setScalar(.75);
  const halo = add(new THREE.TorusGeometry(.9, .06, 8, 30), new THREE.MeshBasicMaterial({ color: '#ffd23f', fog: false }), 0, .1, 0, m.root, false); halo.rotation.x = Math.PI / 2;
  item(m.root, A.cx + x, y - 1 + .05, A.cz + z, 1.7, it => { killItem(it); SAVE.sec[k] = 1; saveT = .1; Snd.yay(); showBanner(`🤫 Geheim-Squishy gefunden! (${cnt(SAVE.sec)}/6)`); earn(50); burstAt(P.root, 1, 50, ['🤫', '✨', '💛']); puff(it.x, it.y + 1, it.z, 80, ['#ffd23f', '#fff6c2'], 6, 8); }, { spin: 1.2 }); }

/* ---- 🏠 Mein Zimmer ---- */
AREAS.zimmer = { id: 'zimmer', n: 'Mein Zimmer', i: '🏠', d: 'Deine Sammlung und deine Deko', c: [-1500, -1500], cx: -1500, cz: -1500, R: 13.4, g: 1, sp: 1, s: [0, 6], th: { sky: ['#ffb8dc', '#ffd0e8', '#ffe6f2', '#fff6fb', '#ffe6f2', '#ffd0e8'], fog: ['#fff0f8', 40, 160], hemi: ['#ffffff', '#ffd9ec', 1.05], sun: ['#fff2d8', 2.2] } };
const room = { figs: {}, built: {}, wallM: soft(SAVE.room.wall, { roughness: .95 }) };
const DEKO = { teppich: ['🟣', 'Kuschel-Teppich', 30], pflanze: ['🪴', 'Pflanze', 30], lampe: ['💡', 'Steh-Lampe', 45], sofa: ['🛋️', 'Sofa', 70], bett: ['🛏️', 'Bett', 80], kiste: ['🧺', 'Spiel-Kiste', 45], lichter: ['✨', 'Lichter-Kette', 60], poster: ['🖼️', 'Poster', 35], disco: ['🪩', 'Disco-Kugel', 120], tramp: ['🤸', 'Zimmer-Trampolin', 150] };
{ const A = AREAS.zimmer; OX = A.cx; OZ = A.cz;
  const fl = add(new THREE.PlaneGeometry(21, 21), soft('#ffffff', { map: noiseTex('#d9a066', ['#c98f55', '#e6b47c', '#b97f48'], 500, 4, 7), roughness: .9 }), OX, .01, OZ, scene, false); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true;
  const wall = (x, z, w, d) => { const o = add(new THREE.BoxGeometry(w, 7, d), room.wallM, OX + x, 3.5, OZ + z); plat({ type: 'box', x: OX + x, z: OZ + z, w, d, top: 7, bottom: 0 }); return o; };
  wall(0, -10.4, 21.6, .6); wall(-10.5, 0, .6, 21); wall(10.5, 0, .6, 21); plat({ type: 'box', x: OX, z: OZ + 10.6, w: 21.6, d: .4, top: 7, bottom: 0 });
  for (let r = 0; r < 3; r++) add(new THREE.BoxGeometry(19.6, .14, 1.1), soft('#ffffff', { roughness: .6 }), OX, 1.5 + r * 1.65, OZ - 9.6);
  sign3('🧸 Meine Sammlung', OX, 7.9, OZ - 10, 5); portal(OX + 8, OZ + 8, '#ffd23f', '🏡 Zurück', 'hub', OX, OZ);
  const win = add(new THREE.PlaneGeometry(3, 2.4), new THREE.MeshBasicMaterial({ color: '#bfe9ff' }), OX - 10.15, 4, OZ - 3, scene, false); win.rotation.y = Math.PI / 2; }
function buildDeko(k) {
  if (room.built[k]) return; room.built[k] = 1; const A = AREAS.zimmer, X = A.cx, Zc = A.cz; OX = X; OZ = Zc;
  if (k === 'teppich') { flat(new THREE.CircleGeometry(4.2, 40), soft('#c58cff', { roughness: 1 }), X, Zc + 1, .03); flat(new THREE.RingGeometry(3.2, 3.6, 40), soft('#ffffff', { roughness: 1 }), X, Zc + 1, .04); }
  if (k === 'pflanze') for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(.45, .35, .7, 14), glossy('#ff8f4c'), X + s * 9.2, .35, Zc + 9); for (let i = 0; i < 5; i++) add(new THREE.SphereGeometry(.42, 10, 8), soft('#3fbf5c', { roughness: 1, flatShading: true }), X + s * 9.2 + rand(-.4, .4), 1.1 + i * .32, Zc + 9 + rand(-.4, .4)); solids.push({ x: X + s * 9.2, z: Zc + 9, r: .5 }); }
  if (k === 'lampe') { add(new THREE.CylinderGeometry(.06, .06, 3.4, 8), soft('#555'), X + 7.6, 1.7, Zc - 2); add(new THREE.CylinderGeometry(.35, .7, .8, 16, 1, true), new THREE.MeshStandardMaterial({ color: '#ffe98a', emissive: '#ffd23f', emissiveIntensity: .9, side: THREE.DoubleSide }), X + 7.6, 3.6, Zc - 2); const l = new THREE.PointLight('#ffe9a0', 14, 12); l.position.set(X + 7.6, 3.3, Zc - 2); scene.add(l); solids.push({ x: X + 7.6, z: Zc - 2, r: .3 }); }
  if (k === 'sofa') { const m = glossy('#5fb8ff', { roughness: .8 }); bx(8.6, 0, 3.4, 1.9, .8, 4.6, m); add(new THREE.BoxGeometry(.6, 1.3, 4.6), m, X + 9.6, 1.25, Zc + 3.4); for (const s of [-1, 1]) add(new THREE.BoxGeometry(1.9, .5, .5), m, X + 8.6, 1.05, Zc + 3.4 + s * 2.05); }
  if (k === 'bett') { bx(-7.6, 0, 4, 4.2, .9, 5.4, soft('#ffffff')); add(new THREE.BoxGeometry(4.2, .25, 4), glossy('#ff8fc7', { roughness: .9 }), X - 7.6, 1, Zc + 4.6); add(new THREE.BoxGeometry(2.4, .3, 1), soft('#fff6fb'), X - 7.6, 1.05, Zc + 1.9); add(new THREE.BoxGeometry(4.4, 1.9, .3), soft('#9a6a3a'), X - 7.6, .95, Zc + 1.2); }
  if (k === 'kiste') { bx(-8.6, 0, -5.4, 1.8, 1.1, 1.8, glossy('#ffd23f')); for (let i = 0; i < 4; i++) add(G_BALL, glossy(COLORS[i % COLORS.length]), X - 8.6 + rand(-.5, .5), 1.3, Zc - 5.4 + rand(-.5, .5)).scale.setScalar(.7); }
  if (k === 'lichter') for (let i = 0; i < 22; i++) { const col = COLORS[i % COLORS.length]; add(new THREE.SphereGeometry(.13, 8, 6), new THREE.MeshBasicMaterial({ color: col }), X - 9.9 + i * .94, 6.55 - Math.abs(Math.sin(i * .75)) * .35, Zc - 9.95, scene, false); }
  if (k === 'poster') { const c = cv(256, 320), g = c.getContext('2d'); g.fillStyle = '#7a4fe0'; g.fillRect(0, 0, 256, 320); g.font = '150px serif'; g.textAlign = 'center'; g.fillText('🍉', 128, 190); g.fillStyle = '#fff'; g.font = '700 34px Fredoka, sans-serif'; g.fillText('MelonSquish', 128, 280); const p = add(new THREE.PlaneGeometry(2.4, 3), new THREE.MeshBasicMaterial({ map: tex(c) }), X + 10.15, 4, Zc - 5, scene, false); p.rotation.y = -Math.PI / 2; }
  if (k === 'disco') { const b = add(new THREE.IcosahedronGeometry(.8, 1), new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 1, roughness: .12, flatShading: true }), X, 6.2, Zc); add(new THREE.CylinderGeometry(.03, .03, 1.2, 6), soft('#555'), X, 7.2, Zc, scene, false); movers.push((t, dt) => { b.rotation.y += dt * 1.4; if (ENV.id === 'zimmer' && Math.random() < dt * 5) puff(X + rand(-8, 8), rand(1, 6), Zc + rand(-8, 8), 1, COLORS, .3, .5); }); }
  if (k === 'tramp') makeTramp(X - 1.5, Zc + 5.6, 1.9, '#63dd7c', 11);
}
function roomRefresh() {
  const A = AREAS.zimmer, ids = [...PRODUCTS.filter(p => SAVE.col[p.id]).map(p => p.id), ...Object.keys(SAVE.sec).map(k => 'sec:' + k)];
  ids.forEach((id, n) => { if (room.figs[id] || n >= 27) return; const sec = id.startsWith('sec:'), p = sec ? PRODUCTS[SECRETS[id.slice(4)][3] % PRODUCTS.length] : PRODUCTS.find(o => o.id === id), m = makeSquishy(p);
    m.root.scale.setScalar(.42); m.root.position.set(A.cx - 8.8 + (n % 9) * 2.2, 1.57 + Math.floor(n / 9) * 1.65, A.cz - 9.6); if (sec) { const h = add(new THREE.TorusGeometry(.9, .07, 8, 24), new THREE.MeshBasicMaterial({ color: '#ffd23f' }), 0, .1, 0, m.root, false); h.rotation.x = Math.PI / 2; } scene.add(m.root); room.figs[id] = m; });
  for (const k in SAVE.room.deko) if (DEKO[k]) buildDeko(k);
}

/* ---- Das Squishy-Buch: Profil, Sammlung, Erfolge, Heute, Zimmer, Rekorde ---- */
const TABS = [['profil', '👤 Profil'], ['sammlung', '🧸 Sammlung'], ['erfolge', '🏅 Erfolge'], ['heute', '☀️ Heute'], ['zimmer', '🏠 Zimmer'], ['rekorde', '🏆 Rekorde']];
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
function bookHTML(tab = 'profil') {
  let h = '<div class="g-tabs">' + TABS.map(t => `<button data-t="${t[0]}" class="${t[0] === tab ? 'on' : ''}">${t[1]}</button>`).join('') + '</div>';
  if (tab === 'profil') { const a = LEVELS[lvl - 1], b = LEVELS[lvl], pc = b ? Math.round(clamp((SAVE.xp - a) / (b - a), 0, 1) * 100) : 100;
    h += `<div class="g-prof"><div class="g-ava" style="background:${P.p.color}">${HATS[SAVE.hat] && owns(SAVE.hat) ? HATS[SAVE.hat][0] : '🧸'}</div><div><label>Dein Spitzname <input id="gName" maxlength="14" placeholder="Spitzname" value="${esc(SAVE.name || '')}"></label><p class="g-title">${titleOf(lvl)} · Level ${lvl}</p><div class="g-xp"><i style="width:${pc}%"></i></div><p class="g-small">${SAVE.xp}${b ? ' / ' + b : ''} XP · ${pc} %${b ? '' : ' · höchstes Level'}</p></div></div>
    <div class="g-facts">${[['🪙', SAVE.coins, 'Münzen'], ['⭐', st('star'), 'Sterne'], ['🎁', st('chest'), 'Truhen'], ['🧸', cnt(SAVE.col) + '/' + PRODUCTS.length, 'Squishys'], ['🤫', cnt(SAVE.sec) + '/6', 'Geheime'], ['🎪', cnt(SAVE.done) + '/30', 'Spiele'], ['🤸', st('combo'), 'Beste Kombo'], ['🔥', SAVE.streak || 0, 'Tage in Folge'], ['🏅', cnt(SAVE.ach) + '/' + ACH.length, 'Erfolge']].map(f => `<div><i>${f[0]}</i><b>${f[1]}</b><span>${f[2]}</span></div>`).join('')}</div>
    <p class="g-small">Nächster Titel: ${(TITLES.find(t => t[0] > lvl) || ['', 'alle geschafft'])[1]}${TITLES.find(t => t[0] > lvl) ? ' ab Level ' + TITLES.find(t => t[0] > lvl)[0] : ''}. Du spielst gerade als ${P.p.name}.</p><div class="g-two"><button data-o2="prize">🏅 Level-Preise</button><button data-a="zimmer">🏠 Ins Zimmer</button></div>`; }
  if (tab === 'sammlung') h += `<p class="g-sub">Stups ein Squishy in der Welt an, dann kommt es in deine Sammlung. ${cnt(SAVE.col)} von ${PRODUCTS.length} gefunden.</p><div class="g-coll">` + PRODUCTS.map(p => { const r = RAR[rarOf(p.id)], has = SAVE.col[p.id]; return `<a ${has ? `href="#/squishy/${p.id}"` : ''} class="${has ? 'has' : ''}" style="--rc:${r[1]}"><i style="background:${has ? p.color : '#cfcfd8'}">${has ? '' : '?'}</i><b>${has ? p.name : '???'}</b><em>${r[0]}</em>${has ? '<span>Im Shop ansehen ›</span>' : ''}</a>`; }).join('') +
    Object.keys(SECRETS).map(k => `<a class="${SAVE.sec[k] ? 'has' : ''}" style="--rc:#ffd23f"><i style="background:${SAVE.sec[k] ? '#ffd23f' : '#cfcfd8'}">${SAVE.sec[k] ? '🤫' : '?'}</i><b>${SAVE.sec[k] ? 'Geheim: ' + AREAS[k].n : '???'}</b><em>Geheim</em>${SAVE.sec[k] ? '' : `<span>Versteckt: ${AREAS[k].i}</span>`}</a>`).join('') + '</div>';
  if (tab === 'erfolge') h += `<p class="g-sub">${cnt(SAVE.ach)} von ${ACH.length} Erfolgen. Jeder bringt 25 🪙.</p><div class="g-ach">` + ACH.map((a, i) => `<div class="${SAVE.ach[i] ? 'on' : ''}"><i>${SAVE.ach[i] ? a[0] : '🔒'}</i><b>${a[1]}</b></div>`).join('') + '</div>';
  if (tab === 'heute') h += (giftToday ? `<div class="g-gift">🎁 Tages-Geschenk: <b>+${giftToday} 🪙</b><br>Tag ${SAVE.streak} in Folge! Komm morgen wieder, dann gibt es mehr.</div>` : `<p class="g-sub">Dein Tages-Geschenk hast du heute schon bekommen. Tag ${SAVE.streak || 1} in Folge.</p>`) + (FEST ? `<div class="g-fest">${FEST[0]} <b>${FEST[1]}!</b> Heute gibt es doppeltes Tages-Geschenk und +5 🪙 extra für jeden Stern.</div>` : '') +
    '<h4 class="g-h4">Tages-Aufgaben (doppelte Münzen)</h4><div class="g-day">' + (SAVE.daily || []).map(m => { const d = QUESTS[m.i]; return d ? `<p class="${m.p >= d[1] ? 'done' : ''}"><span>${m.p >= d[1] ? '✅' : '🎯'} ${d[2]}</span><b>${Math.min(m.p, d[1])}/${d[1]} · ${d[3] * 2} 🪙</b></p>` : ''; }).join('') + '</div>';
  if (tab === 'zimmer') h += `<p class="g-sub">Kauf Deko für dein Zimmer. Du hast ${SAVE.coins} 🪙.</p><div class="g-cards g-hats">` + Object.entries(DEKO).map(([k, d]) => `<button data-d="${k}" class="${SAVE.room.deko[k] ? 'on' : 'lock'}"><i>${d[0]}</i><b>${d[1]}</b><em>${SAVE.room.deko[k] ? 'Steht im Zimmer' : d[2] + ' 🪙'}</em></button>`).join('') + '</div><h4 class="g-h4">Wandfarbe</h4><div class="g-walls">' + ['#ffd9ec', '#d9f3ff', '#e2ffd9', '#fff6c2', '#e6d9ff', '#ffe0c2'].map(c => `<button data-wc="${c}" style="background:${c}" class="${SAVE.room.wall === c ? 'on' : ''}" aria-label="Wandfarbe"></button>`).join('') + '</div><div class="g-two"><button data-a="zimmer">🏠 Ins Zimmer gehen</button></div>';
  if (tab === 'rekorde') h += '<div class="g-day">' + [['⭐ Sternen-Jagd', SAVE.best.stars], ['🤸 Trampolin-Meister', SAVE.best.tramp], ['🏃 Fang die Squishys', SAVE.best.fang], ['🚀 Raketen-Flug', SAVE.best.rocket], ['🤸 Beste Kombo', st('combo')]].map(r => `<p><span>${r[0]}</span><b>${r[1] || 0}</b></p>`).join('') + '</div><p class="g-small">Das sind deine eigenen Rekorde auf diesem Gerät. Eine Rangliste mit anderen Kindern gibt es noch nicht, dafür bräuchte das Spiel Online-Konten.</p>';
  return h;
}
function pick3(b) {
  const d = b.dataset;
  if (d.t) { openPick('book', d.t); return true; }
  if (d.o2) { openPick(d.o2); return true; }
  if (d.d) { const k = d.d; if (!SAVE.room.deko[k]) { const pr = DEKO[k][2]; if (SAVE.coins < pr) { toast(`Dir fehlen noch ${pr - SAVE.coins} Münzen.`); return true; } SAVE.coins -= pr; SAVE.room.deko[k] = 1; saveT = .1; Snd.yay(); paintGame(); if (ENV.id === 'zimmer') buildDeko(k); } openPick('book', 'zimmer'); return true; }
  if (d.wc) { SAVE.room.wall = d.wc; room.wallM.color.set(d.wc); saveT = .1; openPick('book', 'zimmer'); return true; }
  return false;
}
pickBox.addEventListener('change', e => { if (e.target.id === 'gName') { SAVE.name = e.target.value.trim().slice(0, 14); saveT = .1; } });
pickBox.addEventListener('click', e => { if (e.target.closest('.g-coll a.has')) closePick(); });
let achT = 2, lastEnv = 'hub';
function extras3(dt) {
  fpSync();
  if (active && !dailyChecked) { dailyChecked = true; checkDaily(); }
  if (ENV.id !== lastEnv) { lastEnv = ENV.id; if (ENV.id !== 'hub' && !SAVE.seen[ENV.id]) { SAVE.seen[ENV.id] = 1; saveT = .2; } if (ENV.id === 'zimmer') roomRefresh(); }
  if ((achT -= dt) <= 0) { achT = 1.5; for (let i = 0; i < ACH.length; i++) if (!SAVE.ach[i] && ACH[i][2]()) { SAVE.ach[i] = 1; saveT = .1; showBanner(`🏅 Erfolg: ${ACH[i][1]}! +25 Münzen`); Snd.yay(); earn(25); burstAt(P.root, 1, 30, ['🏅', '✨']); break; } }
}
Object.assign(MS.game, { collect, roomRefresh, checkDaily, ACH });

/* ================= 🏪 Der Squishy-Laden zum Reingehen: echte Regale, Marmorboden, Deckenlampen ================= */
AREAS.laden = { id: 'laden', n: 'Squishy-Laden', i: '🏪', d: 'Lauf durch den Laden und leg Squishys in den Korb', c: [1500, -1500], cx: 1500, cz: -1500, R: 16.5, g: 1, sp: 1, s: [0, 6.5], indoor: true, th: { sky: ['#f4e6cf', '#f8eedd', '#fbf5ea', '#ffffff', '#f8eedd', '#efe0c8'], fog: ['#fbf3e6', 60, 200], hemi: ['#fff8ee', '#d8c4a8', .62], sun: ['#fff1d6', 1.5] } };
AREAS.zimmer.indoor = true;
const stands = [], store = { focus: null };
{ const A = AREAS.laden; OX = A.cx; OZ = A.cz; const W = 27, D = 21, H = 6.2;
  /* Marmor-Fliesen */
  const mc = cv(256, 256), mg = mc.getContext('2d'); mg.fillStyle = '#f5efe6'; mg.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 26; i++) { mg.strokeStyle = `rgba(150,135,120,${rand(.05, .16)})`; mg.lineWidth = rand(.6, 2.2); mg.beginPath(); let x = rand(0, 256), y = rand(0, 256); mg.moveTo(x, y); for (let k = 0; k < 5; k++) { x += rand(-60, 60); y += rand(-60, 60); mg.lineTo(x, y); } mg.stroke(); }
  mg.strokeStyle = '#cfc4b6'; mg.lineWidth = 5; mg.strokeRect(0, 0, 256, 256);
  const fl = add(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: tex(mc, 9, 7), roughness: .5, metalness: 0 }), OX, .01, OZ, scene, false); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true;
  /* Holz */
  const wc = cv(256, 256), wg = wc.getContext('2d'); wg.fillStyle = '#d9b27c'; wg.fillRect(0, 0, 256, 256); for (let i = 0; i < 70; i++) { wg.strokeStyle = `rgba(${pick(['120,80,40', '90,60,30', '240,210,160'])},${rand(.08, .22)})`; wg.lineWidth = rand(.5, 2.5); const y = rand(0, 256); wg.beginPath(); wg.moveTo(0, y); wg.bezierCurveTo(80, y + rand(-6, 6), 170, y + rand(-6, 6), 256, y + rand(-4, 4)); wg.stroke(); }
  const wood = new THREE.MeshStandardMaterial({ map: tex(wc, 1, 1), roughness: .55 }), woodD = new THREE.MeshStandardMaterial({ map: tex(wc, 1, 1), color: '#b98a5a', roughness: .6 });
  /* Wände zeigen nur nach innen, damit die Kamera von außen hineinsehen kann */
  const pc = cv(64, 256), pg = pc.getContext('2d'); pg.fillStyle = '#fff4e2'; pg.fillRect(0, 0, 64, 256); pg.fillStyle = '#ffe3ef'; pg.fillRect(0, 0, 32, 256);
  const wallM = new THREE.MeshStandardMaterial({ map: tex(pc, 14, 1), roughness: .95 }), trim = glossy('#ff5fa8');
  const wallP = (x, z, w, ry) => { const o = add(new THREE.PlaneGeometry(w, H), wallM, OX + x, H / 2, OZ + z, scene, false); o.rotation.y = ry; o.receiveShadow = true; const t = add(new THREE.PlaneGeometry(w, .9), trim, OX + x + Math.sin(ry) * .02, .45, OZ + z + Math.cos(ry) * .02, scene, false); t.rotation.y = ry; };
  wallP(0, -D / 2, W, 0); wallP(-W / 2, 0, D, Math.PI / 2); wallP(W / 2, 0, D, -Math.PI / 2);
  for (const [x, z, w, d] of [[0, -D / 2 - .3, W + 1, .6], [-W / 2 - .3, 0, .6, D], [W / 2 + .3, 0, .6, D], [0, D / 2 + .2, W + 1, .4]]) plat({ type: 'box', x: OX + x, z: OZ + z, w, d, top: 9, bottom: 0 });
  /* Decke mit Lampen: die Kugeln leuchten, dazu echtes Lampenlicht */
  const ceil = add(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff6e8', emissiveIntensity: .35, roughness: .8 }), OX, H, OZ, scene, false); ceil.rotation.x = Math.PI / 2;
  const bulbM = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff0c8', emissiveIntensity: 2.6 }), lampM = soft('#2b2b33', { metalness: .6, roughness: .4 });
  for (const lx of [-8.5, 0, 8.5]) for (const lz of [-4.5, 3.5]) { add(new THREE.CylinderGeometry(.03, .03, .9, 6), lampM, OX + lx, H - .45, OZ + lz, scene, false); add(new THREE.CylinderGeometry(.22, .5, .4, 16, 1, true), new THREE.MeshStandardMaterial({ color: '#ff5fa8', side: THREE.DoubleSide, roughness: .5 }), OX + lx, H - 1.05, OZ + lz, scene, false); add(new THREE.SphereGeometry(.2, 16, 12), bulbM, OX + lx, H - 1.2, OZ + lz, scene, false); }
  for (const [lx, lz] of [[-8.5, -1], [0, -1], [8.5, -1]]) { const l = new THREE.PointLight('#ffe9c4', 15, 17, 1.6); l.position.set(OX + lx, H - 1.3, OZ + lz); scene.add(l); }
  sign3('🏪 Squishy-Laden', OX, 5.3, OZ - D / 2 + .1, 7);
  /* Regal: Seiten, Rückwand, drei Bretter, Preisschilder an der Kante */
  const UW = 4.7, UD = .85, UH = 3.3, BY = [.5, 1.55, 2.6];
  const priceTex = p => { const c = cv(128, 48), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 48); g.strokeStyle = '#e0338a'; g.lineWidth = 5; g.strokeRect(0, 0, 128, 48); g.fillStyle = '#e0338a'; g.font = '700 30px Fredoka, "Arial Rounded MT Bold", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.price.toFixed(2).replace('.', ',') + ' €', 64, 26); return tex(c); };
  let pi = 0;
  const unit = (ux, uz, ry) => { const g = new THREE.Group(); g.position.set(OX + ux, 0, OZ + uz); g.rotation.y = ry; scene.add(g);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(.09, UH, UD), woodD, s * (UW / 2 - .045), UH / 2, 0, g);
    add(new THREE.BoxGeometry(UW, UH, .06), woodD, 0, UH / 2, -UD / 2 + .03, g); add(new THREE.BoxGeometry(UW, .12, UD), woodD, 0, .06, 0, g);
    for (const y of BY) add(new THREE.BoxGeometry(UW - .18, .09, UD - .06), wood, 0, y, .02, g);
    add(new THREE.BoxGeometry(UW, .5, .08), trim, 0, UH + .25, -UD / 2 + .04, g);
    const dx = Math.abs(Math.sin(ry)) > .5; plat({ type: 'box', x: OX + ux, z: OZ + uz, w: dx ? UD + .1 : UW, d: dx ? UW : UD + .1, top: UH, bottom: 0 });
    for (let k = 0; k < 4; k++) { const p = PRODUCTS[pi++]; if (!p) break; const lx = -1.65 + k * 1.1, ly = BY[k % 2] + .045, m = makeSquishy(p); m.root.scale.setScalar(.5); m.root.position.set(lx, ly, .08); g.add(m.root);
      const tg = add(new THREE.PlaneGeometry(.62, .23), new THREE.MeshBasicMaterial({ map: priceTex(p) }), lx, BY[k % 2] - .08, UD / 2 + .01, g, false);
      const wx = OX + ux + lx * Math.cos(ry) + .08 * Math.sin(ry), wz = OZ + uz - lx * Math.sin(ry) + .08 * Math.cos(ry);
      stands.push({ x: wx, z: wz, y: ly, p, m, s: .5, fx: wx + Math.sin(ry) * 1.3, fz: wz + Math.cos(ry) * 1.3 }); }
    for (let k = 0; k < 5; k++) { const b = add(new THREE.BoxGeometry(.5, rand(.3, .55), .5), glossy(COLORS[(k + pi) % COLORS.length]), -1.8 + k * .9, BY[2] + .3, 0, g); b.rotation.y = rand(-.3, .3); }
    for (let k = 0; k < 4; k++) { const e = k % 2 ? 0 : 1; add(new THREE.SphereGeometry(.2, 12, 10), glossy(COLORS[(k * 3 + pi) % COLORS.length]), -1.65 + k * 1.1 + .45, BY[e] + .25, -.15, g); } };
  unit(-8.6, -D / 2 + UD / 2 + .05, 0); unit(0, -D / 2 + UD / 2 + .05, 0); unit(8.6, -D / 2 + UD / 2 + .05, 0); unit(-W / 2 + UD / 2 + .05, -1.5, Math.PI / 2); unit(W / 2 - UD / 2 - .05, -1.5, -Math.PI / 2);
  /* Leucht-Ring für das Squishy, vor dem du stehst */
  store.ring = add(new THREE.TorusGeometry(.42, .035, 8, 32), new THREE.MeshStandardMaterial({ color: '#ffd23f', emissive: '#ffb800', emissiveIntensity: 3 }), 0, -9, 0, scene, false); store.ring.rotation.x = Math.PI / 2;
  /* Kasse, Tafel, Teppich, Pflanzen */
  flat(new THREE.CircleGeometry(3.4, 48), soft('#ff8fc7', { roughness: 1 }), OX, OZ + 1.5, .025); flat(new THREE.RingGeometry(2.7, 3, 48), soft('#ffffff', { roughness: 1 }), OX, OZ + 1.5, .03);
  bx(7.8, 0, 6.6, 4.6, 1.15, 1.4, woodD); add(new THREE.BoxGeometry(4.8, .1, 1.6), glossy('#ffffff'), OX + 7.8, 1.2, OZ + 6.6); add(new THREE.BoxGeometry(.9, .55, .7), soft('#2b1b52'), OX + 9, 1.52, OZ + 6.6); add(new THREE.BoxGeometry(.75, .4, .05), new THREE.MeshStandardMaterial({ color: '#9bffb8', emissive: '#4fe08a', emissiveIntensity: 1.6 }), OX + 9, 1.56, OZ + 6.96, scene, false); sign3('🛒 Kasse', OX + 7.8, 3.1, OZ + 6.6, 3); store.kasse = { x: OX + 7.8, z: OZ + 6.6 };
  add(new THREE.BoxGeometry(3, 2.2, .2), soft('#2b1b52'), OX - 7.8, 2, OZ + 7.6); add(new THREE.CylinderGeometry(.08, .08, 1.4, 8), woodD, OX - 7.8, .7, OZ + 7.6); sign3('📋 Alle Squishys', OX - 7.8, 3.7, OZ + 7.6, 3.6); store.tafel = { x: OX - 7.8, z: OZ + 7.6 }; solids.push({ x: OX - 7.8, z: OZ + 7.6, r: .6 });
  for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(.5, .38, .8, 16), glossy('#ffffff'), OX + s * 12.3, .4, OZ + 8.6); for (let i = 0; i < 6; i++) add(new THREE.IcosahedronGeometry(.45, 1), soft(pick(['#3fbf5c', '#2f9d4b', '#63c466']), { roughness: 1, flatShading: true }), OX + s * 12.3 + rand(-.35, .35), 1.2 + i * .33, OZ + 8.6 + rand(-.35, .35)); solids.push({ x: OX + s * 12.3, z: OZ + 8.6, r: .55 }); }
  portal(OX - 11.6, OZ + 3.6, '#ffd23f', '🚪 Ausgang', 'hub', OX, OZ + 3.6);
  movers.push((t, dt) => { if (ENV.id !== 'laden') return; const f = store.focus;
    for (const s of stands) { const on = s === f, ts = on ? .64 : .5; s.s += (ts - s.s) * Math.min(1, dt * 10); s.m.root.scale.setScalar(s.s); s.m.root.rotation.y = on ? s.m.root.rotation.y + dt * 2.4 : s.m.root.rotation.y * (1 - Math.min(1, dt * 6)); s.m.root.position.y = s.y + (on ? Math.abs(Math.sin(t * 5)) * .1 : 0); }
    if (f) { f.m.root.getWorldPosition(V); store.ring.position.set(V.x, V.y + .02, V.z); store.ring.scale.setScalar(1 + Math.sin(t * 6) * .08); } else store.ring.position.y = -9; }); }
function storeAct(px, pz) {
  const best = lookPick();
  store.focus = best;
  if (best) return { k: 'buy' + best.p.id, t: `🛒 ${best.p.name} · ${best.p.price.toFixed(2).replace('.', ',')} € in den Korb`, fn: () => { MS.addToCart(best.p.id, 1); collect(best.p.id); best.m.root.getWorldPosition(V); puff(V.x, V.y + .4, V.z, 30, COLORS, 3, 4); } };
  if (Math.hypot(px - store.kasse.x, pz - store.kasse.z) < 3.2) return { k: 'kasse', t: '🛒 Korb ansehen', fn: () => { if (document.pointerLockElement) document.exitPointerLock(); document.getElementById('cartBtn').click(); } };
  if (Math.hypot(px - store.tafel.x, pz - store.tafel.z) < 2.6) return { k: 'tafel', t: '📋 Alle Squishys zeigen', fn: () => MS.panel('shop') };
  return null;
}

/* ================= 🚀 Ausrüstung und 👗 Mode: Düsen-Jet, Sprungschuhe, Jacken, Frisuren, Brillen ================= */
const STYLE = {
  ruecken: ['🚀 Ausrüstung für den Rücken', { jet: ['🚀', 'Düsen-Jet', 250, 'Leertaste halten: fliegen'], fluegel: ['🪽', 'Flügel', 180, 'Leertaste halten: gleiten'] }],
  fuesse: ['👟 Schuhe', { schuhe: ['👟', 'Sprungschuhe', 100, 'Springt extra hoch'], roll: ['🛼', 'Rollschuhe', 120, 'Macht dich schneller'] }],
  jacke: ['🧥 Jacken', { leder: ['🧥', 'Lederjacke', 90], jeans: ['👕', 'Jeansjacke', 60], bomber: ['🦺', 'Bomberjacke', 80], glitzer: ['✨', 'Glitzerjacke', 120], hoodie: ['🥷', 'Kapuzenpulli', 70], regen: ['☔', 'Regenjacke', 50] }],
  haar: ['💇 Frisuren', { iro: ['🤘', 'Irokese', 70], stachel: ['⚡', 'Stachel-Haare', 60], locken: ['🌀', 'Locken', 60], afro: ['🎤', 'Afro', 80], kurz: ['🧑', 'Kurz und cool', 40], zoepfe: ['👧', 'Zöpfe', 60], pferd: ['🐴', 'Pferdeschwanz', 60], lang: ['👩', 'Lange Haare', 80], dutt: ['🩰', 'Dutt', 50] }],
  brille: ['🕶️ Brillen', { sonne: ['🕶️', 'Sonnenbrille', 40], nerd: ['🤓', 'Runde Brille', 30], herz: ['💖', 'Herz-Brille', 60], drei: ['🎬', '3D-Brille', 50], ski: ['🎿', 'Ski-Brille', 80] }],
};
SAVE.own = SAVE.own || {}; SAVE.wear = SAVE.wear || {};
const wearing = s => { const k = SAVE.wear[s]; return k && SAVE.own[s + ':' + k] ? k : null; };
const styleG = {}, jet = { fuel: 1, on: false, t: 0, fl: [] };
function buildStyle(slot, k) {
  const g = new THREE.Group(); g.userData.hat = 1; const S = (r, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = add(new THREE.SphereGeometry(r, 16, 12), m, x, y, z, g); o.scale.set(sx, sy, sz); return o; };
  if (slot === 'brille') {
    const fr = glossy({ sonne: '#15131c', nerd: '#3a2412', herz: '#e0338a', drei: '#ffffff', ski: '#2b1b52' }[k]), Y = .1, Z = .97;
    const lens = (c, x) => { const o = add(new THREE.CylinderGeometry(.2, .2, .05, 24), new THREE.MeshPhysicalMaterial({ color: c, roughness: .08, metalness: .4, clearcoat: 1, transparent: k === 'nerd', opacity: k === 'nerd' ? .4 : 1 }), x, Y, Z + .02, g); o.rotation.x = Math.PI / 2; add(new THREE.TorusGeometry(.21, .04, 8, 24), fr, x, Y, Z + .03, g); };
    if (k === 'ski') { const v = add(new THREE.CapsuleGeometry(.2, .5, 6, 16), new THREE.MeshPhysicalMaterial({ color: '#ff9a3c', roughness: .05, metalness: .7, clearcoat: 1 }), 0, Y, Z + .02, g); v.rotation.z = Math.PI / 2; v.scale.z = .35; const f = add(new THREE.CapsuleGeometry(.24, .5, 6, 16), fr, 0, Y, Z - .03, g); f.rotation.z = Math.PI / 2; f.scale.z = .3; add(new THREE.TorusGeometry(.99, .05, 8, 40), fr, 0, Y, 0, g).rotation.x = Math.PI / 2; }
    else if (k === 'herz') { const sh = new THREE.Shape(); sh.moveTo(0, -.22); sh.bezierCurveTo(-.4, .05, -.22, .34, 0, .13); sh.bezierCurveTo(.22, .34, .4, .05, 0, -.22); const geo = new THREE.ExtrudeGeometry(sh, { depth: .05, bevelEnabled: false }); for (const x of [-.27, .27]) { add(geo, glossy('#ff5fa8', { metalness: .4 }), x, Y, Z, g); const r = add(geo, fr, x, Y, Z - .03, g); r.scale.set(1.2, 1.2, 1); } add(new THREE.BoxGeometry(.14, .04, .04), fr, 0, Y + .03, Z + .02, g); }
    else { lens(k === 'drei' ? '#ff3b3b' : k === 'nerd' ? '#bfe6ff' : '#15131c', -.27); lens(k === 'drei' ? '#2f7bff' : k === 'nerd' ? '#bfe6ff' : '#15131c', .27); add(new THREE.BoxGeometry(.14, .04, .04), fr, 0, Y + .03, Z + .03, g); }
    if (k !== 'ski') for (const s of [-1, 1]) { const t = add(new THREE.BoxGeometry(.04, .04, .6), fr, s * .62, Y, .68, g); t.rotation.y = s * .62; }
  }
  if (slot === 'jacke') {
    const C = { leder: ['#22202a', '#c9ccd6', '#22202a'], jeans: ['#4a7fd6', '#ffd23f', '#e9f2ff'], bomber: ['#4f7a3a', '#ff8a2b', '#ff8a2b'], glitzer: ['#ff5fa8', '#ffffff', '#ffd23f'], hoodie: ['#8b5cf6', '#ffffff', '#8b5cf6'], regen: ['#ffd23f', '#2b1b52', '#ffd23f'] }[k];
    const m = new THREE.MeshStandardMaterial({ color: C[0], roughness: k === 'leder' ? .32 : k === 'regen' ? .2 : .8, metalness: k === 'glitzer' ? .65 : 0, side: THREE.DoubleSide }), tm = glossy(C[1]), cm = soft(C[2]);
    add(new THREE.SphereGeometry(1.06, 32, 14, Math.PI / 2 + .78, TAU - 1.56, Math.PI * .4, Math.PI * .42), m, 0, 0, 0, g);
    for (const [r, y, t] of [[1.01, .33, .09], [.71, -.8, .08]]) { const c = add(new THREE.TorusGeometry(r, t, 10, 36, TAU - 1.56), cm, 0, y, 0, g); c.rotation.x = Math.PI / 2; c.rotation.z = Math.PI / 2 + .78; }
    for (const s of [-1, 1]) { const zg = new THREE.Group(); zg.rotation.y = -Math.PI / 2 + s * .78; g.add(zg); add(new THREE.TorusGeometry(1.065, .05, 8, 24, Math.PI * .42), tm, 0, 0, 0, zg).rotation.z = -Math.PI * .32; }
    for (const s of [-1, 1]) { S(.3, m, s * 1.02, -.12, .12, .8, 1.25, 1); S(.14, cm, s * 1.05, -.48, .2); }
    if (k === 'hoodie') { add(new THREE.SphereGeometry(.7, 18, 12, 0, TAU, 0, Math.PI * .62), m, 0, .42, -.55, g).rotation.x = -1.1; }
    if (k === 'bomber') add(new THREE.BoxGeometry(.3, .2, .04), glossy('#ffd23f'), -.86, -.05, .62, g).rotation.y = -.95;
  }
  if (slot === 'haar') {
    const col = { iro: '#ff2f8f', stachel: '#3aa0ff', locken: '#5a3418', afro: '#2a1a12', kurz: '#3a2412', zoepfe: '#8a5a2b', pferd: '#f2c94c', lang: '#c0392b', dutt: '#1d1a26' }[k], m = soft(col, { roughness: .75 });
    const onS = (th, ph, r = 1) => [Math.sin(th) * Math.sin(ph) * r, Math.cos(th) * r, Math.sin(th) * Math.cos(ph) * r];
    const cap = (th = .3) => add(new THREE.SphereGeometry(1.045, 28, 10, 0, TAU, 0, Math.PI * th), m, 0, 0, 0, g);
    const spike = (th, ph, h, r = .13) => { const [x, y, z] = onS(th, ph, 1 + h / 2 - .04); const c = add(new THREE.ConeGeometry(r, h, 10), m, x, y, z, g); c.rotation.set(th * Math.cos(ph), 0, -th * Math.sin(ph)); };
    if (k === 'iro') for (let i = 0; i < 7; i++) { const a = -.75 + i * .26; spike(Math.abs(a), a < 0 ? 0 : Math.PI, .62 - Math.abs(a) * .2, .15); }
    if (k === 'stachel') { cap(.22); spike(0, 0, .5); for (let i = 0; i < 6; i++) spike(.45, i * TAU / 6, .45); for (let i = 0; i < 8; i++) spike(.8, i * TAU / 8 + .4, .36); }
    if (k === 'locken') { for (let i = 0; i < 7; i++) { const [x, y, z] = onS(.42, i * TAU / 7); S(.27, m, x, y, z); } for (let i = 0; i < 11; i++) { const ph = Math.PI * .28 + i * Math.PI * 1.44 / 10, [x, y, z] = onS(.85, ph + Math.PI * .0); S(.25, m, x, y, z); } S(.3, m, 0, 1.02, 0); }
    if (k === 'afro') { S(.95, m, 0, .78, -.12, 1.12, .92, 1.05); }
    if (k === 'kurz') { cap(.3); const t = S(.4, m, .1, .95, .45, 1.3, .5, 1); t.rotation.z = -.2; }
    if (k === 'zoepfe') { cap(.3); for (const s of [-1, 1]) { S(.26, m, s * 1.05, .5, 0); S(.21, m, s * 1.22, .15, 0); S(.16, m, s * 1.3, -.15, 0); S(.1, glossy('#ff5fa8'), s * .88, .68, 0); } }
    if (k === 'pferd') { cap(.32); S(.12, glossy('#ff5fa8'), 0, .78, -.78); S(.26, m, 0, .68, -.98); S(.24, m, 0, .32, -1.2); S(.2, m, 0, -.05, -1.28); S(.14, m, 0, -.35, -1.26); }
    if (k === 'lang') { cap(.3); add(new THREE.SphereGeometry(1.07, 28, 14, Math.PI * .86, Math.PI * 1.28, 0, Math.PI * .78), new THREE.MeshStandardMaterial({ color: col, roughness: .7, side: THREE.DoubleSide }), 0, 0, 0, g); }
    if (k === 'dutt') { cap(.34); S(.34, m, 0, 1.2, -.12); add(new THREE.TorusGeometry(.2, .05, 8, 20), glossy('#ff5fa8'), 0, 1.0, -.1, g).rotation.x = Math.PI / 2; }
  }
  if (slot === 'ruecken') {
    if (k === 'jet') { const red = glossy('#ff4b4b', { metalness: .3 }), met = soft('#c9ccd6', { metalness: .8, roughness: .25 });
      for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(.2, .2, .75, 18), red, s * .27, .05, -1.1, g); add(new THREE.SphereGeometry(.2, 16, 10, 0, TAU, 0, Math.PI / 2), met, s * .27, .42, -1.1, g); add(new THREE.CylinderGeometry(.13, .2, .18, 16), met, s * .27, -.42, -1.1, g);
        const f = add(new THREE.ConeGeometry(.15, .7, 12), new THREE.MeshBasicMaterial({ color: '#ffb02e', transparent: true, opacity: .9 }), s * .27, -.86, -1.1, g, false); f.rotation.x = Math.PI; f.visible = false; jet.fl.push(f); }
      add(new THREE.BoxGeometry(.5, .3, .2), soft('#2b1b52'), 0, .05, -1.0, g); add(new THREE.TorusGeometry(1.02, .045, 8, 36), soft('#2b1b52'), 0, .12, 0, g).rotation.x = Math.PI / 2; }
    if (k === 'fluegel') { const w = glossy('#ffffff', { roughness: .4 }); for (const s of [-1, 1]) { const a = S(.62, w, s * .85, .42, -.82, 1, .55, .1); a.rotation.z = s * .5; const b = S(.5, w, s * .95, .05, -.84, 1, .5, .1); b.rotation.z = s * -.1; const c = S(.34, glossy('#ffe98a'), s * .8, -.25, -.86, 1, .5, .1); c.rotation.z = s * -.5; } }
  }
  if (slot === 'fuesse') {
    const c = glossy(k === 'schuhe' ? '#ff4b4b' : '#3aa0ff'), w = glossy('#ffffff');
    for (const s of [-1, 1]) { S(.3, c, s * .42, -.84, .5, .9, .55, 1.5); S(.2, w, s * .42, -.8, .86, 1, .5, .8); add(new THREE.BoxGeometry(.3, .05, .1), w, s * .42, -.68, .5, g);
      if (k === 'schuhe') for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(.2 - i * .03, .035, 6, 16), M_GOLD, s * .42, -.92 - i * .03, .2 - i * .14, g).rotation.x = Math.PI / 2 - .5;
      else for (const z of [.25, .75]) add(new THREE.CylinderGeometry(.11, .11, .1, 12), glossy('#ffd23f'), s * .42, -.95, z, g).rotation.z = Math.PI / 2; }
  }
  return g;
}
const BIGHAT = { cowboy: 1, zauber: 1, pirat: 1, propeller: 1, party: 1 };
{ const w0 = P.wear;
  P.wear = () => {
    for (const k in hatG) if (hatG[k].parent) hatG[k].parent.remove(hatG[k]); for (const k in styleG) if (styleG[k].parent) styleG[k].parent.remove(styleG[k]);
    if (!P.jump) return;
    w0();
    const sh = P.p.shape, q0 = SH[sh], helm = ENV.dive || ENV.id === 'space', my = 0;
    const [rx, hy, rz] = sh === 'star' ? [.6, .62, .3] : sh === 'cloud' ? [.82, .6, .62] : sh === 'egg' ? [q0.sx * .94, q0.sy, q0.sz * .94] : [q0.sx, q0.sy, q0.sz];
    jet.fl.forEach(f => f.visible = false);
    for (const slot in STYLE) { const k = wearing(slot); if (!k) continue; if (slot === 'haar' && (helm || (BIGHAT[SAVE.hat] && owns(SAVE.hat)))) continue; if (slot === 'brille' && helm) continue;
      const id = slot + ':' + k, g = styleG[id] || (styleG[id] = buildStyle(slot, k)); g.position.set(0, my, 0); g.scale.set(rx, hy, rz); P.jump.add(g); }
  };
}
{ const a0 = applyPrizes; applyPrizes = function () { a0(); if (wearing('fuesse') === 'roll') P.turbo *= 1.22; }; }
const fuelEl = ui('g-fuel', '<span>🚀</span><i><i></i></i>');
function jumpMul() { return wearing('fuesse') === 'schuhe' ? 1.42 : 1; }
movers.push((t, dt) => {
  const back = wearing('ruecken'), hold = keys[' '] || joy.jump, ok = P.state === 'player' && !ENV.dive && !ENV.ride && active;
  fuelEl.classList.toggle('on', back === 'jet' && ok); let fly = false;
  if (back === 'jet' && ok) {
    if (P.grounded) { jet.fuel = Math.min(1, jet.fuel + dt / 1.4); jet.t = 0; } else jet.t += dt;
    if (hold && !P.grounded && jet.t > .28 && jet.fuel > 0 && P.y < 46) { fly = true; jet.fuel -= dt / 3; P.vy = Math.min(7.5, P.vy + (G * ENV.g + 26) * dt); P.jumps = Math.max(P.jumps, 1);
      if ((jet.pt = (jet.pt || 0) - dt) <= 0) { jet.pt = .05; puff(P.x - Math.sin(P.root.rotation.y) * .6, P.y + .5, P.z - Math.cos(P.root.rotation.y) * .6, 2, ['#ffb02e', '#ff6b2b', '#fff1a0', '#bbbbbb'], 1.2, -3); }
      if ((jet.st = (jet.st || 0) - dt) <= 0) { jet.st = .16; Snd.tone(rand(90, 130), 140, .18, 'sawtooth', .05); } }
    fuelEl.lastChild.firstChild.style.width = Math.max(0, jet.fuel * 100) + '%'; fuelEl.classList.toggle('low', jet.fuel < .25);
  }
  if (back === 'fluegel' && ok && hold && !P.grounded && P.vy < -2.4) { P.vy = -2.4; if (Math.random() < dt * 14) puff(P.x, P.y + 1, P.z, 1, ['#ffffff', '#e9f6ff'], .6, .5); }
  if (jet.on !== fly) { jet.on = fly; jet.fl.forEach(f => f.visible = fly); } if (fly) jet.fl.forEach(f => f.scale.y = rand(.7, 1.3));
});
function styleHTML() {
  let h = `<h3>Dein Outfit</h3><p class="g-sub">Du hast <b>${SAVE.coins} 🪙</b>. Tippe etwas an: kaufen, anziehen oder wieder ausziehen.</p>`;
  for (const slot in STYLE) { const [title, items] = STYLE[slot]; h += `<h3 class="g-h2">${title}</h3><div class="g-cards g-hats">` + Object.entries(items).map(([k, it]) => { const own = SAVE.own[slot + ':' + k], on = own && SAVE.wear[slot] === k;
    return `<button data-w="${slot}:${k}" class="${on ? 'on' : ''} ${own ? '' : 'lock'}"><i>${it[0]}</i><b>${it[1]}</b>${it[3] ? `<small>${it[3]}</small>` : ''}<em>${own ? (on ? 'An ✓' : 'Anziehen') : it[2] + ' 🪙'}</em></button>`; }).join('') + '</div>'; }
  return h + `<h3 class="g-h2">🎩 Hüte</h3><p class="g-sub">Hüte findest du auch in Schatztruhen!</p><div class="g-cards g-hats"><button data-f="" class="${!SAVE.hat ? 'on' : ''}"><i>🚫</i><b>Ohne</b></button>` +
    Object.entries(HATS).map(([k, x]) => `<button data-f="${k}" class="${SAVE.hat === k && owns(k) ? 'on' : ''} ${owns(k) ? '' : 'lock'}"><i>${x[0]}</i><b>${x[1]}</b><em>${owns(k) ? (SAVE.hat === k ? 'An ✓' : 'Anziehen') : x[2] ? x[2] + ' 🪙' : 'Ab Level 4'}</em></button>`).join('') + '</div>';
}
function stylePick(id) {
  const [slot, k] = id.split(':'), it = STYLE[slot] && STYLE[slot][1][k]; if (!it) return true;
  if (!SAVE.own[id]) { if (SAVE.coins < it[2]) { toast(`Dir fehlen noch ${it[2] - SAVE.coins} Münzen für: ${it[1]}.`); Snd.tone(200, 120, .2, 'sine', .1); return true; }
    SAVE.coins -= it[2]; SAVE.own[id] = 1; SAVE.wear[slot] = k; Snd.yay(); burstAt(P.root, 1, 30); showBanner(`${it[0]} ${it[1]} gekauft!${it[3] ? ' ' + it[3] : ''}`); }
  else SAVE.wear[slot] = SAVE.wear[slot] === k ? null : k;
  saveT = .1; applyPrizes(); paintGame(); const sc = pickBox.querySelector('.g-pick-in'), y = sc ? sc.scrollTop : 0; openPick('fashion'); const s2 = pickBox.querySelector('.g-pick-in'); if (s2) s2.scrollTop = y; return true;
}

/* ================= 🗺️ Die große Karte: überall hin teleportieren, Portale von Welt zu Welt ================= */
{ const ring = ['sky', 'space', 'water', 'wald', 'wueste', 'spiel'];
  ring.forEach((id, i) => { const a = AREAS[id], n = AREAS[ring[(i + 1) % ring.length]]; portal(a.cx + a.s[0] - 6.5, a.cz + a.s[1] + 1.5, '#63dd7c', `➡️ ${n.i} ${n.n}`, n.id, a.cx, a.cz); }); }
const MAPCOL = { sky: '#cfeaff', space: '#2a2466', water: '#2a9fd0', wald: '#3f9d4b', wueste: '#f0c56a', spiel: '#ff9ad0', zimmer: '#ffc2e0', laden: '#ffe08a' };
function mapHTML() {
  const pc = v => 50 + v / 1500 * 37, here = ENV.id;
  let h = `<h3>🗺️ Die große Squishy-Karte</h3><p class="g-sub">Tippe auf einen Ort und du landest dort. In jeder Welt stehen auch Portale: gelb geht nach Hause, grün in die nächste Welt.</p><div class="g-map"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">`;
  for (const a of Object.values(AREAS)) h += `<line x1="50" y1="50" x2="${a.mp ? a.mp[0] : pc(a.cx)}" y2="${a.mp ? a.mp[1] : pc(a.cz)}"/>`;
  const ring = ['sky', 'water', 'zimmer', 'wueste', 'laden', 'space', 'spiel', 'wald', 'sky']; for (let i = 0; i < 8; i++) { const a = AREAS[ring[i]], b = AREAS[ring[i + 1]]; h += `<line class="r" x1="${pc(a.cx)}" y1="${pc(a.cz)}" x2="${pc(b.cx)}" y2="${pc(b.cz)}"/>`; }
  h += '</svg><div class="g-hubisle"></div>';
  for (const z of ZONES) h += `<button class="g-zone ${here === 'hub' && Math.hypot(P.x - z.x, P.z - z.z) < z.r ? 'on' : ''}" data-tp="z:${z.id}" style="left:${50 + z.x / 42 * 17}%;top:${50 + z.z / 42 * 17}%"><i>${z.icon}</i><b>${z.name}</b></button>`;
  for (const a of Object.values(AREAS)) h += `<button class="g-isle ${here === a.id ? 'on' : ''}" data-tp="a:${a.id}" style="left:${a.mp ? a.mp[0] : pc(a.cx)}%;top:${a.mp ? a.mp[1] : pc(a.cz)}%;--c:${MAPCOL[a.id] || '#fff'}"><i>${a.i}</i><b>${a.n}</b></button>`;
  return h + '</div>';
}
function mapGo(id) {
  if (P.state !== 'player' || RIDE.on) { toast('Erst aussteigen, dann teleportieren!'); return true; }
  const [t, k] = id.split(':'); closePick(); wake();
  if (t === 'a') { if (ENV.id !== k) goArea(k); return true; }
  const z = Z[k]; if (!z) return true; if (ENV.id !== 'hub') goArea('hub', true); else { if (mode.id !== 'free') endMode(true); }
  if (k === 'laden') { P.x = shop.dx; P.z = shop.dz; P.y = .1; } else { P.x = z.x; P.z = z.z; P.y = 17; }
  P.vx = P.vy = P.vz = 0; P.grounded = false; P.on = null; portalCool = 1.6; tgt.set(P.x, P.y + 1.5, P.z); puff(P.x, P.y, P.z, 50, COLORS, 5, 4); Snd.tone(300, 1200, .5, 'sine', .12); showBanner(`🪂 ${z.icon} ${z.name}`); return true;
}
rowBox.insertAdjacentHTML('afterbegin', '<button data-o="map">🗺️ Karte</button>');

/* ================= 🏟️ Sport-Park: großes Fußballfeld, Basketball, Tennis, Golf – alles zum echten Mitspielen ================= */
AREAS.sport = { id: 'sport', n: 'Sport-Park', i: '🏟️', d: 'Fußball, Basketball, Tennis und Golf', c: [3000, 0], cx: 3000, cz: 0, R: 44, g: 1, sp: 1, s: [0, 36], mp: [31.5, 90], th: { sky: ['#1d7fe8', '#4aa9f5', '#a9dcfb', '#e9f6ff', '#bfe3b4', '#6fbf73'], fog: ['#dff0fb', 70, 300], hemi: ['#ffffff', '#7fd68a', .8], sun: ['#fff0c2', 3] } };
MAPCOL.sport = '#8fe08a';
SAVE.goals = SAVE.goals || 0; SAVE.bb = SAVE.bb || 0;
const SPORT = { balls: [], pow: 0, charging: null, tn: { on: false } }, powEl = ui('g-fuel g-pow', '<span>⛳</span><i><i></i></i>');
function ballStep(B, dt, fr = 1.1, bnc = .55) { B.py = B.y; B.vy -= G * dt; B.x += B.vx * dt; B.y += B.vy * dt; B.z += B.vz * dt; if (B.y < B.r) { B.y = B.r; if (B.vy < -2) { B.vy *= -bnc; if (B.snd) Snd.tone(B.snd, B.snd * .7, .06, 'sine', .05); } else B.vy = 0; const f = Math.exp(-fr * dt); B.vx *= f; B.vz *= f; }
  B.m.position.set(B.x, B.y, B.z); B.m.rotation.z -= B.vx * dt / B.r; B.m.rotation.x += B.vz * dt / B.r; }
function ballTouch(B, base, lift) { if (P.state !== 'player' || RIDE.on) return false; const dx = B.x - P.x, dz = B.z - P.z, d = Math.hypot(dx, dz), R = B.r + .7; if (d >= R || d < .01 || Math.abs(B.y - P.y - .5) > 1.4) return false;
  const sp = Math.hypot(P.vx, P.vz), pw = (EM.k === 'rolle' ? base * 2.6 : base) + sp * 1.25; B.vx = dx / d * pw + P.vx * .3; B.vz = dz / d * pw + P.vz * .3; B.vy = Math.max(B.vy, lift + sp * .3); B.x = P.x + dx / d * (R + .01); B.z = P.z + dz / d * (R + .01); return true; }
const camDir = () => [-Math.sin(cam.az), -Math.cos(cam.az)];
{ const A = AREAS.sport; OX = A.cx; OZ = A.cz; floorOf(A.R + 3, noiseTex('#5fc96a', ['#52b85e', '#6fd47a', '#4aa957'], 600, 8, 18));
  const wh = glossy('#ffffff'), net = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .3, side: THREE.DoubleSide, depthWrite: false }), steel = soft('#c9ccd6', { metalness: .7, roughness: .3 });
  const field = (c, x, z, w, d) => { const o = add(new THREE.PlaneGeometry(w, d), soft('#ffffff', { map: tex(c), roughness: 1 }), OX + x, .04, OZ + z, scene, false); o.rotation.x = -Math.PI / 2; o.receiveShadow = true; };
  const light = (x, z) => { add(new THREE.CylinderGeometry(.14, .2, 9, 8), steel, OX + x, 4.5, OZ + z, scene); add(new THREE.BoxGeometry(1.6, .8, .3), new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff6d0', emissiveIntensity: 1.5 }), OX + x, 9.2, OZ + z, scene, false).lookAt(OX, 0, OZ); solids.push({ x: OX + x, z: OZ + z, r: .3 }); };
  for (let i = 0; i < 26; i++) { const a = i * TAU / 26 + .12; if (Math.abs(Math.sin(a) * 42 - 38) < 9 && Math.abs(Math.cos(a) * 42) < 12) continue; tree2(Math.cos(a) * 42.5, Math.sin(a) * 42.5, rand(1.1, 1.7)); }
  portal(OX + 6.5, OZ + 37.5, '#ffd23f', '🏡 Zurück', 'hub', OX, OZ);
  /* ---- Fußball: 30 × 18 Meter ---- */
  const f = SPORT.fb = { x: OX, z: OZ - 5, w: 30, d: 18, gw: 2.6, cool: 0, keep: [] };
  { const c = cv(512, 256), g = c.getContext('2d'); for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#3fae4f' : '#49bd5a'; g.fillRect(i * 512 / 12, 0, 512 / 12 + 1, 256); } g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(6, 6, 500, 244); g.beginPath(); g.moveTo(256, 6); g.lineTo(256, 250); g.stroke(); g.beginPath(); g.arc(256, 128, 40, 0, TAU); g.stroke(); g.strokeRect(6, 58, 70, 140); g.strokeRect(436, 58, 70, 140); g.strokeRect(6, 96, 26, 64); g.strokeRect(480, 96, 26, 64);
    field(c, 0, -5, f.w + .8, f.d + .8); sign3('⚽ Fußball', f.x, 6.4, f.z - f.d / 2 - 3.2, 5);
    for (const s of [-1, 1]) { const gx = f.x + s * f.w / 2; for (const t of [-1, 1]) add(new THREE.CylinderGeometry(.1, .1, 2.5, 10), wh, gx, 1.25, f.z + t * f.gw, scene); add(new THREE.CylinderGeometry(.1, .1, f.gw * 2 + .2, 10), wh, gx, 2.5, f.z, scene).rotation.x = Math.PI / 2;
      for (const t of [-1, 1]) add(new THREE.PlaneGeometry(1.8, 2.5), net, gx + s * .9, 1.25, f.z + t * f.gw, scene, false); add(new THREE.PlaneGeometry(f.gw * 2, 2.5), net, gx + s * 1.8, 1.25, f.z, scene, false).rotation.y = Math.PI / 2; add(new THREE.PlaneGeometry(1.8, f.gw * 2), net, gx + s * .9, 2.5, f.z, scene, false).rotation.x = Math.PI / 2;
      const k = makeSquishy(PRODUCTS[(s > 0 ? 5 : 9) % PRODUCTS.length]); k.root.scale.setScalar(1.05); k.root.rotation.y = -s * Math.PI / 2; k.root.userData.kind = 'deco'; scene.add(k.root); f.keep.push({ m: k, x: gx - s * .7, z: f.z, ph: s }); }
    for (let r = 0; r < 3; r++) { bx(0, r * .7, -5 - f.d / 2 - 2 - r * 1.1, 22, .7, 1.1, glossy(['#ff5fa8', '#ffd23f', '#5fb8ff'][r])); } for (const [x, z] of [[-17, -15.5], [17, -15.5], [-17, 5.5], [17, 5.5]]) light(x, z);
    const bc = cv(128, 64), b = bc.getContext('2d'); b.fillStyle = '#fff'; b.fillRect(0, 0, 128, 64); b.fillStyle = '#1d1a26'; for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { b.beginPath(); b.arc(16 + i * 32 + (j ? 16 : 0), 16 + j * 32, 9, 0, TAU); b.fill(); }
    f.B = { x: f.x, y: .45, z: f.z, vx: 0, vy: 0, vz: 0, r: .45, snd: 150, m: add(new THREE.SphereGeometry(.45, 20, 14), glossy('#ffffff', { map: tex(bc) }), f.x, .45, f.z, scene) }; }
  /* ---- Basketball ---- */
  const bb = SPORT.bb = { x: OX - 25, z: OZ + 21, w: 15, d: 9, hoops: [], cool: 0, far: false };
  { const c = cv(256, 128), g = c.getContext('2d'); g.fillStyle = '#e59a52'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(4, 4, 248, 120); g.beginPath(); g.moveTo(128, 4); g.lineTo(128, 124); g.stroke(); g.beginPath(); g.arc(128, 64, 18, 0, TAU); g.stroke(); g.beginPath(); g.arc(4, 64, 52, -Math.PI / 2, Math.PI / 2); g.stroke(); g.beginPath(); g.arc(252, 64, 52, Math.PI / 2, Math.PI * 1.5); g.stroke(); g.fillStyle = '#d9573f'; g.fillRect(4, 44, 40, 40); g.fillRect(212, 44, 40, 40);
    field(c, -25, 21, bb.w, bb.d); sign3('🏀 Basketball', bb.x, 6.4, bb.z + bb.d / 2 + 1.5, 5);
    for (const s of [-1, 1]) { const hx = bb.x + s * (bb.w / 2 - .9); add(new THREE.CylinderGeometry(.12, .15, 3.6, 10), steel, hx + s * 1.1, 1.8, bb.z, scene); add(new THREE.BoxGeometry(1.1, .1, .1), steel, hx + s * .6, 3.5, bb.z, scene, false); add(new THREE.BoxGeometry(.1, 1.2, 1.8), glossy('#ffffff'), hx + s * .55, 3.55, bb.z, scene); add(new THREE.BoxGeometry(.11, .5, .65), glossy('#ff4b4b'), hx + s * .5, 3.35, bb.z, scene, false);
      add(new THREE.TorusGeometry(.42, .04, 8, 24), glossy('#ff6b2b'), hx, 3.05, bb.z, scene, false).rotation.x = Math.PI / 2; add(new THREE.CylinderGeometry(.42, .28, .55, 14, 1, true), net, hx, 2.76, bb.z, scene, false); solids.push({ x: hx + s * 1.1, z: bb.z, r: .25 }); bb.hoops.push({ x: hx, z: bb.z, s }); }
    bb.B = { x: bb.x, y: .38, z: bb.z + 1.5, vx: 0, vy: 0, vz: 0, r: .38, snd: 110, m: add(new THREE.SphereGeometry(.38, 18, 12), glossy('#f08a2e', { roughness: .7 }), bb.x, .38, bb.z + 1.5, scene) }; for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(.385, .012, 4, 24), soft('#1d1a26'), 0, 0, 0, bb.B.m, false).rotation.set(i === 1 ? Math.PI / 2 : 0, i === 2 ? Math.PI / 2 : 0, 0); }
  /* ---- Tennis ---- */
  const tn = SPORT.tn = { on: false, x: OX + 25, z: OZ + 21, w: 17, d: 8.5, me: 0, ai: 0, rally: 0, fl: null, aiZ: 0, wait: 0 };
  { const c = cv(256, 128), g = c.getContext('2d'); g.fillStyle = '#3a8fd0'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#2f7fbf'; g.fillRect(14, 12, 228, 104); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(14, 12, 228, 104); g.strokeRect(14, 26, 228, 76); g.beginPath(); g.moveTo(72, 26); g.lineTo(72, 102); g.moveTo(184, 26); g.lineTo(184, 102); g.moveTo(72, 64); g.lineTo(184, 64); g.stroke();
    field(c, 25, 21, tn.w + 2, tn.d + 2); sign3('🎾 Tennis', tn.x, 6.4, tn.z + tn.d / 2 + 2.5, 5);
    add(new THREE.PlaneGeometry(tn.d + 1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .45, side: THREE.DoubleSide, depthWrite: false }), tn.x, .55, tn.z, scene, false).rotation.y = Math.PI / 2; add(new THREE.BoxGeometry(.08, .08, tn.d + 1), wh, tn.x, 1.07, tn.z, scene, false); for (const t of [-1, 1]) add(new THREE.CylinderGeometry(.07, .07, 1.15, 8), steel, tn.x, .57, tn.z + t * (tn.d / 2 + .5), scene);
    const k = makeSquishy(PRODUCTS[3 % PRODUCTS.length]); k.root.userData.kind = 'deco'; k.root.rotation.y = -Math.PI / 2; scene.add(k.root); tn.aiM = k; tn.aiX = tn.x + 6; k.root.position.set(tn.aiX, 0, tn.z);
    tn.ball = add(new THREE.SphereGeometry(.2, 14, 10), glossy('#d8ff3a', { roughness: .8 }), tn.x + 5, .2, tn.z, scene); tn.mark = add(new THREE.RingGeometry(.9, 1.25, 32), new THREE.MeshBasicMaterial({ color: '#fff27a', transparent: true, opacity: .85, side: THREE.DoubleSide, depthWrite: false }), tn.x, -5, tn.z, scene, false); tn.mark.rotation.x = -Math.PI / 2; }
  /* ---- Golf: drei Bahnen ---- */
  const golf = SPORT.golf = [];
  { const lane = (x, z, obs) => { const L = 14, W = 4.6, gm = soft('#2f9d4b', { roughness: 1 }), o = add(new THREE.PlaneGeometry(L, W), gm, OX + x, .045, OZ + z, scene, false); o.rotation.x = -Math.PI / 2; o.receiveShadow = true;
      for (const t of [-1, 1]) { add(new THREE.BoxGeometry(L + .4, .22, .2), wh, OX + x, .11, OZ + z + t * (W / 2 + .1), scene); add(new THREE.BoxGeometry(.2, .22, W), wh, OX + x + t * (L / 2 + .1), .11, OZ + z, scene); }
      const h = { x0: OX + x - L / 2, x1: OX + x + L / 2, z0: OZ + z - W / 2, z1: OZ + z + W / 2, tx: OX + x - L / 2 + 1.4, tz: OZ + z, hx: OX + x + L / 2 - 1.6, hz: OZ + z + (obs.length ? 1 : 0), n: 0, obs: obs.map(([ox, oz, r]) => ({ x: OX + x + ox, z: OZ + z + oz, r })), wait: 0 };
      for (const q of h.obs) add(new THREE.CylinderGeometry(q.r, q.r, .5, 18), glossy(pick(COLORS)), q.x, .25, q.z, scene);
      const hole = add(new THREE.CircleGeometry(.36, 20), new THREE.MeshBasicMaterial({ color: '#111' }), h.hx, .055, h.hz, scene, false); hole.rotation.x = -Math.PI / 2; add(new THREE.CylinderGeometry(.03, .03, 2, 6), wh, h.hx, 1, h.hz, scene, false); const fl = add(new THREE.ConeGeometry(.28, .7, 3), glossy('#ff4b4b'), h.hx + .36, 1.8, h.hz, scene, false); fl.rotation.z = -Math.PI / 2; fl.scale.z = .12;
      const tee = add(new THREE.CircleGeometry(.5, 20), soft('#ffffff'), h.tx, .05, h.tz, scene, false); tee.rotation.x = -Math.PI / 2;
      h.B = { x: h.tx, y: .16, z: h.tz, vx: 0, vz: 0, m: add(new THREE.SphereGeometry(.16, 14, 10), glossy('#ffffff'), h.tx, .16, h.tz, scene) }; golf.push(h); };
    lane(-18, -24, []); lane(0, -33, [[0, 0, .8]]); lane(18, -24, [[-2, -1.1, .7], [2.2, 1, .7]]); sign3('⛳ Golf', OX, 5.4, OZ - 38, 4.4);
    SPORT.aim = add(new THREE.BoxGeometry(.07, .02, 2.6), new THREE.MeshBasicMaterial({ color: '#fff27a' }), 0, -5, 0, scene, false); }
  movers.push((t, dt) => { if (ENV.id !== 'sport') return;
    /* Fußball */
    { const B = f.B, hx = f.w / 2, hz = f.d / 2; f.cool -= dt;
      for (const k of f.keep) { k.z = f.z + Math.sin(t * 1.4 + k.ph) * (f.gw - .7); k.m.root.position.set(k.x, Math.abs(Math.sin(t * 6 + k.ph)) * .12, k.z); const dx = B.x - k.x, dz = B.z - k.z, d = Math.hypot(dx, dz); if (d < 1.15 && B.y < 1.7 && d > .01) { B.x = k.x + dx / d * 1.15; B.z = k.z + dz / d * 1.15; const dot = B.vx * dx / d + B.vz * dz / d; if (dot < 0) { B.vx -= 1.8 * dot * dx / d; B.vz -= 1.8 * dot * dz / d; Snd.tone(220, 140, .1, 'sine', .08); } } }
      if (ballTouch(B, 6.5, 2.2) && f.cool <= 0) { f.cool = .25; Snd.tone(160, 90, .12, 'square', .09); }
      ballStep(B, dt, .9); const lx = B.x - f.x, lz = B.z - f.z;
      if (Math.abs(lx) > hx) { if (Math.abs(lz) < f.gw - .2 && B.y < 2.4) { if (Math.abs(lx) > hx + .6 && f.cool <= 0) { f.cool = 2.4; SAVE.goals++; saveT = .1; earn(10); showBanner(`⚽ TOOOR! Das war dein Tor Nummer ${SAVE.goals}`); Snd.yay(); puff(B.x, 1.2, B.z, 70, COLORS, 6, 6); setTimeout(() => { B.x = f.x; B.z = f.z; B.y = 3; B.vx = B.vy = B.vz = 0; emote('siu'); }, 900); } } else { B.x = f.x + Math.sign(lx) * hx; B.vx *= -.7; } }
      if (Math.abs(lx) > hx + 1.6) { B.x = f.x + Math.sign(lx) * (hx + 1.6); B.vx = 0; } if (Math.abs(lz) > hz) { B.z = f.z + Math.sign(lz) * hz; B.vz *= -.7; } }
    /* Basketball */
    { const B = bb.B; bb.cool -= dt; ballTouch(B, 3, 3.2); ballStep(B, dt, 1.3, .72);
      for (const h of bb.hoops) { if (B.py > 3.05 && B.y <= 3.05 && B.vy < 0 && Math.hypot(B.x - h.x, B.z - h.z) < .44 && bb.cool <= 0) { bb.cool = 1; const pts = bb.far ? 3 : 2; SAVE.bb += pts; saveT = .1; earn(pts * 4); showBanner(`🏀 Korb! ${pts} Punkte · zusammen ${SAVE.bb}`); Snd.yay(); puff(h.x, 2.8, h.z, 40, ['#ff6b2b', '#ffd23f', '#ffffff'], 4, 3); B.vx *= .2; B.vz *= .2; }
        const bxp = h.x + h.s * .5; if ((B.x - bxp) * h.s > -B.r && (B.x - bxp) * h.s < .3 && B.y > 2.9 && B.y < 4.2 && Math.abs(B.z - h.z) < .95 && B.vx * h.s > 0) { B.vx *= -.55; B.x = bxp - h.s * B.r; Snd.tone(200, 150, .08, 'square', .06); } }
      const lx = B.x - bb.x, lz = B.z - bb.z; if (Math.abs(lx) > bb.w / 2 + 2) { B.x = bb.x + Math.sign(lx) * (bb.w / 2 + 2); B.vx *= -.6; } if (Math.abs(lz) > bb.d / 2 + 2) { B.z = bb.z + Math.sign(lz) * (bb.d / 2 + 2); B.vz *= -.6; } }
    /* Tennis */
    if (tn.on) { if (Math.hypot(P.x - tn.x, P.z - tn.z) > 17) { tn.on = false; tn.mark.position.y = -5; showBanner('🎾 Tennis beendet'); }
      else if (tn.wait > 0) { if ((tn.wait -= dt) <= 0) tnServe(); }
      else if (tn.fl) { const F = tn.fl; F.u += dt / F.T; const u = Math.min(1, F.u); tn.ball.position.set(F.x0 + (F.x1 - F.x0) * u, .9 + (F.toMe ? -.7 : 0) * u + 4 * F.h * u * (1 - u), F.z0 + (F.z1 - F.z0) * u);
        if (F.toMe) { tn.mark.position.set(F.x1, .07, F.z1); tn.mark.scale.setScalar(1 + (1 - u) * .8); } else tn.aiZ = F.z1;
        if (F.u >= 1) { if (F.toMe) { if (Math.hypot(P.x - F.x1, P.z - F.z1) < 1.9) { tn.rally++; Snd.tone(700, 500, .08, 'square', .08); puff(F.x1, .8, F.z1, 8, ['#d8ff3a'], 2, 2); tn.fl = { x0: F.x1, z0: F.z1, x1: tn.x + rand(2.5, 7), z1: tn.z + clamp((P.z - tn.z) * -.6 + rand(-2.5, 2.5), -3.3, 3.3), u: 0, T: 1.35, h: 2.4, toMe: false }; popText(tn.rally > 2 ? tn.rally + '×!' : 'Treffer!'); }
            else { tn.ai++; tnPoint(false); } }
          else if (Math.random() > .1 + tn.rally * .06) { Snd.tone(600, 450, .08, 'square', .06); tn.fl = { x0: F.x1, z0: F.z1, x1: tn.x - rand(2.5, 7), z1: tn.z + rand(-3.2, 3.2), u: 0, T: Math.max(1.3, 2 - tn.rally * .07), h: 2.8, toMe: true }; }
          else { tn.me++; tnPoint(true); } } }
      tn.aiM.root.position.z += clamp(tn.aiZ - tn.aiM.root.position.z, -7 * dt, 7 * dt); tn.aiM.root.position.y = Math.abs(Math.sin(t * 7)) * .1; }
    /* Golf */
    { let near = null; for (const h of golf) { const B = h.B, sp = Math.hypot(B.vx, B.vz);
        if (h.wait > 0) { if ((h.wait -= dt) <= 0) { B.x = h.tx; B.z = h.tz; B.vx = B.vz = 0; h.n = 0; B.m.visible = true; } continue; }
        if (sp > 0) { const dec = 3.4 * dt; if (sp <= dec) B.vx = B.vz = 0; else { B.vx *= 1 - dec / sp; B.vz *= 1 - dec / sp; } B.x += B.vx * dt; B.z += B.vz * dt;
          if (B.x < h.x0 + .16) { B.x = h.x0 + .16; B.vx *= -.7; } if (B.x > h.x1 - .16) { B.x = h.x1 - .16; B.vx *= -.7; } if (B.z < h.z0 + .16) { B.z = h.z0 + .16; B.vz *= -.7; } if (B.z > h.z1 - .16) { B.z = h.z1 - .16; B.vz *= -.7; }
          for (const q of h.obs) { const dx = B.x - q.x, dz = B.z - q.z, d = Math.hypot(dx, dz), R = q.r + .16; if (d < R && d > .001) { B.x = q.x + dx / d * R; B.z = q.z + dz / d * R; const dot = B.vx * dx / d + B.vz * dz / d; if (dot < 0) { B.vx -= 1.7 * dot * dx / d; B.vz -= 1.7 * dot * dz / d; Snd.tone(500, 400, .05, 'square', .05); } } }
          if (Math.hypot(B.x - h.hx, B.z - h.hz) < .38 && sp < 8) { B.vx = B.vz = 0; B.m.visible = false; h.wait = 1.8; const win = Math.max(5, 30 - h.n * 5); earn(win); showBanner(h.n === 1 ? `⛳ HOLE IN ONE! +${win} 🪙` : `⛳ Eingelocht mit ${h.n} Schlägen! +${win} 🪙`); Snd.yay(); puff(h.hx, .5, h.hz, 40, COLORS, 4, 5); }
          B.m.position.set(B.x, .16, B.z); B.m.rotation.z -= B.vx * dt / .16; B.m.rotation.x += B.vz * dt / .16; }
        else if (Math.hypot(P.x - B.x, P.z - B.z) < 2.1) near = h; }
      SPORT.near = near; if (SPORT.charging && SPORT.charging !== near) SPORT.charging = null;
      if (SPORT.charging) { SPORT.pt += dt; const u = (SPORT.pt / .9) % 2; SPORT.pow = u < 1 ? u : 2 - u; powEl.lastChild.firstChild.style.width = SPORT.pow * 100 + '%'; } powEl.classList.toggle('on', !!SPORT.charging);
      if (near) { const [dx, dz] = camDir(); SPORT.aim.position.set(near.B.x + dx * 1.6, .1, near.B.z + dz * 1.6); SPORT.aim.rotation.y = Math.atan2(dx, dz); } else SPORT.aim.position.y = -5; } });
  function tnServe() { tn.rally = 0; tn.fl = { x0: tn.aiX, z0: tn.aiM.root.position.z, x1: tn.x - rand(3, 6.5), z1: tn.z + rand(-3, 3), u: 0, T: 2.1, h: 3, toMe: true }; Snd.tone(500, 400, .08, 'square', .06); }
  function tnPoint(mine) { tn.fl = null; tn.mark.position.y = -5; if (mine) { earn(6); Snd.yay(); } else Snd.tone(300, 150, .3, 'sawtooth', .06);
    if (tn.me >= 5 || tn.ai >= 5) { const w = tn.me > tn.ai; tn.on = false; if (w) { earn(30); emote('siu'); } showBanner(w ? `🏆 Gewonnen ${tn.me} : ${tn.ai}! +30 🪙` : `🎾 Verloren ${tn.me} : ${tn.ai}. Gleich nochmal!`); }
    else { showBanner(`${mine ? '🎾 Punkt für dich!' : '😅 Punkt für den Gegner'}  ${tn.me} : ${tn.ai}`); tn.wait = 1.6; } }
  SPORT.tnStart = () => { Object.assign(tn, { on: true, me: 0, ai: 0, rally: 0, fl: null, wait: 1.2 }); showBanner('🎾 Lauf in den gelben Kreis, dann schlägst du den Ball zurück! Wer 5 Punkte hat, gewinnt'); };
}
function sportAct(px, pz) { const S = SPORT, f = S.fb, b = S.bb, tn = S.tn;
  if (S.near) { const h = S.near; return S.charging ? { k: 'golf2', t: '⛳ Jetzt schlagen!', fn: () => { const [dx, dz] = camDir(), v = 4 + S.pow * 15; h.B.vx = dx * v; h.B.vz = dz * v; h.n++; S.charging = null; Snd.tone(900, 500, .08, 'square', .09); } } : { k: 'golf1', t: `⛳ Schlag ${h.n + 1}: Kraft aufladen`, fn: () => { S.charging = h; S.pt = 0; } }; }
  if (Math.hypot(px - f.B.x, pz - f.B.z) < 1.9 && f.B.y < 1.5) return { k: 'shot', t: '⚽ Fester Schuss', fn: () => { const [dx, dz] = camDir(); f.B.vx = dx * 21; f.B.vz = dz * 21; f.B.vy = 5.5; Snd.tone(140, 70, .18, 'square', .12); puff(f.B.x, .4, f.B.z, 10, ['#ffffff'], 3, 2); } };
  if (Math.hypot(px - b.B.x, pz - b.B.z) < 1.9 && b.B.y < 1.6) return { k: 'throw', t: '🏀 Auf den Korb werfen', fn: () => { const B = b.B; let h = b.hoops[0]; for (const q of b.hoops) if (Math.hypot(q.x - px, q.z - pz) < Math.hypot(h.x - px, h.z - pz)) h = q;
    const dx = h.x - P.x, dz = h.z - P.z, d = Math.hypot(dx, dz), T = clamp(d / 6, .85, 1.7), e = clamp((d - 3) * .012, 0, .085), k = 1 + rand(-e, e); b.far = d > 6.5; B.x = P.x; B.z = P.z; B.y = P.y + 1.9; B.vx = dx / T * k; B.vz = dz / T * k + rand(-e, e) * 3; B.vy = (3.3 - B.y + .5 * G * T * T) / T; Snd.tone(400, 700, .12, 'sine', .08); } };
  if (!tn.on && Math.abs(px - tn.x) < tn.w / 2 + 2 && Math.abs(pz - tn.z) < tn.d / 2 + 2) return { k: 'tennis', t: '🎾 Tennis spielen', fn: S.tnStart };
  return null; }

/* ================= 🎡 Echte Fahrgeschäfte: Riesenrad, Riesen-Riesenrad ins Weltall, 🚡 Seilbahn in alle Welten ================= */
const RIDE = { on: null, cam: null };
const cloudEl = ui('g-cloud', '');
function rideStart(kind, step, r) {
  if (P.state !== 'player' || ENV.ride) return false; if (rk.on) endRocket(true); if (game.on) endGame(false, true); if (mode.id !== 'free') endMode(true);
  RIDE.on = kind; RIDE.t = 0; RIDE.act = null; RIDE.cam = [cam.r, cam.el]; cam.r = r; RIDE.step = step; ENV.ride = rideTick; return true;
}
function rideTick(a, dt) { RIDE.t += dt; a.vx = a.vy = a.vz = 0; a.grounded = false; a.on = null; a.jump.position.y = a.cy; a.jump.rotation.x = 0; portalCool = 2; jumpQ = false; RIDE.step(a, dt); }
function rideEnd(x, y, z) { ENV.ride = null; RIDE.on = null; RIDE.act = null; if (RIDE.cam) { cam.r = RIDE.cam[0]; cam.el = RIDE.cam[1]; } P.x = x; P.y = y; P.z = z; P.vx = P.vy = P.vz = 0; P.grounded = false; portalCool = 1.6; cloudEl.style.opacity = 0; }
/* ---- Riesenrad auf dem Rummelplatz: eine Runde mitfahren ---- */
function ferrisGo() {
  const w = Z.rummel.wheel; let cab = w.cabs[0], low = 1e9; for (const c of w.cabs) { c.getWorldPosition(V); if (V.y < low) { low = V.y; cab = c; } }
  const a0 = w.wh.rotation.z;
  if (!rideStart('ferris', (a, dt) => { cab.getWorldPosition(V); a.x = V.x; a.y = V.y - .55; a.z = V.z + .75; a.headT = 0;
    const turn = w.wh.rotation.z - a0; RIDE.act = V.y < 3.4 && turn > .5 ? { k: 'off2', t: '🎡 Aussteigen', fn: () => ferrisEnd(w) } : null; if (turn >= TAU) ferrisEnd(w, true); }, 13)) return;
  quest('swing'); showBanner('🎡 Riesenrad! Eine Runde, genieß die Aussicht'); Snd.yay();
}
function ferrisEnd(w, full) { rideEnd(w.fx, .2, w.fz + 2.6); if (full) { earn(10); showBanner('🎡 Schöne Runde! +10 🪙'); } }
/* ---- Das Riesen-Riesenrad: so hoch, dass du oben im Weltall bist ---- */
const MEGA = { R: 48, x: 0, z: 54, bx: 0, bz: 44.5, cabs: [], sp: false };
{ const R = MEGA.R, cyy = R + 2.2, steel = soft('#e7ecf5', { metalness: .7, roughness: .3 }), g = MEGA.g = new THREE.Group(); g.position.set(MEGA.x, cyy, MEGA.z); scene.add(g); MEGA.cy = cyy;
  const noFog = m => { m.fog = false; return m; };
  for (const dz of [-1.6, 1.6]) { add(new THREE.TorusGeometry(R, .45, 8, 96), steel, 0, 0, dz, g, false); add(new THREE.TorusGeometry(R * .55, .25, 6, 72), steel, 0, 0, dz, g, false);
    for (let i = 0; i < 16; i++) { const s = add(new THREE.CylinderGeometry(.16, .16, R, 6), steel, Math.cos(i * TAU / 16 + Math.PI / 2) * R / 2, Math.sin(i * TAU / 16 + Math.PI / 2) * R / 2, dz, g, false); s.rotation.z = i * TAU / 16; } }
  for (let i = 0; i < 16; i++) { const a = i * TAU / 16, cb = new THREE.Group(); cb.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); g.add(cb); const col = COLORS[i % COLORS.length];
    add(new THREE.CylinderGeometry(.12, .12, 3.4, 6), steel, 0, 0, 0, cb, false).rotation.x = Math.PI / 2;
    add(new THREE.BoxGeometry(3, .3, 2.4), glossy(col), 0, -2.6, 0, cb, false); add(new THREE.BoxGeometry(3, 1, .12), glossy(col), 0, -2, -1.2, cb, false); add(new THREE.BoxGeometry(3, 1, .12), glossy(col), 0, -2, 1.2, cb, false);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new THREE.CylinderGeometry(.06, .06, 2.6, 6), steel, sx * 1.4, -1.3, sz * 1.1, cb, false);
    add(new THREE.ConeGeometry(2.3, .9, 4), glossy('#ffffff'), 0, .2, 0, cb, false).rotation.y = Math.PI / 4;
    add(new THREE.SphereGeometry(.28, 10, 8), noFog(new THREE.MeshBasicMaterial({ color: '#fff3b0' })), 0, -.4, 0, cb, false); MEGA.cabs.push(cb); }
  add(new THREE.CylinderGeometry(1.6, 1.6, 5, 20), glossy('#ef4b43'), 0, 0, 0, g, false).rotation.x = Math.PI / 2;
  for (const dz of [-3, 3]) for (const sx of [-1, 1]) { const len = Math.hypot(cyy, 26), l = add(new THREE.CylinderGeometry(.7, .9, len, 10), glossy('#ef4b43'), MEGA.x + sx * 13, cyy / 2, MEGA.z + dz, scene, false); l.rotation.z = sx * Math.atan2(26, cyy); }
  bx0(MEGA.bx, MEGA.bz + 1.5, 7, 4, .12, soft('#d9d0e8')); sign3('🎡 Riesen-Riesenrad ins Weltall', MEGA.bx, 6.2, MEGA.bz + 3.5, 8.5);
  movers.push((t, dt) => { g.rotation.z += dt * TAU / 44; for (const cb of MEGA.cabs) cb.rotation.z = -g.rotation.z; });
}
function bx0(x, z, w, d, h, m) { return add(new THREE.BoxGeometry(w, h, d), m, x, h / 2, z, scene, false); }
function megaGo() {
  let cab = MEGA.cabs[0], low = 1e9; for (const c of MEGA.cabs) { c.getWorldPosition(V); if (V.y < low) { low = V.y; cab = c; } }
  const a0 = MEGA.g.rotation.z;
  if (!rideStart('mega', (a, dt) => { cab.getWorldPosition(V); a.x = V.x; a.y = V.y - 2.45; a.z = V.z; a.headT = Math.PI;
    const turn = MEGA.g.rotation.z - a0, hi = a.y > 52;
    if (hi !== MEGA.sp) { MEGA.sp = hi; if (hi) { theme(AREAS.space.th); showBanner('🌌 Du bist im Weltall!'); Snd.tone(400, 1400, .8, 'sine', .1); } else { setWorld(SAVE.world, true); showBanner('🌍 Zurück zur Erde'); } }
    RIDE.act = a.y > 80 ? { k: 'sp', t: '🚀 Im Weltall aussteigen', fn: () => { megaEnd(); goArea('space'); } } : a.y < 5 && turn > .5 ? { k: 'off3', t: '🎡 Aussteigen', fn: megaEnd } : null;
    if (turn >= TAU) { megaEnd(); earn(25); showBanner('🎡 Einmal ins Weltall und zurück! +25 🪙'); } }, 17)) return;
  cam.el = .2; cam.az = .35; showBanner('🎡 Festhalten! Es geht bis ins Weltall'); Snd.yay();
}
function megaEnd() { if (MEGA.sp) { MEGA.sp = false; setWorld(SAVE.world, true); } rideEnd(MEGA.bx, .2, MEGA.bz - 1); }
/* ---- Seilbahn: von jeder Welt in jede Welt, die Fahrt dauert etwa 30 Sekunden ---- */
const STN = { hub: { x: -34.6, z: 20, dx: -.866, dz: .5, n: 'Squishy-Welt', i: '🏡' } }, CAB_L = 150, CAB_H = 70;
for (const k of ['sky', 'space', 'water', 'wald', 'wueste', 'spiel', 'sport']) { const a = AREAS[k]; STN[k] = { x: a.cx + a.s[0] - 6.5, z: a.cz + a.s[1] + 6.5, dx: 0, dz: 1, n: a.n, i: a.i }; }
function gondola(parent) { const g = new THREE.Group(); parent.add(g); const red = glossy('#ef4b43'), wh = glossy('#ffffff'), st = soft('#2b2b33', { metalness: .6, roughness: .4 });
  add(new THREE.BoxGeometry(2.4, .2, 1.9), red, 0, -.1, 0, g); for (const sz of [-1, 1]) { add(new THREE.BoxGeometry(2.4, .8, .1), red, 0, .4, sz * .95, g); add(new THREE.BoxGeometry(2.4, .16, .12), wh, 0, .62, sz * .96, g); } for (const sx of [-1, 1]) add(new THREE.BoxGeometry(.1, .8, 1.9), red, sx * 1.2, .4, 0, g);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new THREE.CylinderGeometry(.05, .05, 1.5, 6), st, sx * 1.15, 1.5, sz * .9, g);
  add(new THREE.BoxGeometry(2.7, .18, 2.2), wh, 0, 2.3, 0, g); add(new THREE.CylinderGeometry(.07, .07, 1.5, 6), st, 0, 3.1, 0, g); add(new THREE.BoxGeometry(.9, .25, .3), st, 0, 3.85, 0, g); return g; }
const cabG = gondola(scene); cabG.visible = false;
for (const k in STN) { const s = STN[k], ry = Math.atan2(s.dx, s.dz), g = new THREE.Group(); g.position.set(s.x, 0, s.z); g.rotation.y = ry; scene.add(g); const st = soft('#3a3a46', { metalness: .6, roughness: .4 });
  add(new THREE.BoxGeometry(6, .16, 5), soft('#d9d0e8'), 0, .08, 0, g, false); for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(.18, .22, 5.6, 10), glossy('#ef4b43'), sx * 2.6, 2.8, 1.6, g);
  add(new THREE.BoxGeometry(6, .3, 2.4), glossy('#ffffff', { map: stripeTex('#ef4b43', '#ffffff', 8, 1, true) }), 0, 5.7, 1.6, g); const wl = add(new THREE.TorusGeometry(.8, .12, 8, 24), st, 0, 5.1, 1.6, g); wl.rotation.x = Math.PI / 2;
  const len = Math.hypot(CAB_L, CAB_H - 5), c = add(new THREE.CylinderGeometry(.06, .06, len, 5), st, 0, 5 + (CAB_H - 5) / 2, 1.6 + CAB_L / 2, g, false); c.rotation.x = Math.atan2(CAB_L, CAB_H - 5);
  const py = 5 + (CAB_H - 5) * .28 - .3; add(new THREE.CylinderGeometry(.35, .6, py, 8), st, 0, py / 2, 1.6 + CAB_L * .28, g, false); add(new THREE.BoxGeometry(2.4, .25, .5), st, 0, py, 1.6 + CAB_L * .28, g, false);
  const park = gondola(g); park.position.set(0, 1.05, 1.6); s.park = park; }
sign3('🚡 Seilbahn', STN.hub.x, 7.2, STN.hub.z, 4.4); for (const k in STN) if (k !== 'hub') sign3('🚡 Seilbahn', STN[k].x, 7.2, STN[k].z + 1.6, 4.4);
const cabPos = (s, u, out) => { const d = 1.6 + u * CAB_L; out.set(s.x + s.dx * d, 1.05 + u * (CAB_H - 5), s.z + s.dz * d); return out; };
function cableHTML() { const here = ENV.id; return `<h3>🚡 Seilbahn</h3><p class="g-sub">Wohin soll die Fahrt gehen? Sie dauert etwa eine halbe Minute. Du kannst dich unterwegs umsehen.</p><div class="g-cards">` + Object.entries(STN).filter(([k]) => k !== here).map(([k, s]) => `<button data-cb="${k}"><i>${s.i}</i><b>${s.n}</b><span>${k === 'hub' ? 'Zurück nach Hause' : AREAS[k].d}</span></button>`).join('') + '</div>'; }
function cableGo(to) {
  const from = STN[ENV.id], dst = STN[to]; if (!from || !dst || to === ENV.id) return;
  const T = 30, H = T / 2; let swapped = false; const ease = u => u * u * (3 - 2 * u), pv = new THREE.Vector3();
  if (!rideStart('cable', (a, dt) => { const t = RIDE.t;
    if (t >= H && !swapped) { swapped = true; ENV.ride = null; if (to === 'hub') { ENV = HUB; setWorld(SAVE.world, true); } else { ENV = AREAS[to]; theme(ENV.th); } ENV.ride = rideTick; dress(); cam.az = Math.atan2(dst.dx, dst.dz) + .5; showBanner(`🚡 Nächster Halt: ${dst.i} ${dst.n}`); }
    const s = swapped ? dst : from, u = swapped ? 1 - ease((t - H) / H) : ease(t / H); cabPos(s, clamp(u, 0, 1), pv);
    const ry = Math.atan2(s.dx, s.dz); cabG.position.copy(pv); cabG.rotation.y = ry; cabG.rotation.z = Math.sin(t * 1.3) * .03; a.x = pv.x; a.y = pv.y + .05; a.z = pv.z; a.headT = swapped ? ry + Math.PI : ry;
    tgt.set(a.x, a.y + 1.5, a.z); cloudEl.style.opacity = clamp(1 - Math.abs(t - H) / 2.2, 0, 1);
    if ((RIDE.w = (RIDE.w || 0) - dt) <= 0 && Math.abs(t - H) < 9) { RIDE.w = .07; puff(a.x + rand(-5, 5), a.y + rand(-1, 4), a.z + rand(-5, 5), 1, ['#ffffff'], .4, .2); }
    if (t >= T) { cabG.visible = false; dst.park.visible = true; rideEnd(dst.x - dst.dx * 2.6, ENV.dive ? 1.5 : .2, dst.z - dst.dz * 2.6); earn(5); showBanner(`${dst.i} ${dst.n} · angekommen!`); Snd.yay(); } }, 9)) return;
  from.park.visible = false; dst.park.visible = false; cabG.visible = true; cam.el = .22; cam.az = Math.atan2(from.dx, from.dz) + Math.PI + .6; showBanner('🚡 Einsteigen, Türen schließen!'); Snd.tone(500, 900, .4, 'sine', .1);
}
function rideAct(px, pz) {
  if (ENV.id === 'hub' && P.y < 2.5) { const w = Z.rummel.wheel;
    if (Math.hypot(px - w.fx, pz - (w.fz + 1.5)) < 3.2) return { k: 'ferris', t: '🎡 Riesenrad fahren', fn: ferrisGo };
    if (Math.hypot(px - MEGA.bx, pz - MEGA.bz) < 4.5) return { k: 'mega', t: '🎡 Riesen-Riesenrad ins Weltall', fn: megaGo }; }
  const s = STN[ENV.id]; if (s && Math.hypot(px - s.x, pz - s.z) < 4.6) return { k: 'cable', t: '🚡 Seilbahn fahren', fn: () => openPick('cable') };
  return null;
}

/* ================= 🪜 Weltraum-Treppe: Wolken, Wolkenschloss, oben Sprung ins All. Wer fällt, fängt von vorne an ================= */
const CLIMB = { on: false, dark: false, fly: false, topY: 0, y2: 0 };
{ const A = AREAS.sky; OX = A.cx; OZ = A.cz; const cloudM = soft('#ffffff', { roughness: 1 }), pastel = ['#ff9fc9', '#ffd77a', '#9fe6a8', '#9fd2ff', '#c9a8ff'], stone = soft('#f3f0fa', { roughness: .85 }), roofM = glossy('#ff7ab8');
  const fluff = (x, y, z, r) => { const n = r > 8 ? 18 : 6, rad = Math.min(r * .5, 2.6); for (let i = 0; i < n; i++) { const an = i * TAU / n + x, s = add(new THREE.SphereGeometry(rad, 12, 10), cloudM, OX + x + Math.cos(an) * (r > 8 ? r - .9 : r * .8), y - .25 - Math.max(0, rad * .6 - 1), OZ + z + Math.sin(an) * (r > 8 ? r - .9 : r * .8), scene, false); s.scale.y = .6; } };
  const cl = (x, y, z, r) => { const o = cy(x, y - .5, z, r, .5, cloudM); fluff(x, y, z, r); return o; };
  const mv = (o, ph) => { const p = o.userData.p, x0 = p.x; movers.push(t => { const nx = x0 + Math.sin(t * .8 + ph) * 1.8; p.dx = nx - p.x; p.dz = 0; p.x = nx; o.position.x = nx; }); };
  let an = .4, y = A.top + 1.3;
  sign3('🪜 Weltraum-Treppe: hier geht es weiter!', OX, A.top + 5.2, OZ, 7);
  for (let i = 0; i < 10; i++) { const r = 6.6 + i * .3, x = Math.cos(an) * r, z = Math.sin(an) * r; if (i === 5) mv(cy(x, y - .5, z, 1.7, .5, cloudM), 1); else cl(x, y, z, 1.7); if (i % 3 === 2) coinItem(OX + x, y + 1.3, OZ + z, 5); an += .55; y += 1.5; }
  { const x = Math.cos(an) * 14.5, z = Math.sin(an) * 14.5; cl(x, y, z, 5.5); sign3('☁️ Wolken-Ebene', OX + x, y + 4.6, OZ + z, 4.6); chest(OX + x, y, OZ + z);
    for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(.35, .4, 3, 12), stone, OX + x + s * 2.2, y + 1.5, OZ + z + 3, scene); add(new THREE.ConeGeometry(.6, 1, 12), roofM, OX + x + s * 2.2, y + 3.5, OZ + z + 3, scene); } for (let i = 0; i < 4; i++) coinItem(OX + x + Math.cos(i * TAU / 4) * 3.5, y + 1.2, OZ + z + Math.sin(i * TAU / 4) * 3.5); }
  an += .62; y += 1.4;
  for (let i = 0; i < 11; i++) { const r = 15.6 - i * .28, x = Math.cos(an) * r, z = Math.sin(an) * r, o = cy(x, y - .4, z, 1.4, .4, glossy(pastel[i % 5])); if (i === 3 || i === 7) mv(o, i); if (i % 4 === 1) coinItem(OX + x, y + 1.3, OZ + z, 5); an += .33; y += 1.5; }
  const y2 = CLIMB.y2 = y - .3; cl(0, y2, 0, 11); for (let i = 0; i < 14; i++) { const a = i * TAU / 14, s = add(new THREE.SphereGeometry(rand(1.5, 2.3), 14, 10), cloudM, OX + Math.cos(a) * 11.6, y2 - 1.5, OZ + Math.sin(a) * 11.6, scene, false); s.scale.y = .5; }
  /* Märchenschloss: rosa Mauern, viele Türme mit spitzen Dächern, leuchtende Fenster, Tor mit Herz */
  const wc = cv(128, 128), wg = wc.getContext('2d'); wg.fillStyle = '#ffd3e8'; wg.fillRect(0, 0, 128, 128); wg.strokeStyle = 'rgba(255,255,255,.75)'; wg.lineWidth = 3; for (let r = 0; r < 4; r++) { wg.beginPath(); wg.moveTo(0, r * 32); wg.lineTo(128, r * 32); wg.stroke(); for (let c = 0; c < 2; c++) { const x = c * 64 + (r % 2 ? 32 : 0); wg.beginPath(); wg.moveTo(x, r * 32); wg.lineTo(x, r * 32 + 32); wg.stroke(); } }
  const wallM = (rx, ry) => soft('#ffffff', { map: tex(wc, rx, ry), roughness: .8 }), trimM = glossy('#ffffff'), roofs = [glossy('#ff4fa3', { metalness: .25, roughness: .28 }), glossy('#b06cff', { metalness: .25, roughness: .28 })], winM = new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffcf5a', emissiveIntensity: 1.7 }), sparkM = new THREE.MeshBasicMaterial({ color: '#fff6b0' });
  const heartGeo = (() => { const sh = new THREE.Shape(); sh.moveTo(0, -.4); sh.bezierCurveTo(-.75, .1, -.4, .62, 0, .25); sh.bezierCurveTo(.4, .62, .75, .1, 0, -.4); return new THREE.ExtrudeGeometry(sh, { depth: .12, bevelEnabled: false }); })();
  const win = (x, yy, z, a, s = 1) => { const g = new THREE.Group(); g.position.set(OX + x, yy, OZ + z); g.rotation.y = a; scene.add(g); add(new THREE.BoxGeometry(.42 * s, .6 * s, .08), winM, 0, 0, 0, g, false); const t = add(new THREE.CylinderGeometry(.21 * s, .21 * s, .08, 14, 1, false, 0, Math.PI), winM, 0, .3 * s, 0, g, false); t.rotation.set(Math.PI / 2, 0, Math.PI / 2); add(new THREE.BoxGeometry(.56 * s, .07, .14), trimM, 0, -.33 * s, 0, g, false); };
  const tower = (x, z, r, h, ri, flag = true) => { cy(x, y2, z, r, h, wallM(Math.ceil(r * 5), Math.ceil(h / 1.2))); add(new THREE.CylinderGeometry(r * 1.22, r * 1.02, .5, 22), trimM, OX + x, y2 + h + .25, OZ + z, scene);
    for (let i = 0; i < 8; i++) add(new THREE.BoxGeometry(.3, .32, .3), trimM, OX + x + Math.cos(i * TAU / 8) * r * 1.1, y2 + h + .64, OZ + z + Math.sin(i * TAU / 8) * r * 1.1, scene, false);
    add(new THREE.ConeGeometry(r * 1.2, r * 3, 22), roofs[ri], OX + x, y2 + h + .5 + r * 1.5, OZ + z, scene); add(new THREE.SphereGeometry(.14, 10, 8), M_GOLD, OX + x, y2 + h + .55 + r * 3, OZ + z, scene, false);
    if (flag) { add(new THREE.CylinderGeometry(.025, .025, 1, 6), M_GOLD, OX + x, y2 + h + 1 + r * 3, OZ + z, scene, false); const f = add(new THREE.ConeGeometry(.2, .6, 3), roofs[1 - ri], OX + x + .32, y2 + h + 1.3 + r * 3, OZ + z, scene, false); f.rotation.z = -Math.PI / 2; f.scale.z = .15; }
    const out = Math.atan2(x, z); for (let k = 0; k < Math.floor(h / 2.2); k++) for (const da of [-.7, .7]) { const a = out + da; win(x + Math.sin(a) * (r + .03), y2 + 1.7 + k * 2.2, z + Math.cos(a) * (r + .03), a, r); } };
  const wall = (x0, z0, x1, z1) => { const along = Math.abs(x1 - x0) > .1, len = Math.hypot(x1 - x0, z1 - z0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, o = bx(mx, y2, mz, along ? len : .6, 2.6, along ? .6 : len, wallM(Math.ceil(len / 1.3), 2)); add(new THREE.BoxGeometry(along ? len : .74, .14, along ? .74 : len), trimM, OX + mx, y2 + 2.67, OZ + mz, scene, false);
    for (let i = 0; i < Math.round(len / .8); i++) { const t = (i + .5) / Math.round(len / .8); add(new THREE.BoxGeometry(.36, .34, .36), trimM, OX + x0 + (x1 - x0) * t + (along ? 0 : Math.sign(mx) * .12), y2 + 2.9, OZ + z0 + (z1 - z0) * t + (along ? Math.sign(mz) * .12 : 0), scene, false); } return o; };
  const C = 6; for (const sx of [-1, 1]) for (const sz of [-1, 1]) tower(sx * C, sz * C, 1.25, 6.6, sx * sz > 0 ? 0 : 1);
  tower(-C, 0, .9, 4.8, 1, false); tower(C, 0, .9, 4.8, 1, false); tower(0, -C, .9, 4.8, 0, false); for (const sx of [-1, 1]) tower(sx * 1.95, C, .85, 5.4, 0);
  for (const s of [-1, 1]) { wall(s * 4.75, -C, s * .9, -C); wall(s * C, -4.75, s * C, -.9); wall(s * C, .9, s * C, 4.75); wall(s * 4.75, C, s * 2.8, C); }
  add(new THREE.BoxGeometry(2.3, 1.1, .7), wallM(2, 1), OX, y2 + 3.75, OZ + C, scene); add(new THREE.BoxGeometry(2.5, .16, .84), trimM, OX, y2 + 4.36, OZ + C, scene, false); add(new THREE.TorusGeometry(1.1, .16, 8, 20, Math.PI), M_GOLD, OX, y2 + 2.25, OZ + C + .2, scene, false);
  add(heartGeo, glossy('#ff2f8f', { metalness: .4 }), OX, y2 + 3.8, OZ + C + .36, scene, false); for (const s of [-1, 1]) { const d = add(new THREE.BoxGeometry(1, 2.2, .1), glossy('#b06cff'), OX + s * 1.25, y2 + 1.1, OZ + C + .75, scene, false); d.rotation.y = s * 1.1; add(new THREE.SphereGeometry(.07, 8, 6), M_GOLD, OX + s * .95, y2 + 1.1, OZ + C + 1.25, scene, false); }
  const carpet = add(new THREE.PlaneGeometry(1.9, 6.4), soft('#ff5fa8', { roughness: 1 }), OX, y2 + .03, OZ + C + 1.6, scene, false); carpet.rotation.x = -Math.PI / 2; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { add(new THREE.CylinderGeometry(.06, .08, 1.3, 8), M_GOLD, OX + s * 1.35, y2 + .65, OZ + C + 1.4 + i * 1.5, scene, false); add(new THREE.SphereGeometry(.2, 12, 10), new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffcf5a', emissiveIntensity: 2 }), OX + s * 1.35, y2 + 1.42, OZ + C + 1.4 + i * 1.5, scene, false); }
  for (const s of [-1, 1]) { add(new THREE.BoxGeometry(2.6, 3.4, 2.4), wallM(3, 3), OX + s * 2.7, y2 + 1.7, OZ - 3.3, scene); plat({ type: 'box', x: OX + s * 2.7, z: OZ - 3.3, w: 2.6, d: 2.4, top: y2 + 3.4, bottom: y2 }); const rf = add(new THREE.ConeGeometry(2.05, 1.7, 4), roofs[1], OX + s * 2.7, y2 + 4.25, OZ - 3.3, scene); rf.rotation.y = Math.PI / 4; for (const dx of [-.6, .6]) win(s * 2.7 + dx, y2 + 1.9, -3.3 + 1.22, 0, 1.1); win(s * 2.7 + s * 1.32, y2 + 1.9, -3.3, s * Math.PI / 2, 1.1); }
  for (let i = 0; i < 6; i++) coinItem(OX + Math.cos(i * TAU / 6 + .5) * 4.6, y2 + 1.2, OZ + Math.sin(i * TAU / 6 + .5) * 4.6, 5); chest(OX + 4.2, y2, OZ - 1.2, true);
  const KH = 20; add(new THREE.CylinderGeometry(2, 2.2, KH, 28), wallM(12, 16), OX, y2 + KH / 2, OZ, scene); for (let i = 0; i < 5; i++) { add(new THREE.TorusGeometry(2.1, .12, 8, 32), i % 2 ? M_GOLD : trimM, OX, y2 + 3 + i * 4, OZ, scene, false).rotation.x = Math.PI / 2; for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + i * .8 + .4; win(Math.sin(a) * 2.07, y2 + 4.6 + i * 3.6, Math.cos(a) * 2.07, a, 1.15); } }
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + .3, hh = y2 + 9 + i * 2.6; add(new THREE.CylinderGeometry(.5, .32, 2.6, 14), wallM(3, 2), OX + Math.cos(a) * 2.3, hh, OZ + Math.sin(a) * 2.3, scene, false); add(new THREE.ConeGeometry(.66, 1.7, 14), roofs[i % 2], OX + Math.cos(a) * 2.3, hh + 2.15, OZ + Math.sin(a) * 2.3, scene, false); add(new THREE.SphereGeometry(.09, 8, 6), M_GOLD, OX + Math.cos(a) * 2.3, hh + 3.05, OZ + Math.sin(a) * 2.3, scene, false); }
  for (let i = 0; i < 5; i++) { const t = add(new THREE.TorusGeometry(13.5 - i * .55, .28, 6, 48, Math.PI), new THREE.MeshBasicMaterial({ color: ['#ff5f6d', '#ffb347', '#fff275', '#7ee08a', '#6fb8ff'][i], transparent: true, opacity: .75 }), OX, y2 - .5, OZ - 8.5, scene, false); t.material.fog = false; }
  const sparks = []; for (let i = 0; i < 46; i++) { const a = rand(0, TAU), r = rand(2.5, 11), s = add(new THREE.OctahedronGeometry(rand(.06, .13)), sparkM, OX + Math.cos(a) * r, y2 + rand(1, 24), OZ + Math.sin(a) * r, scene, false); s.userData.y = s.position.y; s.userData.ph = rand(0, TAU); sparks.push(s); }
  const star = add(new THREE.OctahedronGeometry(.8), new THREE.MeshStandardMaterial({ color: '#fff27a', emissive: '#ffd23f', emissiveIntensity: 2.4 }), OX, y2 + KH + 7.6, OZ, scene, false); star.scale.y = 1.5;
  movers.push(t => { if (ENV.id !== 'sky') return; star.rotation.y = t * 1.5; for (const s of sparks) { s.position.y = s.userData.y + Math.sin(t * 1.4 + s.userData.ph) * .5; s.rotation.y = t * 2 + s.userData.ph; s.visible = Math.sin(t * 3 + s.userData.ph * 5) > -.6; } });
  let a2 = 1.2, ys = y2 + 1.4; for (let i = 0; i < 13; i++) { cy(Math.cos(a2) * 3.55, ys - .35, Math.sin(a2) * 3.55, 1.2, .35, i % 2 ? M_GOLD : glossy('#ffffff')); if (i % 4 === 2) coinItem(OX + Math.cos(a2) * 3.55, ys + 1.2, OZ + Math.sin(a2) * 3.55, 8); a2 += .75; ys += 1.45; }
  const topY = CLIMB.topY = y2 + KH + .4; cy(0, y2 + KH, 0, 3.3, .4, new THREE.MeshStandardMaterial({ color: '#7a4fe0', emissive: '#a070ff', emissiveIntensity: 1.2 })); add(new THREE.TorusGeometry(3.3, .14, 8, 40), new THREE.MeshBasicMaterial({ color: '#fff27a' }), OX, topY + .05, OZ, scene, false).rotation.x = Math.PI / 2;
  sign3('🚀 Sprung ins Weltall!', OX, topY + 3.6, OZ, 5.5);
  movers.push((t, dt) => { if (ENV.id !== 'sky' || P.state !== 'player' || RIDE.on) { if (CLIMB.dark && ENV.id !== 'sky') CLIMB.dark = false; return; }
    if (P.y > A.top + 2.5) CLIMB.on = true;
    const dark = P.y > y2 + 5; if (dark !== CLIMB.dark) { CLIMB.dark = dark; theme(dark ? AREAS.space.th : A.th); if (dark) showBanner('🌌 Gleich bist du im Weltall!'); }
    if (CLIMB.fly) { P.vy = Math.max(P.vy, 30); if (Math.random() < dt * 40) puff(P.x, P.y, P.z, 2, ['#fff27a', '#ffffff', '#c9a8ff'], 2, -4); if (P.y > topY + 30) { CLIMB.fly = CLIMB.on = CLIMB.dark = false; goArea('space'); const rw = CLIMB.lift ? 15 : 60; CLIMB.lift = false; earn(rw); showBanner(`🚀 Geschafft! Du bist ins Weltall gesprungen! +${rw} 🪙`); } return; }
    if (P.grounded && P.y > topY - .3 && Math.hypot(P.x - OX, P.z - OZ) < 3.6) { CLIMB.fly = true; P.vy = 30; P.grounded = false; Snd.yay(); Snd.tone(300, 1600, 1.2, 'sine', .12); showBanner('🚀 Uuuund ab ins All!'); }
    if (CLIMB.on && P.grounded && P.y < .6) { CLIMB.on = false; P.x = A.cx + A.s[0]; P.z = A.cz + A.s[1]; P.y = .2; P.vx = P.vz = 0; cam.az = 0; showBanner('😵 Runtergefallen! Jetzt geht es von vorne los'); Snd.tone(500, 120, .5, 'sawtooth', .08); puff(P.x, 1, P.z, 30, ['#ffffff'], 4, 4); } });
}

/* ================= 😎 Emotes und Rolle ================= */
const EMOTES = { siu: ['🙌', 'Siu!'], tanz: ['🕺', 'Tanzen'], wink: ['👋', 'Winken'], rolle: ['🤸', 'Rolle'], salto: ['🌀', 'Salto'], herz: ['💖', 'Herz'] };
const EM = { k: null, t: 0, cd: 0 };
function emote(k) {
  if (P.state !== 'player' || RIDE.on || ENV.ride || ENV.dive || EM.k && EM.t < .35) return; wake(); EM.k = k; EM.t = 0; EM.done = false;
  if (k === 'siu') { if (P.grounded) { P.vy = 10.5; P.grounded = false; P.on = null; P.jumps = 1; } popText('SIUUU!', 'hot'); Snd.say('Siuuuu!'); }
  if (k === 'tanz') { Snd.yay(); say(P, '🎵 La la la!'); }
  if (k === 'wink') { say(P, 'Hallo! 👋'); Snd.say('Hallo!'); }
  if (k === 'rolle') { if (EM.cd > 0) { EM.k = null; return; } EM.cd = .9; P.flipT = 0; EM.dir = P.head; Snd.tone(300, 700, .25, 'sine', .08); puff(P.x, P.y + .2, P.z, 10, ['#ffffff', '#e8e0d0'], 2.5, 1.2); }
  if (k === 'salto') { if (P.grounded) { P.vy = 11; P.grounded = false; P.on = null; P.jumps = 1; } P.flipT = 0; }
  if (k === 'herz') { burstAt(P.root, 1.4, 14, ['💖', '💗', '💕']); say(P, '💖'); Snd.squish(); }
}
movers.push((t, dt) => { EM.cd = Math.max(0, EM.cd - dt); const k = EM.k; if (!k) return; EM.t += dt; const j = P.jump; let end = false;
  if (k === 'siu') { if (EM.t < .55) { P.head += dt * Math.PI / .55; P.headT = P.head; } if (P.grounded && EM.t > .3 && !EM.done) { EM.done = true; EM.land = EM.t; ringAt(P.x, P.y + .06, P.z, '#ffd23f', 1.4); puff(P.x, P.y + .2, P.z, 26, ['#ffd23f', '#ffffff'], 4, 3); shake = .25; Snd.tone(180, 90, .25, 'square', .08); } if (EM.done) { j.rotation.z = 0; P.root.scale.set(1.2 * 1.25, 1.2 * .85, 1.2 * 1.25); if (EM.t > EM.land + .7) end = true; } if (EM.t > 3) end = true; }
  if (k === 'tanz') { j.rotation.z = Math.sin(EM.t * 9) * .35; P.head += Math.cos(EM.t * 4.5) * dt * 3; P.headT = P.head; if (P.grounded && Math.sin(EM.t * 9) > .95) { P.vy = 4.5; P.grounded = false; } if (EM.t > 3.2 || Math.hypot(P.vx, P.vz) > 3) end = true; }
  if (k === 'wink') { j.rotation.z = Math.sin(EM.t * 10) * .3; if (EM.t > 1.5) end = true; }
  if (k === 'rolle') { const sp = 12 * (1 - EM.t / .6), nx = P.x + Math.sin(EM.dir) * sp * dt, nz = P.z + Math.cos(EM.dir) * sp * dt; if (!blocked(nx, P.z, P.y)) P.x = nx; if (!blocked(P.x, nz, P.y)) P.z = nz; if (EM.t > .6) end = true; }
  if (k === 'salto' && EM.t > .7) end = true; if (k === 'herz' && EM.t > .5) end = true;
  if (end) { EM.k = null; j.rotation.z = 0; P.root.scale.setScalar(1.2); } });
rowBox.insertAdjacentHTML('beforeend', '<button data-o="emote">😎 Emote</button>');
function emoteHTML() { return '<h3>😎 Emotes</h3><p class="g-sub">Tippe eins an. Am Computer gehen auch die Tasten 1 bis 6, und R für die Rolle.</p><div class="g-cards g-hats">' + Object.entries(EMOTES).map(([k, e], i) => `<button data-em="${k}"><i>${e[0]}</i><b>${e[1]}</b><em>Taste ${i + 1}</em></button>`).join('') + '</div>'; }
addEventListener('keydown', e => { if (!active || MS.isOpen() || MS.panelOpen || !pickBox.hidden || e.repeat || e.metaKey || e.ctrlKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; const k = e.key.toLowerCase(), i = '123456'.indexOf(k); if (k === 'r') emote('rolle'); else if (i >= 0 && k) emote(Object.keys(EMOTES)[i]); });
{ const b = document.createElement('button'); b.id = 'gRoll'; b.textContent = '🤸'; b.setAttribute('aria-label', 'Rolle'); btns.insertBefore(b, q('gKnack')); b.addEventListener('pointerdown', e => { e.preventDefault(); emote('rolle'); }); }

/* ================= 🧭 Mini-Karte im Bild, wie in Fortnite: du siehst immer, wo du bist ================= */
const mini = ui('g-mini', '<canvas width="300" height="300"></canvas><b></b>'); mini.title = 'Große Karte öffnen';
mini.addEventListener('click', e => { e.stopPropagation(); wake(); openPick('map'); });
{ const c = mini.firstChild, g = c.getContext('2d'); let tt = 0;
  const dot = (x, y, r, col) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = col; g.fill(); }, ico = (t, x, y, s = 22) => { g.font = s + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y); };
  const ZC = { play: '#ffd77a', beach: '#ffe9a8', candy: '#ffb8dc', berg: '#b9b0a0', rummel: '#e9e3f2', laden: '#ffe08a', park: '#9fd2ff', tor: '#c9a8ff' };
  movers.push((t, dt) => { if ((tt -= dt) > 0) return; tt = .12; const hub = ENV.id === 'hub', big = ENV.R > 120, mcx = big ? P.x : ENV.cx, mcz = big ? P.z : ENV.cz, R = big ? 85 : ENV.R + 4, k = 140 / R, X = x => 150 + (x - mcx) * k, Y = z => 150 + (z - mcz) * k;
    g.clearRect(0, 0, 300, 300); g.save(); g.beginPath(); g.arc(150, 150, 146, 0, TAU); g.clip(); g.fillStyle = hub ? '#4fc3f0' : '#2b1b52'; g.fillRect(0, 0, 300, 300);
    dot(X(ENV.cx), Y(ENV.cz), ENV.R * k, hub ? '#6fcf6f' : MAPCOL[ENV.id] || '#ddd'); if (big) { for (const f of BIG.finds) dot(X(f.x), Y(f.z), 3.2, '#fff27a'); for (const S of STAT.list[ENV.id] || []) if (Math.abs(S.x - P.x) < 85 && Math.abs(S.z - P.z) < 85) { g.globalAlpha = SAVE.stn[ENV.id].includes(S.i) ? .35 : 1; ico('⭐', X(S.x), Y(S.z), 15); g.globalAlpha = 1; } if (AKT.del) { const dx = AKT.del.T.x - P.x, dz = AKT.del.T.z - P.z, d = Math.hypot(dx, dz) || 1, q = Math.min(1, 112 / (d * k)); ico('📦', 150 + dx * k * q, 150 + dz * k * q, 28); } for (const S of SITES[ENV.id] || []) { const dx = S.x - P.x, dz = S.z - P.z, d = Math.hypot(dx, dz); if (d < 85) ico(S.ic, X(S.x), Y(S.z), 22); else if (d < 190) { g.globalAlpha = .75; ico(S.ic, 150 + dx / d * 128, 150 + dz / d * 128, 17); g.globalAlpha = 1; } } }
    if (hub) { for (const z of ZONES) { dot(X(z.x), Y(z.z), z.r * k * .8, ZC[z.id] || '#fff'); }
      for (const z of ZONES) ico(z.icon, X(z.x), Y(z.z)); ico('🎡', X(MEGA.bx), Y(MEGA.bz), 24); ico('🚡', X(STN.hub.x), Y(STN.hub.z), 20); }
    else { for (const p of portals) if (Math.hypot(p.x - ENV.cx, p.z - ENV.cz) < ENV.R + 3) ico(p.target === 'hub' ? '🏡' : '🌀', X(p.x), Y(p.z), 20); const s = STN[ENV.id]; if (s) ico('🚡', X(s.x), Y(s.z), 20); if (ENV.id === 'sport') { ico('⚽', X(SPORT.fb.x), Y(SPORT.fb.z), 30); ico('🏀', X(SPORT.bb.x), Y(SPORT.bb.z), 26); ico('🎾', X(SPORT.tn.x), Y(SPORT.tn.z), 26); ico('⛳', X(ENV.cx), Y(ENV.cz - 30), 26); } else ico(ENV.i, X(ENV.cx), Y(ENV.cz), 40); }
    if (big) { const hx = ENV.cx + (ENV.s ? ENV.s[0] : 0), hz = ENV.cz + (ENV.s ? ENV.s[1] : 0), d = Math.hypot(hx - P.x, hz - P.z); if (d > 78) { ico('🏠', 150 + (hx - P.x) / d * 122, 150 + (hz - P.z) / d * 122, 26); g.fillStyle = '#fff'; g.font = '800 15px sans-serif'; g.fillText(Math.round(d) + ' m', 150 + (hx - P.x) / d * 96, 150 + (hz - P.z) / d * 96); } }
    const px = X(P.x), py = Y(P.z), h = -cam.az; g.translate(px, py); g.rotate(-cam.az + Math.PI); g.beginPath(); g.moveTo(0, 17); g.lineTo(11, -11); g.lineTo(0, -5); g.lineTo(-11, -11); g.closePath(); g.fillStyle = '#ff2f8f'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.stroke(); g.fill(); g.restore();
    g.beginPath(); g.arc(150, 150, 146, 0, TAU); g.strokeStyle = '#2b1b52'; g.lineWidth = 7; g.stroke();
    const nm = hub ? (ZONES.find(z => Math.hypot(P.x - z.x, P.z - z.z) < z.r) || { name: 'Squishy-Welt' }).name : ENV.n; if (mini.lastChild.textContent !== nm) mini.lastChild.textContent = nm; });
}

/* ================= 📱 Squishy-Handy: Eier, Mutationen, Begleiter, Verschmelzen, Skills, Fabrik ================= */
SAVE.pets = SAVE.pets || []; SAVE.pet = SAVE.pet ?? -1; SAVE.sk = SAVE.sk || {}; SAVE.fab = Object.assign({ l: [0, 0, 0], t: Date.now(), s: 0 }, SAVE.fab); SAVE.hatch = SAVE.hatch || 0;
const MUT = [['', 'Normal', '#ffffff', 1], ['🥇', 'Gold', '#ffd23f', 1.5], ['🌈', 'Regenbogen', '#ff8ad8', 2], ['🌌', 'Galaxie', '#8a6bff', 3], ['💎', 'Diamant', '#9be8ff', 5]], MUTP = [0, 8, 3, 1, .3], PETB = [5, 10, 18, 30];
const EGGS = { wiese: ['🥚', 'Wiesen-Ei', 50, [70, 24, 5, 1], '#c9f5c2'], zauber: ['🔮', 'Zauber-Ei', 180, [40, 38, 18, 4], '#e3ccff'], stern: ['🌟', 'Sternen-Ei', 500, [15, 35, 35, 15], '#ffe9a6'] };
const SK = { luck: ['🍀', 'Glückspilz', 'Mehr seltene Squishys und Mutationen', 80], coin: ['🧲', 'Münz-Magnet', '+8 % Münzen pro Stufe', 100], jump: ['🦘', 'Sprungkraft', '+4 % höher springen pro Stufe', 90], speed: ['👟', 'Flitzer', '+4 % schneller pro Stufe', 90], lager: ['📦', 'Großes Lager', 'Die Fabrik sammelt 30 Minuten länger', 120] };
const FABM = [['🥣', 'Knet-Maschine', 40, 1], ['🧁', 'Form-Presse', 200, 3], ['✨', 'Glitzer-Ofen', 800, 8]];
const skl = k => SAVE.sk[k] || 0, skCost = k => Math.round(SK[k][3] * Math.pow(1.6, skl(k))), luckF = () => 1 + .15 * skl('luck');
const eggOdds = k => { const w = EGGS[k][3].map((v, i) => i >= 2 ? v * luckF() : v), s = w.reduce((a, b) => a + b, 0); return w.map(v => v / s * 100); };
const mutOdds = () => { const w = MUTP.map(v => Math.min(40, v * luckF())); w[0] = 100 - w.slice(1).reduce((a, b) => a + b, 0); return w; };
const roll = w => { let r = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) if ((r -= w[i]) < 0) return i; return 0; };
const petBonus = () => { const p = SAVE.pets[SAVE.pet]; return p ? PETB[rarOf(p[0])] * MUT[p[1]][3] : 0; }, coinBonus = () => (petBonus() + 8 * skl('coin')) / 100;
const pct = v => (v >= 10 ? Math.round(v) : v >= 1 ? v.toFixed(1) : v.toFixed(2)).toString().replace('.', ',');
const petPic = (p, cls = '') => `<span class="g-pet m${p[1]} ${cls}">${MS.squishySVG(PRODUCTS.find(o => o.id === p[0]) || PRODUCTS[0])}${MUT[p[1]][0] ? `<u>${MUT[p[1]][0]}</u>` : ''}</span>`;
{ const e0 = earn; let carry = 0; earn = function (n, quiet) { if (n > 0) { carry += n * coinBonus(); const ex = Math.floor(carry); carry -= ex; n += ex; } return e0(n, quiet); };
  const j0 = jumpMul; jumpMul = () => j0() * (1 + .04 * skl('jump')); const a0 = applyPrizes; applyPrizes = () => { a0(); P.turbo *= 1 + .04 * skl('speed'); }; applyPrizes(); }
/* ---- Ei ausbrüten ---- */
const hatchEl = ui('g-hatch', ''); hatchEl.hidden = true; let hatchBusy = false;
function hatch(k) { const E = EGGS[k]; if (hatchBusy) return true; if (SAVE.pets.length >= 60) { toast('Dein Squishy-Rucksack ist voll (60). Verschmelze erst ein paar!'); return true; }
  if (SAVE.coins < E[2]) { toast(`Dir fehlen noch ${E[2] - SAVE.coins} Münzen für das ${E[1]}.`); Snd.tone(200, 120, .2, 'sine', .1); return true; }
  SAVE.coins -= E[2]; SAVE.hatch++; const r = roll(eggOdds(k)), pool = PRODUCTS.filter(p => rarOf(p.id) === r), p = pick(pool.length ? pool : PRODUCTS), m = roll(mutOdds()), pet = [p.id, m], isNew = !SAVE.col[p.id];
  SAVE.pets.push(pet); if (SAVE.pet < 0) SAVE.pet = SAVE.pets.length - 1; collect(p.id, true); saveT = .1; paintGame(); closePick(); hatchBusy = true;
  const R = RAR[r], big = r >= 2 || m > 0;
  hatchEl.innerHTML = `<div class="g-hrays" style="--c:${m ? MUT[m][2] : R[1]}"></div><div class="g-hegg" style="--c:${E[4]}">${E[0]}</div><div class="g-hcard" style="--c:${R[1]}">${petPic(pet)}<em style="background:${R[1]}">${R[0]}</em>${m ? `<em class="mu" style="background:${MUT[m][2]}">${MUT[m][0]} ${MUT[m][1]}-Mutation!</em>` : ''}<b>${p.name}</b><span>${isNew ? '🆕 Neu im Sammelbuch · ' : ''}+${pct(PETB[r] * MUT[m][3])} % Münzen als Begleiter</span><button>Juhu!</button></div>`;
  hatchEl.hidden = false; hatchEl.className = 'g-hatch s1'; for (let i = 0; i < 7; i++) setTimeout(() => Snd.tone(300 + i * 70, 260 + i * 70, .07, 'square', .06), i * 230);
  setTimeout(() => { hatchEl.className = 'g-hatch s2'; Snd.tone(900, 200, .25, 'sawtooth', .08); shake = .5; }, 1750);
  setTimeout(() => { hatchEl.className = 'g-hatch s3' + (big ? ' big' : ''); Snd.yay(); if (big) { puff(P.x, P.y + 1, P.z, 90, COLORS, 7, 9); setTimeout(() => Snd.yay(), 350); } hatchBusy = false; petSync(); quest && quest('hatch'); }, 2200); return true; }
hatchEl.onclick = e => { if (hatchBusy) return; if (e.target.closest('button') || e.target === hatchEl) { hatchEl.hidden = true; const k = hatchEl.dataset.back || 'egg'; hatchEl.dataset.back = ''; openPick(k); } };
/* ---- Begleiter in 3D ---- */
const PET = { m: null, key: '', x: 0, y: 0, z: 0 };
function petSync() { const p = SAVE.pets[SAVE.pet], key = p ? p.join(':') : ''; if (key === PET.key) return; PET.key = key; if (PET.m) { scene.remove(PET.m.root); PET.m = null; } if (!p) return;
  const prod = PRODUCTS.find(o => o.id === p[0]); if (!prod) return; const s = makeSquishy(prod); s.root.userData.kind = 'deco'; s.root.scale.setScalar(.42); PET.mats = [];
  s.root.traverse(o => { if (o.isMesh && o.material && o.material.isMeshStandardMaterial && p[1]) { const mt = o.material = o.material.clone(), c = new THREE.Color(MUT[p[1]][2]); if (p[1] === 1) { mt.color.lerp(c, .75); mt.metalness = .85; mt.roughness = .25; } else if (p[1] === 3) { mt.color.lerp(new THREE.Color('#2a1a6b'), .7); mt.emissive = c; mt.emissiveIntensity = .55; } else if (p[1] === 4) { mt.color.lerp(c, .8); mt.metalness = .9; mt.roughness = .08; mt.emissive = c; mt.emissiveIntensity = .25; } else PET.mats.push(mt); } });
  PET.m = s; PET.x = P.x; PET.y = P.y; PET.z = P.z; scene.add(s.root); }
movers.push((t, dt) => { const s = PET.m; if (!s) return; const a = P.root.rotation.y, tx = P.x - Math.sin(a) * 1.3 + Math.cos(a) * 1.1, tz = P.z - Math.cos(a) * 1.3 - Math.sin(a) * 1.1, k = 1 - Math.exp(-5 * dt);
  if (Math.hypot(tx - PET.x, tz - PET.z) > 25) { PET.x = tx; PET.z = tz; PET.y = P.y; } const mv = Math.hypot(tx - PET.x, tz - PET.z); PET.x += (tx - PET.x) * k; PET.z += (tz - PET.z) * k; PET.y += (P.y - PET.y) * k;
  s.root.visible = P.root.visible && !RIDE.on; s.root.position.set(PET.x, PET.y + Math.abs(Math.sin(t * (mv > .15 ? 9 : 3))) * (mv > .15 ? .35 : .1), PET.z); if (mv > .05) s.root.rotation.y = Math.atan2(tx - PET.x, tz - PET.z);
  for (const m of PET.mats) m.color.setHSL((t * .25) % 1, .85, .62); if (SAVE.pets[SAVE.pet] && SAVE.pets[SAVE.pet][1] >= 3 && Math.random() < dt * 4) puff(PET.x, PET.y + .5, PET.z, 1, [MUT[SAVE.pets[SAVE.pet][1]][2], '#ffffff'], 1, 1.5); });
petSync();
/* ---- Fabrik ---- */
const fabRate = () => FABM.reduce((s, m, i) => s + m[3] * SAVE.fab.l[i], 0), fabCap = () => Math.round(fabRate() * (30 + 30 * skl('lager'))), fabCost = i => Math.round(FABM[i][2] * Math.pow(1.35, SAVE.fab.l[i]));
function fabTick() { const now = Date.now(), min = Math.max(0, now - SAVE.fab.t) / 60000; SAVE.fab.t = now; SAVE.fab.s = Math.min(fabCap(), SAVE.fab.s + min * fabRate()); }
let fabT = 0; movers.push((t, dt) => { if ((fabT -= dt) > 0) return; fabT = 5; fabTick(); const n = Math.floor(SAVE.fab.s), full = fabCap() > 0 && n >= fabCap(); phoneBtn.classList.toggle('dot', full || canFuse()); });
/* ---- Fenster ---- */
const groups = () => { const g = {}; SAVE.pets.forEach((p, i) => (g[p.join(':')] = g[p.join(':')] || []).push(i)); return g; }, canFuse = () => Object.entries(groups()).some(([k, v]) => v.length >= 3 && +k.split(':')[1] < 4);
const APPS = [['📖', 'Sammelbuch', 't:sammlung', '#ffd9ec'], ['🥚', 'Eier', 'o:egg', '#fff1b8'], ['🐾', 'Squishys', 'o:pets', '#d5f5ff'], ['🌳', 'Skills', 'o:skill', '#d9f7d0'], ['🏭', 'Fabrik', 'o:fab', '#ffe0c2'], ['👗', 'Outfit', 'o:fashion', '#f0d9ff'], ['🗺️', 'Karte', 'o:map', '#c9f0e2'], ['😎', 'Emotes', 'o:emote', '#ffe9a6'], ['🌍', 'Welten', 'o:world', '#cfe4ff'], ['🎮', 'Modus', 'o:mode', '#ffd0d0'], ['🏅', 'Preise', 'o:prize', '#fff1b8'], ['👤', 'Profil', 't:profil', '#e4e4f4']];
function phoneHTML() { fabTick(); const d = new Date(), badge = { 'o:fab': Math.floor(SAVE.fab.s) || '', 'o:pets': canFuse() ? '!' : '' };
  return `<div class="g-phone"><div class="g-pbar"><span>${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}</span><span>🪙 ${SAVE.coins}</span></div><h3>Squishy-Handy</h3><div class="g-apps">` + APPS.map((a, i) => `<button ${a[2][0] === 't' ? 'data-t' : 'data-o2'}="${a[2].slice(2)}" style="--c:${a[3]};--d:${i * 35}ms"><i>${a[0]}</i><b>${a[1]}</b>${badge[a[2]] ? `<u>${badge[a[2]]}</u>` : ''}</button>`).join('') + '</div><button class="g-sos" data-q="free">🆘 Ich stecke fest</button></div>'; }
const back = '<button class="g-back" data-o2="phone">‹ Handy</button>';
function eggHTML() { const mo = mutOdds(); return back + `<h3>🥚 Eier ausbrüten</h3><p class="g-sub">Aus jedem Ei schlüpft ein Squishy. Die Zahlen sind die echten Chancen. Du hast ${SAVE.coins} 🪙.</p><div class="g-eggs">` + Object.entries(EGGS).map(([k, E]) => { const o = eggOdds(k); return `<div style="--c:${E[4]}"><i>${E[0]}</i><b>${E[1]}</b><ul>${RAR.map((r, i) => `<li><s style="background:${r[1]}"></s>${r[0]}<em>${pct(o[i])} %</em></li>`).join('')}</ul><button data-q="egg:${k}" class="${SAVE.coins >= E[2] ? '' : 'no'}">Ausbrüten · ${E[2]} 🪙</button></div>`; }).join('') + `</div><p class="g-small">Mutationen bei jedem Ei: ${MUT.slice(1).map((m, i) => `${m[0]} ${m[1]} ${pct(mo[i + 1])} %`).join(' · ')}</p>`; }
function petsHTML() { const g = groups(), act = SAVE.pets[SAVE.pet];
  let h = back + `<h3>🐾 Deine Squishys</h3><p class="g-sub">${SAVE.pets.length ? `Ein Squishy läuft als Begleiter mit und bringt mehr Münzen. Gerade: ${act ? '+' + pct(petBonus()) + ' %' : 'keiner'}. Drei gleiche kannst du verschmelzen.` : 'Du hast noch keine. Brüte ein Ei aus!'}</p><div class="g-pets">`;
  for (const [k, idx] of Object.entries(g).sort((a, b) => (+b[0].split(':')[1] - +a[0].split(':')[1]) || rarOf(b[0].split(':')[0]) - rarOf(a[0].split(':')[0]))) { const p = SAVE.pets[idx[0]], pr = PRODUCTS.find(o => o.id === p[0]), on = idx.includes(SAVE.pet), r = RAR[rarOf(p[0])];
    h += `<div class="${on ? 'on' : ''}" style="--c:${r[1]}">${petPic(p)}${idx.length > 1 ? `<u>×${idx.length}</u>` : ''}<b>${pr ? pr.name : p[0]}</b><span>${r[0]}${p[1] ? ' · ' + MUT[p[1]][1] : ''} · +${pct(PETB[rarOf(p[0])] * MUT[p[1]][3])} %</span><button data-q="pet:${idx[0]}">${on ? '✓ Begleiter' : 'Mitnehmen'}</button>${idx.length >= 3 && p[1] < 4 ? `<button class="fu" data-q="fuse:${k}">3 → ${MUT[p[1] + 1][0]} ${MUT[p[1] + 1][1]}</button>` : ''}</div>`; }
  return h + `</div>${SAVE.pets.length ? '' : '<div class="g-two"><button data-o2="egg">🥚 Zu den Eiern</button></div>'}`; }
function skillHTML() { return back + `<h3>🌳 Skill-Baum</h3><p class="g-sub">Skills bleiben für immer. Du hast ${SAVE.coins} 🪙.</p><div class="g-skills">` + Object.entries(SK).map(([k, s]) => { const l = skl(k); return `<div><i>${s[0]}</i><b>${s[1]}</b><span>${s[2]}</span><p>${[0, 1, 2, 3, 4].map(i => `<s class="${i < l ? 'on' : ''}"></s>`).join('')}</p>${l >= 5 ? '<em>Voll ausgebaut</em>' : `<button data-q="sk:${k}" class="${SAVE.coins >= skCost(k) ? '' : 'no'}">Stufe ${l + 1} · ${skCost(k)} 🪙</button>`}</div>`; }).join('') + '</div>'; }
function fabHTML() { fabTick(); const cap = fabCap(), n = Math.floor(SAVE.fab.s), pc = cap ? Math.round(n / cap * 100) : 0;
  return back + `<h3>🏭 Squishy-Fabrik</h3><p class="g-sub">Deine Maschinen machen Münzen, auch wenn du gerade nicht spielst. Das Lager reicht für ${30 + 30 * skl('lager')} Minuten.</p><div class="g-fabtop"><div class="g-xp"><i style="width:${pc}%"></i></div><b>${n} / ${cap} 🪙 im Lager · ${fabRate()} 🪙 pro Minute</b><button data-q="fab:get" class="${n ? '' : 'no'}">Abholen</button>${ENV.id === 'fabrik' ? '' : '<button data-a="fabrik">🏭 In die Fabrik gehen</button>'}</div><div class="g-skills">` + FABM.map((m, i) => { const l = SAVE.fab.l[i]; return `<div><i class="${l ? 'fabon' : ''}">${m[0]}</i><b>${m[1]}</b><span>${l ? `Stufe ${l} · ${m[3] * l} 🪙 pro Minute` : `Macht ${m[3]} 🪙 pro Minute`}</span>${l >= 10 ? '<em>Voll ausgebaut</em>' : `<button data-q="fab:${i}" class="${SAVE.coins >= fabCost(i) ? '' : 'no'}">${l ? 'Ausbauen' : 'Kaufen'} · ${fabCost(i)} 🪙</button>`}</div>`; }).join('') + '</div>'; }
function reopen(kind) { const sc = pickBox.firstChild ? pickBox.firstChild.scrollTop : 0; openPick(kind); if (pickBox.firstChild) pickBox.firstChild.scrollTop = sc; paintGame(); saveT = .1; }
function qAct(id) { const [a, k] = id.split(':'), poor = c => { toast(`Dir fehlen noch ${c - SAVE.coins} Münzen.`); Snd.tone(200, 120, .2, 'sine', .1); return true; };
  if (a === 'free') return freeMe();
  if (a === 'egg') return hatch(k);
  if (a === 'pet') { SAVE.pet = SAVE.pet === +k || groups()[SAVE.pets[+k].join(':')].includes(SAVE.pet) ? -1 : +k; petSync(); Snd.pop(); reopen('pets'); return true; }
  if (a === 'fuse') { const [pid, m] = [k, +id.split(':')[2]], idx = (groups()[pid + ':' + m] || []).slice(0, 3); if (idx.length < 3 || m >= 4) return true; const act = SAVE.pets[SAVE.pet]; SAVE.pets = SAVE.pets.filter((p, i) => !idx.includes(i)); SAVE.pets.push([pid, m + 1]); SAVE.pet = act && SAVE.pets.includes(act) ? SAVE.pets.indexOf(act) : SAVE.pets.length - 1; PET.key = '?'; petSync(); Snd.yay(); shake = .4; puff(P.x, P.y + 1, P.z, 80, [MUT[m + 1][2], '#ffffff'], 7, 8); showBanner(`${MUT[m + 1][0]} Verschmolzen zu ${MUT[m + 1][1]}!`); reopen('pets'); return true; }
  if (a === 'sk') { const c = skCost(k); if (skl(k) >= 5) return true; if (SAVE.coins < c) return poor(c); SAVE.coins -= c; SAVE.sk[k] = skl(k) + 1; applyPrizes(); Snd.yay(); showBanner(`${SK[k][0]} ${SK[k][1]} ist jetzt Stufe ${skl(k)}!`); reopen('skill'); return true; }
  if (a === 'fab') { fabDo(k); reopen('fab'); return true; }
  return false; }
rowBox.insertAdjacentHTML('afterbegin', '<button data-o="phone" class="g-phbtn">📱 Handy</button>'); const phoneBtn = rowBox.firstChild;
addEventListener('keydown', e => { if (e.key === 'h' && active && !e.target.closest('input') && pickBox.hidden) openPick('phone'); });
Object.assign(MS.game, { hatch, qAct, petSync, PET, fabAct: (x, z) => fabAct(x, z), extraAct: (x, z) => extraAct(x, z), FAB3: () => FAB3 });

/* ================= 🏭 Squishy-Fabrik zum Reingehen ================= */
AREAS.fabrik = { id: 'fabrik', n: 'Squishy-Fabrik', i: '🏭', d: 'Deine Maschinen machen Münzen', c: [-3000, 0], cx: -3000, cz: 0, R: 16, g: 1, sp: 1, s: [0, 5.5], mp: [68.5, 90], indoor: true, th: { sky: ['#cfd8e6', '#dde4ee', '#eef1f6', '#ffffff', '#e4e9f1', '#cdd5e2'], fog: ['#eef1f6', 60, 200], hemi: ['#ffffff', '#b9c2d4', .7], sun: ['#fff1d6', 1.6] } };
MAPCOL.fabrik = '#cfd8e6';
function fabDo(k) { fabTick(); if (k === 'get') { const n = Math.floor(SAVE.fab.s); if (!n) return; SAVE.fab.s -= n; earn(n); Snd.yay(); }
  else { const i = +k, c = fabCost(i); if (SAVE.fab.l[i] >= 10) return; if (SAVE.coins < c) { toast(`Dir fehlen noch ${c - SAVE.coins} Münzen.`); Snd.tone(200, 120, .2, 'sine', .1); return; } SAVE.coins -= c; SAVE.fab.l[i]++; Snd.yay(); shake = .3; showBanner(`${FABM[i][0]} ${FABM[i][1]} ist jetzt Stufe ${SAVE.fab.l[i]}!`); }
  paintGame(); saveT = .1; }
const FAB3 = { mach: [], items: [], spawnT: 0, tank: null };
{ const A = AREAS.fabrik; OX = A.cx; OZ = A.cz; const W = 26, D = 18, H = 7.5;
  const fc = cv(128, 128), fg = fc.getContext('2d'); fg.fillStyle = '#c9ced8'; fg.fillRect(0, 0, 128, 128); fg.fillStyle = '#bcc2ce'; fg.fillRect(0, 0, 64, 64); fg.fillRect(64, 64, 64, 64); fg.strokeStyle = '#aab1bf'; fg.lineWidth = 3; fg.strokeRect(0, 0, 128, 128);
  const fl = add(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: tex(fc, 7, 5), roughness: .6, metalness: .1 }), OX, .01, OZ, scene, false); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true;
  const wc = cv(128, 128), wg = wc.getContext('2d'); wg.fillStyle = '#fff3d9'; wg.fillRect(0, 0, 128, 128); wg.strokeStyle = '#ecd9b4'; wg.lineWidth = 4; for (let y = 0; y < 128; y += 32) { wg.beginPath(); wg.moveTo(0, y); wg.lineTo(128, y); wg.stroke(); for (let x = (y / 32) % 2 * 32; x < 128; x += 64) { wg.beginPath(); wg.moveTo(x, y); wg.lineTo(x, y + 32); wg.stroke(); } }
  const wallM = new THREE.MeshStandardMaterial({ map: tex(wc, 8, 3), roughness: .95 }), steel = soft('#aeb4c2', { metalness: .75, roughness: .3 }), dark = soft('#4a4f5e', { metalness: .5, roughness: .5 }), warn = soft('#ffffff', { map: (() => { const c = cv(64, 64), g = c.getContext('2d'); g.fillStyle = '#ffd23f'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#1d1a26'; g.beginPath(); g.moveTo(0, 64); g.lineTo(32, 64); g.lineTo(64, 32); g.lineTo(64, 0); g.closePath(); g.fill(); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 32); g.lineTo(32, 0); g.closePath(); g.fill(); return tex(c, 20, 1); })() });
  const wallP = (x, z, w, ry) => { const o = add(new THREE.PlaneGeometry(w, H), wallM, OX + x, H / 2, OZ + z, scene, false); o.rotation.y = ry; o.receiveShadow = true; const t = add(new THREE.PlaneGeometry(w, .5), warn, OX + x + Math.sin(ry) * .02, .25, OZ + z + Math.cos(ry) * .02, scene, false); t.rotation.y = ry; };
  wallP(0, -D / 2, W, 0); wallP(-W / 2, 0, D, Math.PI / 2); wallP(W / 2, 0, D, -Math.PI / 2);
  for (const [x, z, w, d] of [[0, -D / 2 - .3, W + 1, .6], [-W / 2 - .3, 0, .6, D], [W / 2 + .3, 0, .6, D], [0, D / 2 + .2, W + 1, .4]]) plat({ type: 'box', x: OX + x, z: OZ + z, w, d, top: 9, bottom: 0 });
  for (const x of [-8, 0, 8]) { add(new THREE.BoxGeometry(.35, .35, D), dark, OX + x, H - .2, OZ, scene, false); add(new THREE.CylinderGeometry(.04, .04, 1.2, 6), dark, OX + x, H - .9, OZ - 1, scene, false); add(new THREE.ConeGeometry(.7, .5, 16, 1, true), soft('#ff5fa8', { side: THREE.DoubleSide }), OX + x, H - 1.6, OZ - 1, scene, false); add(new THREE.SphereGeometry(.25, 12, 8), new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#fff3c4', emissiveIntensity: 2 }), OX + x, H - 1.8, OZ - 1, scene, false); const L = new THREE.PointLight('#fff1d6', 16, 22, 1.6); L.position.set(OX + x, H - 2, OZ - 1); scene.add(L); }
  for (const x of [-9, 9]) { const w = add(new THREE.PlaneGeometry(4, 2.2), new THREE.MeshStandardMaterial({ color: '#bfe6ff', emissive: '#9fd8ff', emissiveIntensity: .7 }), OX + x * .45, 5, OZ - D / 2 + .03, scene, false); add(new THREE.BoxGeometry(4.2, .12, .1), steel, OX + x * .45, 5, OZ - D / 2 + .06, scene, false); add(new THREE.BoxGeometry(.12, 2.3, .1), steel, OX + x * .45, 5, OZ - D / 2 + .06, scene, false); }
  sign3('🏭 Squishy-Fabrik', OX, 6.6, OZ - D / 2 + .3, 5.4, '#ffd23f'); portal(OX - 10.5, OZ + 5.5, '#ffd23f', '🚪 Ausgang', 'hub', OX, OZ + 5.5);
  const dyn = (x, y, z, s) => { const c = cv(512, 128), g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false })); sp.scale.set(s, s / 4, 1); sp.position.set(x, y, z); scene.add(sp); let last = '';
    return txt => { if (txt === last) return; last = txt; g.clearRect(0, 0, 512, 128); g.fillStyle = '#fff'; g.strokeStyle = '#1d1a26'; g.lineWidth = 8; g.beginPath(); g.roundRect(6, 6, 500, 116, 40); g.fill(); g.stroke(); g.fillStyle = '#1d1a26'; g.font = '800 50px Fredoka, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 256, 66, 468); t.needsUpdate = true; }; };
  const MZ = -5.4, BZ = -1.6, cols = ['#ff7fbf', '#5fb8ff', '#ffb347'];
  [-8, 0, 8].forEach((mx, i) => { const g = new THREE.Group(); g.position.set(OX + mx, 0, OZ + MZ); scene.add(g); const col = glossy(cols[i]), M = { i, g, x: OX + mx, z: OZ + MZ, sign: dyn(OX + mx, 5.1, OZ + MZ, 4.2), parts: {} };
    add(new THREE.BoxGeometry(3.6, .5, 2.8), dark, 0, .25, 0, g); add(new THREE.BoxGeometry(.9, .7, 2.6), steel, 0, .85, 2.2, g); /* Rutsche zum Band */
    if (i === 0) { add(new THREE.CylinderGeometry(1.5, 1.1, 1.5, 24, 1, true), soft(cols[0], { side: THREE.DoubleSide, metalness: .3, roughness: .3 }), 0, 1.25, 0, g); add(new THREE.CylinderGeometry(1.1, 1.1, .1, 24), col, 0, .55, 0, g); M.parts.dough = add(new THREE.SphereGeometry(1, 20, 14), glossy('#ffd9ec'), 0, 1.15, 0, g); M.parts.dough.scale.y = .55;
      add(new THREE.BoxGeometry(.3, 3.4, .3), steel, -1.7, 1.7, -.9, g); add(new THREE.BoxGeometry(2, .3, .3), steel, -.8, 3.3, -.9, g); add(new THREE.BoxGeometry(.3, .3, 1.1), steel, 0, 3.3, -.45, g); const arm = M.parts.arm = new THREE.Group(); arm.position.set(0, 3.2, 0); g.add(arm); add(new THREE.CylinderGeometry(.09, .09, 2, 8), steel, 0, -1, 0, arm); add(new THREE.BoxGeometry(1.5, .14, .3), steel, 0, -1.9, 0, arm); add(new THREE.BoxGeometry(.3, .14, 1.5), steel, 0, -1.6, 0, arm); }
    if (i === 1) { for (const sx of [-1.3, 1.3]) add(new THREE.CylinderGeometry(.16, .16, 3.8, 10), steel, sx, 2.2, 0, g); add(new THREE.BoxGeometry(3.3, .5, 1.6), col, 0, 4.2, 0, g); add(new THREE.BoxGeometry(2.2, .3, 1.6), col, 0, .65, 0, g); const pr = M.parts.press = new THREE.Group(); g.add(pr); add(new THREE.CylinderGeometry(.22, .22, 1.8, 10), steel, 0, .9, 0, pr); add(new THREE.BoxGeometry(2, .4, 1.4), dark, 0, 0, 0, pr); M.parts.blob = add(new THREE.SphereGeometry(.55, 16, 12), glossy('#b8f0c8'), 0, 1.25, 0, g); }
    if (i === 2) { add(new THREE.BoxGeometry(3.2, 2.8, 2.4), col, 0, 1.9, 0, g); add(new THREE.CylinderGeometry(1.6, 1.6, 2.4, 20, 1, false, 0, Math.PI), col, 0, 3.3, 0, g).rotation.set(Math.PI / 2, 0, Math.PI / 2); M.parts.glow = add(new THREE.PlaneGeometry(1.8, 1.3), new THREE.MeshStandardMaterial({ color: '#ffb347', emissive: '#ff7a1a', emissiveIntensity: 2 }), 0, 1.9, 1.22, g, false); add(new THREE.TorusGeometry(1.05, .09, 8, 4), steel, 0, 1.9, 1.24, g, false).rotation.z = Math.PI / 4; add(new THREE.CylinderGeometry(.3, .35, 2.6, 12), dark, 1, 4.6, -.6, g); M.parts.star = add(new THREE.OctahedronGeometry(.4), new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffe66b', emissiveIntensity: 1.6 }), 0, 5.1, 0, g, false); }
    const crate = M.crate = new THREE.Group(); crate.position.copy(g.position); scene.add(crate); const cm = soft('#c99a5b', { roughness: .9 }); add(new THREE.BoxGeometry(3.4, 3.2, 2.6), cm, 0, 1.6, 0, crate); for (const y of [.3, 1.6, 2.9]) add(new THREE.BoxGeometry(3.5, .22, 2.7), soft('#a87a40'), 0, y, 0, crate, false); const lk = cv(128, 128), lg = lk.getContext('2d'); lg.font = '90px system-ui'; lg.textAlign = 'center'; lg.textBaseline = 'middle'; lg.fillText('🔒', 64, 70); add(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: tex(lk), transparent: true }), 0, 1.7, 1.32, crate, false);
    const w = makeSquishy(PRODUCTS[(i * 4 + 1) % PRODUCTS.length]); w.root.userData.kind = 'deco'; w.root.scale.setScalar(.8); w.root.position.set(OX + mx + 2.6, 0, OZ + MZ + 1.6); w.root.rotation.y = -.5; add(new THREE.SphereGeometry(.62, 16, 8, 0, TAU, 0, Math.PI / 2), glossy('#ffd23f'), 0, 1.05, 0, w.root); scene.add(w.root); M.worker = w;
    solids.push({ x: M.x, z: M.z, r: 2.1 }); FAB3.mach.push(M); });
  /* Förderband */
  const bc = cv(64, 32), bg = bc.getContext('2d'); bg.fillStyle = '#3a3f4d'; bg.fillRect(0, 0, 64, 32); bg.fillStyle = '#565c6e'; bg.fillRect(0, 0, 10, 32); const bt = tex(bc, 22, 1); FAB3.belt = bt;
  add(new THREE.BoxGeometry(20.5, .16, 1.3), soft('#ffffff', { map: bt, roughness: .8 }), OX + .25, .92, OZ + BZ, scene); for (const s of [-1, 1]) add(new THREE.BoxGeometry(20.5, .22, .12), steel, OX + .25, 1, OZ + BZ + s * .7, scene, false); for (let x = -9.5; x <= 10; x += 2.8) for (const s of [-1, 1]) add(new THREE.CylinderGeometry(.09, .09, .9, 8), steel, OX + x, .45, OZ + BZ + s * .55, scene, false);
  plat({ type: 'box', x: OX + .25, z: OZ + BZ, w: 20.5, d: 1.3, top: 1, bottom: 0 });
  /* Lager-Tank */
  const T = FAB3.tank = { x: OX + 11.3, z: OZ + BZ, sign: dyn(OX + 11.3, 4.6, OZ + BZ, 3.8) }; add(new THREE.CylinderGeometry(1.5, 1.5, .4, 24), dark, T.x, .2, T.z, scene); add(new THREE.CylinderGeometry(1.4, 1.4, 3, 24, 1, true), new THREE.MeshPhysicalMaterial({ color: '#dff4ff', transparent: true, opacity: .28, roughness: .05, side: THREE.DoubleSide, depthWrite: false }), T.x, 1.9, T.z, scene, false); add(new THREE.TorusGeometry(1.42, .09, 8, 28), steel, T.x, 3.4, T.z, scene, false).rotation.x = Math.PI / 2;
  T.fill = add(new THREE.CylinderGeometry(1.3, 1.3, 1, 24), new THREE.MeshStandardMaterial({ color: '#ffd23f', metalness: .9, roughness: .25, emissive: '#b8860b', emissiveIntensity: .25 }), T.x, .4, T.z, scene, false); solids.push({ x: T.x, z: T.z, r: 1.6 });
  for (let i = 0; i < 22; i++) { const m = add(new THREE.SphereGeometry(.26, 12, 8), glossy(pick(COLORS)), 0, -9, 0, scene); m.scale.y = .85; FAB3.items.push({ m, on: false }); }
  movers.push((t, dt) => { if (ENV.id !== 'fabrik') return; const l = SAVE.fab.l, rate = fabRate(), cap = fabCap(), n = Math.floor(SAVE.fab.s), full = cap > 0 && n >= cap;
    for (const M of FAB3.mach) { const on = l[M.i] > 0, run = on && !full, p = M.parts, sp = 1 + l[M.i] * .15; M.g.visible = on; M.crate.visible = !on; M.worker.root.visible = on; M.sign(on ? `${FABM[M.i][1]} · Stufe ${l[M.i]}` : `🔒 ${FABM[M.i][1]} · ${fabCost(M.i)} 🪙`);
      if (!on) continue; M.worker.root.position.y = Math.abs(Math.sin(t * 5 + M.i)) * (run ? .18 : .03);
      if (run) { if (p.arm) { p.arm.rotation.y += dt * 3 * sp; p.dough.scale.set(1 + Math.sin(t * 6) * .06, .55 + Math.cos(t * 6) * .05, 1 + Math.cos(t * 6) * .06); } if (p.press) { const u = Math.abs(Math.sin(t * 2.2 * sp)); p.press.position.y = 1.75 + u * 1.5; p.blob.scale.set(1 + (1 - u) * .5, .35 + u * .65, 1 + (1 - u) * .5); p.blob.position.y = .8 + .55 * (.35 + u * .65); } if (p.star) { p.star.rotation.y += dt * 4; p.star.position.y = 5.1 + Math.sin(t * 3) * .2; p.glow.material.emissiveIntensity = 1.6 + Math.sin(t * 9) * .7; if (Math.random() < dt * 6) puff(M.x + 1, 6, M.z - .6, 1, ['#fff27a', '#ffffff'], 1, 2); } } }
    FAB3.belt.offset.x -= (full || !rate ? 0 : dt * 2.6);
    if (rate && !full && (FAB3.spawnT -= dt) <= 0) { FAB3.spawnT = clamp(7 / Math.sqrt(rate), .45, 6); const own = FAB3.mach.filter(M => l[M.i] > 0), M = pick(own), it = FAB3.items.find(o => !o.on); if (it && M) { it.on = true; it.ph = 0; it.x = M.x; it.z = M.z + 1.4; it.u = 0; it.m.material = glossy(pick(COLORS)); } }
    for (const it of FAB3.items) { if (!it.on) continue; if (it.ph === 0) { it.z += dt * 2.6; it.m.position.set(it.x, 1.45 - (it.z - (OZ + MZ + 1.4)) * .1, it.z); if (it.z >= OZ + BZ) { it.ph = 1; it.z = OZ + BZ; } }
      else if (it.ph === 1) { if (!full) it.x += dt * 2.6; it.m.position.set(it.x, 1.24 + Math.abs(Math.sin(t * 8 + it.x)) * .04, it.z); if (it.x >= OX + 10.2) { it.ph = 2; it.u = 0; } }
      else { it.u += dt * 1.6; const u = it.u; it.m.position.set(it.x + (T.x - it.x) * u, 1.24 + 3.2 * u * (1 - u) * 1.6 + u * .6, it.z); if (u >= 1) { it.on = false; it.m.position.y = -9; Snd.tone(900, 1300, .05, 'sine', .04); puff(T.x, 2.2, T.z, 3, ['#ffd23f'], 1.5, 2); } } }
    const f = cap ? clamp(n / cap, .02, 1) : .02; T.fill.scale.y = f * 2.9; T.fill.position.y = .4 + f * 1.45; T.sign(cap ? `🪙 ${n} / ${cap}` : 'Lager ist leer'); });
}
function fabAct(px, pz) { const T = FAB3.tank, n = Math.floor(SAVE.fab.s); if (Math.hypot(px - T.x, pz - T.z) < 3.4 && n > 0) return { k: 'fget', t: `🪙 ${n} Münzen abholen`, fn: () => { fabDo('get'); puff(T.x, 2.5, T.z, 50, ['#ffd23f', '#fff27a'], 6, 7); } };
  for (const M of FAB3.mach) if (Math.abs(px - M.x) < 3 && pz < M.z + 8) { const l = SAVE.fab.l[M.i]; if (l >= 10) return null; return { k: 'fb' + M.i + l, t: `${FABM[M.i][0]} ${l ? 'Ausbauen' : 'Kaufen'} · ${fabCost(M.i)} 🪙`, fn: () => { const b = SAVE.fab.l[M.i]; fabDo(M.i); if (SAVE.fab.l[M.i] > b) puff(M.x, 2.5, M.z, 60, COLORS, 6, 7); } }; }
  return null; }

/* ================= 🛸 Echte Raumschiffe: einsteigen, frei fliegen, Blasen-Squishys treffen ================= */
const SHIP = { list: [], cur: null, bolts: [], tg: [], hits: 0, cd: 0, side: 1 };
{ const A = AREAS.space; OX = A.cx; OZ = A.cz;
  const glass = new THREE.MeshPhysicalMaterial({ color: '#bfeaff', transparent: true, opacity: .32, roughness: .05, clearcoat: 1, depthWrite: false }), dark = soft('#3a3f52', { metalness: .7, roughness: .35 }), glow = new THREE.MeshBasicMaterial({ color: '#7dffea', fog: false });
  const build = col => { const g = new THREE.Group(), body = glossy('#ffffff', { metalness: .05, roughness: .25, emissive: '#ffffff', emissiveIntensity: .32 }), c = glossy(col, { metalness: .25 }), c2 = glossy(col, { metalness: .25, side: THREE.DoubleSide }), body2 = glossy('#ffffff', { metalness: .05, roughness: .25, emissive: '#ffffff', emissiveIntensity: .32, side: THREE.DoubleSide }), navy = new THREE.MeshPhysicalMaterial({ color: '#1d2a5c', transparent: true, opacity: .62, roughness: .05, clearcoat: 1, depthWrite: false }); g.rotation.order = 'YXZ';
    const fu = new THREE.CylinderGeometry(.5, .85, 4.4, 24); fu.rotateX(-Math.PI / 2); add(fu, body, 0, 0, .3, g).scale.set(1, .78, 1);
    const n1 = new THREE.ConeGeometry(.5, 1.5, 24); n1.rotateX(-Math.PI / 2); add(n1, body, 0, 0, -2.65, g).scale.set(1, .78, 1); const n2 = new THREE.ConeGeometry(.27, .8, 20); n2.rotateX(-Math.PI / 2); add(n2, c, 0, 0, -3.02, g).scale.set(1, .78, 1);
    add(new THREE.SphereGeometry(.84, 20, 14), body, 0, 0, 2.5, g).scale.set(1, .78, .5);
    const can = new THREE.Group(); can.position.set(0, .36, .2); g.add(can); g.userData.can = can; add(new THREE.SphereGeometry(1, 24, 16, 0, TAU, 0, Math.PI / 2), navy, 0, 0, -1.2, can, false).scale.set(.5, .5, 1.25); add(new THREE.BoxGeometry(.06, .05, 2.2), c, 0, .5, -1.2, can, false); add(new THREE.BoxGeometry(.5, .3, .5), dark, 0, .25, -.7, g, false);
    const pil = new THREE.Group(); pil.position.set(0, .42, -1); g.add(pil); add(new THREE.SphereGeometry(.3, 16, 12), glossy('#ffb3d1'), 0, 0, 0, pil, false); add(new THREE.SphereGeometry(.32, 16, 8, 0, TAU, 0, Math.PI / 2.2), soft('#8a5a3c'), 0, .02, 0, pil, false); for (const s of [-1, 1]) add(new THREE.SphereGeometry(.09, 10, 8), glossy('#7dd8ff'), s * .12, .05, -.27, pil, false); pil.visible = false; g.userData.pilot = pil;
    const wg = new THREE.Shape(); wg.moveTo(.45, -.9); wg.lineTo(3.5, 1.5); wg.lineTo(3.5, 2.15); wg.lineTo(.45, 2); const wG = new THREE.ExtrudeGeometry(wg, { depth: .13, bevelEnabled: false }); wG.rotateX(Math.PI / 2);
    const tp = new THREE.Shape(); tp.moveTo(2.75, .9); tp.lineTo(3.52, 1.5); tp.lineTo(3.52, 2.16); tp.lineTo(2.75, 2.12); const tG = new THREE.ExtrudeGeometry(tp, { depth: .17, bevelEnabled: false }); tG.rotateX(Math.PI / 2);
    const fn = new THREE.Shape(); fn.moveTo(1.1, 0); fn.lineTo(2.5, 0); fn.lineTo(2.75, 1.35); fn.lineTo(2.3, 1.35); const fG = new THREE.ExtrudeGeometry(fn, { depth: .1, bevelEnabled: false }); fG.rotateY(-Math.PI / 2);
    for (const s of [-1, 1]) { const w = add(wG, body2, 0, -.05, 0, g); w.scale.x = s; const t = add(tG, c2, 0, -.03, 0, g, false); t.scale.x = s; add(new THREE.BoxGeometry(.07, .3, 3.2), c, s * .68, .05, .2, g, false);
      const cn = add(new THREE.CylinderGeometry(.09, .12, 1.9, 10), dark, s * 3.4, -.12, 1.1, g); cn.rotation.x = Math.PI / 2; add(new THREE.SphereGeometry(.12, 10, 8), glow, s * 3.4, -.12, .12, g, false);
      const ik = add(new THREE.BoxGeometry(.55, .5, 1.5), body, s * .95, -.05, .9, g); add(new THREE.BoxGeometry(.45, .4, .06), dark, s * .95, -.05, .14, g, false);
      const e = add(new THREE.CylinderGeometry(.4, .46, 1.3, 18), dark, s * .5, 0, 3, g); e.rotation.x = Math.PI / 2; add(new THREE.TorusGeometry(.42, .07, 8, 20), c, s * .5, 0, 3.66, g, false);
      const fl = add(new THREE.ConeGeometry(.34, 1.7, 14), new THREE.MeshBasicMaterial({ color: '#7dd8ff', transparent: true, opacity: .85, fog: false }), s * .5, 0, 4.5, g, false); fl.rotation.x = Math.PI / 2; fl.visible = false; (g.userData.fl = g.userData.fl || []).push(fl);
      const f = add(fG, c2, s * .55, .3, 0, g); f.rotation.z = -s * .38; }
    for (const [x, z] of [[0, -1.7], [-1, 1.5], [1, 1.5]]) { add(new THREE.CylinderGeometry(.05, .05, .9, 6), dark, x, -.95, z, g, false); const wh = add(new THREE.CylinderGeometry(.2, .2, .16, 12), dark, x, -1.35, z, g, false); wh.rotation.z = Math.PI / 2; }
    const ret = add(new THREE.RingGeometry(1.1, 1.3, 28), new THREE.MeshBasicMaterial({ color: '#fff27a', transparent: true, opacity: .8, side: THREE.DoubleSide, fog: false, depthTest: false }), 0, 0, -34, g, false); ret.visible = false; g.userData.ret = ret; return g; };
  const pc = cv(128, 128), pg = pc.getContext('2d'); pg.fillStyle = '#4a4f66'; pg.fillRect(0, 0, 128, 128); pg.strokeStyle = '#ffd23f'; pg.lineWidth = 8; pg.beginPath(); pg.arc(64, 64, 52, 0, TAU); pg.stroke(); pg.fillStyle = '#ffd23f'; pg.font = '800 60px system-ui'; pg.textAlign = 'center'; pg.textBaseline = 'middle'; pg.fillText('H', 64, 68);
  ['#ff5fa8', '#5fb8ff', '#63dd7c'].forEach((col, i) => { const x = OX + 11 + i * 8.5, z = OZ + 31 - i * 3, g = build(col); g.position.set(x, 1.5, z); g.rotation.y = .5; scene.add(g); 
    const sol = { x, z, r: 1.5, h: 2.6 }; solids.push(sol); SHIP.list.push({ g, x, z, sol, yaw: .5, pitch: 0 }); });
  sign3('🛸 Raumschiff-Hafen', OX + 19.5, 6.2, OZ + 28, 5.2, '#7dffea');
  const bg = new THREE.CylinderGeometry(.09, .09, 2.4, 8); bg.rotateX(Math.PI / 2); for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: i % 2 ? '#7dffea' : '#ff8fe0', fog: false })); m.visible = false; scene.add(m); SHIP.bolts.push({ m, live: 0, d: new THREE.Vector3() }); }
  const bub = new THREE.MeshPhysicalMaterial({ color: '#c9f0ff', transparent: true, opacity: .3, roughness: .05, clearcoat: 1, depthWrite: false, fog: false }), gold = new THREE.MeshPhysicalMaterial({ color: '#ffe066', transparent: true, opacity: .45, roughness: .05, emissive: '#ffb300', emissiveIntensity: .6, depthWrite: false, fog: false });
  for (let i = 0; i < 16; i++) { const s = makeSquishy(PRODUCTS[(i * 3 + 2) % PRODUCTS.length]); s.root.userData.kind = 'deco'; s.root.scale.setScalar(1.5); const g = new THREE.Group(); g.add(s.root); s.root.position.y = -1; const isGold = i % 8 === 7; const b = add(new THREE.SphereGeometry(2.3, 24, 16), isGold ? gold : bub, 0, 0, 0, g, false); scene.add(g);
    const T = { g, b, s, gold: isGold, wait: 0, x: 0, y: 0, z: 0 }; SHIP.tg.push(T); }
  SHIP.place = T => { T.R = rand(28, 120); T.a = rand(0, TAU); T.w = rand(.03, .09) * pick([-1, 1]) * (T.gold ? 2.2 : 1); T.y0 = rand(14, 85); T.ph = rand(0, 9); T.b.visible = true; T.g.visible = true; T.g.scale.setScalar(.01); }; SHIP.tg.forEach(SHIP.place);
}
function shipGo(S) { if (!rideStart('ship', shipStep, 13)) return; SHIP.cur = S; SHIP.hits = 0; SHIP.coins = 0; S.yaw = S.g.rotation.y; S.pitch = .35; S.sp = 0; S.sol.r = 0; S.g.userData.ret.visible = true; S.g.userData.pilot.visible = true; quest('ship'); for (const f of S.g.userData.fl) f.visible = true;
  RIDE.act = { k: 'land', t: '🛬 Landen', fn: () => shipEnd() }; q('gmName').textContent = '🛸 Raumschiff'; q('gmScore').textContent = 0; q('gmTime').textContent = '∞'; modeBar.classList.add('on'); showBanner('🛸 Los! Lenken: WASD oder Stick · Leertaste: schießen · Triff die Blasen-Squishys!'); Snd.tone(120, 700, .9, 'sawtooth', .07); }
function shipEnd(quiet) { const S = SHIP.cur; if (!S) return; SHIP.cur = null; S.g.position.set(S.x, S.py || 1.5, S.z); S.g.rotation.set(0, .5, 0); S.sol.r = 1.5; S.g.userData.ret.visible = false; S.g.userData.pilot.visible = false; for (const f of S.g.userData.fl) f.visible = false; modeBar.classList.remove('on'); for (const b of SHIP.bolts) { b.live = 0; b.m.visible = false; }
  if (RIDE.on === 'ship') { rideEnd(S.x - 3.2, 1, S.z + 2.6); cam.az = 0; } P.root.scale.setScalar(1); if (!quiet) showBanner(SHIP.hits ? `🛬 Gelandet! ${SHIP.hits} Blasen-Squishys befreit · +${SHIP.coins} 🪙` : '🛬 Gelandet!'); }
const SV = new THREE.Vector3(), SQ = new THREE.Vector3(0, 0, 1);
function shipStep(a, dt) { const S = SHIP.cur, A = AREAS.space; if (!S) return; const ix = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0) + joy.x, iy = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0) - joy.y;
  S.yaw -= clamp(ix, -1, 1) * 1.5 * dt; S.pitch = clamp(S.pitch + clamp(iy, -1, 1) * 1.25 * dt, -1.05, 1.05); const tb = SHIP.turbo > 0; if (tb) SHIP.turbo -= dt; S.sp += ((tb ? 31 : 19) - S.sp) * Math.min(1, dt * 1.2); for (const f of S.g.userData.fl) f.material.color.set(tb ? '#ffb02e' : '#7dd8ff');
  const p = S.g.position; if (p.y < 7 && S.pitch < .25) S.pitch += 2 * dt; if (p.y > 135 && S.pitch > -.2) S.pitch -= 2 * dt;
  const dx = p.x - A.cx, dz = p.z - A.cz; if (Math.hypot(dx, dz) > 150) { const want = Math.atan2(dx, dz), d = Math.atan2(Math.sin(want - S.yaw), Math.cos(want - S.yaw)); S.yaw += Math.sign(d || 1) * 1.6 * dt; }
  const cp = Math.cos(S.pitch), fx = -Math.sin(S.yaw) * cp, fy = Math.sin(S.pitch), fz = -Math.cos(S.yaw) * cp; p.x += fx * S.sp * dt; p.y = Math.max(3, p.y + fy * S.sp * dt); p.z += fz * S.sp * dt;
  S.g.rotation.y = S.yaw; S.g.rotation.x = S.pitch; S.g.rotation.z += (-clamp(ix, -1, 1) * .55 - S.g.rotation.z) * Math.min(1, dt * 5); for (const f of S.g.userData.fl) f.scale.y = 1 + Math.sin(time * 45) * .25;
  SV.set(0, -.55, -.45); S.g.localToWorld(SV); a.x = SV.x; a.y = SV.y; a.z = SV.z; a.head = a.headT = S.yaw + Math.PI; P.root.scale.setScalar(.8);
  cam.az += Math.atan2(Math.sin(S.yaw - cam.az), Math.cos(S.yaw - cam.az)) * Math.min(1, dt * 4); cam.el += (clamp(.2 - S.pitch * .75, -.75, 1) - cam.el) * Math.min(1, dt * 4);
  SHIP.cd -= dt; if ((keys[' '] || joy.jump || jumpQ) && SHIP.cd <= 0) { SHIP.cd = SAVE.dl ? .08 : .16; const b = SHIP.bolts.find(o => !o.live); if (b) { SHIP.side = -SHIP.side; SV.set(SHIP.side * 3.35, -.2, -1.3); S.g.localToWorld(SV); b.m.position.copy(SV); b.d.set(fx, fy, fz);
      let best = null, bd = .955; for (const T of SHIP.tg) { if (T.wait > 0) continue; const tx = T.x - SV.x, ty = T.y - SV.y, tz = T.z - SV.z, d = Math.hypot(tx, ty, tz); if (d > 110 || d < 2) continue; const dot = (tx * fx + ty * fy + tz * fz) / d; if (dot > bd) { bd = dot; best = [tx / d, ty / d, tz / d]; } } if (best) b.d.set(best[0], best[1], best[2]);
      b.m.quaternion.setFromUnitVectors(SQ, b.d); b.live = 1.5; b.m.visible = true; Snd.tone(1500, 600, .07, 'square', .035); } } jumpQ = false; }
movers.push((t, dt) => { if (SHIP.cur && RIDE.on !== 'ship') shipEnd(true); if (ENV.id !== 'space') return; const A = AREAS.space;
  for (const T of SHIP.tg) { if (T.wait > 0) { if ((T.wait -= dt) <= 0) SHIP.place(T); else { T.g.position.y += dt * 9; T.s.root.rotation.y += dt * 12; T.g.scale.multiplyScalar(Math.max(0, 1 - dt * 1.2)); } continue; }
    T.a += T.w * dt; T.x = A.cx + Math.cos(T.a) * T.R; T.z = A.cz + Math.sin(T.a) * T.R; T.y = T.y0 + Math.sin(t * .7 + T.ph) * 3; T.g.position.set(T.x, T.y, T.z); T.s.root.rotation.y = t * .6 + T.ph; const sc = T.g.scale.x; if (sc < 1) T.g.scale.setScalar(Math.min(1, sc + dt * 1.5)); T.b.scale.setScalar(1 + Math.sin(t * 3 + T.ph) * .04); }
  for (const b of SHIP.bolts) { if (!b.live) continue; const p = b.m.position; p.addScaledVector(b.d, 95 * dt); if ((b.live -= dt) <= 0) { b.live = 0; b.m.visible = false; continue; }
    for (const T of SHIP.tg) { if (T.wait > 0 || Math.hypot(p.x - T.x, p.y - T.y, p.z - T.z) > 3.1) continue; b.live = 0; b.m.visible = false; T.wait = 3.5; T.b.visible = false; const n = T.gold ? 25 : 5; SHIP.hits++; quest('bubble'); SHIP.coins = (SHIP.coins || 0) + n; q('gmScore').textContent = SHIP.hits; earn(n); quest('rock'); puff(T.x, T.y, T.z, T.gold ? 70 : 34, T.gold ? ['#ffd23f', '#fff27a', '#ffffff'] : ['#c9f0ff', '#ffffff', '#ff8fe0', '#7dffea'], 9, 4); Snd.tone(700, 1500, .12, 'sine', .08); if (T.gold) { Snd.yay(); showBanner('🌟 Goldene Blase! +25 🪙'); } else if (SHIP.hits % 10 === 0) { earn(20); SHIP.coins += 20; showBanner(`🎉 ${SHIP.hits} Treffer! Bonus +20 🪙`); Snd.yay(); } break; } } });
function shipAct(px, pz) { if (P.y > 5) return null; for (const S of SHIP.list) if (Math.hypot(px - S.x, pz - S.z) < 5.6) return { k: 'ship' + S.x, t: '🛸 Raumschiff fliegen', fn: () => shipGo(S) }; return null; }
/* ---- ☁️ Wolken-Aufzug zum Schloss ---- */
const LIFT = { x: AREAS.sky.cx + 7, z: AREAS.sky.cz + 27 };
{ const cm = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#ffe3f3', emissiveIntensity: .35 }), g = LIFT.g = new THREE.Group(); for (const [x, y, z, r] of [[0, 0, 0, 1.5], [1.2, -.1, .3, 1], [-1.2, -.1, -.2, 1.1], [.3, -.1, 1, .9], [-.4, -.1, -1, .9]]) add(new THREE.SphereGeometry(r, 16, 12), cm, x, y, z, g, false).scale.y = .5; g.position.set(LIFT.x, .5, LIFT.z); scene.add(g); sign3('🏰 Wolken-Aufzug zum Schloss', LIFT.x, 4.4, LIFT.z, 5.2, '#ffd9ec'); }
function liftGo() { const A = AREAS.sky, x1 = A.cx, y1 = CLIMB.y2 + .6, z1 = A.cz + 9.3; if (!rideStart('lift', (a, dt) => { const u = Math.min(1, RIDE.t / 16), e = u * u * (3 - 2 * u); a.x = LIFT.x + (x1 - LIFT.x) * e; a.z = LIFT.z + (z1 - LIFT.z) * e; a.y = .9 + (y1 - .9) * e + Math.sin(u * Math.PI) * 4; LIFT.g.position.set(a.x, a.y - .45, a.z); if (Math.random() < dt * 14) puff(a.x, a.y - .6, a.z, 1, ['#ffffff', '#ffd9ec'], 1, -1); if (u >= 1) { rideEnd(x1, y1, z1); CLIMB.lift = true; CLIMB.on = true; LIFT.g.position.set(LIFT.x, .5, LIFT.z); cam.az = 0; showBanner('🏰 Willkommen im Wolkenschloss! Die Treppe im Turm führt ins Weltall'); Snd.yay(); } }, 14)) return; showBanner('☁️ Halt dich fest, es geht hoch zum Schloss!'); Snd.tone(300, 900, 1.2, 'sine', .08); }
movers.push(() => { if (CLIMB.lift && ENV.id === 'sky' && P.grounded && P.y < 1.2) CLIMB.lift = false; });
Object.assign(MS.game, { SHIP, shipGo, shipEnd, liftGo, CLIMB, RIDE, actors, castles, tramp });

/* ================= 🚀 100 Trampolin-Sprünge = Start ins Weltall · Weltall mit Melonen-Trampolinen, Neon-Ringen, Hafen ================= */
SAVE.tj = SAVE.tj || 0; const TJ = { fly: false, need: 100 }, tjEl = ui('g-tj', '<span>🚀</span><i><i></i></i><b></b>');
function tjPaint() { tjEl.classList.toggle('on', ENV.id === 'hub' && SAVE.tj > 0 && !TJ.fly); tjEl.lastChild.textContent = `${SAVE.tj} / ${TJ.need}`; tjEl.children[1].firstChild.style.width = Math.min(100, SAVE.tj / TJ.need * 100) + '%'; }
{ const ob0 = onBounce; onBounce = function (a, p) { ob0(a, p); if (a !== P || ENV.id !== 'hub' || TJ.fly) return; SAVE.tj++; saveT = .5; tjPaint();
    if (SAVE.tj >= TJ.need) { SAVE.tj = 0; TJ.fly = true; P.vy = 34; Snd.yay(); Snd.tone(200, 1800, 1.6, 'sine', .12); shake = .6; showBanner('🚀 100 Sprünge! Das Trampolin schießt dich ins Weltall!'); puff(P.x, P.y, P.z, 120, COLORS, 9, 10); }
    else if (SAVE.tj % 10 === 0) { popText(`🚀 ${SAVE.tj} von ${TJ.need} Sprüngen`, 'hot'); if (SAVE.tj >= 70) P.vy *= 1.25; } }; }
movers.push((t, dt) => { if (!TJ.fly) return; if (ENV.id !== 'hub' || P.state !== 'player' || RIDE.on) { TJ.fly = false; tjPaint(); return; } P.vy = Math.max(P.vy, 34); P.grounded = false; if (Math.random() < dt * 50) puff(P.x, P.y - .4, P.z, 2, ['#fff27a', '#ffffff', '#ff8fe0', '#7dffea'], 2, -5);
  if (P.y > 85) { TJ.fly = false; goArea('space'); earn(40); showBanner('🌌 Willkommen im Weltall! +40 🪙'); tjPaint(); } });
tjPaint();
const SP2 = { rings: [], pumps: [] };
{ const A = AREAS.space; OX = A.cx; OZ = A.cz; const neon = c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.6, roughness: .3, fog: false }), dark = soft('#3a3f52', { metalness: .6, roughness: .4 }), white = glossy('#f1f2fa', { metalness: .2 }), purple = glossy('#8a6bff');
  /* Melonen-Trampoline */
  const mc = cv(256, 256), mg = mc.getContext('2d'); mg.fillStyle = '#2f9d4b'; mg.fillRect(0, 0, 256, 256); mg.beginPath(); mg.arc(128, 128, 112, 0, TAU); mg.fillStyle = '#d9f7c8'; mg.fill(); mg.beginPath(); mg.arc(128, 128, 100, 0, TAU); mg.fillStyle = '#ff5a6e'; mg.fill(); mg.fillStyle = '#2a1a26'; for (let i = 0; i < 12; i++) { const a = i * TAU / 12, r = i % 2 ? 62 : 80; mg.save(); mg.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); mg.rotate(a + Math.PI / 2); mg.beginPath(); mg.ellipse(0, 0, 5, 10, 0, 0, TAU); mg.fill(); mg.restore(); }
  const melM = new THREE.MeshStandardMaterial({ map: tex(mc), roughness: .6 }), rim = glossy('#2f9d4b'), cols = ['#ff5fa8', '#63dd7c', '#5fb8ff', '#ffd23f', '#c98aff'];
  const TR = [[-13, 14, 2.4, 14], [-19, 19, 2, 16], [-8, 20, 2, 16], [-15, 25, 2.2, 18], [-24, 12, 1.8, 20], [-21, 27, 1.8, 22]];
  TR.forEach(([x, z, r, b], i) => { const tr = { dip: 0, dv: 0, col: cols[i % 5] }, o = cy(x, .45, z, r, .28, rim, { bounce: b, tr }); const top = add(new THREE.CircleGeometry(r * .97, 36), melM, OX + x, .745, OZ + z, scene, false); top.rotation.x = -Math.PI / 2; for (let k = 0; k < 5; k++) { const a = k * TAU / 5; add(new THREE.CylinderGeometry(.06, .06, .5, 6), dark, OX + x + Math.cos(a) * r * .8, .25, OZ + z + Math.sin(a) * r * .8, scene, false); }
    add(new THREE.TorusGeometry(r + .35, .07, 6, 6), neon(cols[(i + 2) % 5]), OX + x, .06, OZ + z, scene, false).rotation.x = Math.PI / 2;
    const ry = 5.5 + i * 1.7, ring = add(new THREE.TorusGeometry(1.5, .13, 10, 36), neon(cols[i % 5]), OX + x, ry, OZ + z, scene, false); ring.rotation.x = Math.PI / 2; SP2.rings.push({ m: ring, x: OX + x, y: ry, z: OZ + z, cd: 0, py: 0 }); });
  sign3('🍉 Trampolin-Park', OX - 16, 4.2, OZ + 31, 4.6, '#7dffea');
  /* leuchtende Risse und Krater */
  for (let i = 0; i < 9; i++) { const an = rand(0, TAU), r = rand(8, 40), x = Math.cos(an) * r, z = Math.sin(an) * r, c = pick(['#c06bff', '#5fd8ff', '#ff6bd0']), m = new THREE.MeshBasicMaterial({ color: c, fog: false }); let px = OX + x, pz = OZ + z, a = rand(0, TAU); for (let k = 0; k < 5; k++) { const L = rand(1.2, 2.6), s = flat(new THREE.PlaneGeometry(.16, L), m, px + Math.sin(a) * L / 2, pz + Math.cos(a) * L / 2, .045); s.rotation.z = a; px += Math.sin(a) * L; pz += Math.cos(a) * L; a += rand(-.9, .9); } }
  for (const [x, z, c] of [[-30, -6, '#c06bff'], [6, -30, '#5fd8ff'], [30, 4, '#ff6bd0']]) { flat(new THREE.RingGeometry(2.2, 3, 28), soft('#6d7088', { roughness: 1 }), OX + x, OZ + z, .05); flat(new THREE.CircleGeometry(2.2, 28), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .75, fog: false }), OX + x, OZ + z, .055); const L = new THREE.PointLight(c, 10, 14, 1.6); L.position.set(OX + x, 1.2, OZ + z); scene.add(L); }
  /* Sechseck-Landeplätze mit Lichtern unter den Schiffen */
  const hc = cv(256, 256), hg = hc.getContext('2d'); hg.fillStyle = '#42465a'; hg.fillRect(0, 0, 256, 256); hg.strokeStyle = '#ffd23f'; hg.lineWidth = 9; hg.beginPath(); hg.arc(128, 128, 78, 0, TAU); hg.stroke(); hg.setLineDash([22, 16]); hg.beginPath(); for (let k = 0; k < 7; k++) { const a = k * TAU / 6 + Math.PI / 6; hg[k ? 'lineTo' : 'moveTo'](128 + Math.cos(a) * 116, 128 + Math.sin(a) * 116); } hg.stroke(); hg.setLineDash([]); hg.fillStyle = '#ffd23f'; hg.fillRect(100, 92, 10, 72); hg.fillRect(146, 92, 10, 72); hg.fillRect(100, 123, 56, 10);
  const lamp = new THREE.MeshBasicMaterial({ color: '#fff3a0', fog: false });
  for (const S of SHIP.list) { add(new THREE.CylinderGeometry(4.6, 4.9, .4, 6), dark, S.x, .2, S.z, scene); const t = add(new THREE.CircleGeometry(4.5, 6), soft('#ffffff', { map: tex(hc), roughness: .8 }), S.x, .41, S.z, scene, false); t.rotation.x = -Math.PI / 2; t.rotation.z = Math.PI / 6; t.receiveShadow = true; plat({ type: 'cyl', x: S.x, z: S.z, r: 4.6, top: .4, bottom: 0 });
    for (let k = 0; k < 6; k++) { const a = k * TAU / 6; add(new THREE.SphereGeometry(.16, 10, 8), lamp, S.x + Math.sin(a) * 4.5, .5, S.z + Math.cos(a) * 4.5, scene, false); } S.g.position.y = 1.9; S.py = 1.9; }
  /* Hafen-Gebäude mit Glaskuppeln, Antenne und Schüssel */
  { const bxp = 21, bz = 15, g = new THREE.Group(); g.position.set(OX + bxp, 0, OZ + bz); scene.add(g); const glass = new THREE.MeshPhysicalMaterial({ color: '#9fe8ff', transparent: true, opacity: .4, roughness: .05, emissive: '#3fb8d8', emissiveIntensity: .35, depthWrite: false });
    add(new THREE.CylinderGeometry(5.2, 5.6, 3.2, 28), white, 0, 1.6, 0, g); add(new THREE.CylinderGeometry(5.35, 5.35, .5, 28), purple, 0, 3.2, 0, g); add(new THREE.SphereGeometry(4.2, 28, 16, 0, TAU, 0, Math.PI / 2), glass, 0, 3.4, 0, g, false); add(new THREE.CylinderGeometry(1.6, 1.9, 3, 20), white, 0, 5.6, 0, g); add(new THREE.SphereGeometry(2, 24, 14, 0, TAU, 0, Math.PI / 2), glass, 0, 7.1, 0, g, false); add(new THREE.CylinderGeometry(.05, .05, 2.6, 6), dark, 0, 10.2, 0, g, false); add(new THREE.SphereGeometry(.2, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffb02e', fog: false }), 0, 11.5, 0, g, false);
    for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(2.4, 2.6, 2.4, 20), white, s * 6.6, 1.2, .6, g); add(new THREE.SphereGeometry(2.3, 20, 12, 0, TAU, 0, Math.PI / 2), s > 0 ? glass : purple, s * 6.6, 2.4, .6, g, false); solids.push({ x: OX + bxp + s * 6.6, z: OZ + bz + .6, r: 2.7 }); }
    const door = add(new THREE.PlaneGeometry(2.6, 2.4), new THREE.MeshBasicMaterial({ color: '#7dffea', fog: false }), 0, 1.2, 5.62, g, false); add(new THREE.TorusGeometry(1.5, .14, 8, 20, Math.PI), neon('#7dffea'), 0, 2.4, 5.66, g, false);
    for (let k = 0; k < 8; k++) { const a = k * TAU / 8 + .4; if (Math.abs(Math.sin(a)) < .35 && Math.cos(a) > 0) continue; const w = add(new THREE.PlaneGeometry(1.3, .9), new THREE.MeshBasicMaterial({ color: '#9fe8ff', fog: false }), Math.sin(a) * 5.47, 1.9, Math.cos(a) * 5.47, g, false); w.rotation.y = a; }
    const dish = new THREE.Group(); dish.position.set(-4.4, 4.4, -2.6); g.add(dish); add(new THREE.CylinderGeometry(.08, .08, 1.6, 6), dark, 0, -.6, 0, dish, false); const d = add(new THREE.SphereGeometry(1.3, 20, 10, 0, TAU, 0, Math.PI / 2.6), white, 0, .9, 0, dish, false); d.rotation.x = Math.PI + .7; d.material.side = THREE.DoubleSide; SP2.dish = dish;
    solids.push({ x: OX + bxp, z: OZ + bz, r: 5.8 }); }
  /* Melonen-Tanksäulen: tanken gibt Turbo für den nächsten Flug */
  [[14.5, 23.5], [23, 22.5], [29.5, 19.5]].forEach(([x, z]) => { const g = new THREE.Group(); g.position.set(OX + x, 0, OZ + z); scene.add(g); add(new THREE.BoxGeometry(1, 1.9, .7), glossy('#ff5a6e'), 0, .95, 0, g); add(new THREE.BoxGeometry(1.06, .35, .76), glossy('#2f9d4b'), 0, .18, 0, g); add(new THREE.CylinderGeometry(.53, .53, .7, 16, 1, false, 0, Math.PI), glossy('#2f9d4b'), 0, 1.9, 0, g).rotation.set(Math.PI / 2, 0, Math.PI / 2); add(new THREE.PlaneGeometry(.6, .4), new THREE.MeshBasicMaterial({ color: '#b8ffd0', fog: false }), 0, 1.35, .36, g, false); add(new THREE.TorusGeometry(.42, .05, 6, 14, Math.PI * 1.2), dark, .62, .9, 0, g, false); solids.push({ x: OX + x, z: OZ + z, r: .7 }); SP2.pumps.push({ x: OX + x, z: OZ + z }); });
  /* Helfer-Squishys mit Helm */
  SP2.crew = [[17, 26.5], [25.5, 25], [12, 20]].map(([x, z], i) => { const w = makeSquishy(PRODUCTS[(i * 5 + 4) % PRODUCTS.length]); w.root.userData.kind = 'deco'; w.root.scale.setScalar(.75); w.root.position.set(OX + x, 0, OZ + z); add(new THREE.SphereGeometry(.62, 16, 8, 0, TAU, 0, Math.PI / 2), glossy('#ffd23f'), 0, 1.05, 0, w.root); scene.add(w.root); return { w, x: OX + x, z: OZ + z, ph: i * 2 }; });
  /* Melonen-Planet mit Ring */
  { const pc = cv(256, 128), pg = pc.getContext('2d'); for (let i = 0; i < 16; i++) { pg.fillStyle = i % 2 ? '#2f9d4b' : '#63dd7c'; pg.fillRect(i * 16, 0, 16, 128); } const m = add(new THREE.SphereGeometry(26, 32, 22), new THREE.MeshStandardMaterial({ map: tex(pc), emissive: '#1f6b33', emissiveIntensity: .5, roughness: .8, fog: false }), OX - 60, 95, OZ - 170, scene, false); m.rotation.z = .4; const r = add(new THREE.TorusGeometry(40, 3, 6, 60), new THREE.MeshBasicMaterial({ color: '#b8f5a0', transparent: true, opacity: .7, fog: false }), 0, 0, 0, m, false); r.rotation.x = 1.25; r.scale.z = .08; }
  movers.push((t, dt) => { if (ENV.id !== 'space') return; if (SP2.dish) SP2.dish.rotation.y = t * .4;
    for (const c of SP2.crew) { c.w.root.position.set(c.x + Math.sin(t * .5 + c.ph) * 1.6, Math.abs(Math.sin(t * 4 + c.ph)) * .18, c.z + Math.cos(t * .4 + c.ph) * 1.2); c.w.root.rotation.y = t * .5 + c.ph; }
    for (const r of SP2.rings) { r.m.rotation.z = t * .8; r.cd -= dt; r.m.visible = r.cd <= 0; if (r.cd <= 0 && P.state === 'player' && !RIDE.on && Math.hypot(P.x - r.x, P.z - r.z) < 1.5 && (r.py - r.y) * (P.y + .6 - r.y) <= 0 && r.py) { r.cd = 12; earn(4); quest('ring'); puff(r.x, r.y, r.z, 30, [r.m.material.color.getStyle(), '#ffffff'], 5, 2); Snd.tone(900, 1600, .15, 'sine', .08); popText('💫 Ring! +4 🪙'); } r.py = P.y + .6; } });
}
function pumpAct(px, pz) { for (const p of SP2.pumps) if (Math.hypot(px - p.x, pz - p.z) < 2.4) return SHIP.turbo > 0 ? { k: 'pumpf', t: '⛽ Voll getankt: Turbo ist bereit' } : { k: 'pump', t: '⛽ Melonensaft tanken · 10 🪙', fn: () => { if (SAVE.coins < 10) { toast('Dir fehlen Münzen zum Tanken.'); return; } SAVE.coins -= 10; SHIP.turbo = 40; quest('tank'); paintGame(); saveT = .1; Snd.tone(300, 900, .6, 'sine', .08); puff(p.x, 1.6, p.z, 30, ['#ff5a6e', '#63dd7c'], 4, 4); showBanner('⛽ Getankt! Dein nächster Flug hat 40 Sekunden Turbo'); } }; return null; }

/* ================= 🌀 Weltall: schwebende Inseln mit Ring-Strecke und Röhren-Rutsche ================= */
const SP3 = { rings: [], got: 0, t: 0 };
{ const A = AREAS.space; OX = A.cx; OZ = A.cz; const neon = (c, i = 1.5) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: .3, fog: false }), rock = soft('#7f7a9c', { roughness: 1, flatShading: true }), rockD = soft('#5a5674', { roughness: 1, flatShading: true }), dark = soft('#3a3f52', { metalness: .6, roughness: .4 }), cols = ['#ff5fa8', '#7dffea', '#ffd23f', '#c98aff', '#63dd7c'];
  const ISL = [[28, 6.5, -8, 4.2], [34, 8.2, -20, 3.4], [25, 10, -30, 3.4], [13, 12, -33, 4.8]];
  ISL.forEach(([x, y, z, r], i) => { cy(x, y - .9, z, r, .9, rock); const u = add(new THREE.ConeGeometry(r * .95, r * 1.5, 8), rockD, OX + x, y - .9 - r * .75, OZ + z, scene, false); u.rotation.x = Math.PI; for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + i; add(new THREE.SphereGeometry(.35, 10, 8), neon(cols[(i + k) % 5], 2), OX + x + Math.cos(a) * r * .5, y - 1.5 - r * .4, OZ + z + Math.sin(a) * r * .5, scene, false); }
    add(new THREE.TorusGeometry(r + .1, .08, 6, 40), neon(cols[i % 5]), OX + x, y - .05, OZ + z, scene, false).rotation.x = Math.PI / 2; coinItem(OX + x + 1.2, y + 1.3, OZ + z, 1); });
  chest(OX + 25.8, 10, OZ - 31, true);
  /* Start-Trampolin am Boden */
  cy(23, .2, -2.5, 2, .3, neon('#7dffea', .9), { bounce: 13, tr: { dip: 0, dv: 0, col: '#7dffea' } }); add(new THREE.TorusGeometry(2.3, .1, 6, 6), neon('#ff5fa8'), OX + 23, .08, OZ - 2.5, scene, false).rotation.x = Math.PI / 2; sign3('💫 Ring-Strecke: hier hochspringen', OX + 23, 4, OZ + .8, 5.4, '#7dffea');
  /* Leucht-Tritte und Ringe zwischen den Inseln */
  for (let i = 0; i < ISL.length - 1; i++) { const [x0, y0, z0, r0] = ISL[i], [x1, y1, z1, r1] = ISL[i + 1], dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, a0 = r0 + 1.3, span = L - r0 - r1 - 2.6, n = Math.max(1, Math.round(span / 2.7));
    for (let k = 0; k <= n; k++) { const d = a0 + span * k / n, x = x0 + ux * d, z = z0 + uz * d, y = y0 + (y1 - y0) * (d / L); cy(x, y - .25, z, 1.15, .25, neon(cols[(i + k) % 5], .8));
      if (k % 2 === 0 || n < 3) { const c = cols[(i * 2 + k) % 5], m = add(new THREE.TorusGeometry(1.45, .11, 10, 32), neon(c, 2), OX + x, y + 1.25, OZ + z, scene, false); m.rotation.y = Math.atan2(ux, uz); SP3.rings.push({ m, x: OX + x, y: y + 1.25, z: OZ + z, on: true }); } } }
  /* Röhren-Rutsche: von der letzten Insel in einer Spirale bis zum Boden */
  const [ix, iy, iz] = ISL[3], cx = 6.5, cz = -27, R = 4.2, pts = [new THREE.Vector3(OX + ix - 2, iy + 1.1, OZ + iz + 1.5), new THREE.Vector3(OX + ix - 4.2, iy + .7, OZ + iz + 3)]; const a0 = Math.atan2((iz + 4.2) - cz, (ix - 5.6) - cx), turns = 2.4, N = 40;
  for (let k = 0; k <= N; k++) { const u = k / N, a = a0 + u * turns * TAU; pts.push(new THREE.Vector3(OX + cx + Math.cos(a) * R, iy + .2 - u * (iy - 1.2), OZ + cz + Math.sin(a) * R)); }
  { const a = a0 + turns * TAU, tx = -Math.sin(a), tz = Math.cos(a); for (const d of [2.5, 5, 7.5]) pts.push(new THREE.Vector3(OX + cx + Math.cos(a) * R + tx * d, Math.max(.9, 1.4 - d * .09), OZ + cz + Math.sin(a) * R + tz * d)); }
  const curve = SP3.curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', .5); SP3.end = pts[pts.length - 1]; SP3.start = { x: OX + ix - 1.2, y: iy, z: OZ + iz + .9 };
  add(new THREE.TubeGeometry(curve, 260, 1.3, 16, false), new THREE.MeshPhysicalMaterial({ color: '#c98aff', emissive: '#8a4bff', emissiveIntensity: .35, transparent: true, opacity: .33, roughness: .1, side: THREE.DoubleSide, depthWrite: false }), 0, 0, 0, scene, false);
  for (let k = 0; k <= 26; k++) { const u = k / 26, p = curve.getPointAt(u), t = curve.getTangentAt(u), m = add(new THREE.TorusGeometry(1.36, .07, 8, 28), neon(k % 2 ? '#ff8fe0' : '#7dffea', 1.8), p.x, p.y, p.z, scene, false); m.lookAt(p.x + t.x, p.y + t.y, p.z + t.z); }
  add(new THREE.CylinderGeometry(.35, .45, iy + 1, 12), dark, OX + cx, (iy + 1) / 2, OZ + cz, scene); solids.push({ x: OX + cx, z: OZ + cz, r: .6 }); for (let k = 0; k < 7; k++) { const u = .1 + k * .12, p = curve.getPointAt(Math.min(.9, u)); const b = add(new THREE.CylinderGeometry(.06, .06, R, 6), dark, (p.x + OX + cx) / 2, p.y - .9, (p.z + OZ + cz) / 2, scene, false); b.rotation.z = Math.PI / 2; b.rotation.y = -Math.atan2(p.z - OZ - cz, p.x - OX - cx); }
  add(new THREE.CylinderGeometry(1.5, 1.5, 2.2, 20, 1, true), new THREE.MeshPhysicalMaterial({ color: '#9fe8ff', transparent: true, opacity: .35, side: THREE.DoubleSide, depthWrite: false }), OX + ix + 1.6, iy + 1.1, OZ + iz - 1.6, scene, false); add(new THREE.ConeGeometry(1.8, 1.2, 20), glossy('#8a6bff'), OX + ix + 1.6, iy + 2.8, OZ + iz - 1.6, scene); solids.push({ x: OX + ix + 1.6, z: OZ + iz - 1.6, r: 1.6 });
  sign3('🌀 Röhren-Rutsche', OX + ix, iy + 5.2, OZ + iz, 4.4, '#c98aff'); const e = SP3.end; flat(new THREE.CircleGeometry(2, 24), new THREE.MeshBasicMaterial({ color: '#c98aff', transparent: true, opacity: .6, fog: false }), e.x, e.z, .05);
  movers.push((t, dt) => { if (ENV.id !== 'space') return; if (SP3.t > 0 && (SP3.t -= dt) <= 0) { for (const r of SP3.rings) { r.on = true; r.m.visible = true; } SP3.got = 0; }
    for (const r of SP3.rings) { r.m.rotation.z = t * 1.2; if (!r.on || P.state !== 'player' || RIDE.on) continue; if (Math.hypot(P.x - r.x, P.y + .6 - r.y, P.z - r.z) < 1.35) { r.on = false; r.m.visible = false; SP3.got++; SP3.t = 30; earn(3); puff(r.x, r.y, r.z, 26, [r.m.material.color.getStyle(), '#ffffff'], 5, 2); Snd.tone(700 + SP3.got * 90, 1300 + SP3.got * 90, .14, 'sine', .08); popText(`💫 Ring ${SP3.got} von ${SP3.rings.length}`);
        if (SP3.got === SP3.rings.length) { earn(30); SP3.t = 6; Snd.yay(); showBanner('🏆 Alle Ringe geschafft! +30 🪙'); puff(P.x, P.y + 1, P.z, 90, COLORS, 8, 9); } } } });
}
function tubeGo() { if (!rideStart('tube', (a, dt) => { const u = Math.min(1, Math.pow(RIDE.t / 8.5, 1.35)), p = SP3.curve.getPointAt(u), tg = SP3.curve.getTangentAt(u); a.x = p.x; a.y = p.y - .75; a.z = p.z; a.head = a.headT = Math.atan2(tg.x, tg.z); cam.az += Math.atan2(Math.sin(a.head + Math.PI - cam.az), Math.cos(a.head + Math.PI - cam.az)) * Math.min(1, dt * 3); if (Math.random() < dt * 25) puff(p.x, p.y - .5, p.z, 1, ['#ff8fe0', '#7dffea', '#ffffff'], 1.5, 1);
    if (u >= 1) { const e = SP3.end; rideEnd(e.x, .4, e.z); P.vy = 5; quest('slide'); earn(8); Snd.yay(); puff(e.x, 1, e.z, 50, ['#c98aff', '#ff8fe0', '#7dffea'], 6, 6); showBanner('🌀 Juhu! Das war die Röhren-Rutsche! +8 🪙'); } }, 7)) return; cam.el = .25; Snd.tone(900, 250, 1.4, 'sine', .08); say(P, 'Wuiiii!'); }
function tubeAct(px, pz) { const s = SP3.start; if (Math.abs(P.y - s.y) < 1.5 && Math.hypot(px - s.x, pz - s.z) < 2.6) return { k: 'tube', t: '🌀 Röhren-Rutsche runter!', fn: tubeGo }; return null; }
Object.assign(MS.game, { SP3, tubeGo });

/* ================= 🛬 Raumschiff-Hafen: Startbahn, Treppen, Kisten, Startturm, Neon-Pfeile, Planeten ================= */
QUESTS.push(['ship', 1, 'Fliege ein Raumschiff', 30], ['tank', 3, 'Tanke 3× Melonensaft', 15], ['bubble', 6, 'Befreie 6 Blasen-Squishys', 30]);
const SP4 = { arrows: [], spin: [] };
{ const A = AREAS.space; OX = A.cx; OZ = A.cz; const neon = (c, i = 1.6) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: .3, fog: false }), dark = soft('#3a3f52', { metalness: .6, roughness: .4 }), grey = soft('#9a9db2', { metalness: .4, roughness: .5 }), white = glossy('#f1f2fa'), lamp = new THREE.MeshBasicMaterial({ color: '#fff3a0', fog: false }), yel = new THREE.MeshBasicMaterial({ color: '#ffd23f', fog: false });
  /* Startbahn mit Leucht-Linien */
  { const ux = .943, uz = -.333, mx = 21.6, mz = 35, L = 36, W = 5.4, ang = Math.atan2(ux, uz) - Math.PI / 2, grp = new THREE.Group(); grp.position.set(OX + mx, 0, OZ + mz); grp.rotation.y = Math.atan2(ux, uz) - Math.PI / 2; scene.add(grp);
    const road = add(new THREE.BoxGeometry(W, .08, L), soft('#4a4e63', { roughness: .85 }), 0, .04, 0, grp, false); road.receiveShadow = true; grp.rotation.y = Math.atan2(ux, uz);
    for (const s of [-1, 1]) { add(new THREE.BoxGeometry(.14, .03, L), yel, s * (W / 2 - .35), .095, 0, grp, false); for (let k = -4; k <= 4; k++) add(new THREE.SphereGeometry(.13, 8, 6), lamp, s * (W / 2 + .1), .14, k * 4.2, grp, false); }
    for (let k = -5; k <= 5; k++) add(new THREE.BoxGeometry(.2, .03, 1.5), new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }), 0, .095, k * 3.2, grp, false); }
  /* Treppen an den Landeplätzen */
  for (const S of SHIP.list) for (let k = 0; k < 3; k++) { add(new THREE.BoxGeometry(2.4, .13 * (3 - k), .5), dark, S.x - 1.6, .065 * (3 - k), S.z + 4.45 + k * .5, scene, false); }
  /* Kisten */
  const crate = (x, z, s, ry) => { const g = new THREE.Group(); g.position.set(OX + x, s / 2, OZ + z); g.rotation.y = ry; scene.add(g); add(new THREE.BoxGeometry(s, s, s), grey, 0, 0, 0, g); for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) add(new THREE.BoxGeometry(s * .26, s * .26, s * .26), glossy('#ff8fc8'), a * s * .39, b * s * .39, c * s * .39, g, false); add(new THREE.PlaneGeometry(s * .36, s * .3), new THREE.MeshBasicMaterial({ color: '#7dffea', fog: false }), 0, 0, s * .505, g, false); solids.push({ x: OX + x, z: OZ + z, r: s * .62, h: s }); plat({ type: 'cyl', x: OX + x, z: OZ + z, r: s * .55, top: s, bottom: 0 }); };
  [[6, 39.5, 1.5, .3], [8.2, 40.6, 1.5, -.2], [7, 40.4, 1.1, .6], [33.5, 15.5, 1.6, .2], [35.3, 17, 1.6, -.4], [34.3, 16.1, 1.2, .5], [10.5, 14.5, 1.4, .1], [12, 13.4, 1.4, .7], [11.2, 14, 1, .3]].forEach((a, i) => { if (i % 3 === 2) { const g0 = scene.children.length; crate(a[0], a[1], a[2], a[3]); scene.children[g0].position.y += [1.5, 1.6, 1.4][(i - 2) / 3]; solids.pop(); } else crate(...a); });
  /* Startturm mit Rakete */
  { const x = 3.5, z = 19, g = new THREE.Group(); g.position.set(OX + x, 0, OZ + z); scene.add(g); add(new THREE.CylinderGeometry(3, 3.3, .4, 8), dark, 0, .2, 0, g); for (const a of [-1, 1]) for (const b of [-1, 1]) add(new THREE.BoxGeometry(.16, 9, .16), dark, -2.2 + a * .7, 4.9, b * .7, g);
    for (let k = 0; k < 6; k++) { const y = 1.2 + k * 1.5; add(new THREE.BoxGeometry(1.56, .1, 1.56), dark, -2.2, y, 0, g, false); const d = add(new THREE.BoxGeometry(2.05, .08, .08), dark, -2.2, y + .75, .7, g, false); d.rotation.z = k % 2 ? .82 : -.82; }
    for (const y of [3.4, 6.4]) { add(new THREE.BoxGeometry(1.7, .14, .3), yel, -1, y, 0, g, false); }
    const rb = add(new THREE.CylinderGeometry(.85, .85, 5, 20), white, 0, 3.4, 0, g); add(new THREE.ConeGeometry(.85, 1.9, 20), glossy('#ff5fa8'), 0, 6.85, 0, g); add(new THREE.CylinderGeometry(.87, .87, .5, 20), glossy('#ff5fa8'), 0, 4.6, 0, g, false); add(new THREE.SphereGeometry(.32, 14, 10), glossy('#5fb8ff'), 0, 5.3, .72, g, false);
    for (let k = 0; k < 3; k++) { const a = k * TAU / 3, f = add(new THREE.BoxGeometry(.1, 1.6, 1), glossy('#ff5fa8'), Math.sin(a) * 1.1, 1.5, Math.cos(a) * 1.1, g); f.rotation.y = a; } add(new THREE.CylinderGeometry(.5, .7, .6, 14), dark, 0, .65, 0, g, false);
    add(new THREE.SphereGeometry(.16, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff5a5a', fog: false }), -2.2, 9.5, 0, g, false); solids.push({ x: OX + x, z: OZ + z, r: 1.3 }, { x: OX + x - 2.2, z: OZ + z, r: 1.1 }); }
  /* schwebende Neon-Pfeile zum Hafen */
  const chev = (x, y, z, ry, cols) => { const g = new THREE.Group(); g.position.set(OX + x, y, OZ + z); g.rotation.y = ry; scene.add(g); cols.forEach((c, i) => { const m = neon(c, 2); for (const s of [-1, 1]) { const b = add(new THREE.BoxGeometry(.9, .14, .14), m, i * .75 + .28, s * .29, 0, g, false); b.rotation.z = -s * .75; } SP4.arrows.push({ m, i }); }); };
  chev(4, 4.2, 29, -.25, ['#7dffea', '#7dffea', '#ff8fe0', '#ff8fe0']); chev(13.5, 2.6, 24.6, .1, ['#7dffea', '#c98aff', '#ff8fe0']); chev(30, 5, 9, Math.PI + .5, ['#7dffea', '#7dffea', '#ff8fe0', '#ff8fe0']);
  /* Melonen-Antenne mit Funk-Bögen und Geländer am Gebäude */
  { const g = new THREE.Group(); g.position.set(OX + 14.4, 4.3, OZ + 15.6); g.rotation.set(0, .4, .5); scene.add(g); add(new THREE.CylinderGeometry(.07, .07, 1.6, 6), dark, 0, -.9, 0, g, false); const r = add(new THREE.CylinderGeometry(1.1, 1.1, .3, 24, 1, false, 0, Math.PI), glossy('#2f9d4b'), 0, 0, 0, g); r.rotation.set(Math.PI / 2, Math.PI / 2, 0); const f = add(new THREE.CylinderGeometry(.95, .95, .32, 24, 1, false, 0, Math.PI), glossy('#ff5a6e'), 0, .02, 0, g, false); f.rotation.set(Math.PI / 2, Math.PI / 2, 0);
    for (let k = 0; k < 3; k++) { const a = add(new THREE.TorusGeometry(.5 + k * .35, .05, 6, 16, 1.2), neon('#ffa23f', 2), -.5, 1, 0, g, false); a.rotation.z = 1.2; SP4.arrows.push({ m: a.material, i: k }); } }
  for (let k = 0; k <= 12; k++) { const a = -1.05 + k * 2.1 / 12, x = 21 + Math.sin(a) * 10.6, z = 15 + Math.cos(a) * 9.4; if (Math.abs(k - 6) < 2) continue; add(new THREE.CylinderGeometry(.06, .06, 1, 6), grey, OX + x, .5, OZ + z, scene, false); add(new THREE.SphereGeometry(.09, 8, 6), lamp, OX + x, 1.05, OZ + z, scene, false); }
  /* mehr Helfer mit Werkzeug */
  [[20, 33.5], [9, 35], [27, 30.5]].forEach(([x, z], i) => { const w = makeSquishy(PRODUCTS[(i * 7 + 1) % PRODUCTS.length]); w.root.userData.kind = 'deco'; w.root.scale.setScalar(.75); scene.add(w.root); SP2.crew.push({ w, x: OX + x, z: OZ + z, ph: 3 + i * 1.7 }); });
  for (const c of SP2.crew) { const t = new THREE.Group(); t.position.set(.75, .6, .2); t.rotation.z = -.6; c.w.root.add(t); add(new THREE.BoxGeometry(.09, .6, .09), grey, 0, 0, 0, t, false); add(new THREE.TorusGeometry(.13, .05, 6, 10, 4.4), grey, 0, .4, 0, t, false); }
  /* Himmel: Saturn, blauer Planet, Asteroiden mit Neon-Ring */
  { const sc = cv(256, 128), sg = sc.getContext('2d'); ['#e8c08a', '#d9a066', '#f0d2a0', '#c98a58', '#e8c08a', '#f3dcb4', '#d9a066', '#e8c08a'].forEach((c, i) => { sg.fillStyle = c; sg.fillRect(0, i * 16, 256, 16); }); const m = add(new THREE.SphereGeometry(16, 28, 20), new THREE.MeshStandardMaterial({ map: tex(sc), emissive: '#7a5230', emissiveIntensity: .45, roughness: .9, fog: false }), OX + 40, 85, OZ - 180, scene, false); m.rotation.z = .35; const r = add(new THREE.RingGeometry(21, 30, 60), new THREE.MeshBasicMaterial({ color: '#e6cfa6', transparent: true, opacity: .7, side: THREE.DoubleSide, fog: false }), 0, 0, 0, m, false); r.rotation.x = Math.PI / 2 - .15;
    add(new THREE.SphereGeometry(30, 28, 20), new THREE.MeshStandardMaterial({ color: '#3f7fd8', emissive: '#1d4a9a', emissiveIntensity: .55, roughness: .8, fog: false }), OX + 170, 70, OZ - 90, scene, false);
    for (const [x, y, z, s, c] of [[-35, 34, -60, 5, '#c06bff'], [50, 26, 60, 3, '#7dffea'], [-70, 50, 30, 4, '#ff8fe0']]) { const a = add(new THREE.DodecahedronGeometry(s, 1), soft('#6e6a86', { roughness: 1, flatShading: true }), OX + x, y, OZ + z, scene, false); a.scale.set(1, .8, .9); const r = add(new THREE.TorusGeometry(s * 1.7, .16, 8, 48), neon(c, 2.2), 0, 0, 0, a, false); r.rotation.x = 1.3; for (const e of [-1, 1]) add(new THREE.SphereGeometry(s * .12, 10, 8), new THREE.MeshBasicMaterial({ color: c, fog: false }), e * s * .35, -s * .1, s * .78, a, false); SP4.spin.push(a); } }
  movers.push((t, dt) => { if (ENV.id !== 'space') return; for (const a of SP4.arrows) a.m.emissiveIntensity = .5 + 2.2 * Math.max(0, Math.sin(t * 5 - a.i * .9)); for (const a of SP4.spin) a.rotation.y += dt * .15; });
}

/* ================= 🏢 Hafen: Plattform mit Treppe, Tank-Schläuche, Klapp-Kuppeln, Kontrollraum zum Reingehen ================= */
AREAS.hafen = { id: 'hafen', n: 'Hafen-Kontrollraum', i: '🛰️', d: 'Laser-Werkstatt und Piloten-Bar', c: [1500, 3000], cx: 1500, cz: 3000, R: 14, g: 1, sp: 1, s: [0, 5], mp: [88, 62], indoor: true, th: { sky: ['#0c1040', '#151a55', '#1d2468', '#2a2f7a', '#1d2468', '#0c1040'], fog: ['#1d2468', 60, 200], hemi: ['#cfd6ff', '#5a5f90', .9], sun: ['#ffffff', 1.4] } };
MAPCOL.hafen = '#8a6bff';
const SP5 = { hoses: [], door: { x: AREAS.space.cx + 21, z: AREAS.space.cz + 21.5 } };
{ const A = AREAS.space; OX = A.cx; OZ = A.cz; const neon = (c, i = 1.6) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: .3, fog: false }), deck = soft('#5b5f78', { metalness: .4, roughness: .55 }), dark = soft('#3a3f52', { metalness: .6, roughness: .4 });
  cy(21, 0, 14.5, 7.9, .5, deck); cy(14.4, 0, 15.6, 3.5, .5, deck); cy(27.6, 0, 15.6, 3.5, .5, deck); add(new THREE.TorusGeometry(7.95, .07, 6, 60), neon('#7dffea'), OX + 21, .5, OZ + 14.5, scene, false).rotation.x = Math.PI / 2;
  bx(20.2, 0, 22.45, 3, .34, .55, dark); bx(20.2, 0, 23, 3, .17, .55, dark); for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(.06, .06, 1.1, 6), dark, OX + 20.2 + s * 1.6, .85, OZ + 22.3, scene, false); add(new THREE.SphereGeometry(.12, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff3a0', fog: false }), OX + 20.2 + s * 1.6, 1.45, OZ + 22.3, scene, false); }
  sign3('🚪 Kontrollraum', OX + 21, 4.3, OZ + 21.2, 3.6, '#7dffea');
  /* Schläuche von den Tanksäulen zu den Schiffen */
  SP2.pumps.forEach((p, i) => { const S = SHIP.list[i]; if (!S) return; const dx = S.x - p.x, dz = S.z - p.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, nx = -uz, nz = ux, pad = Math.max(.6, L - 4.9);
    const pts = [[p.x + ux * .5, 1.05, p.z + uz * .5], [p.x + ux * 1.1, .12, p.z + uz * 1.1], [p.x + ux * pad * .5 + nx * .7, .09, p.z + uz * pad * .5 + nz * .7], [p.x + ux * pad - nx * .3, .1, p.z + uz * pad - nz * .3], [S.x - ux * 4.4, .55, S.z - uz * 4.4], [S.x - ux * 2.2 + nx * .4, .52, S.z - uz * 2.2 + nz * .4], [S.x - ux * .5, 1.15, S.z - uz * .5]].map(a => new THREE.Vector3(...a));
    const m = new THREE.MeshStandardMaterial({ color: '#c23a4e', emissive: '#ff5a6e', emissiveIntensity: 0, roughness: .6 }), h = add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, .075, 8, false), m, 0, 0, 0, scene); add(new THREE.CylinderGeometry(.13, .1, .3, 10), dark, pts[6].x, pts[6].y, pts[6].z, h, false); SP5.hoses.push({ h, m, S }); });
  movers.push((t, dt) => { if (ENV.id !== 'space') return; for (const o of SP5.hoses) { o.h.visible = SHIP.cur !== o.S; o.m.emissiveIntensity = SHIP.turbo > 0 ? .6 + .5 * Math.sin(t * 6) : 0; }
    for (const S of SHIP.list) { const c = S.g.userData.can, open = SHIP.cur !== S && Math.hypot(P.x - S.x, P.z - S.z) < 7.5 ? .95 : 0; c.rotation.x += (open - c.rotation.x) * Math.min(1, dt * 4); } });
}
SAVE.dl = SAVE.dl || 0; const HAF = { w: { x: 0, z: 0 }, b: { x: 0, z: 0 }, crew: [] };
{ const A = AREAS.hafen; OX = A.cx; OZ = A.cz; const W = 24, D = 16, H = 7, neon = (c, i = 1.6) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: .3 }), dark = soft('#2f3350', { metalness: .5, roughness: .45 }), white = glossy('#f1f2fa'), purple = glossy('#8a6bff');
  const fc = cv(128, 128), fg = fc.getContext('2d'); fg.fillStyle = '#4a4f70'; fg.fillRect(0, 0, 128, 128); fg.strokeStyle = '#7dffea'; fg.globalAlpha = .45; fg.lineWidth = 3; fg.strokeRect(0, 0, 128, 128); fg.globalAlpha = 1; fg.fillStyle = '#565b80'; fg.fillRect(8, 8, 112, 112);
  const fl = add(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: tex(fc, 8, 5), roughness: .5, metalness: .2 }), OX, .01, OZ, scene, false); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true;
  const wc = cv(512, 256), wg = wc.getContext('2d'); wg.fillStyle = '#e9ebf7'; wg.fillRect(0, 0, 512, 256); wg.fillStyle = '#8a6bff'; wg.fillRect(0, 0, 512, 22); wg.fillRect(0, 214, 512, 42); for (let i = 0; i < 3; i++) { const x = 40 + i * 160; wg.fillStyle = '#070a26'; wg.beginPath(); if (wg.roundRect) wg.roundRect(x, 50, 112, 120, 40); else wg.rect(x, 50, 112, 120); wg.fill(); wg.fillStyle = '#fff'; for (let k = 0; k < 26; k++) wg.fillRect(x + 10 + Math.random() * 92, 60 + Math.random() * 100, 2, 2); wg.strokeStyle = '#7dffea'; wg.lineWidth = 5; wg.stroke(); }
  const wallM = new THREE.MeshStandardMaterial({ map: tex(wc, 1, 1), roughness: .7, emissive: '#ffffff', emissiveMap: tex(wc, 1, 1), emissiveIntensity: .25 });
  const wallP = (x, z, w, ry) => { const o = add(new THREE.PlaneGeometry(w, H), wallM, OX + x, H / 2, OZ + z, scene, false); o.rotation.y = ry; };
  wallP(0, -D / 2, W, 0); wallP(-W / 2, 0, D, Math.PI / 2); wallP(W / 2, 0, D, -Math.PI / 2);
  for (const [x, z, w, d] of [[0, -D / 2 - .3, W + 1, .6], [-W / 2 - .3, 0, .6, D], [W / 2 + .3, 0, .6, D], [0, D / 2 + .2, W + 1, .4]]) plat({ type: 'box', x: OX + x, z: OZ + z, w, d, top: 9, bottom: 0 });
  for (const x of [-7, 0, 7]) { add(new THREE.TorusGeometry(1.1, .09, 8, 28), neon('#7dffea', 2.4), OX + x, H - .5, OZ - 1, scene, false).rotation.x = Math.PI / 2; const L = new THREE.PointLight('#dfe6ff', 18, 22, 1.6); L.position.set(OX + x, H - 1.4, OZ - 1); scene.add(L); }
  /* großer Bildschirm mit Radar */
  const sc = cv(512, 256), sg = sc.getContext('2d'); sg.fillStyle = '#06122e'; sg.fillRect(0, 0, 512, 256); sg.strokeStyle = '#7dffea'; sg.lineWidth = 3; for (const r of [40, 75, 110]) { sg.beginPath(); sg.arc(150, 128, r, 0, TAU); sg.stroke(); } sg.beginPath(); sg.moveTo(40, 128); sg.lineTo(260, 128); sg.moveTo(150, 18); sg.lineTo(150, 238); sg.stroke(); sg.fillStyle = '#ff8fe0'; for (const [x, y] of [[120, 90], [190, 150], [165, 70], [100, 160]]) { sg.beginPath(); sg.arc(x, y, 7, 0, TAU); sg.fill(); } sg.fillStyle = '#fff'; sg.font = '800 30px system-ui'; sg.fillText('HAFEN-RADAR', 290, 70); sg.fillStyle = '#7dffea'; sg.font = '700 24px system-ui'; sg.fillText('3 Schiffe bereit', 290, 120); sg.fillText('16 Blasen im All', 290, 160); sg.fillStyle = '#ffd23f'; sg.fillText('Guten Flug!', 290, 200);
  add(new THREE.BoxGeometry(8.4, 4.4, .2), dark, OX, 3.9, OZ - D / 2 + .15, scene, false); add(new THREE.PlaneGeometry(8, 4), new THREE.MeshBasicMaterial({ map: tex(sc, 1, 1) }), OX, 3.9, OZ - D / 2 + .27, scene, false);
  const desk = (x, z, w, col) => { add(new THREE.BoxGeometry(w, 1, 1.1), white, OX + x, .5, OZ + z, scene); add(new THREE.BoxGeometry(w + .1, .12, 1.2), glossy(col), OX + x, 1.06, OZ + z, scene, false); plat({ type: 'box', x: OX + x, z: OZ + z, w, d: 1.1, top: 1.1, bottom: 0 }); };
  /* Leitstand in der Mitte mit Holo-Kugel */
  desk(0, -4.6, 6, '#8a6bff'); for (const x of [-2, 0, 2]) { const s = add(new THREE.PlaneGeometry(1.5, .9), new THREE.MeshBasicMaterial({ color: ['#7dffea', '#ffd23f', '#ff8fe0'][(x + 2) / 2] }), OX + x, 1.75, OZ - 4.8, scene, false); s.rotation.x = -.25; }
  cy(0, 0, 0, 1.5, .35, purple); const holo = add(new THREE.SphereGeometry(1.1, 18, 12), new THREE.MeshBasicMaterial({ color: '#7dffea', wireframe: true, transparent: true, opacity: .7 }), OX, 2.1, OZ, scene, false), hring = add(new THREE.TorusGeometry(1.6, .04, 6, 40), neon('#ff8fe0', 2.4), OX, 2.1, OZ, scene, false); hring.rotation.x = 1.2; solids.push({ x: OX, z: OZ, r: 1.5 });
  /* Laser-Werkstatt links */
  HAF.w = { x: OX - 8.4, z: OZ - 2.5 }; desk(-9.6, -2.5, 1.4, '#ff5fa8'); add(new THREE.BoxGeometry(.4, 3.2, 5), dark, OX - W / 2 + .3, 1.6, OZ - 2.5, scene, false); for (let k = 0; k < 2; k++) { const c = add(new THREE.CylinderGeometry(.13, .17, 2.6, 12), dark, OX - W / 2 + .7, 2.3 - k * .9, OZ - 2.5, scene, false); c.rotation.x = Math.PI / 2; add(new THREE.SphereGeometry(.17, 10, 8), neon(k ? '#ff8fe0' : '#7dffea', 2.4), OX - W / 2 + .7, 2.3 - k * .9, OZ - 1.15, scene, false); }
  sign3('🔧 Laser-Werkstatt', OX - 8.6, 4.6, OZ - 2.5, 3.6, '#ff8fe0');
  /* Piloten-Bar rechts */
  HAF.b = { x: OX + 8.4, z: OZ - 2.5 }; desk(9.6, -2.5, 1.4, '#63dd7c'); for (let k = 0; k < 3; k++) { add(new THREE.CylinderGeometry(.16, .13, .4, 12), glossy(['#ff5a6e', '#63dd7c', '#ffd23f'][k]), OX + 9.6, 1.32, OZ - 3 + k * .5, scene, false); } const sl = add(new THREE.CylinderGeometry(1.2, 1.2, .3, 24, 1, false, 0, Math.PI), glossy('#2f9d4b'), OX + W / 2 - .4, 3.4, OZ - 2.5, scene, false); sl.rotation.set(0, 0, Math.PI / 2); const sl2 = add(new THREE.CylinderGeometry(1.03, 1.03, .32, 24, 1, false, 0, Math.PI), glossy('#ff5a6e'), OX + W / 2 - .42, 3.4, OZ - 2.5, scene, false); sl2.rotation.set(0, 0, Math.PI / 2);
  sign3('🍉 Piloten-Bar', OX + 8.6, 5.4, OZ - 2.5, 3.4, '#b8ffd0');
  for (const x of [-5, 5]) { cy(x, 0, 3.5, .55, .55, glossy('#ff8fc8')); }
  [[-2.4, -3.2, 2], [2.4, -3.2, 9], [8.6, -4.2, 14]].forEach(([x, z, pi], i) => { const w = makeSquishy(PRODUCTS[pi % PRODUCTS.length]); w.root.userData.kind = 'deco'; w.root.scale.setScalar(.8); w.root.position.set(OX + x, 0, OZ + z); w.root.rotation.y = i === 2 ? -1.2 : Math.PI; add(new THREE.SphereGeometry(.62, 16, 8, 0, TAU, 0, Math.PI / 2), glossy(i === 2 ? '#63dd7c' : '#ffd23f'), 0, 1.05, 0, w.root); scene.add(w.root); HAF.crew.push(w.root); });
  { const ec = cv(256, 96), eg = ec.getContext('2d'); eg.fillStyle = '#7dffea'; eg.fillRect(0, 0, 256, 96); eg.fillStyle = '#1d1a26'; eg.font = '800 44px system-ui'; eg.textAlign = 'center'; eg.textBaseline = 'middle'; eg.fillText('AUSGANG', 128, 50); const m = add(new THREE.PlaneGeometry(4.4, 1.5), new THREE.MeshBasicMaterial({ map: tex(ec, 1, 1) }), OX, .03, OZ + D / 2 - .95, scene, false); m.rotation.x = -Math.PI / 2; for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(.1, .1, 1.2, 8), neon('#7dffea', 2), OX + sx * 2.4, .6, OZ + D / 2 - .3, scene, false); }
  movers.push((t, dt) => { if (ENV.id !== 'hafen') return; holo.rotation.y = t * .6; hring.rotation.z = t; HAF.crew.forEach((r, i) => { r.position.y = Math.abs(Math.sin(t * 3 + i * 2)) * .12; }); });
}
function hafenAct(px, pz) {
  if (ENV.id === 'space') { const d = SP5.door; if (P.y > .3 && P.y < 2 && Math.hypot(px - d.x, pz - d.z) < 1.7) return { k: 'hin', t: '🚪 In den Kontrollraum gehen', fn: () => { goArea('hafen'); showBanner('🛰️ Willkommen im Hafen-Kontrollraum!'); } }; return null; }
  if (pz > AREAS.hafen.cz + 6.3 && Math.abs(px - AREAS.hafen.cx) < 2.4) return { k: 'hout', t: '🚪 Nach draußen', fn: () => { goArea('space'); if (ENV.id === 'space') { P.x = SP5.door.x; P.z = SP5.door.z + .4; P.y = .6; cam.az = Math.PI; } } };
  if (Math.hypot(px - HAF.w.x, pz - HAF.w.z) < 2.6) return SAVE.dl ? { k: 'dl1', t: '🔧 Doppel-Laser ist eingebaut ✔' } : { k: 'dl', t: '🔧 Doppel-Laser kaufen · 150 🪙', fn: () => { if (SAVE.coins < 150) { toast(`Dir fehlen noch ${150 - SAVE.coins} Münzen.`); return; } SAVE.coins -= 150; SAVE.dl = 1; paintGame(); saveT = .1; Snd.yay(); shake = .3; puff(HAF.w.x, 2, HAF.w.z, 60, ['#7dffea', '#ff8fe0', '#ffffff'], 6, 6); showBanner('🔧 Doppel-Laser eingebaut! Deine Schiffe schießen jetzt doppelt so schnell.'); } };
  if (Math.hypot(px - HAF.b.x, pz - HAF.b.z) < 2.6) return SHIP.turbo > 0 ? { k: 'bar1', t: '🍉 Turbo-Saft getrunken: Turbo ist bereit' } : { k: 'bar', t: '🍉 Turbo-Saft trinken · 5 🪙', fn: () => { if (SAVE.coins < 5) { toast('Dir fehlen Münzen.'); return; } SAVE.coins -= 5; SHIP.turbo = 40; quest('tank'); paintGame(); saveT = .1; Snd.tone(300, 900, .6, 'sine', .08); puff(HAF.b.x, 1.6, HAF.b.z, 30, ['#ff5a6e', '#63dd7c'], 4, 4); showBanner('🍉 Lecker! Dein nächster Flug hat 40 Sekunden Turbo'); } };
  return null; }
Object.assign(MS.game, { SP5, HAF, hafenAct });

/* ================= 🌄 Abenteuer-Land: große Welt mit Sammeln, Rucksack, Werkzeug, Blöcke bauen, Tieren, Matschis, Tag/Nacht, Regen ================= */
AREAS.land = { id: 'land', n: 'Abenteuer-Land', i: '🌄', d: 'Sammeln, bauen, Tiere, Tag und Nacht', c: [0, 6000], cx: 0, cz: 6000, R: 95, g: 1, sp: 1, s: [0, 8], mp: [50, 8], th: { sky: ['#3f8fe0', '#8cc6f2', '#d6ecf5', '#eaf6e6', '#a6d6a0', '#5aa860'], fog: ['#cfe8d8', 50, 260], hemi: ['#f4ffec', '#5a9a60', .85], sun: ['#fff1c8', 2.4] } };
MAPCOL.land = '#7ccf7a'; APPS.push(['🎒', 'Rucksack', 'o:land', '#d9f7d0']);
{ const L0 = SAVE.land || {}; SAVE.land = { m: L0.m || 'abenteuer', inv: Object.assign({ h: 0, s: 0, k: 0, m: 0, bh: 0, bs: 0, bg: 0 }, L0.inv), axt: L0.axt || 0, hacke: L0.hacke || 0, blocks: Array.isArray(L0.blocks) ? L0.blocks : [], hp: L0.hp || 5, job: L0.job || 0 }; }
const LD = { nodes: [], blocks: [], animals: [], foes: [], time: 40, night: 0, build: false, bt: 'bh', inv: 0, rainT: 30, rain: false, skyT: 0, G: 1.5 },
  LMODE = { abenteuer: ['🗺️', 'Abenteuer', '5 Herzen. Nachts kommen Matschis.', 5], kreativ: ['🎨', 'Kreativ', 'Unendlich viele Blöcke, keine Matschis.', 5], schwer: ['🔥', 'Schwer', 'Nur 3 Herzen, schnelle Matschis. Bei K.o. ist der Rucksack leer.', 3] },
  LRES = { h: ['🪵', 'Holz', 2], s: ['🪨', 'Stein', 3], k: ['💎', 'Kristall', 12], m: ['🍉', 'Melone', 5] }, LBL = { bh: ['🟫', 'Holz-Block', '#b07a45', 'h'], bs: ['⬜', 'Stein-Block', '#a4a7ba', 's'], bg: ['🟦', 'Glas-Block', '#9fe8ff', 'k'] },
  LJOBS = [['h', 10, 60], ['s', 8, 70], ['m', 5, 60], ['k', 3, 90]];
const ldMax = () => LMODE[SAVE.land.m][3], ldChip = ui('g-land', '');
function ldPaint() { const L = SAVE.land, I = L.inv; ldChip.classList.toggle('on', ENV.id === 'land'); if (ENV.id !== 'land') return;
  ldChip.innerHTML = `<span>${'❤️'.repeat(Math.max(0, L.hp))}${'🖤'.repeat(Math.max(0, ldMax() - L.hp))}</span><span>${LD.night > .5 ? '🌙' : '☀️'}${LD.rain ? '🌧️' : ''}</span><span>🪵${I.h} 🪨${I.s} 💎${I.k} 🍉${I.m}</span><button data-o2="land">🎒 Rucksack</button><button data-q="ld:build" class="${LD.build ? 'on' : ''}">🧱 Bauen${LD.build ? ' an' : ''}</button>` + (LD.build ? Object.entries(LBL).map(([k, b]) => `<button data-q="ld:bt:${k}" class="${LD.bt === k ? 'on' : ''}">${b[0]} ${L.m === 'kreativ' ? '∞' : I[k]}</button>`).join('') + '<button data-q="ld:rem">⛏️ Abbauen</button>' : ''); }
ldChip.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); if (b.dataset.o2) openPick('land'); else qAct(b.dataset.q); });
function landHTML() { const L = SAVE.land, I = L.inv, can = (...a) => a.every(([k, n]) => I[k] >= n), btn = (id, txt, ok) => `<button data-q="ld:${id}" ${ok ? '' : 'disabled'}>${txt}</button>`;
  let h = '<h3>🎒 Rucksack</h3><p class="g-sub">Sammle im Abenteuer-Land Holz, Stein, Kristalle und Melonen. Daraus baust du Werkzeug und Blöcke.</p><div class="g-skills">';
  for (const [k, r] of Object.entries(LRES)) h += `<div><i>${r[0]}</i><b>${r[1]}: ${I[k]}</b><span>Verkaufen bringt ${r[2]} 🪙 pro Stück</span>${btn('sell:' + k, 'Alle verkaufen', I[k] > 0)}</div>`;
  h += '</div><h3 class="g-h2">🔨 Werkbank</h3><div class="g-skills">';
  h += `<div><i>🪓</i><b>Axt</b><span>Doppelt so viel Holz · kostet 3 🪵 + 2 🪨</span>${L.axt ? '<p>✔ gebaut</p>' : btn('axt', 'Bauen', can(['h', 3], ['s', 2]))}</div>`;
  h += `<div><i>⛏️</i><b>Spitzhacke</b><span>Doppelt Stein und du kannst Kristalle abbauen · 2 🪵 + 3 🪨</span>${L.hacke ? '<p>✔ gebaut</p>' : btn('hacke', 'Bauen', can(['h', 2], ['s', 3]))}</div>`;
  for (const [k, b] of Object.entries(LBL)) h += `<div><i>${b[0]}</i><b>${b[1]}: ${L.m === 'kreativ' ? '∞' : I[k]}</b><span>1 ${LRES[b[3]][0]} ergibt 2 Blöcke</span>${btn('mk:' + k, '2 Blöcke machen', I[b[3]] >= 1)}</div>`;
  h += `<div><i>🍉</i><b>Melone essen</b><span>Gibt ein Herz zurück</span>${btn('eat', 'Essen', I.m > 0 && L.hp < ldMax())}</div></div><h3 class="g-h2">Spielart</h3><div class="g-cards">`;
  for (const [k, m] of Object.entries(LMODE)) h += `<button data-q="ld:mode:${k}" class="${L.m === k ? 'on' : ''}"><i>${m[0]}</i><b>${m[1]}</b><span>${m[2]}</span></button>`;
  return h + `</div><p class="g-sub">Du hast ${LD.blocks.length} Blöcke gebaut. ${btn('wipe', '🧹 Alle Blöcke wegräumen', LD.blocks.length > 0)}</p>` + (ENV.id === 'land' ? '' : '<p class="g-sub"><button data-a="land">🌄 Ins Abenteuer-Land reisen</button></p>'); }
{ const op0 = openPick; openPick = function (kind, html) { op0(kind, html); if (kind === 'land') pickBox.firstChild.insertAdjacentHTML('beforeend', landHTML()); };
  const q0 = qAct; qAct = function (id) { if (id.slice(0, 3) !== 'ld:') return q0(id); const [, a, k] = id.split(':'), L = SAVE.land, I = L.inv; let re = true;
    if (a === 'build') { LD.build = !LD.build; re = false; if (LD.build) showBanner('🧱 Bauen an: Stell dich hin, schau in eine Richtung und drück E. Taste R baut ab.'); }
    else if (a === 'bt') { LD.bt = k; re = false; } else if (a === 'rem') { ldRemove(); re = false; }
    else if (a === 'sell') { const n = I[k]; if (n) { I[k] = 0; earn(n * LRES[k][2]); Snd.yay(); } }
    else if (a === 'axt' && !L.axt && I.h >= 3 && I.s >= 2) { I.h -= 3; I.s -= 2; L.axt = 1; Snd.yay(); showBanner('🪓 Axt gebaut! Jetzt gibt es doppelt Holz.'); }
    else if (a === 'hacke' && !L.hacke && I.h >= 2 && I.s >= 3) { I.h -= 2; I.s -= 3; L.hacke = 1; Snd.yay(); showBanner('⛏️ Spitzhacke gebaut! Jetzt kannst du Kristalle abbauen.'); }
    else if (a === 'mk' && I[LBL[k][3]] >= 1) { I[LBL[k][3]]--; I[k] += 2; Snd.pop(); }
    else if (a === 'eat' && I.m > 0 && L.hp < ldMax()) { I.m--; L.hp++; Snd.tone(500, 900, .25, 'sine', .08); }
    else if (a === 'mode' && LMODE[k]) { L.m = k; L.hp = ldMax(); for (const f of LD.foes) f.on = false; showBanner(`${LMODE[k][0]} Spielart: ${LMODE[k][1]}`); }
    else if (a === 'wipe') { while (LD.blocks.length) ldDrop(LD.blocks[LD.blocks.length - 1], true); L.blocks = []; }
    saveT = .2; ldPaint(); if (re && !pickBox.hidden) openPick('land'); return true; }; }
const ldCell = () => { const g = LD.G, fx = Math.sin(P.head), fz = Math.cos(P.head); return [Math.round((P.x + fx * 2) / g), Math.round((P.z + fz * 2) / g)]; }, ldCol = (ix, iz) => LD.blocks.filter(b => b.ix === ix && b.iz === iz);
const LBG = new THREE.BoxGeometry(1.5, 1.5, 1.5), LBM = {};
function ldMesh(ix, iy, iz, t) { const g = LD.G, m = LBM[t] || (LBM[t] = t === 'bg' ? new THREE.MeshPhysicalMaterial({ color: LBL[t][2], transparent: true, opacity: .45, roughness: .05 }) : soft(LBL[t][2], { roughness: .85, map: LD.btex })), o = add(LBG, m, ix * g, iy * g + g / 2, iz * g, scene); o.receiveShadow = true;
  const b = { ix, iy, iz, t, o, p: plat({ type: 'box', x: ix * g, z: iz * g, w: g, d: g, top: iy * g + g, bottom: iy * g }) }; LD.blocks.push(b); return b; }
function ldDrop(b, quiet) { scene.remove(b.o); let i = platforms.indexOf(b.p); if (i >= 0) platforms.splice(i, 1); i = LD.blocks.indexOf(b); if (i >= 0) LD.blocks.splice(i, 1); if (!quiet) puff(b.o.position.x, b.o.position.y, b.o.position.z, 16, [LBL[b.t][2], '#ffffff'], 3, 3); }
const ldSave = () => { SAVE.land.blocks = LD.blocks.map(b => [b.ix, b.iy, b.iz, b.t]); saveT = .3; };
function ldPlace() { const L = SAVE.land, [ix, iz] = ldCell(), g = LD.G, x = ix * g, z = iz * g, A = AREAS.land, col = ldCol(ix, iz);
  if (L.m !== 'kreativ' && L.inv[LD.bt] < 1) { toast('Du hast keinen Block mehr. Mach neue im Rucksack.'); return; }
  if (Math.hypot(x - A.cx, z - A.cz) > A.R - 3 || LD.no.some(n => Math.hypot(x - n[0], z - n[1]) < n[2]) || col.length >= 8 || LD.blocks.length >= 500) { toast('Hier kannst du nicht bauen.'); Snd.tone(200, 120, .2, 'sine', .1); return; }
  if (L.m !== 'kreativ') L.inv[LD.bt]--; ldMesh(ix, col.length, iz, LD.bt); Snd.tone(300, 500, .08, 'square', .06); puff(x, col.length * g + g, z, 8, [LBL[LD.bt][2]], 2, 2); ldSave(); ldPaint(); }
function ldRemove() { const [ix, iz] = ldCell(), col = ldCol(ix, iz).sort((a, b) => b.iy - a.iy), b = col[0]; if (!b) { toast('Da ist kein Block.'); return; } if (SAVE.land.m !== 'kreativ') SAVE.land.inv[b.t]++; ldDrop(b); Snd.tone(500, 250, .1, 'square', .06); ldSave(); ldPaint(); }
addEventListener('keydown', e => { if (!active || ENV.id !== 'land' || !pickBox.hidden || e.target.closest('input')) return; if (e.key === 'b') qAct('ld:build'); else if (e.key === 'r' && LD.build) ldRemove(); });
{ const A = AREAS.land; OX = A.cx; OZ = A.cz; const R = A.R, rockM = soft('#8f8c9f', { roughness: 1, flatShading: true }), rockD = soft('#6f6c82', { roughness: 1, flatShading: true }), wood = soft('#7a4f2a', { roughness: .9 }), leafM = [soft('#2f8f45', { roughness: .9, flatShading: true }), soft('#3fae55', { roughness: .9, flatShading: true }), soft('#5cbf5a', { roughness: .9, flatShading: true })];
  const gc = cv(256, 256), gg = gc.getContext('2d'); gg.fillStyle = '#6fbf63'; gg.fillRect(0, 0, 256, 256); for (let i = 0; i < 900; i++) { gg.fillStyle = pick(['#63b257', '#7ccb6e', '#5aa84f', '#86d478']); gg.fillRect(Math.random() * 256, Math.random() * 256, 3, 6); } floorOf(R, tex(gc, 40, 40));
  const bc = cv(64, 64), bg2 = bc.getContext('2d'); bg2.fillStyle = '#fff'; bg2.fillRect(0, 0, 64, 64); bg2.strokeStyle = 'rgba(0,0,0,.22)'; bg2.lineWidth = 4; bg2.strokeRect(0, 0, 64, 64); bg2.beginPath(); bg2.moveTo(0, 32); bg2.lineTo(64, 32); bg2.moveTo(32, 0); bg2.lineTo(32, 32); bg2.stroke(); LD.btex = tex(bc, 1, 1);
  LD.no = [[OX, OZ + 8, 7], [OX - 55, OZ - 40, 27], [OX + 42, OZ + 40, 20], [OX + 18, OZ - 6, 15], [OX + 56, OZ - 46, 11]];
  /* Berg mit Stufen, Schnee und Truhe */
  { const mx = -55, mz = -40; [[24, 3], [19, 6.2], [14.5, 9.6], [10.5, 13.2], [7, 17], [4, 20.5]].forEach(([r, top], i, a) => { const bot = i ? a[i - 1][1] : 0, o = add(new THREE.CylinderGeometry(r, r + 3.2, top - bot, 9), i > 3 ? soft('#f4f7ff', { roughness: .9, flatShading: true }) : i % 2 ? rockD : rockM, OX + mx, (top + bot) / 2, OZ + mz, scene); o.rotation.y = i * .6; o.receiveShadow = true; plat({ type: 'cyl', x: OX + mx, z: OZ + mz, r, top, bottom: 0 });
      for (let k = 0; k < 3; k++) { const an = i * 1.9 + k * TAU / 3, rr = r + 1.2; for (let s = 0; s < 3; s++) { const h = bot + (top - bot) * (s + 1) / 4; cy(mx + Math.cos(an + s * .16) * (rr + (2 - s) * 1.1), 0, mz + Math.sin(an + s * .16) * (rr + (2 - s) * 1.1), 1.15, h, rockD); } } });
    chest(OX + mx, 20.5, OZ + mz, true); sign3('⛰️ Melonen-Berg', OX + mx + 20, 6, OZ + mz + 22, 4.4); }
  /* See, Fluss, Steg */
  { const w = new THREE.MeshPhysicalMaterial({ color: '#3fa9e8', roughness: .15, transparent: true, opacity: .88, emissive: '#1d6fb0', emissiveIntensity: .25 }); LD.water = flat(new THREE.CircleGeometry(18, 48), w, OX + 42, OZ + 40, .05); flat(new THREE.RingGeometry(18, 19.6, 48), soft('#e8d9a6', { roughness: 1 }), OX + 42, OZ + 40, .04);
    const pts = []; for (let k = 0; k <= 14; k++) { const u = k / 14; pts.push([-34 + u * 62 + Math.sin(u * 7) * 5, -22 + u * 50 + Math.cos(u * 5) * 4]); } for (let k = 0; k < 14; k++) { const [x0, z0] = pts[k], [x1, z1] = pts[k + 1], Ls = Math.hypot(x1 - x0, z1 - z0), s = flat(new THREE.PlaneGeometry(4.2, Ls + 1.2), w, OX + (x0 + x1) / 2, OZ + (z0 + z1) / 2, .045); s.rotation.z = Math.atan2(x1 - x0, z1 - z0); }
    for (let k = 0; k < 7; k++) bx(42 - 17 + k * 1.5, .25, 40 - 19.5 + k * 1.1, 1.6, .2, 2.4, wood); sign3('🏞️ Enten-See', OX + 30, 4.2, OZ + 20, 3.8); }
  /* Dorf */
  { const house = (x, z, ry, c, rc) => { const g = new THREE.Group(); g.position.set(OX + x, 0, OZ + z); g.rotation.y = ry; scene.add(g); add(new THREE.BoxGeometry(5, 3.2, 4.4), soft(c, { roughness: .9 }), 0, 1.6, 0, g); const rf = add(new THREE.ConeGeometry(4.3, 2.6, 4), soft(rc, { roughness: .8 }), 0, 4.5, 0, g); rf.rotation.y = Math.PI / 4; rf.scale.set(1, 1, .9); add(new THREE.BoxGeometry(1.1, 2, .1), wood, 0, 1, 2.23, g, false); for (const s of [-1, 1]) add(new THREE.BoxGeometry(1, 1, .1), new THREE.MeshStandardMaterial({ color: '#fff3b0', emissive: '#ffd866', emissiveIntensity: .8 }), s * 1.6, 1.9, 2.23, g, false); add(new THREE.BoxGeometry(.6, 1.6, .6), soft('#b05a4a'), 1.3, 5, -.6, g); solids.push({ x: OX + x, z: OZ + z, r: 3.2 }); };
    house(12, -12, .3, '#ffe2b8', '#e0584f'); house(24, -10, -.4, '#d9f0ff', '#4f8fe0'); house(27, 0, -1.3, '#ffe9f2', '#c25fb0'); house(10, -1, 1.1, '#e9ffd9', '#4fae5c');
    cy(18, 0, -5, 1.4, .9, rockM); add(new THREE.CylinderGeometry(1.15, 1.15, .1, 20), new THREE.MeshStandardMaterial({ color: '#3fa9e8', roughness: .1 }), OX + 18, .92, OZ - 5, scene, false); for (const s of [-1, 1]) add(new THREE.BoxGeometry(.15, 2.2, .15), wood, OX + 18 + s * 1.2, 1.9, OZ - 5, scene, false); add(new THREE.ConeGeometry(1.9, 1, 4), soft('#e0584f'), OX + 18, 3.5, OZ - 5, scene).rotation.y = Math.PI / 4;
    sign3('🏘️ Melonen-Dorf', OX + 18, 7.6, OZ - 6, 4.6, '#ffe9a6');
    const npc = (x, z, pi, hat) => { const w = makeSquishy(PRODUCTS[pi % PRODUCTS.length]); w.root.userData.kind = 'deco'; w.root.position.set(OX + x, 0, OZ + z); add(new THREE.ConeGeometry(.7, .6, 16), glossy(hat), 0, 1.25, 0, w.root); scene.add(w.root); solids.push({ x: OX + x, z: OZ + z, r: .7 }); return { x: OX + x, z: OZ + z, r: w.root }; };
    LD.trader = npc(15, -6.5, 3, '#ffd23f'); LD.boss = npc(21.5, -3, 11, '#ff5fa8'); add(new THREE.BoxGeometry(2.6, .9, 1), wood, OX + 15, .45, OZ - 5.2, scene); add(new THREE.BoxGeometry(3, .1, 1.6), soft('#e0584f'), OX + 15, 2.5, OZ - 5.6, scene, false); for (const s of [-1, 1]) add(new THREE.BoxGeometry(.1, 2.5, .1), wood, OX + 15 + s * 1.3, 1.25, OZ - 5, scene, false); }
  portal(OX + 6.5, OZ + 9.5, '#ffd23f', '🏡 Zurück', 'hub', OX, OZ);
  /* Höhle mit Kristallen */
  { const cxx = 56, czz = -46; for (let k = 0; k < 11; k++) { const a = .9 + k * (TAU - 1.3) / 10, r = 8; const o = add(new THREE.DodecahedronGeometry(rand(3.2, 4.4), 0), k % 2 ? rockD : rockM, OX + cxx + Math.cos(a) * r, 2.2, OZ + czz + Math.sin(a) * r, scene); o.rotation.set(rand(0, 3), rand(0, 3), 0); solids.push({ x: OX + cxx + Math.cos(a) * r, z: OZ + czz + Math.sin(a) * r, r: 3 }); }
    const roof = add(new THREE.SphereGeometry(10.5, 10, 6, 0, TAU, 0, Math.PI / 2.4), soft('#5d5a70', { roughness: 1, flatShading: true, side: THREE.DoubleSide }), OX + cxx, 3.4, OZ + czz, scene); const Lc = new THREE.PointLight('#9f7bff', 26, 22, 1.5); Lc.position.set(OX + cxx, 3, OZ + czz); scene.add(Lc); sign3('💎 Kristall-Höhle', OX + cxx + 7, 7.5, OZ + czz + 11, 4.2, '#d9c8ff'); LD.cave = [cxx, czz]; }
  /* Rohstoff-Knoten */
  const node = (kind, x, z, mesh, hp, sol) => { const n = { kind, x: OX + x, z: OZ + z, g: mesh, hp, max: hp, wait: 0, sol: sol ? { x: OX + x, z: OZ + z, r: sol, h: 3 } : null, r0: sol }; if (n.sol) solids.push(n.sol); LD.nodes.push(n); };
  const free = (x, z, pad = 0) => Math.hypot(x, z) < R - 6 && !LD.no.some(n => Math.hypot(OX + x - n[0], OZ + z - n[1]) < n[2] + pad) && !(Math.abs(x) < 9 && Math.abs(z - 8) < 9);
  let made = 0, tries = 0; while (made < 80 && tries++ < 900) { const forest = made < 52, x = forest ? rand(-85, -6) : rand(-88, 88), z = forest ? rand(2, 86) : rand(-88, 88); if (!free(x, z, 1)) continue; const g = new THREE.Group(), s = rand(.85, 1.5); g.position.set(OX + x, 0, OZ + z); g.scale.setScalar(s); scene.add(g); add(new THREE.CylinderGeometry(.28, .4, 2.2, 7), wood, 0, 1.1, 0, g); const pine = Math.random() < .55; if (pine) for (let k = 0; k < 3; k++) add(new THREE.ConeGeometry(1.7 - k * .4, 1.8, 7), leafM[k], 0, 2.5 + k * 1.1, 0, g); else { add(new THREE.DodecahedronGeometry(1.6, 0), leafM[made % 3], 0, 3.3, 0, g); add(new THREE.DodecahedronGeometry(1.1, 0), leafM[(made + 1) % 3], .9, 2.8, .4, g); } node('h', x, z, g, 3, .45); made++; }
  made = 0; tries = 0; while (made < 30 && tries++ < 600) { const nearM = made < 14, a = rand(0, TAU), x = nearM ? -55 + Math.cos(a) * rand(29, 38) : rand(-85, 85), z = nearM ? -40 + Math.sin(a) * rand(29, 38) : rand(-85, 85); if (!free(x, z, 1)) continue; const g = new THREE.Group(); g.position.set(OX + x, 0, OZ + z); scene.add(g); const o = add(new THREE.DodecahedronGeometry(rand(.8, 1.2), 0), made % 2 ? rockM : rockD, 0, .6, 0, g); o.rotation.set(rand(0, 3), rand(0, 3), 0); add(new THREE.DodecahedronGeometry(.5, 0), rockM, .8, .35, .3, g); node('s', x, z, g, 3, 1); made++; }
  for (let k = 0; k < 9; k++) { const a = k * TAU / 9, r = k % 2 ? 5 : 2.6, x = LD.cave[0] + Math.cos(a) * r, z = LD.cave[1] + Math.sin(a) * r, g = new THREE.Group(), c = pick(['#b98aff', '#7dd8ff', '#ff8fe0']), m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .9, roughness: .15, flatShading: true }); g.position.set(OX + x, 0, OZ + z); scene.add(g); for (let j = 0; j < 3; j++) { const o = add(new THREE.ConeGeometry(.28, rand(.9, 1.6), 5), m, rand(-.3, .3), .6, rand(-.3, .3), g, false); o.rotation.set(rand(-.4, .4), 0, rand(-.4, .4)); } node('k', x, z, g, 2, .5); }
  made = 0; tries = 0; while (made < 16 && tries++ < 400) { const x = rand(-20, 80), z = rand(-80, 14); if (!free(x, z, 2)) continue; const g = new THREE.Group(); g.position.set(OX + x, 0, OZ + z); scene.add(g); const o = add(new THREE.SphereGeometry(.55, 14, 10), glossy('#2f9d4b'), 0, .45, 0, g); o.scale.set(1.25, 1, 1); for (let j = 0; j < 4; j++) add(new THREE.ConeGeometry(.35, .08, 6), leafM[1], Math.cos(j * 1.6) * .8, .05, Math.sin(j * 1.6) * .8, g, false); node('m', x, z, g, 1, 0); made++; }
  for (let k = 0; k < 90; k++) { const x = rand(-90, 90), z = rand(-90, 90); if (!free(x, z)) continue; const c = pick(['#ff8fc8', '#ffd23f', '#ffffff', '#c98aff']); add(new THREE.SphereGeometry(.14, 6, 5), soft(c), OX + x, .3, OZ + z, scene, false); add(new THREE.CylinderGeometry(.02, .02, .3, 4), leafM[0], OX + x, .15, OZ + z, scene, false); }
  /* Tiere: Hasen und Enten */
  for (let k = 0; k < 9; k++) { const g = new THREE.Group(), w = glossy(k % 3 ? '#ffffff' : '#d9b38c'); add(new THREE.SphereGeometry(.42, 12, 10), w, 0, .42, 0, g).scale.set(1, .9, 1.25); add(new THREE.SphereGeometry(.28, 12, 10), w, 0, .75, .42, g); for (const s of [-1, 1]) { add(new THREE.CapsuleGeometry(.07, .36, 4, 8), w, s * .12, 1.15, .38, g, false); add(new THREE.SphereGeometry(.035, 6, 5), new THREE.MeshBasicMaterial({ color: '#1d1a26' }), s * .11, .8, .68, g, false); } add(new THREE.SphereGeometry(.12, 8, 6), glossy('#ffffff'), 0, .45, -.5, g, false); let x, z; do { x = rand(-70, 70); z = rand(-70, 70); } while (!free(x, z, 2)); g.position.set(OX + x, 0, OZ + z); scene.add(g); LD.animals.push({ g, x: OX + x, z: OZ + z, hx: OX + x, hz: OZ + z, a: rand(0, TAU), t: rand(0, 3), hop: 0, cd: 0, kind: 'hase' }); }
  for (let k = 0; k < 5; k++) { const g = new THREE.Group(), y = glossy('#ffe066'); add(new THREE.SphereGeometry(.36, 12, 10), y, 0, .25, 0, g).scale.set(1, .8, 1.3); add(new THREE.SphereGeometry(.22, 12, 10), y, 0, .6, .32, g); add(new THREE.ConeGeometry(.09, .22, 6), glossy('#ff9838'), 0, .58, .58, g, false).rotation.x = Math.PI / 2; scene.add(g); LD.animals.push({ g, a: k * TAU / 5, r: 6 + k * 2.2, cd: 0, kind: 'ente', x: 0, z: 0 }); }
  /* Matschis (nachts) */
  for (let k = 0; k < 6; k++) { const g = new THREE.Group(), m = glossy('#7a5a3c'); add(new THREE.SphereGeometry(.7, 14, 10), m, 0, .55, 0, g).scale.set(1, .8, 1); for (const s of [-1, 1]) { add(new THREE.SphereGeometry(.14, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), s * .25, .72, .55, g, false); add(new THREE.SphereGeometry(.07, 6, 5), new THREE.MeshBasicMaterial({ color: '#1d1a26' }), s * .25, .72, .67, g, false); } g.visible = false; scene.add(g); LD.foes.push({ g, x: 0, z: 0, on: false, s: 0, wait: rand(0, 8) }); }
  /* Regen */
  { const n = 700, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { pos[i * 3] = rand(-26, 26); pos[i * 3 + 1] = rand(0, 22); pos[i * 3 + 2] = rand(-26, 26); } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); LD.rainP = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#bfe2ff', size: .16, transparent: true, opacity: .75 })); LD.rainP.visible = false; LD.rainP.frustumCulled = false; scene.add(LD.rainP); }
  LD.ghost = add(LBG, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .35, depthWrite: false }), 0, 0, 0, scene, false); LD.ghost.visible = false;
  for (const b of SAVE.land.blocks) if (LBL[b[3]]) ldMesh(b[0], b[1], b[2], b[3]);
}
const ldMix = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
function ldHurt(f) { const L = SAVE.land; if (LD.inv > 0 || L.m === 'kreativ') return; LD.inv = 1.6; L.hp--; shake = .4; Snd.tone(300, 90, .3, 'sawtooth', .08); const dx = P.x - f.x, dz = P.z - f.z, d = Math.hypot(dx, dz) || 1; P.vx = dx / d * 9; P.vz = dz / d * 9; P.vy = 6; P.grounded = false; popText('Autsch! −1 ❤️', 'hot');
  if (L.hp <= 0) { const I = L.inv, all = L.m === 'schwer'; for (const k of ['h', 's', 'k', 'm']) I[k] = all ? 0 : Math.ceil(I[k] / 2); L.hp = ldMax(); P.x = AREAS.land.cx; P.z = AREAS.land.cz + 8; P.y = .2; P.vx = P.vz = 0; for (const o of LD.foes) o.on = false; showBanner(all ? '😵 K.o.! Dein Rucksack ist leer. Du bist wieder im Dorf.' : '😵 K.o.! Du hast die Hälfte verloren und bist wieder im Dorf.'); }
  saveT = .3; ldPaint(); }
movers.push((t, dt) => { if (ENV.id !== 'land') { if (ldChip.classList.contains('on')) { ldPaint(); LD.rainP.visible = false; LD.ghost.visible = false; } return; } const A = AREAS.land, L = SAVE.land;
  if (!ldChip.classList.contains('on')) ldPaint();
  /* Tag und Nacht */
  LD.time = (LD.time + dt) % 240; const u = LD.time / 240, n0 = LD.night; LD.night = u < .58 ? 0 : u < .68 ? (u - .58) / .1 : u < .92 ? 1 : 1 - (u - .92) / .08; const n = LD.night, rn = LD.rain ? .25 : 0;
  hemi.intensity = .85 - n * .5 - rn; sunLight.intensity = 2.4 - n * 2 - rn * 3; if ((LD.skyT -= dt) <= 0) { LD.skyT = 2.5; const th = A.th, nt = ['#050822', '#0a0f3a', '#141a50', '#1a2258', '#14304a', '#1d4a3a'], gr = LD.rain ? .45 : 0; theme({ sky: th.sky.map((c, i) => ldMix(ldMix(c, '#8f9aa8', gr), nt[i], n)), fog: [ldMix(ldMix(th.fog[0], '#9aa4b0', gr), '#0c1434', n), 50 - (LD.rain ? 15 : 0), 260 - n * 110 - (LD.rain ? 80 : 0)], hemi: [ldMix(th.hemi[0], '#8f9fff', n), th.hemi[1], hemi.intensity], sun: [ldMix(th.sun[0], '#9fb4ff', n), Math.max(.2, sunLight.intensity)], night: n > .6, calm: true }); if ((n > .5) !== (n0 > .5)) { ldPaint(); showBanner(n > .5 ? (L.m === 'kreativ' ? '🌙 Es wird Nacht.' : '🌙 Es wird Nacht. Pass auf die Matschis auf!') : '☀️ Guten Morgen!'); } }
  /* Regen */
  if ((LD.rainT -= dt) <= 0) { LD.rain = !LD.rain; LD.rainT = LD.rain ? rand(25, 45) : rand(60, 120); LD.skyT = 0; ldPaint(); if (LD.rain) showBanner('🌧️ Es fängt an zu regnen.'); } LD.rainP.visible = LD.rain; if (LD.rain) { LD.rainP.position.set(P.x, 0, P.z); const p = LD.rainP.geometry.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) - dt * 26; if (y < 0) y += 22; p.setY(i, y); } p.needsUpdate = true; }
  /* Rohstoffe wachsen nach */
  for (const k of LD.nodes) if (k.wait > 0 && (k.wait -= dt) <= 0) { k.hp = k.max; k.g.visible = true; k.g.scale.multiplyScalar(0).addScalar(1); if (k.sol) k.sol.r = k.r0; }
  /* Tiere */
  for (const a of LD.animals) { a.cd -= dt; if (a.kind === 'ente') { a.a += dt * .25; a.x = A.cx + 42 + Math.cos(a.a) * a.r; a.z = A.cz + 40 + Math.sin(a.a) * a.r; a.g.position.set(a.x, .05 + Math.sin(t * 3 + a.r) * .04, a.z); a.g.rotation.y = -a.a; continue; }
    const dp = Math.hypot(P.x - a.x, P.z - a.z); if ((a.t -= dt) <= 0) { a.t = rand(.6, 2.4); a.a = dp < 4 && a.cd > 14 ? Math.atan2(a.x - P.x, a.z - P.z) : Math.hypot(a.x - a.hx, a.z - a.hz) > 12 ? Math.atan2(a.hx - a.x, a.hz - a.z) : rand(0, TAU); a.hop = Math.random() < .75 ? .45 : 0; }
    if (a.hop > 0) { a.hop -= dt; const nx = a.x + Math.sin(a.a) * dt * 3.4, nz = a.z + Math.cos(a.a) * dt * 3.4; if (!blocked(nx, nz, 0)) { a.x = nx; a.z = nz; } a.g.position.set(a.x, Math.sin(Math.max(0, a.hop) / .45 * Math.PI) * .5, a.z); a.g.rotation.y = a.a; } }
  /* Matschis */
  LD.inv -= dt; const foeOk = n > .6 && L.m !== 'kreativ', sp = L.m === 'schwer' ? 4.6 : 3.1; for (const f of LD.foes) { if (!f.on) { f.s += (0 - f.s) * Math.min(1, dt * 5); f.g.visible = f.s > .05; f.g.scale.setScalar(Math.max(.01, f.s)); if (foeOk && (f.wait -= dt) <= 0 && Math.hypot(P.x - A.cx, P.z - (A.cz + 8)) > 22) { const an = rand(0, TAU); f.x = P.x + Math.cos(an) * 17; f.z = P.z + Math.sin(an) * 17; if (Math.hypot(f.x - A.cx, f.z - A.cz) < A.R - 4) { f.on = true; f.wait = rand(6, 14); } } continue; }
    if (!foeOk) { f.on = false; puff(f.x, .6, f.z, 14, ['#7a5a3c', '#ffffff'], 3, 3); continue; } f.s += (1 - f.s) * Math.min(1, dt * 4); f.g.visible = true; const dx = P.x - f.x, dz = P.z - f.z, d = Math.hypot(dx, dz) || 1; if (d < 30) { const nx = f.x + dx / d * sp * dt, nz = f.z + dz / d * sp * dt; if (!blocked(nx, nz, 0)) { f.x = nx; f.z = nz; } else { const tx = -dz / d * sp * dt, tz = dx / d * sp * dt; f.x += tx * .8 + (nx - f.x) * .35; f.z += tz * .8 + (nz - f.z) * .35; } } f.g.position.set(f.x, Math.abs(Math.sin(t * 6 + f.wait)) * .2, f.z); f.g.rotation.y = Math.atan2(dx, dz); f.g.scale.set(f.s, f.s * (1 + Math.sin(t * 12) * .06), f.s);
    if (d < 1.25 && P.state === 'player' && !RIDE.on && P.y < 1.8) { if (P.vy < -1.5 && P.y > .5) { f.on = false; P.vy = 9; earn(5); Snd.tone(200, 700, .2, 'square', .08); puff(f.x, .7, f.z, 40, ['#7a5a3c', '#ffd23f', '#ffffff'], 6, 6); popText('Platsch! Matschi weg', 'hot'); quest('bump'); } else ldHurt(f); } }
  /* Bau-Vorschau */
  LD.ghost.visible = LD.build && P.state === 'player'; if (LD.ghost.visible) { const [ix, iz] = ldCell(), g = LD.G; LD.ghost.position.set(ix * g, ldCol(ix, iz).length * g + g / 2, iz * g); LD.ghost.material.color.set(LBL[LD.bt][2]); }
  if (LD.water) LD.water.material.emissiveIntensity = .25 + Math.sin(t * 1.5) * .08;
});
function landAct(px, pz) { const L = SAVE.land, I = L.inv;
  if (LD.build) return { k: 'lb' + LD.bt, t: `🧱 ${LBL[LD.bt][1]} setzen`, fn: ldPlace };
  if (Math.hypot(px - LD.trader.x, pz - LD.trader.z) < 3) return { k: 'ltr', t: '🛒 Händler: verkaufen und bauen', fn: () => openPick('land') };
  if (Math.hypot(px - LD.boss.x, pz - LD.boss.z) < 3) { const j = LJOBS[L.job % LJOBS.length], r = LRES[j[0]]; return I[j[0]] >= j[1] ? { k: 'ljob1', t: `🎁 ${j[1]} ${r[0]} abgeben · +${j[2]} 🪙`, fn: () => { I[j[0]] -= j[1]; L.job++; earn(j[2]); Snd.yay(); puff(LD.boss.x, 1.5, LD.boss.z, 60, COLORS, 6, 7); showBanner('🎉 Danke! Das Dorf freut sich.'); saveT = .2; ldPaint(); } } : { k: 'ljob' + L.job, t: `📜 Auftrag: Bring ${j[1]} ${r[0]} ${r[1]} (${I[j[0]]}/${j[1]})` }; }
  for (const a of LD.animals) if (a.cd <= 0 && Math.hypot(px - a.x, pz - a.z) < (a.kind === 'ente' ? 3 : 2.2)) return { k: 'lpet', t: a.kind === 'ente' ? '🦆 Ente füttern' : '🐰 Hase streicheln', fn: () => { a.cd = 20; earn(2); puff(a.x, 1, a.z, 12, ['#ff8fc8', '#ffffff'], 2, 3); Snd.tone(700, 1100, .15, 'sine', .07); popText('💕'); } };
  let best = null, bd = 2.7; for (const k of LD.nodes) { if (k.wait > 0) continue; const d = Math.hypot(px - k.x, pz - k.z); if (d < bd) { bd = d; best = k; } } if (!best) return null; const k = best;
  if (k.kind === 'k' && !L.hacke) return { k: 'lnk', t: '💎 Dafür brauchst du eine Spitzhacke' };
  return { k: 'ln' + k.kind, t: { h: '🪓 Holz hacken', s: '⛏️ Stein klopfen', k: '💎 Kristall abbauen', m: '🍉 Melone pflücken' }[k.kind], fn: () => { const n = (k.kind === 'h' && L.axt) || (k.kind === 's' && L.hacke) ? 2 : 1; I[k.kind] += n; k.hp--; popText(`+${n} ${LRES[k.kind][0]}`); Snd.tone(k.kind === 'h' ? 180 : 420, k.kind === 'h' ? 120 : 260, .09, 'square', .07); puff(k.x, 1.2, k.z, 10, k.kind === 'h' ? ['#7a4f2a', '#3fae55'] : k.kind === 's' ? ['#8f8c9f', '#ffffff'] : k.kind === 'k' ? ['#b98aff', '#7dd8ff'] : ['#2f9d4b', '#ff5a6e'], 3, 4); k.g.scale.multiplyScalar(.9);
      if (k.hp <= 0) { k.g.visible = false; k.wait = k.kind === 'm' ? 50 : 35; if (k.sol) k.sol.r = 0; puff(k.x, 1.5, k.z, 26, ['#ffffff', '#ffd23f'], 5, 5); } saveT = .4; ldPaint(); } }; }
Object.assign(MS.game, { LD, ldPlace, ldRemove, landAct, landHTML, ldHurt, openPick });

/* ================= 🌸 Squishy-Welt voller machen: eigene Deko je Zone, Blumen, Büsche, Schmetterlinge, Vögel, Blätter, Geheimverstecke ================= */
SAVE.secrets = SAVE.secrets || [];
const DK = { crabs: [], spin: [], bulbs: [], flies: [], birds: [], falls: [], secrets: [], bob: [] };
{ OX = 0; OZ = 0; const used = [], wood = soft('#8a5a33', { roughness: .9 }), woodL = soft('#c79a63', { roughness: .9 }), white = glossy('#ffffff'), dark = soft('#3a3f52', { metalness: .5, roughness: .5 }), rock = soft('#9a98a8', { roughness: 1, flatShading: true }), leaf = [soft('#2f9d4b', { roughness: .9, flatShading: true }), soft('#46b85a', { roughness: .9, flatShading: true }), soft('#69cc6b', { roughness: .9, flatShading: true })];
  const ok = (x, z, pad) => Math.hypot(x, z) < WORLD_R + 7 && !nearPath(x, z) && !platforms.some(p => p.type === 'cyl' ? Math.hypot(x - p.x, z - p.z) < p.r + pad : Math.abs(x - p.x) < p.w / 2 + pad && Math.abs(z - p.z) < p.d / 2 + pad) && !solids.some(s => Math.hypot(x - s.x, z - s.z) < s.r + pad) && !used.some(u => Math.hypot(x - u[0], z - u[1]) < u[2] + pad);
  const spot = (zn, r0, r1, pad) => { for (let i = 0; i < 60; i++) { const a = rand(0, TAU), r = rand(r0, r1), x = zn.x + Math.cos(a) * r, z = zn.z + Math.sin(a) * r; if (ok(x, z, pad)) { used.push([x, z, pad]); return [x, z]; } } return null; };
  const grp = (x, z, ry = rand(0, TAU)) => { const g = new THREE.Group(); g.position.set(x, hillH(x, z), z); g.rotation.y = ry; scene.add(g); return g; }, many = (zn, n, r0, r1, pad, fn) => { for (let i = 0; i < n; i++) { const p = spot(zn, r0, r1, pad); if (p) fn(grp(p[0], p[1]), p[0], p[1], i); } }, sol = (x, z, r) => solids.push({ x, z, r });
  const faceTo = (g, zn) => { g.rotation.y = Math.atan2(zn.x - g.position.x, zn.z - g.position.z); };
  /* 🏖️ Sonnenstrand */
  { const B = Z.beach, frond = soft('#3fae55', { roughness: .8, side: THREE.DoubleSide });
    many(B, 9, 7, 13.5, 1.4, (g, x, z) => { const lean = rand(.1, .3); let y = 0, ox = 0; for (let k = 0; k < 6; k++) { add(new THREE.CylinderGeometry(.2 - k * .015, .24 - k * .015, .85, 8), k % 2 ? wood : woodL, ox, y + .42, 0, g).rotation.z = -lean * k * .25; y += .8; ox += Math.sin(lean * k * .25) * .8; } for (let k = 0; k < 7; k++) { const f = add(new THREE.ConeGeometry(.5, 2.6, 4), frond, ox, y, 0, g); f.scale.z = .18; f.rotation.set(0, 0, 0); const p = new THREE.Group(); p.position.set(ox, y, 0); p.rotation.y = k * TAU / 7; g.add(p); p.add(f); f.position.set(1.1, -.25, 0); f.rotation.z = -1.95; } for (let k = 0; k < 3; k++) add(new THREE.SphereGeometry(.2, 10, 8), soft('#6b4423'), ox + Math.cos(k * 2.1) * .25, y - .25, Math.sin(k * 2.1) * .25, g, false); sol(x, z, .35); });
    many(B, 5, 4, 10.5, 1.6, (g, x, z, i) => { faceTo(g, B); const c = ['#ff5fa8', '#5fb8ff', '#ffd23f', '#63dd7c', '#ff9838'][i]; add(new THREE.BoxGeometry(.8, .08, 1.5), glossy(c), 0, .35, 0, g); const b = add(new THREE.BoxGeometry(.8, .08, .9), glossy(c), 0, .65, -.95, g); b.rotation.x = .9; for (const sx of [-1, 1]) for (const sz of [-.55, .55]) add(new THREE.CylinderGeometry(.03, .03, .35, 6), woodL, sx * .35, .17, sz, g, false);
      add(new THREE.CylinderGeometry(.04, .04, 2.4, 6), white, 1, 1.2, 0, g, false); const u = add(new THREE.ConeGeometry(1.3, .5, 10), glossy(c), 1, 2.45, 0, g); add(new THREE.ConeGeometry(1.32, .18, 10, 1, true), white, 1, 2.25, 0, g, false); });
    many(B, 26, 2, 12, .35, (g, x, z, i) => { if (i % 3 === 0) { const c = pick(['#ff8f6b', '#ffb36b', '#ff6b9a']); for (let k = 0; k < 5; k++) { const a = add(new THREE.ConeGeometry(.07, .3, 5), glossy(c), Math.cos(k * TAU / 5) * .14, .04, Math.sin(k * TAU / 5) * .14, g, false); a.rotation.set(Math.PI / 2, 0, 0); a.rotation.z = -k * TAU / 5 + Math.PI / 2; a.rotation.order = 'YXZ'; a.rotation.set(Math.PI / 2, -k * TAU / 5 + Math.PI / 2, 0); } } else { const s = add(new THREE.SphereGeometry(.16, 10, 6, 0, TAU, 0, Math.PI / 2), glossy(pick(['#fff3e0', '#ffd9ec', '#e8f4ff'])), 0, .01, 0, g, false); s.scale.set(1, .6, 1.25); } });
    many(B, 6, 3, 11, .6, (g, x, z) => { const c = glossy('#ff5a4a'); add(new THREE.SphereGeometry(.2, 12, 8), c, 0, .16, 0, g).scale.set(1.3, .7, 1); for (const s of [-1, 1]) { add(new THREE.SphereGeometry(.09, 8, 6), c, s * .3, .2, .14, g, false); add(new THREE.SphereGeometry(.035, 6, 5), new THREE.MeshBasicMaterial({ color: '#1d1a26' }), s * .08, .34, .12, g, false); } DK.crabs.push({ g, x, z, ph: rand(0, 9), a: rand(0, TAU) }); });
    many(B, 2, 9, 13, 2.6, (g, x, z, i) => { faceTo(g, B); const c = i ? '#5fb8ff' : '#ff8fc8'; add(new THREE.BoxGeometry(3, 2.2, 2.6), glossy(c), 0, 1.4, 0, g); for (let k = 0; k < 5; k++) add(new THREE.BoxGeometry(.3, 2.22, 2.62), white, -1.2 + k * .6, 1.4, 0, g, false); const r = add(new THREE.CylinderGeometry(.05, 2.4, 1.2, 4), glossy('#ffffff'), 0, 3.1, 0, g); r.rotation.y = Math.PI / 4; add(new THREE.BoxGeometry(.8, 1.5, .08), wood, 0, 1.05, 1.32, g, false); for (const sx of [-1.3, 1.3]) for (const sz of [-1.1, 1.1]) add(new THREE.CylinderGeometry(.09, .09, .3, 6), wood, sx, .15, sz, g, false); sol(x, z, 2); });
    many(B, 2, 5, 11, 2, (g, x, z, i) => { const h = add(new THREE.SphereGeometry(1, 16, 10, 0, TAU, Math.PI / 2, Math.PI / 2), glossy(i ? '#ffd23f' : '#ff5fa8', { side: THREE.DoubleSide }), 0, .55, 0, g); h.scale.set(.7, .55, 1.6); add(new THREE.BoxGeometry(1, .06, .3), woodL, 0, .45, 0, g, false); add(new THREE.CylinderGeometry(.03, .03, 1.8, 6), woodL, .7, .6, .3, g, false).rotation.z = 1.2; g.rotation.z = .12; sol(x, z, 1.1); });
    many(B, 5, 8, 13, 1.1, (g, x, z) => { add(new THREE.DodecahedronGeometry(rand(.5, .9), 0), rock, 0, .3, 0, g).rotation.set(rand(0, 3), rand(0, 3), 0); sol(x, z, .7); }); }
  /* 🍭 Zuckerland */
  { const C = Z.candy, cc = ['#ff5fa8', '#5fb8ff', '#ffd23f', '#63dd7c', '#c98aff', '#ff9838'];
    many(C, 12, 6, 13.5, 1.1, (g, x, z, i) => { const h = rand(1.8, 3.4); add(new THREE.CylinderGeometry(.07, .07, h, 8), white, 0, h / 2, 0, g); const d = add(new THREE.CylinderGeometry(.7, .7, .18, 24), glossy(cc[i % 6]), 0, h + .5, 0, g); d.rotation.x = Math.PI / 2; const sp = add(new THREE.TorusGeometry(.38, .07, 6, 20), white, 0, h + .5, .1, g, false); add(new THREE.TorusGeometry(.18, .06, 6, 14), white, 0, h + .5, .1, g, false); DK.spin.push({ o: d, ax: 'y', v: 0 }); sol(x, z, .25); });
    many(C, 7, 7, 13.5, 1.6, (g, x, z, i) => { add(new THREE.CylinderGeometry(.22, .3, 2, 8), soft('#f6e0c8'), 0, 1, 0, g); for (let k = 0; k < 5; k++) { const a = k * TAU / 5; add(new THREE.SphereGeometry(rand(.55, .8), 12, 10), glossy(cc[(i + k) % 6]), Math.cos(a) * .7, 2.5 + (k % 2) * .5, Math.sin(a) * .7, g); } add(new THREE.SphereGeometry(.8, 12, 10), glossy(cc[(i + 3) % 6]), 0, 3.3, 0, g); sol(x, z, .4); });
    many(C, 8, 3, 12, .9, (g, x, z, i) => { faceTo(g, C); const m = new THREE.MeshPhysicalMaterial({ color: cc[i % 6], transparent: true, opacity: .82, roughness: .08, transmission: .2 }); add(new THREE.SphereGeometry(.34, 12, 10), m, 0, .42, 0, g).scale.set(1, 1.2, .85); add(new THREE.SphereGeometry(.26, 12, 10), m, 0, .95, 0, g); for (const s of [-1, 1]) { add(new THREE.SphereGeometry(.1, 8, 6), m, s * .2, 1.2, 0, g, false); add(new THREE.SphereGeometry(.12, 8, 6), m, s * .36, .6, .08, g, false); add(new THREE.SphereGeometry(.13, 8, 6), m, s * .2, .12, .1, g, false); } DK.bob.push({ g, y: g.position.y, ph: i }); });
    many(C, 6, 8, 13, .8, (g, x, z, i) => { for (let k = 0; k < 7; k++) add(new THREE.CylinderGeometry(.11, .11, .3, 10), k % 2 ? white : glossy('#ff4f6a'), 0, .15 + k * .3, 0, g, false); const t = add(new THREE.TorusGeometry(.35, .11, 8, 14, Math.PI), glossy('#ff4f6a'), .35, 2.1, 0, g); });
    many(C, 2, 5, 10, 2.2, (g, x, z, i) => { [[1.6, .9, '#fff3e0'], [1.2, .8, '#ffb3d1'], [.8, .7, '#fff3e0']].forEach(([r, h, c], k) => { add(new THREE.CylinderGeometry(r, r, h, 24), glossy(c), 0, .45 + k * .85, 0, g); for (let j = 0; j < 10; j++) add(new THREE.SphereGeometry(.13, 8, 6), glossy(cc[(j + k) % 6]), Math.cos(j * TAU / 10) * r, .9 + k * .85, Math.sin(j * TAU / 10) * r, g, false); }); add(new THREE.SphereGeometry(.28, 12, 10), glossy('#ff3b5c'), 0, 3.05, 0, g); plat({ type: 'cyl', x, z, r: 1.6, top: g.position.y + .9, bottom: 0 }); DK.spin.push({ o: g, ax: 'y', v: .25 }); });
    { const a0 = Math.atan2(C.z, C.x) + 1.9, choc = new THREE.MeshPhysicalMaterial({ color: '#6b3a1e', roughness: .15, clearcoat: 1 }); for (let k = 0; k < 9; k++) { const a = a0 + k * .16, r = 12.3 + Math.sin(k) * .5, x = C.x + Math.cos(a) * r, z = C.z + Math.sin(a) * r; if (Math.hypot(x, z) > WORLD_R + 6) continue; const s = flat(new THREE.CircleGeometry(1.5, 16), choc, x, z, hillH(x, z) + .05); used.push([x, z, 1.4]); } } }
  /* ⛰️ Kletterberg */
  { const M = Z.berg;
    many(M, 12, 8.5, 14, 1.2, (g, x, z, i) => { const s = rand(.9, 1.5); g.scale.setScalar(s); add(new THREE.CylinderGeometry(.22, .3, 1.6, 7), wood, 0, .8, 0, g); for (let k = 0; k < 3; k++) add(new THREE.ConeGeometry(1.4 - k * .35, 1.6, 7), leaf[k], 0, 2 + k, 0, g); sol(x, z, .4); });
    many(M, 10, 6, 13.5, .9, (g, x, z, i) => { const c = pick(['#b98aff', '#7dd8ff', '#ff8fe0', '#8affc9']), m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .7, roughness: .15, flatShading: true }); for (let j = 0; j < 4; j++) { const o = add(new THREE.ConeGeometry(rand(.16, .3), rand(.7, 1.5), 5), m, rand(-.35, .35), .5, rand(-.35, .35), g, false); o.rotation.set(rand(-.5, .5), 0, rand(-.5, .5)); } add(new THREE.DodecahedronGeometry(.45, 0), rock, 0, .15, 0, g, false); });
    many(M, 1, 10, 13.5, 2.8, (g, x, z) => { faceTo(g, { x: 0, z: 0 }); add(new THREE.BoxGeometry(3.4, 2, 2.8), wood, 0, 1, 0, g); for (let k = 0; k < 4; k++) add(new THREE.BoxGeometry(3.5, .08, 2.9), woodL, 0, .4 + k * .5, 0, g, false); const r = new THREE.Shape(); r.moveTo(-2.1, 0); r.lineTo(0, 1.6); r.lineTo(2.1, 0); const rg = new THREE.ExtrudeGeometry(r, { depth: 3.2, bevelEnabled: false }); add(rg, soft('#b0453a', { roughness: .8 }), 0, 2, -1.6, g); add(new THREE.BoxGeometry(.8, 1.4, .08), woodL, 0, .7, 1.42, g, false); add(new THREE.BoxGeometry(.7, .6, .08), new THREE.MeshStandardMaterial({ color: '#fff3b0', emissive: '#ffd866', emissiveIntensity: .9 }), 1.05, 1.2, 1.42, g, false); add(new THREE.BoxGeometry(.4, 1, .4), rock, 1, 3.2, -.6, g); sol(x, z, 2.2); });
    many(M, 1, 9, 13, 3.2, (g, x, z) => { const w = new THREE.MeshPhysicalMaterial({ color: '#4fb4ee', roughness: .1, transparent: true, opacity: .9 }); const l = add(new THREE.CircleGeometry(2.6, 28), w, 0, .06, 0, g, false); l.rotation.x = -Math.PI / 2; for (let k = 0; k < 9; k++) add(new THREE.DodecahedronGeometry(rand(.35, .6), 0), rock, Math.cos(k * TAU / 9) * 2.7, .15, Math.sin(k * TAU / 9) * 2.7, g, false); for (let k = 0; k < 3; k++) { const p = add(new THREE.CircleGeometry(.4, 12), soft('#3fae55', { side: THREE.DoubleSide }), Math.cos(k * 2.3) * 1.3, .08, Math.sin(k * 2.3) * 1.3, g, false); p.rotation.x = -Math.PI / 2; add(new THREE.SphereGeometry(.1, 8, 6), glossy('#ff8fc8'), Math.cos(k * 2.3) * 1.3, .14, Math.sin(k * 2.3) * 1.3, g, false); } });
    many(M, 2, 7.5, 12, 1.8, (g, x, z, i) => { faceTo(g, { x: 0, z: 0 }); for (let k = 0; k < 4; k++) add(new THREE.DodecahedronGeometry(1.1 - k * .12, 0), rock, 0, .7 + k * 1.1, -.4 - k * .25, g).rotation.set(k, k * 2, 0); const w = add(new THREE.PlaneGeometry(1, 4.4), new THREE.MeshBasicMaterial({ color: '#9fdcff', transparent: true, opacity: .75, side: THREE.DoubleSide }), 0, 2.3, .55, g, false); w.rotation.x = -.12; const pool = add(new THREE.CircleGeometry(1.3, 20), new THREE.MeshPhysicalMaterial({ color: '#4fb4ee', roughness: .1 }), 0, .06, 1.4, g, false); pool.rotation.x = -Math.PI / 2; DK.falls.push({ g, x, z }); sol(x, z, 1.3); }); }
  /* 🎠 Rummelplatz */
  { const Rm = Z.rummel, cc = ['#ff5fa8', '#5fb8ff', '#ffd23f', '#63dd7c'];
    many(Rm, 4, 8, 12.5, 2.2, (g, x, z, i) => { faceTo(g, Rm); const c = cc[i]; add(new THREE.BoxGeometry(2.6, 1, 1.4), white, 0, .5, 0, g); for (let k = 0; k < 6; k++) add(new THREE.BoxGeometry(.22, 1.02, 1.42), glossy(c), -1.1 + k * .44, .5, 0, g, false); for (const s of [-1, 1]) add(new THREE.CylinderGeometry(.05, .05, 2.6, 6), white, s * 1.25, 1.3, .6, g, false); const roof = add(new THREE.CylinderGeometry(.2, 2, .9, 8), glossy(c), 0, 2.9, .1, g); add(new THREE.SphereGeometry(.16, 10, 8), glossy('#ffd23f'), 0, 3.45, .1, g, false);
      if (i % 2 === 0) { add(new THREE.BoxGeometry(.8, .9, .6), new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: .35 }), 0, 1.45, 0, g, false); for (let k = 0; k < 14; k++) add(new THREE.SphereGeometry(.09, 6, 5), soft('#fff6d0'), rand(-.3, .3), 1.1 + rand(0, .5), rand(-.2, .2), g, false); } else for (let k = 0; k < 3; k++) { add(new THREE.ConeGeometry(.1, .4, 8), woodL, -.6 + k * .6, 1.2, 0, g, false).rotation.x = Math.PI; add(new THREE.SphereGeometry(.26, 12, 10), soft(['#ffb3d1', '#b3e0ff', '#fff3b0'][k], { roughness: 1 }), -.6 + k * .6, 1.6, 0, g, false); } sol(x, z, 1.5); });
    many(Rm, 10, 6, 13, .7, (g, x, z, i) => { add(new THREE.CylinderGeometry(.06, .08, 3.4, 8), dark, 0, 1.7, 0, g); for (let k = 0; k < 4; k++) { const m = new THREE.MeshStandardMaterial({ color: cc[(i + k) % 4], emissive: cc[(i + k) % 4], emissiveIntensity: 1.5 }); add(new THREE.SphereGeometry(.14, 10, 8), m, Math.cos(k * TAU / 4) * .35, 3.3, Math.sin(k * TAU / 4) * .35, g, false); DK.bulbs.push({ m, ph: i + k * .8 }); } add(new THREE.TorusGeometry(.35, .03, 6, 16), dark, 0, 3.4, 0, g, false).rotation.x = Math.PI / 2; });
    many(Rm, 6, 4, 12, .8, (g, x, z, i) => { add(new THREE.CylinderGeometry(.15, .2, .3, 8), dark, 0, .15, 0, g, false); for (let k = 0; k < 5; k++) { const a = k * TAU / 5, bx2 = Math.cos(a) * .4, bz2 = Math.sin(a) * .4, h = 2 + (k % 2) * .5; add(new THREE.CylinderGeometry(.012, .012, h, 4), white, bx2 / 2, h / 2, bz2 / 2, g, false).rotation.set(bz2 * .2, 0, -bx2 * .2); add(new THREE.SphereGeometry(.28, 12, 10), glossy(cc[(i + k) % 4]), bx2, h + .2, bz2, g, false).scale.y = 1.2; } DK.bob.push({ g, y: g.position.y, ph: i * 2, sway: true }); }); }
  /* 🤸 Trampolin-Park: echte Mini-Trampoline, Ballon-Bögen, Neon-Stangen */
  { const T = Z.park, cc = ['#ff5fa8', '#7dffea', '#ffd23f', '#c98aff', '#63dd7c'];
    many(T, 5, 6.5, 12.5, 1.9, (g, x, z, i) => { const r = rand(1, 1.5), top = g.position.y + .55, tr = { dip: 0, dv: 0, col: cc[i] }; add(new THREE.CylinderGeometry(r, r, .16, 24), glossy(cc[i]), 0, .47, 0, g); add(new THREE.CylinderGeometry(r * .82, r * .82, .17, 24), soft('#2a2d3e'), 0, .475, 0, g, false); for (let k = 0; k < 5; k++) add(new THREE.CylinderGeometry(.05, .05, .45, 6), dark, Math.cos(k * TAU / 5) * r * .85, .22, Math.sin(k * TAU / 5) * r * .85, g, false); plat({ type: 'cyl', x, z, r, top, bottom: 0, bounce: 10 + i * 1.5, tr }); });
    many(T, 2, 9, 13, 2.4, (g, x, z, i) => { faceTo(g, T); for (let k = 0; k <= 12; k++) { const a = Math.PI * k / 12; add(new THREE.SphereGeometry(.36, 12, 10), glossy(cc[(k + i) % 5]), Math.cos(a) * 2.2, .35 + Math.sin(a) * 2.8, 0, g, false); } });
    many(T, 8, 7, 13, .6, (g, x, z, i) => { const m = new THREE.MeshStandardMaterial({ color: cc[i % 5], emissive: cc[i % 5], emissiveIntensity: 1.4 }); add(new THREE.CylinderGeometry(.07, .07, 2.6, 8), m, 0, 1.3, 0, g, false); add(new THREE.SphereGeometry(.17, 10, 8), m, 0, 2.7, 0, g, false); add(new THREE.CylinderGeometry(.22, .26, .14, 10), dark, 0, .07, 0, g, false); DK.bulbs.push({ m, ph: i * 1.3 }); }); }
  /* 🏪 Laden und 🛝 Spielplatz: Bänke, Laternen, Brunnen, Blumenbeete */
  const bench = g => { add(new THREE.BoxGeometry(1.8, .1, .5), woodL, 0, .5, 0, g); add(new THREE.BoxGeometry(1.8, .5, .08), woodL, 0, .85, -.24, g, false); for (const s of [-1, 1]) add(new THREE.BoxGeometry(.1, .5, .5), dark, s * .75, .25, 0, g, false); };
  const lantern = g => { add(new THREE.CylinderGeometry(.06, .1, 2.6, 8), dark, 0, 1.3, 0, g); const m = new THREE.MeshStandardMaterial({ color: '#fff3b0', emissive: '#ffd866', emissiveIntensity: 1.2 }); add(new THREE.SphereGeometry(.24, 12, 10), m, 0, 2.75, 0, g, false); add(new THREE.ConeGeometry(.32, .22, 8), dark, 0, 3.02, 0, g, false); };
  const bed = (g, n = 9) => { add(new THREE.CylinderGeometry(.9, 1, .25, 14), soft('#7a5230', { roughness: 1 }), 0, .12, 0, g, false); for (let k = 0; k < n; k++) { const a = rand(0, TAU), r = rand(0, .75), c = pick(['#ff5fa8', '#ffd23f', '#ffffff', '#c98aff', '#ff9838', '#5fb8ff']); add(new THREE.CylinderGeometry(.02, .02, .35, 4), leaf[1], Math.cos(a) * r, .42, Math.sin(a) * r, g, false); add(new THREE.SphereGeometry(.12, 8, 6), soft(c), Math.cos(a) * r, .62, Math.sin(a) * r, g, false); } };
  for (const [zn, nb, nl, nf] of [[Z.laden, 3, 4, 4], [Z.play, 4, 4, 6], [Z.tor, 2, 3, 3]]) { many(zn, nb, zn.r * .75, zn.r + 2.5, 1.2, g => { faceTo(g, zn); bench(g); }); many(zn, nl, zn.r * .7, zn.r + 3, .6, g => lantern(g)); many(zn, nf, zn.r * .6, zn.r + 3, 1.1, g => bed(g)); }
  many(Z.laden, 1, 7, 11, 2, (g, x, z) => { add(new THREE.CylinderGeometry(1.5, 1.6, .5, 20), rock, 0, .25, 0, g); add(new THREE.CylinderGeometry(1.3, 1.3, .08, 20), new THREE.MeshPhysicalMaterial({ color: '#4fb4ee', roughness: .1 }), 0, .5, 0, g, false); add(new THREE.CylinderGeometry(.16, .22, 1.3, 10), rock, 0, 1.1, 0, g); add(new THREE.CylinderGeometry(.7, .2, .2, 14), rock, 0, 1.8, 0, g); DK.falls.push({ g, x, z, fountain: true }); sol(x, z, 1.6); });
  /* Wege: Laternen und Beete im Wechsel */
  for (const p of paths) { const vx = p.bx - p.ax, vz = p.bz - p.az, L = Math.hypot(vx, vz), nx = -vz / L, nz = vx / L; for (let d = 2, k = 0; d < L - 1; d += 4.5, k++) { const s = k % 2 ? 1 : -1, x = p.ax + vx / L * d + nx * s * 2.4, z = p.az + vz / L * d + nz * s * 2.4; if (!ok(x, z, .5)) continue; used.push([x, z, .5]); const g = grp(x, z); if (k % 3 === 2) bed(g, 7); else lantern(g); } }
  /* überall: Blumen, Büsche, Pilze */
  { const N = 2600, geo = new THREE.SphereGeometry(.09, 6, 5), im = new THREE.InstancedMesh(geo, soft('#ffffff', { roughness: .8 }), N), st = new THREE.InstancedMesh(new THREE.CylinderGeometry(.015, .015, .28, 4), leaf[0], N), d = new THREE.Object3D(), col = new THREE.Color(), pal = ['#ff5fa8', '#ffd23f', '#ffffff', '#c98aff', '#ff9838', '#5fb8ff', '#ff6b6b']; let n = 0, tries = 0;
    while (n < N && tries++ < N * 5) { const cx = rand(-58, 58), cz = rand(-58, 58), c = pick(pal), m = 3 + (Math.random() * 5 | 0); if (noGrass(cx, cz) || Math.hypot(cx, cz) > WORLD_R + 8) continue; for (let k = 0; k < m && n < N; k++) { const x = cx + rand(-.9, .9), z = cz + rand(-.9, .9), y = hillH(x, z); d.position.set(x, y + .3, z); d.scale.setScalar(rand(.8, 1.4)); d.rotation.set(0, 0, 0); d.updateMatrix(); im.setMatrixAt(n, d.matrix); im.setColorAt(n, col.set(c)); d.position.y = y + .14; d.scale.setScalar(1); d.updateMatrix(); st.setMatrixAt(n, d.matrix); n++; } }
    im.count = st.count = n; scene.add(im, st); }
  for (let i = 0; i < 150; i++) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * (WORLD_R + 6), x = Math.cos(a) * r, z = Math.sin(a) * r; if (noGrass(x, z) || !ok(x, z, .9)) continue; used.push([x, z, .7]); const g = grp(x, z); if (i % 5 === 4) { for (let k = 0; k < 3; k++) { add(new THREE.CylinderGeometry(.05, .07, .22, 6), white, k * .22 - .2, .11, (k % 2) * .15, g, false); add(new THREE.SphereGeometry(.14, 10, 6, 0, TAU, 0, Math.PI / 2), glossy('#ff4f4f'), k * .22 - .2, .2, (k % 2) * .15, g, false); } } else { const s = rand(.5, .95); for (let k = 0; k < 3; k++) add(new THREE.DodecahedronGeometry(s * (1 - k * .18), 0), leaf[(i + k) % 3], (k - 1) * s * .7, s * .55, (k % 2) * .3, g, false); if (i % 3 === 0) for (let k = 0; k < 4; k++) add(new THREE.SphereGeometry(.07, 6, 5), glossy(pick(['#ff5fa8', '#ff3b5c', '#5fb8ff'])), rand(-s, s), s * rand(.6, 1.1), rand(-.3, .5), g, false); } }
  /* Geheimverstecke: 5 versteckte Edelsteine */
  [[Z.beach, 12.6, 13.8], [Z.candy, 12.4, 13.6], [Z.berg, 12.5, 14], [Z.rummel, 12, 13.5], [Z.park, 11.5, 13.5]].forEach(([zn, r0, r1], i) => { if (SAVE.secrets.includes(i)) return; const p = spot(zn, r0, r1, 1.2) || spot(zn, r0 - 3, r1 + 3, .9) || spot(zn, 3, r1 + 5, .7); if (!p) return; const g = grp(p[0], p[1]), c = ['#7dffea', '#ff8fe0', '#b98aff', '#ffd23f', '#63dd7c'][i], m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.1, roughness: .1, flatShading: true }); for (let k = 0; k < 4; k++) add(new THREE.DodecahedronGeometry(.45, 0), rock, Math.cos(k * 1.6) * .7, .2, Math.sin(k * 1.6) * .7, g, false); const gem = add(new THREE.OctahedronGeometry(.32, 0), m, 0, .7, 0, g, false); DK.secrets.push({ i, g, gem, x: p[0], z: p[1] }); });
  /* Schmetterlinge, Vögel, fallende Blätter */
  for (let i = 0; i < 36; i++) { const g = new THREE.Group(), c = pick(['#ff8fc8', '#ffd23f', '#7dd8ff', '#c98aff', '#ffffff', '#ff9838']), m = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }), w = []; for (const s of [-1, 1]) { const p = new THREE.Group(); g.add(p); const q2 = add(new THREE.CircleGeometry(.13, 8), m, s * .12, 0, 0, p, false); q2.rotation.x = -Math.PI / 2; q2.scale.z = 1.4; w.push(p); } add(new THREE.CapsuleGeometry(.018, .14, 3, 6), new THREE.MeshBasicMaterial({ color: '#1d1a26' }), 0, 0, 0, g, false).rotation.x = Math.PI / 2; const a = rand(0, TAU), r = Math.sqrt(Math.random()) * 50; scene.add(g); DK.flies.push({ g, w, hx: Math.cos(a) * r, hz: Math.sin(a) * r, ph: rand(0, 99), r: rand(1.5, 4), sp: rand(.4, .9) }); }
  for (let i = 0; i < 12; i++) { const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: i % 3 ? '#ffffff' : '#3a3f52', side: THREE.DoubleSide }), w = []; for (const s of [-1, 1]) { const p = new THREE.Group(); g.add(p); const sh = new THREE.Shape(); sh.moveTo(0, -.12); sh.lineTo(s * .9, .1); sh.lineTo(s * .5, .25); sh.lineTo(0, .18); const q2 = add(new THREE.ShapeGeometry(sh), m, 0, 0, 0, p, false); q2.rotation.x = -Math.PI / 2; w.push(p); } const b = add(new THREE.SphereGeometry(.12, 8, 6), m, 0, 0, 0, g, false); b.scale.set(1, .8, 2.4); scene.add(g); DK.birds.push({ g, w, cx: rand(-25, 25), cz: rand(-25, 25), r: rand(14, 34), y: rand(16, 30), a: rand(0, TAU), v: rand(.12, .25) * (i % 2 ? 1 : -1), ph: rand(0, 9) }); }
  { const n = 70, geo = new THREE.PlaneGeometry(.22, .14), im = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }), n), col = new THREE.Color(); DK.leafIm = im; DK.leaves = []; for (let i = 0; i < n; i++) { DK.leaves.push({ x: rand(-22, 22), y: rand(0, 14), z: rand(-22, 22), ph: rand(0, 9), v: rand(.7, 1.5) }); im.setColorAt(i, col.set(pick(['#ffb347', '#ff8f4f', '#e8d44f', '#9fd46a', '#ff9fc8']))); } im.frustumCulled = false; scene.add(im); }
  const D3 = new THREE.Object3D();
  movers.push((t, dt) => { const hub = ENV.id === 'hub'; DK.leafIm.visible = hub; if (!hub) return;
    for (const c of DK.crabs) { const u = Math.sin(t * .8 + c.ph) * 1.6; c.g.position.x = c.x + Math.cos(c.a) * u; c.g.position.z = c.z + Math.sin(c.a) * u; c.g.position.y = hillH(c.g.position.x, c.g.position.z) + Math.abs(Math.sin(t * 9 + c.ph)) * .04; if (Math.hypot(P.x - c.g.position.x, P.z - c.g.position.z) < 1.6) c.ph += dt * 5; }
    for (const s of DK.spin) { if (s.v) s.o.rotation.y += dt * s.v; else s.o.rotation.z = Math.sin(t * .9 + s.o.position.y) * .25; }
    for (const b of DK.bulbs) b.m.emissiveIntensity = .4 + 1.6 * Math.max(0, Math.sin(t * 4 + b.ph));
    for (const b of DK.bob) { if (b.sway) b.g.rotation.z = Math.sin(t * 1.3 + b.ph) * .07; else { const near = Math.hypot(P.x - b.g.position.x, P.z - b.g.position.z) < 3; b.g.position.y = b.y + Math.abs(Math.sin(t * (near ? 9 : 3) + b.ph)) * (near ? .35 : .08); } }
    for (const f of DK.falls) if (Math.random() < dt * (f.fountain ? 26 : 14)) { if (Math.hypot(P.x - f.x, P.z - f.z) < 45) f.fountain ? puff(f.x, f.g.position.y + 2, f.z, 2, ['#bfe9ff', '#ffffff'], 1.6, 4) : puff(f.x + Math.sin(f.g.rotation.y) * 1.2, f.g.position.y + .3, f.z + Math.cos(f.g.rotation.y) * 1.2, 2, ['#bfe9ff', '#ffffff'], 1.5, 2); }
    for (const f of DK.flies) { const a = t * f.sp + f.ph, x = f.hx + Math.cos(a) * f.r + Math.sin(a * 2.3) * .8, z = f.hz + Math.sin(a * 1.3) * f.r; f.g.position.set(x, hillH(x, z) + 1 + Math.sin(a * 3) * .5, z); f.g.rotation.y = -a * 1.1; const fl = Math.sin(t * 22 + f.ph) * 1.1; f.w[0].rotation.z = fl; f.w[1].rotation.z = -fl; }
    for (const b of DK.birds) { b.a += dt * b.v; const x = b.cx + Math.cos(b.a) * b.r, z = b.cz + Math.sin(b.a) * b.r; b.g.position.set(x, b.y + Math.sin(t * .6 + b.ph) * 1.5, z); b.g.rotation.y = -b.a + (b.v > 0 ? Math.PI : 0); const fl = Math.sin(t * 7 + b.ph) * .7; b.w[0].rotation.z = fl; b.w[1].rotation.z = -fl; }
    DK.leaves.forEach((l, i) => { l.y -= dt * l.v; if (l.y < 0) { l.y = rand(9, 14); l.x = rand(-22, 22); l.z = rand(-22, 22); } D3.position.set(P.x + l.x + Math.sin(t + l.ph) * 1.2, l.y + hillH(P.x, P.z) * 0 , P.z + l.z + Math.cos(t * .8 + l.ph)); D3.rotation.set(t * 2 + l.ph, t + l.ph, 0); D3.updateMatrix(); DK.leafIm.setMatrixAt(i, D3.matrix); }); DK.leafIm.instanceMatrix.needsUpdate = true;
    for (const s of DK.secrets) { if (s.done) continue; s.gem.rotation.y = t * 2; s.gem.position.y = .7 + Math.sin(t * 2.5) * .1; if (P.state === 'player' && Math.hypot(P.x - s.x, P.z - s.z) < 1.3) { s.done = true; s.gem.visible = false; SAVE.secrets.push(s.i); earn(25); saveT = .2; Snd.yay(); puff(s.x, 1.2, s.z, 70, COLORS, 7, 8); showBanner(`💎 Geheimversteck gefunden! ${SAVE.secrets.length} von 5 · +25 🪙`); } }
  });
}
Object.assign(MS.game, { DK });

/* ================= 🗺️ Riesen-Welten: 10× breiter (100× Fläche), Landschaft wird in Stücken um dich herum nachgeladen ================= */
SAVE.big = SAVE.big && typeof SAVE.big === 'object' ? SAVE.big : {};
const BIG = { C: 48, RNG: 3, key: '', th: {}, finds: [], cache: new Map(), D: new THREE.Object3D(), tot: () => Object.values(SAVE.big).reduce((n, a) => n + a.length, 0) };
HUB.R = 470; for (const id of ['sky', 'space', 'water', 'wald', 'wueste', 'spiel', 'sport', 'land']) AREAS[id].R = 380;
ground.material.map.repeat.multiplyScalar(3.8);
{ const gm = (geo, y = 0, sx = 1, sy = 1, sz = 1) => { geo.scale(sx, sy, sz); geo.translate(0, y, 0); return geo; }, fl = (c, o = {}) => soft(c, { roughness: .9, flatShading: true, ...o }), glow = (c, i = .9) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: .2, flatShading: true });
  const cone = (r, h, y, n = 7) => gm(new THREE.ConeGeometry(r, h, n), y), cyl = (r0, r1, h, y, n = 8) => gm(new THREE.CylinderGeometry(r0, r1, h, n), y), ball = (r, y, sx = 1, sy = 1, sz = 1) => gm(new THREE.SphereGeometry(r, 12, 9), y, sx, sy, sz), dode = (r, y, sx = 1, sy = 1, sz = 1) => gm(new THREE.DodecahedronGeometry(r, 0), y, sx, sy, sz), box = (w, h, d, y) => gm(new THREE.BoxGeometry(w, h, d), y);
  const wood = fl('#7a4f2a'), rock = fl('#8f8c9f'), rockD = fl('#6f6c82'), K = (n, s, r, ...parts) => ({ n, s, r, parts });
  const pine = (n, c1, c2) => K(n, [.9, 1.9], .45, [cyl(.25, .36, 2, 1), wood], [cone(1.6, 2, 2.6), fl(c1)], [cone(1.2, 1.8, 3.8), fl(c2)], [cone(.8, 1.5, 4.9), fl(c1)]), leafy = (n, c1, c2) => K(n, [.9, 1.8], .45, [cyl(.28, .4, 2.2, 1.1), wood], [dode(1.7, 3.4), fl(c1)], [gm(new THREE.DodecahedronGeometry(1.1, 0), 2.8).translate(1, 0, .4), fl(c2)]);
  const rocks = (n, m = rock) => K(n, [.7, 2.2], .9, [dode(1, .6, 1, .8, 1), m], [gm(new THREE.DodecahedronGeometry(.5, 0), .3).translate(.9, 0, .3), m]), bush = (n, c, b) => K(n, [.7, 1.4], 0, [dode(.7, .45), fl(c)], [gm(new THREE.DodecahedronGeometry(.5, 0), .4).translate(.6, 0, .2), fl(c)], [ball(.1, .9), fl(b)]);
  const dots = (n, c) => K(n, [.8, 1.6], 0, [ball(.11, .32), soft(c)], [cyl(.02, .02, .3, .15, 4), fl('#3fae55')]);
  BIG.th = {
    hub: { ground: null, core: 68, find: ['🍀', 'Glücks-Kleeblatt', '#63dd7c'], kinds: [leafy(5, '#3fae55', '#5cc465'), pine(3, '#2f8f45', '#46b85a'), bush(7, '#46b85a', '#ff5fa8'), rocks(2), dots(10, '#ffd23f'), dots(10, '#ff8fc8'), dots(7, '#ffffff'),
      K(.22, [1, 1.3], 1.6, [cyl(1, 1.5, 7, 3.5, 10), wood], [dode(5.5, 9.5), fl('#2f9d4b')], [gm(new THREE.DodecahedronGeometry(3.5, 0), 8).translate(3.6, 0, 1.5), fl('#46b85a')], [gm(new THREE.DodecahedronGeometry(3.2, 0), 8.4).translate(-3.4, 0, -1.2), fl('#5cc465')]),
      K(.16, [1, 1.2], 2.6, [box(4.4, 3, 3.8, 1.5), fl('#ffe2b8')], [gm(new THREE.ConeGeometry(3.9, 2.4, 4), 4.2).rotateY(Math.PI / 4), fl('#e0584f')], [box(1, 1.8, .2, .9).translate(0, 0, 1.9), wood], [box(.9, .9, .2, 1.9).translate(1.4, 0, 1.9), glow('#ffd866', .8)])] },
    wald: { ground: '#3f8f47', core: 50, find: ['🍄', 'Zauber-Pilz', '#ff5a5a'], kinds: [pine(9, '#2a7a3a', '#3b9347'), pine(4, '#1f6b33', '#2f8540'), leafy(2, '#3f9d4b', '#2f7d3b'), bush(6, '#2f8540', '#c98aff'), rocks(2, rockD), K(3, [.8, 1.3], 0, [cyl(.22, .28, 2.2, .25, 8).rotateZ(Math.PI / 2).translate(0, .25, 0), wood]),
      K(4, [.8, 2.2], 0, [cyl(.09, .12, .5, .25), fl('#fff3e0')], [gm(new THREE.SphereGeometry(.32, 10, 6, 0, TAU, 0, Math.PI / 2), .45), fl('#ff4f4f')]), K(.3, [1, 1.5], 1.1, [cyl(.7, .9, 4, 2, 10), fl('#fff3e0')], [gm(new THREE.SphereGeometry(3, 14, 8, 0, TAU, 0, Math.PI / 2), 3.6, 1, .7, 1), fl('#ff5a5a')], [ball(.4, 5.3, 1, .5, 1).translate(1.2, 0, .6), fl('#ffffff')], [cyl(.5, .5, 1.4, .7, 8).translate(0, 0, .75), glow('#ffd866', .7)]),
      K(.2, [1, 1.4], 2.2, [cyl(2.2, 2.6, 4.5, 2.25, 9), fl('#9a98a8')], [cyl(2.5, 2.3, .7, 4.8, 9), fl('#7f7c90')], [box(1.1, 2.2, .4, 1.1).translate(0, 0, 2.4), fl('#2a2d3e')], [dode(1, 5.4, 1, .5, 1).translate(1.2, 0, 0), fl('#3f9d4b')])] },
    wueste: { ground: '#efd08a', core: 50, find: ['🏺', 'Alte Vase', '#ffb36b'], kinds: [K(5, [.8, 1.7], .4, [cyl(.32, .36, 2.4, 1.2, 9), fl('#3f9d4b')], [cyl(.18, .2, 1, 1.9, 7).translate(.55, 0, 0), fl('#3f9d4b')], [cyl(.18, .2, .8, 1.5, 7).translate(-.55, 0, 0), fl('#46b85a')], [ball(.12, 2.5), fl('#ff5fa8')]),
      K(4, [2, 5], 0, [ball(1.6, 0, 1.6, .32, 1), soft('#f3d898', { roughness: 1 })]), rocks(3, fl('#c9a06a')), K(6, [.8, 1.4], 0, [cone(.12, .5, .25, 5), fl('#b9a15a')], [gm(new THREE.ConeGeometry(.1, .4, 5), .2).translate(.18, 0, .1), fl('#c9b36a')]),
      K(.3, [1, 1.4], 0, [gm(new THREE.CircleGeometry(4.5, 20).rotateX(-Math.PI / 2), .06), new THREE.MeshPhysicalMaterial({ color: '#3fb4e8', roughness: .1 })], [cyl(.22, .3, 4, 2, 7).translate(4.6, 0, 0), wood], [gm(new THREE.ConeGeometry(2, .8, 7), 4.2).translate(4.6, 0, 0), fl('#3fae55')], [cyl(.22, .3, 3.2, 1.6, 7).translate(-3.6, 0, 3), wood], [gm(new THREE.ConeGeometry(1.8, .7, 7), 3.4).translate(-3.6, 0, 3), fl('#46b85a')]),
      K(.22, [1, 1.8], 4, [gm(new THREE.ConeGeometry(5.5, 6, 4), 3).rotateY(Math.PI / 4), fl('#e2bd70')], [gm(new THREE.ConeGeometry(1.2, 1.3, 4), 6.1).rotateY(Math.PI / 4), glow('#ffd23f', .5)]), K(.3, [1, 1.5], .6, [cyl(.5, .6, 4.5, 2.25, 8), fl('#d6ac5c')], [box(1.5, .4, 1.5, 4.7), fl('#c99a4a')])] },
    sky: { ground: '#eef6ff', core: 50, find: ['⭐', 'Wolken-Stern', '#ffd23f'], kinds: [K(7, [1.2, 3.2], 0, [ball(1.2, .4, 1.5, .55, 1.2), soft('#ffffff', { roughness: 1 })], [ball(.9, .6, 1.2, .6, 1).translate(1.3, 0, .3), soft('#f4f9ff', { roughness: 1 })], [ball(.8, .5, 1.1, .6, 1).translate(-1.2, 0, -.2), soft('#ffffff', { roughness: 1 })]),
      K(2, [.8, 1.5], .35, [cyl(.3, .36, 3.4, 1.7, 10), glossy('#fff6d6')], [ball(.5, 3.7), glow('#ffd23f', .8)]), K(3, [.7, 1.4], 0, [gm(new THREE.OctahedronGeometry(.4, 0), 1.6), glow('#9fdcff', .9)]),
      K(.35, [1, 1.6], 0, ...['#ff5a6e', '#ffb02e', '#ffe14f', '#63dd7c', '#5fb8ff', '#b98aff'].map((c, i) => [gm(new THREE.TorusGeometry(6 - i * .45, .24, 6, 28, Math.PI), 0), glow(c, .5)])),
      K(.22, [1, 1.3], 2.2, [cyl(2, 2.3, 6, 3, 12), glossy('#ffe9f4')], [cone(2.7, 3, 7.5, 12), glossy('#ff8fc8')], [cyl(2.5, 2.5, .5, 6, 12), glossy('#ffffff')], [box(1, 2, .3, 1).translate(0, 0, 2.2), glossy('#c98aff')], [ball(.3, 9.2), glow('#ffd23f', 1)])] },
    space: { ground: '#8d90a8', core: 62, find: ['🌠', 'Sternen-Splitter', '#7dffea'], kinds: [rocks(5, fl('#6f7288')), K(4, [1.5, 4], 0, [gm(new THREE.TorusGeometry(1.4, .32, 6, 18).rotateX(Math.PI / 2), .1), fl('#75788f')], [gm(new THREE.CircleGeometry(1.3, 18).rotateX(-Math.PI / 2), .04), fl('#5d6076')]),
      K(3, [.8, 1.8], .5, [cone(.3, 1.6, .8, 5), glow('#b98aff')], [gm(new THREE.ConeGeometry(.22, 1.1, 5), .55).translate(.4, 0, .1), glow('#7dd8ff')], [gm(new THREE.ConeGeometry(.2, .9, 5), .45).translate(-.3, 0, .3), glow('#ff8fe0')]),
      K(2, [.8, 1.6], 0, [cyl(.08, .1, 1.2, .6), fl('#7dffea')], [gm(new THREE.SphereGeometry(.45, 10, 6, 0, TAU, 0, Math.PI / 2), 1.1), glow('#7dffea', .8)]), K(.3, [1, 1.4], .8, [cyl(.12, .5, 7, 3.5, 6), fl('#3a3f52')], [gm(new THREE.SphereGeometry(1.3, 12, 6, 0, TAU, 0, Math.PI / 2.4).rotateX(Math.PI + .8), 7.6), glossy('#f1f2fa')], [ball(.18, 8), glow('#ff5a5a', 1.5)]),
      K(.22, [1, 1.5], 3.2, [gm(new THREE.SphereGeometry(3, 16, 10, 0, TAU, 0, Math.PI / 2), 0), new THREE.MeshPhysicalMaterial({ color: '#9fe8ff', transparent: true, opacity: .38, roughness: .05, emissive: '#3fb8d8', emissiveIntensity: .3, depthWrite: false })], [cyl(3.1, 3.3, .4, .2, 16), glossy('#8a6bff')], [ball(.8, .7, 1, .9, 1), glossy('#63dd7c')], [ball(.16, 1.5).translate(.3, 0, .6), fl('#1d1a26')])] },
    water: { ground: '#e8d49a', core: 50, find: ['🐚', 'Perl-Muschel', '#ffd9ec'], kinds: [K(7, [.8, 2], 0, [cyl(.05, .09, 3.4, 1.7, 5), fl('#2f9d6b')], [gm(new THREE.CylinderGeometry(.05, .08, 2.6, 5), 1.3).translate(.3, 0, .15), fl('#3fb87a')]),
      K(4, [.8, 1.8], .5, [cyl(.14, .2, 1, .5, 6), fl('#ff6b9a')], [cyl(.1, .13, .9, 1.2, 6).rotateZ(.5).translate(.1, 0, 0), fl('#ff6b9a')], [cyl(.1, .13, .8, 1.1, 6).rotateZ(-.6).translate(-.1, 0, 0), fl('#ff8fb4')]), K(3, [.8, 1.7], .6, [ball(.7, .5, 1, .8, 1), fl('#ffb02e')], [ball(.45, .9, 1, .8, 1).translate(.5, 0, .2), fl('#ff9838')]),
      K(3, [.7, 1.5], .5, [cone(.5, 1.3, .65, 6), fl('#b98aff')], [gm(new THREE.ConeGeometry(.35, 1, 6), .5).translate(.5, 0, .2), fl('#7dd8ff')]), rocks(2, fl('#6f8aa0')), K(5, [.7, 1.4], 0, [gm(new THREE.SphereGeometry(.2, 10, 6, 0, TAU, 0, Math.PI / 2), 0, 1, .6, 1.25), glossy('#fff3e0')]),
      K(.3, [1, 1.5], .7, [cyl(.55, .6, 4.6, 2.3, 10), fl('#cfd8e0')], [box(1.6, .4, 1.6, 4.8), fl('#b8c4ce')], [cyl(.55, .6, 2.2, 1.1, 10).translate(2.4, 0, .6), fl('#cfd8e0')], [cyl(.6, .6, 1.2, .6, 10).rotateZ(Math.PI / 2).translate(-2.2, .2, -.8), fl('#b8c4ce')]),
      K(.18, [1, 1.3], 2.4, [gm(new THREE.SphereGeometry(1, 14, 8, 0, TAU, Math.PI / 2, Math.PI / 2), 1.6, 2, 1.6, 5).rotateZ(.25), fl('#7a4f2a', { side: THREE.DoubleSide })], [cyl(.14, .18, 5, 3.4, 6).rotateZ(.25), wood], [box(.1, 2.2, 2.6, 4.6).rotateZ(.25), fl('#e8e0d0', { side: THREE.DoubleSide })])] },
    spiel: { ground: '#ffe9f4', core: 50, find: ['🎲', 'Glücks-Würfel', '#ff5fa8'], kinds: [...['#ff5fa8', '#5fb8ff', '#ffd23f', '#63dd7c'].map(c => K(2, [.8, 2.2], 1, [box(1.4, 1.4, 1.4, .7), glossy(c)])), K(3, [.6, 1.6], .7, [ball(.7, .7), glossy('#ff9838')], [gm(new THREE.TorusGeometry(.7, .05, 6, 20), .7), glossy('#ffffff')]),
      K(3, [.8, 1.5], .3, [cyl(.2, .2, 3, 1.5, 6), glossy('#ffd23f')], [cone(.2, .5, 3.25, 6), fl('#f6e0c8')], [cyl(.21, .21, .3, .15, 6), glossy('#ff8fc8')]), K(2, [.8, 1.6], 0, [gm(new THREE.TorusGeometry(.8, .22, 8, 20).rotateX(Math.PI / 2), .22), glossy('#c98aff')]),
      K(.3, [1, 1.6], 2, [box(3.4, 3.4, 3.4, 1.7), glossy('#ffffff')], ...[[0, 3.42, 0], [.9, 3.42, .9], [-.9, 3.42, -.9]].map(p => [ball(.32, 0, 1, .3, 1).translate(...p), fl('#1d1a26')]), [ball(.32, 1.7, .3, 1, 1).translate(1.72, 0, 0), fl('#ff3b5c')]),
      K(.25, [1, 1.4], .5, [cyl(.12, .16, 5, 2.5, 8), glossy('#ffffff')], [ball(1, 5.6, 1, 1.15, 1), glossy('#ff5fa8')], [ball(.9, 5, 1, 1.15, 1).translate(.9, 0, .3), glossy('#5fb8ff')], [ball(.9, 5.1, 1, 1.15, 1).translate(-.8, 0, -.3), glossy('#ffd23f')])] },
    sport: { ground: '#5fc96a', core: 56, find: ['🏅', 'Medaille', '#ffd23f'], kinds: [leafy(4, '#3fae55', '#5cc465'), bush(5, '#46b85a', '#ffffff'), K(3, [.8, 1.2], 0, [cone(.3, .7, .35, 10), glossy('#ff9838')], [cyl(.4, .4, .06, .03, 10), glossy('#ff9838')]),
      K(2, [.8, 1.4], .2, [cyl(.05, .05, 3.4, 1.7, 6), glossy('#ffffff')], [box(.05, .8, 1.3, 2.9).translate(0, 0, .68), glossy('#ff5fa8')]), K(2, [.7, 1.3], .6, [ball(.55, .55), glossy('#ffffff')]), K(1.5, [1, 1.3], 1, [box(2.2, .12, .6, .55), fl('#c79a63')], [box(2.2, .6, .1, .95).translate(0, 0, -.28), fl('#c79a63')], [box(.12, .55, .6, .27).translate(.9, 0, 0), fl('#3a3f52')], [box(.12, .55, .6, .27).translate(-.9, 0, 0), fl('#3a3f52')]),
      K(.25, [1, 1.3], 1.4, [cyl(1.3, 1.5, .5, .25, 6), glossy('#ffd23f')], [cyl(.9, 1.1, .9, .95, 6), glossy('#c9ced8')], [cyl(.5, .7, 1.3, 2, 6), glossy('#ffd23f')], [ball(.5, 3.1), glow('#ffd23f', .6)])] },
    land: { ground: '#6fbf63', core: 98, find: ['🌰', 'Glücks-Nuss', '#b07a45'], kinds: [pine(5, '#2f8f45', '#3fae55'), leafy(4, '#3fae55', '#5cbf5a'), rocks(3), bush(6, '#3fae55', '#ff5a6e'), dots(9, '#ffd23f'), dots(9, '#c98aff'),
      K(.25, [1, 1.5], 1.2, ...[0, 1, 2, 3, 4].map(i => [cyl(.5, .6, 3.2 + (i % 2), 1.6 + (i % 2) * .5, 7).translate(Math.cos(i * 1.256) * 3.4, 0, Math.sin(i * 1.256) * 3.4), rock]), [gm(new THREE.OctahedronGeometry(.5, 0), 1.6), glow('#7dffea', 1.1)]),
      K(.2, [1, 1.3], 0, [gm(new THREE.CircleGeometry(5, 22).rotateX(-Math.PI / 2), .06), new THREE.MeshPhysicalMaterial({ color: '#3fa9e8', roughness: .12 })], [gm(new THREE.RingGeometry(5, 5.8, 22).rotateX(-Math.PI / 2), .05), soft('#e8d9a6', { roughness: 1 })])] } };
  { const P_ = { hub: { 3: { r: .85, h: 1.3 } }, wald: { 4: { r: .85, h: 1.3 }, 6: { r: .3, h: .75, bo: 9 }, 7: { r: 2.7, h: 5.5, b: 3.6, bo: 13, sr: .9 } }, wueste: { 2: { r: .85, h: 1.3 } }, sky: { 0: { r: 1.5, h: .95, bo: 9 } }, space: { 0: { r: .85, h: 1.3 } }, water: { 2: { r: .7, h: 1 }, 4: { r: .85, h: 1.3 } },
      spiel: { 0: { r: .8, h: 1.4 }, 1: { r: .8, h: 1.4 }, 2: { r: .8, h: 1.4 }, 3: { r: .8, h: 1.4 }, 4: { r: .6, h: 1.35, bo: 11 }, 7: { r: 1.9, h: 3.4 } }, sport: { 4: { r: .5, h: 1.05, bo: 10 }, 5: { r: 1, h: .6 }, 6: { r: 1.4, h: .5 } }, land: { 2: { r: .85, h: 1.3 } } }; for (const w in P_) for (const i in P_[w]) BIG.th[w].kinds[i].p = P_[w][i]; }
  for (const [id, T] of Object.entries(BIG.th)) { T.id = id; T.seed = [...id].reduce((s, c) => s * 31 + c.charCodeAt(0) | 0, 7); if (T.ground) { const A = AREAS[id], o = add(new THREE.CircleGeometry(A.R + 40, 72), soft(T.ground, { roughness: 1 }), A.cx, -.03, A.cz, scene, false); o.rotation.x = -Math.PI / 2; o.receiveShadow = true; o.userData.kind = 'floor'; }
    if (!Array.isArray(SAVE.big[id])) SAVE.big[id] = []; }
}
BIG.fm = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.42, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: .6, roughness: .15, flatShading: true }), 120); BIG.fm.frustumCulled = false; BIG.fm.count = 0; scene.add(BIG.fm);
function bigChunk(T, A, cx, cz) { const key = T.id + ':' + cx + ':' + cz; let ch = BIG.cache.get(key); if (ch) return ch; let s = (T.seed ^ Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663)) >>> 0; const rng = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const C = BIG.C, items = [], finds = [], put = () => { const x = A.cx + (cx + rng()) * C, z = A.cz + (cz + rng()) * C, d = Math.hypot(x - A.cx, z - A.cz); return d > T.core && d < A.R - 4 && !(SITES[T.id] || []).some(S => Math.hypot(x - S.x, z - S.z) < S.ex) && !(STAT.list[T.id] || []).some(S => Math.abs(x - S.x) < 14 && Math.abs(z - S.z) < 14) ? [x, z] : (rng(), null); };
  T.kinds.forEach((k, ki) => { const n = Math.floor(k.n) + (rng() < k.n % 1 ? 1 : 0); for (let i = 0; i < n; i++) { const p = put(), ry = rng() * TAU, sc = k.s[0] + rng() * (k.s[1] - k.s[0]); if (!p) continue; if (k.r && items.some(o => o[5] && Math.hypot(o[1] - p[0], o[2] - p[1]) < o[5] + k.r * sc + .6)) continue; items.push([ki, p[0], p[1], ry, sc, k.r * sc]); } });
  for (let i = 0; i < 2; i++) { const p = put(); if (p && !items.some(o => o[5] && Math.hypot(o[1] - p[0], o[2] - p[1]) < o[5] + .8)) finds.push({ id: cx + ',' + cz + ',' + i, x: p[0], z: p[1] }); }
  ch = { items, finds }; if (BIG.cache.size > 400) BIG.cache.clear(); BIG.cache.set(key, ch); return ch; }
function bigBuild(T, A, pcx, pcz) { if (!T.im) { T.im = T.kinds.map(k => k.parts.map(([geo, mat]) => { const m = new THREE.InstancedMesh(geo, mat, Math.ceil(k.n * 49 * 1.25) + 10); m.frustumCulled = false; m.castShadow = !!k.r; m.receiveShadow = true; scene.add(m); return m; })); }
  for (let i = solids.length - 1; i >= 0; i--) if (solids[i].ck) solids.splice(i, 1); for (let i = platforms.length - 1; i >= 0; i--) if (platforms[i].ck) platforms.splice(i, 1); if (P.on && P.on.ck) P.on = null; const cnt = T.kinds.map(() => 0), D = BIG.D, got = new Set(SAVE.big[T.id]); BIG.finds = [];
  for (let dx = -BIG.RNG; dx <= BIG.RNG; dx++) for (let dz = -BIG.RNG; dz <= BIG.RNG; dz++) { const ch = bigChunk(T, A, pcx + dx, pcz + dz); for (const [ki, x, z, ry, sc, r] of ch.items) { const ims = T.im[ki]; if (cnt[ki] >= ims[0].instanceMatrix.count) continue; D.position.set(x, 0, z); D.rotation.set(0, ry, 0); D.scale.setScalar(sc); D.updateMatrix(); for (const m of ims) m.setMatrixAt(cnt[ki], D.matrix); cnt[ki]++; const kp = T.kinds[ki].p; if (kp) { if (Math.abs(dx) < 2 && Math.abs(dz) < 2) { platforms.push({ type: 'cyl', x, z, r: kp.r * sc, top: kp.h * sc, bottom: (kp.b || 0) * sc, ck: 1, ...(kp.bo ? { bounce: kp.bo, tr: { dip: 0, dv: 0, col: '#ffffff' } } : {}) }); if (kp.sr) solids.push({ x, z, r: kp.sr * sc, h: kp.b * sc, ck: 1 }); } } else if (r) solids.push({ x, z, r, ck: 1 }); } for (const f of ch.finds) if (!got.has(f.id)) BIG.finds.push(f); }
  T.im.forEach((ims, ki) => ims.forEach(m => { m.count = cnt[ki]; m.instanceMatrix.needsUpdate = true; m.visible = true; })); bigFinds(T); }
function bigFinds(T) { const D = BIG.D, n = Math.min(120, BIG.finds.length); BIG.fm.material.color.set(T.find[2]); BIG.fm.material.emissive.set(T.find[2]); for (let i = 0; i < n; i++) { const f = BIG.finds[i]; D.position.set(f.x, 1, f.z); D.rotation.set(0, i, 0); D.scale.setScalar(1); D.updateMatrix(); BIG.fm.setMatrixAt(i, D.matrix); } BIG.fm.count = n; BIG.fm.instanceMatrix.needsUpdate = true; }
movers.push((t, dt) => { const T = BIG.th[ENV.id], A = ENV; if (!T) { if (BIG.key) { BIG.key = ''; BIG.fm.count = 0; for (const o of Object.values(BIG.th)) if (o.im) o.im.forEach(a => a.forEach(m => m.visible = false)); for (let i = solids.length - 1; i >= 0; i--) if (solids[i].ck) solids.splice(i, 1); } return; }
  const pcx = Math.floor((P.x - A.cx) / BIG.C), pcz = Math.floor((P.z - A.cz) / BIG.C), key = T.id + ':' + pcx + ':' + pcz; if (key !== BIG.key) { if (BIG.key.split(':')[0] !== T.id) for (const o of Object.values(BIG.th)) if (o.im && o !== T) o.im.forEach(a => a.forEach(m => m.visible = false)); BIG.key = key; bigBuild(T, A, pcx, pcz); }
  BIG.fm.position.y = Math.sin(t * 2.4) * .18; BIG.fm.material.emissiveIntensity = .6 + Math.sin(t * 5) * .3;
  if (P.state === 'player' && !RIDE.on && P.y < 3.5) for (let i = 0; i < BIG.finds.length; i++) { const f = BIG.finds[i]; if (Math.abs(P.x - f.x) > 1.5 || Math.abs(P.z - f.z) > 1.5) continue; BIG.finds.splice(i, 1); SAVE.big[T.id].push(f.id); bigFinds(T); const n = SAVE.big[T.id].length, all = BIG.tot(); earn(3, true); saveT = .5; Snd.tone(800, 1500, .14, 'sine', .08); puff(f.x, 1.2, f.z, 22, [T.find[2], '#ffffff'], 4, 5); popText(`${T.find[0]} ${T.find[1]} ${n} · +3 🪙`);
      if (n % 10 === 0) { earn(20); Snd.yay(); showBanner(`${T.find[0]} ${n} ${T.find[1]}-Funde in dieser Welt! +20 🪙 · insgesamt ${all}`); } break; } });
Object.assign(MS.game, { BIG, solids, platforms });

/* ================= 🏘️ Orte in den Riesen-Welten: Dörfer mit Aufträgen, Spielplätze, Tierwiesen, Rennen, Türme, Schnellreise ================= */
SAVE.wp = SAVE.wp && typeof SAVE.wp === 'object' ? SAVE.wp : {}; SAVE.sq = SAVE.sq && typeof SAVE.sq === 'object' ? SAVE.sq : {}; SAVE.rec = SAVE.rec && typeof SAVE.rec === 'object' ? SAVE.rec : {};
const SITE_T = { dorf: ['🏘️', 'Dorf', 20], spiel: ['🛝', 'Spielplatz', 18], tiere: ['🐾', 'Tierwiese', 25], rennen: ['🏁', 'Rennen', 38], turm: ['🗼', 'Schatz-Turm', 14] },
  SITE_W = { hub: { p: 'Squishy', wall: ['#ffe2b8', '#d9f0ff', '#ffe9f2', '#e9ffd9'], roof: ['#e0584f', '#4f8fe0', '#c25fb0', '#4fae5c'], rs: 'cone', an: ['🐰', 'Häschen', '#ffffff', 'long'], deco: '#63dd7c' },
    wald: { p: 'Wald', wall: ['#a9794a', '#8f6238', '#b98a5a', '#9c6f42'], roof: ['#3f7d3b', '#2f6b33', '#4f8f45', '#5a4a2a'], rs: 'cone', an: ['🦊', 'Fuchs', '#ff8a3c', 'spitz'], deco: '#ff5a5a' },
    wueste: { p: 'Oasen', wall: ['#f1d9a0', '#e6c988', '#f8e7bd', '#e2bd70'], roof: ['#d98a4a', '#c9744a', '#e0a05a', '#b8643a'], rs: 'dome', an: ['🦊', 'Wüstenfuchs', '#f3d9a6', 'spitz'], deco: '#ffb36b' },
    sky: { p: 'Wolken', wall: ['#ffffff', '#fff3fa', '#f2f8ff', '#fffbe6'], roof: ['#ff8fc8', '#9fc8ff', '#ffd76b', '#c9a8ff'], rs: 'cone', an: ['🐑', 'Wolken-Schaf', '#ffffff', 'rund'], deco: '#ffd23f' },
    space: { p: 'Mond', wall: ['#e7e9f5', '#d9dcf0', '#f1f2fa', '#cfd3ea'], roof: ['#8a6bff', '#5fd8ff', '#ff6bd0', '#63dd7c'], rs: 'dome', an: ['👽', 'Alien', '#7dffb0', 'antenne'], deco: '#7dffea' },
    water: { p: 'Muschel', wall: ['#ffd9ec', '#d5f5ff', '#fff1b8', '#e4e4f4'], roof: ['#ff8fb4', '#5fb8ff', '#ffb02e', '#b98aff'], rs: 'dome', an: ['🐢', 'Schildkröte', '#5cc46a', 'keine'], deco: '#ffd9ec', dive: true },
    spiel: { p: 'Spiel', wall: ['#ff5fa8', '#5fb8ff', '#ffd23f', '#63dd7c'], roof: ['#ffd23f', '#ff5fa8', '#5fb8ff', '#c98aff'], rs: 'flat', an: ['🧸', 'Teddy', '#b07a45', 'rund'], deco: '#ff5fa8' },
    sport: { p: 'Sport', wall: ['#ffffff', '#e9f6ff', '#fff6e0', '#eaffea'], roof: ['#ff5a4a', '#3f8fe0', '#ffb02e', '#3fae55'], rs: 'cone', an: ['🐶', 'Hund', '#c79a63', 'rund'], deco: '#ffd23f' },
    land: { p: 'Abenteuer', wall: ['#ffe2b8', '#e9ffd9', '#d9f0ff', '#ffe9f2'], roof: ['#e0584f', '#4fae5c', '#4f8fe0', '#c25fb0'], rs: 'cone', an: ['🦌', 'Reh', '#b07a45', 'spitz'], deco: '#b07a45' } },
  SITES = {}, SITE = { built: {}, animals: [], folk: [], race: null, el: ui('g-tj', '') };
SITE.el.style.top = '122px';
for (const [id, W] of Object.entries(SITE_W)) { const A = id === 'hub' ? HUB : AREAS[id], types = W.dive ? ['dorf', 'tiere', 'rennen', 'tiere', 'dorf', 'rennen', 'tiere', 'dorf'] : ['dorf', 'spiel', 'tiere', 'rennen', 'turm', 'tiere', 'dorf', 'spiel'], off = [...id].reduce((s, c) => s + c.charCodeAt(0), 0) % 40 / 100, dirs = ['Ost', 'Südost', 'Süd', 'Südwest', 'West', 'Nordwest', 'Nord', 'Nordost'];
  SITES[id] = types.map((ty, i) => { const a = i * TAU / 8 + off, r = i % 2 ? 275 : 155; return { i, id, ty, ic: SITE_T[ty][0], n: `${W.p}-${SITE_T[ty][1]} ${dirs[i]}`, x: A.cx + Math.cos(a) * r, z: A.cz + Math.sin(a) * r, ex: SITE_T[ty][2] }; }); if (!Array.isArray(SAVE.wp[id])) SAVE.wp[id] = []; }
function siteBuild(id) { if (SITE.built[id]) return; SITE.built[id] = true; const W = SITE_W[id], wood = soft('#7a4f2a', { roughness: .9 }), stone = soft('#9a98a8', { roughness: 1, flatShading: true }), neon = (c, i = 1.4) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: .3 });
  for (const S of SITES[id]) { OX = S.x; OZ = S.z; const cols = ['#ff5fa8', '#5fb8ff', '#ffd23f', '#63dd7c', '#c98aff'];
    /* Wegstein für Schnellreise */
    add(new THREE.CylinderGeometry(.5, .7, 1.6, 6), stone, OX, .8, OZ + 6, scene); S.gem = add(new THREE.OctahedronGeometry(.42, 0), neon(W.deco, 1.6), OX, 2.3, OZ + 6, scene, false); solids.push({ x: OX, z: OZ + 6, r: .7 }); sign3(`${S.ic} ${S.n}`, OX, 7, OZ + 6, 7.5);
    if (S.ty === 'dorf') { const house = (x, z, k) => { const wl = glossy(W.wall[k % 4], { roughness: .8 }), rf = glossy(W.roof[k % 4], { roughness: .7 }), f = z < 0 ? 1 : -1, T = .25, w = 5, d = 4.4, H = 3, hx = OX + x, hz = OZ + z, lamp = new THREE.MeshStandardMaterial({ color: '#fff3b0', emissive: '#ffd866', emissiveIntensity: .9 });
          bx(x, 0, z - f * d / 2, w, H, T, wl); for (const q of [-1, 1]) { bx(x + q * w / 2, 0, z, T, H, d + T, wl); bx(x + q * 1.6, 0, z + f * d / 2, 1.8, H, T, wl); add(new THREE.BoxGeometry(.06, .9, 1.1), lamp, hx + q * (w / 2 + .14), 1.9, hz, scene, false); }
          add(new THREE.BoxGeometry(1.4, .8, T), wl, hx, 2.6, hz + f * d / 2, scene); add(new THREE.BoxGeometry(w, .06, d), wood, hx, .04, hz, scene, false); add(new THREE.CircleGeometry(1.1, 20), rf, hx, .09, hz, scene, false).rotation.x = -Math.PI / 2;
          bx(x - 1.5, 0, z - f * 1.4, 1.6, .45, 1, rf); add(new THREE.BoxGeometry(.5, .16, .8), soft('#ffffff'), hx - 2, .55, hz - f * 1.4, scene, false); cy(x + 1.6, 0, z - f * 1.3, .5, .7, wood); add(new THREE.SphereGeometry(.16, 10, 8), lamp, hx + 1.6, .95, hz - f * 1.3, scene, false);
          const r = new THREE.Group(); r.position.set(hx, 0, hz); scene.add(r); if (W.rs === 'cone') { add(new THREE.ConeGeometry(4.2, 2.4, 4), rf, 0, 4.2, 0, r).rotation.y = Math.PI / 4; } else if (W.rs === 'dome') add(new THREE.SphereGeometry(2.9, 16, 10, 0, TAU, 0, Math.PI / 2), rf, 0, 3, 0, r).scale.set(1, .75, .9); else { add(new THREE.BoxGeometry(5.4, .5, 4.8), rf, 0, 3.25, 0, r); add(new THREE.BoxGeometry(1.4, 1.4, 1.4), glossy(W.roof[(k + 1) % 4]), 1, 4.2, 0, r); }
          (S.roofs = S.roofs || []).push({ r, x: hx, z: hz }); };
      [[-9, -7], [9, -7], [-10, 6], [10, 7]].forEach(([x, z], k) => house(x, z, k + S.i)); cy(0, 0, -2, 1.3, .8, stone); add(new THREE.CylinderGeometry(1.05, 1.05, .08, 18), new THREE.MeshPhysicalMaterial({ color: '#3fa9e8', roughness: .1 }), OX, .82, OZ - 2, scene, false);
      const npc = (x, z, pi, hat) => { const w = makeSquishy(PRODUCTS[pi % PRODUCTS.length]); w.root.userData.kind = 'deco'; w.root.position.set(OX + x, 0, OZ + z); if (hat) add(new THREE.ConeGeometry(.7, .6, 16), glossy(hat), 0, 1.25, 0, w.root); scene.add(w.root); return { r: w.root, x: OX + x, z: OZ + z, id, ph: pi }; };
      S.boss = npc(3, 2.5, S.i * 3 + id.length, '#ffd23f'); solids.push({ x: S.boss.x, z: S.boss.z, r: .7 }); for (let k = 0; k < 3; k++) SITE.folk.push(npc(rand(-6, 6), rand(-6, 4), S.i * 5 + k * 7 + 1)); }
    if (S.ty === 'spiel') { const tr = { dip: 0, dv: 0, col: cols[S.i % 5] }; cy(0, .45, -3, 2.6, .3, glossy(cols[S.i % 5]), { bounce: 15, tr }); add(new THREE.CylinderGeometry(2.2, 2.2, .31, 24), soft('#2a2d3e'), OX, .6, OZ - 3, scene, false); for (let k = 0; k < 3; k++) coinItem(OX, 6 + k * 2.2, OZ - 3, 2);
      for (let k = 0; k < 4; k++) { const x = -9 + k * 3.4, z = 3 + (k % 2) * 1.5, c = cols[(k + 1) % 5]; cy(x, 0, z, .3, .6 + k * .4, soft('#fff3e0')); cy(x, .6 + k * .4, z, 1.1, .3, glossy(c), { bounce: 9 + k, tr: { dip: 0, dv: 0, col: c } }); }
      cy(7, 0, 5, 2.2, 4.2, glossy(cols[(S.i + 2) % 5])); for (let k = 0; k < 6; k++) bx(7 - 2.6 - k * .9, 0, 5, .9, 3.6 - k * .6, 2, glossy(cols[(S.i + 3) % 5])); coinItem(OX + 7, 5.4, OZ + 5, 5); for (let k = 0; k < 6; k++) add(new THREE.SphereGeometry(.36, 10, 8), glossy(cols[k % 5]), OX + Math.cos(Math.PI * k / 5) * 3 - 8, .4 + Math.sin(Math.PI * k / 5) * 3, OZ - 8, scene, false); }
    if (S.ty === 'tiere') { for (let k = 0; k < 14; k++) { const a = k * TAU / 14; if (k === 3 || k === 4) continue; add(new THREE.CylinderGeometry(.09, .09, 1, 6), wood, OX + Math.cos(a) * 11, .5, OZ + Math.sin(a) * 11, scene, false); }
      for (let k = 0; k < 6; k++) { const g = new THREE.Group(), m = glossy(W.an[2]), e = W.an[3], dk = new THREE.MeshBasicMaterial({ color: '#1d1a26' }); add(new THREE.SphereGeometry(.45, 12, 10), m, 0, e === 'keine' ? .3 : .45, 0, g).scale.set(1, e === 'keine' ? .55 : .9, 1.3); add(new THREE.SphereGeometry(.3, 12, 10), m, 0, e === 'keine' ? .38 : .8, .5, g); for (const s of [-1, 1]) { add(new THREE.SphereGeometry(.04, 6, 5), dk, s * .12, e === 'keine' ? .45 : .86, .77, g, false);
            if (e === 'long') add(new THREE.CapsuleGeometry(.07, .36, 4, 8), m, s * .13, 1.22, .45, g, false); else if (e === 'spitz') add(new THREE.ConeGeometry(.1, .28, 6), m, s * .16, 1.13, .45, g, false); else if (e === 'rund') add(new THREE.SphereGeometry(.11, 8, 6), m, s * .2, 1.05, .45, g, false); else if (e === 'antenne') { add(new THREE.CylinderGeometry(.015, .015, .4, 4), dk, s * .1, 1.2, .5, g, false); add(new THREE.SphereGeometry(.06, 6, 5), neon('#ffd23f', 2), s * .1, 1.42, .5, g, false); } }
          if (e === 'keine') add(new THREE.SphereGeometry(.5, 12, 8, 0, TAU, 0, Math.PI / 2), glossy('#3f8f4f'), 0, .3, 0, g).scale.set(1, .7, 1.2); const x = OX + rand(-8, 8), z = OZ + rand(-8, 8); g.position.set(x, 0, z); scene.add(g); SITE.animals.push({ g, x, z, hx: OX, hz: OZ, a: rand(0, TAU), t: rand(0, 3), hop: 0, cd: 0, id, nm: W.an }); } }
    if (S.ty === 'rennen') { S.cps = []; for (let k = 0; k < 8; k++) { const a = k * TAU / 8 + .4, r = 26 + (k % 2) * 6, x = OX + Math.cos(a) * r, z = OZ + Math.sin(a) * r, m = neon(cols[k % 5], .3), o = add(new THREE.TorusGeometry(2.1, .16, 8, 28), m, x, 2.4, z, scene, false); o.rotation.y = -a; S.cps.push({ x, z, o, m }); }
      for (const s of [-1, 1]) add(new THREE.CylinderGeometry(.08, .08, 3.4, 6), soft('#ffffff'), OX + s * 2, 1.7, OZ, scene, false); const fc = cv(64, 32), fg = fc.getContext('2d'); for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { fg.fillStyle = (i + j) % 2 ? '#1d1a26' : '#ffffff'; fg.fillRect(i * 8, j * 8, 8, 8); } add(new THREE.BoxGeometry(4, 1, .08), new THREE.MeshBasicMaterial({ map: tex(fc, 1, 1) }), OX, 3, OZ, scene, false); }
    if (S.ty === 'turm') { add(new THREE.CylinderGeometry(1.4, 1.8, 11, 10), stone, OX, 5.5, OZ, scene); solids.push({ x: OX, z: OZ, r: 1.7, h: 10.5 }); for (let k = 0; k < 29; k++) { const a = k * .48; cy(Math.cos(a) * 4, k * .38 + .1, Math.sin(a) * 4, 1.25, .28, glossy(cols[k % 5])); } cy(0, 11, 0, 2.7, .4, glossy(W.roof[0])); chest(OX + .9, 11.4, OZ, true); coinItem(OX - 1.1, 12.6, OZ, 5); for (let k = 0; k < 8; k++) add(new THREE.BoxGeometry(.6, .7, .6), stone, OX + Math.cos(k * TAU / 8 + .2) * 2.35, 11.75, OZ + Math.sin(k * TAU / 8 + .2) * 2.35, scene, false); } } }
function sitesHTML() { const list = SITES[ENV.id] || [], got = SAVE.wp[ENV.id] || []; return `<h3>🧭 Schnellreise</h3><p class="g-sub">Orte, die du schon entdeckt hast: ${got.length} von ${list.length} in dieser Welt.</p><div class="g-cards"><button data-q="st:home"><i>🏠</i><b>Zum Start</b><span>Zurück zum Anfang dieser Welt</span></button>` + list.filter(s => got.includes(s.i)).map(s => `<button data-q="st:${s.i}"><i>${s.ic}</i><b>${s.n}</b></button>`).join('') + '</div>'; }
{ const op1 = openPick; openPick = function (kind, html) { op1(kind, html); if (kind === 'sites') pickBox.firstChild.insertAdjacentHTML('beforeend', sitesHTML()); };
  const q1 = qAct; qAct = function (id) { if (id.slice(0, 3) !== 'st:') return q1(id); const k = id.slice(3), S = (SITES[ENV.id] || [])[+k]; closePick(); if (P.state !== 'player' || RIDE.on) return true; if (k === 'home') { P.x = ENV.cx + (ENV.s ? ENV.s[0] : 0); P.z = ENV.cz + (ENV.s ? ENV.s[1] : 0); } else if (S) { P.x = S.x + 1.8; P.z = S.z + 7.5; } P.y = ENV.dive ? 1.5 : .3; P.vx = P.vy = P.vz = 0; Snd.tone(300, 1200, .4, 'sine', .08); puff(P.x, 1, P.z, 40, COLORS, 6, 7); return true; }; }
function raceEnd(ok) { const R = SITE.race; if (!R) return; SITE.race = null; SITE.el.classList.remove('on'); for (const c of R.S.cps) c.m.emissiveIntensity = .3; if (!ok) { toast('Rennen abgebrochen.'); return; } const key = R.S.id + ':' + R.S.i, t = Math.round(R.t * 10) / 10, best = SAVE.rec[key], rec = !best || t < best; if (rec) SAVE.rec[key] = t; earn(rec ? 50 : 30); saveT = .2; Snd.yay(); shake = .3; puff(P.x, P.y + 1, P.z, 90, COLORS, 8, 9); showBanner(rec ? `🏆 Neuer Rekord: ${t} Sekunden! +50 🪙` : `🏁 Geschafft in ${t} Sekunden. Dein Rekord: ${best} · +30 🪙`); }
function siteAct(px, pz) { const list = SITES[ENV.id]; if (!list) return null;
  for (const S of list) { if (Math.abs(px - S.x) > 45 || Math.abs(pz - S.z) > 45) continue;
    if (Math.hypot(px - S.x, pz - (S.z + 6)) < 2.4) return { k: 'swp' + S.i, t: '🧭 Schnellreise', fn: () => openPick('sites') };
    if (S.ty === 'rennen' && !SITE.race && Math.hypot(px - S.x, pz - S.z) < 3.2) { const b = SAVE.rec[S.id + ':' + S.i]; return { k: 'srace' + S.i, t: `🏁 Rennen starten${b ? ' · Rekord ' + b + ' s' : ''}`, fn: () => { SITE.race = { S, n: 0, t: 0 }; SITE.el.classList.add('on'); Snd.tone(400, 900, .3, 'square', .07); showBanner('🏁 Los! Lauf durch alle 8 Ringe. Der helle Ring ist der nächste.'); } }; }
    if (S.ty === 'dorf' && S.boss && Math.hypot(px - S.boss.x, pz - S.boss.z) < 3) { const key = S.id + ':' + S.i, Q = SAVE.sq[key], F = BIG.th[S.id].find, have = SAVE.big[S.id].length; if (!Q || Q.base === undefined) return { k: 'sq0' + key, t: `📜 Auftrag annehmen: Finde 5 ${F[0]} ${F[1]}`, fn: () => { SAVE.sq[key] = { base: have, n: Q ? Q.n : 0 }; saveT = .2; Snd.pop(); showBanner(`📜 Auftrag: Finde 5 ${F[0]} in dieser Welt. Die gelben Punkte auf der Minikarte helfen dir.`); } };
      const got = have - Q.base, rew = 40 + Math.min(Q.n, 6) * 10; return got >= 5 ? { k: 'sq2' + key, t: `🎁 Auftrag fertig! · +${rew} 🪙`, fn: () => { SAVE.sq[key] = { n: Q.n + 1 }; earn(rew); saveT = .2; Snd.yay(); puff(S.boss.x, 1.5, S.boss.z, 70, COLORS, 6, 8); showBanner('🎉 Danke! Das ganze Dorf freut sich.'); } } : { k: 'sq1' + key + got, t: `📜 Auftrag: ${got} von 5 ${F[0]} gefunden` }; } }
  for (const a of SITE.animals) if (a.id === ENV.id && a.cd <= 0 && Math.hypot(px - a.x, pz - a.z) < 2.3) return { k: 'span', t: `${a.nm[0]} ${a.nm[1]} streicheln`, fn: () => { a.cd = 20; earn(2); puff(a.x, 1, a.z, 12, ['#ff8fc8', '#ffffff'], 2, 3); Snd.tone(700, 1100, .15, 'sine', .07); popText('💕'); quest('bump'); } };
  return null; }
movers.push((t, dt) => { const list = SITES[ENV.id]; if (!list) { if (SITE.race) raceEnd(false); return; } siteBuild(ENV.id);
  for (const S of list) { const d = Math.hypot(P.x - S.x, P.z - S.z); if (d > 120) continue; S.gem.rotation.y = t * 2; if (S.roofs) for (const h of S.roofs) h.r.visible = !(Math.abs(P.x - h.x) < 3.1 && Math.abs(P.z - h.z) < 2.8); S.gem.position.y = 2.3 + Math.sin(t * 2.5) * .15; if (d < 12 && !SAVE.wp[S.id].includes(S.i)) { SAVE.wp[S.id].push(S.i); earn(10); saveT = .2; Snd.yay(); showBanner(`📍 Ort entdeckt: ${S.n} · ${SAVE.wp[S.id].length} von ${list.length} · +10 🪙`); } }
  for (const a of SITE.animals) { if (a.id !== ENV.id) continue; a.cd -= dt; if (Math.abs(P.x - a.x) > 70 || Math.abs(P.z - a.z) > 70) continue; if ((a.t -= dt) <= 0) { a.t = rand(.6, 2.4); a.a = Math.hypot(a.x - a.hx, a.z - a.hz) > 8 ? Math.atan2(a.hx - a.x, a.hz - a.z) : rand(0, TAU); a.hop = Math.random() < .75 ? .45 : 0; } if (a.hop > 0) { a.hop -= dt; a.x += Math.sin(a.a) * dt * 3; a.z += Math.cos(a.a) * dt * 3; a.g.position.set(a.x, Math.sin(Math.max(0, a.hop) / .45 * Math.PI) * .4, a.z); a.g.rotation.y = a.a; } }
  for (const f of SITE.folk) { if (f.id !== ENV.id || Math.abs(P.x - f.x) > 70 || Math.abs(P.z - f.z) > 70) continue; const a = t * .35 + f.ph, x = f.x + Math.cos(a) * 2.2, z = f.z + Math.sin(a * 1.3) * 2.2; f.r.position.set(x, Math.abs(Math.sin(t * 4 + f.ph)) * .12, z); f.r.rotation.y = Math.hypot(P.x - x, P.z - z) < 5 ? Math.atan2(P.x - x, P.z - z) : -a; }
  const R = SITE.race; if (R) { R.t += dt; const c = R.S.cps[R.n]; R.S.cps.forEach((o, i) => o.m.emissiveIntensity = i === R.n ? 1.6 + Math.sin(t * 10) * .8 : i < R.n ? .05 : .3); SITE.el.innerHTML = `<span>🏁</span><b>Ring ${R.n + 1} von 8 · ${R.t.toFixed(1)} s</b>`;
    if (Math.hypot(P.x - c.x, P.z - c.z) < 2.4 && P.y < 6) { R.n++; Snd.tone(600 + R.n * 80, 1100 + R.n * 80, .12, 'sine', .08); puff(c.x, 2.4, c.z, 24, [c.m.color.getStyle(), '#ffffff'], 5, 3); if (R.n >= 8) raceEnd(true); } else if (Math.hypot(P.x - R.S.x, P.z - R.S.z) > 75 || R.t > 180) raceEnd(false); } });
Object.assign(MS.game, { SITES, SITE, siteAct, openPick });

/* ================= 🛵 Flitzer, 🎣 Angeln, 📦 Liefer-Aufträge in den Riesen-Welten ================= */
SAVE.fish = SAVE.fish && typeof SAVE.fish === 'object' ? SAVE.fish : {}; SAVE.deln = SAVE.deln | 0;
const FISHES = [['🐟', 'Silberfisch', 30, 4], ['🐠', 'Streifenfisch', 22, 6], ['🦐', 'Garnele', 12, 7], ['🐡', 'Kugelfisch', 14, 9], ['🦀', 'Krabbe', 8, 10], ['👢', 'Alter Stiefel', 6, 1], ['🐙', 'Mini-Krake', 6, 15], ['🦞', 'Hummer', 4, 20], ['⭐', 'Seestern', 3, 25], ['👑', 'Goldfisch-König', 1, 60]];
const AKT = { ride: false, g: null, fish: null, del: null, el: ui('g-tj', '') }; AKT.el.style.top = '158px';
{ const mk = col => { const g = new THREE.Group(), dk = soft('#2a2d3e'), c = glossy(col); add(new THREE.BoxGeometry(.5, .1, 1.7), c, 0, .28, 0, g); for (const z of [-.8, .8]) { const w = add(new THREE.CylinderGeometry(.26, .26, .16, 16), dk, 0, .26, z, g); w.rotation.z = Math.PI / 2; } add(new THREE.CylinderGeometry(.045, .045, 1.5, 8), soft('#d9dce6', { metalness: .6, roughness: .3 }), 0, 1, .78, g); const h = add(new THREE.CylinderGeometry(.05, .05, .9, 8), dk, 0, 1.75, .78, g); h.rotation.z = Math.PI / 2; add(new THREE.SphereGeometry(.09, 8, 6), new THREE.MeshStandardMaterial({ color: '#fff3b0', emissive: '#ffd866', emissiveIntensity: 1.5 }), 0, 1.45, .86, g, false); return g; };
  AKT.g = mk('#ff5fa8'); AKT.g.visible = false; scene.add(AKT.g);
  AKT.bob = add(new THREE.SphereGeometry(.16, 10, 8), glossy('#ff3b3b'), 0, 0, 0, scene, false); AKT.bob.visible = false;
  const a0 = applyPrizes; applyPrizes = function () { a0(); if (AKT.ride) P.turbo *= 2.5; };
  const sb0 = siteBuild; siteBuild = function (id) { if (SITE.built[id]) return; sb0(id); const W = SITE_W[id], wood = soft('#7a4f2a', { roughness: .9 });
    for (const S of SITES[id]) { if (!W.dive) { const p = mk(['#ff5fa8', '#5fb8ff', '#ffd23f', '#63dd7c'][S.i % 4]); p.position.set(S.x + 2.6, 0, S.z + 6); p.rotation.y = .6; scene.add(p); S.flz = { x: S.x + 2.6, z: S.z + 6 }; }
      if (S.ty === 'tiere' && !W.dive) { const px = S.x, pz = S.z - 17; const w = add(new THREE.CircleGeometry(3.6, 26), new THREE.MeshPhysicalMaterial({ color: id === 'space' ? '#7dffea' : '#3fa9e8', roughness: .1, transparent: true, opacity: .92 }), px, .07, pz, scene, false); w.rotation.x = -Math.PI / 2; const r = add(new THREE.RingGeometry(3.6, 4.3, 26), soft('#d9c79a', { roughness: 1 }), px, .06, pz, scene, false); r.rotation.x = -Math.PI / 2; add(new THREE.BoxGeometry(1.4, .16, 2.6), wood, px, .22, pz + 3.4, scene); sign3('🎣 Angel-Teich', px, 3.4, pz + 4.6, 3.6); S.pond = { x: px, z: pz }; } } }; }
function aktRide(on) { AKT.ride = on; AKT.g.visible = on; applyPrizes(); if (on) { Snd.tone(300, 700, .25, 'sawtooth', .05); showBanner('🛵 Flitzer! Du bist jetzt viel schneller. Mit E steigst du wieder ab.'); } }
function fishEnd(msg) { AKT.fish = null; AKT.bob.visible = false; if (msg) toast(msg); }
function delEnd(ok) { const D = AKT.del; if (!D) return; AKT.del = null; AKT.el.classList.remove('on'); if (!ok) { Snd.tone(400, 200, .3, 'sine', .08); toast('📦 Zu spät! Das Paket ist zurück im Dorf.'); return; } SAVE.deln++; earn(D.rew); saveT = .2; Snd.yay(); puff(P.x, 1.2, P.z, 70, COLORS, 6, 8); showBanner(`📦 Paket geliefert! +${D.rew} 🪙 · Lieferungen insgesamt: ${SAVE.deln}`); }
{ const s0 = siteAct; siteAct = function (px, pz) {
    if (AKT.ride) return { k: 'flzoff', t: '🛵 Absteigen', fn: () => aktRide(false) };
    const F = AKT.fish; if (F) return F.ph === 'bite' ? { k: 'fbite', t: '❗ Jetzt ziehen!', fn: () => { const tot = FISHES.reduce((s, f) => s + f[2], 0); let r = Math.random() * tot, f = FISHES[0]; for (const x of FISHES) { if ((r -= x[2]) < 0) { f = x; break; } } const neu = !SAVE.fish[f[1]]; SAVE.fish[f[1]] = (SAVE.fish[f[1]] | 0) + 1; earn(f[3] + (neu ? 10 : 0)); saveT = .2; Snd.yay(); puff(AKT.bob.position.x, .5, AKT.bob.position.z, 30, ['#9fdcff', '#ffffff'], 4, 5); showBanner(`${f[0]} ${f[1]} gefangen! +${f[3]} 🪙${neu ? ' · Neu im Fang-Buch: +10 🪙' : ''}`); fishEnd(); } } : { k: 'fwait', t: '🎣 Warte, bis der Schwimmer untertaucht …', fn: () => fishEnd('Zu früh gezogen. Der Fisch ist weg.') };
    const list = SITES[ENV.id] || [];
    for (const S of list) { if (Math.abs(px - S.x) > 45 || Math.abs(pz - S.z) > 45) continue;
      if (S.pond && Math.hypot(px - S.pond.x, pz - S.pond.z) < 6) return { k: 'fish' + S.i, t: '🎣 Angeln', fn: () => { const a = rand(0, TAU); AKT.fish = { S, ph: 'wait', t: rand(2, 5.5) }; AKT.bob.position.set(S.pond.x + Math.cos(a) * 1.6, .18, S.pond.z + Math.sin(a) * 1.6); AKT.bob.visible = true; Snd.tone(900, 400, .2, 'sine', .06); } };
      if (S.ty === 'dorf' && !AKT.del && Math.hypot(px - S.x, pz - (S.z - 2)) < 3) { const o = list.filter(x => x !== S), T = o[(S.i * 3 + SAVE.deln) % o.length], d = Math.hypot(T.x - S.x, T.z - S.z), rew = 20 + Math.round(d / 8), sec = Math.round(d / 6.4 * 1.5 + 25); return { k: 'del' + S.i + T.i, t: `📦 Paket liefern nach ${T.n} · ${Math.round(d)} m · +${rew} 🪙`, fn: () => { AKT.del = { T, rew, t: sec }; AKT.el.classList.add('on'); Snd.pop(); showBanner(`📦 Bring das Paket zum Wegstein von ${T.n}. Du hast ${sec} Sekunden. Das 📦 auf der Minikarte zeigt die Richtung.`); } }; }
      if (S.flz && Math.hypot(px - S.flz.x, pz - S.flz.z) < 2) return { k: 'flz' + S.i, t: '🛵 Flitzer fahren', fn: () => aktRide(true) }; }
    return s0(px, pz); }; }
movers.push((t, dt) => { if (AKT.ride) { if (ENV.R <= 120 || P.state !== 'player' || RIDE.on || ENV.dive || P.swim) aktRide(false); else { AKT.g.position.set(P.x, P.y, P.z); AKT.g.rotation.y = P.head; } }
  const F = AKT.fish; if (F) { if (ENV.id !== F.S.id || Math.hypot(P.x - F.S.pond.x, P.z - F.S.pond.z) > 7.5) fishEnd('Angeln beendet.'); else { F.t -= dt; AKT.bob.position.y = F.ph === 'bite' ? -.02 + Math.sin(t * 30) * .04 : .18 + Math.sin(t * 2) * .03; if (F.t <= 0) { if (F.ph === 'wait') { F.ph = 'bite'; F.t = 1.3; Snd.tone(1200, 600, .15, 'square', .07); puff(AKT.bob.position.x, .3, AKT.bob.position.z, 14, ['#ffffff', '#9fdcff'], 3, 3); } else fishEnd('Zu langsam. Der Fisch ist entwischt.'); } } }
  const D = AKT.del; if (D) { D.t -= dt; const d = Math.hypot(D.T.x - P.x, D.T.z + 6 - P.z); AKT.el.innerHTML = `<span>📦</span><b>${D.T.n} · ${Math.round(d)} m · ${Math.ceil(D.t)} s</b>`; if (ENV.id !== D.T.id || D.t <= 0) delEnd(false); else if (d < 5) delEnd(true); } });
{ const op2 = openPick; openPick = function (kind, html) { op2(kind, html); if (kind === 'sites') pickBox.firstChild.insertAdjacentHTML('beforeend', `<h3>🎣 Fang-Buch</h3><p class="g-sub">${FISHES.filter(f => SAVE.fish[f[1]]).length} von ${FISHES.length} Arten gefangen. Angeln kannst du an den Teichen bei den Tierwiesen.</p><div class="g-cards">` + FISHES.map(f => `<button disabled><i>${SAVE.fish[f[1]] ? f[0] : '❓'}</i><b>${SAVE.fish[f[1]] ? f[1] : '???'}</b><span>${SAVE.fish[f[1]] ? SAVE.fish[f[1]] + '× gefangen' : 'noch nicht gefangen'}</span></button>`).join('') + '</div>'); }; }
Object.assign(MS.game, { AKT, FISHES, siteAct: (x, z) => siteAct(x, z), openPick });

/* ================= ⭐ 50 begehbare Stationen je Welt (werden um dich herum auf- und abgebaut) ================= */
SAVE.stn = SAVE.stn && typeof SAVE.stn === 'object' ? SAVE.stn : {};
const STAT_T = ['Aussichts-Turm', 'Bogen-Brücke', 'Stufen-Pyramide', 'Hüpf-Plattform', 'Pavillon', 'Labyrinth', 'Hochsitz', 'Stufen-Hügel', 'Sprung-Rampe', 'Schwebe-Pfad'], STAT = { list: {}, mats: {}, live: new Set(), t: 0 };
for (const id of Object.keys(SITE_W)) { const A = id === 'hub' ? HUB : AREAS[id], r0 = id === 'hub' ? 126 : BIG.th[id].core + 22, r1 = A.R - 26, off = [...id].reduce((s, c) => s + c.charCodeAt(0), 0) * .37, L = []; if (!Array.isArray(SAVE.stn[id])) SAVE.stn[id] = [];
  for (let i = 0; i < 50; i++) { const r = Math.sqrt(r0 * r0 + (r1 * r1 - r0 * r0) * (i + .5) / 50); let a = i * 2.39996 + off, x, z, n = 0; do { x = A.cx + Math.cos(a) * r; z = A.cz + Math.sin(a) * r; a += .13; } while (n++ < 40 && (SITES[id].some(S => Math.hypot(x - S.x, z - S.z) < 58) || L.some(S => Math.hypot(x - S.x, z - S.z) < 30))); const ty = (i * 7 + id.length) % 10; L.push({ i, id, ty, x, z, n: `${STAT_T[ty]} ${i + 1}`, objs: null }); }
  STAT.list[id] = L; }
function statBuild(S) { const W = SITE_W[S.id], M = STAT.mats[S.id] || (STAT.mats[S.id] = { c: [...W.roof, ...W.wall].map(c => glossy(c, { roughness: .6 })), st: soft('#a9a7b8', { roughness: 1 }), wd: soft('#8a5a30', { roughness: .9 }), goal: new THREE.MeshStandardMaterial({ color: '#ffe14f', emissive: '#ffd23f', emissiveIntensity: 1.6, roughness: .2 }), done: new THREE.MeshStandardMaterial({ color: '#9aa3b5', roughness: .6 }), wat: new THREE.MeshPhysicalMaterial({ color: '#3fa9e8', roughness: .1 }) });
  const n0 = scene.children.length, p0 = platforms.length, c = k => M.c[(k + S.i) % 8], ty = S.ty, lo = ((AREAS[S.id] || {}).g || 1) < .7, lx = lo ? 9.5 : 5.5; OX = S.x; OZ = S.z; let g = [0, 0, 0];
  if (ty === 0) { cy(0, 0, 0, 1.5, 9, M.st); for (let k = 0; k < 24; k++) { const a = k * .5; cy(Math.cos(a) * 3.5, k * .38, Math.sin(a) * 3.5, 1.25, .25, c(k)); } cy(0, 9, 0, 2.3, .3, c(0)); for (let k = 0; k < 6; k++) add(new THREE.BoxGeometry(.5, .6, .5), M.st, OX + Math.cos(k * TAU / 6 + .5) * 2, 9.6, OZ + Math.sin(k * TAU / 6 + .5) * 2, scene, false); g = [0, 9.3, 0]; }
  if (ty === 1) { const w = add(new THREE.CircleGeometry(6, 24), M.wat, OX, .06, OZ, scene, false); w.rotation.x = -Math.PI / 2; for (let k = 0; k < 11; k++) { const h = .06 + 1.4 * Math.sin(Math.PI * (k + .5) / 11); bx(-6.25 + k * 1.25, 0, 0, 1.25, h, 2.6, k % 2 ? c(1) : c(0)); for (const s of [-1, 1]) add(new THREE.CylinderGeometry(.06, .06, .9, 6), M.wd, OX - 6.25 + k * 1.25, h + .45, OZ + s * 1.2, scene, false); } g = [0, 1.46, 0]; }
  if (ty === 2) { for (let k = 0; k < 8; k++) bx(0, k * .38, 0, 12 - k * 1.4, .38, 12 - k * 1.4, k % 2 ? c(2) : c(3)); add(new THREE.ConeGeometry(.5, 1, 4), M.goal, OX, 4.4, OZ, scene, false); g = [0, 3.04, 0]; }
  if (ty === 3) { cy(-3.5, 0, 0, 2.4, .4, c(0), { bounce: lo ? 9 : 15, tr: { dip: 0, dv: 0, col: '#ff5fa8' } }); add(new THREE.CylinderGeometry(2, 2, .41, 22), soft('#2a2d3e'), OX - 3.5, .21, OZ, scene, false); cy(2.5, 0, 0, .7, 5, M.st); cy(2.5, 5, 0, 2.8, .3, c(1)); cy(-3.5, 0, 5, 1.2, .4, c(2), { bounce: 10, tr: { dip: 0, dv: 0, col: '#5fb8ff' } }); g = [2.5, 5.3, 0]; }
  if (ty === 4) { cy(0, 0, 0, 6, .3, M.st); cy(0, .3, 0, 4.8, .3, c(4)); for (let k = 0; k < 6; k++) { const a = k * TAU / 6; cy(Math.cos(a) * 4.2, .6, Math.sin(a) * 4.2, .28, 3, c(5)); } add(new THREE.ConeGeometry(5.4, 2.4, 6), c(0), OX, 4.8, OZ, scene); add(new THREE.SphereGeometry(.35, 10, 8), M.goal, OX, 6.2, OZ, scene, false); bx(0, .6, 0, 1.8, .4, .7, M.wd); g = [0, 1, 0]; }
  if (ty === 5) { const wall = (x, z, w, d, k) => bx(x, 0, z, w, 2.6, d, c(k)), ring = (h, side, k) => { for (const s of [-1, 1]) { if (side === s) { wall(-(h + 1.1) / 2, s * h, h - 1.1, .4, k); wall((h + 1.1) / 2, s * h, h - 1.1, .4, k); } else wall(0, s * h, h * 2 + .4, .4, k); wall(s * h, 0, .4, h * 2 + .4, k); } }; ring(6.6, 1, 0); ring(4.4, -1, 1); ring(2.2, 1, 2); g = [0, 0, 0]; }
  if (ty === 6) { for (let k = 0; k < 10; k++) bx(-10 + k * .8, .38 * (k + 1) - .3, 0, .8, .3, 1.8, M.wd); bx(0, 3.5, 0, 4.8, .3, 4.8, M.wd); for (const sx of [-1, 1]) for (const sz of [-1, 1]) cy(sx * 2.1, 0, sz * 2.1, .2, 3.5, M.wd); for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new THREE.CylinderGeometry(.1, .1, 2.2, 6), M.wd, OX + sx * 2.2, 4.9, OZ + sz * 2.2, scene, false); const rf = add(new THREE.ConeGeometry(4, 1.6, 4), c(0), OX, 6.8, OZ, scene); rf.rotation.y = Math.PI / 4; g = [0, 3.8, 0]; }
  if (ty === 7) { for (let k = 0; k < 7; k++) cy(0, k * .38, 0, 7.5 - k * 1, .38, k % 2 ? c(6) : c(7)); add(new THREE.CylinderGeometry(.05, .05, 2.6, 6), M.st, OX, 3.96, OZ, scene, false); add(new THREE.BoxGeometry(1.1, .7, .04), c(0), OX + .58, 4.9, OZ, scene, false); g = [0, 2.66, 0]; }
  if (ty === 8) { for (let k = 0; k < 12; k++) bx(-12 + k * .8, .38 * (k + 1) - .3, 0, .8, .3, 2, c(k)); bx(-1.4, 4.26, 0, 2.8, .3, 2, c(3)); cy(lx, 0, 0, .6, 2.6, M.st); cy(lx, 2.6, 0, lo ? 4 : 2.6, .3, c(0)); g = [lx, 2.9, 0]; }
  if (ty === 9) { let x = -7, z = 0; for (let k = 0; k < 7; k++) { const last = k === 6, y = .3 + k * .72; cy(x, y - .25, z, last ? 2 : 1.25, .25, c(k)); if (last) g = [x, y, z]; x += 2.5; z += k % 2 ? -1.7 : 1.7; } }
  S.g = [S.x + g[0], g[1], S.z + g[2]]; S.star = add(new THREE.OctahedronGeometry(.45, 0), SAVE.stn[S.id].includes(S.i) ? M.done : M.goal, S.g[0], g[1] + 1.7, S.g[2], scene, false); sign3(`⭐ ${S.n}`, S.x, Math.max(6, g[1] + 4.2), S.z, 6.5);
  S.objs = scene.children.slice(n0); S.pl = platforms.slice(p0); STAT.live.add(S); }
function statFree(S) { for (const o of S.objs) { scene.remove(o); if (o.geometry) o.geometry.dispose(); if (o.isSprite) { o.material.map && o.material.map.dispose(); o.material.dispose(); } } const set = new Set(S.pl); for (let i = platforms.length - 1; i >= 0; i--) if (set.has(platforms[i])) platforms.splice(i, 1); if (P.on && set.has(P.on)) P.on = null; S.objs = S.pl = S.star = null; STAT.live.delete(S); }
movers.push((t, dt) => { const L = STAT.list[ENV.id]; if ((STAT.t -= dt) <= 0) { STAT.t = .5; for (const S of [...STAT.live]) if (S.id !== ENV.id || Math.hypot(P.x - S.x, P.z - S.z) > 150) statFree(S); if (L) for (const S of L) if (!S.objs && Math.hypot(P.x - S.x, P.z - S.z) < 115) { statBuild(S); break; } }
  for (const S of STAT.live) { S.star.rotation.y = t * 2; if (SAVE.stn[S.id].includes(S.i) || P.state !== 'player') continue; if (Math.hypot(P.x - S.g[0], P.z - S.g[2]) < 1.6 && Math.abs(P.y - S.g[1]) < 1.3) { SAVE.stn[S.id].push(S.i); S.star.material = STAT.mats[S.id].done; const n = SAVE.stn[S.id].length, big = n % 10 === 0; earn(big ? 58 : 8); saveT = .2; Snd.yay(); puff(S.g[0], S.g[1] + 1.5, S.g[2], 60, ['#ffe14f', '#ffffff', '#ff8fc8'], 6, 7); showBanner(`⭐ Station geschafft: ${S.n} · ${n} von 50 in dieser Welt · +8 🪙${big ? ' · Bonus +50 🪙' : ''}`); } } });
{ const op3 = openPick; openPick = function (kind, html) { op3(kind, html); if (kind === 'sites' && STAT.list[ENV.id]) { const got = SAVE.stn[ENV.id], L = STAT.list[ENV.id], nx = L.filter(S => !got.includes(S.i)).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]; pickBox.firstChild.insertAdjacentHTML('beforeend', `<h3>⭐ Stationen</h3><p class="g-sub">${got.length} von 50 Stationen in dieser Welt geschafft. Lauf oder klettere zum goldenen Stern. ${nx ? `Die nächste offene ist <b>${nx.n}</b>, ${Math.round(Math.hypot(nx.x - P.x, nx.z - P.z))} m entfernt. Auf der Minikarte sind Stationen kleine Sterne.` : 'Du hast alle geschafft!'}</p>`); } }; }

/* ================= 📦 Figuren-Boxen: Figuren muss man sich verdienen ================= */
if (!SAVE.chars || typeof SAVE.chars !== 'object') { SAVE.chars = { melo: 1 }; SAVE.chars[P.p.id] = 1; }
const CBOX = { klein: ['📦', 'Kleine Box', 80, [75, 22, 3, 0], '#ffe0c2'], gross: ['🎁', 'Große Box', 250, [35, 45, 17, 3], '#d5f5ff'], mega: ['💎', 'Mega-Box', 700, [5, 35, 42, 18], '#e3ccff'] };
const charsHTML = () => { const own = PRODUCTS.filter(p => SAVE.chars[p.id]).length; return `<h3>📦 Figuren-Boxen</h3><p class="g-sub">Du hast ${own} von ${PRODUCTS.length} Figuren. Neue Figuren bekommst du aus Boxen. Die Münzen dafür verdienst du im Spiel. Du hast ${SAVE.coins} 🪙.</p><div class="g-cards">` + Object.entries(CBOX).map(([k, b]) => `<button data-q="cb:open:${k}"${own >= PRODUCTS.length ? ' disabled' : ''}><i>${b[0]}</i><b>${b[1]} · ${b[2]} 🪙</b><span>${RAR.map((r, i) => b[3][i] ? `${r[0]} ${b[3][i]} %` : '').filter(Boolean).join(' · ')}</span></button>`).join('') + `</div><h3>Deine Figuren</h3><div class="g-cards">` + PRODUCTS.map(p => { const r = RAR[rarOf(p.id)]; return SAVE.chars[p.id] ? `<button data-q="cb:use:${p.id}" style="background:${r[1]}">${petPic([p.id, 0])}<b>${p.name}</b><span>${P.p.id === p.id ? '✅ Das bist du' : r[0] + ' · antippen zum Spielen'}</span></button>` : `<button disabled><i>🔒</i><b>???</b><span>${r[0]}</span></button>`; }).join('') + '</div>'; };
{ const op4 = openPick; openPick = function (kind, html) { op4(kind, html); if (kind === 'chars') pickBox.firstChild.insertAdjacentHTML('beforeend', charsHTML()); };
  const q2 = qAct; qAct = function (id) { if (id.slice(0, 3) !== 'cb:') return q2(id); const [, cmd, k] = id.split(':');
    if (cmd === 'use') { const p = PRODUCTS.find(o => o.id === k); if (p && SAVE.chars[k] && P.state === 'player') { setPlayer(p); paintMe(); Snd.pop(); burstAt(P.root, .8, 12); say(P, 'Tadaa!'); closePick(); } return true; }
    const B = CBOX[k]; if (!B || hatchBusy) return true; if (SAVE.coins < B[2]) { toast(`Dir fehlen noch ${B[2] - SAVE.coins} Münzen für: ${B[1]}.`); Snd.tone(200, 120, .2, 'sine', .1); return true; }
    const free = PRODUCTS.filter(p => !SAVE.chars[p.id]); if (!free.length) { toast('Du hast schon alle Figuren!'); return true; } const w = B[3].map((v, i) => free.some(p => rarOf(p.id) === i) ? v : 0), r = w.some(v => v) ? roll(w) : rarOf(free[0].id), p = pick(free.filter(o => rarOf(o.id) === r)), R = RAR[r], big = r >= 2;
    SAVE.coins -= B[2]; SAVE.chars[p.id] = 1; collect(p.id, true); saveT = .1; paintGame(); closePick(); hatchBusy = true;
    hatchEl.innerHTML = `<div class="g-hrays" style="--c:${R[1]}"></div><div class="g-hegg" style="--c:${B[4]}">${B[0]}</div><div class="g-hcard" style="--c:${R[1]}">${petPic([p.id, 0])}<em style="background:${R[1]}">${R[0]}</em><b>${p.name}</b><span>🆕 Neue Figur! Du spielst jetzt als ${p.name}.</span><button>Juhu!</button></div>`;
    hatchEl.dataset.back = 'chars';
    hatchEl.hidden = false; hatchEl.className = 'g-hatch s1'; for (let i = 0; i < 7; i++) setTimeout(() => Snd.tone(300 + i * 70, 260 + i * 70, .07, 'square', .06), i * 230);
    setTimeout(() => { hatchEl.className = 'g-hatch s2'; Snd.tone(900, 200, .25, 'sawtooth', .08); shake = .5; }, 1750);
    setTimeout(() => { hatchEl.className = 'g-hatch s3' + (big ? ' big' : ''); Snd.yay(); hatchBusy = false; if (P.state === 'player') { setPlayer(p); paintMe(); } }, 2200); return true; };
  q('gSwap').onclick = () => { if (P.state !== 'player') return; wake(); const own = PRODUCTS.filter(p => SAVE.chars[p.id]); if (own.length < 2) { openPick('chars'); return; } setPlayer(own[(own.indexOf(P.p) + 1) % own.length]); paintMe(); Snd.pop(); burstAt(P.root, .8, 12); say(P, 'Tadaa!'); };
  const b = document.createElement('button'); b.id = 'gBox'; b.textContent = '📦 Boxen'; b.onclick = e => { e.stopPropagation(); wake(); openPick('chars'); }; q('gSwap').after(b); APPS.push(['📦', 'Figuren', 'o:chars', '#ffe0c2']);
  if (!SAVE.chars[P.p.id]) setPlayer(PRODUCTS.find(p => SAVE.chars[p.id]) || PRODUCTS[0]); }

/* ================= 🚀 Flüssig bleiben: Grafik passt sich automatisch an ================= */
const PERF = { lvl: 0, n: 0, t0: performance.now(), wait: 4 };
movers.push((t, dt) => { PERF.n++; const now = performance.now(), el = (now - PERF.t0) / 1000; if (el < 2) return; const fps = PERF.n / el; PERF.n = 0; PERF.t0 = now; PERF.fps = fps; if (document.hidden || !vis || fps < 6 || el > 4) return; if (fps > 40) { PERF.wait = 2; return; } if (--PERF.wait > 0 || PERF.lvl >= 4) return; PERF.wait = 2; PERF.lvl++;
  if (PERF.lvl === 1) { renderer.setPixelRatio(Math.min(renderer.getPixelRatio(), 1.25)); sunLight.shadow.mapSize.set(2048, 2048); if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; } toast('Die Grafik wurde etwas vereinfacht, damit das Spiel flüssiger läuft.'); }
  if (PERF.lvl === 2) { fxOn = false; const b = hud.querySelector('[aria-label="Bild-Effekte an oder aus"]'); if (b) b.classList.add('off'); BIG.RNG = 2; BIG.key = ''; }
  if (PERF.lvl === 3) { renderer.setPixelRatio(1); for (const T of Object.values(BIG.th)) if (T.im) T.im.forEach(a => a.forEach(m => m.castShadow = false)); sunLight.shadow.mapSize.set(1024, 1024); if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; } }
  if (PERF.lvl === 4) renderer.setPixelRatio(.75);
  cw = 0; });
Object.assign(MS.game, { STAT, PERF, CBOX, openPick, qAct: id => qAct(id) });

/* ================= 🆘 Sicherung: nie einfrieren, nie stecken bleiben ================= */
const OOPS = {}; function oops(e, tag) { const k = tag + ':' + (e && e.message); if (OOPS[k]) return; OOPS[k] = 1; console.error('[MelonSquish] Fehler in ' + tag, e); }
function freeMe(quiet) { if (RIDE.on) { RIDE.on = false; RIDE.act = null; ENV.ride = null; } if (slide.busy === P) slide.busy = null;
  if (P.seat) { try { scene.add(P.root); } catch (e) {} P.seat.rider = null; P.seat = null; } if (rk.on) { try { endRocket(true); } catch (e) { rk.on = false; } }
  Object.assign(P, { state: 'player', air: false, grounded: false, vx: 0, vy: 0, vz: 0, jumps: 0, on: null, flip: false }); P.root.visible = true; P.root.rotation.set(0, 0, 0); P.root.scale.setScalar(1); EM.k = null;
  const a = AREAS[ENV.id]; if (a) { P.x = a.cx + a.s[0]; P.z = a.cz + a.s[1]; P.y = a.dive ? 1.5 : 1; } else { P.x = 0; P.z = 10; P.y = 2; }
  tgt.set(P.x, 1.5, P.z); puff(P.x, 1, P.z, 40, COLORS, 5, 6); if (!quiet) { closePick(); showBanner('🆘 Befreit! Weiter geht es'); Snd.pop(); } return true; }
const STUCK = { t: 0, s: 0, x: 0, z: 0, y: 0 };
movers.push((t, dt) => { if (!active) return;
  if (!isFinite(P.x) || !isFinite(P.y) || !isFinite(P.z) || P.y < -60) { P.x = P.z = 0; P.y = 1; return freeMe(); }
  if (RIDE.on) { STUCK.s = STUCK.t = 0; return; }
  if (P.state === 'free' && !P.air) { idle(P); return; }
  if (P.state !== 'player' && P.state !== 'swing') { if ((STUCK.s += dt) > 9) { STUCK.s = 0; freeMe(); } return; } STUCK.s = 0; if (P.state !== 'player') return;
  const want = keys.w || keys.a || keys.s || keys.d || keys.arrowup || keys.arrowdown || keys.arrowleft || keys.arrowright || (joy && (Math.abs(joy.x) + Math.abs(joy.y) > .3));
  const moved = Math.hypot(P.x - STUCK.x, P.z - STUCK.z) + Math.abs(P.y - STUCK.y); STUCK.x = P.x; STUCK.z = P.z; STUCK.y = P.y;
  if (!want || moved > dt * .4) { STUCK.t = 0; return; }
  const inside = blocked(P.x, P.z, P.y + .3) || actors.some(a => a.root.visible && Math.hypot(a.x - P.x, a.z - P.z) < .8 && Math.abs((a.y || 0) - P.y) < 1.2);
  if (!inside) { STUCK.t = 0; return; }
  if ((STUCK.t += dt) > 1.3) { STUCK.t = 0; let best = null; for (let r = 1.2; r < 5 && !best; r += 1.2) for (let i = 0; i < 10; i++) { const an = i * TAU / 10, x = P.x + Math.cos(an) * r, z = P.z + Math.sin(an) * r; if (!blocked(x, z, P.y + .3)) { best = [x, z]; break; } }
    if (best) { P.x = best[0]; P.z = best[1]; P.y += .6; P.vy = 4; puff(P.x, P.y + .5, P.z, 14, ['#ffffff'], 3, 3); } else freeMe(); } });
Object.assign(MS.game, { freeMe });

/* ================= Sicht aus den eigenen Augen (nur im Laden) ================= */
AREAS.laden.fp = true;
const cross = ui('g-cross', ''), fpDir = new THREE.Vector3(), fpEye = new THREE.Vector3();
let fpWas = false;
function fpCam(dt) {
  fpEye.set(P.x, P.y + 1.45 + (P.grounded && Math.hypot(P.vx, P.vz) > 1 ? Math.sin(P.gt) * .035 : 0), P.z);
  fpDir.set(-Math.sin(cam.az) * Math.cos(cam.el), -Math.sin(cam.el), -Math.cos(cam.az) * Math.cos(cam.el));
  camera.position.copy(fpEye); tgt.copy(fpEye).add(fpDir); camera.lookAt(tgt); tgt.copy(fpEye);
  sunLight.target.position.copy(fpEye); sunLight.position.copy(fpEye).add(SUN_OFF);
  if (P.bt > 0) { P.bt = 0; P.bub.classList.remove('show'); }
}
function fpSync() {
  const on = !!ENV.fp; if (on === fpWas) { if (document.pointerLockElement === canvas && (!on || MS.panelOpen || MS.isOpen() || !pickBox.hidden)) document.exitPointerLock(); return; }
  fpWas = on; P.root.visible = !on; world.classList.toggle('fp', on); cam.el = on ? .04 : .36; cam.az = on ? 0 : Math.atan2(shop.dx - shop.x, shop.dz - shop.z);
  if (on) setTimeout(() => showBanner('👀 Zieh mit der Maus zum Umsehen · Klick: Maus fangen · Esc: Maus frei'), 3300); else if (document.pointerLockElement === canvas) document.exitPointerLock();
}
canvas.addEventListener('click', () => {
  if (!ENV.fp) return;
  if (document.pointerLockElement !== canvas) { if (canvas.requestPointerLock && matchMedia('(pointer:fine)').matches) { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } }
  else if (store.focus && action && action.fn) doAction();
});
document.addEventListener('mousemove', e => { if (document.pointerLockElement !== canvas || !ENV.fp) return; cam.az -= e.movementX * .0026; cam.el = clamp(cam.el + e.movementY * .0026, -.95, 1.1); });
function lookPick() {
  let best = null, bd = .935;
  for (const s of stands) { const dx = s.x - fpEye.x, dy = s.y + .3 - fpEye.y, dz = s.z - fpEye.z, d = Math.hypot(dx, dy, dz); if (d > 4.6) continue; const dot = (dx * fpDir.x + dy * fpDir.y + dz * fpDir.z) / d; if (dot > bd) { bd = dot; best = s; } }
  return best;
}

/* ================= Bild-Effekte: Leuchten überall, weiche Ecken-Schatten in Räumen ================= */
let composer = null, ssaoPass = null, fxOn = true;
try { fxOn = localStorage.getItem('ms_fx') !== '0'; } catch {}
try {
  const B = 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/postprocessing/';
  const [EC, RP, UB, SS, OP] = await Promise.all(['EffectComposer', 'RenderPass', 'UnrealBloomPass', 'SSAOPass', 'OutputPass'].map(n => import(B + n + '.js')));
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EC.EffectComposer(renderer, rt); composer.addPass(new RP.RenderPass(scene, camera));
  ssaoPass = new SS.SSAOPass(scene, camera, 4, 4); ssaoPass.kernelRadius = .7; ssaoPass.minDistance = .0015; ssaoPass.maxDistance = .06; ssaoPass.enabled = false; composer.addPass(ssaoPass);
  composer.addPass(new UB.UnrealBloomPass(new THREE.Vector2(4, 4), .3, .6, .93)); composer.addPass(new OP.OutputPass());
} catch (e) { console.info('Bild-Effekte nicht verfügbar, das Spiel läuft ohne.', e); composer = null; }
{ const b = document.createElement('button'); b.className = 'round-btn' + (fxOn ? '' : ' off'); b.textContent = '✨'; b.setAttribute('aria-label', 'Bild-Effekte an oder aus'); b.hidden = !composer; hud.prepend(b);
  b.addEventListener('click', e => { e.stopPropagation(); fxOn = !fxOn; b.classList.toggle('off', !fxOn); try { localStorage.setItem('ms_fx', fxOn ? '1' : '0'); } catch {} toast(fxOn ? 'Bild-Effekte an ✨' : 'Bild-Effekte aus (läuft schneller)'); Snd.pop(); }); }
function draw(dt) { if (composer && fxOn) { ssaoPass.enabled = !!ENV.indoor; composer.render(dt); } else renderer.render(scene, camera); }

let vis = true; new IntersectionObserver(es => { vis = es[0].isIntersecting; }).observe(world);
function resize() { const w = world.clientWidth, h = world.clientHeight; if (w === cw && h === chh || !w || !h) return; cw = w; chh = h; renderer.setSize(w, h, false); if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); } camera.aspect = w / h; camera.updateProjectionMatrix(); }
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (document.hidden) return;
  if (MS.isOpen()) return stageFrame(dt);
  if (!vis) return;
  resize(); time += dt;
  if (P.state === 'swing' && jumpQ) { P.t = Math.min(P.t, 0); jumpQ = false; }
  if (P.state !== 'player') jumpQ = false;
  for (const m of movers) { try { m(time, dt); } catch (e) { oops(e, 'mover'); } }
  for (const a of everyone) { try { updateActor(a, dt); } catch (e) { oops(e, 'actor'); if (a === P) freeMe(true); } }
  try { playerWorld(dt); } catch (e) { oops(e, 'playerWorld'); }
  try { updateSwings(dt); updateBall(dt); separate(dt); } catch (e) { oops(e, 'swings'); }
  try {
  for (const c of castles) { c.jv += (-c.j * 260 - c.jv * 12) * dt; c.j += c.jv * dt; c.g.scale.y = 1 + clamp(c.j, -.12, .12); }
  tramp.dv += (-tramp.dip * 300 - tramp.dv * 11) * dt; tramp.dip += tramp.dv * dt; tramp.mat.position.y = tramp.y - clamp(tramp.dip, -.15, .4);
  for (const p of platforms) if (p.mesh && p.mesh.scale.y < .95) p.mesh.scale.y += (.95 - p.mesh.scale.y) * Math.min(1, dt * 9);
  for (const c of cookies) { if (c.y > .05) { c.vy -= G * dt; c.y = Math.max(.05, c.y + c.vy * dt); c.m.position.y = c.y; c.m.rotation.x = c.y * 2; } else c.m.rotation.x = 0; }
  if ((balloonT -= dt) <= 0) { balloonT = rand(2, 4); if (balloons.length < 9 && ENV.id === 'hub') spawnBalloon(); }
  for (let i = balloons.length; i--;) { const b = balloons[i]; b.g.position.y += b.v * dt; b.g.position.x += Math.sin(time + b.ph) * dt * .5; b.g.rotation.z = Math.sin(time * 1.3 + b.ph) * .12; if (b.g.position.y > 26) { scene.remove(b.g); balloons.splice(i, 1); } }
  for (const c of clouds) { c.g.position.x += c.v * dt; if (c.g.position.x > 95) c.g.position.x = -95; }
  water.bump.offset.x = time * .02; water.bump.offset.y = time * .013;
  sun.rays.material.rotation += dt * .08; sun.pop = Math.max(0, sun.pop - dt * 1.6);
  sun.disc.scale.setScalar(27 * (1 + Math.sin(time * 1.6) * .03 + Math.sin(sun.pop * 9) * .12 * sun.pop)); sun.disc.material.rotation = Math.sin(sun.pop * 12) * .25 * sun.pop;
  } catch (e) { oops(e, 'deko'); }
  try { extras(dt); } catch (e) { oops(e, 'extras'); } try { extras2(dt); } catch (e) { oops(e, 'extras2'); } try { extras3(dt); } catch (e) { oops(e, 'extras3'); }
  try { placeCamera(dt); postCam(dt); } catch (e) { oops(e, 'kamera'); }
  try {
  P.root.getWorldPosition(V); const px = V.x, pz = V.z;
  for (const a of everyone) if (a.bt > 0) {
    const on = toScreen(a.root, 1.9, P2) && (a === P || Math.hypot(a.x - px, a.z - pz) < 24);
    a.bub.style.transform = `translate(${P2.x.toFixed(0)}px,${P2.y.toFixed(0)}px) translate(-50%,-100%)`; a.bub.style.visibility = on ? '' : 'hidden';
  }
  ZONES.forEach((z, i) => {
    const d = Math.hypot(z.x - px, z.z - pz), el = zoneLbl[i]; V.set(z.x, 6.5, z.z).project(camera);
    const on = d > z.r * .7 && d < 60 && V.z < 1 && Math.abs(V.x) < 1 && Math.abs(V.y) < 1;
    el.classList.toggle('show', on); if (on) el.style.transform = `translate(${((V.x * .5 + .5) * cw).toFixed(0)}px,${((-V.y * .5 + .5) * chh).toFixed(0)}px) translate(-50%,-100%)`;
  });
  if (hover && !down) { toScreen(hover.root, 1.9, P2); tag.textContent = hover.p.name + ' – antippen zum Ansehen'; tag.style.transform = `translate(${P2.x.toFixed(0)}px,${P2.y.toFixed(0)}px) translate(-50%,-100%)`; tag.classList.add('show'); } else tag.classList.remove('show');
  } catch (e) { oops(e, 'schilder'); }
  try { draw(dt); } catch (e) { oops(e, 'draw'); try { renderer.render(scene, camera); } catch (e2) {} }
}
resize(); placeCamera(1); requestAnimationFrame(frame);
})();
