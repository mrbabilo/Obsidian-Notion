// Dénombre ce que le menu slash PROPOSE réellement à ce compte (page Notion JETABLE, CDP, port 9222) :
//   node menu-slash.mjs <dossier>
// Dernier bloc (texte vide) → Entrée (ligne neuve) → « / » → défilement de la liste par pas, collecte des options et des
// titres de section → Échap → ⌘Z jusqu'à la structure initiale (contrôle après chaque annulation).
import fs from 'node:fs';

const [, , dossier] = process.argv;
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
const clic = async (x, y) => { await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 }); await pause(100); await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); };
const touche = async (key, code, vk, mods = 0, text) => { await cdp('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers: mods, ...(text ? { text } : {}) }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers: mods }); await pause(350); };
const HAUT = `[...document.querySelectorAll('.notion-frame [data-block-id]')].filter(x => { const q = x.getBoundingClientRect(); return q.width > 200 && q.x >= 90 && q.x <= 110 && q.height > 0 && !x.parentElement.closest('.notion-frame [data-block-id]'); })`;
const STRUCT = `${HAUT}.map(x => [(String(x.className).match(/notion-([a-z_]+)-block/) || [, '?'])[1], (x.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 30)])`;
const LISTE = `(() => { const lb = [...document.querySelectorAll('[role="listbox"]')].filter(e => e.getBoundingClientRect().width > 0)[0]; if (!lb) return null;
  const SECTIONS = ['Suggestions', 'Blocs de base', 'Blocs avancés', 'Média', 'Base de données', 'Intégrations', 'Importation', 'Création d’image', 'Blocs personnalisés', 'Bases de données synchronisées', 'Actions', 'À l’intérieur d’un bloc', 'Transformer en'];
  const n = s => s.replace(/\\u00a0/g, ' ').replace(/\\s+/g, ' ').trim();
  let section = null; const out = [];
  for (const e of lb.querySelectorAll('*')) {
    const t = n((e.innerText || '').split('\\n')[0]);
    if (e.getAttribute('role') === 'option') { const lignes = (e.innerText || '').split('\\n').map(n).filter(Boolean); out.push({ section, nom: lignes[0], suite: lignes.slice(1) }); }
    else if (e.children.length === 0 && !e.closest('[role="option"]') && SECTIONS.includes(n(e.innerText || ''))) section = n(e.innerText);   // titre de section (pas un mot à l'intérieur d'une option)
  }
  // La liste défile dans un ANCÊTRE (le listbox fait toute la hauteur du contenu) : on remonte jusqu'au premier défileur.
  const defile = (() => { let e = lb; while (e && e !== document.body) { if (e.scrollHeight > e.clientHeight + 4 && ['auto', 'scroll'].includes(getComputedStyle(e).overflowY)) return e; e = e.parentElement; } return lb; })();
  window.__defile = defile;
  return { options: out, scroll: [Math.round(defile.scrollTop), defile.scrollHeight, defile.clientHeight] };
})()`;
fs.mkdirSync(dossier, { recursive: true });
const sortie = {};
try {
  const init = JSON.stringify(await evalue(STRUCT));
  const dernier = JSON.parse(init).pop();
  if (dernier[0] !== 'text' || dernier[1] !== '') throw new Error('le dernier bloc doit être un bloc texte vide');
  const pos = await evalue(`(() => { const b = ${HAUT}.pop(); const q = b.getBoundingClientRect(); return [Math.round(q.x + 40), Math.round(q.y + Math.min(q.height / 2, 20))]; })()`);
  await clic(pos[0], pos[1]); await pause(300);
  await touche('Enter', 'Enter', 13, 0, '\r');
  await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: '/', code: 'Slash', windowsVirtualKeyCode: 191, text: '/' }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: '/', code: 'Slash', windowsVirtualKeyCode: 191 }); await pause(900);
  const vus = new Map(); let sections = new Set(); let relevesScroll = [];
  for (let pas = 0; pas < 60; pas++) {
    const r = await evalue(LISTE); if (!r) throw new Error('menu slash absent');
    relevesScroll.push(r.scroll);
    for (const o of r.options) { const cle = (o.section || '') + '|' + o.nom; if (!vus.has(cle)) vus.set(cle, o); if (o.section) sections.add(o.section); }   // clé = section + nom : un même nom dans deux sections compte deux fois
    const [top, total, haut] = r.scroll;
    if (top + haut >= total - 2) break;
    const c = await evalue(`(() => { const e = window.__defile; const q = e.getBoundingClientRect(); return [Math.round(q.x + q.width / 2), Math.round(q.y + q.height / 2)]; })()`);
    await cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: c[0], y: c[1], deltaX: 0, deltaY: 200 }); await pause(350);
  }
  const options = [...vus.values()];
  sortie.nombreOptions = options.length; sortie.sections = [...sections]; sortie.options = options; sortie.defilement = relevesScroll.slice(-3);
  const parSection = {}; for (const o of options) parSection[o.section || '(sans titre)'] = (parSection[o.section || '(sans titre)'] || 0) + 1;
  sortie.parSection = parSection;
  console.log('options distinctes dans le menu :', options.length, JSON.stringify(parSection));
  await touche('Escape', 'Escape', 27); await touche('Escape', 'Escape', 27);
  let ok = JSON.stringify(await evalue(STRUCT)) === init, n = 0;
  while (!ok && n < 30) { await touche('z', 'KeyZ', 90, 4); n++; await pause(300); ok = JSON.stringify(await evalue(STRUCT)) === init; }
  sortie.annulations = n; sortie.restaure = ok; console.log('page restaurée :', ok, '(', n, 'annulations )');
  fs.writeFileSync(`${dossier}/menu-slash.json`, JSON.stringify(sortie, null, 1));
  ws.close(); process.exit(ok ? 0 : 3);
} catch (e) { console.error('erreur :', e.message); fs.writeFileSync(`${dossier}/menu-slash.json`, JSON.stringify(sortie, null, 1)); ws.close(); process.exit(1); }
