// Guides d'entretien animés. Chaque guide crée ses acteurs, puis chaque étape pose des clés : [acteur, début, fin, état].
// L'état à un instant donné se recalcule depuis le début : on peut donc avancer, reculer ou rejouer sans dérive.
const LEVAGE = .107, ESSIEU = RX; // inclinaison de la caisse, avant levé, autour des roues arrière
const leve = (x, y, z, a = LEVAGE) => [ESSIEU + (x - ESSIEU) * Math.cos(a) - y * Math.sin(a), (x - ESSIEU) * Math.sin(a) + y * Math.cos(a), z];
const PRUDENCE = "Ces étapes viennent en partie de guides établis sur une Yaris 2012–2016 de même génération, mais avec un autre moteur. Si votre voiture diffère, suivez la notice ou la documentation Toyota.";

/* ---------- découpe d'un maillage par des plans : [intérieur, extérieur] ---------- */
function decoupe(geo, plans, garde) {
  const A = ['position', 'normal', 'color'].filter(k => geo.attributes[k]).map(k => geo.attributes[k]), ix = geo.index.array, dans = [], hors = [], reste = [], n = A.length * 3;
  const lire = i => { const o = []; A.forEach(a => o.push(a.getX(i), a.getY(i), a.getZ(i))); return o; }, dist = (v, [a, b, c, d]) => v[0] * a + v[1] * b + v[2] * c + d, poser = (poly, out) => { for (let i = 1; i < poly.length - 1; i++) out.push(...poly[0], ...poly[i], ...poly[i + 1]); };
  for (let t = 0; t < ix.length; t += 3) {
    let p = [lire(ix[t]), lire(ix[t + 1]), lire(ix[t + 2])]; if (garde && !garde(p)) { reste.push(ix[t], ix[t + 1], ix[t + 2]); continue; }
    if (plans.some(q => p.every(v => dist(v, q) < 0))) { reste.push(ix[t], ix[t + 1], ix[t + 2]); continue; }
    for (const q of plans) {
      const I = [], O = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], da = dist(a, q), db = dist(b, q); (da >= 0 ? I : O).push(a); if (da >= 0 !== db >= 0) { const k = da / (da - db), m = a.map((v, j) => v + (b[j] - v) * k); I.push(m); O.push(m); } }
      if (O.length > 2) poser(O, hors); p = I; if (p.length < 3) break;
    }
    if (p.length > 2) poser(p, dans);
  }
  const faire = L => { const g = new THREE.BufferGeometry(), v = L.length / n, B = A.map(() => new Float32Array(v * 3)); for (let i = 0; i < v; i++) A.forEach((_, j) => { for (let k = 0; k < 3; k++) B[j][i * 3 + k] = L[i * n + j * 3 + k]; }); ['position', 'normal', 'color'].filter(k => geo.attributes[k]).forEach((k, j) => g.setAttribute(k, new THREE.BufferAttribute(B[j], 3))); g.setIndex([...Array(v).keys()]); return g; };
  const base = geo.clone(); base.setIndex(reste); return [faire(dans), faire(hors), base];
}
const tranche = (o, plans) => { const [a, b, c] = decoupe(o.geometry, plans); return [mesh(a, o.material), group(mesh(b, o.material), mesh(c, o.material))]; };
const morceau = (id, ...n) => n.map(i => mesh(deBlender(ORGANES[`${id}@${i}`]), ORGANES[`${id}@${i}`].m === 'translucide' ? TRANSLU : cuite(M[ORGANES[`${id}@${i}`].m])));

/* ---------- le lecteur ---------- */
function creerLecteur(c) {
  const { S, P3, car, scene, calm } = c, L = { g: null, i: -1, T: 0, joue: false, suite: false, vue: null };
  let act = {}, cles = [], debuts = [], fins = [], defait = [], mats = new Map(), signes = null, compte = 0, attente = 0;
  const bleu = new THREE.MeshBasicMaterial({ color: col('#1f7fd6'), transparent: true, opacity: .92, depthTest: false, toneMapped: false });
  const doux = t => t * t * (3 - 2 * t), NEUTRE = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, a: 0, o: 1, s: 1, l: 1, h: 0 };

  const habille = (g, seul, double) => g.traverse(o => {
    if (!o.isMesh || o.material === bleu) return; const k = seul ? null : o.material; let m = k && mats.get(k);
    if (!m) { m = o.material.clone(); if (double) m.side = THREE.DoubleSide; if (m.userData.grain) m.onBeforeCompile = grainShader; m.userData = { ...m.userData, o: m.opacity, t: m.transparent }; if (k && !double) mats.set(k, m); }
    o.material = m; o.castShadow = m.opacity > .9; o.receiveShadow = true;
  });
  const H = { // boîte à outils des guides
    car, scene, S, P3, act,
    ajoute(nom, objets, pos, o = {}) {
      const w = new THREE.Group(), n = group(...[objets].flat(9)); compactGuide(n); if (o.vers) { const y = V(...o.vers[0]).normalize(), x = V(...o.vers[1]).normalize(), z = x.clone().cross(y); n.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }
      if (o.decal) n.children.forEach(k => k.position.add(V(...o.decal))); habille(n, o.seul || o.fond, o.double); w.add(n); w.position.set(...pos);
      const p = o.parent ? act[o.parent].w : o.sol ? scene : car; p.add(w); act[nom] = { w, n, base: V(...pos), init: { ...NEUTRE, ...(o.init || {}) }, axe: o.axe && V(...o.axe).normalize(), regle: o.regle, fond: o.fond, nom }; return act[nom];
    },
    // pièce décrite en coordonnées voiture, animée autour d'un pivot
    piece(nom, objets, pivot = [0, 0, 0], o = {}) { const d = o.parent ? act[o.parent].pivot || [0, 0, 0] : [0, 0, 0], a = H.ajoute(nom, objets, pivot.map((v, i) => v - d[i]), { ...o, decal: pivot.map(v => -v) }); a.pivot = pivot; return a; },
    outil(nom, objets, pos, o = {}) { const ax = o.axe || (o.vers ? o.vers[0] : [0, 1, 0]); return H.ajoute(nom, objets, pos, { init: { o: 0 }, ...o, axe: ax }); },
    cache: new Set(), fantome: new Set(), cabine: c.cabine, chassis: c.chassis, carros: c.carros, capotOuvert: c.capotOuvert, defait: f => defait.push(f),
  };
  const compactGuide = g => c.compact(g, new Set());
  let dt0 = 0;
  const k = (nom, a, b, etat) => { if (!act[nom]) throw new Error('acteur ' + nom); cles.push([nom, dt0 + a, dt0 + b, etat]); };
  k.arrive = (nom, t, d = {}, v = .8) => { k(nom, t, t, d); k(nom, t, t + .25, { o: 1 }); k(nom, t, t + v, Object.fromEntries(Object.keys(d).map(q => [q, NEUTRE[q]]))); };
  k.part = (nom, t, d = {}, v = .8) => { k(nom, t, t + v, d); k(nom, t + v - .25, t + v, { o: 0 }); };
  k.manie = (nom, t, d, amp = .8, n = 3) => { const p = d / n / 2; for (let i = 0; i < n; i++) { k(nom, t + 2 * i * p, t + (2 * i + 1) * p, { a: amp }); k(nom, t + (2 * i + 1) * p, t + (2 * i + 2) * p, { a: 0 }); } };

  function pose() {
    const sans = L.g.etapes[L.i]?.sans || [];
    for (const n in act) act[n].e = { ...act[n].init };
    for (const [n, a, b, et] of cles) { if (L.T < a) continue; const e = act[n].e, q = b > a ? doux(Math.min(1, (L.T - a) / (b - a))) : 1; for (const p in et) e[p] = e[p] + (et[p] - e[p]) * q; }
    for (const n in act) {
      const { w, e, base, axe, regle, fond } = act[n]; if (n === 'auto') { c.incline(e.rz, e.rx, e.y); continue; }
      w.position.set(base.x + e.x, base.y + e.y, base.z + e.z); if (axe && e.a) w.quaternion.setFromAxisAngle(axe, e.a); else w.rotation.set(e.rx, e.ry, e.rz); w.scale.set(e.s, e.s * e.l, e.s); w.visible = e.o > .02 && !sans.includes(n);
      if (fond) w.traverse(o => { if (o.isMesh) { const m = o.material, v = m.userData.o * e.o; if (m.transparent !== (m.userData.t || v < .99)) { m.transparent = m.userData.t || v < .99; m.needsUpdate = true; } m.opacity = v; } }); if (regle) regle(e, w);
    }
    c.sale(true);
  }
  function fleches(E) {
    if (signes) { signes.parent.remove(signes); signes = null; } if (!E || !E.signes) return; signes = new THREE.Group();
    E.signes.forEach(([type, p, d, r = .05, sens = 1]) => {
      const g = new THREE.Group(), dir = V(...d).normalize(); if (type === 'va') { const L_ = r; g.add(cyl(L_ * .055, L_ * .66, 'y', 0, L_ * .33, 0, bleu), cyl(L_ * .16, L_ * .34, 'y', 0, L_ * .83, 0, bleu, .0001)); }
      else { const t = new THREE.Mesh(new THREE.TorusGeometry(r, r * .075, 8, 48, 4.4), bleu); t.rotation.x = -Math.PI / 2; const q = cyl(r * .22, r * .5, 'y', 0, 0, 0, bleu, .0001); q.rotation.x = Math.PI / 2; const b = group(q); b.position.set(r * Math.cos(4.4), 0, -r * Math.sin(4.4)); b.rotation.y = 4.4 + Math.PI; const u = group(t, b); if (sens < 0) u.scale.z = -1; g.add(u); g.userData.tour = sens; }
      g.traverse(o => { o.renderOrder = 12; o.frustumCulled = false; }); const s = new THREE.Group(); s.add(g); s.position.set(...p); s.quaternion.setFromUnitVectors(V(0, 1, 0), dir); s.userData = { g, r, type }; signes.add(s);
    });
    (E.signesSol ? scene : car).add(signes);
  }
  function vue(E) {
    const g = L.g; L.vue = { cache: new Set([...H.cache, ...(E.cache || [])]), fantome: new Set([...H.fantome, ...(E.fantome || [])]), nu: E.nu, vide: E.vide };
    S.op = E.op ?? g.op ?? 1; S.hood = E.capot ?? g.capot ?? 0; S.view = E.cab ? 'cab' : ''; c.refresh();
    c.fly(E.cam[0], E.cam[1], !E.cab);
  }
  L.monte = g => {
    L.demonte(); act = H.act = {}; cles = []; debuts = []; fins = []; defait = []; mats = new Map(); H.cache = new Set(g.cache || []); H.fantome = new Set(g.fantome || []); compte = 0;
    act.auto = { init: { ...NEUTRE }, w: car, nom: 'auto', base: V(0, 0, 0) }; L.g = g; g.scene(H);
    let t = 0; g.etapes.forEach(E => { dt0 = t; debuts.push(t); const n0 = cles.length; E.joue && E.joue(k, H); const m = Math.max(1.2, ...cles.slice(n0).map(q => q[2] - t)); t += m; fins.push(t); t += .001; });
    cles = cles.map((q, i) => [q, i]).sort((a, b) => a[0][1] - b[0][1] || a[1] - b[1]).map(q => q[0]);
  };
  L.demonte = () => {
    if (!L.g) return; fleches(null); defait.forEach(f => f()); for (const n in act) if (n !== 'auto') { const w = act[n].w; w.parent && w.parent.remove(w); w.traverse(o => { if (o.isMesh) { o.geometry.dispose(); } }); } mats.forEach(m => m.dispose()); act = {}; cles = []; L.g = null; L.vue = null; L.i = -1; L.joue = false; c.incline(0, 0);
  };
  L.repose = () => pose();
  L.apercu = () => { L.i = -1; L.T = 0; L.joue = false; fleches(null); pose(); vue({ cam: L.g.cam, cab: L.g.cab }); };
  L.va = (i, fin = false) => { const E = L.g.etapes[i]; L.i = i; L.T = fin || calm ? fins[i] : debuts[i]; L.joue = !(fin || calm); attente = 0; fleches(E); pose(); vue(E); };
  L.rejoue = () => { if (L.joue) { L.joue = false; return; } if (L.T >= fins[L.i] - .01) { L.T = debuts[L.i]; pose(); vue(L.g.etapes[L.i]); } L.joue = true; attente = 0; };
  L.avance = () => L.i < 0 ? 0 : (L.T - debuts[L.i]) / (fins[L.i] - debuts[L.i]);
  L.tick = dt => {
    if (!L.g || L.i < 0) return;
    if (signes) { compte += dt; const p = calm ? .5 : compte * .9 % 1; signes.children.forEach(s => { const { g, r, type } = s.userData; s.visible = !L.joue && !calm ? L.avance() < .9 : calm || L.avance() < .9; if (type === 'va') g.position.y = r * .35 * p; else g.rotation.y = g.userData.tour * p * 1.4; }); calm || c.sale(false); }
    if (L.joue) { L.T = Math.min(fins[L.i], L.T + dt); pose(); if (L.T >= fins[L.i]) { L.joue = false; attente = 1.4; c.etat(); } }
    else if (L.suite && attente > 0 && L.i < L.g.etapes.length - 1) { attente -= dt; if (attente <= 0) c.suivant(); }
  };
  const tmp = V(0, 0, 0);
  L.etiquettes = () => { const E = L.g && L.g.etapes[L.i]; if (!E) return []; const out = []; Object.entries(E.noms || {}).forEach(([n, t]) => { const a = act[n]; if (!a || !a.w.visible) return; new THREE.Box3().setFromObject(a.w).getCenter(tmp); out.push([tmp.clone(), t]); }); (E.points || []).forEach(([p, t, sol]) => { const q = V(...p); if (!sol) q.applyMatrix4(car.matrixWorld); out.push([q, t]); }); return out; };
  return L;
}

/* ---------- accessoires partagés ---------- */
const outilDouille = (o = {}) => { const h = .029 * (o.ech || 1), a = group(organe('o_douille')); a.scale.setScalar(o.ech || 1); const r = [a]; let y = h - .004; if (o.rallonge) { const b = group(organe('o_rallonge')); b.position.y = y; r.push(b); y += .150; } const t = group(organe(o.dyna ? 'o_dyna' : 'o_cliquet')); t.position.y = y; r.push(t); return r; };
const filet = (r, L, m) => cyl(r, L, 'y', 0, -L / 2, 0, m, r * .8, 14);
const HUILE = mat('#c98a1e', 0, .12, { transparent: true, opacity: .9 }), USEE = mat('#1d130a', .1, .16), ROSE = mat('#e0628a', 0, .12, { transparent: true, opacity: .9 }), LAVE = mat('#4aa3dd', 0, .1, { transparent: true, opacity: .8 }), SALE = m => { const n = m.clone(); n.color.multiply(col('#77706a')); return n; };
const peint = (L, f) => { L.flat(9).forEach(o => o.traverse(q => { if (q.isMesh) q.material = f(q.material); })); return L; };
const bidon = c => [peint(organe('o_bidon'), m => { const n = m.clone(); n.color.copy(col(c)); return n; })];
const verse = { decal: [-.0425, -.236, 0] }; // le bidon pivote autour de son goulot
function cales(h) { [-1, 1].forEach(s => [-1, 1].forEach(d => h.outil(`cale${s}${d}`, organe('o_cale'), [RX + d * .240, 0, s * .745], { sol: 1, vers: [[0, 1, 0], [d, 0, 0]], axe: [0, 1, 0] }))); }
const poseCales = (k, t) => [-1, 1].forEach(s => [-1, 1].forEach((d, i) => k.arrive(`cale${s}${d}`, t + i * .25, { z: s * .35 })));
function cric(h, x = 1.12, { nom = 'cric', cote = 0, ar = 0 } = {}) { // cric rouleur : le bras suit la hauteur demandée
  const bras = group(organe('o_bras')), n = [organe('o_cric'), group(cyl(.011, .62, 'x', -.31, 0, 0, M.steel), cyl(.015, .13, 'x', -.60, 0, 0, M.rubber))]; n[1].rotation.z = -.75; n[1].position.set(-.425, .095, 0);
  const a = h.outil(nom, n, [x, 0, cote ? -.6 : 0], { sol: 1, vers: [[0, 1, 0], cote ? [0, 0, 1] : [ar ? 1 : -1, 0, 0]] }), p = new THREE.Group(); p.position.set(.34, .088, 0); bras.position.set(.34, -.088, 0); const q = group(bras); p.add(q); a.n.add(p); p.position.x = -.34; bras.traverse(o => { if (o.isMesh) o.castShadow = true; });
  a.regle = (e, w) => { const t = Math.asin(clamp((.143 + e.h - .143) / .34, 0, .97)); q.rotation.z = t; w.position[cote ? 'z' : 'x'] += (cote || ar ? .34 : -.34) * (1 - Math.cos(t)); }; return a;
}
function chandelles(h, x = .80) { [-1, 1].forEach(s => { h.outil(`ch${s}`, organe('o_chandelle'), [x, 0, s * .585], { sol: 1 }); h.outil(`co${s}`, organe('o_colonne'), [x, .235, s * .585], { sol: 1 }); }); }
const HAUT = (x, y, a = LEVAGE) => leve(x, y, 0, a)[1];
const leverVoiture = (k, t = 0) => { // cric à l'avant, chandelles sous les bas de caisse
  const g = HAUT(1.12, .165, LEVAGE + .012) - .143, m = HAUT(1.12, .165) - .143; k.arrive('cric', t, { x: .75 }, 1.1); k('cric', t + 1.2, t + 3.4, { h: g }); k('auto', t + 1.35, t + 3.4, { rz: LEVAGE + .012 });
  [-1, 1].forEach(s => { k.arrive(`ch${s}`, t + 3.5, { z: s * .5 }); k.arrive(`co${s}`, t + 3.5, { z: s * .5 }); k(`co${s}`, t + 4.4, t + 5, { y: HAUT(.80, .172) - .235 }); }); k('auto', t + 5.1, t + 5.7, { rz: LEVAGE }); k('cric', t + 5.1, t + 5.7, { h: m });
};
const baisserVoiture = (k, t = 0) => {
  const g = HAUT(1.12, .165, LEVAGE + .012) - .143; k('cric', t, t + .6, { h: g }); k('auto', t, t + .6, { rz: LEVAGE + .012 }); [-1, 1].forEach(s => { k(`co${s}`, t + .6, t + 1, { y: 0 }); k.part(`ch${s}`, t + 1.1, { z: s * .5 }); k.part(`co${s}`, t + 1.1, { z: s * .5 }); });
  k('cric', t + 2, t + 4, { h: 0 }); k('auto', t + 2, t + 3.9, { rz: 0 }); k.part('cric', t + 4.1, { x: .75 });
};
// roue avant gauche séparée des trois autres, enjoliveur et écrous démontables
const OUT = -.745, ECROUS = [0, 2, 1, 3].map(i => i * Math.PI / 2 + Math.PI / 4);
function moyeuRoue() { // jante nue sous l'enjoliveur, et ses écrous
  const disque = lathe([[.027, .012], [.066, .012], [.074, -.004], [.092, -.034], [.12, -.040], [.15, -.026], [.176, -.006], [.186, -.012]], 'z', 0, 0, 0, both(M.alu), 60), trous = rep(8, i => { const a = i * Math.PI / 4 + .39; return cyl(.0145, .003, 'z', .128 * Math.cos(a), .128 * Math.sin(a), -.0385, M.gloss); });
  const nuts = i => { const o = group(organe('p_ecrou')); o.rotation.y = Math.PI; o.position.set(.05 * Math.cos(ECROUS[i]), .05 * Math.sin(ECROUS[i]), .008); return o; };
  return { disque, trous, nuts };
}
function roueAvant(h, tout = false) {
  const { disque, trous, nuts } = moyeuRoue();
  h.cache.add('roues'); const R = BUILD.roues().children.slice(), av = R[0], n = av.children.length, enjo = av.children.slice(n - 11, n - 1), reste = av.children.filter(o => !enjo.includes(o)); h.piece('roues3', R.slice(1));
  const fond = reste.filter(o => o.material !== both(M.dark));
  if (!tout) h.ajoute('secours', [...fond, disque, ...trous].map(o => { const q = o.clone(); q.geometry = o.geometry.clone(); return q; }), [1.285, .3107, OUT], { init: { o: 0 } });
  h.ajoute('roue', [fond, disque, trous, tout ? [enjo, rep(4, nuts)] : []], [1.285, .3107, OUT]); if (tout) return;
  h.ajoute('enjo', enjo, [1.285, .3107, OUT]); rep(4, i => h.ajoute(`ecrou${i}`, organe('p_ecrou'), [1.285 + .05 * Math.cos(ECROUS[i]), .3107 + .05 * Math.sin(ECROUS[i]), OUT + .008], { vers: [[0, 1, 0], [-1, 0, 0]], axe: [0, 0, -1] }));
}

const SOUS = { cache: ['roues', 'ligne', 'cardans', 'freins', 'capteursroue'], sans: ['cric', 'ch1', 'co1'], nu: 1 };
const VUE_MOTEUR = [[3.15, 2.05, -.35], [1.42, .72, -.05]], OUTILS_LEV = ['Cric rouleur et 2 chandelles', '4 cales de roue'];
const RECYCLE = "se rapporte en déchetterie ou chez le vendeur, jamais à la poubelle.";

/* ---------- les guides ---------- */
const GUIDES = [
  {
    id: 'batterie', n: 'Changer la batterie', duree: '30 min', niveau: 'Facile', p: ['batterie', 'cableneg', 'fusibleprincipal'], op: 1, capot: 1, cam: VUE_MOTEUR, src: ['gb'],
    t: "On débranche le moins en premier et on le rebranche en dernier. C'est ce qui évite le court-circuit.",
    outils: ['Clé de 10', 'Gants et lunettes', 'Brosse métallique ou papier abrasif'], pieces: ['Batterie 12 V de mêmes dimensions, même côté de borne +', 'Modèle prévu pour le Stop & Start si votre voiture en est équipée'],
    avant: "Ne posez aucun outil à cheval sur les deux bornes. L'acide brûle la peau et les yeux : gardez la batterie droite.",
    cache: ['batterie', 'cableneg', 'fusibleprincipal'],
    scene(h) {
      const etiq = () => placer(mesh(new THREE.PlaneGeometry(.13, .065), LABEL.batterie), 1.7057, .70, -.37, Math.PI / 2);
      h.piece('socle', morceau('batterie', 4)); h.piece('bat', [morceau('batterie', 0, 1), organe('b_bornes'), etiq()], [1.59, .70, -.37]);
      h.piece('neuve', [peint(morceau('batterie', 0, 1), m => { const n = m.clone(); n.color.copy(col('#38506b')); return n; }), organe('b_bornes'), etiq()], [1.59, .70, -.37], { init: { o: 0 } });
      h.piece('bride', organe('b_bride'), [1.59, .79, -.37]); h.piece('moins', [organe('b_moins'), organe('cableneg')], [1.44, .62, -.25]); h.piece('plus', [morceau('batterie', 3), organe('fusibleprincipal')], [1.69, .79, -.26]);
      const V1 = [[0, 0, 1], [0, 1, 0]]; h.outil('clem', organe('o_cle'), [1.487, .795, -.294], { vers: V1 }); h.outil('clep', organe('o_cle'), [1.693, .795, -.294], { vers: V1 }); h.outil('cleb', organe('o_cle'), [1.59, .8035, -.471], { vers: [[0, 1, 0], [.72, 0, .69]] }); h.outil('clec', organe('o_cle'), [1.59, .8035, -.292], { vers: [[0, 1, 0], [.8, 0, .6]] });
    },
    etapes: [
      { t: 'Coupez tout', d: "Contact coupé, clé hors de la voiture, phares et radio éteints. Ouvrez le capot. Notez vos stations de radio : les réglages peuvent être perdus.", cam: VUE_MOTEUR, noms: { bat: 'Batterie' }, joue: k => k('bat', 0, 1.2, {}) },
      { t: 'Débranchez le moins (−)', d: "Desserrez l'écrou de la cosse noire et soulevez-la. Écartez-la pour qu'elle ne retombe pas sur la borne.", o: ['Clé de 10'], alerte: 'Toujours le moins en premier.', cam: [[2.15, 1.5, .25], [1.52, .78, -.32]], noms: { moins: 'Borne − en premier' }, signes: [['va', [1.508, .83, -.32], [0, 1, 0], .10]],
        joue: k => { k.arrive('clem', 0, { y: .12 }); k.manie('clem', .9, 2.1, .7); k.part('clem', 3.1, { y: .14 }); k('moins', 3.8, 4.6, { y: .055 }); k('moins', 4.5, 5.3, { x: -.05, z: .07 }); } },
      { t: 'Débranchez le plus (+)', d: "Relevez le cache rouge, desserrez l'écrou, puis dégagez la cosse avec le boîtier à fusibles qu'elle porte.", o: ['Clé de 10'], cam: [[2.3, 1.45, .2], [1.66, .78, -.30]], noms: { plus: 'Borne +' }, signes: [['va', [1.69, .84, -.28], [0, 1, 0], .10]],
        joue: k => { k.arrive('clep', 0, { y: .12 }); k.manie('clep', .9, 2.1, -.7); k.part('clep', 3.1, { y: .14 }); k('plus', 3.8, 4.6, { y: .055 }); k('plus', 4.5, 5.2, { z: .085, x: .03 }); } },
      { t: 'Retirez la bride', d: "Desserrez les deux écrous. Décrochez la tige avant du bac et sortez la barre.", o: ['Clé de 10'], cam: [[2.12, 1.72, -.62], [1.60, .77, -.38]], noms: { bride: 'Bride de maintien' },
        joue: k => { k.arrive('clec', 0, { y: .1 }); k.manie('clec', .8, 1.6, .7, 2); k.part('clec', 2.4, { y: .1 }, .6); k.arrive('cleb', 2.6, { y: .1 }); k.manie('cleb', 3.4, 1.6, .7, 2); k.part('cleb', 5, { y: .1 }, .6); k('bride', 5.6, 6.6, { y: .24 }); k('bride', 6.5, 7.3, { x: .32, z: .1 }); k('bride', 7, 7.3, { o: 0 }); } },
      { t: 'Sortez la batterie', d: "Soulevez-la bien droite, à deux mains, le dos droit. Elle est lourde et contient de l'acide.", alerte: "Une batterie usée " + RECYCLE, cam: [[3.0, 1.75, -1.0], [1.6, .85, -.38]], noms: { bat: 'Ancienne batterie' }, signes: [['va', [1.59, .84, -.37], [0, 1, 0], .22]], joue: k => { k('bat', .3, 2.3, { y: .42 }); k('bat', 2.2, 3.6, { x: .55, z: -.25 }); k('bat', 3.3, 3.6, { o: 0 }); } },
      { t: 'Posez la neuve', d: "Brossez les cosses et essuyez le bac. Descendez la batterie neuve, le plus du même côté qu'avant.", cam: [[2.7, 1.7, -.75], [1.6, .82, -.37]], noms: { neuve: 'Batterie neuve' }, joue: k => { k('neuve', 0, 0, { x: .5, y: .42, z: -.2 }); k('neuve', 0, .3, { o: 1 }); k('neuve', .2, 1.6, { x: 0, z: 0 }); k('neuve', 1.6, 3.4, { y: 0 }); } },
      { t: 'Remettez la bride', d: "Accrochez les tiges puis serrez les deux écrous. La batterie ne doit plus bouger, sans que la barre plie.", o: ['Clé de 10'], cam: [[2.12, 1.72, -.62], [1.60, .77, -.38]], joue: k => { k('bride', 0, .3, { o: 1 }); k('bride', .1, 1, { x: 0, z: 0 }); k('bride', 1, 2, { y: 0 }); k.arrive('clec', 2, { y: .1 }, .6); k.manie('clec', 2.7, 1.4, -.7, 2); k.part('clec', 4.1, { y: .1 }, .5); k.arrive('cleb', 4.3, { y: .1 }, .6); k.manie('cleb', 5, 1.4, -.7, 2); k.part('cleb', 6.4, { y: .1 }, .5); } },
      { t: 'Rebranchez : plus, puis moins', d: "Branchez d'abord la cosse +, serrez, rabattez le cache rouge. Terminez par la cosse −. Une petite étincelle au contact est normale.", o: ['Clé de 10'], cam: [[2.35, 1.6, .15], [1.59, .78, -.32]], noms: { plus: '1. Le plus', moins: '2. Le moins' },
        joue: k => { k('plus', 0, .8, { z: 0, x: 0 }); k('plus', .8, 1.4, { y: 0 }); k.arrive('clep', 1.4, { y: .12 }, .6); k.manie('clep', 2.1, 1.4, .7, 2); k.part('clep', 3.5, { y: .12 }, .6); k('moins', 4.1, 4.8, { x: 0, z: 0 }); k('moins', 4.8, 5.4, { y: 0 }); k.arrive('clem', 5.4, { y: .12 }, .6); k.manie('clem', 6.1, 1.4, -.7, 2); k.part('clem', 7.5, { y: .12 }, .6); } },
      { t: 'Contrôlez', d: "Refermez le capot et démarrez. Réglez l'heure et la radio. Si une vitre ne remonte plus toute seule, la notice explique comment la réinitialiser. Le Stop & Start peut rester inactif quelque temps.", capot: 0, cam: [[4.3, 1.8, -3.6], [.5, .65, 0]] },
    ],
  },
  {
    id: 'vidange', n: "Vidanger l'huile et changer le filtre", duree: '1 h', niveau: 'Moyen', p: ['carterhuile', 'filtrehuile', 'bouchonhuile', 'jaugehuile'], op: 1, capot: 1, cam: VUE_MOTEUR, src: ['cl', 'nr', 'at', 'tv', 'gv'],
    t: "3,6 litres d'huile 0W-20 et une cartouche neuve. Comptez une demi-heure de plus la première fois.",
    outils: ['Clé de 14 (taille relevée sur le moteur 1NZ-FE : vérifiez sur le vôtre)', 'Clé cloche pour filtre à huile', 'Clé dynamométrique', 'Bac de 5 L et entonnoir', ...OUTILS_LEV], pieces: ['Huile SAE 0W-20 : 3,6 L avec filtre', 'Filtre à huile et son joint torique', 'Rondelle neuve pour le bouchon de vidange'],
    avant: "Ne passez jamais sous une voiture tenue par le seul cric. L'huile sort chaude : portez des gants.", valeurs: [['Huile avec filtre', '3,6 L', 'cl'], ['Bouchon de vidange', '30 N·m', 'at'], ['Boîtier de filtre', '25 N·m', 'at']],
    cache: ['bouchonhuile', 'jaugehuile', 'filtrehuile', 'carterhuile'],
    scene(h) {
      cales(h); cric(h); chandelles(h); const F = [1.50, .264, .37], B = [1.3555, .225, .2], bas = [[0, -1, 0], [-.35, 0, .94]];
      { const g = BUILD.carterhuile(); g.children.slice().forEach(o => { const b = new THREE.Box3().setFromObject(o); if (b.max.x < 1.372 && b.max.y < .26) g.remove(o); }); h.piece('carter', [g]); }
      h.outil('bouchon', organe('p_bouchon'), B, { init: { o: 1 }, axe: [-1, 0, 0] }); h.outil('rondelle', organe('p_rondelle'), [B[0] + .0012, B[1], B[2]], { init: { o: 1 }, axe: [-1, 0, 0] });
      h.outil('cle14', peint(organe('o_cle'), m => m), [B[0] - .004, B[1], B[2]], { vers: [[-1, 0, 0], [0, -.35, .94]], init: { o: 0, s: 1.45 } }); h.outil('dyna', outilDouille({ ech: 1.5, dyna: 1 }), [B[0] - .003, B[1], B[2]], { vers: [[-1, 0, 0], [0, -.2, .98]] });
      h.piece('tete', morceau('filtrehuile', 2, 3)); const boit = morceau('filtrehuile', 0), [haut] = tranche(boit[0], [[0, -1, 0, .2585]]); h.piece('boitier', [haut], F, { double: 1, axe: [0, 1, 0] }); h.ajoute('joint', organe('p_torique'), [0, .001, 0], { parent: 'boitier', init: { o: 1 } });
      h.ajoute('vieille', peint(organe('p_cartouche'), SALE), [0, -.014, 0], { parent: 'boitier' }); h.ajoute('cartouche', organe('p_cartouche'), [0, -.014, 0], { parent: 'boitier', init: { o: 0 } });
      const outF = (n, d) => { const g = group(organe(d ? 'o_dyna' : 'o_cliquet')), r = group(organe('o_rallonge')); r.position.y = .030; g.position.y = .180; h.outil(n, [(() => { const q = group(organe('o_cloche')); q.rotation.x = Math.PI; return q; })(), r, g], [F[0], .2225, F[2]], { vers: bas }); }; outF('cloche', 0); outF('clocheD', 1);
      const P = leve(...B), Q = leve(...F); h.outil('bac', organe('o_bac'), [P[0] - .05, 0, P[2]], { sol: 1 }); h.outil('bain', cyl(.168, .004, 'y', 0, 0, 0, USEE, .168, 48), [P[0] - .05, .012, P[2]], { sol: 1 }); h.outil('filet', hose([[0, 0, 0], [-.045, -.02, 0], [-.07, -.12, 0], [-.075, -P[1] + .02, 0]], t => .0062 - t * .002, USEE, 40, 10), [P[0] - .008, P[1], P[2]], { sol: 1 });
      h.outil('gouttes', rep(5, i => ball(.004, .01 * Math.cos(i * 2), -.05 - i * .07, .01 * Math.sin(i * 2), USEE)), [Q[0], Q[1] - .1, Q[2]], { sol: 1 }); h.Q = Q; h.P = P;
      h.ajoute('goulot', organe('p_goulot'), LIEU.huile); h.outil('remp', organe('p_remplissage'), LIEU.huile, { init: { o: 1 } }); h.piece('tube', BUILD.jaugehuile().children.slice(1)); h.outil('jauge', organe('o_jauge'), LIEU.jauge, { init: { o: 1 } });
      h.outil('entonnoir', organe('o_entonnoir'), [1.43, .915, .378]); h.outil('bidon', [bidon('#d9dee2'), group(cyl(.0001, .0001, 'y', 0, 0, 0, M.white))], [1.385, 1.10, .378], { ...verse, axe: [0, 0, 1] }); h.outil('coule', filet(.0055, .13, HUILE), [1.43, 1.085, .378]); h.outil('film', box(.0062, .05, .0022, 0, -.345, 0, HUILE, .0005), LIEU.jauge, { init: { o: 0 } });
    },
    etapes: [
      { t: 'Préparez la voiture', d: "Faites tourner le moteur quelques minutes : l'huile tiède coule mieux. Garez-vous sur un sol plat et dur, coupez le contact, serrez le frein à main, engagez la première et calez les roues arrière.", capot: 0, o: ['4 cales de roue'], cam: [[-3.4, 1.3, -3.6], [-.4, .5, 0]], noms: { 'cale-1-1': 'Cales' }, joue: k => poseCales(k, .2) },
      { t: 'Ouvrez le bouchon de remplissage', d: "Capot ouvert, dévissez le bouchon d'huile sur le moteur et tirez un peu la jauge. L'air entre et l'huile se vide mieux.", capot: 1, cam: [[2.55, 1.65, .75], [1.46, .82, .22]], noms: { remp: "Bouchon d'huile", jauge: 'Jauge' }, signes: [['tour', [1.43, .885, .378], [0, 1, 0], .045]],
        joue: k => { k('remp', .3, 1.8, { a: 4.7, y: .012 }); k('remp', 1.8, 2.7, { y: .16 }); k('remp', 2.5, 3.2, { x: -.02, z: .28 }); k('remp', 2.9, 3.2, { o: 0 }); k('jauge', 2.4, 3.2, { y: .05 }); } },
      { t: "Levez l'avant et posez les chandelles", d: "Levez au point prévu par la notice, placez une chandelle de chaque côté sous les renforts du bas de caisse, puis reposez la voiture dessus. Poussez-la : rien ne doit bouger.", o: OUTILS_LEV, alerte: 'Le cric lève, les chandelles portent. Jamais le corps sous le cric seul.', cam: [[3.2, .95, -4.1], [.65, .45, 0]], noms: { cric: 'Cric', 'ch-1': 'Chandelle' }, joue: k => leverVoiture(k) },
      { t: "Laissez couler l'huile", d: "Glissez le bac sous le carter. Débloquez le bouchon dans le sens inverse des aiguilles d'une montre, finissez à la main et écartez-vous. Attendez que l'huile ne fasse plus que goutter.", o: ['Clé de 14', 'Bac'], alerte: "L'huile est chaude.", op: .1, ...SOUS, cam: [[.42, .30, 1.35], [1.29, .34, .2]], noms: { bouchon: 'Bouchon de vidange', bac: 'Bac' },
        joue: k => { k.arrive('bac', 0, { z: .7 }); k('bain', .8, .8, { o: 1 }); k.arrive('cle14', .8, { x: -.1 }); k.manie('cle14', 1.6, 1.8, .6, 2); k('bouchon', 1.7, 3.4, { a: 5 }); k.part('cle14', 3.4, { x: -.12 }, .5); k('bouchon', 3.8, 4.6, { a: 11, x: -.019 }); k('bouchon', 4.6, 5.1, { x: -.05, z: .12, y: -.03 }); k('rondelle', 4.6, 5.1, { x: -.05, z: .12, y: -.03 }); k('filet', 4.6, 4.9, { o: 1 }); k('bain', 4.9, 9, { y: .042 }); k('filet', 8.4, 9.2, { o: 0 }); } },
      { t: 'Remettez le bouchon', d: "Essuyez le bouchon et sa portée. Montez une rondelle neuve, vissez à la main, puis serrez à la clé dynamométrique.", couple: '30 N·m', o: ['Clé dynamométrique', 'Rondelle neuve'], op: .1, ...SOUS, cam: [[.62, .42, 1.05], [1.31, .47, .2]], noms: { rondelle: 'Rondelle neuve', dyna: '30 N·m' }, signes: [['tour', [1.30, .225, .2], [-1, 0, 0], .05, -1]],
        joue: k => { k('rondelle', 0, .9, { x: 0, y: 0, z: 0 }); k('bouchon', .5, 1.4, { x: -.019, y: 0, z: 0 }); k('bouchon', 1.4, 2.8, { x: 0, a: 0 }); k.arrive('dyna', 2.9, { x: -.15 }); k.manie('dyna', 3.8, 1.8, -.5, 2); k.part('dyna', 5.8, { x: -.18 }, .6); } },
      { t: 'Dévissez le boîtier du filtre', d: "Avancez le bac sous le filtre. Coiffez le boîtier avec la clé cloche et dévissez-le. Il reste de l'huile dedans : descendez-le bien droit.", o: ['Clé cloche', 'Bac'], op: .1, ...SOUS, cam: [[2.15, .22, 1.35], [1.48, .42, .36]], noms: { boitier: 'Boîtier du filtre' }, signes: [['tour', [1.50, .16, .37], [0, -1, 0], .06]],
        joue: (k, h) => { const d = { x: h.Q[0] - h.P[0] + .05, z: h.Q[2] - h.P[2] }; k('bac', 0, .8, d); k('bain', 0, .8, d); k.arrive('cloche', .6, { y: -.12 }); k.manie('cloche', 1.5, 2, .7, 3); k('boitier', 1.5, 3.4, { a: -5 }); k.part('cloche', 3.4, { y: -.14 }, .6); k('boitier', 3.8, 5, { a: -9, y: -.03 }); k('boitier', 5, 5.9, { y: -.115 }); k('gouttes', 4.6, 4.7, { o: 1 }); k('gouttes', 4.7, 5.9, { y: -.12 }); k('gouttes', 5.8, 6, { o: 0 }); } },
      { t: 'Changez la cartouche et le joint', d: "Sortez la vieille cartouche et le joint torique. Essuyez le boîtier. Posez le joint neuf dans sa gorge, huilez-le du bout du doigt, puis mettez la cartouche neuve.", o: ['Filtre et joint neufs'], op: .1, ...SOUS, cam: [[2.0, .52, .95], [1.47, .47, .36]], noms: { cartouche: 'Cartouche neuve', vieille: 'Ancienne', joint: 'Joint torique' },
        joue: k => { k('vieille', .2, 1, { y: .055 }); k('vieille', 1, 2, { x: .12, z: .2 }); k('vieille', 1.8, 2, { o: 0 }); k('joint', 1.4, 2, { y: .02 }); k('joint', 2, 2.7, { x: .1, z: .18 }); k('joint', 2.5, 2.7, { o: 0 }); k('joint', 2.9, 2.9, { x: .1, z: .18, y: .03 }); k('joint', 2.9, 3.2, { o: 1 }); k('joint', 3.1, 3.9, { x: 0, z: 0 }); k('joint', 3.9, 4.3, { y: 0 }); k('cartouche', 4.2, 4.2, { x: .12, y: .055, z: .2 }); k('cartouche', 4.2, 4.5, { o: 1 }); k('cartouche', 4.4, 5.3, { x: 0, z: 0 }); k('cartouche', 5.3, 6, { y: 0 }); } },
      { t: 'Refermez le filtre', d: "Vissez le boîtier à la main sans forcer, puis serrez au couple. Trop serré, il se fend.", couple: '25 N·m', o: ['Clé cloche', 'Clé dynamométrique'], op: .1, ...SOUS, cam: [[2.15, .22, 1.35], [1.48, .42, .36]], noms: { clocheD: '25 N·m' }, signes: [['tour', [1.50, .16, .37], [0, -1, 0], .06, -1]],
        joue: k => { k('boitier', 0, .9, { y: -.03 }); k('boitier', .9, 2.6, { y: 0, a: 0 }); k.arrive('clocheD', 2.6, { y: -.12 }); k.manie('clocheD', 3.5, 1.8, -.5, 2); k.part('clocheD', 5.4, { y: -.14 }, .6); k.part('bac', 5.6, { z: 1.1 }); k.part('bain', 5.6, { z: 1.1 }); } },
      { t: 'Reposez la voiture', d: "Vérifiez que rien ne traîne dessous. Levez un peu, retirez les chandelles, descendez doucement. Ne démarrez pas encore : le moteur est vide.", cam: [[3.2, .95, -4.1], [.65, .45, 0]], joue: k => baisserVoiture(k) },
      { t: "Versez l'huile neuve", d: "Versez environ 3 litres, attendez une minute, puis complétez peu à peu en contrôlant à la jauge. Total avec filtre : 3,6 litres.", couple: '3,6 L', o: ['Entonnoir', 'Huile 0W-20'], capot: 1, cam: [[2.75, 1.75, 1.0], [1.43, .98, .33]], noms: { bidon: 'Huile 0W-20' },
        joue: k => { k.arrive('entonnoir', 0, { y: .2 }); k.arrive('bidon', .7, { x: .1, y: .2 }); k('bidon', 1.6, 2.8, { a: -1.95 }); k('coule', 2.7, 2.9, { o: 1 }); k('coule', 5.6, 5.8, { o: 0 }); k('bidon', 5.7, 6.7, { a: 0 }); k.part('bidon', 6.7, { x: .1, y: .2 }, .7); k.part('entonnoir', 7.1, { y: .2 }, .7); } },
      { t: 'Contrôlez le niveau', d: "Sortez la jauge, essuyez-la, replongez-la à fond, ressortez-la. Le niveau doit être entre les deux repères, sans dépasser le repère haut. Remettez le bouchon.", capot: 1, cam: [[2.12, 1.02, -.10], [1.622, .885, .046]], points: [[[1.622, .884, .046], 'Maxi'], [[1.622, .848, .046], 'Mini']],
        joue: k => { k('jauge', 0, .8, { y: 0 }); k('film', 1.1, 1.1, { o: 1 }); k('jauge', 1.1, 2.4, { y: .42 }); k('film', 1.1, 2.4, { y: .42 }); k('remp', 2.4, 2.4, { x: 0, z: 0, y: .16 }); k('remp', 2.4, 2.7, { o: 1 }); k('remp', 2.7, 3.4, { y: .012 }); k('remp', 3.4, 4.4, { y: 0, a: 0 }); } },
      { t: 'Démarrez et vérifiez', d: "Laissez tourner le moteur jusqu'à l'extinction du voyant d'huile, puis coupez. Cherchez une fuite sous la voiture, attendez quelques minutes et recontrôlez le niveau. Remettez le rappel d'entretien à zéro selon la notice.", alerte: "L'huile usagée et le filtre : " + RECYCLE.replace('se rapporte', 'rapportez-les').replace(', jamais', ', jamais'), capot: 0, cam: [[4.4, 1.7, 3.6], [.5, .6, 0]], joue: k => { k('jauge', 0, .8, { y: 0 }); k('film', 0, .8, { y: 0 }); k('film', .8, .9, { o: 0 }); [-1, 1].forEach(s => [-1, 1].forEach(d => k.part(`cale${s}${d}`, .2, { z: s * .35 }))); } },
    ],
  },
  {
    id: 'air', n: 'Changer le filtre à air', duree: '10 min', niveau: 'Facile', p: ['filtreair'], op: 1, capot: 1, cam: VUE_MOTEUR, src: ['ga'],
    t: "Le plus simple des entretiens : deux attaches, un couvercle, un filtre.", outils: ['Aucun outil si le couvercle tient par des attaches', 'Tournevis si le vôtre est vissé', 'Chiffon'], pieces: ['Filtre à air pour Yaris 1.5 VVT-iE (2NR-FKE)'], avant: "Moteur coupé. Rien ne doit tomber dans le boîtier : ce qui y entre finit dans le moteur.",
    cache: ['filtreair'],
    scene(h) {
      const g = BUILD.filtreair(); g.updateMatrixWorld(true); const hauts = [], bas = [], vus = []; g.traverse(o => { if (o.isMesh) vus.push(o); });
      vus.forEach(o => { let q = o.geometry.clone().applyMatrix4(o.matrixWorld); if (!q.index) q.setIndex([...Array(q.attributes.position.count).keys()]); const b = new THREE.Box3().setFromBufferAttribute(q.attributes.position); if (b.max.x > 1.6 || b.max.y < .702) return bas.push(mesh(q, o.material)); if (b.min.y > .700) return hauts.push(mesh(q, o.material)); if (b.max.x - b.min.x < .1) return; const [a, c] = tranche(mesh(q, o.material), [[0, 1, 0, -.7035]]); hauts.push(a); bas.push(c); });
      h.piece('bas', bas, [0, 0, 0], { double: 1 }); h.piece('couvercle', hauts, [1.27, .7035, -.196], { double: 1 });
      const clip = x => h.piece(`clip${x}`, [box(.020, .034, .0035, x, .7035, -.4115, M.steel, .001), box(.020, .004, .012, x, .7195, -.4065, M.steel, .001), box(.012, .010, .004, x, .688, -.4140, M.steel, .001)], [x, .688, -.4115]); clip(1.215); clip(1.325);
      h.outil('vieux', peint(organe('p_filtreair'), SALE), [1.27, .7025, -.30], { init: { o: 1 } }); h.outil('neuf', organe('p_filtreair'), [1.27, .7025, -.30]);
    },
    etapes: [
      { t: 'Repérez le boîtier', d: "Moteur coupé, ouvrez le capot. Le boîtier noir est à gauche, derrière la batterie, relié à la prise d'air de la façade.", cam: VUE_MOTEUR, noms: { couvercle: 'Boîtier de filtre à air' }, joue: k => k('couvercle', 0, 1, {}) },
      { t: 'Ouvrez les attaches', d: "Faites basculer les deux attaches métalliques vers l'extérieur. Si votre couvercle est vissé, desserrez les vis sans les sortir.", fantome: ['ecm'], cam: [[1.72, 1.30, -.60], [1.28, .71, -.36]], noms: { 'clip1.215': 'Attache', 'clip1.325': 'Attache' }, joue: k => { k('clip1.215', .3, 1.1, { rx: -1.25 }); k('clip1.325', 1, 1.8, { rx: -1.25 }); } },
      { t: 'Soulevez le couvercle', d: "Levez-le côté attaches : il pivote sur le bord opposé. Ne tirez pas sur le tuyau ni sur le fil du débitmètre.", cam: [[1.95, 1.4, -.95], [1.27, .75, -.30]], signes: [['va', [1.27, .78, -.40], [0, 1, .25], .10]], joue: k => k('couvercle', .2, 1.8, { rx: .75, y: .012 }) },
      { t: "Sortez l'ancien filtre", d: "Tirez-le droit vers le haut et notez son sens. Essuyez le fond du boîtier avec un chiffon sec.", cam: [[1.9, 1.45, -1.0], [1.27, .78, -.32]], noms: { vieux: 'Ancien filtre' }, joue: k => { k('couvercle', 0, .4, { rx: 1.05 }); k('vieux', .4, .9, { y: .02, z: -.05 }); k('vieux', .9, 2.2, { y: .24, z: -.24 }); k('vieux', 2.1, 3, { x: .4, z: -.45 }); k('vieux', 2.7, 3, { o: 0 }); } },
      { t: 'Posez le filtre neuf', d: "Même sens que l'ancien, joint bien à plat dans sa rainure sur tout le tour.", cam: [[1.9, 1.45, -1.0], [1.27, .78, -.32]], noms: { neuf: 'Filtre neuf' }, joue: k => { k('neuf', 0, 0, { x: .35, y: .24, z: -.4 }); k('neuf', 0, .3, { o: 1 }); k('neuf', .2, 1.3, { x: 0, z: -.2 }); k('neuf', 1.3, 2.5, { y: .012, z: -.03 }); k('neuf', 2.5, 3, { y: 0, z: 0 }); } },
      { t: 'Refermez', d: "Rabattez le couvercle, vérifiez qu'il plaque partout, puis refermez les deux attaches. Un couvercle mal fermé laisse passer la poussière.", fantome: ['ecm'], cam: [[1.72, 1.30, -.60], [1.28, .71, -.36]], joue: k => { k('couvercle', .1, 1.6, { rx: 0, y: 0 }); k('clip1.215', 1.7, 2.4, { rx: 0 }); k('clip1.325', 2.2, 2.9, { rx: 0 }); } },
    ],
  },
  {
    id: 'habitacle', n: "Changer le filtre d'habitacle", duree: '10 min', niveau: 'Facile', p: ['pulseur'], op: 1, cam: [[-.05, 1.05, .30], [.70, .72, .43]], cab: 1, src: ['gh'],
    t: "Il nettoie l'air du chauffage et de la clim. On y accède par la boîte à gants, sans outil.", outils: ['Aucun'], pieces: ["Filtre d'habitacle pour Yaris III"], avant: 'Contact coupé, ventilation arrêtée.',
    cache: ['pulseur'],
    scene(h) {
      const plas = CAB[1]; let cible; h.cabine().traverse(o => { if (o.isMesh && o.material === plas && (!cible || o.geometry.attributes.position.count > cible.geometry.attributes.position.count)) cible = o; });
      const bord = (z1, y1, z2, y2) => { const dy = y2 - y1, dz = z2 - z1, l = Math.hypot(dy, dz); return [0, dz / l, -dy / l, (-dz * y1 + dy * z1) / l]; }; // demi-plan dans (z, y)
      const plans = [[0, -1, 0, .7675], [0, 1, 0, -.6125], bord(.6455, .6125, .6605, .7675).map(v => v), bord(.2145, .7675, .2555, .6125)], centre = [.66, .69, .43]; plans.forEach(p => { if (p[0] * centre[0] + p[1] * centre[1] + p[2] * centre[2] + p[3] < 0) p.forEach((v, i) => p[i] = -v); });
      const [porte, bords, reste] = decoupe(cible.geometry, plans, p => p.every(v => v[0] < .74 && v[2] > .15) && p[0][3] + p[1][3] + p[2][3] < -.6), vieux = cible.geometry, ajout = mesh(bords, plas); cible.geometry = reste; cible.parent.add(ajout); h.defait(() => { cible.geometry = vieux; ajout.parent.remove(ajout); reste.dispose(); bords.dispose(); });
      porte.computeBoundingBox(); const x0 = porte.boundingBox.min.x, noir = new THREE.MeshStandardMaterial({ color: col('#17191b'), roughness: .9, side: THREE.BackSide });
      { const c = new THREE.Mesh(new THREE.BoxGeometry(.40, .172, .455), noir); c.position.set(.875, .692, .4375); h.piece('creux', [c]); }
      const px = .655, bacG = [box(.115, .004, .36, .715, .628, .435, M.plastic, .002), [-1, 1].map(s => box(.115, .10, .004, .715, .676, .435 + s * .18, M.plastic, .002)), box(.004, .10, .36, .772, .676, .435, M.plastic, .002)];
      h.piece('porte', [mesh(porte, plas), bacG], [px, .616, .435], { double: 1 }); h.piece('bras', [box(.008, .008, .05, .735, .70, .642, M.dark, .002), cyl(.004, .08, 'x', .765, .70, .655, M.dark)], [.80, .70, .655]);
      h.piece('clim', [organe('p_clim')]); h.outil('trappe', organe('p_trappe'), [.7445, .735, .40], { init: { o: 1 }, axe: [0, 0, 1] });
      h.outil('vieux', peint(organe('p_filtrehab'), SALE), [.835, .735, .40], { init: { o: 1 } }); h.outil('neuf', organe('p_filtrehab'), [.835, .735, .40]);
    },
    etapes: [
      { t: 'Videz la boîte à gants', d: "Ouvrez-la et retirez tout ce qu'elle contient. Reculez le siège passager : vous serez mieux placé.", cab: 1, cam: [[-.12, 1.10, .22], [.70, .70, .43]], joue: k => k('porte', .4, 1.6, { rz: .55 }) },
      { t: 'Décrochez le bras de retenue', d: "Sur le côté droit, un petit bras freine l'ouverture. Faites-le glisser hors de son ergot.", cab: 1, cam: [[.12, 1.0, .30], [.72, .70, .56]], noms: { bras: 'Bras de retenue' }, joue: k => { k('bras', .3, 1.2, { z: .022 }); k('bras', 1.2, 2, { y: .03, x: .03 }); } },
      { t: 'Basculez la boîte à gants', d: "Pressez les deux flancs vers l'intérieur pour libérer les butées, puis descendez la boîte. Si les charnières du bas se déboîtent, elles se remettent en place.", cab: 1, cam: [[-.02, 1.08, .26], [.74, .69, .42]], noms: { porte: 'Boîte à gants' }, signes: [['va', [.56, .74, .20], [0, 0, 1], .07], ['va', [.56, .74, .67], [0, 0, -1], .07]], joue: k => { k('porte', .2, .8, { s: .97 }); k('porte', .8, 2.4, { rz: 1.72 }); k('porte', 2.2, 2.5, { s: 1 }); } },
      { t: 'Ouvrez la trappe du filtre', d: "Au fond, une trappe étroite. Pressez ses deux languettes, à gauche et à droite, et retirez-la.", cab: 1, cam: [[.36, .88, .33], [.80, .73, .40]], noms: { trappe: 'Trappe du filtre' }, joue: k => { k('trappe', .3, 1.1, { x: -.05 }); k('trappe', 1.1, 2, { x: -.16, y: -.02, z: -.16 }); k('trappe', 1.8, 2, { o: 0 }); } },
      { t: "Tirez l'ancien filtre", d: "Sortez-le bien à plat vers vous : des feuilles et de la poussière peuvent tomber. Notez le sens des flèches.", cab: 1, cam: [[.16, 1.0, .10], [.74, .73, .40]], noms: { vieux: 'Ancien filtre' }, signes: [['va', [.70, .735, .40], [-1, 0, 0], .12]], joue: k => { k('vieux', .3, 1.8, { x: -.25 }); k('vieux', 1.8, 2.6, { x: -.36, y: -.12, z: .12 }); k('vieux', 2.3, 2.6, { o: 0 }); } },
      { t: 'Glissez le filtre neuf', d: "Le repère UP vers le pare-brise. S'il porte une flèche de débit d'air, elle pointe vers le plancher.", cab: 1, cam: [[.16, 1.0, .10], [.74, .73, .40]], noms: { neuf: 'Filtre neuf' }, points: [[[.70, .78, .32], "Flèche d'air vers le bas"]], signes: [['va', [.62, .80, .50], [0, -1, 0], .07]], joue: k => { k('neuf', 0, 0, { x: -.36, y: .05, z: .05 }); k('neuf', 0, .3, { o: 1 }); k('neuf', .2, 1.1, { x: -.25, y: 0, z: 0 }); k('neuf', 1.1, 2.6, { x: 0 }); } },
      { t: 'Remontez', d: "Clipsez la trappe des deux côtés, relevez la boîte à gants en pressant ses flancs, raccrochez le bras. Mettez la ventilation : l'air doit sortir normalement.", cab: 1, cam: [[-.12, 1.10, .22], [.70, .70, .43]], joue: k => { k('trappe', 0, .3, { o: 1 }); k('trappe', .1, .9, { x: -.05, y: 0, z: 0 }); k('trappe', .9, 1.4, { x: 0 }); k('porte', 1.5, 2.9, { rz: .3 }); k('bras', 2.7, 3.4, { x: 0, y: 0, z: 0 }); k('porte', 3.5, 4.3, { rz: 0 }); } },
    ],
  },
  {
    id: 'bougies', n: 'Changer les bougies', duree: '1 h', niveau: 'Moyen', p: ['bougies', 'bobines'], op: 1, capot: 1, cam: VUE_MOTEUR, src: ['at', 'gs', 'nr'],
    t: "Quatre bougies, une bobine sur chacune. Travaillez cylindre par cylindre pour ne rien mélanger.", outils: ['Clé à cliquet, rallonge et douille de 10', 'Douille à bougie (14 mm sur le 1NR, moteur de la même famille : vérifiez)', 'Clé dynamométrique'], pieces: ['4 bougies Denso FC16HR-Q8'],
    avant: "Moteur froid : à chaud, on abîme le filetage de la culasse. Soufflez la poussière autour des bobines avant d'ouvrir.", valeurs: [['Bougie', 'Denso FC16HR-Q8', 'at'], ['Écartement', '0,7 à 0,8 mm', 'at'], ['Serrage', '20 N·m', 'at']],
    cache: ['cache', 'bobines', 'bougies'], fantome: ['couvreculasse', 'culasse'],
    scene(h) {
      const zc = E.z[0], lim = (E.z[0] + E.z[1]) / 2; h.piece('cache', [BUILD.cache()], [1.47, .8, .22]);
      const un = [], trois = []; organe('bobines').forEach(o => { const [a, b] = tranche(o, [[0, 0, 1, -lim]]); un.push(a); trois.push(b); }); h.piece('bob', un, [1.45, .8, zc]); h.piece('bobs', trois, [1.45, .8, .19]);
      h.piece('fiche', [box(.020, .017, .021, 1.517, .804, zc, M.conn, .003), hose([[1.527, .804, zc], [1.555, .802, zc], [1.575, .785, zc + .03], [1.58, .76, zc + .06]], .0045, M.rubber, 30, 8)], [1.51, .8, zc]);
      h.outil('vieille', peint(organe('p_bougie'), SALE), LIEU.bougie(zc), { init: { o: 1 } }); h.outil('neuve', organe('p_bougie'), LIEU.bougie(zc)); h.piece('vieilles', E.z.slice(1).map(z => { const g = group(peint(organe('p_bougie'), SALE)); g.position.set(...LIEU.bougie(z)); return g; }), [0, 0, 0]); h.piece('neuves', E.z.slice(1).map(z => { const g = group(organe('p_bougie')); g.position.set(...LIEU.bougie(z)); return g; }), [0, 0, 0], { init: { o: 0 } });
      h.outil('cle10', outilDouille({ rallonge: 0 }), [1.421, .803, zc], { vers: [[0, 1, 0], [-.6, 0, .8]] }); h.outil('cleb', outilDouille({ ech: 1.35, rallonge: 1 }), [1.45, .661, zc], { vers: [[0, 1, 0], [.5, 0, .86]] }); h.outil('dyna', outilDouille({ ech: 1.35, rallonge: 1, dyna: 1 }), [1.45, .661, zc], { vers: [[0, 1, 0], [.7, 0, .7]] });
    },
    etapes: [
      { t: 'Déposez le cache moteur', d: "Moteur froid et coupé. Retirez les fixations du cache, soulevez l'avant puis dégagez-le.", cam: [[2.75, 1.75, .5], [1.45, .8, .2]], noms: { cache: 'Cache moteur' }, joue: k => { k('cache', .2, 1.2, { y: .05, rz: .12 }); k('cache', 1.2, 2.6, { y: .34, x: .3 }); k('cache', 2.3, 2.7, { o: 0 }); } },
      { t: 'Débranchez la bobine', d: "Commencez par le cylindre 1, côté courroie. Pressez la languette du connecteur et tirez la fiche, jamais les fils.", cam: [[1.98, 1.35, .60], [1.48, .79, .34]], noms: { fiche: 'Connecteur' }, signes: [['va', [1.55, .82, .355], [1, 0, 0], .06]], joue: k => { k('fiche', .3, 1.2, { x: .035 }); k('fiche', 1.2, 1.9, { y: .02, z: .045 }); } },
      { t: 'Retirez la bobine', d: "Dévissez sa vis, tournez légèrement la bobine pour la décoller, puis tirez-la droit vers le haut.", o: ['Douille de 10', 'Clé à cliquet'], cam: [[2.05, 1.50, .62], [1.45, .82, .33]], noms: { bob: 'Bobine 1' }, joue: k => { k.arrive('cle10', 0, { y: .12 }); k.manie('cle10', .9, 1.6, .8, 2); k.part('cle10', 2.6, { y: .15 }, .6); k('bob', 3.1, 3.7, { ry: .3 }); k('bob', 3.6, 5, { y: .26 }); k('bob', 5, 5.8, { x: .2, z: .2 }); k('bob', 5.5, 5.8, { o: 0 }); } },
      { t: 'Dévissez la bougie', d: "Descendez la douille au fond du puits, bien droite. Débloquez, puis dévissez à la main. Regardez l'ancienne bougie : dépôts noirs ou blancs, électrode usée.", o: ['Douille à bougie', 'Rallonge'], cam: [[2.05, 1.40, .64], [1.45, .82, .33]], noms: { vieille: 'Bougie usée' }, signes: [['tour', [1.45, .90, .355], [0, 1, 0], .05]], joue: k => { k.arrive('cleb', 0, { y: .22 }); k.manie('cleb', 1, 2, .8, 3); k('vieille', 1, 3, { a: 7, y: .014 }); k('cleb', 3, 3.6, { y: .014 }); k('vieille', 3.6, 5, { y: .284 }); k('cleb', 3.6, 5, { y: .27 }); k('cleb', 5.1, 5.9, { y: .42 }); k('cleb', 5.6, 5.9, { o: 0 }); k('vieille', 6, 6.8, { x: .15, z: .2 }); k('vieille', 6.5, 6.8, { o: 0 }); } },
      { t: 'Montez la bougie neuve', d: "Ne touchez pas les électrodes. Vissez les premiers tours à la main : si ça force, ressortez et recommencez. Terminez à la clé dynamométrique.", couple: '20 N·m', o: ['Clé dynamométrique'], cam: [[2.05, 1.40, .64], [1.45, .82, .33]], noms: { neuve: 'Denso FC16HR-Q8', dyna: '20 N·m' }, signes: [['tour', [1.45, .90, .355], [0, 1, 0], .05, -1]], joue: k => { k('neuve', 0, 0, { x: .15, y: .28, z: .2 }); k('neuve', 0, .3, { o: 1 }); k('neuve', .2, 1, { x: 0, z: 0 }); k('neuve', 1, 2.2, { y: .014, }); k('neuve', 2.2, 3.4, { y: 0, a: -7 }); k.arrive('dyna', 3.3, { y: .25 }); k.manie('dyna', 4.3, 1.8, -.5, 2); k.part('dyna', 6.2, { y: .3 }, .7); } },
      { t: 'Remontez la bobine', d: "Enfoncez-la bien droite jusqu'en butée, remettez la vis sans trop serrer, puis rebranchez jusqu'au clic.", o: ['Douille de 10'], cam: [[2.05, 1.50, .62], [1.45, .82, .33]], joue: k => { k('bob', 0, .3, { o: 1 }); k('bob', .1, .9, { x: 0, z: 0 }); k('bob', .9, 2, { y: 0, ry: 0 }); k.arrive('cle10', 2, { y: .12 }, .6); k.manie('cle10', 2.7, 1.3, -.8, 2); k.part('cle10', 4.1, { y: .15 }, .6); k('fiche', 4.6, 5.1, { y: 0, z: 0 }); k('fiche', 5.1, 5.5, { x: 0 }); } },
      { t: 'Répétez sur les trois autres', d: "Un cylindre à la fois, dans le même ordre : fiche, vis, bobine, bougie. Ainsi chaque bobine retrouve sa place.", cam: [[2.3, 1.7, .60], [1.45, .85, .2]], joue: k => { k('bobs', .2, 1.3, { y: .30 }); k('vieilles', 1.2, 2.2, { y: .22 }); k('vieilles', 2, 2.3, { o: 0 }); k('neuves', 2.3, 2.3, { y: .22 }); k('neuves', 2.3, 2.6, { o: 1 }); k('neuves', 2.5, 3.5, { y: 0 }); k('bobs', 3.4, 4.6, { y: 0 }); } },
      { t: 'Refermez et démarrez', d: "Remettez le cache et démarrez. Le ralenti doit être régulier. S'il tremble ou si le voyant moteur s'allume, recontrôlez les connecteurs des bobines.", cam: [[2.9, 1.85, .4], [1.45, .8, .1]], joue: k => { k('cache', 0, .3, { o: 1 }); k('cache', .1, 1, { x: 0 }); k('cache', 1, 2, { y: 0, rz: 0 }); } },
    ],
  },
  {
    id: 'roue', n: 'Changer une roue', duree: '20 min', niveau: 'Facile', p: ['roues'], op: 1, cam: [[2.6, 1.0, -3.4], [1.0, .45, -.5]], src: ['at', 'ty'],
    t: "On débloque les écrous roue au sol, on lève ensuite. Le serrage final se fait aussi roue au sol.", outils: ['Cric de bord', 'Clé en croix ou démonte-roue', 'Clé dynamométrique', 'Cale'], pieces: ["Roue de secours, si votre voiture en a une. Beaucoup de Yaris n'ont qu'un kit de réparation"],
    avant: "Au bord d'une route : feux de détresse, gilet, triangle, passagers derrière la glissière. Sur autoroute, ne changez jamais une roue vous-même : appelez depuis une borne ou le 112.", valeurs: [['Écrous de roue', '103 N·m', 'at']],
    scene(h) {
      cales(h); roueAvant(h); const T = [[0, 1, 0], [-1, 0, 0]];
      h.outil('croix', organe('o_croix'), [0, 0, 0], { vers: T, axe: [0, 0, -1] }); h.act.croix.regle = (e, w) => { const q = [1.285 + .05 * Math.cos(ECROUS[Math.round(e.h)]), .3107 + .05 * Math.sin(ECROUS[Math.round(e.h)]), OUT - .008]; w.position.set(q[0] + e.x, q[1] + e.y, q[2] + e.z); };
      const d = group(outilDouille({ ech: 1.6, dyna: 1 })); h.outil('dyna', [d], [0, 0, 0], { vers: [[0, 0, -1], [1, 0, 0]], axe: [0, 0, -1] }); h.act.dyna.regle = h.act.croix.regle;
      const br = rep(4, i => group(box(.165, .018, .010, .0775, 0, 0, M.dark, .003))), vis = cyl(.007, 1, 'x', 0, 0, 0, M.steel), sel = box(.05, .014, .05, 0, 0, 0, M.dark, .004), pied = box(.12, .010, .08, 0, .005, 0, M.dark, .003), noeud = [-1, 1].map(() => cyl(.012, .05, 'z', 0, 0, 0, M.steel)), man = box(.10, .010, .010, 0, 0, 0, M.steel, .003);
      const a = h.outil('losange', [], [.80, 0, -.575], { sol: 1 }); a.n.add(...br, vis, sel, pied, ...noeud, man); a.n.traverse(o => { if (o.isMesh) o.castShadow = true; });
      a.regle = e => { const H_ = .150 + e.h, t = Math.asin(clamp((H_ - .03) / 2 / .155, .05, .99)), X = .155 * Math.cos(t), Y = .155 * Math.sin(t); br.forEach((b, i) => { const s = i & 1 ? -1 : 1, up = i > 1; b.position.set(0, up ? H_ - .012 : .016, (i & 1 ? .006 : -.006)); b.rotation.z = up ? -(s > 0 ? t : Math.PI - t) : (s > 0 ? t : Math.PI - t); }); noeud.forEach((n, i) => n.position.set((i ? 1 : -1) * X, .016 + Y, 0)); vis.scale.x = 1; vis.scale.set(1, 1, 1); vis.position.set(0, .016 + Y, 0); vis.scale.x = 2 * X + .05; man.position.set(-X - .07, .016 + Y, 0); sel.position.set(0, H_ - .004, 0); };
    },
    etapes: [
      { t: 'Mettez-vous en sécurité', d: "Sol plat et dur, contact coupé, frein à main serré, première engagée. Calez la roue opposée en diagonale : ici, l'arrière droite.", o: ['Cale'], cam: [[-3.2, 1.3, 3.3], [-.5, .45, .2]], noms: { 'cale1-1': 'Cale' }, joue: k => { k.arrive('cale1-1', .2, { z: .35 }); k.arrive('cale11', .5, { z: .35 }); } },
      { t: "Retirez l'enjoliveur", d: "S'il y en a un, tirez-le à deux mains ou faites levier avec un tournevis protégé d'un chiffon. Une jante alliage n'en a pas.", cam: [[2.35, .85, -2.5], [1.27, .32, -.75]], noms: { enjo: 'Enjoliveur' }, joue: k => { k('enjo', .3, 1.1, { z: -.10 }); k('enjo', 1.1, 2, { z: -.35, x: .35, y: -.05 }); k('enjo', 1.7, 2, { o: 0 }); } },
      { t: 'Débloquez les écrous, roue au sol', d: "Un demi-tour chacun, pas plus, dans le sens inverse des aiguilles d'une montre. Au sol, la roue ne tourne pas.", o: ['Clé en croix'], alerte: 'Avant de lever, jamais après.', cam: [[1.95, .75, -2.3], [1.27, .32, -.75]], signes: [['tour', [1.285, .311, -.86], [0, 0, -1], .10]],
        joue: k => { k.arrive('croix', 0, { z: -.2 }, .6); rep(4, i => { const t = .7 + i * 1.25; k('croix', t, t + .6, { a: 1.2 }); k(`ecrou${i}`, t, t + .6, { a: 1.2, z: -.001 }); if (i < 3) { k('croix', t + .6, t + .75, { z: -.05 }); k('croix', t + .76, t + .76, { h: i + 1, a: 0 }); k('croix', t + .8, t + 1.1, { z: 0 }); } }); k.part('croix', 5.4, { z: -.25 }, .6); } },
      { t: 'Placez le cric et levez', d: "Sous le renfort du bas de caisse, juste derrière la roue avant, à l'endroit indiqué par la notice. Levez jusqu'à ce que le pneu quitte le sol de quelques centimètres.", o: ['Cric de bord'], alerte: 'Aucune partie du corps sous la voiture.', cam: [[1.9, .55, -2.9], [.95, .32, -.6]], noms: { losange: 'Cric' }, signes: [['va', [.80, .30, -.75], [0, 1, 0], .14]], joue: k => { k.arrive('losange', 0, { z: -.4 }); k('losange', .9, 1.3, { h: .022 }); k('losange', 1.4, 3.6, { h: .150 }); k('auto', 1.4, 3.6, { rz: .03, rx: .052 }); } },
      { t: 'Déposez la roue', d: "Finissez de dévisser, gardez l'écrou du haut pour la fin. Tirez la roue vers vous et glissez-la à plat sous le bas de caisse : elle retiendra la voiture si le cric lâche.", cam: [[2.3, 1.0, -3.1], [.98, .34, -.72]], noms: { roue: 'Roue à changer' }, joue: k => { [3, 2, 0, 1].forEach((i, j) => { k(`ecrou${i}`, .1 + j * .45, .8 + j * .45, { a: 9, z: -.06 }); k(`ecrou${i}`, .8 + j * .45, 1.2 + j * .45, { z: -.16, y: -.1 }); k(`ecrou${i}`, 1 + j * .45, 1.2 + j * .45, { o: 0 }); }); k('roue', 2.8, 3.8, { z: -.35 }); k('roue', 3.8, 5, { x: -.93, y: -.33, rx: 1.52 }); k('roue', 5, 6, { z: .14 }); } },
      { t: 'Montez la roue de secours', d: "Alignez les trous sur les goujons, poussez la roue à fond et vissez les quatre écrous à la main, partie conique vers la roue, en croix.", cam: [[2.3, 1.0, -3.1], [.98, .34, -.72]], noms: { secours: 'Roue de secours' }, joue: k => { k('secours', 0, 0, { x: .1, z: -.5 }); k('secours', 0, .4, { o: 1 }); k('secours', .3, 1.2, { x: 0, z: -.2 }); k('secours', 1.2, 2, { z: 0 }); [0, 1, 2, 3].forEach((i, j) => { const t = 2 + j * .5; k(`ecrou${i}`, t, t, { z: -.12, y: 0, a: 8 }); k(`ecrou${i}`, t, t + .2, { o: 1 }); k(`ecrou${i}`, t + .1, t + .9, { z: 0, a: 0 }); }); } },
      { t: 'Redescendez et serrez en croix', d: "Sortez la roue glissée dessous, descendez la voiture, retirez le cric, puis serrez en passant d'un écrou à celui d'en face. Deux passages valent mieux qu'un.", couple: '103 N·m', o: ['Clé dynamométrique'], cam: [[1.95, .75, -2.3], [1.27, .32, -.75]], noms: { dyna: '103 N·m, en croix' }, signes: [['tour', [1.285, .311, -.86], [0, 0, -1], .10, -1]],
        joue: k => { k('roue', 0, .9, { z: -1.0 }); k('roue', .7, .9, { o: 0 }); k('losange', 1, 2.8, { h: .022 }); k('auto', 1, 2.8, { rz: 0, rx: 0 }); k.part('losange', 2.9, { z: -.4 }, .7); k.arrive('dyna', 3.3, { z: -.2 }, .6); rep(4, i => { const t = 4 + i * 1.2; k('dyna', t, t + .55, { a: -.6 }); if (i < 3) { k('dyna', t + .6, t + .75, { z: -.05 }); k('dyna', t + .76, t + .76, { h: i + 1, a: 0 }); k('dyna', t + .8, t + 1.1, { z: 0 }); } }); k.part('dyna', 8.4, { z: -.25 }, .6); } },
      { t: 'Vérifiez', d: "Contrôlez la pression (étiquette du montant de porte conducteur) et remettez l'enjoliveur. Une roue galette impose une vitesse réduite, inscrite dessus. Recontrôlez le serrage après quelques dizaines de kilomètres.", cam: [[3.2, 1.2, -3.3], [.8, .5, -.3]], joue: k => { k('enjo', 0, .3, { o: 1 }); k('enjo', .1, .9, { x: 0, y: 0, z: -.1 }); k('enjo', .9, 1.4, { z: 0 }); k.part('cale1-1', .4, { z: .35 }); k.part('cale11', .4, { z: .35 }); } },
    ],
  },
  {
    id: 'plaquettes', n: 'Changer les plaquettes avant', duree: '1 h 30', niveau: 'Difficile', p: ['freins'], op: 1, cam: [[2.6, 1.0, -3.4], [1.0, .45, -.5]], src: ['at', 'bk', 'gf'],
    t: "Les freins engagent votre sécurité. Si vous ne l'avez jamais fait, faites-vous accompagner ou confiez le travail à un garage.", outils: ['Clé de 14 pour les vis de l\'étrier', 'Serre-joint ou repousse-piston', 'Clé dynamométrique', 'Crochet ou fil de fer', 'Graisse pour freins', ...OUTILS_LEV], pieces: ["Jeu de 4 plaquettes avant, avec leurs ressorts et cales. Deux montages existent, disques de 280 ou 258 mm : mesurez le vôtre avant d'acheter", 'Liquide de frein DOT 4 pour un appoint éventuel'],
    avant: "Changez toujours les deux côtés du même essieu. Ne soufflez pas la poussière de frein, ne la respirez pas. Ni graisse ni doigts gras sur le disque et les garnitures.", valeurs: [['Vis de l\'étrier', '34 N·m', 'at'], ['Chape sur le moyeu', '107 N·m', 'at'], ['Écrous de roue', '103 N·m', 'at'], ['Plaquettes, mini', '1 mm', 'at'], ['Disque, mini', '20 mm', 'bk']],
    cache: ['freins'],
    scene(h) {
      cales(h); cric(h); chandelles(h); roueAvant(h, true); const g = BUILD.freins(); const L = g.children.slice(), gauche = L.find(o => o.position.z < 0 && Math.abs(o.position.x - FREIN.x) < .001); const tuyau = L.find(o => { const b = new THREE.Box3().setFromObject(o); return o !== gauche && o.isMesh && b.max.z < -.5 && b.min.x > 1; }); h.piece('autres', [L.filter(o => o !== gauche && o !== tuyau)]);
      const f = piecesFrein(-1), a = h.ajoute('repere', [], [FREIN.x, FREIN.y, -FREIN.z], { init: { rz: FREIN.a } }), P = { parent: 'repere' }, use = q => { q.children.slice(1).forEach(o => { o.scale.z = .25; o.material = SALE(o.material); }); return q; };
      h.ajoute('disque', f.disque, [0, 0, 0], P); h.ajoute('moyeu', f.moyeu, [0, 0, 0], P); h.ajoute('support', f.support, [0, 0, 0], P); h.ajoute('etrier', f.etrier, [0, 0, 0], P); h.ajoute('piston', f.piston, [0, 0, 0], P);
      const v = f.vis.map(o => o.children.slice()); f.vis.forEach((o, i) => { h.ajoute(`vis${i}`, v[i], [(i ? 1 : -1) * .069, .149, .060], { ...P, axe: [0, 0, 1] }); });
      const n = piecesFrein(-1), z = o => o.position.z; [['ve', use(f.pext)], ['vi', use(f.pint)], ['ne', n.pext], ['ni', n.pint]].forEach(([k, q], i) => { const p = z(q); q.position.z = 0; h.ajoute(k, [q], [0, 0, p], { ...P, init: { o: i < 2 ? 1 : 0 } }); });
      const cl = (nom, i) => h.outil(nom, outilDouille({ ech: 1.35 }), [(i ? 1 : -1) * .069, .149, .062], { ...P, vers: [[0, 0, 1], i ? [.3, .95, 0] : [-.3, .95, 0]] }); cl('cle0', 0); cl('cle1', 1);
      const dy = (nom, i) => h.outil(nom, outilDouille({ ech: 1.35, dyna: 1 }), [(i ? 1 : -1) * .069, .149, .062], { ...P, vers: [[0, 0, 1], i ? [.3, .95, 0] : [-.3, .95, 0]] }); dy('dyn0', 0); dy('dyn1', 1);
      { const fx = h.ajoute('flex', [], [0, 0, 0]), P0 = V(1.165, .345, -.628), Rp = h.act.repere, Et = h.act.etrier; let vu = null, m = null; // le flexible suit l'étrier
        fx.regle = () => { Rp.w.rotation.z = FREIN.a; Rp.w.updateMatrix(); Et.w.updateMatrix(); const p = P0.clone().applyMatrix4(Rp.w.matrix.clone().invert()).applyMatrix4(Et.w.matrix).applyMatrix4(Rp.w.matrix); if (vu && vu.distanceTo(p) < .0005) return; vu = p; if (m) { fx.w.remove(m); m.geometry.dispose(); } const q = p.clone().sub(P0); m = hose([p.toArray(), [1.195 + q.x * .55 - .02 * q.length(), .405 + q.y * .45, -.610 + q.z * .5], [1.208, .464, -.604], [1.190, .520, -.592], [1.14, .545, -.575]], .0055, M.rubber, 40, 10); m.castShadow = true; fx.w.add(m); }; }
      h.outil('serre', [organe('o_serre')], [0, .113, .008], { ...P }); h.outil('vis', [organe('o_vis')], [0, .113, -.018], { ...P, vers: [[0, 1, 0], [-1, 0, 0]], axe: [0, 0, 1] }); h.act.serre.n.rotation.y = Math.PI;
      h.outil('crochet', tube([[1.262, .690, -.58], [1.25, .70, -.60], [1.235, .69, -.61], [1.20, .60, -.63], [1.165, .52, -.645], [1.15, .50, -.655], [1.14, .515, -.66]], .0032, M.steel, 40), [0, 0, 0]);
    },
    etapes: [
      { t: 'Levez et déposez la roue', d: "Calez l'arrière, débloquez les écrous roue au sol, levez l'avant, posez sur chandelles, puis retirez la roue. Le guide « Changer une roue » détaille ces gestes.", o: OUTILS_LEV, alerte: 'Voiture sur chandelles, jamais sur le cric seul.', cam: [[2.9, 1.0, -3.7], [.75, .5, -.3]], joue: k => { poseCales(k, 0); leverVoiture(k, .8); k('roue', 6.6, 7.8, { z: -.5 }); k('roue', 7.6, 8.6, { x: .7, z: -.6 }); k('roue', 8.2, 8.6, { o: 0 }); } },
      { t: "Dévissez l'étrier", d: "Deux vis de 14 au dos de l'étrier, côté moteur. Retenez l'axe avec une clé plate s'il tourne avec la vis.", o: ['Clé de 14'], op: .1, sans: ['cric', 'ch-1', 'co-1'], cam: [[.62, .92, -1.28], [1.16, .54, -.66]], noms: { vis0: 'Vis 1', vis1: 'Vis 2', etrier: 'Étrier' }, joue: k => { [0, 1].forEach(i => { const t = i * 3; k.arrive(`cle${i}`, t, { z: .12 }, .7); k.manie(`cle${i}`, t + .8, 1.3, .7, 2); k(`vis${i}`, t + .8, t + 2.1, { a: 5, z: .008 }); k.part(`cle${i}`, t + 2.1, { z: .14 }, .5); k(`vis${i}`, t + 2.5, t + 3.1, { z: .07, a: 9 }); k(`vis${i}`, t + 2.9, t + 3.1, { o: 0 }); }); } },
      { t: "Dégagez et suspendez l'étrier", d: "Faites-le glisser hors du disque et accrochez-le au ressort de suspension.", alerte: "Ne laissez jamais l'étrier pendre à son flexible.", op: .1, sans: ['cric', 'ch-1', 'co-1'], cam: [[.55, 1.05, -1.75], [1.18, .66, -.68]], noms: { etrier: 'Étrier', crochet: 'Crochet' }, joue: k => { k('etrier', .3, 1.6, { y: .11 }); k('piston', .3, 1.6, { y: .11 }); k('crochet', 1.5, 1.8, { o: 1 }); k('etrier', 1.7, 3, { x: .15, y: .055, z: .035, rz: -.9 }); k('piston', 1.7, 3, { x: .15, y: .055, z: .035, rz: -.9 }); } },
      { t: 'Retirez les vieilles plaquettes', d: "Sortez les deux plaquettes et leurs ressorts en notant leur place. Mesurez le disque : sous 20 mm, il se remplace aussi, des deux côtés.", op: .1, sans: ['cric', 'ch-1', 'co-1'], cam: [[.72, .85, -1.45], [1.19, .56, -.68]], noms: { ve: 'Plaquettes usées', disque: 'Disque : 20 mm mini' }, joue: k => { k('ve', .3, 1.3, { y: .10, z: -.02 }); k('ve', 1.3, 2.2, { x: -.1, y: .2, z: -.15 }); k('ve', 1.9, 2.2, { o: 0 }); k('vi', 1.4, 2.4, { y: .10, z: .02 }); k('vi', 2.4, 3.3, { x: -.1, y: .22, z: -.05 }); k('vi', 3, 3.3, { o: 0 }); } },
      { t: 'Repoussez le piston', d: "Ouvrez le bocal de liquide de frein et surveillez-le : le niveau remonte. Appuyez une vieille plaquette sur le piston et repoussez-le lentement, bien droit, jusqu'au fond.", o: ['Serre-joint'], op: .1, sans: ['cric', 'ch-1', 'co-1'], cam: [[.66, .92, -1.30], [1.14, .56, -.66]], noms: { piston: 'Piston' }, joue: k => { k('crochet', 0, .3, { o: 0 }); k('etrier', .1, 1, { x: 0, y: .13, z: 0, rz: 0 }); k('piston', .1, 1, { x: 0, y: .13, z: -.012, rz: 0 }); k('serre', 1, 1, { y: .13 }); k('vis', 1, 1, { y: .13, z: -.03 }); k('serre', 1, 1.3, { o: 1 }); k('vis', 1, 1.3, { o: 1 }); k('vis', 1.4, 2, { z: -.012, a: 4 }); k('vis', 2, 4.4, { z: 0, a: 16 }); k('piston', 2, 4.4, { z: 0 }); k('serre', 4.7, 5, { o: 0 }); k('vis', 4.7, 5, { o: 0 }); } },
      { t: 'Posez les plaquettes neuves', d: "Nettoyez la chape à la brosse, montez les ressorts neufs. Un voile de graisse là où les pattes glissent, rien sur la garniture. La garniture regarde le disque.", o: ['Graisse pour freins'], op: .1, sans: ['cric', 'ch-1', 'co-1'], cam: [[.72, .85, -1.45], [1.19, .56, -.68]], noms: { ne: 'Plaquettes neuves' }, joue: k => { ['ni', 'ne'].forEach((n, i) => { const t = i * 1.5; k(n, t, t, { x: -.1, y: .22, z: -.1 }); k(n, t, t + .3, { o: 1 }); k(n, t + .2, t + 1, { x: 0, y: .10, z: 0 }); k(n, t + 1, t + 1.9, { y: 0 }); }); } },
      { t: "Remontez l'étrier", d: "Glissez-le sur les plaquettes sans pincer les soufflets ni vriller le flexible. Vissez les deux vis à la main, puis au couple.", couple: '34 N·m', o: ['Clé dynamométrique'], op: .1, sans: ['cric', 'ch-1', 'co-1'], cam: [[.62, .92, -1.28], [1.16, .54, -.66]], noms: { dyn0: '34 N·m', dyn1: '34 N·m' }, joue: k => { k('etrier', .1, 1.4, { y: 0 }); k('piston', .1, 1.4, { y: 0 }); [0, 1].forEach(i => { const t = 1.4 + i * .5; k(`vis${i}`, t, t + .2, { o: 1 }); k(`vis${i}`, t, t + 1, { z: 0, a: 0 }); const u = 3 + i * 2.7; k.arrive(`dyn${i}`, u, { z: .14 }, .6); k.manie(`dyn${i}`, u + .7, 1.3, -.45, 2); k.part(`dyn${i}`, u + 2.1, { z: .16 }, .5); }); } },
      { t: "Remontez la roue, puis l'autre côté", d: "Refaites les mêmes gestes à droite. Remettez les roues, redescendez, serrez les écrous en croix.", couple: '103 N·m', cam: [[2.9, 1.0, -3.7], [.75, .5, -.3]], joue: k => { k('roue', 0, .3, { o: 1 }); k('roue', .1, 1, { x: 0, z: -.5 }); k('roue', 1, 2, { z: 0 }); baisserVoiture(k, 2.4); } },
      { t: 'Pompez la pédale avant de rouler', d: "Appuyez plusieurs fois sur le frein jusqu'à retrouver une pédale ferme. Vérifiez le niveau de liquide. Roulez doucement et évitez les freinages appuyés les premières centaines de kilomètres.", alerte: "Au premier appui, la pédale s'enfonce : la voiture ne freine pas encore. Si elle reste molle, ne roulez pas.", cab: 1, cam: [[.02, .80, -.36], [.74, .42, -.38]], points: [[[.72, .37, -.41], 'Pédale de frein']] },
    ],
  },
  {
    id: 'niveaux', n: 'Contrôler les niveaux', duree: '10 min', niveau: 'Facile', p: ['jaugehuile', 'vase', 'bocalfrein', 'lavevitre'], op: 1, capot: 1, cam: VUE_MOTEUR, src: ['tn', 'at', 'cl'],
    t: "Quatre contrôles rapides, à faire moteur froid, sur un sol plat. Idéal avant un long trajet.", outils: ['Chiffon propre', 'Entonnoir'], pieces: ['Huile SAE 0W-20', 'Liquide Toyota Super Long Life (rose)', 'Liquide de frein DOT 4', 'Lave-glace'], avant: "N'ouvrez jamais le circuit de refroidissement à chaud : le liquide sous pression brûle.", valeurs: [['Refroidissement, total', '5,5 L', 'cl'], ['Liquide de frein', 'DOT 4', 'at']],
    cache: ['jaugehuile', 'vase', 'lavevitre', 'bocalfrein'],
    scene(h) {
      h.piece('tube', BUILD.jaugehuile().children.slice(1)); h.outil('jauge', organe('o_jauge'), LIEU.jauge, { init: { o: 1 } }); h.outil('film', box(.0062, .042, .0022, 0, -.349, 0, HUILE, .0005), LIEU.jauge);
      const v = organe('vase'); h.piece('vase', [v[0], v[1], v[3]]); h.piece('bouchonv', [v[2]], [1.86, .71, .39], { axe: [0, 1, 0] }); const b = BUILD.bocalfrein().children.slice(); h.piece('bocal', [b[0], b[2]]); h.piece('capf', [b[1]], [LIEU.frein[0], .864, LIEU.frein[2]], { axe: [0, 1, 0] });
      const l = BUILD.lavevitre().children.slice(); h.piece('lave', [l[0]]); h.piece('capl', [l[1]], [LIEU.lave[0] + .026, LIEU.lave[1], LIEU.lave[2]]); h.outil('bidonr', bidon('#e7a9bf'), [1.825, .86, .39], { ...verse, axe: [0, 0, 1] }); h.outil('bidonb', bidon('#8cc4e8'), [LIEU.lave[0] - .04, .915, LIEU.lave[2]], { ...verse, axe: [0, 0, 1] }); h.outil('couler', filet(.0045, .12, ROSE), [1.86, .85, .39]); h.outil('couleb', filet(.0045, .11, LAVE), [LIEU.lave[0], .905, LIEU.lave[2]]);
    },
    etapes: [
      { t: "Huile : sortez la jauge", d: "Moteur arrêté depuis quelques minutes. Tirez la jauge jaune, essuyez-la, replongez-la à fond, puis ressortez-la.", cam: [[2.85, 1.65, -.2], [1.6, .82, .02]], noms: { jauge: "Jauge d'huile" }, signes: [['va', [1.622, .87, .046], [0, 1, 0], .12]], joue: k => { k('jauge', .3, 1.7, { y: .42 }); k('jauge', 2, 2.9, { y: 0 }); k('film', 2.9, 2.9, { o: 1 }); k('jauge', 3.1, 4.5, { y: .42 }); k('film', 3.1, 4.5, { y: .42 }); } },
      { t: 'Huile : lisez le niveau', d: "La trace doit se trouver entre les deux repères. Trop bas : ajoutez un peu d'huile 0W-20, attendez, remesurez. Ne dépassez jamais le maxi.", cam: [[2.12, 1.02, -.10], [1.622, .885, .046]], points: [[[1.622, .884, .046], 'Maxi'], [[1.622, .848, .046], 'Mini']], joue: k => k('jauge', 0, 1.2, {}) },
      { t: 'Liquide de refroidissement', d: "Moteur froid. Le niveau se lit à travers le vase, entre LOW et FULL. S'il manque un peu de liquide, complétez avec du Super Long Life rose. S'il baisse souvent, cherchez une fuite.", alerte: "N'ouvrez jamais à chaud.", op: .1, cache: ['phares'], cam: [[2.75, 1.25, .95], [1.84, .72, .37]], noms: { vase: "Vase d'expansion" }, joue: k => { k('jauge', 0, .8, { y: 0 }); k('film', 0, .1, { o: 0 }); k('bouchonv', .6, 1.6, { a: 5, y: .015 }); k('bouchonv', 1.6, 2.2, { y: .06, z: .10 }); k.arrive('bidonr', 2, { y: .2, x: -.1 }); k('bidonr', 2.9, 3.8, { a: -1.9 }); k('couler', 3.8, 3.9, { o: 1 }); k('couler', 5.2, 5.4, { o: 0 }); k('bidonr', 5.3, 6, { a: 0 }); k.part('bidonr', 6, { y: .2, x: -.1 }, .6); k('bouchonv', 6.4, 7, { y: .015, z: 0 }); k('bouchonv', 7, 7.8, { y: 0, a: 0 }); } },
      { t: 'Liquide de frein', d: "Le niveau se lit sur le bocal, entre MIN et MAX. Il descend un peu quand les plaquettes s'usent. S'il est sous MIN, faites contrôler les freins avant de compléter en DOT 4.", alerte: "Niveau qui chute : fuite possible, ne roulez pas.", cam: [[1.95, 1.22, -.62], [1.13, .82, -.46]], noms: { capf: 'Liquide de frein DOT 4' }, points: [[[1.18, .853, -.45], 'MAX'], [[1.18, .815, -.45], 'MIN']], joue: k => k('capf', 0, 1.2, {}) },
      { t: 'Lave-glace', d: "Ouvrez le bouchon bleu et remplissez jusqu'en haut du goulot. En hiver, prenez un produit antigel, pas de l'eau.", cam: [[2.45, 1.75, .75], [1.63, .85, .42]], noms: { capl: 'Lave-glace' }, joue: k => { k('capl', .2, 1.1, { rz: -1.9 }); k.arrive('bidonb', 1, { y: .2, x: -.1 }); k('bidonb', 1.9, 2.8, { a: -1.9 }); k('couleb', 2.8, 2.9, { o: 1 }); k('couleb', 4.6, 4.8, { o: 0 }); k('bidonb', 4.7, 5.4, { a: 0 }); k.part('bidonb', 5.4, { y: .2, x: -.1 }, .6); k('capl', 5.8, 6.6, { rz: 0 }); } },
    ],
  },
  {
    id: 'balai', n: "Changer le balai d'essuie-glace avant", duree: '5 min', niveau: 'Facile', p: ['essuie'], op: 1, cam: [[2.75, 2.1, -1.2], [1.1, 1.0, 0]], src: ['gw', 'tw'],
    t: "Cette Yaris a un seul grand balai à l'avant, de 700 mm. Remplacez-le dès qu'il laisse des traces.", outils: ['Petit tournevis plat', 'Serviette épaisse'], pieces: ['Balai avant de 700 mm'], avant: "Posez une serviette sur le pare-brise : si le bras nu retombe, il peut fendre la vitre.",
    cache: ['essuie'],
    scene(h) {
      const g = BUILD.essuie(); h.piece('moteur', g.children.filter(o => !(o.isGroup && o.children.length))); const p = glassP(PIVOT[0], PIVOT[1], .012), c = surVitre(.5, .034), d = c.clone().sub(p).normalize(), n = surVitre(1, 0).sub(surVitre(0, 0)).cross(glassP(1.0, .1).sub(glassP(1.12, .1))).normalize(); if (n.y < 0) n.negate();
      h.d = d; h.n = n; h.piece('bras', [brasAvant()], p.toArray(), { axe: d.clone().cross(n).toArray() });
      const Q = c.toArray(); h.piece('lame', [lameAvant()], Q, { parent: 'bras', axe: n.toArray() }); h.piece('neuve', [lameAvant()], Q, { parent: 'bras', axe: n.toArray(), init: { o: 0 } }); h.piece('languette', [box(.020, .004, .034, Q[0] + .003, Q[1] + .007, Q[2], M.dark, .0015)], [Q[0], Q[1], Q[2] - .017], { parent: 'bras', axe: d.clone().cross(n).toArray() });
      const s = grid(24, 16, (a, b) => { const x = lerp(.70, 1.06, b), z = lerp(-.12, .42, a); return glassP(x, z, .007 + .0015 * Math.sin(a * 30) * Math.sin(b * 22)); }, both(mat('#7fa6c4', 0, .95))); h.outil('serviette', s, [0, 0, 0]);
    },
    etapes: [
      { t: 'Relevez le bras', d: "Contact coupé, essuie-glace à l'arrêt. Levez le bras jusqu'à ce qu'il tienne seul, puis étalez la serviette sur la vitre.", cam: [[2.9, 2.0, -1.3], [1.05, 1.12, 0]], noms: { bras: 'Bras', serviette: 'Serviette' }, joue: k => { k('bras', .3, 1.8, { a: .95 }); k('serviette', 1.8, 2.3, { o: 1 }); } },
      { t: 'Ouvrez la languette', d: "Au centre du balai, soulevez la petite languette de plastique avec le tournevis.", o: ['Petit tournevis'], cam: [[2.1, 1.75, -.65], [1.22, 1.40, 0]], noms: { languette: 'Languette' }, joue: k => k('languette', .4, 1.4, { a: 1.3 }) },
      { t: "Décrochez l'ancien balai", d: "Poussez le balai vers le bas du bras pour libérer le crochet, tournez-le en travers et sortez-le.", cam: [[2.7, 1.95, -1.1], [1.2, 1.35, 0]], noms: { lame: 'Ancien balai' }, joue: (k, h) => { const q = s => ({ x: h.d.x * s, y: h.d.y * s, z: h.d.z * s }); k('languette', 0, .2, { o: 1 }); k('lame', .3, 1.1, q(-.045)); k('lame', 1.1, 2, { a: 1.1 }); k('lame', 2, 3, { x: .3, y: .12, z: -.1 }); k('lame', 2.7, 3, { o: 0 }); } },
      { t: 'Posez le balai neuf', d: "Passez le crochet du bras dans l'ouverture, remettez le balai dans l'axe et tirez vers le haut jusqu'au clic. Refermez la languette.", cam: [[2.7, 1.95, -1.1], [1.2, 1.35, 0]], noms: { neuve: 'Balai neuf, 700 mm' }, joue: (k, h) => { k('neuve', 0, 0, { x: .3, y: .12, z: -.1, a: 1.1 }); k('neuve', 0, .3, { o: 1 }); k('neuve', .2, 1.2, { x: h.d.x * -.045, y: h.d.y * -.045, z: h.d.z * -.045 }); k('neuve', 1.2, 2, { a: 0 }); k('neuve', 2, 2.6, { x: 0, y: 0, z: 0 }); k('languette', 2.7, 3.3, { a: 0 }); } },
      { t: 'Rabattez et essayez', d: "Retirez la serviette, accompagnez le bras jusqu'à la vitre, puis faites un essai avec le lave-glace. Il ne doit ni sauter ni laisser de trace. À l'arrière, le balai est plus court et se déclipse sans outil.", cam: [[2.9, 2.0, -1.3], [1.05, 1.05, 0]], joue: k => { k('serviette', 0, .4, { o: 0 }); k('bras', .5, 2, { a: 0 }); } },
    ],
  },
  {
    id: 'fusible', n: "Changer un fusible de l'habitacle", duree: '10 min', niveau: 'Facile', p: ['fusiblesint'], op: 1, cab: 1, cam: [[.10, .86, -.42], [.76, .50, -.70]], src: ['fu'],
    t: "Une vitre, la prise 12 V ou les essuie-glaces ne marchent plus ? Commencez par le fusible.", outils: ['Pince à fusibles, souvent rangée dans la boîte à fusibles sous le capot', 'Lampe'], pieces: ["Fusible de même ampérage, donc de même couleur"], avant: "Jamais de fusible plus fort, jamais de fil ou de papier aluminium à la place : vous risquez un incendie.",
    scene(h) {
      const F = [.7575, .5065, -.7]; h.F = F; h.piece('capot', [box(.008, .165, .150, .742, .50, -.70, M.plastic, .006), rep(4, i => box(.003, .10, .004, .7372, .50, -.745 + i * .03, M.plastic, .001))], [.742, .42, -.70]);
      const fus = bon => { const g = group(peint(organe('p_fusible'), m => { if (m.color.r > .4 && m.color.g < .2) { const n = m.clone(); n.transparent = true; n.opacity = .55; return n; } return m; }), bon ? tube([[-.0032, .008, .0022], [-.0032, .013, .0022], [0, .0155, .0022], [.0032, .013, .0022], [.0032, .008, .0022]], .0005, M.steel, 24) : [tube([[-.0032, .008, .0022], [-.0032, .013, .0022], [-.0014, .0150, .0022]], .0005, M.dark, 12), tube([[.0032, .008, .0022], [.0032, .013, .0022], [.0018, .0144, .0022]], .0005, M.dark, 12), box(.004, .003, .0004, 0, .0145, .0023, M.dark, .0001)]); return [g]; }, v = [[-1, 0, 0], [0, 0, -1]];
      h.outil('grille', fus(false), F, { vers: v, init: { o: 1 } }); h.outil('neuf', fus(true), F, { vers: v }); h.outil('pince', organe('o_pince'), [F[0] - .010, F[1], F[2]], { vers: v });
    },
    etapes: [
      { t: 'Coupez le contact', d: "Éteignez aussi l'équipement en panne. La boîte à fusibles est sous le volant, à gauche, derrière un cache.", cab: 1, cam: [[-.02, 1.02, -.38], [.76, .56, -.62]], noms: { capot: 'Boîte à fusibles' }, joue: k => k('capot', 0, 1, {}) },
      { t: 'Retirez le cache', d: "Tirez-le vers vous. Trouvez le fusible concerné avec le schéma de la notice de votre voiture : la disposition change selon l'année.", cab: 1, cam: [[.22, .74, -.48], [.76, .50, -.70]], joue: k => { k('capot', .3, 1, { x: -.03, rz: .25 }); k('capot', 1, 2, { x: -.12, y: -.14, rz: .9 }); k('capot', 1.7, 2, { o: 0 }); } },
      { t: 'Tirez le fusible', d: "Pincez-le et sortez-le bien droit.", o: ['Pince à fusibles'], cam: [[.50, .60, -.62], [.75, .508, -.70]], noms: { pince: 'Pince', grille: 'Fusible' }, joue: k => { k.arrive('pince', 0, { x: -.08 }); k('pince', 1.1, 2.3, { x: -.055 }); k('grille', 1.1, 2.3, { x: -.055 }); k('pince', 2.6, 3.1, { x: -.12 }); k('pince', 2.9, 3.1, { o: 0 }); } },
      { t: 'Regardez le filament', d: "Coupé ou noirci : le fusible est grillé. Intact : la panne vient d'ailleurs, remettez-le à sa place.", cam: [[.545, .555, -.700], [.695, .507, -.695]], noms: { grille: 'Grillé : filament coupé', neuf: 'Bon : filament entier' }, joue: k => { k('grille', .1, 1, { z: -.013, x: -.06, ry: 1.2 }); k('neuf', .6, .6, { x: -.06, z: .025, ry: 1.2 }); k('neuf', .6, .9, { o: 1 }); k('neuf', .8, 1.5, { z: .013 }); } },
      { t: 'Posez le fusible neuf', d: "Même ampérage, même couleur. Enfoncez-le à fond, remettez le cache et essayez l'équipement. S'il grille à nouveau, il y a un court-circuit : faites chercher la panne.", cab: 1, cam: [[.36, .68, -.58], [.75, .505, -.70]], joue: k => { k('grille', 0, .4, { o: 0 }); k('neuf', .2, 1, { z: 0, ry: 0 }); k('neuf', 1, 2, { x: 0 }); k('capot', 2.2, 2.2, { x: -.10, y: -.08, rz: .4 }); k('capot', 2.2, 2.5, { o: 1 }); k('capot', 2.4, 3.4, { x: 0, y: 0, rz: 0 }); } },
    ],
  },
];
