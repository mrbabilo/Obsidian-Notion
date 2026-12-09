// Ouvre un à un les menus, pop-ups, onglets et sections repliées d'une page (CDP, port 9222), relève ce qui
// change, fait une capture, puis remet la page en état.
//
//   node etats.mjs <dossier-neuf> [max=8] [portée=.notion-frame]
//   node etats.mjs <dossier-neuf> --par-bloc        -> survole chaque bloc, puis ouvre les contrôles de SA rangée
//                                                     (les poignées n'existent qu'au survol)
//
// Portage en JavaScript de l'outil `web_page_states_capture` de Craft Anything
// (crates/engine/src/tools/website_tools.rs, commit 490f4d33eaf6, https://github.com/storytold/craft-anything).
// Copyright (c) 2026 ArtCraft Team and the Craft Anything contributors — licence MIT choisie parmi MIT/Apache-2.0 ;
// texte complet : LICENCE-craft-anything-MIT.txt (même dossier). Repris : la sélection des contrôles (FIND_STATES_JS),
// la lecture de l'état (STATE_JS), la qualification du changement (state_change) et la remise en état.
// Adaptations : s'attache au Chrome de l'auteur (pas de navigateur ouvert par Craft) ; recherche limitée à une portée
// (par défaut `.notion-frame`, la page sans la barre du haut ni la barre latérale) ; clic par vraie souris CDP au centre
// du contrôle (au lieu de `el.click()`, validé sur Notion) ; vérification finale que les contrôles sont revenus à leur
// état ; jusqu'à 8 contrôles. Page jetable de l'auteur uniquement.
import fs from 'node:fs';

const [, , dossier, maxArg, porteeArg] = process.argv;
const PAR_BLOC = maxArg === '--par-bloc';
const MAX = PAR_BLOC ? 8 : Math.min(8, Math.max(1, Number(maxArg || 8)));
const PORTEE = porteeArg || '.notion-frame';
const pause = ms => new Promise(r => setTimeout(r, ms));

if (!dossier) { console.log('usage : node etats.mjs <dossier-neuf> [max] [portée]'); process.exit(2); }
if (fs.existsSync(dossier)) { console.error(`le dossier existe déjà : ${dossier}`); process.exit(2); }

// Repris de FIND_STATES_JS (Craft Anything), plus la portée.
const TROUVE = `(() => {
  for (const old of document.querySelectorAll('[data-craft-state]')) old.removeAttribute('data-craft-state');
  const cap = (s, n) => String(s || '').replace(/\\s+/g, ' ').trim().slice(0, n);
  const shown = el => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; const s = getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none'; };
  const sel = '[aria-expanded="false"], [aria-haspopup]:not([aria-haspopup="false"]), [role="tab"][aria-selected="false"], details:not([open]) > summary';
  const racine = document.querySelector(${JSON.stringify(PORTEE)}) || document;
  const out = [];
  for (const el of racine.querySelectorAll(sel)) {
    if (out.length >= ${MAX}) break;
    if (!shown(el) || el.closest('form') || el.matches('[type="submit"]')) continue;
    const pop = el.getAttribute('aria-haspopup');
    const kind = el.matches('summary') ? 'section' : el.getAttribute('role') === 'tab' ? 'tab' : pop === 'dialog' ? 'dialog' : 'menu';
    el.setAttribute('data-craft-state', String(out.length));
    const r = el.getBoundingClientRect();
    out.push({ index: out.length, kind, label: cap(el.innerText || el.getAttribute('aria-label') || el.getAttribute('title'), 80), centre: [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)] });
  }
  return out;
})()`;

// Repris de STATE_JS (Craft Anything), plus le nombre de menus visibles et leur contenu.
const ETAT = i => `(() => {
  const el = document.querySelector('[data-craft-state="${i}"]');
  const seen = d => { const r = d.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const dialogs = Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"], dialog[open], [aria-modal="true"]')).filter(seen).length;
  const menus = Array.from(document.querySelectorAll('[role="menu"], [role="listbox"]')).filter(seen).map(m => { const r = m.getBoundingClientRect(); return { role: m.getAttribute('role'), rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], lignes: (m.innerText || '').split('\\n').map(x => x.trim()).filter(Boolean).slice(0, 40) }; });
  const details = el && el.parentElement && el.parentElement.tagName === 'DETAILS' ? el.parentElement.open : null;
  return { present: !!el, expanded: el ? el.getAttribute('aria-expanded') : null, label: el ? el.getAttribute('aria-label') : null, selected: el ? el.getAttribute('aria-selected') : null, open: details, dialogs, menus, url: location.href };
})()`;

// Repris de state_change (Craft Anything), plus « menu apparu » et « libellé changé ».
function changement(av, ap) {
  const out = [];
  if (ap.expanded === 'true' && av.expanded !== 'true') out.push('déplié');
  if (ap.selected === 'true' && av.selected !== 'true') out.push('onglet sélectionné');
  if (ap.open === true && av.open !== true) out.push('section ouverte');
  if (ap.dialogs > av.dialogs) out.push('dialogue apparu');
  if (ap.menus.length > av.menus.length) out.push('menu apparu');
  if (ap.label !== av.label) out.push(`libellé : « ${av.label} » → « ${ap.label} »`);
  if (ap.url !== av.url) out.push('adresse changée');
  return out;
}

try {
  const l = await fetch('http://127.0.0.1:9222/json/list').then(r => r.json());
  const p = l.filter(t => t.type === 'page' && /notion\.(com|so)/.test(t.url));
  if (p.length !== 1) throw new Error(`pages Notion trouvées : ${p.length} (attendu : 1)`);
  const ws = new WebSocket(`ws://127.0.0.1:9222/devtools/page/${p[0].id}`);
  await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = () => ko(new Error('WebSocket en échec')); });
  let id = 0; const attente = new Map();
  ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && attente.has(m.id)) { attente.get(m.id)(m); attente.delete(m.id); } };
  const cdp = (method, params = {}) => new Promise(r => { const k = ++id; attente.set(k, r); ws.send(JSON.stringify({ id: k, method, params })); });
  const evalue = async e => { const m = await cdp('Runtime.evaluate', { expression: e, returnByValue: true }); if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.text); return m.result.result.value; };
  const clic = async ([x, y]) => { await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 }); await pause(120); await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); };
  const echap = async () => { for (const type of ['rawKeyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); };
  const fen = await evalue('({ w: innerWidth, h: innerHeight })');
  const repos = async () => { await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(fen.w / 2), y: fen.h - 30, button: 'none', buttons: 0 }); await pause(300); };

  fs.mkdirSync(dossier, { recursive: true });
  const depart = await evalue('location.href');
  const trouves = await evalue(TROUVE);
  const etatsInitiaux = [];
  for (const c of trouves) etatsInitiaux.push(await evalue(ETAT(c.index)));
  const lignes = [];
  const traite = async (c, bloc) => {
    const av = await evalue(ETAT(c.index));
    await clic(c.centre); await pause(700);
    const ap = await evalue(ETAT(c.index));
    const chg = changement(av, ap);
    const ligne = { index: c.index, type: c.kind, libelle: c.label, centre: c.centre, changements: chg, menus: ap.menus };
    if (!chg.includes('adresse changée')) {
      const shot = await cdp('Page.captureScreenshot', { format: 'png' });
      if (shot.result?.data) { const nom = `etat-${lignes.length + 1}.png`; fs.writeFileSync(`${dossier}/${nom}`, Buffer.from(shot.result.data, 'base64')); ligne.capture = nom; }
    }
    // Remise en état (logique de Craft Anything) : Échap ; adresse changée → retour ; déplié → second clic.
    await echap(); await pause(300);
    const apresEchap = await evalue(ETAT(c.index));
    if (apresEchap.url !== depart) { await cdp('Page.navigate', { url: depart }); await pause(2500); await evalue(TROUVE); ligne.remise = 'retour à l\'adresse de départ'; }
    else if (apresEchap.expanded === 'true' || apresEchap.open === true) { await clic(c.centre); await pause(500); ligne.remise = 'second clic'; }
    else ligne.remise = 'Échap';
    if (bloc) ligne.bloc = bloc.texte;
    if (!bloc) await repos();   // en mode par bloc, la souris reste sur la rangée (sinon la poignée marquée est démontée)
    lignes.push(ligne);
    console.log(JSON.stringify({ ...ligne, menus: ligne.menus.map(m => `${m.role} ${m.rect.join('×')} : ${m.lignes.slice(0, 14).join(' | ')}`) }));
  };
  if (!PAR_BLOC) { for (const c of trouves) await traite(c, null); }
  else {
    // Survol de chaque bloc de premier niveau, puis contrôles dont le centre est dans la hauteur de SA rangée.
    const blocs = await evalue(`[...document.querySelectorAll('.notion-frame [data-block-id]')].filter(e => { const q = e.getBoundingClientRect(); return q.width >= 540 && q.x >= 90 && q.x <= 100 && q.height > 0; }).map(e => { const q = e.getBoundingClientRect(); return { texte: (e.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 20), haut: Math.round(q.y), bas: Math.round(q.y + q.height), centre: [Math.round(q.x + q.width / 2), Math.round(q.y + q.height / 2)] }; })`);
    for (const b of blocs) {
      await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: b.centre[0], y: b.centre[1], button: 'none', buttons: 0 }); await pause(250);
      const tous = await evalue(TROUVE);
      const rangee = tous.filter(c => c.centre[1] >= b.haut && c.centre[1] <= b.bas);
      if (!rangee.length) { lignes.push({ bloc: b.texte, changements: [], note: 'aucun contrôle à ouvrir dans la rangée' }); console.log(JSON.stringify({ bloc: b.texte, note: 'aucun contrôle' })); }
      for (const c of rangee) { await traite(c, b); }
      await repos();
      for (const c of rangee) trouves.push(c);
    }
  }
  // Vérification finale : chaque contrôle est revenu à son état initial.
  const ecarts = [];
  if (PAR_BLOC) { const r = await evalue(`[...document.querySelectorAll('[role="menu"],[role="listbox"],[role="dialog"],.notion-frame [aria-expanded="true"]')].filter(e => { const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0; }).length`); if (r) ecarts.push(`${r} menu(s)/contrôle(s) encore ouvert(s)`); }
  else for (let k = 0; k < trouves.length; k++) {
    const e = await evalue(ETAT(trouves[k].index));
    // Un contrôle qui n'existe qu'au survol (poignée) disparaît du DOM quand la souris part : ce n'est pas un écart.
    if (!e.present) { if (e.menus.length || e.dialogs > etatsInitiaux[k].dialogs) ecarts.push(trouves[k].label + ' (menu resté ouvert)'); continue; }
    if (e.expanded !== etatsInitiaux[k].expanded || e.selected !== etatsInitiaux[k].selected || e.menus.length || e.dialogs !== etatsInitiaux[k].dialogs) ecarts.push(trouves[k].label);
  }
  await evalue(`document.querySelectorAll('[data-craft-state]').forEach(e => e.removeAttribute('data-craft-state'))`);
  fs.writeFileSync(`${dossier}/etats.json`, JSON.stringify({ url: depart, portee: PORTEE, trouves: trouves.length, etats: lignes, ecartsFinaux: ecarts }, null, 1));
  console.log(`fini : ${lignes.length}/${trouves.length} contrôle(s) ouverts dans ${PORTEE} ; écarts après remise en état : ${ecarts.length ? ecarts.join(', ') : 'aucun'}`);
  ws.close();
} catch (e) { console.error('erreur :', e.message); process.exit(1); }
