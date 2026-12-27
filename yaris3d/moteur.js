// Moteur 2NR-FKE (1.5 VVT-iE) : admission derrière, échappement devant, distribution à droite.
// Architecture d'après les schémas publiés par Toyota-Club ; cotes estimées, sauf alésage et course.
Object.assign(E, { r: .0453, camIn: 1.405, camEx: 1.495 });

// symétrie avant / arrière autour de l'axe du moteur
function flip(...a) {
  const g = group(...a), out = new THREE.Group(), X = new THREE.Matrix4().makeTranslation(2 * E.x, 0, 0).multiply(new THREE.Matrix4().makeScale(-1, 1, 1)); g.updateMatrixWorld(true);
  g.traverse(o => {
    if (!o.isMesh) return; const q = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(X.clone().multiply(o.matrixWorld));
    for (const k in q.attributes) { const { array: v, itemSize: n } = q.attributes[k]; for (let i = 0; i < v.length; i += 3 * n) for (let j = 0; j < n; j++) { const t = v[i + n + j]; v[i + n + j] = v[i + 2 * n + j]; v[i + 2 * n + j] = t; } }
    out.add(mesh(q, o.material));
  }); return out;
}
const remake = (id, f) => { const old = BUILD[id]; BUILD[id] = () => f(old()); };
const shift = (id, x, y, z) => remake(id, g => { g.position.set(x, y, z); return group(g); });
['culasse', 'couvreculasse', 'conduitair', 'papillon', 'maf', 'ks', 'map'].forEach(id => remake(id, g => flip(g)));
['batterie', 'cableneg', 'fusibleprincipal'].forEach(id => shift(id, .28, 0, 0));
shift('alternateur', .06, .04, .008); shift('compresseur', -.012, .022, .008); shift('abs', 0, 0, .04); shift('filtrehuile', .18, -.045, .07);

// courroie en serpentin : poulies [x, y, rayon, 1 dedans / -1 dehors], dans le sens du parcours
function serpentine(P, z, w, m, th = .0045) {
  const n = P.length, ang = P.map(([x, y, r, s], i) => { const [X, Y, R, S] = P[(i + 1) % n], d = Math.hypot(X - x, Y - y); return Math.atan2(Y - y, X - x) + Math.asin(((r + th / 2) * s - (R + th / 2) * S) / d); }), mid = [], nor = [];
  P.forEach(([x, y, r, s], i) => { const a = ang[(i + n - 1) % n]; let b = ang[i]; while ((b - a) * s < -.02) b += s * Math.PI * 2; while ((b - a) * s > Math.PI * 2 - .02) b -= s * Math.PI * 2; for (let k = 0; k <= 30; k++) { const t = lerp(a, b, k / 30), u = [Math.sin(t), -Math.cos(t)]; mid.push([x + u[0] * (r + th / 2) * s, y + u[1] * (r + th / 2) * s]); nor.push(u); } });
  const side = k => mid.map(([x, y], i) => new THREE.Vector2(x + nor[i][0] * k, y + nor[i][1] * k)), s = new THREE.Shape(side(th / 2)); s.holes.push(new THREE.Path(side(-th / 2)));
  const o = mesh(new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }), m); o.position.z = z - w / 2; return o;
}
const BZ = .492, TEND = [1.524, .52];

Object.assign(BUILD, {
  arbres: () => group([[E.camIn, .625], [E.camEx, .375]].map(([x, c]) => {
    const g = group(cyl(.012, .38, 'z', 0, 0, .23, M.steel), cyl(.017, .012, 'z', 0, 0, .046, M.steel, .017, 6));
    E.z.forEach((z, i) => [-.018, .018].forEach(d => { const l = group(cyl(.0155, .012, 'z', 0, 0, 0, M.steel), loft('z', [[-.006, 0, .009, .0125, .0125, 2], [.006, 0, .009, .0125, .0125, 2]], M.steel, { seg: 24 })); l.position.z = z + d; l.rotation.z = Math.PI - 2 * Math.PI * (c - [0, .75, .25, .5][i]); g.add(l); }));
    g.position.set(x, E.camY, 0); spin.push([g, .5]); return g;
  })),
  vvt: () => {
    const c = (x, m) => { const g = group(lathe([[0, -.014], [.04, -.014], [.043, -.01], [.043, .01], [.04, .014], [0, .014]], 'z', 0, 0, 0, m, 40), lathe([[0, .014], [.018, .014], [.018, .02], [0, .02]], 'z', 0, 0, 0, M.steel, 30), rep(5, i => bolt('z', .029 * Math.cos(i * 1.257), .029 * Math.sin(i * 1.257), .014, .0042))); g.position.set(x, E.camY, .435); spin.push([g, .5]); return g; };
    return group(c(E.camIn, M.brass), c(E.camEx, M.steel),
      loft('z', [[.462, E.camIn, E.camY, .044, .048, 5], [.478, E.camIn, E.camY, .046, .05, 5], [.486, E.camIn, E.camY, .042, .046, 5], [.492, E.camIn, E.camY, .034, .038, 4]], M.plastic), rep(3, i => box(.05, .003, .003, E.camIn, .672 + i * .018, .4925, M.plastic, .001)), box(.03, .024, .02, E.camIn, .632, .478, M.conn, .003), [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => bolt('z', E.camIn + a * .037, E.camY + b * .04, .484, .0038)),
      rot(cyl(.011, .06, 'y', 1.512, .765, .432, M.steel), 'z', -.5), rot(box(.024, .026, .026, 1.528, .795, .432, M.conn, .003), 'z', -.5));
  },
  soupapes: () => group(E.z.map((z, i) => [[1, E.camEx], [-1, E.camIn]].map(([s]) => [-.018, .018].map(d => {
    const g = group(cyl(.0025, .075, 'y', 0, .037, 0, M.steel), cyl(s > 0 ? .0118 : .0138, .004, 'y', 0, 0, 0, M.steel, .006), rep(5, k => ring(.0085, .0011, 'y', 0, .046 + k * .005, 0, M.copper)), cyl(.0095, .003, 'y', 0, .071, 0, M.steel));
    g.position.set(E.x + s * .019, E.deck + .006, z + d); g.rotation.z = -s * .33; live.valves.push([g, i, -s, g.position.clone()]); return g;
  })))),
  courroies: () => group(serpentine([[E.x, E.y, .069, 1], [1.618, .352, .052, 1], [1.604, .462, .043, -1], [1.66, .575, .029, 1], [...TEND, .029, -1]], BZ, .02, both(M.rubber))),
  tendeur: () => { const g = group(lathe([[.01, -.012], [.025, -.012], [.029, -.012], [.029, .012], [.025, .012], [.023, .006], [.01, .006]], 'z', 0, 0, 0, M.plastic, 40), bolt('z', 0, 0, .006, .007)); g.position.set(...TEND, BZ); spin.push([g, -2.4]); return group(g, plate2([[1.44, .555], [1.468, .54], [1.535, .505], [1.54, .532], [1.485, .585], [1.45, .585]], .012, 'z', .466, M.alu, .012, .003), cyl(.022, .02, 'z', 1.462, .565, .474, M.alu), bolt('z', 1.462, .565, .484, .006)); },
  pompeeau: () => { const p = group(lathe([[.012, -.01], [.02, -.01], [.041, -.011], [.043, -.011], [.043, .011], [.041, .011], [.036, .006], [.02, .004], [.012, .008]], 'z', 0, 0, 0, M.pulley, 48), rep(4, i => bolt('z', .021 * Math.cos(i * 1.571), .021 * Math.sin(i * 1.571), .005, .0036))); p.position.set(1.604, .462, BZ); spin.push([p, -1.6]);
    return group(p, lathe([[0, -.034], [.036, -.034], [.036, -.012], [.024, 0], [.016, .016], [0, .016]], 'z', 1.604, .462, .468, M.alu, 40), plate2([[1.52, .42], [1.575, .425], [1.625, .425], [1.642, .462], [1.625, .5], [1.575, .5], [1.52, .51]], .014, 'z', .43, M.alu, .014, .003), [[1.555, .436], [1.622, .436], [1.622, .489], [1.555, .489]].map(([x, y]) => bolt('z', x, y, .444, .0045))); },
  thermostat: () => group(lathe([[0, 0], [.034, 0], [.034, .012], [.028, .016], [.024, .032], [0, .034]], 'x', 1.54, .47, .3, M.alu, 36), lathe([[0, 0], [.0165, 0], [.0165, .028], [.0185, .031], [.0165, .038], [0, .038]], 'x', 1.57, .47, .3, M.alu, 28), [-1, 1].map(s => [box(.012, .02, .02, 1.546, .47 + s * .034, .3, M.alu, .005), bolt('x', 1.552, .47 + s * .036, .3, .005)])),
  durites: () => { const a = [[1.44, .665, .02], [1.52, .685, -.035], [1.68, .655, -.1], [1.8, .64, -.22], [1.895, .635, -.322]], b = [[1.6, .47, .3], [1.7, .456, .302], [1.79, .385, .315], [1.895, .345, .322]], r = t => .0175 + (t < .05 || t > .95 ? .0015 : 0); return group(hose(a, r, M.rubber, 80, 18), hose(b, r, M.rubber, 60, 18), [[a, .04], [a, .96], [b, .05], [b, .95]].map(([p, t]) => clampAt(p, t, .0195, M.steel))); },
  condenseur: () => group(box(.012, .33, .58, 1.972, .49, 0, LABEL.ailettes(28, 18), .001), [-1, 1].map(s => lathe([[0, -.17], [.009, -.17], [.011, -.165], [.011, .165], [.009, .17], [0, .17]], 'y', 1.972, .49, s * .295, M.alu, 20)), lathe([[0, -.15], [.014, -.15], [.018, -.144], [.018, .144], [.014, .15], [0, .15]], 'y', 1.968, .49, .325, M.alu, 24), hose([[1.63, .435, .368], [1.72, .47, .4], [1.8, .6, .42], [1.92, .66, .35], [1.97, .635, .3]], .0085, M.alu, 60, 14), hose([[1.606, .435, .35], [1.725, .5, .365], [1.765, .66, .46], [1.6, .77, .53], [1.3, .8, .53], [1.08, .8, .48], [.97, .7, .4]], t => t > .3 && t < .6 ? .011 : .0085, M.alu, 80, 14)),

  /* ---- admission, derrière le moteur ---- */
  filtreair: () => group(flip(loft('y', [[.565, 1.63, -.3, .1, .082, 7], [.575, 1.63, -.3, .108, .09, 7], [.69, 1.63, -.3, .118, .1, 8], [.695, 1.63, -.3, .126, .108, 8], [.703, 1.63, -.3, .126, .108, 8]], M.plastic), loft('y', [[.705, 1.63, -.3, .126, .108, 8], [.713, 1.63, -.3, .126, .108, 8], [.716, 1.63, -.3, .118, .1, 8], [.742, 1.63, -.3, .112, .094, 7], [.752, 1.63, -.3, .1, .082, 6]], M.plastic), rep(7, i => box(.17, .006, .005, 1.63, .753, -.36 + i * .02, M.plastic, .002)), [[-1, -.05], [-1, .05], [1, -.05], [1, .05]].map(([s, x]) => box(.016, .034, .005, 1.63 + x, .703, -.3 + s * .11, M.steel, .002)), rep(5, i => [-1, 1].map(s => box(.005, .1, .006, 1.57 + i * .03, .63, -.3 + s * .094, M.plastic, .002))))),
  collecteur: () => flip(loft('z', [[.012, 1.712, .505, .036, .036, 2.4], [.03, 1.712, .505, .047, .046, 2.6], [.35, 1.715, .5, .049, .048, 2.6], [.375, 1.715, .5, .034, .034, 2.4]], M.plastic), E.z.map(z => [hose([[1.552, .66, z], [1.6, .67, z], [1.685, .668, z], [1.75, .63, z], [1.768, .56, z], [1.745, .505, z]], t => .0225 + .002 * Math.cos(t * Math.PI * 2), M.plastic, 60, 22), [-.011, .011].map(d => hose([[1.612, .6935, z + d], [1.69, .69, z + d], [1.769, .645, z + d], [1.791, .57, z + d]], .0024, M.plastic, 40, 6)), rep(7, i => { const c = new THREE.CatmullRomCurve3([V(1.612, .694, z), V(1.69, .6905, z), V(1.7695, .6455, z), V(1.7915, .57, z)]).getPointAt(i / 6); return box(.004, .004, .022, c.x, c.y, z, M.plastic, .001); }), loft('x', [[1.552, z, .662, .036, .029, 3.4], [1.564, z, .662, .036, .029, 3.4], [1.572, z, .664, .025, .024, 2.4]], M.plastic)]),
    rep(3, i => plate2([[1.66, .665], [1.738, .63], [1.762, .57], [1.752, .53], [1.7, .575]], .005, 'z', E.z[i] - .044, M.plastic, .02, .001)), box(.012, .03, .34, 1.558, .662, .23, M.plastic, .004), rep(5, i => bolt('x', 1.564, i % 2 ? .686 : .638, .065 + i * .083, .0045)), rep(8, i => box(.09, .005, .004, 1.715, .455, .05 + i * .042, M.plastic, .001))),
  purge: () => group(cyl(.016, .055, 'z', 1.165, .735, .315, M.plastic), box(.022, .024, .024, 1.165, .756, .315, M.conn, .003), tube([[1.165, .735, .288], [1.15, .71, .26], [1.12, .6, .24], [1.155, .55, .23]], .0065, M.rubber), tube([[1.165, .735, .342], [1.12, .75, .37], [1.05, .78, .33], [1.0, .79, .2]], .0065, M.rubber)),
  rampe: () => group(lathe([[0, -.178], [.009, -.178], [.012, -.172], [.012, .172], [.009, .178], [0, .178]], 'z', 1.318, .742, .235, M.steel, 28), E.z.map(z => [rot(lathe([[0, 0], [.0115, 0], [.0115, .024], [.008, .028], [0, .028]], 'y', 1.334, .72, z, M.steel, 24), 'z', .657), box(.012, .026, .012, 1.338, .728, z + .026, M.steel, .003), bolt('y', 1.338, .741, z + .026, .0045)]), hose([[1.318, .742, .058], [1.31, .745, .02], [1.27, .765, -.02], [1.2, .75, -.07], [1.15, .72, -.1]], t => t < .06 || t > .94 ? .008 : .0045, M.rubber, 50, 12)),
  injecteurs: () => group(E.z.map(z => { const g = group(cyl(.008, .05, 'y', 0, 0, 0, M.steel), cyl(.0045, .034, 'y', 0, -.04, 0, M.brass), box(.02, .018, .017, .012, .014, 0, M.green, .003), ring(.0065, .0016, 'y', 0, -.03, 0, M.rubber)); g.rotation.z = .657; g.position.set(1.348, .702, z); return g; })),
  conduite: () => group(tube([[-.63, .42, -.2], [-.45, .3, -.4], [0, .19, -.42], [.8, .19, -.42], [.98, .32, -.32], [1.04, .6, -.18], [1.09, .7, -.12], [1.15, .72, -.1]], .006, M.brass, 90)),

  /* ---- échappement, devant le moteur ---- */
  refroidech: () => group(plate2([[.07, -.036], [.39, -.036], [.39, .03], [.07, .03]].map(([z, y]) => [z, .657 + y]), .034, 'x', 1.557, M.alu, .012, .004), box(.026, .014, .29, 1.574, .69, .225, M.alu, .005), rep(5, i => [cyl(.009, .036, 'x', 1.575, i % 2 ? .69 : .616, .07 + i * .08, M.alu), bolt('x', 1.592, i % 2 ? .69 : .616, .07 + i * .08, .0045)]), rep(4, i => box(.024, .003, .3, 1.574, .634 + i * .013, .23, M.alu, .001)), hose([[1.574, .69, .1], [1.574, .72, .085], [1.545, .725, .05], [1.49, .7, .025]], t => .0095 + (t < .08 || t > .92 ? .0015 : 0), M.rubber, 40, 14), cyl(.01, .03, 'y', 1.574, .705, .365, M.alu)),
  collecteurech: () => group(plate2([[.078, -.028], [.382, -.028], [.382, .028], [.078, .028]].map(([z, y]) => [z, .657 + y]), .009, 'x', 1.5915, M.rust, .012, .002), E.z.map(z => hose([[1.598, .657, z], [1.632, .652, lerp(z, .22, .12)], [1.672, .605, lerp(z, .22, .68)], [1.688, .54, lerp(z, .22, .9)]], t => .0185 + .0008 * Math.sin(t * 9), M.rust, 44, 18)), rep(5, i => bolt('x', 1.6005, i % 2 ? .677 : .637, .088 + i * .071, .0045)), lathe([[.03, 0], [.054, 0], [.054, .008], [.03, .008]], 'y', 1.691, .532, .22, M.rust, 40)),
  catalyseur: () => group(lathe([[0, 0], [.028, 0], [.034, .012], [.05, .034], [.053, .04], [.053, .056], [.0555, .058], [.0555, .064], [.053, .066], [.053, .112], [.05, .118], [.05, .14], [0, .142]], 'y', 1.691, .39, .22, M.rust, 44), plate2([[-.09, -.055], [.09, -.055], [.075, .075], [-.075, .075]].map(([z, y]) => [.22 + z, .47 + y]), .003, 'x', 1.758, M.shield, .02, .001), rep(4, i => box(.004, .1, .005, 1.762, .478, .16 + i * .04, M.shield, .002)), [-1, 1].map(s => bolt('x', 1.761, .45, .22 + s * .06, .0045)), lathe([[.028, -.004], [.046, -.004], [.046, .004], [.028, .004]], 'y', 1.691, .388, .22, M.rust, 6, 20)),
  egr: () => { const v = [1.262, .775]; return group(plate2([[1.345, .645], [1.4, .645], [1.4, .69], [1.345, .69]], .006, 'z', .04, M.steel, .012, .002), hose([[1.372, .668, .042], [1.366, .67, .012], [1.33, .69, -.008], [1.285, .735, .0], [1.264, .77, .035], [v[0], v[1], .07]], t => .0135 + (t > .15 && t < .55 ? .0012 * Math.sin(t * 260) : 0), M.steel, 120, 18),
    loft('z', [[.062, ...v, .03, .026, 5], [.068, ...v, .03, .026, 5], [.07, ...v, .027, .023, 5], [.19, ...v, .027, .023, 5], [.192, ...v, .032, .028, 5], [.2, ...v, .032, .028, 5]], M.alu), rep(4, i => box(.05, .004, .004, v[0], v[1] + .023, .088 + i * .026, M.alu, .001)), [.09, .165].map(z => cyl(.008, .03, 'x', 1.228, .785, z, M.alu)), hose([[1.215, .785, .165], [1.17, .79, .16], [1.12, .74, .1], [.965, .72, .06]], .0095, M.rubber, 40, 14), hose([[1.215, .785, .09], [1.18, .775, .05], [1.19, .66, .0], [1.2, .585, -.03]], .0085, M.rubber, 40, 14),
    box(.054, .05, .05, v[0], v[1], .226, M.alu, .008), lathe([[0, 0], [.021, 0], [.023, .004], [.023, .04], [.018, .048], [0, .048]], 'z', v[0], v[1], .25, M.plastic, 32), box(.02, .022, .022, v[0], v[1] + .026, .275, M.conn, .003),
    hose([[v[0], .755, .225], [v[0], .728, .226], [v[0] - .002, .708, .23]], .013, M.dark, 20, 16), loft('z', [[.1, 1.26, .708, .008, .007, 3], [.106, 1.26, .708, .014, .011, 3], [.355, 1.26, .708, .014, .011, 3], [.361, 1.26, .708, .008, .007, 3]], M.dark), E.z.map(z => cyl(.011, .02, 'y', 1.26, .697, z, M.dark))); },
  ligne: () => group(hose([[1.691, .385, .22], [1.682, .29, .21], [1.61, .2, .17], [1.45, .165, .13], [1.25, .168, .09], [.98, .19, .05], [.6, .19, .04], [-.2, .19, .04], [-.45, .19, .02], [-1.05, .2, .02], [-1.22, .27, .1], [-1.38, .29, .22], [-1.47, .29, .27]], t => .0235 + (t > .085 && t < .12 ? .004 + .002 * Math.sin(t * 1200) : 0), M.rust, 420, 20), rep(2, i => lathe([[.024, -.005], [.044, -.005], [.044, .005], [.024, .005]], 'x', .79 + i * .0105, .19, .045, M.rust, 6, 20)),
    loft('x', [[-.02, .04, .19, .025, .025, 2], [0, .04, .19, .04, .036, 2.2], [.3, .04, .19, .04, .036, 2.2], [.32, .04, .195, .025, .025, 2]], M.rust),
    loft('z', [[.075, -1.565, .3, .085, .068, 2.4], [.08, -1.565, .3, .105, .09, 2.5], [.09, -1.565, .3, .108, .093, 2.5], [.1, -1.565, .3, .1, .086, 2.5], [.46, -1.565, .3, .1, .086, 2.5], [.47, -1.565, .3, .108, .093, 2.5], [.48, -1.565, .3, .105, .09, 2.5], [.485, -1.565, .3, .085, .068, 2.4]], M.shield, { seg: 56 }), [.2, .33].map(z => loft('z', [[z - .006, -1.565, .3, .1, .086, 2.5], [z, -1.565, .3, .103, .089, 2.5], [z + .006, -1.565, .3, .1, .086, 2.5]], M.shield, { cap: false })), hose([[-1.575, .28, .48], [-1.63, .26, .53], [-1.68, .25, .54], [-1.765, .243, .54]], .021, M.rust, 40, 20), hose([[-1.7, .248, .54], [-1.79, .243, .54]], t => .0255 + (t > .95 ? .0015 : 0), M.steel, 20, 28), [[-.45, .05], [-1.1, .05], [-1.5, .3]].map(([x, z]) => [tube([[x, .2, z], [x, .25, z + .03], [x, .3, z + .03]], .005, M.steel, 12), box(.02, .04, .028, x, .31, z + .03, M.rubber, .006)])),
  af: () => group(sensor(1.722, .548, .22, [-1, -.3, 0], M.steel, 1.1), tube([[1.765, .568, .22], [1.785, .62, .19], [1.74, .7, .1], [1.62, .74, .0]], .0035, M.rubber)),
  ho2s: () => group(sensor(.9, .232, .046, [0, -1, 0], M.steel, 1.1), tube([[.9, .275, .046], [.92, .32, -.03], [.98, .36, -.1]], .0035, M.rubber)),
  cmp: () => group([E.camIn, E.camEx].map(x => sensor(x, .79, .062, [0, -1, 0], M.conn, 1.05))),
  boitefusiblesb: () => group(loft('y', [[.66, 1.52, .6, .062, .045, 7], [.672, 1.52, .6, .07, .052, 7], [.735, 1.52, .6, .074, .055, 7], [.74, 1.52, .6, .079, .06, 7], [.752, 1.52, .6, .079, .06, 7]], M.plastic), loft('y', [[.753, 1.52, .6, .08, .061, 7], [.775, 1.52, .6, .078, .059, 7], [.785, 1.52, .6, .066, .048, 6]], M.plastic), rep(4, i => box(.1, .003, .004, 1.52, .787, .575 + i * .016, M.plastic, .001)), box(.02, .03, .006, 1.52, .745, .537, M.plastic, .002)),
  canister: () => { const g = group(loft('y', [[.29, -.83, -.19, .05, .06, 6], [.297, -.83, -.19, .056, .066, 6], [.366, -.83, -.19, .056, .066, 6], [.374, -.83, -.19, .05, .06, 6]], M.plastic), rep(4, i => box(.08, .005, .004, -.83, .376, -.22 + i * .02, M.plastic, .001)), hose([[-.8, .37, -.17], [-.78, .405, -.17], [-.72, .412, -.18]], .008, M.rubber, 24, 12)); return g; },
});

/* ---------- organes remodelés dans Blender (organes.js) ---------- */
const cuit = new Map(); const cuite = m => { if (!cuit.has(m)) { const c = m.clone(); c.vertexColors = true; cuit.set(m, c); } return cuit.get(m); }; // ombrage des creux par sommet
const TRANSLU = mat('#e8ebe4', 0, .38, { transparent: true, opacity: .55 }), organe = (n, m) => Object.keys(ORGANES).filter(k => k.split('@')[0] === n).map(k => mesh(deBlender(ORGANES[k]), ORGANES[k].m === 'translucide' ? TRANSLU : cuite(m || M[ORGANES[k].m])));
['batterie', 'cableneg', 'fusibleprincipal', 'ecm', 'boitefusibles', 'boitefusiblesb', 'abs', 'radiateur', 'ventilateur', 'vase', 'durites', 'conduitair', 'klaxon', 'filtrehuile', 'bobines', 'fusiblesint', 'bcm', 'pmc', 'srs', 'dlc', 'contacteurcle', 'app', 'comodo', 'anglevolant', 'eps', 'pulseur', 'combine'].forEach(id => BUILD[id] = () => group(organe(id)));
const placer = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; return o; };
remake('batterie', g => group(g, placer(mesh(new THREE.PlaneGeometry(.13, .065), LABEL.batterie), 1.7057, .70, -.37, Math.PI / 2)));
remake('ecm', g => group(g, placer(mesh(new THREE.PlaneGeometry(.07, .034), LABEL.ecm), 1.33, .738, -.4645)));
remake('radiateur', g => group(g, box(.022, .35, .606, 1.93, .49, 0, LABEL.ailettes(26, 24), .002)));
remake('ventilateur', g => { const f = group(organe('ventilateur_helice')); f.position.set(1.868, .49, .08); f.userData.fan = 1; return group(g, f); });
remake('combine', g => { const f = mesh(new THREE.PlaneGeometry(.27, .121), LABEL.cadran); f.rotation.y = -Math.PI / 2; f.position.set(.6262, .955, -.36); return group(g, f); });
remake('essuie', g => { g.children.slice(0, 3).forEach(o => g.remove(o)); return group(g, organe('essuie_moteur')); });
remake('filtreair', g => group(g, organe('ecope')));
// débitmètre à fil chaud sur le manchon de sortie du filtre : axes locaux z = sens de l'air, y = extraction
const MAFP = V(1.292, .731, -.172), MAFX = V(.9615, 0, .275), MAFC = V(1.292, .779, -.172), MAFFIL = [[1.2755, .7905, -.115], [1.262, .790, -.082], [1.225, .770, -.070], [1.195, .725, -.085], [1.185, .660, -.110]];
const surMaf = (p, ...o) => { const g = group(...o); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(MAFX.clone().normalize(), V(0, 1, 0), V(-MAFX.z, 0, MAFX.x).normalize())); g.position.copy(p); return g; };
const PAPC = V(1.195, .530, -.035), VOLET0 = .10; // axe du papillon, volet presque fermé au repos
BUILD.papillon = () => { const v = group(organe('v_volet')), g = group(organe('v_papillon'), v); v.rotation.x = VOLET0; g.position.copy(PAPC); return g; };
BUILD.maf = () => group(surMaf(MAFP, organe('v_manchon')), surMaf(MAFC, organe('v_maf'), organe('v_fiche'), [-1, 1].map(s => { const g = group(organe('v_vismaf')); g.position.set(s * .023, .0036, 0); return g; })), hose(MAFFIL, .0042, M.rubber, 40, 10));
BUILD.embrayage = () => { const g = group(organe('embrayage_volant')); g.position.set(E.x, E.y, 0); spin.push([g, 1]); return group(g); };
const contacteur = (id, m, x, y, z) => { BUILD[id] = () => { const g = group(organe('ctc_corps', m), organe('ctc_tige')); g.position.set(x, y, z); return group(g); }; };
contacteur('contactdem', M.orange, .775, .62, -.52); contacteur('cpp', M.conn, .815, .66, -.52); contacteur('contstop', M.white, .815, .64, -.36);
sensor = (x, y, z, dir = [0, -1, 0], m = M.conn, s = 1) => { const g = group(organe('cap_corps', m), organe('cap_tige'), organe('cap_ecrou')); g.scale.setScalar(s); g.quaternion.setFromUnitVectors(V(0, -1, 0), V(...dir).normalize()); g.position.set(x, y, z); return group(g); };

// niveaux et bougies : accès d'entretien
const LIEU = { huile: [1.43, .840, .378], jauge: [1.622, .800, .046], frein: [1.135, .800, -.475], lave: [1.655, .79, .435], bougie: z => [E.x, .652, z] };
const poseA = (p, ...o) => { const g = group(...o); g.position.set(...p); return g; };
BUILD.bouchonhuile = () => group(cyl(.0185, .055, "y", 1.43, .795, .378, M.dark), poseA(LIEU.huile, organe('p_goulot'), organe('p_remplissage')));
BUILD.jaugehuile = () => group(poseA(LIEU.jauge, organe('o_jauge')), cyl(.0052, .20, 'y', 1.622, .692, .046, M.steel), box(.03, .004, .016, 1.606, .70, .046, M.steel, .001));
BUILD.bocalfrein = () => group(poseA(LIEU.frein, organe('p_bocal')), poseA([LIEU.frein[0], .864, LIEU.frein[2]], organe('p_bocalcap')), lathe([[0, -.045], [.05, -.045], [.082, -.03], [.088, -.022], [.088, -.014], [.08, .0], [.03, .022], [0, .024]], 'x', 1.020, .782, LIEU.frein[2], M.dark, 48));
BUILD.lavevitre = () => group(poseA(LIEU.lave, organe('p_lave')), poseA([LIEU.lave[0], LIEU.lave[1] + .003, LIEU.lave[2]], organe('p_lavecap')));
BUILD.bougies = () => group(E.z.map(z => poseA(LIEU.bougie(z), organe('p_bougie'))));
Object.assign(EXPLODE, { bouchonhuile: [0, 1.12, 0], jaugehuile: [.36, .5, -.1], bocalfrein: [-.3, .5, -.2], lavevitre: [.1, .4, .3] });
if (typeof ORGANES !== 'undefined' && ORGANES['vase@1']) ORGANES['vase@1'].m = 'rose'; // liquide Toyota Super Long Life : rose

// freins avant remodelés dans Blender : moyeu, disque ventilé, chape, étrier flottant, plaquettes
const FREIN = { x: 1.285, y: .311, z: .69, a: 1.35 }; // l'étrier est à l'arrière du disque
function piecesFrein(s) { // repère local : axe z vers l'extérieur ; miroir à gauche
  const o = n => Object.keys(ORGANES).filter(k => k.split('@')[0] === n).map(k => mesh(deBlender(ORGANES[k], s < 0), cuite(M[ORGANES[k].m]))), pq = (dz, dos) => { const g = group(o('f_plaquette'), o('f_garniture')); if (dos) g.rotation.y = Math.PI; g.position.z = s * dz; return g; };
  return { disque: group(o('f_disque')), moyeu: group(o('f_moyeu')), support: group(o('f_support')), etrier: group(o('f_etrier')), piston: group(o('f_piston')), pext: pq(.0220), pint: pq(-.0220, true), vis: [-1, 1].map(k => { const v = group(o('f_colonnette')); v.position.set(k * .069, .149, -s * .0600); return v; }) };
}
const poseFrein = s => { const g = new THREE.Group(); g.position.set(FREIN.x, FREIN.y, s * FREIN.z); return g; };
const flexible = s => hose([[1.165, .345, s * .628], [1.195, .405, s * .610], [1.208, .464, s * .604], [1.190, .520, s * .592], [1.14, .545, s * .575]], .0055, M.rubber, 40, 10);
// jambes de force avant : origine sous la chapelle ; dans le châssis, leurs matières suivent la transparence du cadre
const JAMBE = { x: 1.268, y: .786, z: .588 }, CADRE = {}, cadre = k => { if (!CADRE[k]) FRAME.push(CADRE[k] = cuite(M[k]).clone()); return CADRE[k]; };
const orgA = (n, s, f = k => cuite(M[k])) => Object.keys(ORGANES).filter(k => k.split('@')[0] === n).map(k => mesh(deBlender(ORGANES[k], s < 0), f(ORGANES[k].m)));
const poseY = (y, L) => { const g = group(L); g.position.y = y; return g; }, vers = (L, p, y, x, e = 1) => { const g = group(L), Y = V(...y), X = V(...x); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, X.clone().cross(Y))); g.position.set(...p); g.scale.setScalar(e); return g; };
const HAUTS = { support: 0, e33: -.0447, palier: -.0500, coupelle: -.0595, butee: -.0560, soufflet: -.0680, ressort: -.1960, amorto: 0 };
function jambeAvant(s) { // jambe complète avec ses fixations, dans le châssis
  const o = (n, y = 0) => poseY(y, orgA(n, s, cadre)), g = group(o('x_support'), o('x_ecrou', HAUTS.e33), o('x_palier', HAUTS.palier), o('x_coupelle', HAUTS.coupelle), o('x_butee', HAUTS.butee), o('x_soufflet', HAUTS.soufflet), o('x_ressort', HAUTS.ressort), o('x_isolant', -.2010), o('x_amorto'), o('x_support2'), o('x_ecrou', .0100), o('x_capuchon'),
    [-.345, -.390].map(y => [vers(orgA('x_boulon', 1, cadre), [0, y, s * .040], [0, 1, 0], [1, 0, 0]), vers(orgA('x_ecrou', 1, cadre), [.0206, y, s * .040], [1, 0, 0], [0, 1, 0], 1.02)]), vers(orgA('x_ecrou', 1, cadre), [-.046, -.242, s * -.0022], [0, 0, s], [1, 0, 0], .92), (() => { const b = group(orgA('x_bride', s, cadre), orgA('x_vis', s, cadre)); b.position.set(-.040, -.322, s * .0130); return b; })());
  g.position.set(JAMBE.x, JAMBE.y, s * JAMBE.z); g.userData.part = 'jambe' + s; return g;
}
const fuseeAvant = s => { const g = group(orgA('x_fusee', s, cadre)), b = group(orgA('x_biellette', s, cadre)); g.position.set(FREIN.x, FREIN.y, s * .600); b.position.set(1.222, .306, s * .557); b.userData.part = 'biellette' + s; return [g, b]; };
remake('freins', g => { [-1, 1].forEach(s => { const a = poseFrein(s), f = piecesFrein(s), t = group(f.support, f.etrier, f.piston, f.pext, f.pint, f.vis); t.rotation.z = FREIN.a; a.add(f.disque, f.moyeu, t); g.add(a, flexible(s)); }); return g; });

// vue éclatée : l'admission recule, l'échappement avance
Object.assign(EXPLODE, {
  collecteur: [-.4, .16, 0], map: [-.4, .3, 0], papillon: [-.42, .12, -.16], conduitair: [-.4, .3, -.26], maf: [-.3, .5, -.32], filtreair: [-.3, .28, -.42], purge: [-.4, .42, .06], ks: [-.22, .1, 0], rampe: [-.22, .42, 0], injecteurs: [-.15, .36, 0], egr: [-.34, .52, 0],
  refroidech: [.14, .24, 0], collecteurech: [.28, .24, 0], catalyseur: [.34, .08, 0], af: [.44, .3, 0], ho2s: [0, 0, 0], thermostat: [.2, .02, .06], durites: [.46, .3, -.12], pompeeau: [.18, .04, .5], alternateur: [.34, .2, .42], compresseur: [.34, -.06, .42], demarreur: [.42, -.2, -.34],
  tendeur: [.05, .2, .6], courroies: [0, .1, .8], vvt: [0, .55, .3], cmp: [0, .84, -.12], batterie: [.14, .42, -.36], cableneg: [.14, .56, -.36], fusibleprincipal: [.2, .56, -.3], boitefusiblesb: [.1, .35, .4], filtrehuile: [-.16, -.2, .02], ckp: [-.2, .06, .12],
});

/* ---------- pièces de fonderie affinées dans Blender (fonte.js) ---------- */
const octets = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
if (typeof FONTE !== 'undefined') Object.entries(FONTE).forEach(([id, d]) => remake(id, g => {
  const n0 = d.v * 3, p = new Uint16Array(octets(d.p).buffer), n = new Int8Array(octets(d.n).buffer), a = octets(d.a), P = new Float32Array(n0), N = new Float32Array(n0), C = new Float32Array(n0);
  for (let i = 0; i < n0; i++) { const k = i % 3; P[i] = d.lo[k] + p[i] / 65535 * (d.hi[k] - d.lo[k]); N[i] = n[i] / 127; C[i] = .22 + .78 * a[(i - k) / 3] / 255; }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(P, 3)); q.setAttribute('normal', new THREE.BufferAttribute(N, 3)); q.setAttribute('color', new THREE.BufferAttribute(C, 3)); q.setIndex(new THREE.BufferAttribute(new Uint16Array(octets(d.f).buffer), 1));
  const tourne = new Set(spin.map(s => s[0])), vieux = [], voir = o => { if (tourne.has(o)) return; if (o.isMesh && o.material === M[d.m]) vieux.push(o); o.children.forEach(voir); };
  voir(g); vieux.forEach(o => o.parent.remove(o)); return group(g, mesh(q, cuite(M[d.m])));
}));
