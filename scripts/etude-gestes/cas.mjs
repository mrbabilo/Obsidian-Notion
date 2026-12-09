// Cas limites de gestes, joués sur la page Notion JETABLE de l'auteur (CDP, port 9222).
//   node cas.mjs <dossier> [id1,id2,...]
// Chaque cas part du DERNIER bloc de la page (un bloc texte vide), y prépare un contexte par frappes (« - a », Entrée…),
// relève, joue UN geste, relève, puis annule (⌘Z, au plus 40 fois, contrôle après chacune) jusqu'à retrouver la
// structure initiale. Si elle n'est pas retrouvée, le script S'ARRÊTE. Source de chaque cas : tests d'appflowy-editor
// (AF), gestionnaires clavier d'AFFiNE/BlockSuite (AFF) ou registre des raccourcis de Notion (N). Seuls les intitulés
// et les situations sont repris (aucun code de ces projets).
import fs from 'node:fs';

// Étapes : 'T:texte' (frappes), 'K:touche' ou 'K:meta+shift+touche', 'SEL:debut' (Maj+Début : sélectionne la ligne).
const CAS = [
  // Listes (AF enter/backspace/indent/outdent, AFF list-keymap)
  { id: 'puce-entree-vide', src: 'AF enter « bulleted list »', prep: ['T:- a', 'K:Enter'], geste: 'K:Enter' },
  { id: 'puce-tab', src: 'AF indent', prep: ['T:- a', 'K:Enter', 'T:b'], geste: 'K:Tab' },
  { id: 'puce-maj-tab', src: 'AF outdent', prep: ['T:- a', 'K:Enter', 'K:Tab', 'T:b'], geste: 'K:shift+Tab' },
  { id: 'puce-imbriquee-retour-debut', src: 'AF backspace « first node can have children »', prep: ['T:- a', 'K:Enter', 'K:Tab', 'T:b', 'K:Home'], geste: 'K:Backspace' },
  { id: 'puce-retour-debut', src: 'AF backspace « convert bullet list to paragraph »', prep: ['T:- a', 'K:Home'], geste: 'K:Backspace' },
  { id: 'puce-entree-imbriquee-vide', src: 'AF enter « bulleted list indented »', prep: ['T:- a', 'K:Enter', 'K:Tab', 'T:b', 'K:Enter'], geste: 'K:Enter' },
  { id: 'numerotee-suite', src: 'AF « insert 2. after 1. »', prep: ['T:1. a', 'K:Enter'], geste: 'T:b' },
  { id: 'numerotee-3-apres-1', src: 'AF « insert 3. after 1. »', prep: ['T:1. a', 'K:Enter', 'K:Enter'], geste: 'T:3. ' },
  { id: 'tache-entree-vide', src: 'AF enter « checkbox »', prep: ['T:[] a', 'K:Enter'], geste: 'K:Enter' },
  { id: 'tache-cocher-clavier', src: 'N commandEnter', prep: ['T:[] a'], geste: 'K:meta+Enter' },
  { id: 'tache-x-cochee', src: 'AF « [x] to checked todo »', prep: [], geste: 'T:[x] ' },
  { id: 'tache-tiret-crochets', src: 'AF « -[] to unchecked todo »', prep: [], geste: 'T:-[] ' },
  { id: 'puce-etoile', src: 'AFF list « * »', prep: [], geste: 'T:* ' },
  { id: 'puce-vers-tache', src: 'AF « convert numbered_list to todo_list »', prep: ['T:- a', 'K:Home'], geste: 'T:[] ' },
  { id: 'puce-vers-titre', src: 'AF « convert bulleted_list to heading »', prep: ['T:- a', 'K:Home'], geste: 'T:# ' },
  // Texte et titres (AF heading/whitespace, AFF paragraph-keymap)
  { id: 'diese-au-milieu', src: 'AF « inputting a space in the middle of the node »', prep: ['T:abc', 'K:Home', 'K:ArrowRight'], geste: 'T:# ' },
  { id: 'texte-tab-sous-texte', src: 'AF indent (texte sous texte)', prep: ['T:a', 'K:Enter', 'T:b'], geste: 'K:Tab' },
  { id: 'texte-maj-tab', src: 'AF « shift tab in plain text »', prep: ['T:a', 'K:Enter', 'K:Tab', 'T:b'], geste: 'K:shift+Tab' },
  { id: 'titre-retour-debut', src: 'AFF paragraph Backspace (titre → texte)', prep: ['T:# a', 'K:Home'], geste: 'K:Backspace' },
  { id: 'maj-entree-texte', src: 'N shiftEnter', prep: ['T:a'], geste: 'K:shift+Enter' },
  { id: 'citation-maj-entree', src: 'AFF paragraph Mod-Enter (citation)', prep: ['T:" a'], geste: 'K:shift+Enter' },
  { id: 'citation-cmd-entree', src: 'AFF paragraph Mod-Enter', prep: ['T:" a'], geste: 'K:meta+Enter' },
  { id: 'separateur-etoiles', src: 'AFF/AF divider « *** »', prep: [], geste: 'T:***' },
  { id: 'separateur-soulignes', src: 'AFF/AF divider « ___ »', prep: [], geste: 'T:___' },
  { id: 'code-avec-langue', src: 'AFF code « ```lang »', prep: [], geste: 'T:```js ' },
  // Typographie et markdown en ligne (AF format_*, AFF inlines/preset)
  { id: 'double-tiret', src: 'AF « double hyphen into em dash »', prep: ['T:a'], geste: 'T:--' },
  { id: 'fleche', src: 'AF « - + > into → »', prep: ['T:a '], geste: 'T:->' },
  { id: 'double-fleche', src: 'AF « = + > into ⇒ »', prep: ['T:a '], geste: 'T:=>' },
  { id: 'gras-markdown', src: 'AFF bold / AF format_bold', prep: [], geste: 'T:**gras** ' },
  { id: 'italique-markdown', src: 'AFF italic / AF format_italic', prep: [], geste: 'T:*it* ' },
  { id: 'code-en-ligne', src: 'AFF code / AF format_code', prep: [], geste: 'T:`co` ' },
  { id: 'barre-markdown', src: 'AFF strikethrough', prep: [], geste: 'T:~~ba~~ ' },
  { id: 'lien-markdown', src: 'AFF link « [t](url) »', prep: [], geste: 'T:[t](https://example.com) ' },
  // Registre Notion sur une sélection de texte
  { id: 'sel-gras', src: 'N toggleBold', prep: ['T:abc', 'SEL:debut'], geste: 'K:meta+b' },
  { id: 'sel-code', src: 'N toggleCode', prep: ['T:abc', 'SEL:debut'], geste: 'K:meta+e' },
  { id: 'sel-barre', src: 'N toggleStrike', prep: ['T:abc', 'SEL:debut'], geste: 'K:meta+shift+s' },
  { id: 'sel-surligner', src: 'N toggleHighlight', prep: ['T:abc', 'SEL:debut'], geste: 'K:meta+shift+h' },
  { id: 'sel-lien', src: 'N openLinkMenuOrOpenSearch', prep: ['T:abc', 'SEL:debut'], geste: 'K:meta+k' },
  { id: 'equation', src: 'N openEquationMenu', prep: ['T:abc', 'SEL:debut'], geste: 'K:meta+shift+e' },
  { id: 'echap-puis-suppr', src: 'N esc + AF « delete the non-text node after selecting it »', prep: ['T:a', 'K:Escape'], geste: 'K:Backspace' },
  { id: 'tout-selectionner', src: 'N selectAll (« Select block with cursor »)', prep: ['T:a'], geste: 'K:meta+a' },
];

const [, , dossier, filtre] = process.argv;
const choisis = filtre ? CAS.filter(c => filtre.split(',').includes(c.id)) : CAS;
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
const MODS = { alt: 1, ctrl: 2, meta: 4, shift: 8 };
const VK = { Enter: [13, 'Enter'], Backspace: [8, 'Backspace'], Tab: [9, 'Tab'], Escape: [27, 'Escape'], Home: [36, 'Home'], End: [35, 'End'], ArrowRight: [39, 'ArrowRight'], ArrowLeft: [37, 'ArrowLeft'], b: [66, 'KeyB'], e: [69, 'KeyE'], s: [83, 'KeyS'], h: [72, 'KeyH'], k: [75, 'KeyK'], a: [65, 'KeyA'], z: [90, 'KeyZ'] };
const touche = async spec => {
  const parts = spec.split('+'); const key = parts.pop(); const mods = parts.reduce((m, x) => m | MODS[x], 0); const [vk, code] = VK[key];
  const text = key === 'Enter' && !mods ? '\r' : undefined;
  await cdp('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers: mods, ...(text ? { text } : {}) });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers: mods });
};
const tape = async txt => { for (const ch of txt) { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: ch, code: ch === ' ' ? 'Space' : '', windowsVirtualKeyCode: ch === ' ' ? 32 : 0, text: ch, unmodifiedText: ch }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: ch, code: ch === ' ' ? 'Space' : '', windowsVirtualKeyCode: ch === ' ' ? 32 : 0 }); await pause(45); } };
const etape = async s => {
  if (s.startsWith('T:')) await tape(s.slice(2));
  else if (s.startsWith('K:')) await touche(s.slice(2));
  else if (s === 'SEL:debut') await touche('shift+Home');
  await pause(250);
};
const BLOCS = `[...document.querySelectorAll('.notion-frame [data-block-id]')].filter(x => { const q = x.getBoundingClientRect(); return q.width > 200 && q.x >= 90 && q.height > 0 && !x.closest('[role="dialog"]'); }).map(x => { const q = x.getBoundingClientRect(); const ed = [...x.querySelectorAll('[contenteditable="true"]')][0]; const cb = x.querySelector('[role="checkbox"], input[type="checkbox"]'); const fmt = ed ? [...new Set([...ed.querySelectorAll('*')].map(e => { const s = getComputedStyle(e); return (e.tagName === 'A' ? 'lien ' : '') + (parseInt(s.fontWeight) >= 600 ? 'gras ' : '') + (s.fontStyle === 'italic' ? 'italique ' : '') + (s.textDecorationLine.includes('line-through') ? 'barré ' : '') + (s.fontFamily.includes('mono') || s.fontFamily.includes('Mono') ? 'code ' : '') + (s.backgroundColor !== 'rgba(0, 0, 0, 0)' && !s.fontFamily.includes('ono') ? 'fond ' : ''); }).map(x => x.trim()).filter(Boolean))] : []; return { type: (String(x.className).match(/notion-([a-z_]+)-block/) || [, x.querySelector('h5') ? 'h5' : '?'])[1], x: Math.round(q.x), texte: (x.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 40), coche: cb ? (cb.getAttribute('aria-checked') || String(cb.checked)) : null, formats: fmt }; })`;
const MENUS = `[...document.querySelectorAll('[role="menu"],[role="listbox"],[role="dialog"]')].filter(e => { const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0; }).map(e => (e.innerText || '').split('\\n').map(x => x.trim()).filter(Boolean).slice(0, 8).join(' | '))`;
const CARET = `(() => { const s = getSelection(); if (!s || !s.rangeCount) return null; const b = s.anchorNode && s.anchorNode.parentElement && s.anchorNode.parentElement.closest('[data-block-id]'); return { offset: s.anchorOffset, longueurSel: s.toString().length, bloc: b ? (b.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 20) : null, blocsSelectionnes: document.querySelectorAll('.notion-selectable-halo, [data-selected="true"]').length }; })()`;
const signature = b => JSON.stringify(b.map(x => [x.type, x.x, x.texte.split(' Menu dépliant')[0]]));
const fen = await evalue('({ w: innerWidth, h: innerHeight })');
fs.mkdirSync(dossier, { recursive: true });
const sortie = [];
const fin = code => { fs.writeFileSync(`${dossier}/cas.json`, JSON.stringify(sortie, null, 1)); ws.close(); process.exit(code); };

try {
  const initiaux = await evalue(BLOCS); const sigInit = signature(initiaux); const n0 = initiaux.length;
  const dernier = initiaux[n0 - 1];
  if (dernier.type !== 'text' || dernier.texte !== '') throw new Error('le dernier bloc doit être un bloc texte vide');
  for (const c of choisis) {
    // Caret dans le dernier bloc (vide)
    const pos = await evalue(`(() => { const b = [...document.querySelectorAll('.notion-frame [data-block-id]')].filter(x => { const q = x.getBoundingClientRect(); return q.width >= 540 && q.x >= 90 && q.x <= 100 && q.height > 0; }).pop(); const q = b.getBoundingClientRect(); return [Math.round(q.x + 40), Math.round(q.y + q.height / 2)]; })()`);
    await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pos[0], y: pos[1], button: 'none', buttons: 0 }); await pause(100);
    await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: pos[0], y: pos[1], button: 'left', buttons: 1, clickCount: 1 });
    await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pos[0], y: pos[1], button: 'left', buttons: 0, clickCount: 1 }); await pause(300);
    for (const s of c.prep) await etape(s);
    const avant = (await evalue(BLOCS)).slice(n0 - 1); const caretAvant = await evalue(CARET);
    await etape(c.geste); await pause(400);
    const apres = (await evalue(BLOCS)).slice(n0 - 1); const caretApres = await evalue(CARET); const menus = await evalue(MENUS);
    const res = { id: c.id, source: c.src, prep: c.prep.join(' '), geste: c.geste, avant, apres, caretAvant, caretApres, menus };
    for (let k = 0; k < 2 && (await evalue(MENUS)).length; k++) { await touche('Escape'); await pause(250); }
    // Restauration : ⌘Z jusqu'à la structure initiale (contrôle après chaque annulation)
    let ok = signature(await evalue(BLOCS)) === sigInit; let n = 0;
    while (!ok && n < 40) { await touche('meta+z'); n++; await pause(350); ok = signature(await evalue(BLOCS)) === sigInit; }
    res.annulations = n; res.restaure = ok;
    await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(fen.w / 2), y: fen.h - 30, button: 'none', buttons: 0 });
    sortie.push(res);
    const court = b => b.map(x => `${x.type}${x.x !== 96 ? '@' + x.x : ''}${x.coche ? '[' + x.coche + ']' : ''}:${x.texte}${x.formats.length ? '{' + x.formats.join(',') + '}' : ''}`).join(' / ');
    console.log(`${c.id.padEnd(28)} | ${court(avant)}  ⇒  ${court(apres)}${menus.length ? '  | MENU ' + menus[0].slice(0, 60) : ''} | caret ${JSON.stringify(caretApres)} | annul ${n} ${ok ? 'ok' : 'ÉCHEC'}`);
    if (!ok) { console.error('ARRÊT : structure initiale non retrouvée après 40 annulations.'); fin(3); }
  }
  console.log(`fini : ${sortie.length} cas, structure finale identique : ${signature(await evalue(BLOCS)) === sigInit}`);
  fin(0);
} catch (e) { console.error('erreur :', e.message); fin(1); }
