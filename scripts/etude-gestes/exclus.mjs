// ⚠️ NE PAS LANCER TEL QUEL (2026-12-09, soir) : la boucle d'annulation (jusqu'à 40 ⌘Z) a déroulé l'historique
// ANTÉRIEUR à la session et détruit la page de test. Avant toute reprise :
//   1) frein d'annulation : s'arrêter si la structure n'est pas restaurée après ~8 ⌘Z (jamais 40) ;
//   2) pour les types qui créent une page et font naviguer : PAS d'⌘Z après le retour — suppression par poignée
//      (« Déplacer dans la corbeille »), puis contrôle de structure.
// État : le type 0 « Page » est mesuré (exclus-0.json, restauration échouée) ; les 22 autres n'ont pas tourné.
// Variante de tous-blocs.mjs pour les types qui CRÉENT des pages, des bases ou des objets (accord explicite de l'auteur, 2026-12-09) :
// si la création ouvre une autre page, on revient à l'adresse de départ ; après annulation, on relève les NOUVELLES entrées de la
// barre latérale (pages créées), qui sont listées dans le journal pour être déplacées à la corbeille ensuite (exclus-nettoyer.mjs).
//   node exclus.mjs <dossier> <liste.json> [debut] [fin]
// La liste (type, libellé) vient du registre de la localisation ; les types qui créent des pages ou des bases,
// importent, appellent l'IA ou connectent un compte sont EXCLUS en amont (voir tous-blocs-exclus.json).
// Arrêts de sécurité : adresse de la page changée, nouvel onglet ouvert, structure non retrouvée.
import fs from 'node:fs';

const [, , dossier, listeChemin, debutArg, finArg] = process.argv;
const vus = new Set();
const liste = JSON.parse(fs.readFileSync(listeChemin, 'utf8')).filter(x => { const k = x.libelle; if (vus.has(k)) return false; vus.add(k); return true; })
  .slice(Number(debutArg || 0), finArg ? Number(finArg) : undefined);
const pause = ms => new Promise(r => setTimeout(r, ms));
const onglets = async () => (await fetch('http://127.0.0.1:9222/json/list').then(r => r.json())).filter(t => t.type === 'page');
const depart = await onglets();
const pages = depart.filter(t => /notion\.(com|so)/.test(t.url));
if (pages.length !== 1) { console.error(`pages Notion : ${pages.length}`); process.exit(1); }
const ws = new WebSocket(`ws://127.0.0.1:9222/devtools/page/${pages[0].id}`);
await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
let id = 0; const at = new Map();
ws.onmessage = ev => { const m = JSON.parse(ev.data); if (at.has(m.id)) { at.get(m.id)(m); at.delete(m.id); } };
const cdp = (method, params = {}) => new Promise(r => { const k = ++id; at.set(k, r); ws.send(JSON.stringify({ id: k, method, params })); });
const evalue = async e => { const m = await cdp('Runtime.evaluate', { expression: e, returnByValue: true }); if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.text); return m.result.result.value; };
const clic = async (x, y) => { await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 }); await pause(100); await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); };
const touche = async (key, code, vk, mods = 0) => { for (const type of ['rawKeyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: vk, modifiers: mods }); };
const tape = async txt => { for (const ch of txt) { const sp = ch === ' '; await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: ch, code: sp ? 'Space' : '', windowsVirtualKeyCode: sp ? 32 : 0, text: ch, unmodifiedText: ch }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: ch, code: sp ? 'Space' : '', windowsVirtualKeyCode: sp ? 32 : 0 }); await pause(35); } };
const norm = s => s.replace(/ /g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

const HAUT = `[...document.querySelectorAll('.notion-frame [data-block-id]')].filter(x => { const q = x.getBoundingClientRect(); return q.width > 200 && q.x >= 90 && q.x <= 110 && q.height > 0 && !x.parentElement.closest('.notion-frame [data-block-id]'); })`;
const STRUCT = `${HAUT}.map(x => [(String(x.className).match(/notion-([a-z_]+)-block/) || [, '?'])[1], (x.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 30).split(' Menu dépliant')[0]])`;
const MESURE = `(() => {
  const b = ${HAUT}.pop(); if (!b) return null;
  const R = e => { const q = e.getBoundingClientRect(); return [Math.round(q.x), Math.round(q.y), Math.round(q.width), Math.round(q.height)]; };
  const cs = getComputedStyle(b);
  const cadre = [b, ...b.querySelectorAll('div')].find(e => { const s = getComputedStyle(e); return s.backgroundColor !== 'rgba(0, 0, 0, 0)' || (s.borderStyle !== 'none' && parseFloat(s.borderWidth) > 0); });
  const ccs = cadre && getComputedStyle(cadre);
  const enfants = [...b.querySelectorAll('[data-block-id]')].map(e => (String(e.className).match(/notion-([a-z_]+)-block/) || [, '?'])[1]);
  return {
    type: (String(b.className).match(/notion-([a-z_]+)-block/) || [, b.querySelector('h5') ? 'h5' : '?'])[1],
    rect: R(b), texte: (b.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 120),
    enfants: enfants.slice(0, 12), iframes: b.querySelectorAll('iframe').length, images: b.querySelectorAll('img').length,
    boutons: [...new Set([...b.querySelectorAll('[role="button"],button')].map(e => (e.getAttribute('aria-label') || (e.innerText || '').trim()).slice(0, 40)).filter(Boolean))].slice(0, 12),
    champs: [...b.querySelectorAll('input,textarea,[placeholder],[data-placeholder]')].map(e => e.getAttribute('placeholder') || e.getAttribute('data-placeholder')).filter(Boolean).slice(0, 5),
    style: { padding: cs.padding, marges: cs.margin },
    cadre: ccs ? { rect: R(cadre), fond: ccs.backgroundColor, bordure: ccs.borderWidth + ' ' + ccs.borderStyle + ' ' + ccs.borderColor, rayon: ccs.borderRadius, padding: ccs.padding } : null,
  };
})()`;
const MENUS = `[...document.querySelectorAll('[role="menu"],[role="listbox"],[role="dialog"]')].filter(e => { const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0; }).map(e => { const q = e.getBoundingClientRect(); return { role: e.getAttribute('role'), rect: [Math.round(q.x), Math.round(q.y), Math.round(q.width), Math.round(q.height)], lignes: (e.innerText || '').split('\\n').map(x => x.trim()).filter(Boolean).slice(0, 25) }; })`;
const LATERALE = `[...document.querySelectorAll('[data-block-id]')].filter(e => !e.closest('.notion-frame')).map(e => [e.getAttribute('data-block-id'), (e.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 40)])`;
const fen = await evalue('({ w: innerWidth, h: innerHeight })');
fs.mkdirSync(dossier, { recursive: true });
const sortie = [];
const fin = code => { fs.writeFileSync(`${dossier}/exclus-${debutArg || 0}.json`, JSON.stringify(sortie, null, 1)); ws.close(); process.exit(code); };

try {
  const url0 = await evalue('location.href');
  const init = JSON.stringify(await evalue(STRUCT));
  const dernier = JSON.parse(init).pop();
  if (dernier[0] !== 'text' || dernier[1] !== '') throw new Error('le dernier bloc doit être un bloc texte vide');
  for (const { type, libelle } of liste) {
    const res = { type, libelle };
    const lat0 = new Map(await evalue(LATERALE));
    const pos = await evalue(`(() => { const b = ${HAUT}.pop(); const q = b.getBoundingClientRect(); return [Math.round(q.x + 40), Math.round(q.y + Math.min(q.height / 2, 20))]; })()`);
    await clic(pos[0], pos[1]); await pause(300);
    // Ligne neuve d'abord (le « / » ne déclenche le menu que sur une ligne fraîche, constat de l'auteur) : Entrée, puis « / ».
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }); await pause(400);
    await tape('/'); await pause(600);
    // Le menu ne s'ouvre pas toujours au premier « / » après une annulation : on efface et on retape (au plus 2 fois).
    const menuSlash = () => evalue(`[...document.querySelectorAll('[role="listbox"]')].some(e => e.getBoundingClientRect().width > 0)`);
    for (let essai = 0; essai < 2 && !(await menuSlash()); essai++) {
      await touche('Backspace', 'Backspace', 8); await pause(400); await tape('/'); await pause(700); res.relances = essai + 1;
    }
    // Filtre tapé MOT par mot : après chaque mot, si l'option exacte est visible on s'arrête. Le menu se referme quand
    // la requête ne donne plus rien (constaté avec « Lien vers… », « Aperçu de lien… ») : on ne tape donc pas plus que
    // nécessaire, et si le menu se ferme on efface le dernier mot et on garde la requête précédente.
    const exacte = () => evalue(`(() => { const lb = [...document.querySelectorAll('[role="listbox"]')].filter(e => e.getBoundingClientRect().width > 0)[0]; if (!lb) return false; const n = s => s.replace(/\\u00a0/g, ' ').replace(/\\s+/g, ' ').trim().toLowerCase(); return [...lb.querySelectorAll('[role="option"]')].some(e => n((e.innerText || '').split('\\n')[0]) === ${JSON.stringify(norm(libelle))}); })()`);
    const mots = libelle.replace(/\u00a0/g, ' ').split(' ');
    for (let k = 0; k < mots.length; k++) {
      const morceau = (k ? ' ' : '') + mots[k];
      await tape(morceau); await pause(450);
      if (!(await menuSlash())) { for (let j = 0; j < morceau.length; j++) await touche('Backspace', 'Backspace', 8); await pause(500); res.filtreCourt = mots.slice(0, k).join(' '); break; }
      if (await exacte()) break;
    }
    await pause(600);
    const option = await evalue(`(() => { const lb = [...document.querySelectorAll('[role="listbox"]')].filter(e => e.getBoundingClientRect().width > 0)[0]; if (!lb) return { erreur: 'pas de menu' }; const n = s => s.replace(/\\u00a0/g, ' ').replace(/\\s+/g, ' ').trim().toLowerCase(); const opts = [...lb.querySelectorAll('[role="option"]')].filter(e => e.getBoundingClientRect().height > 0); const cible = ${JSON.stringify(norm(libelle))}; const o = opts.find(e => n((e.innerText || '').split('\\n')[0]) === cible) || opts.find(e => n(e.innerText || '').startsWith(cible)); if (!o) return { erreur: 'option absente', premieres: opts.slice(0, 5).map(e => (e.innerText || '').replace(/\\s+/g, ' ').slice(0, 40)) }; o.scrollIntoView({ block: 'nearest' }); const q = o.getBoundingClientRect(); return { x: Math.round(q.x + q.width / 2), y: Math.round(q.y + q.height / 2), texte: (o.innerText || '').replace(/\\s+/g, ' ').slice(0, 80) }; })()`);
    if (option.erreur) { res.erreur = option.erreur; res.premieres = option.premieres; }
    else {
      res.option = option.texte;
      await clic(option.x, option.y); await pause(1200);
      res.menus = await evalue(MENUS);
      res.bloc = await evalue(MESURE);
      const cap = await cdp('Page.captureScreenshot', { format: 'png' }); if (cap.result?.data) { res.capture = `${type}.png`; fs.writeFileSync(`${dossier}/${type}.png`, Buffer.from(cap.result.data, 'base64')); }
    }
    for (let k = 0; k < 3 && (await evalue(MENUS)).length; k++) { await touche('Escape', 'Escape', 27); await pause(250); }
    if ((await evalue('location.href')) !== url0) {
      res.navigation = await evalue('location.href'); res.titreOuvert = await evalue('document.title');
      await evalue('history.back()'); await pause(2200);
      if ((await evalue('location.href')) !== url0) { await cdp('Page.navigate', { url: url0 }); await pause(3500); }
      if ((await evalue('location.href')) !== url0) { res.alerte = 'retour impossible'; sortie.push(res); console.error('ARRÊT : retour à la page de test impossible'); fin(3); }
      await pause(1200);
    }
    // Une intégration peut ouvrir une fenêtre de connexion : on ne clique JAMAIS dedans, on la referme (cible CDP) et on continue.
    { const apres = await onglets(); const nouveaux = apres.filter(t => !depart.some(d => d.id === t.id));
      if (nouveaux.length) { res.alerte = 'onglet ouvert puis fermé'; res.onglets = nouveaux.map(t => ({ titre: (t.title || '').slice(0, 40), url: (t.url || '').slice(0, 80) })); for (const t of nouveaux) await fetch('http://127.0.0.1:9222/json/close/' + t.id).catch(() => {}); await pause(600); if ((await onglets()).length !== depart.length) { sortie.push(res); console.error('ARRÊT : un onglet ne se ferme pas'); fin(3); } } }
    let ok = JSON.stringify(await evalue(STRUCT)) === init, n = 0;
    while (!ok && n < 40) { await touche('z', 'KeyZ', 90, 4); n++; await pause(350); ok = JSON.stringify(await evalue(STRUCT)) === init; }
    res.annulations = n; res.restaure = ok;
    await pause(800); { const lat1 = await evalue(LATERALE); res.nouvellesEntreesLaterales = lat1.filter(e => !lat0.has(e[0])); res.disparues = [...lat0].filter(([k]) => !lat1.some(e => e[0] === k)).map(e => e[1]); }
    await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(fen.w / 2), y: fen.h - 30, button: 'none', buttons: 0 });
    sortie.push(res);
    const b = res.bloc;
    console.log(`${res.navigation ? '[NAV ' + (res.titreOuvert || '').slice(0, 20) + '] ' : ''}${res.nouvellesEntreesLaterales && res.nouvellesEntreesLaterales.length ? '[+' + res.nouvellesEntreesLaterales.length + ' latérale(s)] ' : ''}${type.padEnd(24)} ${res.erreur ? 'ERREUR ' + res.erreur : `${b ? b.type : '?'} ${b ? b.rect.join('×') : ''} | ${b ? b.texte.slice(0, 50) : ''}${res.menus && res.menus.length ? ' | MENU ' + res.menus[0].lignes.slice(0, 4).join(' / ') : ''}`} | annul ${n} ${ok ? 'ok' : 'ÉCHEC'}`);
    if (!ok) { console.error('ARRÊT : structure initiale non retrouvée'); fin(3); }
  }
  console.log(`fini : ${sortie.length} bloc(s)`);
  fin(0);
} catch (e) { console.error('erreur :', e.message); fin(1); }
