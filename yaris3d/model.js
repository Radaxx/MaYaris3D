// Modèle 3D procédural. Repère en mètres : x vers l'avant, y vers le haut, z vers la droite de la voiture.
// Origine au sol, à 1,285 m derrière l'essieu avant.
const RX = -1.225; // essieu arrière
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
function curve(pts) { // interpolation cubique monotone, x croissant
  const n = pts.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]);
  return x => {
    if (x <= pts[0][0]) return pts[0][1]; if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0; while (x > pts[i + 1][0]) i++;
    const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, a = t * t, b = a * t;
    return (2 * b - 3 * a + 1) * pts[i][1] + (b - 2 * a + t) * h * m[i] + (3 * a - 2 * b) * pts[i + 1][1] + (b - a) * h * m[i + 1];
  };
}

/* ---------- matériaux ---------- */
const col = c => new THREE.Color(c).convertSRGBToLinear(); // three r128 attend des couleurs linéaires
const mat = (c, metal = 0, rough = .6, o = {}) => new THREE.MeshStandardMaterial({ color: col(c), metalness: metal, roughness: rough, ...o });
// grain de fonderie ou de plastique, calculé en 3D dans le shader (aucune texture à déplier)
const grain = (c, metal, rough, amp, o) => { const m = mat(c, metal, rough, o); m.userData.grain = amp; return m; };
function grainShader(s) {
  s.uniforms.gA = { value: this.userData.grain };
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vOP; uniform float gA;
float gh(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float gn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(gh(i), gh(i + vec3(1,0,0)), f.x), mix(gh(i + vec3(0,1,0)), gh(i + vec3(1,1,0)), f.x), f.y), mix(mix(gh(i + vec3(0,0,1)), gh(i + vec3(1,0,1)), f.x), mix(gh(i + vec3(0,1,1)), gh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
    .replace('#include <color_fragment>', '#include <color_fragment>\nfloat gl0 = gn(vOP * 38.); diffuseColor.rgb *= 1. + gA * .22 * (gl0 - .5);')
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + gA * .22 * (gl0 - .5), .05, 1.);')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
vec3 gp = vOP * 1100.; float gf = gA * .55 * clamp(1.3 - length(fwidth(gp)), 0., 1.);
if (gf > .01) { float g0 = gn(gp); normal = normalize(normal + gf * (vec3(gn(gp + vec3(.6,0,0)), gn(gp + vec3(0,.6,0)), gn(gp + vec3(0,0,.6))) - g0)); }`);
}
function canvasTex(w, h, f, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t; }
const M = {
  alu: grain('#bcc2c7', .85, .4, .5), cast: grain('#8d959c', .75, .52, 1), iron: grain('#5c6269', .7, .6, 1), steel: mat('#d5dade', .98, .22), dark: grain('#33383e', .35, .5, .35), pulley: mat('#24282c', .75, .38),
  plastic: grain('#23262a', 0, .62, .45), gloss: mat('#15181b', .05, .22), rubber: grain('#141618', 0, .78, .3), copper: mat('#b8693a', .9, .3), rust: grain('#8a7666', .8, .5, .8), shield: grain('#a9a7a2', .9, .42, .6),
  conn: grain('#454b52', 0, .5, .2), orange: mat('#e07a1f', 0, .45), red: mat('#c9382a', 0, .42), blue: mat('#3b6fb5', 0, .45), white: mat('#eceff1', 0, .42),
  brass: mat('#c9a14a', .9, .3), tank: grain('#3d4247', 0, .6, .5), cooler: mat('#9aa3ab', .6, .6), lens: mat('#dfe8ef', .1, .04, { transparent: true, opacity: .28 }), redlens: new THREE.MeshPhysicalMaterial({ color: col('#b3121b'), roughness: .12, clearcoat: 1 }), green: mat('#3e8a58', 0, .5), cover: mat('#c6cbd0', .55, .32), led: mat('#ffffff', 0, .2),
  rose: mat('#d8567c', 0, .3), jaune: mat('#e3b21c', 0, .45), papier: mat('#e6dcc0', 0, .92), blanc: mat('#e9ecee', 0, .55), mine: grain('#5b544c', .15, .92, .9), ambre: mat('#c8902a', 0, .15, { transparent: true, opacity: .85 }),
};

/* ---------- formes de base ---------- */
const mesh = (g, m) => new THREE.Mesh(g, m);
// normales lissées seulement sous un angle donné : arrondis doux, arêtes franches
function smooth(geo, deg = 38) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = p.count, F = [], at = new Map(), key = i => Math.round(p.getX(i) * 2e4) + ',' + Math.round(p.getY(i) * 2e4) + ',' + Math.round(p.getZ(i) * 2e4), lim = Math.cos(deg * Math.PI / 180), K = [];
  for (let i = 0; i < n; i += 3) { const a = V(p.getX(i), p.getY(i), p.getZ(i)), f = V(p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)).sub(a).cross(V(p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)).sub(a)), l = f.length(); F.push([f, l ? f.clone().divideScalar(l) : f]); for (let k = 0; k < 3; k++) { const q = key(i + k); K.push(q); at.has(q) ? at.get(q).push(i / 3) : at.set(q, [i / 3]); } }
  const out = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const u = F[Math.floor(i / 3)][1], s = V(0, 0, 0); for (const j of at.get(K[i])) if (F[j][1].dot(u) > lim) s.add(F[j][0]); s.normalize(); out.set([s.x, s.y, s.z], i * 3); }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return g;
}
function outward(g) { // retourne les faces si le volume est négatif
  const p = g.attributes.position, ix = g.index.array; let v = 0; const a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0), o = V(p.getX(0), p.getY(0), p.getZ(0));
  for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]).sub(o); b.fromBufferAttribute(p, ix[i + 1]).sub(o); c.fromBufferAttribute(p, ix[i + 2]).sub(o); v += a.dot(b.cross(c)); }
  if (v < 0) for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } return g;
}
function box(w, h, d, x, y, z, m, r = .008) { // boîte à arêtes réellement arrondies
  r = Math.min(r, w / 2.1, h / 2.1, d / 2.1); const k = r > .006 ? 7 : r > .0025 ? 5 : 3, g = new THREE.BoxGeometry(1, 1, 1, k, k, k), p = g.attributes.position, N = g.attributes.normal, half = .5 / k, q = V(0, 0, 0), n = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); n.set(q.x - Math.sign(q.x) * half, q.y - Math.sign(q.y) * half, q.z - Math.sign(q.z) * half); const l = Math.max(Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)); n.divideScalar(l); ['x', 'y', 'z'].forEach(c => n[c] = Math.tan(n[c] * Math.PI / 4)); n.normalize(); p.setXYZ(i, Math.sign(q.x) * (w / 2 - r) + n.x * r, Math.sign(q.y) * (h / 2 - r) + n.y * r, Math.sign(q.z) * (d / 2 - r) + n.z * r); N.setXYZ(i, n.x, n.y, n.z); }
  const o = mesh(g, m); o.position.set(x, y, z); return o;
}
// solide tendu entre des sections superelliptiques [position, c1, c2, r1, r2, exposant]
// axe x : c1 = z, c2 = y ; axe y : c1 = x, c2 = z ; axe z : c1 = x, c2 = y
function loft(ax, secs, m, { seg = 40, cap = true, deg = 38 } = {}) {
  const p = [], uv = [], ix = [], put = (a, b, c) => ax === 'x' ? p.push(a, c, b) : ax === 'y' ? p.push(b, a, c) : p.push(b, c, a);
  secs.forEach(([a, c1, c2, r1, r2, n = 2], i) => { for (let j = 0; j <= seg; j++) { const t = (j % seg) / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = 2 / n; put(a, c1 + r1 * Math.sign(c) * Math.abs(c) ** e, c2 + r2 * Math.sign(s) * Math.abs(s) ** e); uv.push(j / seg, i / (secs.length - 1)); } });
  for (let i = 0; i < secs.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  if (cap) [0, secs.length - 1].forEach((i, k) => { const c = p.length / 3; put(secs[i][0], secs[i][1], secs[i][2]); uv.push(.5, .5); for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j; k ? ix.push(a, c, a + 1) : ix.push(a, a + 1, c); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return mesh(smooth(outward(g), deg), m);
}
// pièce tournée : profil [rayon, hauteur]
function lathe(prof, ax, x, y, z, m, seg = 40, deg = 32) {
  const g = outward(new THREE.LatheGeometry(prof.map(q => new THREE.Vector2(Math.max(q[0], 1e-5), q[1])), seg)); if (ax === 'x') g.rotateZ(-Math.PI / 2); if (ax === 'z') g.rotateX(Math.PI / 2);
  const o = mesh(smooth(g, deg), m); o.position.set(x, y, z); return o;
}
function rounded(pts, r) { const s = new THREE.Shape(), n = pts.length, P = pts.map(q => new THREE.Vector2(...q)); P.forEach((c, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], d1 = a.clone().sub(c), d2 = b.clone().sub(c), k = Math.min(r, d1.length() * .48, d2.length() * .48), p1 = c.clone().addScaledVector(d1.normalize(), k), p2 = c.clone().addScaledVector(d2.normalize(), k); i ? s.lineTo(p1.x, p1.y) : s.moveTo(p1.x, p1.y); s.quadraticCurveTo(c.x, c.y, p2.x, p2.y); }); s.closePath(); return s; }
// plaque découpée : contour dans le plan (x,y) si axe z, (x,z) si axe y, (z,y) si axe x ; part de `pos` et s'épaissit de `t`
function plate2(pts, t, ax, pos, m, r = .01, bev = .003, holes = []) {
  const s = Array.isArray(pts) ? rounded(pts, r) : pts, b = Math.min(bev, t / 2.2); holes.forEach(([x, y, q]) => { const h = new THREE.Path(); h.absarc(x, y, q, 0, Math.PI * 2, true); s.holes.push(h); });
  const g = new THREE.ExtrudeGeometry(s, { depth: t - 2 * b, bevelEnabled: true, bevelSize: b, bevelOffset: -b, bevelThickness: b, bevelSegments: 3, curveSegments: 10 }); g.translate(0, 0, b);
  if (ax === 'y') { g.rotateX(Math.PI / 2); g.translate(0, t, 0); } if (ax === 'x') { g.rotateY(Math.PI / 2); g.scale(1, 1, -1); const p = g.attributes.position, a = p.array; for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const q = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = q; } }
  const o = mesh(smooth(g, 40), m); o.position[ax] = pos; return o;
}
// durite à rayon variable (soufflets, embouts)
function hose(pts, rad, m, seg = 60, rs = 16) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => V(...p)), false, 'centripetal'), g = new THREE.TubeGeometry(c, seg, 1, rs, false), p = g.attributes.position, q = V(0, 0, 0);
  for (let i = 0; i <= seg; i++) { const o = c.getPointAt(i / seg), r = typeof rad === 'function' ? rad(i / seg) : rad; for (let j = 0; j <= rs; j++) { const k = i * (rs + 1) + j; q.fromBufferAttribute(p, k).sub(o).multiplyScalar(r).add(o); p.setXYZ(k, q.x, q.y, q.z); } } return mesh(smooth(g, 60), m);
}
const clampAt = (pts, t, r, m) => { const c = new THREE.CatmullRomCurve3(pts.map(p => V(...p)), false, 'centripetal'), o = lathe([[r, -.005], [r + .0025, -.005], [r + .0025, .005], [r, .005]], 'z', 0, 0, 0, m, 28); o.position.copy(c.getPointAt(t)); o.quaternion.setFromUnitVectors(V(0, 0, 1), c.getTangentAt(t)); return group(o, (() => { const b = box(.01, .008, .012, 0, 0, 0, m, .001); b.position.copy(o.position).add(V(0, r + .005, 0)); return b; })()); };
const bolt = (ax, x, y, z, r = .005, d = 1) => { const P = [x, y, z], i = 'xyz'.indexOf(ax), q = k => { const a = [...P]; a[i] += d * k; return a; }; return [cyl(r * 1.45, r * .4, ax, ...q(r * .2), M.steel, r * 1.45, 18), cyl(r, r * 1.1, ax, ...q(r * .9), M.steel, r, 6)]; };
function cyl(r, h, ax, x, y, z, m, r2 = r, seg = 28, open = false) {
  const g = new THREE.CylinderGeometry(r2, r, h, seg, 1, open);
  if (ax === 'x') g.rotateZ(-Math.PI / 2); if (ax === 'z') g.rotateX(Math.PI / 2);
  const o = mesh(g, m); o.position.set(x, y, z); return o;
}
const ball = (r, x, y, z, m) => { const o = mesh(new THREE.SphereGeometry(r, 18, 12), m); o.position.set(x, y, z); return o; };
const tube = (pts, r, m, seg = 48, closed = false) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p)), closed, 'centripetal'), seg, r, 10, closed), m);
function ring(r, t, ax, x, y, z, m) { const g = new THREE.TorusGeometry(r, t, 10, 36); if (ax === 'x') g.rotateY(Math.PI / 2); if (ax === 'y') g.rotateX(Math.PI / 2); const o = mesh(g, m); o.position.set(x, y, z); return o; }
const group = (...a) => { const g = new THREE.Group(); a.flat(9).forEach(o => g.add(o)); return g; };
const drop = (dy, ...a) => { const g = group(...a); g.position.y = dy; return group(g); };
const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i));
// petit capteur : corps, connecteur, tige orientée
function sensor(x, y, z, dir = [0, -1, 0], m = M.conn, s = 1) {
  const g = group(cyl(.011 * s, .03 * s, 'y', 0, .015 * s, 0, m), cyl(.006 * s, .03 * s, 'y', 0, -.013 * s, 0, M.brass), box(.02 * s, .018 * s, .03 * s, 0, .036 * s, .008 * s, m, .003), cyl(.014 * s, .006 * s, 'y', 0, 0, 0, M.steel, .014 * s, 6));
  g.quaternion.setFromUnitVectors(V(0, -1, 0), V(...dir).normalize()); g.position.set(x, y, z); return group(g);
}
// courroie : enveloppe convexe de poulies [x, y, r]
function belt(p, z, w, m) {
  const hull = e => {
    const q = p.flatMap(([x, y, r]) => rep(48, i => [x + (r + e) * Math.cos(i * Math.PI / 24), y + (r + e) * Math.sin(i * Math.PI / 24)])).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = l => { const h = []; for (const c of l) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], c) <= 0) h.pop(); h.push(c); } h.pop(); return h; };
    return [...half(q), ...half([...q].reverse())].map(a => new THREE.Vector2(...a));
  };
  const s = new THREE.Shape(hull(.004)); s.holes.push(new THREE.Path(hull(0)));
  const o = mesh(new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }), m); o.position.z = z - w / 2; return o;
}

/* ---------- repères du moteur ---------- */
const E = { x: 1.45, y: .40, r: .0429, l: .14, deck: .615, z: [.355, .272, .189, .106], camY: .69, camIn: 1.495, camEx: 1.405 };
const spin = []; // [objet, rapport de vitesse]
const live = { pistons: [], rods: [], valves: [] };

const BUILD = {
  joint: () => {
    const s = new THREE.Shape(); s.moveTo(-.09, -.178); s.lineTo(.09, -.178); s.lineTo(.09, .178); s.lineTo(-.09, .178);
    E.z.forEach(z => { const h = new THREE.Path(); h.absarc(0, z - .23, .038, 0, 7, true); s.holes.push(h); });
    const o = mesh(new THREE.ExtrudeGeometry(s, { depth: .004, bevelEnabled: false }), M.copper); o.rotation.x = Math.PI / 2; o.position.set(E.x, E.deck + .003, .23); return group(o);
  },
  pistons: () => group(E.z.map((z, i) => {
    const p = group(cyl(.0355, .042, 'y', 0, .008, 0, M.alu), [.016, .022].map(y => ring(.0355, .0012, 'y', 0, y, 0, M.dark)), cyl(.009, .06, 'z', 0, 0, 0, M.steel)); p.position.set(E.x, 0, z);
    const r = group(box(.018, E.l - .03, .012, 0, E.l / 2, 0, M.steel, .003), ring(.024, .007, 'z', 0, 0, 0, M.steel), ring(.012, .005, 'z', 0, E.l, 0, M.steel)); r.position.set(E.x, E.y, z);
    live.pistons.push(p); live.rods.push(r); return [p, r];
  })),
  vilebrequin: () => {
    const g = group(cyl(.022, .43, 'z', 0, 0, .245, M.steel), E.z.map((z, i) => { const s = i === 0 || i === 3 ? 1 : -1; return [cyl(.02, .022, 'z', 0, s * E.r, z, M.steel), [-1, 1].map(d => [box(.05, .11, .011, 0, 0, z + d * .018, M.cast, .003), cyl(.045, .011, 'z', 0, -s * .035, z + d * .018, M.cast)])]; }), cyl(.026, .014, 'z', 0, 0, .425, M.dark, .026, 18));
    g.position.set(E.x, E.y, 0); spin.push([g, 1]); return group(g);
  },
  chaine: () => { const s = group(cyl(.036, .008, 'z', 0, 0, 0, M.dark, .036, 24)); s.position.set(E.camEx, E.camY, .425); spin.push([s, .5]); return group(belt([[E.x, E.y, .026], [E.camIn, E.camY, .037], [E.camEx, E.camY, .037]], .425, .01, M.steel), s, tube([[1.515, .64, .425], [1.505, .55, .425], [1.482, .45, .425]], .006, M.orange), tube([[1.385, .64, .425], [1.395, .55, .425], [1.418, .45, .425]], .006, M.orange)); },


  pompebp: () => group(cyl(.055, .02, 'y', -.66, .408, -.2, M.dark), cyl(.05, .13, 'y', -.66, .325, -.2, M.white), cyl(.02, .16, 'y', -.645, .33, -.2, M.steel), box(.03, .025, .04, -.63, .43, -.2, M.conn)),
  jauge: () => group(box(.02, .08, .03, -.72, .33, -.255, M.white), tube([[-.72, .33, -.27], [-.8, .3, -.3], [-.85, .285, -.3]], .003, M.steel), cyl(.014, .05, 'z', -.86, .283, -.3, M.dark)),


  pulseur: () => { const f = group(cyl(.062, .06, 'y', 0, 0, 0, M.white, .062, 28, true), rep(18, i => { const b = box(.004, .058, .014, .055 * Math.cos(i * .349), 0, .055 * Math.sin(i * .349), M.white, .001); b.rotation.y = -i * .349; return b; })); f.position.set(.87, .72, .42); return group(f, cyl(.085, .03, 'y', .87, .675, .42, M.plastic), cyl(.04, .05, 'y', .87, .65, .42, M.steel), box(.2, .16, .2, .87, .8, .42, M.plastic, .03)); },

  cableneg: () => group(box(.035, .02, .035, 1.23, .825, -.32, M.steel), box(.05, .022, .03, 1.21, .826, -.285, M.conn), tube([[1.2, .826, -.27], [1.14, .76, -.23], [1.16, .6, -.2], [1.25, .52, -.16]], .008, M.rubber)),
  fusibleprincipal: () => group(box(.07, .045, .05, 1.42, .795, -.255, M.blue), box(.03, .014, .04, 1.42, .822, -.255, M.white, .003), tube([[1.4, .82, -.31], [1.42, .84, -.28], [1.42, .82, -.26]], .006, M.red)),
  contactdem: () => group(box(.05, .025, .025, .78, .62, -.52, M.orange, .004), cyl(.005, .03, 'x', .745, .62, -.52, M.steel)),
  contacteurcle: () => { const g = group(cyl(.024, .05, 'x', .5, .86, -.24, M.plastic), ring(.024, .003, 'x', .475, .86, -.24, M.steel)); return g; },

  fusiblesint: () => group(box(.05, .13, .1, .78, .5, -.7, M.plastic), rep(10, i => box(.012, .02, .012, .752, .46 + (i % 5) * .02, -.725 + Math.floor(i / 5) * .04, [M.red, M.blue, M.orange, M.white, M.green][i % 5], .002))),
  bcm: () => group(box(.045, .14, .11, .72, .33, -.7, M.dark), box(.02, .1, .03, .69, .33, -.7, M.white), box(.02, .04, .03, .69, .33, -.665, M.conn)),
  pmc: () => group(box(.045, .12, .08, .7, .78, -.55, M.dark), box(.02, .06, .04, .675, .78, -.55, M.white)),
  dlc: () => { const g = group(box(.03, .022, .055, .6, .6, -.45, M.white, .004), box(.012, .012, .04, .583, .6, -.45, M.dark, .002)); return g; },
  srs: () => group(box(.12, .035, .1, .42, .32, 0, M.steel), box(.03, .03, .08, .49, .325, 0, M.orange)),

  bougies: () => group(E.z.map(z => group(cyl(.006, .03, 'y', E.x, .69, z, M.white), cyl(.0095, .012, 'y', E.x, .671, z, M.steel, .0095, 6), cyl(.006, .034, 'y', E.x, .648, z, M.brass), cyl(.0015, .008, 'y', E.x, .628, z, M.steel)))),
  maf: () => group(sensor(1.608, .775, -.175, [0, -1, 0], M.conn, 1.35)),
  map: () => group(sensor(1.7, .552, .07, [0, -1, 0], M.conn, 1.15)),
  ckp: () => group(sensor(1.325, .37, .425, [1, 0, 0], M.conn, 1.15)),
  ks: () => group(cyl(.017, .02, 'x', 1.555, .55, .19, M.conn), cyl(.006, .034, 'x', 1.56, .55, .19, M.steel, .006, 6), box(.02, .02, .03, 1.56, .55, .215, M.conn)),
  ect1: () => group(sensor(1.39, .7, .022, [0, 0, 1], M.green, 1.1)),
  pressionhuile: () => group(sensor(1.328, .435, .39, [1, 0, 0], M.blue, 1)),
  app: () => { const g = group(box(.03, .15, .055, .74, .36, -.25, M.plastic), box(.05, .07, .05, .82, .48, -.24, M.plastic), box(.02, .1, .02, .78, .43, -.25, M.steel)); return g; },
  cpp: () => group(box(.045, .024, .024, .82, .66, -.52, M.conn, .004), cyl(.004, .026, 'x', .785, .66, -.52, M.steel)),
  neutre: () => group(sensor(1.44, .56, -.2, [0, -1, 0], M.conn, 1.2)),

  contrecul: () => group(sensor(1.4, .54, -.27, [0, -1, 0], M.white, 1.2)),
  comodo: () => group(cyl(.05, .04, 'x', .47, .9, -.36, M.plastic), [-1, 1].map(s => { const c = cyl(.007, .13, 'z', .47, .91, -.36 + s * .11, M.plastic); c.rotation.x += s * .15; return c; }), cyl(.045, .012, 'x', .44, .895, -.36, M.orange)),

  capteursroue: () => group([1.285, RX].map(x => [-1, 1].map(s => group(sensor(x - .05, .37, s * .6, [.6, -.6, s * .3], M.conn, 1.1), tube([[x - .07, .41, s * .59], [x - .1, .5, s * .57], [x - .05, .58, s * .54]], .004, M.rubber))))),
  eps: () => { const c = tube([[.47, .895, -.36], [.62, .83, -.36], [.86, .7, -.36], [1.0, .5, -.35]], .014, M.steel); return group(c, cyl(.034, .1, 'z', .7, .8, -.29, M.dark), box(.09, .08, .07, .68, .8, -.36, M.alu), box(.07, .07, .035, .7, .74, -.31, M.alu)); },
  anglevolant: () => group(cyl(.038, .02, 'x', .53, .873, -.36, M.conn, .038), box(.02, .03, .03, .535, .83, -.36, M.conn)),
  contstop: () => group(box(.05, .024, .024, .82, .64, -.36, M.white, .004), cyl(.005, .03, 'x', .785, .64, -.36, M.steel)),
};

/* ---------- décalages de la vue éclatée ---------- */
const EXPLODE = {
  cache: [0, 1.0, 0], bobines: [0, .84, 0], couvreculasse: [0, .7, 0], bougies: [0, .57, 0], arbres: [0, .55, 0], vvt: [0, .55, .26], cmp: [0, .84, -.1], pompehp: [0, .7, -.18], soupapes: [0, .44, 0], culasse: [0, .3, 0], ect1: [0, .3, -.2], joint: [0, .22, 0],
  bloc: [0, .1, 0], pistons: [0, .1, 0], vilebrequin: [0, .1, 0], carterhuile: [0, -.08, 0], filtrehuile: [-.12, -.04, .1], chaine: [0, .12, .22], carterdist: [0, .12, .42], poulie: [0, .1, .62], courroies: [0, .1, .74], tendeur: [.06, .16, .56], pompeeau: [-.16, .14, .5],
  embrayage: [0, .1, -.16], boite: [0, .08, -.42], neutre: [0, .3, -.42], contrecul: [0, .3, -.5], demarreur: [.34, .02, -.12], alternateur: [.4, .12, .3], compresseur: [.38, 0, .36], collecteur: [.42, .3, 0], map: [.42, .42, 0], papillon: [.44, .26, -.14], purge: [.36, .5, -.06], ks: [.24, .16, 0], rampe: [.2, .32, 0], railp: [.2, .32, .12], injecteurs: [.13, .3, 0], thermostat: [.26, .04, -.04],
  collecteurech: [-.34, .22, 0], af: [-.46, .3, 0], ckp: [-.2, .06, .1], pressionhuile: [-.24, .14, .08], conduitair: [.38, .42, -.24], maf: [.3, .52, -.3], filtreair: [.3, .3, -.4], batterie: [0, .42, -.36], cableneg: [-.12, .56, -.36], fusibleprincipal: [.14, .56, -.3], ecm: [0, .4, -.56], boitefusibles: [.16, .4, -.56], radiateur: [.62, .08, 0], ventilateur: [.5, .06, 0], condenseur: [.76, .1, 0], ect2: [.56, 0, -.14], durites: [.5, .2, -.1], vase: [.5, .3, .22], klaxon: [.8, 0, .2], abs: [-.1, .4, .3], cardans: [0, -.04, 0],
};

