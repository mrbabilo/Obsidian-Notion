// ⚠️ NON TESTÉ — NE PAS LANCER TEL QUEL (2026-12-09, soir). La réécriture de ce soir n'a JAMAIS passé la
// vérification finale (dernier essai : texte de l'encadré corrompu par l'autoformat). Leçons relevées en
// conditions réelles, à réutiliser lors d'une reprise :
//   - sortir d'un conteneur (dépliant, citation, encadré) : Entrée (ligne enfant vide) puis ENCORE Entrée sur
//     l'enfant vide ; Maj+Tab le fait mais de façon aléatoire (parfois refusionné dans le conteneur) ;
//   - l'insertion par le menu slash laisse parfois une ligne vide AU-DESSUS ou EN DESSOUS du bloc créé ;
//   - l'autoformat « -- » → « — » corrompt le texte si le caret n'est pas re-vérifié immédiatement avant CHAQUE
//     frappe (le contrôle de sélection peut passer alors que le focus bascule après coup) ;
//   - suppression fiable : poignée → « Supprimer » (bloc normal) ou « Déplacer dans la corbeille » (bloc page) ;
//     le Retour arrière sur une ligne vide fusionne dans le bloc précédent et déplace le caret de façon asynchrone ;
//   - ⌘Z ne marche plus après une navigation (pile d'annulation perdue) : ne jamais compter dessus pour
//     restaurer une création de page/base.
// État de la page de test après l'incident : structure non conforme (voir .remember/remember.md).
// Construit la page de test dans une page Notion quasi VIDE (CDP, port 9222), par frappes, puis vérifie sa structure.
//   node preparer.mjs
// Contenu attendu, dans l'ordre (celui de l'étude du 2026-12-09) :
//   titre « Titre de la page » · « Bloc test » · Titre 1 · Titre 2 · Titre 3 · Titre 4 · Titre 1 dépliant ·
//   citation « Citation » · encadré « 💡 Encadré » · séparateur · texte vide (dernier bloc, point de départ).
// Refuse de travailler si le corps n'est pas vide (au plus un bloc vide).
// Leçons du 2026-12-09 (testé en conditions réelles après reconstruction complète de la page) :
//   - clic dans le TITRE : caret à la FIN (Touche fin) avant Entrée, sinon Entrée coupe le titre en deux ;
//   - pour SORTIR d'un conteneur (dépliant, citation, encadré) : Entrée (ligne enfant vide) puis ENCORE Entrée
//     — la deuxième Entrée sur l'enfant vide crée le voisin de niveau. Maj+Tab marche mais de façon aléatoire ;
//   - l'insertion par le menu slash peut LAISSER une ligne vide au-dessus du bloc créé : on la supprime ;
//   - l'encadré créé reprend la DERNIÈRE icône utilisée : on remet 💡 par le sélecteur (« ampoule » + Entrée).
const pause = ms => new Promise(r => setTimeout(r, ms));
const l = await fetch('http://127.0.0.1:9222/json/list').then(r => r.json());
const pages = l.filter(t => t.type === 'page' && /notion\.(com|so)/.test(t.url));
if (pages.length !== 1) { console.error(`pages Notion : ${pages.length}`); process.exit(1); }
const ws = new WebSocket(`ws://127.0.0.1:9222/devtools/page/${pages[0].id}`);
await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
let id = 0; const at = new Map();
ws.onmessage = ev => { const m = JSON.parse(ev.data); if (at.has(m.id)) { at.get(m.id)(m); at.delete(m.id); } };
const cdp = (method, params = {}) => new Promise(r => { const k = ++id; at.set(k, r); ws.send(JSON.stringify({ id: k, method, params })); });
const evalue = async e => { const m = await cdp('Runtime.evaluate', { expression: e, returnByValue: true }); if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.text); return m.result.result.value; };
const clic = async (x, y) => { await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 }); await pause(150); await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); };
const VK = { Enter: [13, 'Enter', '\r'], Tab: [9, 'Tab'], Escape: [27, 'Escape'], End: [35, 'End'], Backspace: [8, 'Backspace'] };
const touche = async (key, mods = 0) => { const [vk, code, text] = VK[key]; await cdp('Input.dispatchKeyEvent', { type: text && !mods ? 'keyDown' : 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers: mods, ...(text && !mods ? { text } : {}) }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers: mods }); await pause(350); };
const tape = async txt => { for (const ch of txt) { const sp = ch === ' '; await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: ch, code: sp ? 'Space' : '', windowsVirtualKeyCode: sp ? 32 : 0, text: ch, unmodifiedText: ch }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: ch, code: sp ? 'Space' : '', windowsVirtualKeyCode: sp ? 32 : 0 }); await pause(40); } await pause(300); };
const HAUT = `[...document.querySelectorAll('.notion-frame [data-block-id]')].filter(x => { const q = x.getBoundingClientRect(); return q.width > 200 && q.x >= 90 && q.x <= 110 && q.height > 0 && !x.parentElement.closest('.notion-frame [data-block-id]'); })`;
const STRUCT = `${HAUT}.map(x => [(String(x.className).match(/notion-([a-z_]+)-block/) || [, x.querySelector('h5') ? 'h5' : '?'])[1], (x.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 30)])`;
const DERNIER = `(() => { const top = ${HAUT}; const b = top[top.length - 1]; return [(String(b.className).match(/notion-([a-z_]+)-block/) || [, b.querySelector('h5') ? 'h5' : '?'])[1], (b.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 30)]; })()`;
const etape = (nom, ok, detail) => { console.log(`  ${nom}… ${ok ? 'ok' : 'ÉCHEC ' + JSON.stringify(detail || '')}`); if (!ok) { console.error(`étape « ${nom} » : page à corriger à la main`); process.exit(3); } };

// Menu slash : porté du flux de tous-blocs.mjs (59 réussites) : « / » avec relances, filtre MOT par mot en
// s'arrêtant dès que l'option exacte est visible (taper trop cache l'option), clic après scrollIntoView.
const menuSlash = () => evalue(`[...document.querySelectorAll('[role="listbox"]')].some(e => e.getBoundingClientRect().width > 0)`);
const slash = async libelle => {
  const norm = libelle.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  await tape('/'); await pause(600);
  for (let essai = 0; essai < 2 && !(await menuSlash()); essai++) { await touche('Backspace'); await pause(400); await tape('/'); await pause(700); }
  if (!(await menuSlash())) throw new Error(`le menu slash ne s'ouvre pas pour « ${libelle} »`);
  for (const mot of libelle.replace(/\u00a0/g, ' ').split(' ')) {
    const morceau = (libelle.startsWith(mot) ? '' : ' ') + mot;
    await tape(morceau); await pause(450);
    if (!(await menuSlash())) { for (let j = 0; j < morceau.length; j++) await touche('Backspace'); await pause(500); break; }
    if (await evalue(`(() => { const lb = [...document.querySelectorAll('[role="listbox"]')].filter(e => e.getBoundingClientRect().width > 0)[0]; if (!lb) return false; const n = s => s.replace(/\\u00a0/g, ' ').replace(/\\s+/g, ' ').trim().toLowerCase(); return [...lb.querySelectorAll('[role="option"]')].some(e => n((e.innerText || '').split('\\n')[0]) === ${JSON.stringify(norm)}); })()`)) break;
  }
  await pause(600);
  const option = await evalue(`(() => { const lb = [...document.querySelectorAll('[role="listbox"]')].filter(e => e.getBoundingClientRect().width > 0)[0]; if (!lb) return { erreur: 'pas de menu' }; const n = s => s.replace(/\\u00a0/g, ' ').replace(/\\s+/g, ' ').trim().toLowerCase(); const opts = [...lb.querySelectorAll('[role="option"]')].filter(e => e.getBoundingClientRect().height > 0); const cible = ${JSON.stringify(norm)}; const o = opts.find(e => n((e.innerText || '').split('\\n')[0]) === cible) || opts.find(e => n(e.innerText || '').startsWith(cible)); if (!o) return { erreur: 'option absente', premieres: opts.slice(0, 5).map(e => (e.innerText || '').replace(/\\s+/g, ' ').slice(0, 40)) }; o.scrollIntoView({ block: 'nearest' }); const q = o.getBoundingClientRect(); return { x: Math.round(q.x + q.width / 2), y: Math.round(q.y + q.height / 2) }; })()`);
  if (option.erreur) throw new Error(`option « ${libelle} » introuvable : ${JSON.stringify(option)}`);
  await clic(option.x, option.y); await pause(1200);
};

// Sort du conteneur courant : Entrée (ligne enfant vide) puis Entrée (voisin de niveau), vérifié sur la
// DERNIÈRE ligne de niveau — le caret doit s'y trouver dans un bloc texte vide.
const sortir = async nom => {
  await touche('End'); await pause(150);
  await touche('Enter'); await pause(400);
  await touche('Enter'); await pause(700);
  const dernier = await evalue(DERNIER);
  etape(`sortie ${nom}`, dernier[0] === 'text' && dernier[1] === '', dernier);
};

// Supprime une ligne vide de niveau restée AU-DESSUS du bloc créé (à l'index donné depuis la fin).
// Supprime une ligne vide de niveau restée près du bloc créé : poignée → « Supprimer » (pas de fusion :
// le Retour arrière fusionne dans le bloc précédent et déplace le caret de façon asynchrone).
const supprimeParPoignee = async (idx, nom) => {
  const cible = await evalue(`(() => { const el = ${HAUT}[${idx}]; if (!el) return null; el.scrollIntoView({ block: 'center' }); return 1; })()`);
  if (!cible) return false;
  await pause(400);
  const pos = await evalue(`(() => { const q = ${HAUT}[${idx}].getBoundingClientRect(); return { x: Math.round(q.x + q.width / 2), y: Math.round(q.y + Math.min(q.height / 2, 10)) }; })()`);
  await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pos.x, y: pos.y, button: 'none', buttons: 0 }); await pause(600);
  const poi = await evalue(`(() => { const e = [...document.querySelectorAll('[aria-label]')].find(x => /glisser/i.test(x.getAttribute('aria-label')) && x.getBoundingClientRect().width > 0); if (!e) return null; const q = e.getBoundingClientRect(); return { x: Math.round(q.x + q.width / 2), y: Math.round(q.y + q.height / 2) }; })()`);
  if (!poi) { console.log(`  ${nom} : poignée introuvable`); return false; }
  await clic(poi.x, poi.y); await pause(900);
  const sup = await evalue(`(() => { const lb = [...document.querySelectorAll('[role="listbox"],[role="menu"]')].filter(e => e.getBoundingClientRect().width > 0)[0]; if (!lb) return null; const it = [...lb.querySelectorAll('*')].find(e => (e.innerText || '').trim() === 'Supprimer' && e.getBoundingClientRect().height < 50); if (!it) return { menu: (lb.innerText || '').slice(0, 60) }; const q = it.getBoundingClientRect(); return { x: Math.round(q.x + q.width / 2), y: Math.round(q.y + q.height / 2) }; })()`);
  if (!sup || sup.menu) { for (let k = 0; k < 3; k++) await touche('Escape'); console.log(`  ${nom} : pas d'entrée Supprimer`, JSON.stringify(sup)); return false; }
  await clic(sup.x, sup.y); await pause(900);
  for (let k = 0; k < 3 && (await menuSlash()); k++) await touche('Escape');
  return true;
};
const videAuDessus = async (cls, nom) => {
  // top = STRUCT (paires type/texte), pas HAUT (éléments DOM) : top[i][0] y est le type du bloc.
  const idx = await evalue(`(() => { const top = ${STRUCT}; for (let i = top.length - 1; i >= 0; i--) { if ((String(top[i][0]) === ${JSON.stringify(cls)})) return i - 1; } return -1; })()`);
  if (idx < 1) return;
  const info = await evalue(`(() => { const el = ${HAUT}[${idx}]; const q = el.getBoundingClientRect(); return [(String(el.className).match(/notion-([a-z_]+)-block/) || [, '?'])[1], (el.innerText || '').trim()]; })()`);
  if (!(info[0] === 'text' && info[1] === '')) return;
  if (await supprimeParPoignee(idx, `ligne vide avant ${nom}`)) console.log(`  ligne vide en trop supprimée (avant ${nom})`);
};

// Icône de l'encadré : remet 💡 si le sélecteur la propose (l'encadré créé reprend la dernière icône utilisée).
const iconeLumiere = async () => {
  const ico = await evalue(`(() => { const b = [...document.querySelectorAll('.notion-frame .notion-callout-block')].filter(x => x.getBoundingClientRect().height > 0)[0]; const e = [...b.querySelectorAll('[aria-label]')].find(x => /ic[ôo]ne/i.test(x.getAttribute('aria-label'))); if (!e) return null; const q = e.getBoundingClientRect(); return { x: Math.round(q.x + q.width / 2), y: Math.round(q.y + q.height / 2) }; })()`);
  if (!ico) return;
  await clic(ico.x, ico.y); await pause(1000);
  const champ = await evalue(`(() => { const d = [...document.querySelectorAll('[role="dialog"]')].filter(e => e.getBoundingClientRect().width > 0)[0]; const inp = d && d.querySelector('input'); return inp ? { x: Math.round(inp.getBoundingClientRect().x + inp.getBoundingClientRect().width / 2), y: Math.round(inp.getBoundingClientRect().y + inp.getBoundingClientRect().height / 2) } : null; })()`);
  if (champ) {
    await clic(champ.x, champ.y); await pause(300);
    await tape('ampoule'); await pause(900);
    await touche('Enter'); await pause(800);
  }
  for (let k = 0; k < 3; k++) await touche('Escape');
};

// Épure : supprime toute ligne vide de niveau qui n'est pas la DERNIÈRE (relargage aléatoire des insertions slash,
// Épure : supprime toute ligne vide de niveau qui n'est pas la DERNIÈRE (relargage aléatoire des insertions slash,
// au-dessus ou en dessous du bloc créé), par poignée → « Supprimer » (aucun effet sur le caret).
const epure = async () => {
  for (let garde = 0; garde < 6; garde++) {
    const s = await evalue(STRUCT);
    const corps = s.slice(1);
    if (corps.length <= ATTENDU.length) return;
    const i = corps.findIndex((b, k) => k < corps.length - 1 && b[0] === 'text' && b[1] === '');
    if (i < 0) return;
    if (!(await supprimeParPoignee(i + 1, 'ligne vide en trop (épuration)'))) return;
    console.log('  épuration : ligne vide supprimée');
  }
};

const ATTENDU = [["text", 'Bloc test'], ['header', 'Titre 1'], ['sub_header', 'Titre 2'], ['sub_sub_header', 'Titre 3'], ['h5', 'Titre 4'], ['header', 'Titre 1'], ['quote', 'Citation'], ['callout', '💡 Encadré'], ['divider', ''], ['text', '']];

try {
  const depart = await evalue(STRUCT);
  const corps = depart.filter(b => b[0] !== 'page');
  if (corps.length > 1 || (corps[0] && corps[0][1] !== '')) throw new Error('la page n\'est pas vide : préparez une nouvelle page');
  // Caret dans le premier bloc du corps (ou dans le titre : caret à la FIN, puis Entrée).
  const p = await evalue(`(() => { const b = ${HAUT}.filter(x => !String(x.className).includes('notion-page-block'))[0] || ${HAUT}[0]; const q = b.getBoundingClientRect(); return [Math.round(q.x + 40), Math.round(q.y + Math.min(q.height / 2, 20)), String(b.className).includes('notion-page-block')]; })()`);
  await clic(p[0], p[1]); await pause(300);
  if (p[2]) { await touche('End'); await touche('Enter'); }   // titre : FIN avant Entrée (sinon Entrée le coupe)

  await tape('Bloc test'); await touche('Enter');
  await tape('# Titre 1'); await touche('Enter');
  await tape('## Titre 2'); await touche('Enter');
  await tape('### Titre 3'); await touche('Enter');
  await tape('#### Titre 4'); await touche('Enter');
  await slash('Titre dépliant 1'); await tape('Titre 1'); await sortir('dépliant'); await videAuDessus('header', 'dépliant');
  await tape('" Citation'); await sortir('citation');
  await slash('Encadré'); await tape('Encadré'); await sortir('encadré'); await videAuDessus('callout', 'encadré');
  // le caret peut se perdre (sélecteur d'icône, fusions) : on reclique la dernière ligne et on VÉRIFIE le caret
  // avant « --- » (l'autoformat '--' → '—' corrompt le texte si le caret est tombé dans un conteneur).
  for (let essai = 1; essai <= 3; essai++) {
    const d = await evalue(`(() => { const top = ${HAUT}; const q = top[top.length - 1].getBoundingClientRect(); return { x: Math.round(q.x + 40), y: Math.round(q.y + Math.min(q.height / 2, 20)) }; })()`);
    await clic(d.x, d.y); await pause(400);
    const car = await evalue(`(() => { const sel = getSelection(); let e = sel.anchorNode && sel.anchorNode.parentElement; while (e && !(e.getAttribute && e.hasAttribute('data-block-id'))) e = e.parentElement; if (!e) return null; const anc = []; let q = e.parentElement; while (q) { if (q.hasAttribute && q.hasAttribute('data-block-id')) anc.push(1); q = q.parentElement; } return { type: (String(e.className).match(/notion-([a-z_]+)-block/) || [, '?'])[1], niche: anc.length > 0 }; })()`);
    if (car && car.type === 'text' && !car.niche) break;
    console.log(`  caret mal placé avant « --- » (essai ${essai})`);
    if (essai === 3) throw new Error('caret jamais dans la dernière ligne de niveau avant le séparateur');
  }
  await tape('---'); await pause(900);
  let s = await evalue(STRUCT);
  let corpsFin0 = s.filter(b => b[0] !== 'page');
  if (JSON.stringify(corpsFin0[corpsFin0.length - 1]) !== '["divider",""]') {   // « --- » non converti : retape
    console.log('  « --- » non converti : nouvelle tentative');
    const d2 = await evalue(`(() => { const top = ${HAUT}; const q = top[top.length - 1].getBoundingClientRect(); return { x: Math.round(q.x + 40), y: Math.round(q.y + Math.min(q.height / 2, 20)) }; })()`);
    await clic(d2.x, d2.y); await pause(400);
    for (let k = 0; k < 4; k++) await touche('Backspace');
    await tape('---'); await pause(900);
    s = await evalue(STRUCT);
  }
  await epure();
  await iconeLumiere();
  s = await evalue(STRUCT);
  const corpsFin = s.filter(b => b[0] !== 'page');
  let ok = JSON.stringify(corpsFin) === JSON.stringify(ATTENDU);
  if (!ok) {
    // tolère une autre icône d'encadré (dernière icône utilisée), signale juste
    const tolere = corpsFin.map((b, i) => i === 7 && b[0] === 'callout' && b[1].endsWith('Encadré') ? ['callout', '💡 Encadré'] : b);
    ok = JSON.stringify(tolere) === JSON.stringify(ATTENDU);
    if (ok) console.log('  encadré : icône autre que 💡 (dernière icône utilisée) — toléré');
  }
  console.log(JSON.stringify({ structure: corpsFin, conforme: ok }, null, 1));
  if (!ok) { console.error('structure non conforme : corriger la page à la main avant de lancer l\'analyse'); process.exit(3); }
  ws.close();
} catch (e) { console.error('erreur :', e.message); process.exit(1); }
