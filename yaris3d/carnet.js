// Carnet d'entretien : échéances, historique, export. Tout reste dans le navigateur (localStorage), rien n'est envoyé.
const CARNET = (() => {
  const CLE = 'yaris-carnet';
  // km / mois : intervalle ; km1 / mois1 : première échéance si elle est différente ; ctrl : simple contrôle
  const PLAN = [
    { id: 'huile', n: 'Huile moteur et filtre', km: 15000, mois: 12, guide: 'vidange', src: ['ye', 'yt', 'y2'], note: "En usage sévère, par exemple beaucoup de trajets très courts, le calendrier de la Yaris précédente prévoit 7 500 km ou 6 mois." },
    { id: 'freinsav', n: 'Plaquettes et disques avant', ctrl: 1, km: 15000, mois: 12, guide: 'plaquettes', src: ['y2'], note: "C'est l'usure mesurée qui décide du remplacement, pas le kilométrage." },
    { id: 'pneus', n: 'Permutation des pneus', km: 10000, guide: 'pneus', src: ['yt'], note: 'Valeur Toyota pour toutes les deux roues motrices. Plus tôt si un pneu est abîmé ou descend sous 3 mm.' },
    { id: 'habitacle', n: "Filtre d'habitacle", km: 30000, guide: 'habitacle', src: ['ye', 'y2'], note: 'Routes poussiéreuses : tous les 15 000 km sur la Yaris précédente.' },
    { id: 'frein', n: 'Liquide de frein', km: 30000, mois: 24, guide: 'purge', src: ['y2'] },
    { id: 'freinsar', n: 'Freins arrière et frein à main', ctrl: 1, km: 30000, mois: 24, guide: 'tambours', src: ['y2'], note: 'Intervalle prévu pour des tambours. Avec des disques arrière, contrôlez-les en même temps que l\'avant.' },
    { id: 'air', n: 'Filtre à air', km: 60000, mois: 48, guide: 'air', src: ['ye', 'y2'] },
    { id: 'boite', n: 'Huile de boîte manuelle', ctrl: 1, km: 60000, mois: 48, guide: 'huileboite', src: ['y2'], note: 'Toyota prévoit un contrôle en usage normal, et un remplacement au même intervalle en usage sévère.' },
    { id: 'bougies', n: 'Bougies', km: 90000, guide: 'bougies', src: ['ye', 'y2'], note: 'Pour des bougies iridium ou platine, comme celles d\'origine.' },
    { id: 'refroid', n: 'Liquide de refroidissement', km: 90000, km1: 150000, guide: 'refroidissement', src: ['y2'], note: 'Avec le liquide Toyota Super Long Life, rose.' },
    { id: 'courroie', n: "Courroie d'accessoires", ctrl: 1, km: 15000, mois: 12, km1: 105000, mois1: 72, guide: 'courroie', src: ['y2'] },
    { id: 'ct', n: 'Contrôle technique', ctrl: 1, mois: 24, mois1: 48, guide: 'inspection', src: ['sp'], note: 'Échéance légale. En cas de contre-visite, le délai est de 2 mois : fiez-vous à la date du procès-verbal.' },
  ];
  const op = id => PLAN.find(o => o.id === id);
  const vide = () => ({ v: 1, km: null, kmDate: '', mec: '', plan: {}, notes: [], suppr: {}, reglage: 0, exporte: 0 });

  /* ---------- dates : toujours AAAA-MM-JJ, sans fuseau ---------- */
  const pad = (n, l = 2) => String(n).padStart(l, '0');
  const jour = (t = new Date()) => `${pad(t.getFullYear(), 4)}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
  const dateOk = s => { if (!/^\d{4}-\d\d-\d\d$/.test(s)) return false; const [a, m, j] = s.split('-').map(Number); return a > 1989 && a < 2100 && m > 0 && m < 13 && j > 0 && j <= new Date(a, m, 0).getDate(); };
  const plus = (s, n) => { const [a, m, j] = s.split('-').map(Number), t = a * 12 + m - 1 + n, A = Math.floor(t / 12), M = t % 12 + 1; return `${pad(A, 4)}-${pad(M)}-${pad(Math.min(j, new Date(A, M, 0).getDate()))}`; };
  const ecart = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

  /* ---------- calcul des échéances ---------- */
  const tri = L => [...L].sort((a, b) => b.date.localeCompare(a.date) || (b.km ?? -1) - (a.km ?? -1) || b.maj - a.maj);
  const faits = (id, d) => tri(d.notes.filter(n => n.ops.includes(id)));
  // compteur : le relevé le plus récent, saisi à part ou dans un entretien
  const compteur = d => [...d.notes.filter(n => n.km != null).map(n => ({ km: n.km, date: n.date })), ...(d.km != null ? [{ km: d.km, date: d.kmDate }] : [])].sort((a, b) => b.date.localeCompare(a.date) || b.km - a.km)[0] || null;
  const inter = (o, d) => d.plan[o.id] ? { ...d.plan[o.id], perso: 1 } : { km: o.km, mois: o.mois, km1: o.km1, mois1: o.mois1 };
  const BIENTOT = { km: 1500, jours: 45 };
  function echeance(o, d, auj = jour()) {
    const p = inter(o, d), f = faits(o.id, d)[0], c = compteur(d); let km = null, date = null, neuf = false;
    if (f) {
      if (p.km && f.km != null) km = f.km + p.km; if (p.mois) date = plus(f.date, p.mois);
      if (o.ctrl && km && p.km1) km = Math.max(km, p.km1); if (o.ctrl && date && p.mois1 && d.mec) { const m = plus(d.mec, p.mois1); if (m > date) date = m; }
    } else { // rien de noté : on part de la voiture neuve, tant que la première échéance n'est pas passée
      const k = p.km1 || p.km, m = p.mois1 || p.mois, fin = m && d.mec ? plus(d.mec, m) : null;
      if ((!k || c && c.km < k) && (!m || fin && fin >= auj)) { km = k || null; date = fin; neuf = true; }
    }
    const reste = km != null && c ? km - c.km : null, jours = date ? ecart(auj, date) : null, r = { o, p, f, km, date, reste, jours, neuf };
    if (reste == null && jours == null) return { ...r, etat: 'inconnu', manque: !f ? 'fait' : f.km == null ? 'kmfait' : 'compteur' };
    return { ...r, etat: reste != null && reste <= 0 || jours != null && jours < 0 ? 'retard' : reste != null && reste <= BIENTOT.km || jours != null && jours <= BIENTOT.jours ? 'bientot' : 'ok' };
  }
  const RANG = { retard: 0, bientot: 1, inconnu: 2, ok: 3 };
  const presse = e => Math.min(e.reste != null ? e.reste / 15000 : 9, e.jours != null ? e.jours / 365 : 9);
  const tout = (d, auj) => PLAN.map(o => echeance(o, d, auj)).sort((a, b) => RANG[a.etat] - RANG[b.etat] || (a.etat === 'inconnu' ? 0 : presse(a) - presse(b)));

  /* ---------- lecture d'un fichier ou du stockage : rien n'est repris sans vérification ---------- */
  const txt = (s, n) => typeof s === 'string' ? s.trim().slice(0, n) : '';
  const ent = (v, max) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? Math.round(v) : null;
  const obj = o => o && typeof o === 'object' && !Array.isArray(o) ? o : {};
  const KMAX = 999999, idOk = i => typeof i === 'string' && /^[a-z0-9]{4,30}$/.test(i);
  function propre(x) {
    const d = vide(); x = obj(x); if (!Array.isArray(x.notes)) return null;
    const km = ent(x.km, KMAX); if (km != null && dateOk(x.kmDate)) { d.km = km; d.kmDate = x.kmDate; }
    if (dateOk(x.mec)) d.mec = x.mec; d.reglage = ent(x.reglage, 9e15) || 0; d.exporte = ent(x.exporte, 9e15) || 0;
    const P = obj(x.plan); for (const o of PLAN) if (Object.hasOwn(P, o.id)) { const p = obj(P[o.id]), k = ent(p.km, KMAX), m = ent(p.mois, 240); if (k || m) d.plan[o.id] = { km: k || undefined, mois: m || undefined }; }
    const s = obj(x.suppr); for (const i of Object.keys(s)) if (idOk(i)) d.suppr[i] = ent(s[i], 9e15) || 0;
    const vus = new Set();
    for (const n of x.notes.map(obj)) {
      if (!idOk(n.id) || vus.has(n.id) || !dateOk(n.date)) continue;
      const ops = Array.isArray(n.ops) ? PLAN.map(o => o.id).filter(i => n.ops.includes(i)) : [], autre = txt(n.autre, 120); if (!ops.length && !autre) continue;
      const prix = typeof n.prix === 'number' && n.prix >= 0 && n.prix < 1e6 ? Math.round(n.prix * 100) / 100 : null;
      vus.add(n.id); d.notes.push({ id: n.id, date: n.date, km: ent(n.km, KMAX), ops, autre, piece: txt(n.piece, 200), prix, note: txt(n.note, 1000), maj: ent(n.maj, 9e15) || 0 });
    }
    return d;
  }
  // réunit deux carnets (ordinateur et téléphone) : pour chaque entretien, la version la plus récente gagne
  function reunit(a, b) {
    const d = { ...a, suppr: { ...a.suppr } }, M = new Map(a.notes.map(n => [n.id, n])); let ajoutes = 0, modifies = 0, retires = 0;
    for (const i in b.suppr) d.suppr[i] = Math.max(d.suppr[i] || 0, b.suppr[i]);
    for (const n of b.notes) { const v = M.get(n.id); if ((d.suppr[n.id] || 0) >= n.maj && d.suppr[n.id]) continue; if (!v) { M.set(n.id, n); ajoutes++; } else if (n.maj > v.maj) { M.set(n.id, n); modifies++; } }
    for (const [i, n] of M) if (d.suppr[i] && d.suppr[i] >= n.maj) { M.delete(i); retires++; }
    d.notes = [...M.values()]; if (b.km != null && (a.km == null || b.kmDate > a.kmDate || b.kmDate === a.kmDate && b.reglage > a.reglage)) { d.km = b.km; d.kmDate = b.kmDate; }
    if (b.reglage > a.reglage) { d.plan = b.plan; d.reglage = b.reglage; } if (b.mec && (!a.mec || b.reglage > a.reglage)) d.mec = b.mec;
    return { d, ajoutes, modifies, retires };
  }

  /* ---------- enregistrement ---------- */
  let D = vide(), dispo = true;
  function charge() { try { const s = localStorage.getItem(CLE); D = s && propre(JSON.parse(s)) || vide(); } catch (e) { D = vide(); try { localStorage.getItem(CLE); } catch (x) { dispo = false; } } }
  function garde() { try { localStorage.setItem(CLE, JSON.stringify(D)); dispo = true; } catch (e) { dispo = false; } return dispo; }
  charge();
  const json = () => JSON.stringify({ quoi: "Carnet d'entretien, Ma Yaris en 3D", ...D }, null, 1);
  const cel = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const noms = n => [...n.ops.map(i => op(i).n + (op(i).ctrl && i !== 'ct' ? ' (contrôle)' : '')), ...(n.autre ? [n.autre] : [])];
  const csv = () => '\ufeff' + [['Date', 'Kilométrage', 'Opérations', 'Pièces et produits', 'Prix (€)', 'Note'], ...tri(D.notes).map(n => [n.date.split('-').reverse().join('/'), n.km ?? '', noms(n).join(', '), n.piece, n.prix == null ? '' : n.prix.toFixed(2).replace('.', ','), n.note])].map(l => l.map(cel).join(';')).join('\r\n');
  return {
    PLAN, op, jour, dateOk, plus, ecart, echeance, tout, compteur, faits, tri, noms, inter, propre, reunit, vide, json, csv, charge, KMAX,
    get d() { return D; }, set d(x) { D = x; }, get dispo() { return dispo; }, garde,
    get aSauver() { return D.notes.filter(n => n.maj > D.exporte).length + Object.values(D.suppr).filter(t => t > D.exporte).length + (D.reglage > D.exporte ? 1 : 0); },
    note(n) { const t = Date.now(), i = D.notes.findIndex(x => x.id === n.id), m = { ...n, id: n.id || t.toString(36) + Math.random().toString(36).slice(2, 8), maj: t }; i < 0 ? D.notes.push(m) : D.notes[i] = m; return garde(); },
    retire(id) { D.notes = D.notes.filter(n => n.id !== id); D.suppr[id] = Date.now(); return garde(); },
    regle(x) { Object.assign(D, x, { reglage: Date.now() }); return garde(); },
    importe(s) { let x; try { x = propre(JSON.parse(s)); } catch (e) {} if (!x) return null; const r = reunit(D, x); D = r.d; r.garde = garde(); return r; },
  };
})();
