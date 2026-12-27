// Carrosserie, structure, train roulant et habitacle. Même repère que model.js.
// Yaris européenne 5 portes (2017-2020) : tôle, joints et vitrages viennent de Blender (coque.js), calés sur photos ; ici, les pièces rapportées.
function grid(nu, nv, f, m, flip = false, fine = false) {
  const p = [], nn = [], ix = [], uv = [], e = 1e-3;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const a = i / nu, b = j / nv, q = f(a, b); p.push(q.x, q.y, q.z); uv.push(a, b);
    if (fine) { const n = f(a + e, b).sub(f(a - e, b)).cross(f(a, b + e).sub(f(a, b - e))).normalize(); if (n.dot(V(q.x * .1, q.y - .8, q.z)) < 0) n.negate(); nn.push(n.x, n.y, n.z); }
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; flip ? ix.push(a, a + 1, b, b, a + 1, b + 1) : ix.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  if (fine) { g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); if (g.index) { // le sens des faces suit la normale
    const A = V(p[ix[0] * 3], p[ix[0] * 3 + 1], p[ix[0] * 3 + 2]), B = V(p[ix[1] * 3], p[ix[1] * 3 + 1], p[ix[1] * 3 + 2]), C = V(p[ix[2] * 3], p[ix[2] * 3 + 1], p[ix[2] * 3 + 2]);
    if (B.sub(A).cross(C.sub(A)).dot(V(nn[ix[0] * 3], nn[ix[0] * 3 + 1], nn[ix[0] * 3 + 2])) < 0) for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; g.setIndex(ix); } }
  else { g.computeVertexNormals(); }
  return mesh(g, m);
}
const rot = (o, ax, a) => { o.rotation[ax] = a; return o; };
const twin = new Map(), both = m => { if (m.side === THREE.DoubleSide) return m; if (!twin.has(m)) { const c = m.clone(); c.side = THREE.DoubleSide; twin.set(m, c); } return twin.get(m); };
/* ---------- relevé de la surface : hauteur, faces avant et arrière, flanc ---------- */
const releve = (t, a, b) => { const f = (v, [l, h, n]) => { const k = clamp((v - l) / (h - l), 0, 1) * (n - 1), i = Math.min(n - 2, Math.floor(k)); return [i, k - i]; }, [i, p] = f(a, t.a), [j, q] = f(b, t.b), n = t.b[2]; return lerp(lerp(t.v[i * n + j], t.v[i * n + j + 1], q), lerp(t.v[(i + 1) * n + j], t.v[(i + 1) * n + j + 1], q), p); };
const haut = (x, z) => releve(COQUE.t.haut, x, Math.abs(z)), flanc = (x, y) => releve(COQUE.t.flanc, x, y);
const noseP = (z, y, dir, off = 0) => V(releve(dir > 0 ? COQUE.t.av : COQUE.t.ar, y, Math.abs(z)) + dir * off, y, z);
const glassP = (x, z, off = .006) => V(x + off, haut(x, z) + off, z);
const nose = (dir, f, off, m, nu = 20, nv = 8) => grid(nu, nv, (a, b) => { const [z, y] = f(a, b); return noseP(z, y, dir, off); }, both(m), dir < 0);
const tole = k => { const d = COQUE.m[k], oct = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), p = new Uint16Array(oct(d.p).buffer), n = new Int8Array(oct(d.n).buffer), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(p, (v, i) => d.lo[i % 3] + v / 65535 * (d.hi[i % 3] - d.lo[i % 3])), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(n, v => v / 127), 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(oct(d.f).buffer), 1)); return g; };

const paint = new THREE.MeshPhysicalMaterial({ color: col('#c9ced3'), metalness: .35, roughness: .38, clearcoat: 1, clearcoatRoughness: .06, side: THREE.DoubleSide, transparent: true });
// vue de l'habitacle, l'envers de la tôle devient garniture : ciel de toit clair, montants gris
const garnirCaisse = { value: 0 }; paint.onBeforeCompile = s => {
  s.uniforms.uGarni = garnirCaisse; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMonde;').replace('#include <project_vertex>', '#include <project_vertex>\nvMonde = (modelMatrix * vec4(transformed, 1.)).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMonde; uniform float uGarni;').replace('#include <color_fragment>', `#include <color_fragment>
  float garni = uGarni * (gl_FrontFacing ? 0. : 1.) * step(vMonde.x, 1.17); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.075, .080, .088), vec3(.50, .49, .47), smoothstep(1.375, 1.385, vMonde.y + .02 * step(vMonde.x, -1.2))), garni);`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .95, garni);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - garni;')
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1. - garni;');
};
const glass = new THREE.MeshPhysicalMaterial({ color: col('#10171c'), metalness: 0, roughness: .04, side: THREE.DoubleSide, transparent: true });
const trim = mat('#1b1e21', .05, .55, { side: THREE.DoubleSide, transparent: true });
const black = new THREE.MeshPhysicalMaterial({ color: col('#0c0e10'), roughness: .2, clearcoat: 1, side: THREE.DoubleSide, transparent: true });
const chrome = mat('#e8ebee', 1, .12, { side: THREE.DoubleSide, transparent: true });
const mesh6 = mat('#ffffff', .1, .5, { side: THREE.DoubleSide, transparent: true, map: canvasTex(16, 64, (x, w, h) => { // fond de calandre strié
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1b1e21'); g.addColorStop(.5, '#0b0d0f'); g.addColorStop(.55, '#020303'); g.addColorStop(1, '#050607'); x.fillStyle = g; x.fillRect(0, 0, w, h);
}, [1, 7]) });
const plateM = mat('#e9ecee', 0, .5, { side: THREE.DoubleSide, transparent: true }), redTrim = mat('#a3151d', .1, .25, { side: THREE.DoubleSide, transparent: true });
const SHELL = [paint, trim, black, chrome, mesh6, plateM, redTrim];
const ghost = mat('#aab2ba', 0, .9, { transparent: true, opacity: .16, depthWrite: false });
glass.side = THREE.FrontSide; const glassIn = glass.clone(); glassIn.side = THREE.BackSide; const VITRES = [glass, glassIn]; // face intérieure dessinée d'abord : les vitres du fond restent derrière
const inkMat = new THREE.LineBasicMaterial({ color: col('#39424b'), transparent: true });
const line = (pts, m = inkMat) => new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), m);

/* ---------- caisse ---------- */
function buildBody() {
  const body = new THREE.Group(), hood = new THREE.Group(), ink = new THREE.Group(), solid = new THREE.Group(); body.add(solid); body.userData.solid = solid;
  for (const [k, m] of [['paint', paint], ['glass', glassIn], ['glass', glass], ['black', black], ['trim', trim], ['joint', trim]]) body.add(mesh(tole(k), m));

  /* capot, articulé au pied du pare-brise, avec sa doublure */
  const H = V(1.205, 1.0, 0), HW = curve([[1.2, .6], [1.45, .59], [1.6, .5], [1.72, .41], [1.83, .33], [1.91, .24], [1.97, .1]]), hg = tole('capot'); hg.translate(-H.x, -H.y, 0); hood.position.copy(H); hood.add(mesh(hg, paint));
  const inner = grid(24, 30, (a, b) => { const x = lerp(1.235, 1.965, a), z = (b * 2 - 1) * HW(x) * .97; return V(x - H.x, haut(x, z) - .02 - H.y, z); }, trim); hood.add(inner);
  COQUE.ink.forEach((l, i) => { const p = l.map(q => V(...q)), z = l.map(q => q[2]); if (i === COQUE.inkCapot) return hood.add(Object.assign(line(p.map(q => q.clone().sub(H))), { userData: { trait: 1 } })); ink.add(line(p)); if (Math.max(...z) < .05) ink.add(line(p.map(q => V(q.x, q.y, -q.z)))); });

  /* calandre à lames ondulées, plaque, logo, joncs */
  const gw = curve([[.29, .47], [.345, .515], [.48, .43], [.582, .352], [.64, .3], [.66, .24]]);
  rep(9, i => { const y = .322 + i * .0365, W = gw(y), on = z => .0062 * Math.sign(Math.sin(z * 34 + i * Math.PI)) * Math.min(1, Math.abs(Math.sin(z * 34 + i * Math.PI)) * 2.2);
    body.add(nose(1, (a, b) => { const z = lerp(-W, W, a); return [z, y + on(z) + (b - .5) * .0125]; }, -.012, black, 150, 2), grid(150, 1, (a, b) => { const z = lerp(-W, W, a), q = noseP(z, y + on(z) + .00625, 1, lerp(-.012, -.036, b)); return q; }, trim), grid(150, 1, (a, b) => { const z = lerp(-W, W, a), q = noseP(z, y + on(z) - .00625, 1, lerp(-.012, -.036, b)); return q; }, trim)); });
  const plate = (y, dir, off, w = .26, h = .055) => [nose(dir, (a, b) => [lerp(-w, w, a), lerp(y - h, y + h, b)], off, plateM, 24, 4), nose(dir, (a, b) => [lerp(-w - .008, w + .008, a), lerp(y - h - .008, y + h + .008, b)], off - .003, trim, 24, 4)];
  body.add(...plate(.468, 1, .008), ...plate(.812, -1, .006));
  const badge = (x, y, k, tilt) => { const g = group(...[[.052, .036, 0, 0], [.018, .034, 0, 0], [.036, .015, 0, .015]].map(([a, b, , dy]) => { const o = ring(1, .085, 'x', 0, dy, 0, chrome); o.geometry.scale(.0048 / .085, b * k, a * k); o.geometry.computeVertexNormals(); return o; })); g.position.set(x, y, 0); g.rotation.z = tilt; return g; };
  const bn = noseP(0, .705, 1).x, br = noseP(0, .968, -1).x; body.add(badge(bn + .008, .705, 1.14, .12), badge(br - .006, .968, 1, -.12), (() => { const o = rot(loft('x', [[-.006, 0, 0, .061, .043, 2], [.004, 0, 0, .057, .04, 2]], black), 'z', .12); o.position.set(bn, .705, 0); return o; })());
  const YA = mat('#ffffff', .9, .25, { side: THREE.DoubleSide, transparent: true, alphaTest: .4, map: canvasTex(256, 64, (x, w, h) => { x.fillStyle = '#c9ced2'; x.font = '700 58px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('YARIS', w / 2, h / 2); }) }); SHELL.push(YA);
  body.add(nose(-1, (a, b) => [lerp(-.47, -.32, a), lerp(.69, .726, b)], .003, YA, 12, 3));

  for (const s of [-1, 1]) {
    const cote = (x, y, off = 0) => V(x, y, s * (flanc(x, y) + off));
    const J = [[2.052, .717, .27], [2.02, .728, .312], [1.965, .74, .355], [1.905, .752, .385]]; // jonc entre logo et phare
    body.add(grid(24, 3, (a, b) => { const k = a * 3, i = Math.min(2, Math.floor(k)), t = k - i, z = lerp(J[i][2], J[i + 1][2], t), y = lerp(J[i][1], J[i + 1][1], t) + (b - .5) * .009 * Math.min(1, a * 6); return noseP(s * z, y, 1, .0035 * Math.sin(b * Math.PI) + .0008); }, both(chrome)));
    // catadioptre et lames de l'écope arrière
    const Q = (p, n = 1) => grid(6, 6, (a, b) => { const v = V(0, 0, 0); p.forEach((q, i) => v.addScaledVector(V(q[0], q[1], s * q[2]), [(1 - a) * (1 - b), a * (1 - b), a * b, (1 - a) * b][i])); return v; }, both(n === 1 ? redTrim : black));
    body.add(Q([[-1.7125, .479, .694], [-1.7305, .476, .672], [-1.7135, .381, .685], [-1.696, .383, .707]]));
    [.40, .42, .44].forEach((y, i) => body.add(tube([[-1.708, y - .004, .672 * s], [-1.738, y + .002, .625 * s], [-1.752, y + .004, (.585 - .01 * i) * s]], .0035, black, 12)));
    // poignées
    [[-.012, .908], [-.955, .978]].forEach(([x, y]) => { const z = flanc(x, y), P = [[-.1, .002, .006, .009], [-.085, .016, .010, .014], [-.02, .021, .0105, .015], [.06, .021, .0105, .0155], [.09, .015, .010, .015], [.104, .002, .006, .010]]; body.add(loft('x', P.map(([d, o, rz, ry]) => [x + d, s * (flanc(x + d, y - d * .05) + o), y - d * .05, rz, ry, 2.8]), paint)); });
    // rétroviseurs : coque peinte, semelle noire, glace
    body.add(loft('z', [[.795, .735, 1.052, .022, .035, 2.6], [.815, .73, 1.058, .046, .058, 2.8], [.86, .724, 1.064, .058, .068, 2.9], [.92, .714, 1.066, .061, .07, 2.9], [.97, .70, 1.062, .055, .064, 2.7], [1.0, .686, 1.055, .038, .047, 2.5], [1.016, .674, 1.05, .014, .02, 2.2]].map(([z, ...q]) => [s * z, ...q]), paint),
      loft('z', [[.76, .80, .985, .05, .016, 2.4], [.80, .772, .994, .05, .016, 2.6], [.85, .735, 1.004, .056, .016, 2.8], [.93, .716, 1.006, .056, .014, 2.8], [.985, .698, 1.012, .038, .01, 2.4]].map(([z, ...q]) => [s * z, ...q]), trim),
      loft('x', [[.672, s * .895, 1.064, .078, .054, 3], [.664, s * .893, 1.064, .076, .052, 3]], chrome), loft('x', [[.69, s * .895, 1.064, .088, .063, 3], [.667, s * .895, 1.064, .086, .061, 3]], trim));
    // retours de tôle et doublures des passages de roue
    for (const c of [1.285, RX]) {
      const lip = (r, z0, z1, m) => solid.add(grid(48, 3, (a, b) => { const an = lerp(-.05, 1.05, a) * Math.PI, x = c + r * Math.cos(an), y = .3107 + r * Math.sin(an); return V(x, y, s * Math.min(flanc(x, Math.max(y, .24)) - .001, lerp(z0, z1, b))); }, m));
      lip(.3585, .9, .8, paint); lip(.362, .81, .46, trim); const w = mesh(new THREE.RingGeometry(.001, .362, 40, 1, 0, Math.PI), trim); w.position.set(c, .3107, s * .47); solid.add(w);
    }
    // tôles visibles capot ouvert
    solid.add(grid(24, 6, (a, b) => { const x = lerp(.98, 1.78, a), y = lerp(.5, haut(x, .58) - .03, b); return V(x, y, s * Math.min(flanc(x, y) - .03, lerp(.655, .6, b))); }, paint), loft('y', [[.55, 1.262, s * .6, .11, .085, 2.4], [.76, 1.262, s * .6, .1, .08, 2.4], [.79, 1.262, s * .6, .07, .062, 2.2]], paint));
  }

  /* becquet, antenne, rétroviseur intérieur */
  body.add(grid(48, 14, (a, b) => { const w = a * 2 - 1, z = w * .492, x0 = noseP(z, 1.392, -1).x, f = Math.min(1, (1 - Math.abs(w)) * 9 + .001), y0 = haut(x0 + .07, z), P = [[x0 + .12, haut(x0 + .12, z) + .0015], [x0 + .05, haut(x0 + .05, z) + .004 * f], [x0 - .046 * f, y0 - .012], [x0 - .05 * f, y0 - .016], [x0 - .046 * f, lerp(1.40, y0 - .036, f)], [x0 + .004, 1.393]], k = b * 5, i = Math.min(4, Math.floor(k)), t = k - i; return V(lerp(P[i][0], P[i + 1][0], t), lerp(P[i][1], P[i + 1][1], t), z); }, paint));
  body.add(lathe([[0, 0], [.02, 0], [.016, .012], [0, .016]], 'y', -1.01, haut(-1.01, 0) - .002, 0, trim, 24), hose([[-1.01, 1.49, 0], [-1.09, 1.6, 0], [-1.14, 1.665, 0]], t => lerp(.005, .0025, t), trim, 20, 8));

  /* structure visible capot ouvert, plancher : seulement carrosserie opaque */
  solid.add(box(.03, .7, 1.3, .955, .58, 0, trim, .01), box(.24, .012, 1.22, 1.075, .925, 0, trim, .004), box(.06, .035, .62, 1.905, .72, 0, paint, .012), box(2.5, .012, 1.16, -.33, .2, 0, trim, .004), box(.02, .4, .96, -1.58, .4, 0, trim, .004));
  return { body, hood, ink };
}

/* ---------- train roulant, donné comme contexte (non cliquable) ---------- */
const FRAME = [mat('#3f464d', .6, .5), mat('#23272b', .4, .5), mat('#8b949c', .75, .4)];
function buildChassis() {
  const g = new THREE.Group(), [sub, blk, met] = FRAME, spring = (x, z, y0, y1, r, n) => tube(rep(n * 12 + 1, i => [x + r * Math.cos(i * Math.PI / 6), lerp(y0, y1, i / (n * 12)), z + r * Math.sin(i * Math.PI / 6)]), .0055, blk, n * 24);
  for (const s of [-1, 1]) {
    g.add(jambeAvant(s), ...fuseeAvant(s)); // façonnés dans Blender
    g.add(tube([[1.285, .215, s * .62], [1.25, .2, s * .48], [1.2, .205, s * .37]], .02, sub, 30), tube([[1.27, .212, s * .57], [1.1, .2, s * .44], [1.0, .205, s * .38]], .016, sub, 30), ball(.022, 1.285, .225, s * .625, blk), tube([[1.12, .29, s * .3], [1.15, .29, s * .6]], .008, met, 8)); // triangle, biellette
    g.add(tube([[-.82, .33, s * .52], [-1.0, .28, s * .55], [RX, .311, s * .6]], .028, sub, 30), cyl(.03, .07, 'z', -.82, .33, s * .52, blk), spring(-1.14, s * .5, .3, .5, .05, 4), tube([[-1.28, .3, s * .585], [-1.32, .74, s * .55]], .02, blk, 10), cyl(.03, .05, 'z', RX, .311, s * .6, sub)); // bras tiré, combiné arrière
  }
  g.add(tube([[-.975, .262, -.54], [-.975, .262, 0], [-.975, .262, .54]], .024, sub, 24), loft('z', [[-.4, 1.09, .2, .1, .022, 4], [0, 1.09, .215, .07, .022, 4], [.4, 1.09, .2, .1, .022, 4]], sub), cyl(.022, .62, 'z', 1.12, .29, 0, met), tube([[1.222, .306, -.532], [1.16, .288, -.528], [1.02, .252, -.505], [.99, .25, -.42], [.99, .25, 0], [.99, .25, .42], [1.02, .252, .505], [1.16, .288, .528], [1.222, .306, .532]], .009, blk, 70));
  g.add(loft('z', [[-.56, 1.87, .5, .02, .045, 5], [-.4, 1.955, .5, .02, .045, 5], [-.2, 2.015, .5, .02, .045, 5], [0, 2.035, .5, .02, .045, 5], [.2, 2.015, .5, .02, .045, 5], [.4, 1.955, .5, .02, .045, 5], [.56, 1.87, .5, .02, .045, 5]], met)); // poutre de pare-chocs
  return g;
}

/* ---------- habitacle ---------- */
const CAB = [['#474a4f', .96, .5], ['#3d4044', .68, .5], ['#aeb6bd', .3], ['#0e1012', .17], ['#303337', .55, .35], ['#c3c8cc', .8], ['#d62a1e', .4], ['#3a3c3f', 1, .9]].map(([c, r, gr], i) => { const o = { transparent: true, opacity: .16, depthWrite: false, vertexColors: true }, m = gr ? grain(c, 0, r, gr, o) : mat(c, i === 2 ? .55 : 0, r, o); m.userData.base = m.color.clone(); return m; });
// maillage préparé dans Blender -> géométrie (miroir gauche-droite au besoin)
function deBlender(d, miroir = false) {
  const oc = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), n0 = d.v * 3, p = new Uint16Array(oc(d.p).buffer), n = new Int8Array(oc(d.n).buffer), a = oc(d.a), f = new Uint16Array(oc(d.f).buffer), P = new Float32Array(n0), N = new Float32Array(n0), C = new Float32Array(n0);
  for (let i = 0; i < n0; i++) { const k = i % 3, s = miroir && k === 2 ? -1 : 1; P[i] = s * (d.lo[k] + p[i] / 65535 * (d.hi[k] - d.lo[k])); N[i] = s * n[i] / 127; C[i] = .22 + .78 * a[(i - k) / 3] / 255; }
  if (miroir) for (let i = 0; i < f.length; i += 3) { const t = f[i + 1]; f[i + 1] = f[i + 2]; f[i + 2] = t; }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(P, 3)); q.setAttribute('normal', new THREE.BufferAttribute(N, 3)); q.setAttribute('color', new THREE.BufferAttribute(C, 3)); q.setIndex(new THREE.BufferAttribute(f, 1)); return q;
}
// écran, afficheur de climatisation et grille des vitesses : dessinés sur place
const police = (x, t, a = 'center') => { x.font = t + ' Barlow, Arial, sans-serif'; x.textAlign = a; x.textBaseline = 'middle'; };
const affiche = (w, h, f, r = .25) => { const m = mat('#ffffff', 0, r, { map: canvasTex(w, h, f), transparent: true, opacity: .16, depthWrite: false }); m.userData.base = m.color.clone(); CAB.push(m); return m; };
const VUES = {
  ecran: affiche(700, 432, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#16202b'); g.addColorStop(1, '#070b10'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#0b1118'; x.fillRect(0, 0, w, 52); x.fillStyle = '#e8eef3'; police(x, '600 28px', 'left'); x.fillText('Accueil', 20, 28); police(x, '600 28px', 'right'); x.fillText('12:00', w - 20, 28);
    [['Radio', '#2f7fc1', x => { x.moveTo(-26, 22); x.lineTo(0, -26); x.lineTo(26, 22); x.moveTo(-14, 2); x.lineTo(14, 2); }], ['Téléphone', '#3c9a62', x => { x.arc(0, 0, 26, .5, 2.6); }], ['Véhicule', '#8a97a3', x => { x.moveTo(-32, 12); x.lineTo(-26, -4); x.lineTo(-12, -18); x.lineTo(12, -18); x.lineTo(26, -4); x.lineTo(32, 12); x.closePath(); }], ['Réglages', '#b5793a', x => { x.arc(0, 0, 14, 0, 7); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; x.moveTo(20 * Math.cos(a), 20 * Math.sin(a)); x.lineTo(28 * Math.cos(a), 28 * Math.sin(a)); } }]].forEach(([t, c, f], i) => { const X = 20 + i % 2 * 335, Y = 72 + (i >> 1) * 176; x.fillStyle = '#1b2733'; x.fillRect(X, Y, 325, 162); x.fillStyle = c; x.fillRect(X, Y, 7, 162); x.save(); x.translate(X + 72, Y + 81); x.beginPath(); x.strokeStyle = '#eef3f6'; x.lineWidth = 6; x.lineJoin = x.lineCap = 'round'; f(x); x.stroke(); x.restore(); x.fillStyle = '#eef3f6'; police(x, '600 34px', 'left'); x.fillText(t, X + 128, Y + 83); });
  }, .14),
  clim: affiche(320, 84, (x, w, h) => { x.fillStyle = '#0a1016'; x.fillRect(0, 0, w, h); x.fillStyle = '#bfe0f0'; police(x, '600 46px'); x.fillText('20.0', 84, 44); police(x, '600 26px'); x.fillText('°C', 146, 34); x.strokeStyle = '#bfe0f0'; x.lineWidth = 4; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(200 + i * 20, 64); x.lineTo(200 + i * 20, 54 - i * 7); x.globalAlpha = i < 2 ? 1 : .3; x.stroke(); } }),
  vitesses: affiche(160, 160, (x, w, h) => { x.fillStyle = '#c9cfd4'; x.fillRect(0, 0, w, h); x.strokeStyle = x.fillStyle = '#15181b'; x.lineWidth = 6; x.beginPath(); x.moveTo(24, 80); x.lineTo(130, 80); [56, 93, 130].forEach(a => { x.moveTo(a, 50); x.lineTo(a, 110); }); x.moveTo(24, 50); x.lineTo(24, 80); x.stroke(); police(x, '700 27px'); [['R', 24, 32], ['1', 56, 32], ['3', 93, 32], ['5', 130, 32], ['2', 56, 131], ['4', 93, 131], ['6', 130, 131]].forEach(([t, a, b]) => x.fillText(t, a, b)); }, .35),
};
function buildInterior() {
  const g = new THREE.Group(), [cloth, plas, silver, scr, cuir, fil, rouge, tapis] = CAB, T = { cloth, plas, silver, scr, cuir, fil, rouge, tapis }, w = new THREE.Group(), pose = (n, mir) => mesh(deBlender(HABITACLE[n], mir), T[HABITACLE[n].m]);
  const arriere = new THREE.Group(), frein = new THREE.Group(); arriere.userData.part = 'console'; frein.userData.part = 'frein';
  for (const n in HABITACLE) {
    if (n.startsWith('volant')) w.add(pose(n));
    else if (n.startsWith('siege')) [-1, 1].forEach(s => { const o = pose(n, s > 0); o.position.z = s * .36; g.add(o); }); // boucles et réglages côté console
    else if (n.startsWith('porte')) g.add(pose(n), pose(n, true)); else if (n === 'console' || n.startsWith('levier')) { const [ar, av] = tranche(pose(n), [[-1, 0, 0, .205]]); (n === 'console' ? arriere : frein).add(ar); g.add(av); } else g.add(pose(n));
  }
  g.add(arriere, frein); // l'arrière de la console et le frein à main se démontent dans un guide
  w.rotation.z = -.35; w.position.set(.41, .91, -.36); w.userData.wheel = 1; g.add(w);
  const plan = (a, b, m, x, y, z, rz = 0) => { const o = mesh(new THREE.PlaneGeometry(a, b), m); o.rotation.set(0, -Math.PI / 2, 0); const q = group(o); q.rotation.z = rz; q.position.set(x, y, z); return q; };
  g.add(plan(.172, .106, VUES.ecran, .6235, .918, .085), plan(.077, .0195, VUES.clim, .6215, .7955, .034));
  const k = mesh(new THREE.CircleGeometry(.0135, 28), VUES.vitesses); k.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); const kk = group(k); kk.rotation.z = -.18; kk.position.set(.394 + .0415 * Math.sin(.18), .672 + .0418 * Math.cos(.18), 0); g.add(kk);
  return g;
}
