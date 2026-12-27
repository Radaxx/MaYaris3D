// Interface, sélection, circuits, animation.
{
const $ = id => document.getElementById(id), stage = $('stage'), app = $('app');
const byId = Object.fromEntries(PARTS.map(p => [p.id, p])), sysOf = Object.fromEntries(SYS.map(s => [s[0], s]));
const insec = t => String(t).replace(/(\dW)-(?=\d)/g, '$1\u2011').replace(/ (?=[:;?!»%])/g, '\u00a0').replace(/« /g, '«\u00a0').replace(/(\d) (?=(?:L|mm|cm|N·m|°C|bar|h|min|km|V|A|Ah)(?![\wÀ-ÿ]))/g, '$1\u00a0'); // espaces insécables
const esc = t => insec(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const norm = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const S = { sel: null, circuit: null, iso: null, hidden: new Set(), off: new Set(), open: new Set(), defil: {}, tab: 'g', q: '', view: 'ext', op: .26, ex: 0, hood: 0, xray: false, run: false, names: false, color: '#f4f5f5', guide: null, pret: '' };
const INNER = ['cache', 'couvreculasse', 'culasse', 'bloc', 'joint', 'carterdist', 'carterhuile', 'collecteur'];

/* ---------- scène ---------- */
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch (e) { $('load').textContent = "Ce navigateur ne peut pas afficher la 3D (WebGL désactivé). Les fiches des pièces restent consultables."; }
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, .05, 60), car = new THREE.Group(); scene.add(car);
const P3 = {}, pick = [], cables = new THREE.Group(); scene.add(cables);
let ctl, dirty = true, body, hood, ink, cabin, chassis, floor, shade, tween = null, exNow = 0, hoodNow = 0;

function env() { // studio photo : fond en dégradé, boîtes à lumière, sol sombre
  const s = new THREE.Scene(), add = (w, h, d, x, y, z, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i, i) })); m.position.set(x, y, z); s.add(m); };
  const g0 = new THREE.SphereGeometry(20, 48, 32), p = g0.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const h = p.getY(i) / 20, v = h < -.02 ? .15 : h < .12 ? lerp(.16, .46, (h + .02) / .14) : lerp(.46, .26, (h - .12) / .88); c.push(v, v * 1.01, v * 1.03); }
  g0.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); s.add(new THREE.Mesh(g0, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  add(11, .1, 2.6, 0, 9, 2.6, 5.5); add(11, .1, 1.4, 0, 9, -3.4, 3.4); add(.1, 5, 6, 12, 4.5, 3, 2.2); add(8, 2.2, .1, 3, 5, 12, 2); add(8, 1.6, .1, -4, 4, -12, 1.8); add(.1, 3, 5, -12, 4, -2, 1.6);
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, .035).texture; g.dispose(); return t;
}
function theme() {
  const c = getComputedStyle(document.body), dark = c.backgroundColor.match(/\d+/g).slice(0, 3).reduce((a, b) => a + +b, 0) < 380;
  scene.background = new THREE.Color(c.backgroundColor); inkMat.color.copy(col(dark ? '#aeb8c1' : '#2f3840')); floor.material.color.copy(col(dark ? '#000' : '#5a646d')); ghost.color.copy(col(dark ? '#7e8993' : '#a3acb5')); dirty = true;
}
// fusionne les maillages fixes d'une pièce par matière : beaucoup moins de tracés à l'écran
function compact(root, moving) {
  root.updateMatrixWorld(true);
  const walk = r => {
    const inv = r.matrixWorld.clone().invert(), by = new Map(), sub = [], old = [];
    const dig = o => o.children.forEach(c => { if (moving.has(c)) return sub.push(c); if (c.isMesh) { (by.get(c.material) || by.set(c.material, []).get(c.material)).push(c); old.push(c); } dig(c); });
    dig(r); sub.forEach(walk);
    const made = [...by].map(([m, L]) => { const P = [], N = [], T = [], C = [], I = []; let nv = 0; L.forEach(o => { const g = o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)), n = g.attributes.position.count, ix = g.index && g.index.array; for (let i = 0, k = ix ? ix.length : n; i < k; i++) I.push(nv + (ix ? ix[i] : i)); nv += n; P.push(g.attributes.position.array); if (m.vertexColors) C.push(g.attributes.color.array); N.push(g.attributes.normal.array); T.push(g.attributes.uv ? g.attributes.uv.array : new Float32Array(g.attributes.position.count * 2)); });
      const cat = (A, k) => { const a = new Float32Array(A.reduce((s, x) => s + x.length, 0)); let i = 0; A.forEach(x => { a.set(x, i); i += x.length; }); return new THREE.BufferAttribute(a, k); }, g = new THREE.BufferGeometry(); g.setAttribute('position', cat(P, 3)); g.setAttribute('normal', cat(N, 3)); g.setAttribute('uv', cat(T, 2)); if (C.length) g.setAttribute('color', cat(C, 3)); g.setIndex(I); return new THREE.Mesh(g, m); });
    old.forEach(o => { o.parent.remove(o); o.geometry.dispose(); }); if (made.length) r.add(...made);
  }; walk(root);
}
function build() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.outputEncoding = THREE.sRGBEncoding; 
  stage.prepend(renderer.domElement); renderer.domElement.setAttribute('aria-label', 'Modèle 3D : glisser pour tourner, molette pour zoomer, toucher une pièce pour sa fiche');
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  scene.environment = env();
  const sun = new THREE.DirectionalLight('#fffaf2', 1.35), sc = sun.shadow.camera; sun.position.set(2.6, 6.5, 3.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .006; sun.shadow.bias = -.0004; sun.shadow.radius = 3; Object.assign(sc, { left: -2.9, right: 2.9, top: 2.4, bottom: -2.4, near: 2, far: 12 }); scene.add(sun, new THREE.HemisphereLight('#ffffff', '#c8ced4', .22));
  for (const p of PARTS) {
    const n0 = spin.length, g = BUILD[p.id](), moving = new Set(spin.slice(n0).map(q => q[0])); g.userData.id = p.id; car.add(g);
    if (p.id === 'pistons') [...live.pistons, ...live.rods].forEach(o => moving.add(o)); if (p.id === 'soupapes') live.valves.forEach(v => moving.add(v[0])); g.traverse(o => { if (o.userData.fan) moving.add(o); });
    compact(g, moving);
    g.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); if (o.material.userData.grain) o.material.onBeforeCompile = grainShader; o.receiveShadow = !o.material.userData.sansOmbre; o.userData = { ...o.userData, id: p.id, c: o.material.color.clone(), o: o.material.opacity }; pick.push(o); } });
    g.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(g), c = b.getCenter(V(0, 0, 0));
    P3[p.id] = { g, c, size: b.getSize(V(0, 0, 0)).length(), ex: V(...(EXPLODE[p.id] || [0, 0, 0])) };
  }
  // pièces multiples : ancre des étiquettes et des câbles sur un exemplaire
  Object.entries({ phares: V(1.85, .74, -.6), feuxar: V(-1.68, .9, -.62), capteursroue: V(1.25, .4, -.62), roues: V(1.285, .5, .8), freins: V(1.285, .35, .7), cardans: V(1.29, .315, .5), repetiteurs: V(.85, 1.045, 1.0), pistons: V(1.45, .56, .355), abs: V(1.1, .7, .46) }).forEach(([k, v]) => P3[k].c = v);
  ({ body, hood, ink } = buildBody()); cabin = buildInterior(); chassis = buildChassis(); [hood, cabin, chassis].forEach(g => compact(g, new Set([...g.children].filter(o => o.userData.wheel || o.userData.part)))); compact(body, new Set([body.userData.solid])); [body, hood, cabin, chassis].forEach(g => g.traverse(o => { if (o.isMesh) { o.receiveShadow = true; if (o.material.userData.grain) o.material.onBeforeCompile = grainShader; } })); car.add(body, hood, ink, cabin, chassis);
  cabin.traverse(o => { if (!o.isMesh) return; const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i++) if (P.getX(i) < -1.4 && P.getY(i) < 1.42) { const m = noseP(P.getZ(i), P.getY(i), -1).x + .03; if (P.getX(i) < m) P.setX(i, m); } }); // le plancher de coffre ne dépasse pas de la caisse
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'), gr = x.createRadialGradient(128, 128, 20, 128, 128, 128); gr.addColorStop(0, 'rgba(255,255,255,.38)'); gr.addColorStop(.6, 'rgba(255,255,255,.14)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
  floor = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 3), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false })); floor.rotation.x = -Math.PI / 2; floor.renderOrder = -1; shade = new THREE.Mesh(new THREE.PlaneGeometry(7, 5), new THREE.ShadowMaterial({ opacity: .2 })); shade.rotation.x = -Math.PI / 2; shade.position.y = .001; shade.receiveShadow = true; shade.renderOrder = -1; scene.add(floor, shade);
  ctl = new THREE.OrbitControls(cam, renderer.domElement); ctl.enableDamping = !calm; ctl.dampingFactor = .09; ctl.minDistance = .25; ctl.maxDistance = 14; ctl.addEventListener('change', () => dirty = true); ctl.addEventListener('start', () => tween = null);
  $('load').remove();
}

/* ---------- guides d'entretien ---------- */
let lecteur = null, outils = null; const OUVERT = 1.02;
const PIVOTC = V(RX, 0, .745);
const chargerOutils = () => outils ??= typeof OUTILS !== 'undefined' ? Promise.resolve() : new Promise((ok, non) => { const s = document.createElement('script'); s.src = 'outils.js'; s.onload = () => { Object.assign(ORGANES, OUTILS); ok(); }; s.onerror = () => { outils = null; s.remove(); non(); }; document.head.append(s); });
const lecteurPret = () => lecteur ??= creerLecteur({
  S, P3, car, scene, calm, compact, refresh, cabine: () => cabin, chassis: () => chassis, carros: () => [body, hood], capotOuvert: OUVERT, fly: (p, t, f) => fly(p, t, f), etat: () => barre(), suivant: () => etape(lecteur.i + 1),
  sale: o => { dirty = true; if (o) renderer.shadowMap.needsUpdate = true; },
  incline: (rz, rx, dy = 0) => { car.rotation.set(rx, 0, rz); car.position.copy(PIVOTC).sub(PIVOTC.clone().applyEuler(car.rotation)); car.position.y += dy; car.updateMatrixWorld(true); },
});
function quitter() { if (!S.guide) return; if (lecteur) lecteur.demonte(); S.guide = null; S.pret = ''; S.hood = 0; ctl && (ctl.minDistance = .25); barre(); }
async function guide(id, i = -1) {
  const g = GUIDES.find(x => x.id === id); if (S.guide === g) { if (S.pret === 'oui') i < 0 ? apercu() : etape(i); return; }
  quitter(); regler(false); S.sel = S.circuit = S.iso = null; S.guide = g; S.pret = renderer ? 'charge' : 'non'; garde(); S.tab = 'g'; S.ex = 0; S.run = S.xray = S.names = false; S.op = 1; S.view = ''; hash('guide-' + id);
  sync(); drawList(); drawInfo(); barre(); refresh(); if (!renderer) return; ctl.minDistance = .1; $('tip').hidden = true; fly(g.cam[0], g.cam[1], !g.cab);
  try { await chargerOutils(); if (S.guide !== g) return; await new Promise(r => setTimeout(r, 30)); if (S.guide !== g) return; lecteurPret().monte(g); S.pret = 'oui'; } catch (e) { if (S.guide !== g) return; console.error(e); S.pret = 'erreur'; drawInfo(); return; }
  i < 0 ? apercu() : etape(i);
}
function apercu() { lecteur.apercu(); drawInfo(); barre(); }
function etape(i) { const n = S.guide.etapes.length; if (S.pret !== 'oui' || i < 0) return; if (i >= n) return apercu(); lecteur.va(i); drawInfo(); barre(); }
function barre() {
  const on = !!S.guide && !!lecteur && lecteur.i >= 0; app.classList.toggle('guide', !!S.guide); $('player').hidden = !on; if (!on) return;
  const n = S.guide.etapes.length, i = lecteur.i; $('gplay').textContent = lecteur.joue ? 'Pause' : lecteur.avance() > .99 ? 'Revoir' : 'Lire'; $('gnext').textContent = i === n - 1 ? 'Terminer' : 'Étape suivante'; document.querySelector('[data-do=gprev]').disabled = !i;
}
/* ---------- états des pièces ---------- */
const focusSet = () => S.circuit ? new Set(S.circuit.w.flatMap(w => [w[0], w[1]])) : S.sel ? new Set([S.sel]) : null;
const shown = id => lecteur && lecteur.vue ? !lecteur.vue.cache.has(id) : !S.hidden.has(id) && (S.iso ? S.iso.has(id) : !S.off.has(byId[id].s) || S.sel === id || (S.circuit && focusSet().has(id)));
function refresh() {
  if (!renderer) return;
  const f = focusSet(), dark = getComputedStyle(document.body).backgroundColor !== 'rgb(255, 255, 255)', blue = col(dark ? '#4ba3ee' : '#1a73c4');
  for (const p of PARTS) {
    const { g } = P3[p.id], on = f && f.has(p.id), dim = f && !on && !(S.iso && S.iso.size > 1 && !S.circuit && !S.sel), inner = S.xray && INNER.includes(p.id) && !on || !!lecteur && !!lecteur.vue && lecteur.vue.fantome.has(p.id);
    g.visible = shown(p.id);
    g.traverse(o => {
      if (!o.isMesh) return; const m = o.material, u = o.userData;
      m.color.copy(u.c); m.emissive.set(0); let op = u.o;
      if (on) { const c = S.sel === p.id ? blue : col(S.circuit.c); m.color.lerp(c, .8); m.emissive.copy(c).multiplyScalar(.22); }
      if (dim) { op = .11; m.color.lerp(ghost.color, .6); } if (inner) op = Math.min(op, .13);
      m.opacity = op; m.transparent = op < 1; m.depthWrite = op > .9; o.castShadow = op > .95; o.renderOrder = on ? 3 : dim || inner ? 1 : 0; m.needsUpdate = true;
    });
  }
  const full = S.op > .97; [...SHELL.map(m => [m, S.op]), ...VITRES.map(m => [m, Math.min(1, S.op * (full ? .74 : .8))])].forEach(([m, o]) => { m.opacity = o; m.transparent = !full || VITRES.includes(m); m.depthWrite = o > .9; m.needsUpdate = true; });
  garnirCaisse.value = full ? 1 : 0; body.visible = hood.visible = cabin.visible = S.op > .01; if (lecteur && lecteur.vue && lecteur.vue.vide) cabin.visible = false; body.userData.solid.visible = full; [body, hood].forEach(g => g.traverse(o => { if (o.isMesh) o.castShadow = full; }));
  CAB.forEach(m => { const op = full ? 1 : f ? .05 : .15; m.opacity = op; m.transparent = !full; m.depthWrite = full; m.color.copy(full ? m.userData.base : ghost.color); m.needsUpdate = true; }); cabin.traverse(o => { if (o.isMesh) o.castShadow = full; });
  const nu = f || lecteur && lecteur.vue && lecteur.vue.nu; chassis.visible = !S.iso && S.op > .01; FRAME.forEach(m => { m.opacity = nu ? .07 : 1; m.transparent = !!nu; m.depthWrite = !nu; m.needsUpdate = true; }); chassis.traverse(o => { if (o.isMesh) o.castShadow = !f; });
  shade.visible = S.op > .01; renderer.shadowMap.needsUpdate = true; inkMat.opacity = clamp(.12 + S.op * 1.3, 0, full ? .35 : .55) * (S.op > .01 ? 1 : 0); ink.visible = S.op > .01; paint.color.copy(col(S.op < .4 ? '#c9ced3' : S.color));
  [body, hood].forEach(g => g.traverse(o => o.isMesh && (o.renderOrder = full ? VITRES.indexOf(o.material) < 0 ? 0 : o.material === glass ? 2 : 1 : 4)));
  wires(); dirty = true;
}
/* ---------- circuits ---------- */
const flow = [], at3 = id => P3[id].c.clone().addScaledVector(P3[id].ex, exNow);
function route(a, b) {
  const pts = [a]; const bay = p => p.x > .97, far = Math.abs(a.x - b.x) > 1.3;
  if (far) { const [f, r] = a.x > b.x ? [a, b] : [b, a], z = -.7, mid = [V(Math.min(f.x, .9), Math.min(f.y, .5), z), V(.6, .24, z), V(-.75, .24, z), V(Math.max(r.x, -1.2), Math.max(.4, r.y * .7), z + .06)]; pts.push(...(f === a ? mid : mid.reverse())); }
  else { const top = Math.max(a.y, b.y) + (bay(a) && bay(b) ? .07 : .02) + a.distanceTo(b) * .1; pts.push(V(lerp(a.x, b.x, .22), top, lerp(a.z, b.z, .22)), V(lerp(a.x, b.x, .78), top, lerp(a.z, b.z, .78))); }
  pts.push(b); return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}
function wires() {
  cables.children.forEach(o => { o.geometry.dispose(); }); cables.clear(); flow.length = 0; if (!S.circuit) return;
  const m = new THREE.MeshBasicMaterial({ color: col(S.circuit.c), transparent: true, opacity: .85, depthTest: false, toneMapped: false }), dot = new THREE.MeshBasicMaterial({ color: '#fff', depthTest: false, transparent: true, toneMapped: false }), dg = new THREE.SphereGeometry(.0085, 10, 8);
  S.circuit.w.forEach(([a, b], i) => {
    const hot = S.step === i, c = route(at3(a), at3(b)), t = new THREE.Mesh(new THREE.TubeGeometry(c, 60, hot ? .011 : .006, 8), m); t.renderOrder = 5; cables.add(t);
    const n = Math.max(1, Math.round(c.getLength() / .35)); for (let k = 0; k < n; k++) { const d = new THREE.Mesh(dg, dot); d.renderOrder = 6; cables.add(d); flow.push([d, c, k / n, .35 / c.getLength()]); }
  });
}
/* ---------- caméra ---------- */
const VIEWS = {
  ext: ['Extérieur', [4.45, 1.95, 4.1], [.12, .62, 0]], bay: ['Sous le capot', [3.55, 2.35, -.25], [1.4, .55, -.03]], eng: ['Moteur', [2.62, 1.2, 1.15], [1.48, .53, .06]],
  cab: ['Habitacle', [-.44, 1.29, -.13], [.62, .84, -.15]], und: ['Dessous', [1.9, -3.5, 2.2], [0, .3, 0]], rear: ['Arrière', [-4.3, 2.05, -3.9], [.0, .62, 0]],
};
function fly(pos, tgt, fit = true) {
  const a = cam.aspect, k = fit ? Math.max(1, 1.28 / a) : 1, to = V(...tgt), p = V(...pos).sub(to).multiplyScalar(k).add(to);
  if (calm) { cam.position.copy(p); ctl.target.copy(to); ctl.update(); dirty = true; return; }
  const sph = (q, o) => new THREE.Spherical().setFromVector3(q.clone().sub(o)); tween = { t: 0, t0: ctl.target.clone(), t1: to, a: sph(cam.position, ctl.target), b: sph(p, to) };
}
const dedans = () => { const c = cam.position; return S.op > .97 && Math.abs(c.z) < .74 && c.x > -1.6 && c.x < 1 && c.y > .3 && c.y < 1.47; };
function setView(v) {
  S.view = v; const engine = v === 'eng';
  S.iso = engine ? new Set(PARTS.filter(p => ['moteur', 'admission', 'capteurs', 'echappement', 'transmission', 'alimentation'].includes(p.s) && P3[p.id].c.x > 1.05 && !['roues', 'freins', 'cardans', 'batterie', 'cableneg', 'fusibleprincipal', 'neutre', 'app', 'cpp'].includes(p.id) || ['injecteurs', 'rampe', 'pompeeau', 'thermostat', 'compresseur', 'purge'].includes(p.id)).map(p => p.id)) : null;
  S.hood = v === 'bay' ? 1 : 0; S.op = engine ? 0 : v === 'cab' ? 1 : v === 'ext' || v === 'rear' ? .26 : .1; sync(); refresh(); fly(VIEWS[v][1], VIEWS[v][2], v !== 'cab');
}
function focusPart(id) {
  const p = P3[id], c = p.c.clone().addScaledVector(p.ex, S.ex), d = clamp(p.size * 3, S.iso ? .6 : 1.45, 4.4), dir = cam.position.clone().sub(ctl.target).normalize();
  if (c.x > .97) { dir.y = Math.max(dir.y, .42); if (dir.x < .15) dir.x = .55; if (c.y < .3) dir.y = .12; } else if (c.x > .3 && c.y > .25 && !['srs'].includes(id)) dir.set(-.8, .45, .35);
  if (['ligne', 'ho2s', 'conduite'].includes(id)) dir.set(.35, -.75, .6); dir.normalize();
  fly(c.clone().addScaledVector(dir, d).toArray(), c.toArray());
}
/* ---------- boucle ---------- */
const crank = { a: 0 };
function pose() {
  spin.forEach(([o, r]) => o.rotation.z = o.userData.z0 + crank.a * r);
  live.pistons.forEach((p, i) => {
    const a = crank.a + (i === 0 || i === 3 ? 0 : Math.PI), x = -E.r * Math.sin(a), y = E.r * Math.cos(a), py = E.y + y + Math.sqrt(E.l ** 2 - x * x);
    p.position.y = py; live.rods[i].position.set(E.x + x, E.y + y, live.rods[i].position.z); live.rods[i].rotation.z = Math.atan2(x, py - E.y - y);
  });
  const cyc = ((crank.a / (4 * Math.PI)) % 1 + 1) % 1;
  live.valves.forEach(([g, i, s, p0]) => { const ph = (cyc + [0, .75, .25, .5][i]) % 1, c = s > 0 ? .625 : .375, lift = Math.max(0, Math.cos((ph - c) / .14 * Math.PI / 2)) * (Math.abs(ph - c) < .14 ? .007 : 0); g.position.set(p0.x - Math.sin(g.rotation.z) * -lift, p0.y - lift, p0.z); });
}
let last = 0, frame = 0, fan;
function loop(t) {
  requestAnimationFrame(loop); const dt = Math.min(.12, (t - last) / 1000); last = t;
  if (tween) { // orbite autour de la cible, sans traverser la voiture
    tween.t = calm ? 1 : Math.min(1, (t - (tween.s ??= t)) / 950); const k = 1 - (1 - tween.t) ** 3, a = tween.a, b = tween.b, th = Math.atan2(Math.sin(b.theta - a.theta), Math.cos(b.theta - a.theta));
    ctl.target.lerpVectors(tween.t0, tween.t1, k); cam.position.setFromSpherical(new THREE.Spherical(lerp(a.radius, b.radius, k) + Math.sin(k * Math.PI) * Math.abs(th) * .5, lerp(a.phi, b.phi, k), a.theta + th * k)).add(ctl.target); dirty = true; if (tween.t >= 1) tween = null;
  }
  ctl.update();
  { // assis dans l'habitacle : champ plus large et vitres éclaircies
    const d = dedans() ? .2 : .74, f = dedans() && S.view === 'cab' ? clamp(Math.atan(.58 / Math.min(1, cam.aspect * 1.12)) * 114.6, 60, 82) : 32;
    if (S.op > .97 && glassIn.opacity !== d) { glassIn.opacity = d; dirty = true; }
    if (cam.fov !== f) { cam.fov = calm || Math.abs(cam.fov - f) < .1 ? f : lerp(cam.fov, f, 1 - Math.exp(-dt * 7)); cam.updateProjectionMatrix(); dirty = true; }
  }
  const e = Math.abs(S.ex - exNow) > .001, h = Math.abs(S.hood - hoodNow) > .002;
  if (e || exNow !== S.ex) { exNow = calm || !e ? S.ex : lerp(exNow, S.ex, 1 - Math.exp(-dt * 10)); for (const k in P3) P3[k].g.position.copy(P3[k].ex).multiplyScalar(exNow); renderer.shadowMap.needsUpdate = true; if (S.circuit) wires(); dirty = true; }
  if (h) { hoodNow = calm ? S.hood : lerp(hoodNow, S.hood, 1 - Math.exp(-dt * 6)); hood.rotation.z = hoodNow * OUVERT; renderer.shadowMap.needsUpdate = true; dirty = true; }
  if (S.run) { crank.a -= dt * 5; if (fan) fan.rotation.x += dt * 9; pose(); if (!(frame++ % 4)) renderer.shadowMap.needsUpdate = true; dirty = true; }
  if (flow.length) { flow.forEach(f => { if (!calm) f[2] = (f[2] + dt * f[3]) % 1; f[0].position.copy(f[1].getPointAt(f[2])); }); dirty = true; }
  if (S.guide && lecteur) { lecteur.tick(dt); if (lecteur.i >= 0) $('barre').firstElementChild.style.transform = `scaleX(${lecteur.avance()})`; }
  if (!dirty) return; dirty = false; floor.visible = shade.visible = cam.position.y > 0 && S.op > .01; renderer.render(scene, cam); labels();
}
const lab = $('labels');
function labels() {
  const f = focusSet(), ids = f ? [...f] : S.names ? PARTS.map(p => p.id) : []; const w = stage.clientWidth, h = stage.clientHeight, used = [];
  const src = S.guide ? lecteur ? lecteur.etiquettes().map(([v, n]) => [v, n, 1]) : [] : ids.filter(shown).map(id => [at3(id), id]);
  const list = src.map(([p, id, g]) => { const v = p.project(cam); return { id, g, x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, z: v.z }; }).filter(l => l.z < 1 && l.x > 0 && l.x < w && l.y > 50 && l.y < h - 14).sort((a, b) => (b.id === S.sel) - (a.id === S.sel) || a.z - b.z);
  while (lab.children.length < list.length) lab.append(document.createElement('b'));
  [...lab.children].forEach((el, i) => {
    const l = list[i]; if (!l) { el.hidden = true; return; } const n = l.g ? l.id : byId[l.id].n.replace(/ \(.*/, ''), tw = n.length * 7.9 + 18, x = clamp(l.x + 10, 4, w - tw - 4); let y = l.y - 32;
    const hit = () => used.some(u => x < u[0] + u[2] && x + tw > u[0] && y < u[1] + 29 && y + 29 > u[1]);
    if (f || l.g) for (let k = 0; k < 8 && hit(); k++) y += 30; if (hit()) { el.hidden = true; return; }
    used.push([x, y, tw]); el.hidden = false; el.textContent = n; el.className = l.id === S.sel ? 'on' : ''; el.style.transform = `translate(${x}px,${y}px)`;
  });
}
/* ---------- interface ---------- */
const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
const partBtn = (p, extra = '', du = '') => `<button class="lig" data-part="${p.id}"${du}><b>${esc(p.n)}</b>${extra ? `<small>${esc(extra)}</small>` : ''}</button>`;
const guideBtn = g => `<button class="lig" data-guide="${g.id}"><b>${esc(g.n)}</b><small>${g.niveau}</small><em>${esc(g.duree.replace(/,? ou .*/, ''))}</em></button>`;
const phrases = t => `<div class="txt">${String(t).split(/(?<=[.!?]) (?=[A-ZÀ-Ý«])/).map(x => `<p>${esc(x)}</p>`).join('')}</div>`; // une phrase par ligne : plus facile à suivre les mains occupées
const puces = L => `<ul class="pts">${L.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`, attention = (t, n = 'Attention') => `<div class="warn"><b>${n}</b>${esc(t)}</div>`;
const valeurs = L => { const u = new Set(L.map(r => r[2])).size === 1 && L[0][2]; return `<dl class="vals">${L.map(r => `<div><dt>${esc(r[0])}</dt><dd>${esc(r[1])}${u || !r[2] ? '' : `<small>${esc(SRC[r[2]][2])}</small>`}</dd></div>`).join('')}</dl>${u ? `<p class="src1">Source : ${esc(SRC[u][2])}</p>` : ''}`; };
const sources = K => `<ul class="pts">${K.map(k => `<li><a href="${SRC[k][1]}" target="_blank" rel="noopener">${esc(SRC[k][0])}</a></li>`).join('')}</ul>`;
const ONGLETS = { g: 'Guides', p: 'Pièces', c: 'Circuits', v: 'Ma voiture' }, haut = (quoi, txt, fin = '') => `<div class="bar"><button data-do="${quoi}">${txt}</button>${fin}</div>`, retour = () => S.q.trim() ? 'Résultats' : ONGLETS[S.tab];
const garde = () => { if (!app.classList.contains('detail')) S.defil[S.tab] = $('list').scrollTop; }; // place dans la liste, retrouvée au retour
const GROUPES = [['Entretien courant', 'inspection vidange air debitmetre papillon nettoyage habitacle bougies plaquettes niveaux balai balaiar pneus'], ['Dépannage', 'batterie cables roue fuites bobine fusible obd cle'], ['Éclairage', 'ampoules reglage renovation phare feuarriere stoplateral'], ['Mécanique plus poussée', 'courroie huileboite refroidissement disques purge tambours freinmain amortisseurs']].map(([n, l]) => [n, l.split(' ').map(i => GUIDES.find(g => g.id === i)).filter(Boolean)]);
function drawList() {
  const L = $('list'), q = norm(S.q.trim()); for (const k in ONGLETS) $('tab' + k).setAttribute('aria-selected', S.tab === k);
  if (q) {
    const code = q.toUpperCase(), isCode = /^[PUBC]\d[0-9A-F]{0,3}$/.test(code), words = q.split(/\s+/);
    const hits = PARTS.map(p => {
      const c = isCode && (p.dtc || '').split(' ').find(d => d.startsWith(code)); if (isCode) return c && [2, p, `${c} : ${DTC[c] || ''}`];
      const n = norm(p.n), all = norm([p.n, p.loc, p.role, p.sym || '', sysOf[p.s][1], (p.dtc || '').split(' ').map(d => DTC[d] || '').join(' ')].join(' ')); return words.every(w => all.includes(w)) && [words.every(w => n.includes(w)) ? 2 : 1, p, p.loc];
    }).filter(Boolean).sort((a, b) => b[0] - a[0]);
    const gs = isCode ? [] : GUIDES.filter(g => { const t = norm([g.n, g.t, ...g.pieces].join(' ')); return words.every(w => t.includes(w)); });
    L.innerHTML = (gs.length ? `<h2>Guides</h2>${gs.map(guideBtn).join('')}` : '') + (hits.length ? `<h2>Pièces</h2>${hits.map(h => partBtn(h[1], h[2])).join('')}` : '') || (gs.length ? '' : `<p class="none">${isCode ? `Le code ${esc(code)} n'est rattaché à aucune pièce ici. Un lecteur OBD ou un garage pourra le préciser.` : "Aucune pièce trouvée. Essayez un autre mot, par exemple « démarrage » ou « fuite »."}</p>`); return;
  }
  L.innerHTML = S.tab === 'g' ? GROUPES.map(([n, l]) => `<h2>${n}</h2>${l.map(guideBtn).join('')}`).join('') : S.tab === 'c' ? CIRCUITS.map(c => `<button class="lig" data-circuit="${c.id}"><b>${esc(c.n)}</b><small>${esc(c.t)}</small></button>`).join('') : S.tab === 'v' ? voiture()
    : (S.hidden.size ? '<div class="bloc"><button class="act" data-do="all">Réafficher les pièces masquées</button></div>' : '') + SYS.map(([id, n, c]) => { const ps = PARTS.filter(p => p.s === id), o = S.open.has(id); return `<div class="sys"><button data-open="${id}" aria-expanded="${o}"><i style="background:${c}"></i>${esc(n)}<small>${ps.length}</small></button><button class="eye" data-eye="${id}" aria-pressed="${!S.off.has(id)}" aria-label="Afficher ${esc(n)} sur la voiture" title="Afficher ou masquer sur la voiture">${EYE}</button></div>${o ? `<div class="sous">${ps.map(p => partBtn(p)).join('')}</div>` : ''}`; }).join('');
}
const voiture = () => `<h2>À l'entretien</h2><div class="bloc">${valeurs([['Huile moteur', '3,6 L avec filtre, 0W-20'], ['Bougies', 'Denso FC16HR-Q8'], ['Liquide de refroidissement', '5,5 L, Super Long Life'], ['Huile de boîte', '2,4 L, GL-4 75W'], ['Carburant', '42 L, SP95'], ['Pneus', '175/65 R15 ou 195/50 R16'], ['Freins avant', 'Disques de 280 ou 258 mm, à mesurer'], ['Freins arrière', 'Disques ou tambours, à vérifier']])}</div>
  <h2>Moteur</h2><div class="bloc">${valeurs([['Code moteur', '2NR-FKE'], ['Cylindrée', '1 496 cm³, 4 cylindres'], ['Puissance', '82 kW à 6 000 tr/min'], ['Couple', '136 N·m à 4 400 tr/min']])}
  ${attention("Avant une réparation, confirmez les valeurs avec votre numéro de série. Seul le dossier de presse vient directement de Toyota.")}
  <details><summary>Fidélité du modèle 3D</summary><p>Il sert à repérer les pièces, pas à prendre des mesures : il est reconstitué d'après des photos et des schémas, sans plan coté.</p><p>L'habitacle suit les photos de presse Toyota de 2017. Votre finition peut différer.</p></details>
  <details><summary>Toutes les sources</summary><p>Chaque fiche cite les siennes. Le manuel nord-américain fourni au départ n'est pas utilisé : il décrit une Yaris sur base Mazda.</p>${sources(Object.keys(SRC))}</details></div>`;
const COLORS = [['#c9ced3', 'Argent'], ['#f4f5f5', 'Blanc'], ['#26292d', 'Noir'], ['#a5202a', 'Rouge'], ['#23508c', 'Bleu'], ['#6d747b', 'Gris']];
// guide « Lire un code défaut » : du code à la pièce
function codeRes(v) {
  const c = v.trim().toUpperCase().replace(/O/g, '0'), codes = L => `<div class="row">${L.map(x => `<button class="act" data-code="${x}">${x}</button>`).join('')}</div>`;
  if (c.length < 2) return `<p class="soft">Une lettre et quatre caractères. Exemples :</p>${codes(['P0171', 'P0301', 'P0420'])}`;
  const L = Object.keys(DTC).filter(d => d.startsWith(c)); if (!L.length) return `<p>${c.length < 5 ? "Aucun code connu ne commence ainsi." : `Le code ${esc(c)} n'est pas dans la liste de l'application.`} Les codes P1, B, C et certains U sont propres au constructeur : un garage ou une base Toyota pourra les préciser.</p>`;
  if (c.length < 5) return `<p class="soft">${L.length > 1 ? 'Codes possibles :' : 'Code possible :'}</p>${codes(L.slice(0, 12))}`;
  return `<p><b>${esc(c)}</b> : ${esc(DTC[c])}.</p>${PARTS.filter(p => (p.dtc || '').split(' ').includes(c)).map(p => partBtn(p, p.loc, ` data-du-code="${c}"`)).join('')}`;
}
function drawInfo() {
  const I = $('info'), p = S.sel && byId[S.sel], c = S.circuit, det = !!(S.guide || p || c), av = app.classList.contains('detail'), clavier = $('list').contains(document.activeElement);
  app.classList.toggle('detail', det); if (det) $('aide').hidden = true; if (!det) { I.innerHTML = ''; if (av) $('list').scrollTop = S.defil[S.tab] || 0; return; }
  if (S.guide) {
    const g = S.guide, n = g.etapes.length, i = lecteur && S.pret === 'oui' ? lecteur.i : -1, E = g.etapes[i];
    if (E) I.innerHTML = `${haut('gliste', 'Toutes les étapes', '<button data-do="gfin">Quitter</button>')}<div class="etape"><div class="seg" aria-hidden="true">${g.etapes.map((e, j) => `<i${j <= i ? ' class="ok"' : ''}></i>`).join('')}</div>
      <p class="tag">Étape ${i + 1} sur ${n}</p><h2>${esc(E.t)}</h2>${phrases(E.d)}${E.couple ? `<div class="val">Valeur à respecter<b>${esc(E.couple)}</b></div>` : ''}${E.alerte ? attention(E.alerte) : ''}
      ${E.code ? `<label class="codeq" for="codeq">Votre code défaut</label><input id="codeq" type="text" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="P0171"><div id="coderes" aria-live="polite">${codeRes('')}</div>` : ''}${E.o ? `<h3>À prendre</h3>${puces(E.o)}` : ''}
      <label class="coche"><input type="checkbox" id="gsuite"${lecteur.suite ? ' checked' : ''}>Enchaîner les étapes automatiquement</label></div>`;
    else I.innerHTML = `${haut('gfin', retour())}<h2>${esc(g.n)}</h2><p class="meta"><span>Durée : <b>${esc(g.duree)}</b></span><span>Niveau : <b>${g.niveau.toLowerCase()}</b></span></p>${phrases(g.t)}
      <div class="row">${S.pret === 'oui' ? '<button class="act fort large" data-etape="0">Commencer</button>' : S.pret === 'charge' ? '<button class="act fort large" disabled>Chargement des outils…</button>' : S.pret === 'erreur' ? `<button class="act fort large" data-guide-essai="${g.id}">Réessayer</button>` : ''}</div>
      ${S.pret === 'erreur' ? attention("Vérifiez votre connexion, puis réessayez.", "Les outils 3D n'ont pas pu se charger") : ''}${attention(g.avant, 'Avant de commencer')}<h3>Outils</h3>${puces(g.outils)}<h3>Pièces et produits</h3>${puces(g.pieces)}
      <h3>Les ${n} étapes</h3><ol class="pas">${g.etapes.map((e, j) => `<li><button data-etape="${j}"><i>${j + 1}</i>${esc(e.t)}</button></li>`).join('')}</ol>
      ${g.valeurs ? `<h3>Valeurs utiles</h3>${valeurs(g.valeurs)}` : ''}
      <details><summary>Précautions et sources</summary><p>${esc(PRUDENCE)}</p>${g.libre ? '' : "<p>Votre carnet d'entretien indique à quel kilométrage faire cette opération.</p>"}${sources(g.src)}</details>`;
  } else if (p) {
    const s = sysOf[p.s], hit = norm(S.q.trim()).toUpperCase(), gs = GUIDES.filter(g => g.p.includes(p.id)), cs = CIRCUITS.filter(k => k.w.some(w => w[0] === p.id || w[1] === p.id));
    I.innerHTML = `${haut('close', retour())}<p class="tag"><i style="background:${s[2]}"></i>${esc(s[1])}</p><h2>${esc(p.n)}</h2>${phrases(p.role)}
    <h3>Où la trouver</h3><p>${esc(p.loc)}.${p.a ? ' <span class="soft">Position approchée sur le modèle.</span>' : ''}</p>
    <div class="row"><button class="act" data-do="iso" aria-pressed="${!!(S.iso && S.iso.size === 1)}">Voir la pièce seule</button><button class="act" data-do="hide">Masquer</button></div>
    ${p.note ? attention(p.note, 'À savoir') : ''}${p.sym ? `<h3>En cas de panne</h3><p>${esc(p.sym)}</p>` : ''}
    ${gs.length ? `<h3>${gs.length > 1 ? 'Guides liés' : 'Guide lié'}</h3><div class="lies">${gs.map(guideBtn).join('')}</div>` : ''}
    ${p.sp ? `<h3>Valeurs</h3>${valeurs(p.sp)}${p.sp.some(r => r[2] === 'at' && r[1].includes('N·m')) ? attention("Ce couple vient d'une base d'atelier indépendante. Confirmez-le dans la documentation Toyota avant de serrer.", 'À confirmer') : ''}` : ''}
    ${p.dtc ? `<h3>Codes défaut</h3><ul class="codes">${p.dtc.split(' ').map(d => `<li class="${hit.length > 2 && d.startsWith(hit) ? 'hit' : ''}"><b>${d}</b><span>${esc(DTC[d] || '')}</span></li>`).join('')}</ul>` : ''}
    ${cs.length ? `<h3>Circuits électriques</h3><div class="row" style="margin-top:0">${cs.map(k => `<button class="act" data-circuit="${k.id}">${esc(k.n)}</button>`).join('')}</div>` : ''}
    <details><summary>Sources</summary>${p.src ? sources(p.src) : '<p>Aucune source propre à votre version : rôle général et position indicative.</p>'}</details>`;
  } else I.innerHTML = `${haut('close', retour())}<p class="tag"><i style="background:${c.c}"></i>Circuit</p><h2>${esc(c.n)}</h2>${phrases(c.t)}<h3>Le trajet, pas à pas</h3><ol class="pas">${c.w.map((w, i) => `<li><button data-step="${i}"${S.step === i ? ' aria-current="step"' : ''}><i>${i + 1}</i>${esc(w[2])}<span class="soft">${esc(byId[w[0]].n)} → ${esc(byId[w[1]].n)}</span></button></li>`).join('')}</ol><p class="src1">Les traits relient les pièces entre elles. Ils ne suivent pas le passage réel des fils.</p>`;
  I.scrollTop = 0; if (clavier) I.querySelector('.bar button').focus({ preventScroll: true });
}
function sync() {
  $('op').value = S.op * 100; $('ex').value = S.ex * 100; [['hood', S.hood], ['xray', S.xray], ['run', S.run], ['names', S.names]].forEach(([k, v]) => $(k).setAttribute('aria-pressed', !!v));
  $('coul').innerHTML = COLORS.map(k => `<button data-color="${k[0]}" style="--c:${k[0]}" aria-label="${k[1]}" aria-pressed="${S.color === k[0]}"></button>`).join('');
  $('vues').innerHTML = (S.view ? '' : '<option value="" selected>Vue libre</option>') + Object.entries(VIEWS).map(([k, v]) => `<option value="${k}"${S.view === k ? ' selected' : ''}>${v[0]}</option>`).join('');
  $('views').innerHTML = Object.entries(VIEWS).map(([k, v]) => `<button data-view="${k}" aria-pressed="${S.view === k}">${v[0]}</button>`).join('');
}
function hash(id) { try { history.replaceState(null, '', id ? '#' + id : location.pathname + location.search); } catch (e) {} }
function select(id, move = true) {
  if (id && matchMedia('(max-width:900px)').matches) regler(false); garde(); quitter();
  S.sel = id; if (id) { S.circuit = null; S.hidden.delete(id); if (S.op > .07) S.op = .07; if (S.iso && !S.iso.has(id)) S.iso = null; S.open.add(byId[id].s); if (!S.iso) { S.op = .07; S.view = ''; } sync(); }
  drawList(); drawInfo(); refresh(); if (id) { if (move && renderer) focusPart(id); }
  hash(id);
}
function circuit(id) {
  garde(); quitter();
  hash();
  S.circuit = CIRCUITS.find(c => c.id === id); S.sel = null; S.iso = null; S.step = -1; S.view = ''; S.tab = 'c'; S.q = $('q').value = ''; S.op = Math.min(S.op || .1, .1); sync(); drawList(); drawInfo(); refresh(); if (!renderer) return;
  const b = new THREE.Box3(); focusSet().forEach(k => b.expandByPoint(at3(k))); const c = b.getCenter(V(0, 0, 0)), d = clamp(b.getSize(V(0, 0, 0)).length() * 1.75, 1.9, 6.6); fly(c.clone().add(V(.62, .55, -.62).normalize().multiplyScalar(d)).toArray(), c.toArray());
}
function vue(v) { quitter(); S.sel = S.circuit = null; hash(); setView(v); drawList(); drawInfo(); }
function regler(on = $('tools').hidden) { $('tools').hidden = !on; $('regl').setAttribute('aria-expanded', on); }
function finGuide() { quitter(); S.tab = 'g'; hash(); S.hidden.clear(); if (renderer) setView('ext'); else sync(); drawList(); drawInfo(); }
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.code) { const q = $('codeq'); q.value = d.code; $('coderes').innerHTML = codeRes(d.code); return; }
  if (d.part) { if (d.duCode) S.q = $('q').value = d.duCode; select(d.part); } else if (d.circuit) circuit(d.circuit); else if (d.guide) guide(d.guide); else if (d.guideEssai) { S.guide = null; guide(d.guideEssai); } else if (d.etape) etape(+d.etape);
  else if (d.do === 'gprev') etape(lecteur.i - 1); else if (d.do === 'gnext') etape(lecteur.i + 1); else if (d.do === 'gplay') { lecteur.rejoue(); barre(); } else if (d.do === 'gfin') finGuide(); else if (d.do === 'gliste') apercu();
  else if (d.view) vue(d.view);
  else if (d.open) { S.open.has(d.open) ? S.open.delete(d.open) : S.open.add(d.open); drawList(); } else if (d.eye) { S.off.has(d.eye) ? S.off.delete(d.eye) : S.off.add(d.eye); drawList(); refresh(); }
  else if (d.color) { S.color = d.color; if (S.op < .5) S.op = .6; sync(); refresh(); $('coul').querySelector('[aria-pressed=true]').focus(); }
  else if (d.step) { S.step = +d.step; refresh(); $('info').querySelectorAll('[data-step]').forEach(x => x === b ? x.setAttribute('aria-current', 'step') : x.removeAttribute('aria-current')); const w = S.circuit.w[S.step], a = at3(w[0]), c = at3(w[1]), m = a.clone().lerp(c, .5); fly(m.clone().add(V(.6, .6, -.5).normalize().multiplyScalar(clamp(a.distanceTo(c) * 2.4, 1.1, 6))).toArray(), m.toArray()); }
  else if (d.do === 'close') { S.sel = S.circuit = S.iso = null; if (!S.op) S.op = .1; S.op = Math.max(S.op, .2); sync(); select(null); drawList(); } else if (d.do === 'hide') { S.hidden.add(S.sel); S.iso = null; S.op = Math.max(S.op, .2); sync(); select(null); drawList(); }
  else if (d.do === 'all') { S.hidden.clear(); drawList(); refresh(); } else if (d.do === 'iso') { S.iso = S.iso && S.iso.size === 1 ? null : new Set([S.sel]); S.op = S.iso ? 0 : .1; S.view = ''; sync(); drawInfo(); refresh(); if (renderer) focusPart(S.sel); }
  else if (/^tab[gpcv]$/.test(b.id)) { S.tab = b.id.slice(3); S.q = $('q').value = ''; drawList(); $('list').scrollTop = 0; } else if (b.id === 'regl') regler(); else if (b.id === 'regl2') { regler(false); $('regl').focus(); }
  else if (b.id === 'hood') { S.hood = S.hood ? 0 : 1; if (S.op < .1) S.op = .15; sync(); refresh(); } else if (b.id === 'xray') { S.xray = !S.xray; sync(); refresh(); } else if (b.id === 'names') { S.names = !S.names; sync(); dirty = true; }
  else if (b.id === 'run') { S.run = !S.run; if (S.run) { S.xray = true; if (!P3.pistons) return; if (S.view !== 'eng') { S.sel = S.circuit = null; hash(); setView('eng'); drawList(); drawInfo(); } } sync(); refresh(); }
});
$('op').addEventListener('input', e => { S.op = e.target.value / 100; refresh(); }); $('ex').addEventListener('input', e => { S.ex = e.target.value / 100; dirty = true; });
$('ex').addEventListener('change', () => { if (S.view !== 'eng') return; const [, p, t] = VIEWS.eng, k = 1 + S.ex * 1.1, c = [t[0], t[1] + S.ex * .3, t[2]]; fly(p.map((v, i) => c[i] + (v - t[i]) * k), c); });
$('q').addEventListener('input', e => { S.q = e.target.value; drawList(); }); $('q').addEventListener('keydown', e => { if (e.key === 'Enter') $('list').querySelector('[data-part],[data-guide]')?.click(); });
document.addEventListener('input', e => { if (e.target.id === 'codeq') $('coderes').innerHTML = codeRes(e.target.value); });
document.addEventListener('change', e => { if (e.target.id === 'gsuite' && lecteur) lecteur.suite = e.target.checked; else if (e.target.id === 'vues' && e.target.value) vue(e.target.value); });
addEventListener('keydown', e => { if (S.guide) { if (e.key === 'Escape') return finGuide(); if (/^Arrow(Left|Right)$/.test(e.key) && !e.target.closest('input') && lecteur && lecteur.i >= 0) { e.preventDefault(); const i = lecteur.i + (e.key === 'ArrowRight' ? 1 : -1); if (i < S.guide.etapes.length) etape(i); return; } } if (e.key === 'Escape' && !$('tools').hidden) { regler(false); $('regl').focus(); } else if (e.key === 'Escape' && (S.sel || S.circuit)) { S.iso = null; if (!S.op) S.op = .1; sync(); S.circuit = null; select(null); } if (e.key === '/' && document.activeElement !== $('q')) { e.preventDefault(); $('q').focus(); } });

sync(); drawList(); drawInfo();
if (renderer) {
  build(); spin.forEach(([o]) => o.userData.z0 = o.rotation.z); P3.ventilateur.g.traverse(o => { if (o.userData.fan) fan = o; }); pose();
  const size = () => { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h); cam.aspect = w / h; cam.setViewOffset(w, h, 0, h * .02, w, h); dirty = true; };
  const ro = new ResizeObserver(size); ro.observe(stage); size(); theme(); refresh();
  const v = VIEWS.ext, k = Math.max(1, 1.28 / cam.aspect); cam.position.set(...v[1]).multiplyScalar(k); ctl.target.set(...v[2]);
  const mo = new MutationObserver(() => { theme(); refresh(); }); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => { theme(); refresh(); });
  // pointage : on ignore les pièces estompées seulement si une pièce nette est touchée
  const ray = new THREE.Raycaster(), cv = renderer.domElement; let down = null;
  const hit = e => { const ici = dedans(); if (S.guide || S.op > .9 && hoodNow < .5 && !ici) return null; const r = cv.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2 }, cam); const h = ray.intersectObjects(pick.filter(o => P3[o.userData.id].g.visible)); const o = h.find(x => x.object.material.opacity > .5) || h[0]; if (o && ici) { ray.far = o.distance - .006; const cache = ray.intersectObject(cabin, true).length; ray.far = Infinity; if (cache) return; } return o?.object.userData.id; };
  cv.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; $('aide').hidden = true; });
  cv.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) { const id = hit(e); if (id) select(id, false); } down = null; });
  let tick = 0; cv.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || e.buttons || e.timeStamp - tick < 40) { if (e.buttons) $('tip').hidden = true; return; } tick = e.timeStamp; const id = hit(e), t = $('tip'), r = stage.getBoundingClientRect(); t.hidden = !id; cv.style.cursor = id ? 'pointer' : 'grab'; if (id) { t.textContent = byId[id].n; t.style.left = Math.min(e.clientX - r.left + 14, r.width - t.offsetWidth - 6) + 'px'; t.style.top = e.clientY - r.top + 16 + 'px'; } });
  cv.addEventListener('pointerleave', () => $('tip').hidden = true);
  const start = d => { const h = location.hash.slice(1), gd = (d && d.guide) || h.startsWith('guide-') && h.slice(6); if (GUIDES.some(g => g.id === gd)) { refresh(); return guide(gd); } const id = byId[d && d.sel] ? d.sel : byId[h] ? h : null; if (d && d.color) S.color = d.color; if (d && CIRCUITS.some(c => c.id === d.circuit)) circuit(d.circuit); else if (id) select(id); else refresh(); };
  const hot = window.claude?.hot; hot?.snapshot?.(() => ({ guide: S.guide && S.guide.id, sel: S.sel, circuit: S.circuit && S.circuit.id, color: S.color })); hot?.ready ? hot.ready(start) : start(hot?.data);
  addEventListener('hashchange', () => { const h = location.hash.slice(1); if (byId[h] && h !== S.sel) select(h); else if (h.startsWith('guide-') && GUIDES.some(g => g.id === h.slice(6)) && (!S.guide || S.guide.id !== h.slice(6))) guide(h.slice(6)); });
  requestAnimationFrame(loop);
}
}
